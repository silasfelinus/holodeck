/** A whole made-up room that counts for toys, in an emulated Quest in AR (docs/ar-room.md). Nobody's home. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { AR_BUTTON } from '../src/arControl.ts'
import { SHELVES, shelfOf } from '../../../packages/toys/items.ts'
import { toySpots } from '../src/toyTablet.ts'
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
  await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load', timeout: 100000 })
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10, null, { timeout: 95000 })
  await tablet(page, true)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletAr === 'ready')
  await press(page, AR_BUTTON)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.arToyContact === 'floor-only')
  const tap = rect => page.locator('#tablet-face').evaluate((face, { x, y, width, height }) => {
    const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: box.left + (x + width / 2) / 768 * box.width, clientY: box.top + (y + height / 2) / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
  }, rect)
  const slots = toySpots({ shelves: SHELVES, cards: shelfOf('toys', true).map(id => ({ id })), out: 1 }, false), key = name => { const slot = slots.find(s => s.key === name); assert.ok(slot, name); return tap(slot) }
  const told = () => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.toys ?? '{}'))
  const until = (what, test) => page.waitForFunction(test, null, { polling: 60, timeout: 30000 }).catch(async error => { console.error('Waiting for', what, await told()); throw error })
  const frames = n => page.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise(resolve => window.toySession.requestAnimationFrame(resolve)) }, n)
  const button = (name, value) => page.evaluate(([name, value]) => window.toyDevice.controllers.right.updateButtonValue(name, value), [name, value])
  const move = (x, y, z) => page.evaluate(([x, y, z]) => { const d = window.toyDevice, c = d.controllers.right; c.quaternion.set(0, 0, 0, 1); c.position.set(d.position.x + x, y, d.position.z + z) }, [x, y, z])
  const picture = async name => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }) }
  const look = pitch => page.evaluate(pitch => window.toyDevice.quaternion.set(Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)), pitch)
  const rect = (x, y, width, height) => ({ x, y, width, height }), MAIN = rect(32, 150, 704, 58), after = process.env.TOY_BUILD === 'after'
  const cdp = await context.newCDPSession(page)
  await page.evaluate(() => { const t = window.__toys, u = t.update.bind(t); window.toyMs = []; t.update = (...a) => { const s = performance.now(); u(...a); window.toyMs.push(performance.now() - s) } })
  const measure = async (name, n, drive) => {
    const ms = await page.evaluate(async ([n, drive]) => {
      const t = window.__toys, frame = () => new Promise(resolve => window.toySession.requestAnimationFrame(resolve)), ids = ['juggling-club', 'laser', 'juggling-ball', 'superball']
      window.toyMs.length = 0
      for (let i = 0; i < n; i++) {
        if (drive) { if (i % 3 === 0) t.call(ids[(i / 3) % 4], 'right'); else if (i % 3 === 2 && t.hands.right) t.drop('right'); const balls = t.open().balls.balls, e = t.scenery.eyes; for (let k = 0; k < 2; k++) balls.shoot([e.x, e.y, e.z], [Math.sin(i + k), -0.2, Math.cos(i + k)]) }
        await frame()
      }
      return [...window.toyMs]
    }, [n, drive])
    const end = await told(); ms.sort((a, b) => a - b); const q = k => ms[Math.min(ms.length - 1, Math.floor(ms.length * k))].toFixed(2)
    console.log('COST', process.env.TOY_BUILD, name, 'frames', ms.length, 'mean', (ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(3), 'median', q(.5), 'p95', q(.95), 'loose', end.loose, 'balls', end.balls, 'knocks', end.knocks)
  }
  for (const rate of [1, 6]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate })
    await page.evaluate(() => window.__toys.press('away')); await frames(4)
    await measure('x' + rate + ' busy, floor only', rate === 1 ? 150 : 90, true)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await page.waitForFunction(() => { const t = window.__toys; return !t.open().balls.balls.list.length && t.loose.every(one => one.rest >= 1) }, null, { polling: 200, timeout: 90000 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate }); await measure('x' + rate + ' twelve at rest', 60, false)
  }
  if (after) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    await tap(await openTab(page, 'comfort')); await tap(rect(32, 462, 704, 42)); await tap(rect(32, 455, 210, 47))
    await page.evaluate(() => { window.testRoom = true }); await tap(MAIN); await page.waitForFunction(() => JSON.parse(document.querySelector('#world').dataset.arRoom).phase === 'found'); await tap(MAIN)
    await page.waitForFunction(() => document.querySelector('#world').dataset.arToyContact === 'floor-and-room')
    for (const rate of [1, 6]) { await cdp.send('Emulation.setCPUThrottlingRate', { rate }); await measure('x' + rate + ' busy, whole room', rate === 1 ? 150 : 90, true) }
  }
  assert.deepEqual(errors, [])
} finally { await browser.close() }
