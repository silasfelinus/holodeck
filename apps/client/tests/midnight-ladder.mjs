import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base=new URL(process.argv[2]??'http://127.0.0.1:5310')
const model=process.env.MIDNIGHT_MODEL_FILE, meow=process.env.MIDNIGHT_MEOW_FILE
assert.ok(['127.0.0.1','localhost'].includes(base.hostname))
assert.ok(model && meow,'Pass the original Midnight local files through MIDNIGHT_MODEL_FILE and MIDNIGHT_MEOW_FILE.')
const url=new URL('/plumber.html?start=cat-room&course=cat-room-playground&rehearsal=high-dive',base).href
const browser=await chromium.launch({executablePath:process.env.PLUMBER_CHROMIUM_PATH,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try{
  const page=await browser.newPage({viewport:{width:640,height:500}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(90000)
  await page.addInitScript(()=>{
    window.seenMeows=0
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(Math.abs((this.buffer?.duration??0)-.77)<.005)window.seenMeows++
      return start.apply(this,args)
    }
  })
  const wait=(key,value)=>page.waitForFunction(([key,value])=>document.querySelector('#stage').dataset[key]===value,[key,value])
  const retry=()=>page.locator('#maker-retry').click()
  await page.goto(url)
  await wait('divePhase','board')
  await wait('avatar','debbie')
  await wait('stageFeedSubject','debbie')
  await wait('midnightAssets','missing')
  assert.equal(await page.locator('#stage').getAttribute('data-midnight-clip'),null)
  await page.getByText('Midnight · ladder reaction',{exact:true}).click()
  await page.locator('#midnight-files').setInputFiles([model,meow])
  await wait('midnightAssets','ready')
  await retry()
  await wait('stageFeedSubject','midnight')
  assert.equal(await page.locator('#stage').getAttribute('data-midnight-clip'),'Test the Plumb Ladder')
  assert.ok(await page.getByRole('button',{name:'Pike dive',exact:true}).isEnabled())
  await page.waitForFunction(()=>window.seenMeows===1)
  await wait('midnightClip','Retreat and hold')
  await wait('stageFeedSubject','debbie')
  assert.equal(await page.locator('#stage').getAttribute('data-midnight-clip'),null)
  await retry()
  await wait('stageFeedSubject','midnight')
  await page.getByRole('button',{name:'Pike dive',exact:true}).click()
  await wait('stageFeedSubject','debbie')
  await wait('diveOutcome','clean')
  assert.equal(await page.evaluate(()=>window.seenMeows),1,'the fast dive cancels the second cat cue')
  await page.emulateMedia({reducedMotion:'reduce'})
  await retry()
  await wait('divePhase','board')
  await wait('stageFeedSubject','debbie')
  assert.equal(await page.locator('#stage').getAttribute('data-midnight-clip'),null)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.getByText('Sound effects',{exact:true}).click()
  await page.locator('#stunt-mute').click()
  await retry()
  await wait('stageFeedSubject','midnight')
  await wait('midnightClip','Retreat and hold')
  assert.equal(await page.evaluate(()=>window.seenMeows),1,'the meow honors stunt mute')
  assert.deepEqual(errors,[])
  console.log('Midnight GLB: local import, wall-feed cutaway, real sampled rig and meow, player override, reduced motion, mute and retry passed.')
}finally{await browser.close()}
