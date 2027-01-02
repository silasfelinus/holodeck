/** The deck of cards to hold (Conductor holodeck/t-205) in a real browser: with a mouse, with a finger, and in an
 * emulated headset in VR and in AR. HOLODECK_SCREENSHOT_DIR keeps pictures of it. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { AR_BUTTON } from '../src/arControl.ts'
import { stickTwice } from './stick-twice.mjs'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_DECK_TEST_ORIGIN ?? 'http://127.0.0.1:5198'), shots = process.env.HOLODECK_SCREENSHOT_DIR
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
const parts = (process.env.HOLODECK_DECK_PARTS ?? 'page,phone,vr,ar').split(',')
const DECKS = { x: 578, y: 456, width: 158, height: 46 }, HOLD = { x: 560, y: 200, width: 176, height: 40 }, ROBOTS = { x: 298, y: 154, width: 150, height: 42 }, LAY = { x: 316, y: 244, width: 136, height: 42 }, RESET = { x: 634, y: 154, width: 102, height: 42 }
const browser = await chromium.launch({ executablePath: process.env.HOLODECK_TEST_CHROMIUM, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] })
const iwer = process.env.HOLODECK_IWER_BUNDLE ? await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8') : null

async function open(part, viewport, phone = false) {
  const context = await browser.newContext({ viewport, hasTouch: phone, isMobile: phone }), errors = []
  await tabletAway(context)
  await context.route('**/*', route => { const url = new URL(route.request().url()); return url.origin !== origin.origin ? route.abort() : url.pathname.startsWith('/api/art/') || url.pathname.startsWith('/holodeck/sets/') ? route.fulfill({ status: 404, body: '' }) : route.continue() })
  if (part === 'vr' || part === 'ar') await context.addInitScript({ content: iwer + `
    ;(() => {
      const device = window.deckDevice = window.__holodeckTestDevice = new IWER.XRDevice(IWER.metaQuest3)
      device.stereoEnabled = false; device.installRuntime({ forceInstall: true })
      const request = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (mode, options) => window.deckSession = window.__holodeckTestSession = await request(mode, options)
    })()` })
  const page = await context.newPage(), world = page.locator('#world')
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message) })
  // A shader that does not compile is no page error, and would leave nothing to hold.
  page.on('console', message => { if (/shader|glsl|unable to compile/i.test(message.text())) { errors.push(message.text()); console.error(message.text()) } })
  page.setDefaultTimeout(60000)
  await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load', timeout: 100000 })
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10, null, { timeout: 95000 })
  const cards = () => world.evaluate(world => JSON.parse(world.dataset.toys ?? '{}').cards)
  const expect = (what, test, arg) => page.waitForFunction(new Function('arg', `const c = JSON.parse(document.querySelector('#world').dataset.toys ?? '{}').cards; return !!c && (${test})(c, arg)`), arg, { polling: 100, timeout: 60000 })
    .catch(async error => { console.error('Expected', what, 'saw', JSON.stringify(await cards())); throw error })
  const shot = async name => { if (shots) await page.screenshot({ path: join(shots, part + '-' + name + '.jpg'), type: 'jpeg', quality: 80 }) }
  const done = async () => { assert.deepEqual(errors, []); await context.close(); console.log('PASS', part) }
  return { page, world, cards, expect, shot, done }
}

/** Mouse or finger: the cards lie on the felt before the picture. */
async function onPage(part) {
  const phone = part === 'phone', { page, world, cards, expect, shot, done } = await open(part, phone ? { width: 390, height: 844 } : { width: 1280, height: 760 }, phone)
  const face = async spot => { const box = await page.locator('#tablet-face').boundingBox(), x = box.x + (spot.x + spot.width / 2) / 768 * box.width, y = box.y + (spot.y + spot.height / 2) / 512 * box.height; if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y) }
  await tablet(page, true); await face(await openTab(page, 'items')); await face(DECKS); await face(HOLD)
  await expect('the deck in the hand', 'c => c.where === "right" && c.pile === 52 && c.shown > 0')
  if (!phone) await shot('tablet')
  await tablet(page, false)
  const click = async (x, y) => { const box = await world.boundingBox(), at = [box.x + box.width * x, box.y + box.height * y]; if (phone) await page.touchscreen.tap(...at); else { await page.mouse.move(...at); await page.waitForTimeout(150); await page.mouse.click(...at, { delay: 120 }) } await page.waitForTimeout(900) }
  await page.waitForTimeout(600)
  const pile = phone ? [0.83, 0.83] : [0.83, 0.8], felt = [[0.4, 0.55], [0.55, 0.55]]
  for (let i = 1; i <= 3; i++) { await click(...pile); await expect('a card drawn', '(c, i) => c.left === i', i) }
  for (const [i, at] of felt.entries()) { await click(...at); await expect('one dealt', '(c, i) => c.felt === i', i + 1) }
  assert.equal((await cards()).up, 0, 'dealt with their backs up')
  await click(...felt[0]); await expect('one turned over', 'c => c.up === 1 && c.down === 2')
  await shot('play')
  if (!phone) { await world.focus(); await page.keyboard.press('t'); await expect('a shuffle', 'c => c.shuffles === 1'); await page.waitForTimeout(250); await shot('shuffle') }
  await tablet(page, true); await face(LAY); await expect('all of them laid out', 'c => c.down === 52 && c.up === 52 && c.pile === 0'); await page.waitForTimeout(1500); await shot('all')
  await face(ROBOTS); await expect('the other deck', 'c => c.deck === "robots" && c.pile === 54 && c.down === 0')
  await face(HOLD); await expect('it put away', 'c => c.where === "away" && c.shown === 0')
  await done()
}

/** Two controllers. */
async function inHeadset(part) {
  assert.ok(iwer, 'HOLODECK_IWER_BUNDLE')
  const { page, world, cards, expect, shot, done } = await open(part, { width: 1000, height: 640 })
  await tablet(page, true)
  if (part === 'ar') {
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletAr === 'ready')
    await press(page, AR_BUTTON)
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.arToyContact === 'floor-only')
  } else {
    await page.locator('#enter').click()
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrPresentation === 'vr')
    await stickTwice(page)
  }
  const tap = spot => page.locator('#tablet-face').evaluate((face, { x, y, width, height }) => { const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: box.left + (x + width / 2) / 768 * box.width, clientY: box.top + (y + height / 2) / 512 * box.height }; for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at)) }, spot)
  const frames = n => page.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise((resolve, reject) => { const late = setTimeout(() => reject(Error('No XR frame')), 15000); window.deckSession.requestAnimationFrame(() => { clearTimeout(late); resolve() }) }) }, n)
  const button = async (side, name, value, wait = 3) => { await page.evaluate(([side, name, value]) => window.deckDevice.controllers[side].updateButtonValue(name, value), [side, name, value]); await frames(wait) }
  /** Short: a trigger that is held deals one after the other. */
  const click = async (side, name) => { await button(side, name, 1, 1); await button(side, name, 0) }
  /** Beside the head, a metre and a bit up; `down` turns it toward the floor. */
  const move = async (side, x, y, z, down = 0) => { await page.evaluate(([side, x, y, z, down]) => { const d = window.deckDevice, c = d.controllers[side]; c.position.set(d.position.x + x, y, d.position.z + z); c.quaternion.set(-Math.sin(down / 2), 0, 0, Math.cos(down / 2)) }, [side, x, y, z, down]); await frames(4) }
  await page.evaluate(() => window.deckDevice.quaternion.set(-Math.sin(0.25), 0, 0, Math.cos(0.25)))
  await tap(await openTab(page, 'items')); await tap(DECKS); await tap(HOLD)
  const holder = await world.getAttribute('data-xr-tablet-holder'); if (holder) await stickTwice(page, holder)
  await move('right', 0.16, 1.2, -0.38); await move('left', -0.2, 1.2, -0.38)
  await expect('the deck in the right hand', 'c => c.where === "right" && c.pile === 52 && c.shown === 1')
  for (let i = 1; i <= 3; i++) { await move('left', 0.12, 1.22, -0.42); await click('left', i % 2 ? 'squeeze' : 'trigger'); await expect('a card in the left hand', '(c, i) => c.left === i', i); await move('left', -0.16, 1.24, -0.4) }
  await frames(25); await shot('fan')
  await click('left', 'trigger'); await expect('the hand turned over', 'c => c.flips === 1'); await click('left', 'trigger'); await expect('and back', 'c => c.flips === 2')
  await move('right', 0.16, 1.2, -0.38, 0.9); await click('right', 'trigger'); await expect('one dealt to the floor', 'c => c.down >= 1 && c.air === 0 && c.up === 0 && Math.abs(c.last[1]) < 0.2'); const { down } = await cards()
  if (part === 'ar') {
    // A real table, which nobody told it of.
    await move('left', -0.16, 0.78, -0.5); await button('left', 'squeeze', 1); await page.waitForTimeout(500); await button('left', 'squeeze', 0)
    await expect('three laid on the table that is there', '(c, down) => c.left === 0 && c.down === down + 3 && c.up === 3 && c.tops === 1', down); await frames(20); await shot('table')
  } else {
    await move('left', -0.16, 0.3, -0.5); await button('left', 'squeeze', 1); await page.waitForTimeout(500); await button('left', 'squeeze', 0)
    await expect('three laid on the floor', '(c, down) => c.left === 0 && c.down === down + 3 && c.up === 3 && c.tops === 0', down)
  }
  await move('right', 0.16, 1.2, -0.38); await click('right', 'a-button'); await expect('a shuffle', 'c => c.shuffles === 1'); await shot('shuffle')
  await tap(LAY); await expect('the tablet lays them all out', 'c => c.down === 52 && c.pile === 0'); await frames(30); await shot('all')
  await tap(RESET); await expect('a new deck', 'c => c.pile === 52 && c.down === 0')
  await page.evaluate(() => window.deckSession.end())
  await expect('nothing left behind', 'c => c.where === "away" && c.shown === 0')
  await done()
}
try { for (const part of parts) await (part === 'vr' || part === 'ar' ? inHeadset : onPage)(part) } finally { await browser.close() }
