/** Targeted AR tablet + controller proof, run against a built local preview with IWER. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { SHELVES, shelfOf } from '../../../packages/toys/items.ts'
import { AR_BUTTON } from '../src/arControl.ts'
import { toySpots } from '../src/toyTablet.ts'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'
import { stickTwice } from './stick-twice.mjs'

const origin = new URL(process.env.HOLODECK_AR_TEST_ORIGIN ?? 'http://127.0.0.1:5197')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
const iwer = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
const browser = await chromium.launch({ executablePath: process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 760 } })
  await tabletAway(context)
  await context.route('**/*', route => new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort())
  await context.addInitScript({ content: iwer + `
    ;(() => {
      const device = new IWER.XRDevice(IWER.metaQuest3)
      device.installRuntime({ forceInstall: true })
      window.__holodeckTestDevice = device
      const request = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (...args) => {
        const session = await request(...args)
        if (args[0] === 'immersive-ar') window.__holodeckTestSession = session
        return session
      }
    })()`
  })
  const page = await context.newPage(), errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (/unable to compile|shader compilation/i.test(message.text())) errors.push(message.text()) })
  await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load' })
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10, null, { timeout: 95000 })
  await tablet(page, true)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletAr === 'ready')
  await press(page, AR_BUTTON)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrPresentation === 'ar')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrTool === 'tablet')
  const spots = toySpots({ shelves: SHELVES, cards: shelfOf('party').map(id => ({ id })), brush: { color: 'Rainbow', erasing: false, saved: true }, limit: null, out: 0 }, false)
  const at = key => spots.find(s => s.key === key)
  const tap = ({ x, y, width, height }) => page.locator('#tablet-face').evaluate((face, [x, y]) => {
    const box = face.getBoundingClientRect()
    const pointer = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse',
      clientX: box.left + x / 768 * box.width, clientY: box.top + y / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, pointer))
  }, [x + width / 2, y + height / 2])
  const get = () => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.toys))
  const expect = (predicate, arg) => page.waitForFunction(
    new Function('arg', `const d=JSON.parse(document.querySelector('#world').dataset.toys ?? 'null'); return !!d && (${predicate})(d, arg)`), arg, { timeout: 35000 })
  const holder = await page.locator('#world').getAttribute('data-xr-tablet-holder')
  assert.ok(holder === 'left' || holder === 'right')
  const brushHand = holder === 'left' ? 'right' : 'left'
  await tap(await openTab(page, 'items')); await tap(at('shelf-party')); await tap(at(brushHand)); await tap(at('item-rainbow'))
  await tap(at('brush-color'))
  await expect('(s, hand) => s[hand].startsWith("rainbow") && s.party.ink === "Coral"', brushHand)
  const wave = () => page.evaluate(async side => {
    const device = window.__holodeckTestDevice, controller = device.controllers[side], p = device.position
    const frame = () => new Promise(resolve => window.__holodeckTestSession.requestAnimationFrame(resolve))
    const place = i => { controller.position.set(p.x + (side === 'left' ? -.25 : .25) + i * .025, p.y - .25, p.z - .55); controller.quaternion.set(0, 0, 0, 1) }
    place(0); await frame(); await frame()
    controller.updateButtonValue('trigger', 1)
    try { for (let i = 0; i < 16; i++) { place(i); await frame(); await frame() } }
    finally { controller.updateButtonValue('trigger', 0) }
  }, brushHand)
  // Use the actual immersed controller trigger, not a click on the flat canvas.
  await stickTwice(page, holder)
  await wave()
  await expect('s => s.party.paint >= 5')
  const painted = (await get()).party.paint
  await stickTwice(page, holder)
  await tap(at('brush-save'))
  await tap(at('brush-erase'))
  await expect('s => s.party.eraser')
  await stickTwice(page, holder)
  await wave()
  await expect('(s, old) => s.party.paint < old && s.party.strokes === 1', painted)
  await stickTwice(page, holder)
  await tap(at('brush-clear'))
  await expect('(s, hand) => s[hand].startsWith("rainbow") && s.party.paint === 0', brushHand)
  // Leave immersive tracking entirely, then reload the app: the slot persists but the room pose did not.
  await page.evaluate(() => window.__holodeckTestSession.end())
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10, null, { timeout: 95000 })
  await tablet(page, true)
  await press(page, await openTab(page, 'items'))
  await press(page, at('shelf-party'))
  await press(page, at('item-rainbow'))
  await expect('s => s.party.paint === 0')
  await press(page, at('brush-open'))
  await expect('(s, count) => s.party.paint === count', painted)
  assert.deepEqual(errors, [])
  console.log('PASS simulated Quest AR: Assets tablet palette, controller stroke, tip erase, drawing-only clear, saved drawing after tracking exit and reload, no errors.')
} finally { await browser.close() }
