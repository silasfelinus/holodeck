/** Targeted real-entry check: run with a local Holodeck Vite origin and optional IWER UMD bundle. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { SHELVES, shelfOf } from '../../../packages/toys/items.ts'
import { AR_BUTTON } from '../src/arControl.ts'
import { toySpots } from '../src/toyTablet.ts'
import { goTo, openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_TOY_TEST_ORIGIN ?? 'http://127.0.0.1:5190')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
const browser = await chromium.launch({
  executablePath: process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const spots = toySpots({ shelves: SHELVES, cards: shelfOf('party').map(id => ({ id })), out: 1 }, false)
const at = key => { const one = spots.find(spot => spot.key === key); assert.ok(one, key); return one }
const state = page => page.locator('#world').evaluate(world => {
  const data = JSON.parse(world.dataset.toys)
  return { ...data.party.bubbleToys, hand: data.right, loose: data.loose }
})
const check = (page, fn, arg = null) => page.waitForFunction(new Function('arg', `
  const data = JSON.parse(document.querySelector('#world').dataset.toys ?? 'null')
  return !!data && (${fn})({ ...data.party.bubbleToys, hand: data.right, loose: data.loose }, arg)
`), arg, { timeout: 65000, polling: 200 })
async function context(xr = false, ar = false) {
  const context = await browser.newContext({ viewport: { width: 900, height: 600 } })
  await tabletAway(context)
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin.origin) return route.abort()
    // The local toy fixture doesn't need the live catalogue, sets or illustrations.
    if (/^\/(api|holodeck\/sets|images\/holodeck)\//.test(url.pathname)) return route.fulfill({ status: 404, body: '{}' })
    return route.continue()
  })
  if (xr) await context.addInitScript({ content: await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8') + `
    ;(() => {
      const device = new IWER.XRDevice(IWER.${ar ? 'metaQuest3' : 'metaQuest2'})
      device.installRuntime({ forceInstall: true })
      window.__holodeckTestDevice = device
      const request = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (...args) => {
        const session = await request(...args)
        if (args[0] === 'immersive-vr' || args[0] === 'immersive-ar') window.__holodeckTestSession = session
        return session
      }
    })()
  ` })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load' })
  try { await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 1, null, { timeout: 65000 }) }
  catch (error) {
    const status = await page.evaluate(() => ({ frames: document.querySelector('#world')?.dataset.renderedFrames,
      text: document.querySelector('#status')?.textContent }))
    throw new Error(JSON.stringify({ status, errors }), { cause: error })
  }
  return { page, context, errors }
}
async function enterShelf(page, tap) {
  await tablet(page, true)
  await tap(await openTab(page, 'items'))
  await tap(at('shelf-party'))
}
async function machine(page, tap, frames) {
  await tap(at('item-bubble-machine'))
  await check(page, 's => s.running && s.placed && s.live > 1 && s.hand === "none"')
  const wind = key => {
    const spot = toySpots({ shelves: SHELVES, cards: shelfOf('party').map(id => ({ id })), wind: { direction: 0, strength: 0 } }, false)
      .find(spot => spot.key === key)
    assert.ok(spot, key)
    return spot
  }
  await tap(wind('wind-direction'))
  await tap(wind('wind-strength'))
  await check(page, 's => s.wind[0] === 1 && s.wind[1] === 1')
  await tap(at('item-bubble-machine'))
  await check(page, 's => s.placed && !s.running')
  const count = (await state(page)).emitted
  if (frames) await frames(3)
  else await check(page, 's => s.live === 0')
  assert.equal((await state(page)).emitted, count)
  await tap(at('item-bubble-machine'))
  await check(page, '(s,n) => s.running && s.emitted > n', count)
  await tap(at('away'))
  await check(page, 's => !s.placed && s.live === 0 && s.wind[0] === 0 && s.wind[1] === 0')
}
async function desktop() {
  const { page, context: session, errors } = await context()
  const tap = spot => press(page, spot)
  await enterShelf(page, tap)
  await machine(page, tap)
  await tap(at('item-bubble-gun'))
  await check(page, 's => s.hand === "bubble-gun"')
  const count = (await state(page)).emitted
  const world = page.locator('#world'), box = await world.boundingBox()
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.45)
  assert.equal((await state(page)).emitted, count)
  await page.mouse.down()
  await check(page, '(s,n) => s.emitted >= n + 2 && s.live >= 2', count)
  await page.mouse.up()
  await world.focus(); await page.keyboard.press('g')
  await check(page, 's => s.hand === "none" && s.loose > 0')
  const before = (await state(page)).emitted
  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.45)
  assert.equal((await state(page)).emitted, before)
  await tap(at('item-bubble-machine'))
  await check(page, 's => s.running && s.live > 0')
  await goTo(page, 'sunset')
  await check(page, 's => !s.placed && s.live === 0 && s.loose === 0')
  assert.deepEqual(errors, [])
  await session.close()
  console.log('PASS desktop Assets → Party, auto machine, hand-only trigger, release, and Place navigation cleanup')
}
async function quest() {
  const { page, context: session, errors } = await context(true)
  await page.locator('#enter').evaluate(button => button.click())
  await page.waitForFunction(() => !!window.__holodeckTestSession)
  const tap = ({ x, y, width, height }) => page.locator('#tablet-face').evaluate((face, [x, y]) => {
    const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: box.left + x / 768 * box.width, clientY: box.top + y / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
  }, [x + width / 2, y + height / 2])
  const trigger = value => page.evaluate(value => window.__holodeckTestDevice.controllers.right.updateButtonValue('trigger', value), value)
  await enterShelf(page, tap)
  const frames = n => page.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise(resolve => window.__holodeckTestSession.requestAnimationFrame(resolve)) }, n)
  try { await machine(page, tap, frames) } catch (error) {
    const snapshot = await page.locator('#world').evaluate(world => ({ toys: world.dataset.toys, page: world.dataset.xrTabletPage, holder: world.dataset.xrTabletHolder, room: world.dataset.place, status: document.querySelector('#status')?.textContent }))
    throw new Error(JSON.stringify(snapshot), { cause: error })
  }
  console.log('Quest machine placed, auto emitted, stopped, restarted, and put away')
  await trigger(1)
  await tap(at('item-bubble-gun'))
  await check(page, 's => s.hand === "bubble-gun"')
  const count = (await state(page)).emitted
  await frames(3)
  assert.equal((await state(page)).emitted, count, 'pre-held trigger must not fire the newly equipped toy')
  await trigger(0)
  await page.evaluate(() => new Promise(resolve => window.__holodeckTestSession.requestAnimationFrame(resolve)))
  await trigger(1)
  await check(page, '(s,n) => s.emitted >= n + 2 && s.live > 0', count)
  console.log('Quest held toy emits only after a fresh right trigger')
  await trigger(0)
  await page.evaluate(() => window.__holodeckTestSession.end())
  await check(page, 's => s.hand === "none" && s.live === 0 && !s.placed')
  assert.deepEqual(errors, [])
  await session.close()
  console.log('PASS emulated Quest 2 Assets → Party, machine start/stop, fresh trigger, XR exit cleanup')
}
async function questAr() {
  const { page, context: session, errors } = await context(true, true)
  await tablet(page, true)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletAr === 'ready')
  await press(page, AR_BUTTON)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletAr === 'active')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrTool === 'tablet')
  const tap = ({ x, y, width, height }) => page.locator('#tablet-face').evaluate((face, [u,v]) => {
    const box = face.getBoundingClientRect()
    const input = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: box.left + u / 768 * box.width, clientY: box.top + v / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, input))
  }, [x + width / 2, y + height / 2])
  await tap(await openTab(page, 'items'))
  await tap(at('shelf-party'))
  const frames = n => page.evaluate(async n => {
    for (let i = 0; i < n; i++) await new Promise(resolve => window.__holodeckTestSession.requestAnimationFrame(resolve))
  }, n)
  await machine(page, tap, frames)
  assert.deepEqual(errors, [])
  await session.close()
  console.log('PASS emulated Quest 3 AR stationary Bubble Machine: place, run, change both wind controls, stop, restart and clear')
}
try {
  if (process.argv.includes('--ar-only')) await questAr()
  else {
    if (!process.argv.includes('--xr-only')) await desktop()
    if (process.env.HOLODECK_IWER_BUNDLE) await quest()
  }
} finally { await browser.close() }
