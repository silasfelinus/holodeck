// The items of the tablet's Assets tab (Conductor holodeck/t-158): called up, fired, let go of and
// taken up again, and a horde to try one on, with a mouse and in an emulated headset.
import assert from 'node:assert/strict'
import { pageOf, press, tablet } from './page-tools.mjs'
import { until } from './city-town.mjs'
import { tabWidth, TAB_X } from '../src/toolkitState.ts'
import { tabsOf } from './page-tools.mjs'
import { toySpots } from '../src/toyTablet.ts'
import { ITEM_ORDER } from '../../../packages/toys/items.ts'

const tab = async (page, id) => { const tabs = await tabsOf(page); return { x: TAB_X(tabs.indexOf(id), tabs.length), y: 85, width: tabWidth(tabs.length), height: 64 } }
const spot = key => toySpots({ cards: ITEM_ORDER.map(id => ({ id })), horde: {}, limit: 24, out: 1 }, false).find(spot => spot.key === key)
const has = (page, what, test, arg, ms) => until(page, what, new Function('arg', `const toys = JSON.parse(document.querySelector('#world').dataset.toys ?? 'null'); return !!toys && (${test})(toys, arg)`), arg, ms)
const now = page => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.toys))

/** On the page, standing in the hall: the pointer shoots. */
export async function playWithToys(page, shot = async () => {}) {
  await tablet(page, true)
  await press(page, await tab(page, 'items'))
  assert.equal(await pageOf(page), 'items', 'the Assets tab opens on the items')
  await press(page, spot('item-superball'))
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
  await press(page, tab('powers')); await tablet(page, false)
  // Holding fire and dragging looks round as well: back to the view they came with.
  await page.locator('#reset').click()
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))))
  console.log('PASS the Assets tab puts a superball launcher in the hand: it fires, hits a horde that was asked for, is put down and taken up again; the laser gun and the cat bazooka after it')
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
  await tap(await tab(page, 'items')); await tap(spot('right')); await tap(spot('item-superball'))
  await has(page, 'the launcher in the right hand', "toys => toys.right === 'superball'")
  await shot('xr-held')
  await hold('right', 'trigger', 1)
  try { await has(page, 'balls in the air', 'toys => toys.balls >= 3'); await shot('xr-balls') } finally { await hold('right', 'trigger', 0) }
  await tap(spot('horde'))
  await has(page, 'the first of the horde', 'toys => toys.horde >= 1 && toys.foes > 0', undefined, 60000)
  await until(page, 'both sticks for the tablet', () => document.querySelector('#world').dataset.xrTabletBy === 'sticks')
  await shot('xr-horde')
  await tap(spot('horde'))
  // The tablet in the hand that has it: it waits, and is there again afterwards.
  await page.evaluate(() => window.__hands.button('right', 'b-button'))
  await has(page, 'the launcher waiting', "toys => toys.right === 'superball waits'")
  await page.evaluate(() => window.__hands.button('right', 'b-button'))
  await has(page, 'the launcher back', "toys => toys.right === 'superball'")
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
  await tap(tab('powers')); await tablet(page, false)
  await page.evaluate(() => window.__hands.ready())
  console.log('PASS in an emulated headset an item comes to the chosen hand, fires, waits while that hand has the tablet, and is dropped and taken up by the grip; a trampoline sends its wearer up and lets them down')
}
