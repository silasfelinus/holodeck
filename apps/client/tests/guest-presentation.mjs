import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const source = stripTypeScriptTypes(await readFile(new URL('../src/guestPresentation.ts', import.meta.url), 'utf8'), { mode: 'transform' })
const wave = Buffer.alloc(44 + 8000)
wave.write('RIFF'); wave.writeUInt32LE(wave.length - 8, 4); wave.write('WAVEfmt ', 8); wave.writeUInt32LE(16, 16)
wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22); wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(8000, 28); wave.writeUInt16LE(1, 32); wave.writeUInt16LE(8, 34); wave.write('data', 36); wave.writeUInt32LE(8000, 40); wave.fill(128, 44)
const server = createServer((req,res) => {
  const answer = (type, value) => { res.writeHead(200, {'Content-Type':type}); res.end(value) }
  if(req.url==='/module.js') return answer('text/javascript', source)
  if(req.url==='/sound') {
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
    const start = match ? Number(match[1]) : 0, end = match?.[2] ? Math.min(wave.length-1, Number(match[2])) : wave.length-1
    res.writeHead(match?206:200, {'Content-Type':'audio/wav','Accept-Ranges':'bytes','Content-Length':end-start+1,...match?{'Content-Range':'bytes '+start+'-'+end+'/'+wave.length}:{}})
    return res.end(wave.subarray(start,end+1))
  }
  if(req.url==='/picture') return answer('image/png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6+8sAAAAASUVORK5CYII=', 'base64'))
  if(req.url!=='/') {res.writeHead(404);res.end();return}
  answer('text/html', '<main><section hidden id="guest-presentation"><button hidden id="guest-presentation-watch">Watch</button><button hidden id="guest-presentation-listen">Listen</button><button hidden id="guest-presentation-leave">Leave</button><p id="guest-presentation-status"></p></section></main><script type="module">import {GuestPresentation,parseGuestPresentation} from "/module.js";window.g=new GuestPresentation(async handle=>({url:location.origin+(handle[0]==="a"?"/sound":"/picture"),expiresAt:Date.now()+120000})); window.next=(channel,state)=>g.receive(parseGuestPresentation({type:"guest-presentation",channel,state}));</script>')
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
let browser
try {
  browser = await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--autoplay-policy=no-user-gesture-required','--disable-gpu']})
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  await page.goto('http://127.0.0.1:'+server.address().port)
  await page.waitForFunction(()=>!!window.next)
  assert.equal(await page.locator('#guest-presentation').isHidden(),true)
  const frame = (handle,kind,revision,playing=false,position=0)=>({handle:handle.repeat(32),kind,revision,playing,position,at:Date.now()})
  await page.evaluate(frame=>window.next('watch',frame),frame('b','image',1))
  await page.getByRole('button',{name:'Watch'}).tap()
  await page.waitForFunction(()=>window.g.cinemaFrame()?.width===1)
  await page.evaluate(frame=>window.next('listen',frame),frame('a','audio',1,true))
  await page.getByRole('button',{name:'Listen'}).tap()
  await page.waitForFunction(()=>document.querySelector('video').currentTime>0.1)
  await page.evaluate(frame=>window.next('listen',frame),frame('a','audio',2,false,0.7))
  await page.waitForFunction(()=>document.querySelector('video').paused && Math.abs(document.querySelector('video').currentTime-0.7)<0.15)
  await page.evaluate(()=>{window.next('listen',null);window.next('watch',null)})
  assert.equal(await page.locator('#guest-presentation').isHidden(),true)
  assert.equal(await page.locator('video').getAttribute('src'),null)
  console.log('Guest browser fixture: touch opt-in, decoded photo surface, real audio clock, host pause/seek, end cleared source')
} finally {await browser?.close(); await new Promise(r=>server.close(r))}
