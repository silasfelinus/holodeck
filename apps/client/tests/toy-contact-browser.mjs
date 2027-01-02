/** Toys that knock into each other, in an emulated Quest in AR and on the page (docs/toy-contact.md). */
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
    navigator.xr.requestSession = async (mode, options) => { const session = await request(mode, options); if (mode === 'immersive-ar') window.toySession = window.__holodeckTestSession = session; return session }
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
  await tap(await openTab(page, 'items')); await key('shelf-toys'); await key('right')
  // Three clubs, set down on their feet.
  for (const [i, x] of [-0.16, 0, 0.16].entries()) {
    await move(x, 0.075, -1.5); await key('item-juggling-club'); await until('a club in the hand', () => JSON.parse(document.querySelector('#world').dataset.toys ?? '{}').right === 'juggling-club'); await frames(8)
    await button('squeeze', 1); await frames(3); await button('squeeze', 0)
    await page.waitForFunction(n => JSON.parse(document.querySelector('#world').dataset.toys ?? '{}').standing === n, i + 1, { polling: 60 }).catch(async error => { console.error('standing', await told()); throw error })
    await move(x, 1, -0.4); await frames(3)
  }
  console.log('PASS three clubs set down on their feet stand there')
  await look(-0.62); await frames(4); await picture('clubs-stand')
  const before = (await told()).knocks
  await move(0, 0.07, -0.5); await key('item-superball'); await until('the launcher', () => JSON.parse(document.querySelector('#world').dataset.toys ?? '{}').right === 'superball'); await frames(24)
  await button('trigger', 1); await frames(2); await button('trigger', 0)
  await until('a club to fall', () => JSON.parse(document.querySelector('#world').dataset.toys ?? '{}').standing < 3)
  await frames(6); await picture('clubs-fall')
  const after = await told()
  assert.ok(after.knocks > before, 'heard'); assert.equal(after.loose, 3)
  await move(0.25, 1, -0.3); await frames(40); await picture('clubs-down')
  console.log('PASS one superball knocks a club down', JSON.stringify({ knocks: after.knocks - before, standing: after.standing }))
  await key('away'); await until('nothing about', () => { const t = JSON.parse(document.querySelector('#world').dataset.toys ?? '{}'); return t.loose === 0 && t.right === 'none' })
  assert.deepEqual(errors, [])
  console.log('PASS Put away clears them, and nothing went wrong on the way')
} finally { await browser.close() }
