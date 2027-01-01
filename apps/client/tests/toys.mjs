import { stickTwice } from './stick-twice.mjs'
// The items of the tablet's Assets tab (Conductor holodeck/t-158): called up, fired, let go of and
// taken up again, and a horde to try one on, with a mouse and in an emulated headset.
import assert from 'node:assert/strict'
import { pageOf, press, tablet, tabsOf, tap } from './page-tools.mjs'
import { until } from './city-town.mjs'
import { tabWidth, TAB_X } from '../src/toolkitState.ts'
import { toySpots } from '../src/toyTablet.ts'
import { SHELVES, shelfOf } from '../../../packages/toys/items.ts'

const tab = async (page, id) => { const tabs = await tabsOf(page); return { x: TAB_X(tabs.indexOf(id), tabs.length), y: 85, width: tabWidth(tabs.length), height: 64 } }
const spots = shelf => toySpots({ shelves: SHELVES, cards: shelfOf(shelf).map(id => ({ id })), board: {}, horde: {}, limit: 24, out: 1 }, false)
const spot = key => [...spots('toys'), ...spots('party')].find(spot => spot.key === key)
const has = (page, what, test, arg, ms) => until(page, what, new Function('arg', `const toys = JSON.parse(document.querySelector('#world').dataset.toys ?? 'null'); return !!toys && (${test})(toys, arg)`), arg, ms)
const now = page => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.toys))

/** On the page, standing in the hall: the pointer shoots. */
export async function playWithToys(page, shot = async () => {}) {
  await tablet(page, true)
  await press(page, await tab(page, 'items'))
  assert.equal(await pageOf(page), 'items', 'the Assets tab opens on the items')
  await press(page, spot('shelf-toys')); await press(page, spot('item-superball'))
  await has(page, 'the launcher in the right hand', "toys => toys.right === 'superball'")
  await shot('tab')
  const world = page.locator('#world'), box = await world.boundingBox(), aim = (x, y) => page.mouse.move(box.x + box.width * x, box.y + box.height * y)
  await aim(0.5, 0.42); await page.mouse.down()
  await has(page, 'balls in the air', 'toys => toys.balls >= 3')
  await shot('balls')
  await page.mouse.up()
  await press(page, spot('horde'))
  await has(page, 'the first of the horde', 'toys => toys.horde >= 1 && toys.foes > 0', undefined, 60000)
  // At whoever is nearest the middle of the picture. Nobody there to be hit yet: at the middle.
  // Back from the tablet onto the picture first: a press belongs to whatever it began on.
  await world.focus(); await aim(0.5, 0.45); await page.mouse.down()
  for (let i = 0; i < 240; i++) {
    const { score, seen, horde } = await now(page)
    if (score > 0) break
    assert.ok(horde >= 0, 'nobody is had before the first is hit')
    await aim(...(seen ?? [0.5, 0.5]).map(at => Math.min(0.97, Math.max(0.03, at)))); await page.waitForTimeout(200)
  }
  assert.ok((await now(page)).score > 0, 'the horde can be hit')
  await shot('horde')
  await page.mouse.up()
  await press(page, spot('horde'))
  await has(page, 'the horde called off', 'toys => toys.horde === -1')
  await shot('board')
  await world.focus(); await page.keyboard.press('g')
  await has(page, 'it on the floor', "toys => toys.right === 'none' && toys.loose === 1")
  await page.keyboard.press('g')
  await has(page, 'it back in the hand', "toys => toys.right === 'superball' && toys.loose === 0")
  // The others, each in the same hand as it comes.
  await press(page, spot('item-laser')); await has(page, 'the laser gun', "toys => toys.right === 'laser'")
  await aim(0.45, 0.45); await page.mouse.down(); await page.waitForTimeout(700); await shot('laser'); await page.mouse.up()
  await press(page, spot('item-cat')); await has(page, 'the cat bazooka', "toys => toys.right === 'cat'")
  await aim(0.42, 0.4); await page.mouse.down()
  await has(page, 'a cat in the air', 'toys => toys.cats >= 2'); await shot('cats'); await page.mouse.up()
  await press(page, spot('away'))
  await has(page, 'nothing out', "toys => toys.right === 'none' && toys.loose === 0")
  await playParty(page, { world, aim, box, shot })
  await press(page, await tab(page, 'powers')); await tablet(page, false)
  // Holding fire and dragging looks round as well: back to the view they came with.
  await tap(page, '#reset')
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))))
  console.log('PASS the Assets tab puts a superball launcher in the hand: it fires, hits a horde that was asked for, is put down and taken up again; the laser gun and the cat bazooka after it')
}

/** The shelf of things for a party (Conductor resonance-worlds/t-031), on the page: the pointer waves what is waved, and the view stays where it is meanwhile. */
export async function playParty(page, { world, aim, shot }) {
  await press(page, spot('shelf-party'))
  const yaw = () => world.getAttribute('data-camera-yaw'), wave = async (from, to, begun = 'toys => true') => { await aim(...from); await page.waitForTimeout(500); await page.mouse.down(); await has(page, 'it begins', begun); for (let i = 1; i <= 8; i++) { await aim(from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8); await page.waitForTimeout(60) } }
  const facing = await yaw()
  await press(page, spot('item-sparkler')); await has(page, 'a sparkler', "toys => toys.right === 'sparkler'")
  await wave([0.3, 0.6], [0.6, 0.35]); await has(page, 'light that stays', 'toys => toys.party.trails >= 4'); await shot('sparkler'); await page.mouse.up()
  await press(page, spot('item-rainbow')); await has(page, 'the brush', "toys => toys.right === 'rainbow'")
  await wave([0.25, 0.5], [0.65, 0.4], 'toys => toys.party.strokes === 1'); await has(page, 'paint in the air', 'toys => toys.party.paint >= 4 && toys.party.strokes === 1'); await shot('rainbow'); await page.mouse.up()
  assert.equal(await yaw(), facing, 'painting does not turn the view')
  await press(page, spot('item-poi')); await aim(0.5, 0.45); await page.mouse.down(); await has(page, 'a poi that goes round', 'toys => toys.party.fast >= 3'); await shot('poi'); await page.mouse.up()
  await press(page, spot('item-confetti')); await aim(0.5, 0.35); await page.mouse.down(); await has(page, 'confetti', 'toys => toys.party.pops >= 1'); await shot('confetti'); await page.mouse.up()
  await press(page, spot('item-bubbles')); await aim(0.5, 0.45); await page.mouse.down(); await has(page, 'bubbles', 'toys => toys.party.bubbles >= 4'); await page.mouse.up(); await shot('bubbles')
  await press(page, spot('item-dancefloor')); await has(page, 'the box in the hand', "toys => toys.right === 'dancefloor'"); await aim(0.5, 0.6); await page.mouse.down(); await has(page, 'a dance floor', "toys => toys.right === 'none' && toys.party.floors === 1"); await page.mouse.up(); await shot('dancefloor')
  await press(page, spot('item-rainbow'))
  const brush = toySpots({ shelves: SHELVES, cards: [], brush: { color: 'Rainbow', erasing: false }, limit: null, out: 0 }, false)
  const control = key => brush.find(spot => spot.key === key)
  await press(page, control('brush-clear'))
  await has(page, 'only drawing cleared', 'toys => toys.right === "rainbow" && toys.party.paint === 0 && toys.party.floors === 1')
  await press(page, control('brush-color'))
  await has(page, 'solid coral selected', 'toys => toys.party.ink === "Coral" && !toys.party.eraser')
  await wave([0.25, 0.5], [0.65, 0.4], 'toys => toys.party.strokes >= 2')
  await has(page, 'solid ink in the air', 'toys => toys.party.paint >= 4'); await page.mouse.up()
  const beforeErase = (await now(page)).party.paint
  await press(page, control('brush-erase'))
  await has(page, 'tip eraser selected', 'toys => toys.party.eraser')
  await wave([0.25, 0.5], [0.65, 0.4]); await page.mouse.up()
  await has(page, 'eraser removes touched ink and leaves the dance floor', '(toys, count) => toys.party.paint < count && toys.party.floors === 1', beforeErase)
  await press(page, spot('away')); await has(page, 'all of it gone', 'toys => toys.loose === 0 && !toys.party.floors && !toys.party.bubbles && !toys.party.paint')
  console.log('PASS the Party shelf: a sparkler writes and a brush paints a rainbow in the air with a still view, a poi goes round, confetti, bubbles and a dance floor out of a box')
}

/** With a headset on, in the hall and with the tablet away. `window.__hands` is tablet-hands.mjs's. */
export async function playWithToysInXR(page, shot = async () => {}) {
  await tablet(page, true)
  // The emulator lies over the page, so these presses are made on the face itself.
  const tap = ({ x, y, width, height }) => page.locator('#tablet-face').evaluate((face, [x, y]) => {
    const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: box.left + x / 768 * box.width, clientY: box.top + y / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
  }, [x + width / 2, y + height / 2])
  const hold = (hand, button, value) => page.evaluate(([hand, button, value]) => window.__holodeckTestDevice.controllers[hand].updateButtonValue(button, value), [hand, button, value]), frames = count => page.evaluate(count => window.__hands.frames(count), count)
  await page.evaluate(() => window.__hands.ready())
  await tap(await tab(page, 'items')); await tap(spot('shelf-toys')); await tap(spot('right')); await tap(spot('item-superball'))
  await has(page, 'the launcher in the right hand', "toys => toys.right === 'superball'")
  await shot('xr-held')
  await hold('right', 'trigger', 1)
  try { await has(page, 'balls in the air', 'toys => toys.balls >= 3'); await shot('xr-balls') } finally { await hold('right', 'trigger', 0) }
  await tap(spot('horde'))
  await has(page, 'the first of the horde', 'toys => toys.horde >= 1 && toys.foes > 0', undefined, 60000)
  await until(page, 'the sticks open the tablet', () => document.querySelector('#world').dataset.xrTabletBy === 'sticks')
  await shot('xr-horde')
  await tap(spot('horde'))
  // The shortcut stows the tablet without taking the toy from the right hand.
  await stickTwice(page)
  await has(page, 'the launcher still in hand', "toys => toys.right === 'superball'")
  // A hand that closes and opens lets go; one that points at it and closes has it again.
  await hold('right', 'squeeze', 1); await frames(3); await hold('right', 'squeeze', 0)
  await has(page, 'it on the floor', "toys => toys.right === 'none' && toys.loose === 1")
  await page.evaluate(() => window.__holodeckTestDevice.controllers.right.quaternion.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)); await frames(30)
  await shot('xr-floor')
  await hold('right', 'squeeze', 1); await frames(1); await hold('right', 'squeeze', 0)
  await has(page, 'it taken up again', "toys => toys.right === 'superball' && toys.loose === 0")
  // A trampoline thrown at their own feet, by a hand that still points down.
  await tap(spot('item-trampoline')); await has(page, 'the trampoline in the hand', "toys => toys.right === 'trampoline'")
  await frames(4); await hold('right', 'trigger', 1); await frames(2); await hold('right', 'trigger', 0)
  await has(page, 'it open on the floor', "toys => toys.right === 'none' && toys.pads === 1")
  await has(page, 'somebody going up', 'toys => toys.up > 1.2'); await shot('xr-up')
  await tap(spot('away')); await has(page, 'nothing out', "toys => toys.right === 'none' && toys.pads === 0")
  await until(page, 'their feet on the floor', () => Number(document.querySelector('#world').dataset.xrPoseY) < 1.9)
  await playPartyInXR(page, { tap, hold, frames, shot })
  await tap(await tab(page, 'powers')); await tablet(page, false)
  await page.evaluate(() => window.__hands.ready())
  console.log('PASS in an emulated headset an item comes to the chosen hand, fires, waits while that hand has the tablet, and is dropped and taken up by the grip; a trampoline sends its wearer up and lets them down')
}

/** What is for a party, by trigger and by hand in the headset: the empty hand plays the paint and bursts a bubble, and feet play the floor. */
export async function playPartyInXR(page, { tap, hold, frames, shot }) {
  const at = (hand, right, up, ahead, turn = [0, 0, 0, 1]) => page.evaluate(([hand, right, up, ahead, turn]) => { const { position: p, controllers } = window.__holodeckTestDevice; controllers[hand].position.set(p.x + right, p.y + up, p.z - ahead); controllers[hand].quaternion.set(...turn) }, [hand, right, up, ahead, turn])
  const eyes = () => page.evaluate(() => { const { xrPoseX, xrPoseY, xrPoseZ } = document.querySelector('#world').dataset; return [xrPoseX, xrPoseY, xrPoseZ].map(Number) })
  // A hand that has the tablet is not empty: it is stowed for this, and given back afterwards.
  const holder = await page.evaluate(() => { const { xrTool, xrTabletHolder } = document.querySelector('#world').dataset; return xrTool === 'tablet' ? xrTabletHolder : null })
  if (holder) assert.notEqual(await stickTwice(page, holder), holder, 'the tablet is stowed')
  await at('left', -0.5, -0.5, 0.1); await at('right', -0.2, -0.2, 0.4)
  await tap(spot('shelf-party')); await tap(spot('right')); await tap(spot('item-rainbow')); await has(page, 'the brush in the right hand', "toys => toys.right === 'rainbow'"); await frames(2)
  await hold('right', 'trigger', 1)
  try { for (let i = 0; i <= 12; i++) { await at('right', -0.2 + i * 0.04, -0.2, 0.4); await frames(1) } } finally { await hold('right', 'trigger', 0) }
  await has(page, 'a stroke of paint', 'toys => toys.party.paint >= 8 && toys.party.strokes >= 1'); await frames(2); await at('right', 0.5, -0.4, 0.2); await shot('xr-paint')
  // The other hand through it, from below: it plays.
  for (let i = 0; i < 14 && !(await now(page)).party.strummed; i++) { await at('left', -0.1 + (i % 7) * 0.05, -0.32 + (i % 5) * 0.06, 0.55 + Math.floor(i / 5) * 0.05); await frames(2) }
  assert.ok((await now(page)).party.strummed > 0, 'an empty hand plays the paint')
  await at('left', -0.5, -0.5, 0.1)
  await tap(spot('item-poi')); await has(page, 'a poi', "toys => toys.right === 'poi'"); await hold('right', 'trigger', 1)
  try { await has(page, 'it goes round', 'toys => toys.party.fast >= 3'); await shot('xr-poi') } finally { await hold('right', 'trigger', 0) }
  // One in each hand, tip to tip.
  await tap(spot('left')); await tap(spot('item-sparkler')); await tap(spot('right')); await tap(spot('item-sparkler')); await has(page, 'two sparklers', "toys => toys.left === 'sparkler' && toys.right === 'sparkler'")
  await at('left', -0.1, -0.2, 0.4); await at('right', 0.1, -0.2, 0.4); await hold('left', 'trigger', 1); await hold('right', 'trigger', 1); await frames(6); await shot('xr-sparklers'); await hold('left', 'trigger', 0); await hold('right', 'trigger', 0)
  await tap(spot('left')); await tap(spot('item-sparkler')); await tap(spot('right')); await tap(spot('item-bubbles')); await has(page, 'an empty hand and the fish', "toys => toys.left === 'none' && toys.right === 'bubbles'")
  await at('right', 0.2, -0.2, 0.3); await frames(2); await hold('right', 'trigger', 1)
  try { await has(page, 'bubbles', 'toys => toys.party.bubbles >= 3') } finally { await hold('right', 'trigger', 0) }
  await has(page, 'one to burst', 'toys => !!toys.party.bubble'); await shot('xr-bubbles')
  // Whoever has turned on the way here has their own right and ahead: a small step to the side tells which.
  const aside = async by => { await page.evaluate(by => { window.__holodeckTestDevice.position.x += by }, by); await frames(3); return eyes() }
  const from = await eyes(), beside = await aside(0.2), far = Math.hypot(beside[0] - from[0], beside[2] - from[2]) || 1, right = [(beside[0] - from[0]) / far, (beside[2] - from[2]) / far]; await aside(-0.2)
  for (let i = 0; i < 12 && !(await now(page)).party.popped; i++) { const { bubble } = (await now(page)).party, eye = await eyes(); if (bubble) { const [x, y, z] = bubble.map((v, i) => v - eye[i]); await at('left', x * right[0] + z * right[1], y, z * right[0] - x * right[1]) } await frames(2) }
  assert.ok((await now(page)).party.popped > 0, 'a hand bursts a bubble')
  await at('left', -0.5, -0.5, 0.1); await at('right', 0.35, -0.3, 0.3); await tap(spot('item-confetti')); await has(page, 'the cannon', "toys => toys.right === 'confetti'"); await frames(3); await hold('right', 'trigger', 1); await frames(2); await hold('right', 'trigger', 0)
  await has(page, 'confetti', 'toys => toys.party.pops >= 1'); await shot('xr-confetti')
  // Thrown down at their own feet: a floor, which their feet play.
  await tap(spot('item-dancefloor')); await has(page, 'the box', "toys => toys.right === 'dancefloor'"); await at('right', 0.1, -0.4, 0.2, [-0.62, 0, 0, 0.785]); await frames(4); await hold('right', 'trigger', 1); await frames(2); await hold('right', 'trigger', 0)
  await has(page, 'a floor under their feet', "toys => toys.right === 'none' && toys.party.floors === 1 && toys.party.played >= 1"); await shot('xr-floor')
  await tap(spot('away')); await has(page, 'nothing of it left', 'toys => toys.loose === 0 && !toys.party.floors')
  if (holder) assert.equal(await stickTwice(page, holder), holder, 'the tablet is back')
  console.log('PASS in the headset paint is played by the other hand, a poi goes round on the trigger, sparklers meet, a hand bursts a bubble, and a floor thrown down is played by feet')
}
