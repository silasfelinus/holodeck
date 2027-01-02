// Play The Reluctant Pinball start to finish in a local Movement Studio, flat or in a
// simulated headset (set HOLODECK_IWER_BUNDLE and pass "xr" after the address).
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const base=process.argv[2] ?? 'http://127.0.0.1:5190', xr=process.argv[3]==='xr', shots=process.env.RUN_SHOTS
const browser=await chromium.launch({executablePath:process.env.PLUMBER_CHROMIUM_PATH || undefined,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
  const page=await browser.newPage({viewport:{width:900,height:640}})
  const errors=[]; let frame=0
  page.on('pageerror',error=>errors.push(error.message))
  if(xr)await page.addInitScript({content:await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8')+`
    const device=window.studioDevice=new IWER.XRDevice(IWER.metaQuest3)
    device.stereoEnabled=false
    device.installRuntime({forceInstall:true})`})
  const shot=async()=>{if(shots)await page.screenshot({path:`${shots}/${xr?'xr':'flat'}-${String(++frame).padStart(2,'0')}.png`})}
  const until=(test,arg,timeout=45000)=>page.waitForFunction(test,arg,{timeout,polling:60})
  const riding=()=>until(()=>document.querySelector('#stage').dataset.machine==='riding')
  const standing=()=>until(()=>document.querySelector('#stage').dataset.machine===undefined)
  const status=()=>page.textContent('#machine-status')
  await page.goto(base+'/plumber.html'+(xr?'?course=reluctant-pinball':''))
  await until(()=>document.querySelector('#stage').dataset.avatar==='debbie')
  const button=(name,down,hand)=>page.evaluate(([name,down,hand])=>window.studioDevice.controllers[hand].updateButtonValue(name,Number(down)),[name,down,hand])
  const walk=async on=>xr?page.evaluate(x=>window.studioDevice.controllers.right.updateAxes('thumbstick',x,x?-.6:0),on?-1:0)
    :on?(await page.keyboard.down('KeyA'),page.keyboard.down('KeyW')):(await page.keyboard.up('KeyA'),page.keyboard.up('KeyW'))
  const flip=async()=>{
    if(!xr)return page.keyboard.press('Space',{delay:150})
    for(const hand of ['left','right'])await button('trigger',true,hand)
    await page.waitForTimeout(150)
    for(const hand of ['left','right'])await button('trigger',false,hand)
  }
  if(xr){
    await page.getByRole('button',{name:'Enter VR'}).click()
    await until(()=>document.querySelector('#stage').dataset.studioXRControllers==='2')
  } else {
    await page.getByRole('button',{name:'The Reluctant Pinball',exact:true}).click()
    await until(()=>document.querySelector('#maker-reluctant-pinball').getAttribute('aria-pressed')==='true')
    await page.locator('#stage').focus()
  }
  await shot()
  const climbIn=async()=>{await walk(true);await riding();await walk(false)}
  // Give up on the way up, and come straight back to the start.
  await climbIn()
  await until(()=>document.querySelector('#machine-status').textContent.startsWith('Steer'))
  if(xr)await button('x-button',true,'left')
  else await page.getByRole('button',{name:'Retry course'}).click()
  await standing()
  if(xr)await button('x-button',false,'left')
  assert.match(await status(),/clear ball/)
  console.log('Started, retried part way, and went back to the start.')
  // Now the whole run.
  await climbIn()
  const seen=new Set(), end=Date.now()+100000
  for(;;){
    const now=await status()
    if(!seen.has(now)){seen.add(now);await shot()}
    if(now.startsWith('Ta-da'))break
    assert.ok(Date.now()<end,'The run did not finish. Last seen: '+now)
    if(now.startsWith('Flip'))await flip(); else await page.waitForTimeout(120)
  }
  for(const step of ['Hold on','Steer','Flip','Target lit','Scrub'])assert.ok([...seen].some(text=>text.startsWith(step)),step+' was never shown')
  await until(()=>document.querySelector('#maker-course-hint').textContent.includes('Crash pad landing'))
  assert.equal(await page.locator('#stage').getAttribute('data-actor-height'),'0.100')
  assert.equal(await page.locator('#stage').getAttribute('data-avatar'),'debbie')
  await page.waitForTimeout(600); await shot()
  if(xr){
    await button('y-button',true,'left')
    await until(()=>document.querySelector('#stage').dataset.studioXR==='flat')
  } else {
    await page.setViewportSize({width:390,height:844})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    await page.waitForTimeout(300); await shot()
  }
  assert.deepEqual(errors,[])
  console.log('Ball, fork, pinball table, target, car wash and crash pad'+(xr?' in a simulated headset.':', and phone width.'))
} finally { await browser.close() }
