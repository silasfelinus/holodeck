import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { CAT_STAGE_CEILING, openCatPlayground } from '../../../packages/hidden-worlds/cat-playground.ts'
import { PIECES } from '../../../packages/hidden-worlds/stunt-layout.ts'
import { STAGE_FEED_FRAME, STAGE_FEED_GAP } from '../../../packages/hidden-worlds/stage-feed-mount.ts'

const origin=new URL(process.argv[2]??'http://127.0.0.1:5195')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try{
  const context=await browser.newContext({viewport:{width:1200,height:850}})
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin.origin?route.continue():route.abort())
  const page=await context.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/framebuffer|feedback loop/i.test(m.text())) errors.push(m.text())})
  const stage=page.locator('#stage')
  const mount=async()=>JSON.parse(await stage.getAttribute('data-stage-feed-mount'))
  const corners=async()=>JSON.parse(await stage.getAttribute('data-stage-feed-corners'))
  const assertScreen=(points)=>{
    const [tl,tr,br,bl]=points
    for(const [x,y,z] of points)assert.ok(x>.02&&x<.98&&y>.008&&y<.98&&z>0&&z<1,JSON.stringify(points))
    assert.ok(tr[0]>tl[0]&&br[0]>bl[0]&&tl[1]<bl[1]&&tr[1]<br[1], 'front-facing and upright')
    assert.ok(tr[0]-tl[0]>.09,'still legible at room scale')
    assert.ok(Math.abs(tr[1]-tl[1])<.05, 'not rolled')
  }
  await page.goto(new URL('/plumber.html',origin).href)
  await page.waitForFunction(()=>document.querySelector('#stage')?.dataset.stageFeedCorners,{timeout:60000})
  const low=await mount()
  assert.deepEqual(low.center.slice(0,2),[0,.665])
  assert.equal(low.high,false)
  if(process.env.HOLODECK_STAGE_SHOTS) await stage.screenshot({path:process.env.HOLODECK_STAGE_SHOTS+'/stage-cam-normal.png'})
  await page.goto(new URL('/plumber.html?start=cat-room&course=cat-room-playground&rehearsal=high-dive',origin).href)
  await page.waitForFunction(()=>document.querySelector('#stage')?.dataset.stageFeedCorners && document.querySelector('#stage')?.dataset.stageFeedFrames >= 3,{timeout:60000})
  const high=await mount(), screen=await corners(), equipmentTop=Math.max(...openCatPlayground().pieces.map(p=>p.y+PIECES[p.kind].size[1]))
  assert.ok(low.center[1]+STAGE_FEED_FRAME.height*.5<equipmentTop,'old mount was below dive gear')
  assert.ok(high.high&&high.clear)
  assert.ok(high.center[1]-STAGE_FEED_FRAME.height*high.scale*.5>=equipmentTop+STAGE_FEED_GAP-1e-9)
  assert.ok(high.center[1]+STAGE_FEED_FRAME.height*high.scale*.5<CAT_STAGE_CEILING-.10)
  assertScreen(screen)
  assert.equal(await stage.getAttribute('data-stage-feed'),'live')
  await page.getByRole('button',{name:'Stage Cam: on'}).click()
  await page.waitForFunction(()=>document.querySelector('#stage')?.dataset.stageFeed==='off')
  const stopped=await stage.getAttribute('data-stage-feed-frames')
  assert.equal(await stage.getAttribute('data-stage-feed-corners'),null)
  await page.waitForTimeout(550)
  assert.equal(await stage.getAttribute('data-stage-feed-frames'),stopped)
  await page.getByRole('button',{name:'Stage Cam: off'}).click()
  await page.waitForFunction(()=>document.querySelector('#stage')?.dataset.stageFeedCorners)
  assert.deepEqual(await mount(),high)
  assertScreen(await corners())
  if(process.env.HOLODECK_STAGE_SHOTS) await stage.screenshot({path:process.env.HOLODECK_STAGE_SHOTS+'/stage-cam-high-dive.png'})
  assert.deepEqual(errors,[])
  console.log('PASS built Movement Studio high-dive Stage Cam: transform, default viewport, ceiling/equipment clearances, off/on and no framebuffer warnings.')
}finally{await browser.close()}
