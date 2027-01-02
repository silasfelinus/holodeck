import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const origin=new URL(process.argv[2]??'http://127.0.0.1:5292')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const browser=await chromium.launch({executablePath:process.env.PLUMBER_CHROMIUM_PATH,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
  const page=await browser.newPage({viewport:{width:1260,height:810},reducedMotion:'reduce'})
  page.setDefaultTimeout(90000)
  const errors=[]
  page.on('pageerror', e=>errors.push(e.message))
  await page.goto(new URL('/plumber.html?start=cat-room&course=cat-room-playground',origin).href,{waitUntil:'domcontentloaded'})
  assert.match(await page.locator('#return-to-holodeck').getAttribute('href'),/start=cat-room/)
  const stage=page.locator('#stage'), text=page.locator('#cat-apparatus-status')
  const ready=()=>page.waitForFunction(()=>document.querySelector('#stage').dataset.avatarClip==='Idle')
  await ready()
  assert.equal(await page.locator('#maker-cat-room-playground').getAttribute('aria-pressed'),'true')
  assert.match(await page.locator('#maker-count').textContent(),/9 pieces/)
  await page.locator('#cannon-enter').click()
  await page.locator('#cannon-launch').click()
  await page.waitForFunction(()=>document.querySelector('#maker-course-hint').textContent.includes('Crash pad landing!'))
  await ready()
  await page.evaluate(() => {
    const aim=[0,0]
    let following=false
    window.routeTo=(x,z)=>{aim[0]=x;aim[1]=z;following=true}
    window.releaseRoute=()=>{following=false}
    // Follow the same analog controls as a gamepad instead of timing a fixed key press.
    // Late RAF delivery under software rendering cannot drive past the target forever.
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
      if (!following) return []
      const d=document.querySelector('#stage').dataset
      const steer = n => Math.max(-1,Math.min(1,n*4))
      return [{connected:true,axes:[steer(aim[0]-Number(d.actorX)),-steer(aim[1]-Number(d.actorZ))],buttons:[]}]
    }})
  })
  const moveTo=async (x,z)=>{
    await page.evaluate(([x,z])=>window.routeTo(x,z),[x,z])
    await page.waitForFunction(([x,z])=>{
      const d=document.querySelector('#stage').dataset
      return Math.hypot(x-Number(d.actorX),z-Number(d.actorZ))<.11
    },[x,z])
    await page.evaluate(()=>window.releaseRoute())
  }
  const near=async (target)=>{
    try { await page.waitForFunction(target=>document.querySelector('#cat-apparatus-status').textContent===target+' is ready.',target,{timeout:6000}) }
    catch (e) { throw new Error(target+' approach: '+JSON.stringify(await stage.evaluate(c=>({...c.dataset})))+'; '+await text.innerText(),{cause:e}) }
    assert.equal(await text.innerText(),target+' is ready.')
  }
  const motion=names=>page.waitForFunction(names=>names.includes(document.querySelector('#motion').textContent),names)
  await moveTo(0,0); await moveTo(0,.54)
  await near('Trapeze')
  await page.locator('#cat-apparatus-action').click()
  await motion(['Trapeze Swing'])
  assert.equal(await stage.getAttribute('data-avatar'),'debbie')
  await page.keyboard.down('Space')
  await motion(['Trapeze Release'])
  await page.keyboard.up('Space')
  await ready()
  assert.equal(await stage.getAttribute('data-apparatus'),null)

  await ready()
  await moveTo(.84,0); await moveTo(1.09,.46)
  await near('Climbing pole')
  await page.locator('#cat-apparatus-action').click()
  await motion(['Pole Grab'])
  await page.keyboard.down('KeyW')
  await motion(['Pole Climb'])
  await page.keyboard.up('KeyW')
  await page.keyboard.down('Space')
  await motion(['Pole Dismount','Land'])
  await page.keyboard.up('Space')
  await ready()

  await ready()
  await moveTo(.81,0); await moveTo(.81,-.35)
  await near('Splash pool')
  await page.locator('#cat-apparatus-action').click()
  await motion(['Swim'])
  await page.keyboard.down('Space'); await motion(['Dive']); await page.keyboard.up('Space')
  await page.getByRole('button',{name:'Climb out'}).click()
  await ready()
  assert.equal(await stage.getAttribute('data-apparatus'),null)
  // Dive from the same floor session, not the board-only shortcut URL.
  await moveTo(.81,.27)
  await page.locator('#high-dive-climb').click()
  await page.waitForFunction(()=>document.querySelector('#stage').dataset.divePhase==='board')
  assert.ok(Number(await stage.getAttribute('data-actor-height'))>2)
  await page.locator('#high-dive-clean').click()
  await page.waitForFunction(()=>document.querySelector('#stage').dataset.diveOutcome==='clean')
  await page.getByRole('button',{name:'Climb out',exact:true}).click()
  await ready()
  assert.equal(await stage.getAttribute('data-apparatus'),null)
  // One uninterrupted floor run accepts a return to the launch mark too.
  await moveTo(-.31,-.32); await moveTo(-1.16,-.20); await moveTo(-1.19,0)
  await page.locator('#cannon-enter').waitFor({state:'visible'})
  assert.equal(await page.locator('#cannon-enter').isEnabled(),true)
  await page.locator('#stunt-designer summary').click()
  await page.locator('#maker-save').click()
  assert.match(await page.locator('#maker-status').innerText(),/Saved a copy/)
  await page.locator('#maker-warmup').click()
  await page.locator('#maker-load').click()
  await ready()
  await page.locator('#cat-apparatus-controls').waitFor({state:'visible'})
  assert.deepEqual(errors,[])
  console.log('Cat Room Playground: cannon run, skinned trapeze/pole/pool/high dive, no-reset same-room return and saved theme passed.')
} finally { await browser.close() }
