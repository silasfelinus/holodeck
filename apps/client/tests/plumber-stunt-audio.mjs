// Run against a built local preview: node tests/plumber-stunt-audio.mjs http://127.0.0.1:4173
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({
  executablePath: process.env.PLUMBER_CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox'],
})
try {
  const page = await browser.newPage({viewport:{width:1200,height:850}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(() => {
    const expected={jump:106,reversal:91,wallContact:65,kickOff:153,crashPad:231}
    const samples=new Float32Array(256)
    const probe=window.__stuntAudioProbe={events:[],peak:0,contexts:0}
    const Native=window.AudioContext
    window.AudioContext=class extends Native {
      constructor() { super(); probe.contexts++ }
    }
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(target,...args){
      const linked=connect.call(this,target,...args)
      if(target instanceof AudioDestinationNode && this instanceof GainNode){
        const analyser=this.context.createAnalyser()
        analyser.fftSize=samples.length
        connect.call(this,analyser)
        setInterval(()=>{
          analyser.getFloatTimeDomainData(samples)
          probe.peak=Math.max(probe.peak,...samples.map(Math.abs))
        },9)
      }
      return linked
    }
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      const duration=(this.buffer?.duration??0)*1000
      const cue=Object.keys(expected).find(name=>Math.abs(expected[name]-duration)<1)
      if(cue)probe.events.push(cue)
      return start.apply(this,args)
    }
  })
  await page.goto(new URL('/plumber.html',process.argv[2]??'http://127.0.0.1:4173').href)
  await page.waitForFunction(()=>document.querySelector('#clip').options.length>1)
  const state=()=>page.evaluate(()=>window.__stuntAudioProbe)
  const waitCue=name=>page.waitForFunction(n=>window.__stuntAudioProbe.events.includes(n),name)
  assert.deepEqual(await state(),{events:[],peak:0,contexts:0})
  await page.locator('#stage').click()
  await page.keyboard.down('Space')
  await waitCue('jump')
  await page.waitForFunction(()=>window.__stuntAudioProbe.peak>.005)
  await page.waitForTimeout(300) // held jump must not create another sound
  assert.equal((await state()).events.filter(x=>x==='jump').length,1)
  await page.keyboard.up('Space')
  await page.locator('#reset').click()
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(450)
  await page.keyboard.up('KeyW')
  await page.keyboard.down('KeyS')
  await waitCue('reversal')
  await page.keyboard.up('KeyS')

  await page.locator('#reset').click()
  await page.keyboard.down('KeyD')
  await page.waitForTimeout(2400)
  await page.keyboard.down('KeyR')
  await page.keyboard.down('KeyS')
  await page.keyboard.down('Space')
  await waitCue('wallContact')
  await page.keyboard.up('Space')
  await page.waitForTimeout(50)
  await page.keyboard.down('Space')
  await waitCue('kickOff')
  for(const key of ['Space','KeyS','KeyR','KeyD'])await page.keyboard.up(key)

  await page.locator('#stunt-designer summary').click()
  await page.locator('#maker-edit').click()
  await page.locator('#maker-kind').selectOption('crash')
  await page.locator('#maker-add').click()
  await page.locator('#maker-play').click()
  await page.keyboard.press('Space',{delay:70})
  await waitCue('crashPad')
  await page.locator('#clip').selectOption('jump')
  await page.locator('#play').click()
  const beforePreview=(await state()).events.length
  await page.waitForTimeout(350)
  assert.equal((await state()).events.length,beforePreview)

  await page.locator('summary',{hasText:'Sound effects'}).click()
  await page.locator('#stunt-mute').click()
  assert.equal(await page.locator('#stunt-mute').getAttribute('aria-pressed'),'true')
  await page.locator('#reset').click()
  // A crash-pad layout must stay silent even for real contacts while muted.
  await page.keyboard.press('Space',{delay:80})
  await page.waitForTimeout(700)
  assert.equal((await state()).events.length,beforePreview)
  await page.locator('#stunt-mute').click()
  await page.locator('#stunt-volume').press('Home')
  await page.locator('#reset').click()
  await page.keyboard.press('Space',{delay:80})
  await page.waitForTimeout(700)
  assert.equal((await state()).events.length,beforePreview)
  await page.locator('#stunt-volume').press('End')
  await page.locator('#reset').click()
  await page.keyboard.press('Space',{delay:80})
  await page.waitForFunction(n=>window.__stuntAudioProbe.events.length>n,beforePreview)
  assert.deepEqual(errors,[])
  console.log('Built Movement Studio: gesture silence, audible Web Audio output, all five cues, preview/mute/volume silence and unmute recovery passed.')
} finally { await browser.close() }
