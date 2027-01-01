// Run against a local built Movement Studio, not the production site.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser=await chromium.launch({executablePath:process.env.PLUMBER_CHROMIUM_PATH||undefined,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
  const page=await browser.newPage({viewport:{width:1280,height:850}})
  page.setDefaultTimeout(60000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto((process.argv[2]??'http://127.0.0.1:5190')+'/plumber.html')
  const stage=page.locator('#stage')
  await page.waitForFunction(()=>document.querySelector('#stage').dataset.avatarClip==='Idle')
  await page.locator('#glide-practice summary').click()
  const drop=page.getByRole('button',{name:'Start high',exact:true})
  const state=page.locator('#glide-state')
  const phase=(expected)=>page.waitForFunction(gear=>document.querySelector('#stage').dataset.glide===gear,expected)
  for (const [gear,clip,key] of [['squirrel','squirrelGlide','KeyG'],['umbrella','umbrellaGlide','KeyH'],['parachute','parachuteGlide','KeyJ']]) {
    await drop.click()
    await page.waitForFunction(()=>document.querySelector('#glide-state').textContent.startsWith('Ready above'))
    assert.equal(await stage.getAttribute('data-actor-height'),'0.900')
    if(gear==='umbrella') await page.locator('#glide-umbrella').click()
    else await page.keyboard.press(key)
    await phase(gear)
    assert.equal(await stage.getAttribute('data-avatar-clip'),clip)
    assert.match(await state.textContent(),/deployed/)
    console.log(gear+" deployed on the skinned rig")
    if (gear==='squirrel') {
      await page.keyboard.press(key)
      await phase(undefined)
      await page.waitForFunction(()=>document.querySelector('#stage').dataset.avatarClip==='fall')
      await page.keyboard.down('KeyE')
      await page.waitForFunction(()=>document.querySelector('#stage').dataset.avatarClip==='airTurn')
      await page.keyboard.up('KeyE')
    }
    await page.waitForFunction(()=>document.querySelector('#stage').dataset.actorHeight==='0.000')
    await phase(undefined)
  }
  await drop.click()
  await page.keyboard.press('KeyJ')
  await phase('parachute')
  await page.getByRole('button',{name:'Floor',exact:true}).click()
  await phase(undefined)
  await page.setViewportSize({width:390,height:844})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  assert.deepEqual(errors,[])
  console.log('Built Chromium: three skinned glides, button/key deployment, landing, stow-to-turn, reset and phone width.')
} finally {await browser.close()}
