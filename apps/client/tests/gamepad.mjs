// The page played with a gamepad and with the keyboard alone (Conductor holodeck/t-159), and the
// maps of the controls on the tablet. The gamepad is a stand-in that the page's own reader asks.
import assert from 'node:assert/strict'
import { until } from './city-town.mjs'
import { goTo, press as pressFace, show, tablet, tap } from './page-tools.mjs'
import { ControlsPages, controlsSpots } from '../src/controlsMap.ts'
import { Bindings } from '../src/rebind.ts'
import { PAD_BUTTONS } from '../src/controls.ts'

const world = (page, key) => page.evaluate(key => document.querySelector('#world').dataset[key] ?? '', key)
const at = async page => ({ x: Number(await world(page, 'cameraX')), z: Number(await world(page, 'cameraZ')) })
const frames = (page, count = 2) => page.evaluate(count => new Promise(resolve => { const tick = () => count-- > 0 ? requestAnimationFrame(tick) : resolve(); tick() }), count)
const press = async (page, button) => { for (const down of [true, false]) { await page.evaluate(([i, down]) => { window.__pad.buttons[i] = { pressed: down, touched: down, value: Number(down) } }, [PAD_BUTTONS[button], down]); await frames(page) } }
const push = (page, ...axes) => page.evaluate(axes => { window.__pad.axes = axes }, axes)

export async function playByGamepad(page) {
  const canvas = page.locator('#world')
  await page.evaluate(() => {
    window.__pad = { index: 0, id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.__pad, null, null, null] })
  })
  assert.equal(await page.locator('#aim-ring').isVisible(), false)
  // Ahead, then turned right round and ahead again: that is back.
  const start = await at(page)
  await push(page, 0, -1, 0, 0)
  try { await until(page, 'a walk by the left stick', z => Number(document.querySelector('#world').dataset.cameraZ) > z + 0.6, start.z) } finally { await push(page, 0, 0, 0, 0) }
  assert.equal(await world(page, 'playedBy'), 'pad xbox')
  assert.equal(await page.locator('#aim-ring').isVisible(), true, 'a ring says what the buttons press')
  await frames(page, 6)
  const there = await at(page)
  await push(page, 0, 0, 1, 0); await page.waitForTimeout(1250); await push(page, 0, 0, 0, 0)
  await push(page, 0, -1, 0, 0)
  try { await until(page, 'the right stick turned them', ({ x, z }) => { const d = document.querySelector('#world').dataset; return Math.hypot(Number(d.cameraX) - x, Number(d.cameraZ) - z) > 0.5 }, there) } finally { await push(page, 0, 0, 0, 0) }
  const to = await at(page), way = Math.abs(Math.atan2(to.x - there.x, to.z - there.z))
  assert.ok(way > 0.35, 'it is another way than before: ' + way)
  // View is the map of the place and the thing in hand; the cross and A work the tablet, and B gives the picture back.
  await press(page, 'view')
  assert.equal(await world(page, 'xrTabletPage'), 'controls'); assert.equal(await world(page, 'controlsMap'), 'pad walk')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tablet-face')
  const focus = () => page.locator('#tablet-face').getAttribute('data-on')
  assert.equal(await page.locator('#tablet-mark').isVisible(), true); assert.equal(await focus(), 'scheme-motion')
  // A press that lasts, as it does where frames are slow, goes on by itself: so up or down until it is there.
  const column = ['scheme-motion', 'scheme-touch', 'scheme-keys', 'scheme-mouse', 'scheme-pad']
  for (let i = 0; i < 12 && await focus() !== 'scheme-keys'; i++) await press(page, column.indexOf(await focus()) < 2 ? 'down' : 'up')
  assert.equal(await focus(), 'scheme-keys')
  await press(page, 'a'); assert.equal(await world(page, 'controlsMap'), 'keys walk')
  const before = await at(page)
  await push(page, 0, -1, 0, 0); await frames(page, 4); await push(page, 0, 0, 0, 0)
  assert.deepEqual(await at(page), before, 'the stick is the tablet\'s now')
  await press(page, 'rb'); assert.equal(await world(page, 'xrTabletPage'), 'powers')
  await press(page, 'b')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'world'); assert.equal(await page.locator('#tablet-mark').isVisible(), false)
  await tap(page, '#reset')
  await until(page, 'the start again', z => Math.abs(Number(document.querySelector('#world').dataset.cameraZ) - z) < 0.1, start.z)
  // The keyboard alone: an arrow looks and walks nobody, M is the tablet, and the arrows then move its highlight.
  await canvas.focus()
  const stood = await at(page)
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(250); await page.keyboard.up('ArrowRight'); await frames(page)
  assert.deepEqual(await at(page), stood); assert.equal(await world(page, 'playedBy'), 'keys xbox')
  await page.keyboard.press('m'); await frames(page); assert.equal(await page.locator('#tablet-mark').isVisible(), true)
  await page.keyboard.press('/'); await frames(page); assert.equal(await world(page, 'controlsMap'), 'keys walk')
  await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => document.activeElement.id), 'world')
  // Its way in from the page's own menu, and a mouse again: no ring, and the mouse's map.
  await page.mouse.move(300, 300); await page.mouse.move(340, 320); await frames(page)
  assert.equal(await page.locator('#aim-ring').isVisible(), false)
  await show(page, '#more-panel'); await page.locator('#more-panel [data-controls]').click()
  assert.equal(await world(page, 'controlsMap'), 'mouse walk')
  await otherKeys(page)
  await tap(page, '#reset')
  await tablet(page, false)
  console.log('PASS a gamepad and the keyboard alone: walking, looking, the tablet and its maps of the controls')
}
/** Walking on another key, the tablet on another, the gamepad's lowest button for its top one; kept, and put back. */
async function otherKeys(page) {
  // The same page, turned along with the real one: it says where everything is.
  const pages = new ControlsPages(new Bindings()), now = { place: 'walk', used: 'mouse', pad: 'xbox', walk: 'left', tablet: 'left', stranger: false, bare: false }
  const on = async key => { const spot = controlsSpots(pages.view(now)).find(spot => spot.key === key); assert.ok(spot, key); await pressFace(page, spot); pages.press(now, spot.x + spot.width / 2, spot.y + spot.height / 2); await frames(page) }
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('holodeck.controls.v1') ?? '{}')), key = async (name, code) => { await page.keyboard.press(name); pages.take(now, 'keys', code); await frames(page) }
  await on('scheme-keys'); await on('change'); await on('row-walk')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tablet-face', 'the next key is the tablet\'s')
  await key('i', 'KeyI')
  assert.deepEqual((await kept()).keys.walk, { KeyW: 'KeyI', KeyI: 'KeyW' }); assert.equal((await kept()).keys.city.KeyW, 'KeyI', 'and in the city')
  await on('row-tablet'); await key('Tab', 'Tab')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tablet-face', 'Tab went to the map, and the page stayed where it was')
  await on('scheme-pad'); await on('row-press'); await press(page, 'y'); pages.take(now, 'pad', 'y')
  assert.equal((await kept()).pad.walk.a, 'y')
  await on('scheme-keys')
  await page.locator('#world').focus()
  const from = await at(page)
  await page.keyboard.down('w'); await page.waitForTimeout(200); await page.keyboard.up('w'); await frames(page)
  assert.deepEqual(await at(page), from, 'W walks nobody now')
  await page.keyboard.down('i')
  try { await until(page, 'a walk by I', z => Number(document.querySelector('#world').dataset.cameraZ) > z + 0.4, from.z) } finally { await page.keyboard.up('i') }
  // The last of a step glides on for a few millimetres; a key still down would go on for much more than that.
  await frames(page, 6); const there = await at(page); await page.waitForTimeout(800); const rest = await at(page)
  assert.ok(Math.hypot(rest.x - there.x, rest.z - there.z) < 0.1, 'and lets go: ' + JSON.stringify([there, rest]))
  await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => document.activeElement.id), 'tablet-face')
  await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => document.activeElement.id), 'world')
  // The keys went along to other places too, and the one button did not.
  for (const key of ['scheme-keys', 'reset', 'reset', 'scheme-pad', 'reset']) await on(key)
  assert.deepEqual(await kept(), { keys: {}, pad: {} })
  await on('change')
  await page.mouse.move(300, 300); await page.mouse.move(340, 320)
  console.log('PASS keys and a gamepad\'s buttons are given other work on the map of the controls, and it is kept and put back')
}
/** In the city: up on the jetpack with A, a fireball with RT at the middle, and the next power along. */
export async function flyByGamepad(page) {
  // From the ground, and looking down a little: higher up is a ring of signs, and a press on one of those goes there.
  await goTo(page, 'city'); await frames(page)
  const from = await world(page, 'superfamousAt')
  await push(page, 0, -1, 0, 0)
  try { await until(page, 'a walk in the city by the stick', from => { const [a, b] = [from, document.querySelector('#world').dataset.superfamousAt].map(at => at.split(',').map(Number)); return Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.5 }, from, 30000) } finally { await push(page, 0, 0, 0, 0) }
  const casts = Number(await world(page, 'superfamousCasts'))
  await push(page, 0, 0, 0, 0.6); await page.waitForTimeout(250); await push(page, 0, 0, 0, 0); await frames(page)
  await press(page, 'rt')
  await until(page, 'a fireball by RT', casts => Number(document.querySelector('#world').dataset.superfamousCasts) > casts, casts, 20000)
  const low = Number((await world(page, 'superfamousAt')).split(',')[1])
  const hold = (button, down) => page.evaluate(([i, down]) => { window.__pad.buttons[i] = { pressed: down, touched: down, value: Number(down) } }, [PAD_BUTTONS[button], down])
  await hold('a', true)
  try { await until(page, 'up by A', low => Number(document.querySelector('#world').dataset.superfamousAt.split(',')[1]) > low + 2, low, 30000) } finally { await hold('a', false) }
  // Fire and the jetpack are where they all start; the keys choose them by number, and again at the end.
  await page.locator('#world').focus(); await page.keyboard.press('7'); await page.keyboard.press('1')
  const act = await world(page, 'superfamousAct'), move = await world(page, 'superfamousMove')
  await press(page, 'right'); assert.notEqual(await world(page, 'superfamousAct'), act, 'the next power')
  await press(page, 'left'); assert.notEqual(await world(page, 'superfamousMove'), move, 'the next way to move')
  await page.keyboard.press('7'); await page.keyboard.press('1')
  assert.equal(await world(page, 'superfamousAct'), act); assert.equal(await world(page, 'superfamousMove'), move)
  await page.evaluate(() => { window.__pad = null }); await page.mouse.move(300, 300); await page.mouse.move(340, 320)
  await goTo(page, 'city'); await frames(page)
  console.log('PASS a gamepad flies, throws and changes powers in the city')
}
