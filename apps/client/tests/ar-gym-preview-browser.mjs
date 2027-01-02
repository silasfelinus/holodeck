/** A synthetic room for first-load virtual gym planning in an emulated Quest. Nobody's home. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { AR_BUTTON } from '../src/arControl.ts'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_AR_TEST_ORIGIN ?? 'http://127.0.0.1:5276'), shots = process.env.HOLODECK_SCREENSHOT_DIR
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname)); assert.ok(process.env.HOLODECK_IWER_BUNDLE)
const iwer = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
const browser = await chromium.launch({ executablePath: process.env.HOLODECK_TEST_CHROMIUM, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] })
try {
  const context = await browser.newContext({ viewport: { width: 800, height: 500 } })
  await tabletAway(context)
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin.origin) return route.abort()
    return url.pathname.startsWith('/api/art/') || url.pathname.startsWith('/holodeck/sets/') ? route.fulfill({ status: 404, body: 'Not part of this local test' }) : route.continue()
  })
  await context.addInitScript({ content: iwer + `;(() => {
    const device = window.toyDevice = window.__holodeckTestDevice = new IWER.XRDevice(IWER.metaQuest3)
    device.installRuntime({ forceInstall: true })
    const request = navigator.xr.requestSession.bind(navigator.xr)
    navigator.xr.requestSession = async (mode, options) => { const session = await request(mode, options); if (mode === 'immersive-ar') window.toySession = window.__holodeckTestSession = session;
      if (mode === 'immersive-ar') {
        // Walls, a door, a window, a ceiling, a table and a couch round wherever they stand when it begins; off until asked for.
        const P = { floor: [1,0,0, 0,1,0, 0,0,1], down: [1,0,0, 0,-1,0, 0,0,-1], north: [1,0,0, 0,0,1, 0,-1,0], south: [-1,0,0, 0,0,-1, 0,-1,0], east: [0,0,1, -1,0,0, 0,-1,0], west: [0,0,-1, 1,0,0, 0,-1,0] }
        const things = [['floor',0,0,0,'floor',5,4],['ceiling',0,2.4,0,'down',5,4],['wall',0,1.2,-2,'north',5,2.4],['wall',0,1.2,2,'south',5,2.4],['wall',2.5,1.2,0,'east',4,2.4],['wall',-2.5,1.2,0,'west',4,2.4],['door',1.6,1,-2,'north',.9,2],['window',-1.4,1.5,-2,'north',1.1,1],['table',0,.75,-1.1,'floor',1.3,.7],['couch',-1.8,.42,.3,'floor',.9,1.8]]
        const planes = things.map(([semanticLabel,x,y,z,pose,w,h]) => ({ planeSpace: { at: [x,y,z], m: P[pose] }, semanticLabel, lastChangedTime: 0, polygon: [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b]) => ({ x: a*w/2, y: 0, z: b*h/2 })) }))
        const raf = session.requestAnimationFrame.bind(session); let base
        session.requestAnimationFrame = callback => raf((time, frame) => {
          const real = frame.getPose.bind(frame)
          Object.defineProperty(frame, 'detectedPlanes', { configurable: true, value: window.testRoom ? planes : undefined })
          frame.getPose = (space, ref) => {
            if (!space?.at) return real(space, ref)
            const view = frame.getViewerPose(ref); if (!view) return null
            // The headset's own ahead, wherever this place has turned it.
            const v = view.transform.matrix, p = view.transform.position, l = Math.hypot(v[8], v[10])
            base ??= { at: [p.x, p.y - device.position.y, p.z], x: [v[10]/l, 0, -v[8]/l], z: [v[8]/l, 0, v[10]/l] }
            const turn = ([x,y,z]) => [base.x[0]*x + base.z[0]*z, y, base.x[2]*x + base.z[2]*z], m = space.m, [x,y,z] = turn(space.at)
            return { transform: { matrix: [...turn(m.slice(0,3)),0, ...turn(m.slice(3,6)),0, ...turn(m.slice(6,9)),0, base.at[0]+x, base.at[1]+y, base.at[2]+z, 1] } }
          }
          callback(time, frame)
        })
      }
      return session }
  })()` })
  const page = await context.newPage(), errors = []
  page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(60000)
  console.log('Gym preview fixture: loading client')
  await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load', timeout: 100000 })
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10, null, { timeout: 95000 })
  console.log('Gym preview fixture: world rendered')
  await tablet(page, true)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletAr === 'ready')
  await press(page, AR_BUTTON)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.arToyContact === 'floor-only')
  const tap = rect => page.locator('#tablet-face').evaluate((face, { x, y, width, height }) => {
    const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: box.left + (x + width / 2) / 768 * box.width, clientY: box.top + (y + height / 2) / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
  }, rect)
  const rect = (x, y, width, height) => ({ x, y, width, height })
  const summary = () => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.arGymPreview ?? '{}'))
  const until = (source, phase) => page.waitForFunction(([source,phase]) => {
    const s = JSON.parse(document.querySelector('#world').dataset.arGymPreview ?? '{}')
    return s.source===source && s.phase===phase
  },[source,phase],{timeout:30000})
  await tap(await openTab(page, 'comfort'))
  await tap(rect(32, 462, 704, 42))
  await tap(rect(392,332,344,50))
  await until('none','setup')
  console.log('Gym preview fixture: tablet setup opened')
  await tap(rect(32,210,344,44)); await tap(rect(32,314,344,44))
  await until('virtual','preview')
  assert.equal((await summary()).pieces,1)
  await tap(rect(32,262,344,44)); await tap(rect(556,274,16,20))
  await until('virtual','setup'); assert.equal((await summary()).marks,1)
  await tap(rect(32,314,344,44)); await until('virtual','preview')
  assert.equal(await page.locator('#world').getAttribute('data-ar-toy-contact'),'floor-only')
  await tap(rect(32,450,344,44))
  assert.equal(await page.locator('#world').getAttribute('data-ar-gym-preview'),null)
  await tap(rect(392,332,344,50)); await until('none','setup')
  await tap(rect(404,450,320,44))
  await page.evaluate(() => { window.testRoom = true })
  await tap(rect(32,150,704,58))
  await page.waitForFunction(() => JSON.parse(document.querySelector('#world').dataset.arRoom ?? '{}').phase==='found')
  await tap(rect(32,456,346,46))
  await tap(rect(392,332,344,50)); await until('none','setup')
  await tap(rect(32,158,344,44)); await tap(rect(32,314,344,44))
  await until('floor','preview')
  console.log('Gym preview fixture: confirmed finite floor previewed')
  assert.equal(await page.locator('#world').getAttribute('data-ar-toy-contact'),'floor-only')
  await page.evaluate(() => { window.testRoom = false })
  await until('none','setup'); assert.equal((await summary()).marks,0)
  assert.equal(await page.locator('#world').getAttribute('data-ar-toy-contact'),'floor-only')
  assert.deepEqual(errors,[])
  console.log('PASS first-open Gym Preview, virtual mat, large blocker, finite floor confirmation, tracking loss; no toy collision changes')
} finally { await browser.close() }
