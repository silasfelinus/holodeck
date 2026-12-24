// Through the accident in the city's laboratory to Zuzu's wasteland, in the page and in
// an emulated headset: in on foot, to a game by the signpost, and out again.
import assert from 'node:assert/strict'
import { goTo } from './page-tools.mjs'
import { postBoards } from '../../../packages/wasteland/places.ts'
import { GULCH } from '../../../packages/wasteland/gulch.ts'
import { RANGE } from '../../../packages/wasteland/range.ts'
import { LAB_RIFT, TOWN_RIFT } from '../../../packages/wasteland/rift.ts'
import { WASTE_SPACE } from '../src/spaceLayout.ts'
import { click, tile, until } from './city-town.mjs'

const world = (page, key) => page.evaluate(key => document.querySelector('#world').dataset[key] ?? '', key)
const isIn = (page, zone) => until(page, 'zone ' + zone, zone => document.querySelector('#world').dataset.zone === zone, zone)
const at = async page => (await world(page, 'wastelandAt')).split(',').map(Number)
const LOOK = Math.atan2(0.95, 20)
const hold = async (page, key, then) => { await page.keyboard.down(key); try { await then() } finally { await page.keyboard.up(key) } }
/**
 * On foot into a zone, in taps: a few frames each while it is far, one once a frame carries far. A held
 * key on a slow runner, with its long frames, ends well past where it was let go.
 */
async function into(page, key, zone) {
  const frames = count => page.evaluate(count => new Promise(resolve => { const tick = () => count-- ? requestAnimationFrame(tick) : resolve(); tick() }), count)
  const spot = async () => (await page.evaluate(() => { const { superfamousAt, wastelandAt, zone } = document.querySelector('#world').dataset; return (zone === 'wasteland' ? wastelandAt : superfamousAt) ?? '' })).split(',').map(Number)
  let taps = 4
  for (let i = 0, last = await spot(); i < 150 && await world(page, 'zone') !== zone; i++) {
    await page.keyboard.down(key)
    try { await frames(taps) } finally { await page.keyboard.up(key) }
    await frames(2)
    const now = await spot(), gone = Math.hypot(now[0] - last[0], now[2] - last[2])
    taps = gone > 0.6 ? 1 : gone < 0.2 ? Math.min(6, taps + 1) : taps; last = now
  }
  await isIn(page, zone); await frames(3)
}

/** From the middle of the city, where the eyes are a little up: by the deck to the laboratory, with the far side made. */
async function toTheTear(page) {
  await page.locator('#world').focus()
  await page.keyboard.press('p'); await page.waitForTimeout(400)
  await tile(page, 389, 198, LOOK); await page.waitForTimeout(400)
  await tile(page, 838, 494, LOOK)
  await until(page, 'the laboratory', () => document.querySelector('#world').dataset.superfamousPlace === 'zuzu-wasteland')
  await until(page, 'the far side', () => document.querySelector('#world').dataset.wasteland === 'built', undefined, 120000)
  await page.waitForTimeout(500)
}
/** Just out of the tear: a press on one board of the signpost. */
async function byThePost(page, id) {
  await until(page, 'where they are', () => document.querySelector('#world').dataset.wastelandAt)
  await page.waitForTimeout(400)
  const board = postBoards().find(b => b.place.id === id).at, { width, height } = await page.locator('#world').boundingBox(), focal = height / (2 * Math.tan(0.4))
  let [x, y, z] = await at(page)
  // One long frame on a slow runner ends so near the signpost that the board is above or beside the picture: out, and in once more.
  const seen = () => { const near = (board[2] - z) / focal; return board[2] - z > 1.5 && Math.abs(board[0] + 0.3 - x) < width / 2 * near - 0.1 && Math.abs(board[1] - y) < height / 2 * near - 0.1 }
  for (let tries = 0; tries < 5 && !seen(); tries++) {
    await into(page, 's', 'superfamous'); await into(page, 'w', 'wasteland'); await page.waitForTimeout(400);
    [x, y, z] = await at(page)
  }
  assert.ok(seen(), 'the board is in the picture from ' + [x, y, z])
  await click(page, [board[0] + 0.3 - x, board[1] - y, board[2] - z])
}
export async function walkTheWasteland(page, shots) {
  await toTheTear(page)
  await page.waitForTimeout(800)
  if (shots) await page.screenshot({ path: shots + '/holodeck-wasteland-tear.png' })
  await into(page, 'w', 'wasteland')
  await until(page, 'where they are', () => document.querySelector('#world').dataset.wastelandAt)
  await page.waitForTimeout(500)
  let [x, y, z] = await at(page)
  assert.ok(Math.abs(x) < 3 && z > TOWN_RIFT.at[2] && z < TOWN_RIFT.at[2] + 9, 'just inside the desert: ' + [x, y, z])
  if (shots) await page.screenshot({ path: shots + '/holodeck-wasteland.png' })
  // Everything in it can be drawn, and the scarecrows are out.
  await until(page, 'whoever is about', () => (document.querySelector('#world').dataset.wastelandHaunts ?? '').startsWith('8,'))
  assert.equal(await world(page, 'wastelandBroken'), '')
  // Backwards out of it, and in once more: the tear is where it was.
  await into(page, 's', 'superfamous')
  await into(page, 'w', 'wasteland')
  await byThePost(page, 'showdown')
  await until(page, 'the Showdown', () => document.querySelector('#world').dataset.wastelandFront === 'showdown')
  if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: shots + '/holodeck-wasteland-showdown.png' }) }
  // The shooting gallery: a shot at the target in its yard begins it.
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  await toTheTear(page); await into(page, 'w', 'wasteland')
  await byThePost(page, 'gallery')
  await until(page, 'guns', () => document.querySelector('#world').dataset.wastelandArmed === 'true')
  await page.waitForTimeout(400);
  [x, y, z] = await at(page)
  const over = RANGE.start.at
  await click(page, [z - over[2], over[1] - y, over[0] - x])
  await until(page, 'the gallery', () => document.querySelector('#world').dataset.wastelandAlley.startsWith('on'))
  if (shots) { await page.waitForTimeout(1600); await page.screenshot({ path: shots + '/holodeck-wasteland-alley.png' }) }
  // Boot Hill: walking in begins it, and C is down behind something.
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  await toTheTear(page); await into(page, 'w', 'wasteland')
  await byThePost(page, 'shootout')
  await hold(page, 'w', () => until(page, 'the wash', () => document.querySelector('#world').dataset.wastelandHill.startsWith('on')))
  const shot = Number(await world(page, 'wastelandShots'))
  await click(page, [0, 0.3, 10])
  await until(page, 'a shot', shot => Number(document.querySelector('#world').dataset.wastelandShots) > shot, shot)
  await hold(page, 'c', () => until(page, 'getting down', () => Number(document.querySelector('#world').dataset.wastelandAt.split(',')[1]) < 1))
  await until(page, 'getting up', () => Number(document.querySelector('#world').dataset.wastelandAt.split(',')[1]) > 1.5)
  if (shots) { await page.waitForTimeout(4500); await page.screenshot({ path: shots + '/holodeck-wasteland-boot-hill.png' }) }
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  console.log('PASS the accident in the laboratory: in, out and in again on foot, by the signpost to a game, a round at the gallery and a shot on Boot Hill')
}

/** A headset steps through and back: the same step, and nothing jumps. */
export async function crossTheTearInXR(page) {
  const move = (x, z) => page.evaluate(([x, z]) => { const d = window.__holodeckTestDevice; d.position.x += x; d.position.z -= z }, [x, z])
  await page.evaluate(() => { window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1); document.querySelector('[data-go="city"]').click() })
  await isIn(page, 'superfamous')
  await until(page, 'the city', () => document.querySelector('#world').dataset.superfamous === 'built')
  const here = (x, z) => until(page, `${x}, ${z}`, ([x, z]) => { const at = document.querySelector('#world').dataset.superfamousAt?.split(',').map(Number); return !!at && Math.hypot(at[0] - x, at[2] - z) < 1.2 }, [x, z])
  const [tx, , tz] = LAB_RIFT.at
  await here(0, 0); await move(0, tz); await here(0, tz); await move(tx - 1.2, 0); await here(tx - 1.2, tz)
  await until(page, 'the far side', () => document.querySelector('#world').dataset.wasteland === 'built', undefined, 120000)
  await move(1.4, 0); await isIn(page, 'wasteland'); await page.waitForTimeout(500)
  const [x, y, z] = await page.evaluate(() => { const { xrPoseX, xrPoseY, xrPoseZ } = document.querySelector('#world').dataset; return [xrPoseX, xrPoseY, xrPoseZ].map(Number) })
  assert.ok(Math.hypot(x - WASTE_SPACE.origin[0] - TOWN_RIFT.at[0], z - WASTE_SPACE.origin[2] - TOWN_RIFT.at[2]) < 1.2 && y > 1, 'a step into the desert: ' + [x, y, z])
  await move(-1.4, 0); await isIn(page, 'superfamous'); await here(tx - 1.2, tz)
  // In again and up to Boot Hill. The world came round with them: ahead is north now, and right is east.
  await move(1.4, 0); await isIn(page, 'wasteland'); await page.waitForTimeout(500)
  await move(GULCH.mid - TOWN_RIFT.at[2] - 0.2, -(GULCH.line + 1.5))
  await until(page, 'guns', () => document.querySelector('#world').dataset.wastelandArmed === 'true')
  await until(page, 'the wash', () => document.querySelector('#world').dataset.wastelandHill.startsWith('on'))
  await until(page, 'the sticks to be the tablet, with guns in hand', () => document.querySelector('#world').dataset.xrTabletBy === 'sticks')
  const before = Number(await world(page, 'wastelandShots'))
  await page.evaluate(() => {
    const { position, controllers: { right } } = window.__holodeckTestDevice
    window.__gunHand = [right.position.x, right.position.y, right.position.z, right.quaternion.x, right.quaternion.y, right.quaternion.z, right.quaternion.w]
    right.position.set(position.x + 0.2, position.y - 0.25, position.z - 0.3); right.quaternion.set(0, 0, 0, 1)
  })
  await page.waitForTimeout(400)
  await page.evaluate(() => window.__holodeckTestDevice.controllers.right.updateButtonValue('trigger', 1))
  await until(page, 'a shot', before => Number(document.querySelector('#world').dataset.wastelandShots) === before + 1, before)
  await page.evaluate(() => { const { right } = window.__holodeckTestDevice.controllers, [x, y, z, a, b, c, d] = window.__gunHand; right.updateButtonValue('trigger', 0); right.position.set(x, y, z); right.quaternion.set(a, b, c, d) })
  // Out the way they came, which turns the world back to how the checks after this one know it.
  await move(-(GULCH.mid - TOWN_RIFT.at[2] - 0.2), GULCH.line + 1.5)
  await until(page, 'back by the tear', () => document.querySelector('#world').dataset.wastelandArmed === 'false')
  await until(page, 'the buttons to be the tablet again', () => document.querySelector('#world').dataset.xrTabletBy === 'buttons')
  await move(-1.4, 0); await isIn(page, 'superfamous'); await here(tx - 1.2, tz)
  await goTo(page, 'hall'); await isIn(page, 'hub')
  console.log('PASS emulated Quest steps through the accident to the wasteland and back, and one trigger is one shot on Boot Hill')
}
