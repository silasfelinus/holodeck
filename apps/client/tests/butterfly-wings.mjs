import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { openTab, press, tablet } from './page-tools.mjs'
import { powersSpots } from '../src/powersTablet.ts'
import { stickTwice } from './stick-twice.mjs'

const client = new URL('..', import.meta.url)
process.chdir(fileURLToPath(client))
const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } })
const origin = 'http://127.0.0.1:' + server.httpServer.address().port
const opts = process.env.HOLODECK_TEST_CHROMIUM ? { executablePath: process.env.HOLODECK_TEST_CHROMIUM } : {}
const browser = await chromium.launch({ ...opts, args: ['--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] })
const deadline = setTimeout(() => { console.error('Wings browser fixture exceeded four minutes'); process.exit(1) }, 240000).unref()
const spots = powersSpots({ cards: [], works: true, wings: { available: true } }, 'wings')
const wingsTab = spots.find(s => s.key === 'tab:wings'), equip = spots.find(s => s.key === 'wing:equip')
const wing = (page, state) => page.waitForFunction(state => document.querySelector('#world')?.dataset.wings === state, state)
const height = page => page.locator('#world').getAttribute('data-wing-height').then(Number)
const rises = page => page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.wingHeight) > 0.04)
const landed = page => page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.wingHeight) === 0)

async function pageFor(context) {
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => console.error('Holodeck page:', error.message))
  await page.goto(origin + '/?start=sunset', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.sunset === 'built', null, { timeout: 90000 })
  await tablet(page, true)
  return page
}
async function xrPress(page, { x, y, width, height }) {
  await page.evaluate(async ([px,py]) => {
    const device = window.__holodeckTestDevice, session = window.__holodeckTestSession, free = device.controllers.right
    const frames = async count => { while (count--) await new Promise(resolve => session.requestAnimationFrame(resolve)) }
    const unit = v => { const n = Math.hypot(...v); return v.map(a => a/n) }, cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
    const floor = await session.requestReferenceSpace('local-floor'), grip = await new Promise(resolve => session.requestAnimationFrame((_,frame) => resolve(frame.getPose([...session.inputSources].find(s => s.handedness === 'left').gripSpace,floor).transform.matrix)))
    const { x,y,z } = device.position, center = [0,1,2].map(i => grip[12+i] + grip[4+i]*0.115 - grip[8+i]*0.13)
    const out = unit([x-center[0],y-center[1],z-center[2]]), across = unit(cross(out.map(v => -v),[0,1,0])), up = cross(across,out.map(v => -v))
    free.position.set(...[0,1,2].map(i => center[i]+across[i]*(px-384)*0.226/768+up[i]*(256-py)*0.156/512+out[i]*0.22))
    const yaw = Math.atan2(out[0],out[2])/2, pitch = -Math.asin(out[1])/2
    free.quaternion.set(Math.cos(yaw)*Math.sin(pitch), Math.sin(yaw)*Math.cos(pitch),-Math.sin(yaw)*Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
    await frames(3); free.updateButtonValue('trigger',1); await frames(2); free.updateButtonValue('trigger',0); await frames(2)
  },[x+width/2,y+height/2])
}
try {
  const desktop = await pageFor(await browser.newContext({ viewport: { width: 1366, height: 900 } }))
  await press(desktop, await openTab(desktop,'powers')); await press(desktop,wingsTab); await wing(desktop,'off')
  await press(desktop,equip); await wing(desktop,'equipped'); await tablet(desktop,false)
  await desktop.locator('#world').focus(); await desktop.keyboard.press('Space'); await rises(desktop); await landed(desktop)
  await desktop.locator('#wing-flap').click(); await rises(desktop); await landed(desktop)
  await tablet(desktop,true); await press(desktop,equip); await wing(desktop,'off')
  console.log('PASS desktop: actual Powers tab, equip, Space, accessible button, land, take off wings')
  await desktop.context().close()
  if (process.env.HOLODECK_IWER_BUNDLE) {
    const ctx = await browser.newContext({ viewport: { width: 470, height: 360 } })
    await ctx.addInitScript({ content: await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8') + `
      ;(() => {
        const d = new IWER.XRDevice(IWER.metaQuest2); d.installRuntime({ forceInstall: true }); window.__holodeckTestDevice=d
        const request=navigator.xr.requestSession.bind(navigator.xr)
        navigator.xr.requestSession=async (...args) => { const s=await request(...args); if (args[0]==='immersive-vr') window.__holodeckTestSession=s; return s }
      })()
    ` })
    const xr = await pageFor(ctx)
    await tablet(xr,false); await xr.locator('#enter').click()
    await xr.waitForFunction(() => document.querySelector('#enter').textContent === 'Exit VR')
    assert.equal(await xr.locator('#world').getAttribute('data-zone'), 'sunset')
    await xr.evaluate(() => { const d=window.__holodeckTestDevice,{x,y,z}=d.position; d.quaternion.set(0,0,0,1); d.controllers.left.position.set(x-0.17,y-0.4,z-0.36) })
    assert.equal(await stickTwice(xr),'left')
    await xrPress(xr,await openTab(xr,'powers')); await xrPress(xr,wingsTab); await xrPress(xr,equip); await wing(xr,'equipped')
    await stickTwice(xr)
    const gesture = async both => xr.evaluate(async both => {
      const d=window.__holodeckTestDevice,s=window.__holodeckTestSession,{x,y,z}=d.position
      const to=(l,r)=>{ d.controllers.left.position.set(x-0.43,y+l,z-0.24); d.controllers.right.position.set(x+0.43,y+r,z-0.24) }
      const room = await s.requestReferenceSpace('local-floor')
      const read = (ms, frame) => {
        const headY = frame.getViewerPose(room)?.transform.position.y
        const handY = Object.fromEntries([...s.inputSources].map(src => [src.handedness, frame.getPose(src.gripSpace, room)?.transform.position.y - headY]))
        return { ms, handY, height: Number(document.querySelector('#world').dataset.wingHeight) }
      }
      const {low, high, down} = await new Promise(resolve => {
        to(-0.66,-0.66)
        s.requestAnimationFrame((ms, frame) => {
          const low=read(ms,frame)
          to(-0.12,both ? -0.12 : -0.66)
          s.requestAnimationFrame((ms, frame) => {
            const high=read(ms,frame)
            // Synchronous pose switching avoids an extra software-rendered frame
            // between observing the raised pose and emitting the downstroke.
            const stroke = () => {
              to(-0.66,-0.66)
              s.requestAnimationFrame((ms,frame)=>resolve({low,high,down:read(ms,frame)}))
            }
            if (high.ms-low.ms >= 95) stroke()
            else setTimeout(stroke, 110)
          })
        })
      })
      return { low, high, down }
    },both)
    const one = await gesture(false)
    assert.ok(one.high.handY.left > -0.22 && one.high.handY.right < -0.52)
    assert.equal(await height(xr), 0)
    const two = await gesture(true)
    assert.ok(two.high.handY.left > -0.22 && two.high.handY.right > -0.22)
    assert.ok(two.down.handY.left < -0.52 && two.down.handY.right < -0.52)
    assert.ok(two.down.ms - two.high.ms >= 95 && two.down.ms - two.high.ms <= 760, 'emulated downstroke must fit the actual gesture window')
    await rises(xr)
    console.log('XR movement: ' + JSON.stringify({ oneArm: one.down.height, twoArm: await height(xr), downstrokeMs: Math.round(two.down.ms - two.high.ms) }))
    await landed(xr)
    await xr.locator('#enter').evaluate(b=>b.click())
    await xr.waitForFunction(() => document.querySelector('#enter').textContent === 'Enter VR')
    await wing(xr,'off')
    console.log('PASS simulated Quest: head-mounted tablet equip, one arm ignored, two-arm motion raises, lands, exit restores')
  }
} finally {
  clearTimeout(deadline)
  await browser.close(); await new Promise(resolve => server.httpServer.close(resolve))
}
