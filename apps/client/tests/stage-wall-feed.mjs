import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { tabletAway } from './page-tools.mjs'

const origin=new URL(process.argv[2]??'http://127.0.0.1:5195')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
  const context=await browser.newContext({viewport:{width:1280,height:850}})
  await tabletAway(context)
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort())
  const page=await context.newPage(), errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/framebuffer|feedback loop|WebGL/i.test(m.text()))errors.push(m.text())})
  const see=(field,value)=>page.waitForFunction(([k,v])=>document.querySelector('#stage')?.dataset[k]===v,[field,value],{timeout:45000})
  const stage=page.locator('#stage')
  const frames=async()=>Number(await stage.getAttribute('data-stage-feed-frames'))
  const getTarget=async()=>String(await stage.getAttribute('data-stage-feed-target')).split(',').map(Number)
  await page.goto(new URL('/?start=cat-room',origin).href)
  await page.locator('#room-opening').waitFor({state:'hidden',timeout:90000})
  await page.locator('#start-mode-browser').click()
  await page.waitForFunction(()=>document.querySelector('#world')?.dataset.zone==='cat-room-starter')
  await page.getByRole('button',{name:/Cat Room Playground/}).click()
  await page.waitForURL(u=>u.pathname.endsWith('/plumber.html')&&u.searchParams.get('course')==='cat-room-playground',{timeout:90000})
  await see('stageFeed','live')
  await see('avatar','debbie')
  await page.waitForFunction(()=>+(document.querySelector('#stage').dataset.stageFeedFrames??0)>=3)
  assert.equal(await page.getByRole('button',{name:'Stage Cam: on'}).getAttribute('aria-pressed'),'true')
  const [x,y,z]=await getTarget()
  assert.ok([x,y,z].every(Number.isFinite))
  const corners=JSON.parse(await stage.getAttribute('data-stage-feed-corners'))
  const preview=await stage.screenshot(process.env.HOLODECK_STAGE_FEED_SHOT?{path:process.env.HOLODECK_STAGE_FEED_SHOT}:{})
  const livePixels=await page.evaluate(async ({src,corners})=>{
    const picture=new Image()
    picture.src='data:image/png;base64,'+src
    await picture.decode()
    const sample=document.createElement('canvas')
    sample.width=picture.width;sample.height=picture.height
    const ctx=sample.getContext('2d')
    ctx.drawImage(picture,0,0)
    // Sample the actual world-screen projection rather than the obsolete
    // fixed viewport rectangle from the pre-high-dive mounting point.
    const [l,r]=[Math.min(...corners.map(([x])=>x)),Math.max(...corners.map(([x])=>x))]
    const [t,b]=[Math.min(...corners.map(([,y])=>y)),Math.max(...corners.map(([,y])=>y))]
    const pix=ctx.getImageData(Math.floor(sample.width*(l+(r-l)*.20)),Math.floor(sample.height*(t+(b-t)*.20)),Math.max(1,Math.floor(sample.width*(r-l)*.60)),Math.max(1,Math.floor(sample.height*(b-t)*.60))).data
    let colored=0
    for(let i=0;i<pix.length;i+=4)if(pix[i]>78&&pix[i]>pix[i+1]*1.3&&pix[i]>pix[i+2]*1.25)colored++
    return colored/(pix.length/4)
  },{src:preview.toString('base64'),corners})
  assert.ok(livePixels>.035,'the wall is actually showing warm costume/prop pixels, not an empty or overexposed texture')
  await stage.focus()
  await page.keyboard.down('KeyD')
  await page.waitForFunction(x=>Math.abs(+document.querySelector('#stage').dataset.stageFeedTarget.split(',')[0]-x)>.17,x,{timeout:45000})
  await page.keyboard.up('KeyD')
  assert.ok(Math.abs((await getTarget())[0]-x)>.16)
  const before=await frames()
  await page.waitForTimeout(550)
  const n=(await frames())-before
  // Upper bound allows a frame on either side of the browser wait on slow hosts.
  assert.ok(n>0&&n<=13,'running render ticks are bounded independently of display Hz')
  await page.getByRole('button',{name:'Stage Cam: on'}).press('Enter')
  await see('stageFeed','off')
  assert.equal(await stage.getAttribute('data-stage-feed-target'),null)
  const stopped=await frames()
  await page.waitForTimeout(600)
  assert.equal(await frames(),stopped)
  await page.getByRole('button',{name:'Stage Cam: off'}).press('Enter')
  await see('stageFeed','live')
  await page.waitForFunction(n=>+document.querySelector('#stage').dataset.stageFeedFrames>n,stopped)
  // Follow an authored cannon vault, then reacquire the reset mark.
  await page.getByRole('button',{name:'Enter cannon',exact:true}).press('Enter')
  await page.waitForFunction(()=>document.querySelector('#stage')?.dataset.avatarClip==='Cannon Peek')
  const [,low]=await getTarget()
  await page.getByRole('button',{name:'Launch Debbie',exact:true}).press('Enter')
  await page.waitForFunction(low=>+document.querySelector('#stage').dataset.stageFeedTarget.split(',')[1] > low+.13,low,{timeout:45000})
  await page.getByRole('button',{name:'Reset cannon stunt',exact:true}).click()
  await page.waitForFunction(()=>Math.abs(+document.querySelector('#stage').dataset.stageFeedTarget.split(',')[1]-.26)<.04,null,{timeout:45000})
  assert.deepEqual(errors,[])
  const calm=page
  await calm.emulateMedia({reducedMotion:'reduce'})
  await calm.goto(new URL('/plumber.html',origin).href)
  await calm.waitForFunction(()=>document.querySelector('#stage')?.dataset.stageFeed==='off',null,{timeout:60000})
  assert.equal(await calm.getByRole('button',{name:'Stage Cam: off'}).getAttribute('aria-pressed'),'false')
  assert.equal(await calm.locator('#stage').getAttribute('data-stage-feed-frames'),null)
  assert.deepEqual(errors,[])
  console.log('PASS Cat Room entry: synthetic wall feed follows real Debbie, throttles, stops/restarts, and respects reduced motion; no framebuffer feedback or page errors.')
} finally { await browser.close() }
