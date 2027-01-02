// Run against a locally built Movement Studio with the reviewed Debbie asset.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser=await chromium.launch({executablePath:process.env.PLUMBER_CHROMIUM_PATH||undefined,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
  const base=process.argv[2]??'http://127.0.0.1:5190'
  const page=await browser.newPage({viewport:{width:1280,height:850}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(base+'/plumber.html')
  const stage=page.locator('#stage')
  const status=page.locator('#portal-status'), action=page.locator('#portal-action')
  const avatar=(name)=>page.waitForFunction(clip=>document.querySelector('#stage').dataset.avatarClip===clip,name)
  const phase=(name)=>page.waitForFunction(motion=>document.querySelector('#motion').textContent===motion,name)
  const backstage=()=>page.waitForFunction(()=>document.querySelector('#stage').dataset.avatar==='backstage')
  await avatar('Idle')
  for (const [kind,clip] of [['Wall curtain','wall'],['Floor trapdoor','floor']]) {
    await page.getByRole('button',{name:kind,exact:true}).click()
    await backstage()
    assert.match(await status.textContent(),/waiting backstage/)
    if(clip==='floor') assert.equal(await action.textContent(),await stage.getAttribute('data-avatar')==='backstage'?'Climb out of trapdoor':'Geronimo into trapdoor')
    await action.click()
    await phase(clip==='wall'?'Wall Enter':'Floor Enter')
    await avatar(clip==='wall'?'Walk':'floorEnter')
    assert.equal(await stage.getAttribute('data-avatar'),'debbie')
    await page.waitForFunction(()=>document.querySelector('#portal-status').textContent.startsWith('On stage'))
    assert.equal(await stage.getAttribute('data-actor-height'),clip==='wall'?'0.055':'0.000')
    await page.keyboard.down('KeyA')
    await page.waitForFunction(()=>document.querySelector('#portal-status').textContent.startsWith('Walk back'))
    await page.keyboard.up('KeyA')
    assert.equal(await action.isDisabled(),true)
    await page.keyboard.down('KeyD')
    await page.waitForFunction(()=>document.querySelector('#portal-status').textContent.startsWith('On stage'))
    await page.keyboard.up('KeyD')
    if(clip==='floor') assert.equal(await action.textContent(),await stage.getAttribute('data-avatar')==='backstage'?'Climb out of trapdoor':'Geronimo into trapdoor')
    await action.click()
    await phase(clip==='wall'?'Wall Exit':'Floor Exit')
    await avatar(clip==='wall'?'Walk':'floorExit')
    await backstage()
    if(clip==='floor') assert.equal(await action.textContent(),await stage.getAttribute('data-avatar')==='backstage'?'Climb out of trapdoor':'Geronimo into trapdoor')
    await action.click()
    await phase(clip==='wall'?'Wall Enter':'Floor Enter')
    await avatar(clip==='wall'?'Walk':'floorEnter')
    await page.getByRole('button',{name:'Reset entrance',exact:true}).click()
    await backstage()
  }
  await page.getByRole('button',{name:'Floor',exact:true}).click()
  await avatar('Idle')
  assert.equal(await page.locator('#portal-controls').isHidden(),true)
  await page.setViewportSize({width:390,height:844})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  assert.deepEqual(errors,[])
  console.log('Real Debbie wall/curtain and trapdoor entry, movement, exit, mid-clip reset and phone width verified.')
} finally { await browser.close() }
