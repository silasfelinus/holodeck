// The Abyssal Symphony, in the page and in an emulated headset: down from the Places list,
// up off the ground and back, a thing that answers, out by the ring of water to the sluice
// where the drains end, and in again.
import assert from 'node:assert/strict'
import { goTo, settle } from './page-tools.mjs'
import { ARRIVAL, GATE, PIECES, ground } from '../../../packages/abyssal/plan.ts'
import { chimes } from '../../../packages/abyssal/shapes.ts'
import { SLUICE } from '../../../packages/superfamous/sluice.ts'
import { ABYSS_SPACE } from '../src/spaceLayout.ts'
import { click, stepInto, until } from './city-town.mjs'
import { screenByTablet, screenInXR } from './theatre.mjs'

const world = (page, key) => page.evaluate(key => document.querySelector('#world').dataset[key] ?? '', key)
const isIn = (page, zone) => until(page, 'zone ' + zone, zone => document.querySelector('#world').dataset.zone === zone, zone)
const at = async page => (await world(page, 'abyssalAt')).split(',').map(Number)
const hold = async (page, key, then) => { await page.keyboard.down(key); try { await then() } finally { await page.keyboard.up(key) } }
/** How far up they look from where they are put down. */
const PITCH = y => Math.atan2(ARRIVAL.look[1] - y, ARRIVAL.look[2] - ARRIVAL.feet[2])
const pressed = (page, id) => until(page, 'the ' + id, id => (document.querySelector('#world').dataset.abyssalPiece ?? '').startsWith(id + ':'), id)
export async function down(page) {
  await goTo(page, 'abyssal'); await isIn(page, 'abyssal')
  await until(page, 'the sanctuary', () => { const { abyssal, abyssalAt } = document.querySelector('#world').dataset; return abyssal === 'built' && !!abyssalAt }, undefined, 120000)
  await until(page, 'the way in', ([x, z]) => { const at = document.querySelector('#world').dataset.abyssalAt.split(',').map(Number); return Math.hypot(at[0] - x, at[2] - z) < 1.5 && at[1] < 2.6 }, [ARRIVAL.feet[0], ARRIVAL.feet[2]])
  await settle(page, 3)
}
/** Until they are where they were a moment ago. */
async function hangs(page) { for (let i = 0, last = await at(page); i < 40; i++) { await settle(page, 6); const now = await at(page); if (Math.hypot(...now.map((v, k) => v - last[k])) < 0.05) return now; last = now } assert.fail('they go on and on') }
const bySluice = page => until(page, 'the sluice', ([x, z]) => { const at = document.querySelector('#world').dataset.superfamousAt?.split(',').map(Number); return !!at && Math.hypot(at[0] - x, at[2] - z) < 6 }, [SLUICE.at[0], SLUICE.at[2]])

export async function swimTheSanctuary(page, shots) {
  await down(page); await page.waitForTimeout(1500)
  const [x, y, z] = await at(page)
  assert.ok(Math.hypot(x - ARRIVAL.feet[0], z - ARRIVAL.feet[2]) < 1 && Math.abs(y - ARRIVAL.feet[1] - 1.65) < 0.3, 'a few steps in from the ring: ' + [x, y, z])
  assert.equal(await world(page, 'abyssalStanding'), 'true')
  assert.equal(await world(page, 'effectWorld'), 'abyssal', 'with music effects of its own')
  if (shots) await page.screenshot({ path: shots + '/holodeck-abyssal.png' })
  // The pearl lantern, by the path.
  const lantern = PIECES.find(piece => piece.id === 'lantern').at
  await click(page, [lantern[0] - x, lantern[1] + 1 - y, lantern[2] - z], Math.atan2(ARRIVAL.look[1] - y, ARRIVAL.look[2] - z))
  await pressed(page, 'lantern')
  // Up off the ground, where they stay, and down to it again.
  await page.locator('#world').focus()
  await hold(page, 'Space', () => until(page, 'swimming', y => Number(document.querySelector('#world').dataset.abyssalAt.split(',')[1]) > y + 1.2, y))
  assert.equal(await world(page, 'abyssalStanding'), 'false')
  const high = await hangs(page); assert.ok(high[1] > y + 1, 'nobody sinks: ' + high)
  await hold(page, 'c', () => until(page, 'the ground', () => document.querySelector('#world').dataset.abyssalStanding === 'true'))
  // Nearer by taps on the path, and a press on the seashell console: its sheet of light opens, and closes for nobody but them.
  const console_ = PIECES.find(piece => piece.id === 'console').at, look = () => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.abyssalPlayer ?? '{}'))
  await down(page)
  for (let i = 0; i < 4 && (await at(page))[2] < -9; i++) { const [x, y, z] = await at(page); await click(page, [-x, ground(0, z + 9) - y, 9], PITCH(y)); await page.waitForTimeout(600) }
  { const [x, y, z] = await at(page); await click(page, [console_[0] - x, console_[1] + 0.95 - y, console_[2] - z], PITCH(1.65 + ARRIVAL.feet[1])) }
  await until(page, 'the console', () => JSON.parse(document.querySelector('#world').dataset.abyssalPlayer ?? '{}').open === true)
  assert.equal((await look()).running, false, 'nothing plays by itself')
  if (shots) await page.screenshot({ path: shots + '/holodeck-abyssal-console.png' })
  await down(page)
  await screenByTablet(page, shots); await down(page)
  // Backwards out of the ring: they are in the city, and the water is where it was.
  await stepInto(page, 's', 'superfamous'); await isIn(page, 'superfamous')
  await bySluice(page)
  if (shots) { await page.waitForTimeout(1200); await page.screenshot({ path: shots + '/holodeck-abyssal-sluice.png' }) }
  await stepInto(page, 'w', 'abyssal'); await isIn(page, 'abyssal'); await page.waitForTimeout(400)
  const again = await at(page)
  assert.ok(Math.abs(again[0]) < 2.5 && again[2] > GATE.at[2] && again[2] < GATE.at[2] + 9, 'just inside: ' + again)
  // Everything in it can be drawn.
  await until(page, 'the paint', () => document.querySelector('#world').dataset.abyssalBroken !== undefined)
  assert.equal(await world(page, 'abyssalBroken'), '')
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  console.log('PASS the Abyssal Symphony: in from the Places list, up into the water and down, the lantern, and out and in by the sluice')
}

/** A headset: a stick and a button swim, a hand plays the singing coral, and a step goes through the ring and back. */
export async function swimInXR(page) {
  const move = (x, z) => page.evaluate(([x, z]) => { const d = window.__holodeckTestDevice; d.position.x += x; d.position.z -= z }, [x, z])
  const right = values => page.evaluate(values => { const { right } = window.__holodeckTestDevice.controllers; for (const [button, value] of Object.entries(values)) right.updateButtonValue(button, value) }, values)
  await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1))
  await down(page); await page.waitForTimeout(600)
  const [x, y, z] = await at(page)
  assert.ok(Math.hypot(x - ARRIVAL.feet[0], z - ARRIVAL.feet[2]) < 1.5 && y > 1, 'by the ring: ' + [x, y, z])
  await right({ 'a-button': 1 })
  await until(page, 'rising', y => Number(document.querySelector('#world').dataset.abyssalAt.split(',')[1]) > y + 1, y)
  await right({ 'a-button': 0 })
  // Ahead by the walking stick, as they look.
  const from = (await at(page))[2]
  await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateAxes('thumbstick', 0, -1))
  await until(page, 'swimming ahead', z => Number(document.querySelector('#world').dataset.abyssalAt.split(',')[2]) > z + 1.5, from)
  await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateAxes('thumbstick', 0, 0))
  // Back to where they came in, and one hand at the tallest tube, a long way off to the east.
  await down(page); await page.waitForTimeout(600)
  const coral = PIECES.find(piece => piece.id === 'chimes'), tube = chimes()[0], s = Math.sin(coral.yaw), c = Math.cos(coral.yaw), [px, , pz] = await at(page)
  const tx = coral.at[0] + tube.at[0] * c + tube.at[2] * s, tz = coral.at[2] - tube.at[0] * s + tube.at[2] * c, ty = coral.at[1] + tube.at[1] + tube.tall * 0.6
  await page.evaluate(([x, y, z]) => { const { right } = window.__holodeckTestDevice.controllers; window.__swimHand = [right.position.x, right.position.y, right.position.z]; right.quaternion.set(0, 0, 0, 1); window.__reach = [x, y, z] }, [tx - px, ty, tz - pz])
  await page.evaluate(() => { const { position, controllers: { right } } = window.__holodeckTestDevice, [x, y, z] = window.__reach; right.position.set(position.x + x, y, position.z - z + 0.05) })
  await pressed(page, 'chimes')
  await page.evaluate(() => { const [x, y, z] = window.__swimHand; window.__holodeckTestDevice.controllers.right.position.set(x, y, z) })
  await screenInXR(page, await at(page)); await down(page); await page.waitForTimeout(600)
  // Out through the ring, a step at a time, and in again.
  await move(0, GATE.at[2] - (await at(page))[2] + 1); await until(page, 'the ring', z => { const at = document.querySelector('#world').dataset.abyssalAt.split(',').map(Number); return at[2] < z + 1.6 }, GATE.at[2]); await settle(page, 4)
  await move(0, -1.5); await isIn(page, 'superfamous')
  await until(page, 'the city', () => document.querySelector('#world').dataset.superfamous === 'built', undefined, 120000)
  await bySluice(page); await settle(page, 4)
  await move(0, 1.6); await isIn(page, 'abyssal'); await page.waitForTimeout(400)
  const pose = await page.evaluate(() => { const { xrPoseX, xrPoseY, xrPoseZ } = document.querySelector('#world').dataset; return [xrPoseX, xrPoseY, xrPoseZ].map(Number) })
  assert.ok(Math.hypot(pose[0] - ABYSS_SPACE.origin[0] - GATE.at[0], pose[2] - ABYSS_SPACE.origin[2] - GATE.at[2]) < 2.6 && pose[1] > 1, 'a step into the sea: ' + pose)
  await goTo(page, 'hall'); await isIn(page, 'hub')
  console.log('PASS emulated Quest swims in the Abyssal Symphony by stick and by button, plays the singing coral by hand, and steps through the sluice and back')
}
