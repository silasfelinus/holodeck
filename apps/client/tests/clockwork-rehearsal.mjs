import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const origin=new URL(process.argv[2]??'http://127.0.0.1:5298')
assert.ok(['localhost','127.0.0.1'].includes(origin.hostname))
const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
  const page=await browser.newPage({reducedMotion:'reduce'})
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort())
  await page.addInitScript(()=>{
    const live=new Set()
    const start=AudioBufferSourceNode.prototype.start, stop=AudioBufferSourceNode.prototype.stop
    AudioBufferSourceNode.prototype.start=function(...a){if(this.loop)live.add(this);return start.apply(this,a)}
    AudioBufferSourceNode.prototype.stop=function(...a){live.delete(this);return stop.apply(this,a)}
    window.clockworkLoops=()=>live.size
  })
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(new URL('/plumber.html?start=cat-room&course=cat-room-playground',origin).href)
  await page.getByText('Clockworkestra rehearsal',{exact:true}).click()
  const start=page.getByRole('button',{name:'Start Basil'}), knock=page.getByRole('button',{name:'Knock Basil off BAND'})
  const phase=state=>page.waitForFunction(s=>document.querySelector('#stage')?.dataset.clockwork===s,state)
  await phase('silent')
  await start.click()
  await phase('on')
  await page.waitForFunction(()=>window.clockworkLoops()===1)
  await page.getByText('Sound effects',{exact:true}).click()
  const studioMute=page.locator('#stunt-mute'),studioVolume=page.locator('#stunt-volume')
  await studioMute.click()
  assert.equal(await page.evaluate(()=>window.clockworkLoops()),0)
  await studioMute.click()
  assert.equal(await page.evaluate(()=>window.clockworkLoops()),1)
  await studioVolume.press('Home')
  assert.equal(await page.evaluate(()=>window.clockworkLoops()),0)
  await studioVolume.press('End')
  assert.equal(await page.evaluate(()=>window.clockworkLoops()),1)
  const mute=page.getByRole('button',{name:'Mute score'})
  await mute.click()
  assert.equal(await page.evaluate(()=>window.clockworkLoops()),0)
  await mute.click()
  assert.equal(await page.evaluate(()=>window.clockworkLoops()),1)
  await knock.click()
  await phase('off')
  assert.equal(await page.evaluate(()=>window.clockworkLoops()),0)
  await start.click()
  await phase('on')
  assert.equal(await page.evaluate(()=>window.clockworkLoops()),1)
  await page.getByRole('button',{name:'Reset band'}).click()
  await phase('silent')
  assert.equal(await page.evaluate(()=>window.clockworkLoops()),0)
  assert.deepEqual(errors,[])
  console.log('PASS: actual Cat Room floor, one score source on contact, immediate stop on knock and reset')
} finally {await browser.close()}
