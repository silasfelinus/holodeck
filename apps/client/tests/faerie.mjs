// The Faerie Frequency, in the page and in an emulated headset (Conductor resonance-worlds
// t-016, t-017): in from the Places list, a bellflower that opens under a click, the boards by
// the altar, the Fairy Gathering when it is called, the altar's own player, the sisters at
// their booth in what they wear here, out under the arch to Overflow Wood and in again.
import assert from 'node:assert/strict'
import { goTo, settle } from './page-tools.mjs'
import { aimAt } from '../../../packages/faerie/hands.ts'
import { capTop } from '../../../packages/faerie/life.ts'
import { ARCH, CAPS, DOORS, DRUMS, FROGS, GLEN, LANTERNS, WOOD_GATE, boothPoint, drumTop, harpString, plantable } from '../../../packages/faerie/plan.ts'
import { click, stepInto, until } from './city-town.mjs'
import { askSerendipityDown, pullAfter, pullAt } from './trigger.mjs'

const world = (page, key) => page.evaluate(key => document.querySelector('#world').dataset[key] ?? '', key)
const isIn = (page, zone) => until(page, 'zone ' + zone, zone => document.querySelector('#world').dataset.zone === zone, zone)
const at = async page => (await world(page, 'faerieAt')).split(',').map(Number)
const says = (page, key, wanted) => until(page, key + ' ' + wanted, ([key, wanted]) => new RegExp(wanted).test(document.querySelector('#world').dataset[key] ?? ''), [key, wanted])
/** The middle of one of the five boards by the altar (faerieGlen.ts, POST). */
const board = row => [1.86, 1.13 + (0.5 - (row + 0.5) / 5) * 1.16, -0.35]
const pressBoard = async (page, row) => { const eyes = await at(page); await click(page, board(row).map((v, i) => v - eyes[i]), 0) }
export async function inTheGlen(page) {
  await goTo(page, 'faerie'); await isIn(page, 'faerie')
  await until(page, 'the glen', () => { const { faerie, faerieAt } = document.querySelector('#world').dataset; return faerie === 'built' && !!faerieAt }, undefined, 120000)
  await until(page, 'the way in', ([x, z]) => { const at = document.querySelector('#world').dataset.faerieAt.split(',').map(Number); return Math.hypot(at[0] - x, at[2] - z) < 1.5 }, [GLEN.arrival[0], GLEN.arrival[2]])
  await settle(page, 3)
}
/** A bellflower in view that is the first thing a click there would find, with room to miss by a little. To the right: the guide board stands on the left. */
function flowerFrom(eyes) {
  const finds = (x, y) => { const l = Math.hypot(x, y, 1), found = aimAt(eyes, [x / l, y / l, 1 / l]); return found && typeof found.what === 'object' && 'flower' in found.what ? found.what.flower : -1 }
  for (let y = -0.12; y > -0.36; y -= 0.01) for (let x = 0; x < 0.74; x += 0.01) if (finds(x, y) >= 0 && [[0.02, 0], [-0.02, 0], [0, 0.02], [0, -0.02]].every(([a, b]) => finds(x + a, y + b) >= 0)) return [x, y, 1]
  return assert.fail('no flower in view from ' + eyes)
}
const byGate = page => until(page, 'Overflow Wood', ([x, z]) => { const at = document.querySelector('#world').dataset.superfamousAt?.split(',').map(Number); return !!at && Math.hypot(at[0] - x, at[2] - z) < 6 }, [WOOD_GATE.at[0], WOOD_GATE.at[2]])

/** Down the path to the altar, and not past its boards. */
export async function toTheAltar(page) {
  await page.locator('#world').focus(); await page.keyboard.down('w')
  try { await until(page, 'the altar', () => Number(document.querySelector('#world').dataset.faerieAt.split(',')[2]) > -4.6) } finally { await page.keyboard.up('w') }
  await settle(page, 4)
  if ((await at(page))[2] > -2.6) { await page.keyboard.down('s'); try { await until(page, 'a step back', () => Number(document.querySelector('#world').dataset.faerieAt.split(',')[2]) < -2.8) } finally { await page.keyboard.up('s') } await settle(page, 4) }
}
export const callTheGathering = page => pressBoard(page, 3)

export async function walkTheGlen(page, shots) {
  await inTheGlen(page)
  assert.equal(await world(page, 'effectWorld'), 'faerie', 'with music effects of its own')
  if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: shots + '/holodeck-faerie.png' }) }
  // A dandelion clock that drifts by may take the click for itself, and is off with it: then once more.
  for (let i = 0; i < 4 && !/^(cup|glow):/.test(await world(page, 'faerieAnswer')); i++) { await click(page, flowerFrom(await at(page))); await page.waitForTimeout(900) }
  await says(page, 'faerieAnswer', '^(cup|glow):')
  await toTheAltar(page)
  assert.equal(JSON.parse(await world(page, 'faeriePlayer')).running, false, 'nothing plays by itself')
  await pressBoard(page, 0); await says(page, 'faerieBoard', '^whisper$'); await says(page, 'effectPreset', '^ambient$')
  await pressBoard(page, 1); await says(page, 'effectPreset', '^immersive$')
  await callTheGathering(page); await says(page, 'faerieWonder', '^faerie-gathering$')
  await pressBoard(page, 4); await says(page, 'faerieAnswer', '^oak:')
  if (shots) { await page.waitForTimeout(9000); await page.screenshot({ path: shots + '/holodeck-faerie-gathering.png' }) }
  // Serendipity comes to the booth, dressed for the wood. A step of hers is at most a tenth of a second a frame, and here a frame can take over a second: some ten times as long as she needs in truth.
  await until(page, 'Serendipity at the decks', () => /serendipity:desk/.test(document.querySelector('#world').dataset.djs ?? ''), undefined, 300000)
  assert.match(await world(page, 'djCostumes'), /serendipity:(The bellflower|no model)/, 'and her costume can be drawn')
  await until(page, 'the paint', () => document.querySelector('#world').dataset.faerieBroken !== undefined)
  assert.equal(await world(page, 'faerieBroken'), '')
  // Backwards out under the arch: they are in the wood, and the ring of jade is where it was.
  await inTheGlen(page); await page.locator('#world').focus()
  await stepInto(page, 's', 'superfamous'); await byGate(page)
  await until(page, 'their own clothes', () => (document.querySelector('#world').dataset.faerieInside ?? '') === 'false')
  await stepInto(page, 's', 'faerie'); await until(page, 'the glen again', () => document.querySelector('#world').dataset.faerieInside === 'true')
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  console.log('PASS the Faerie Frequency: in from the Places list, a flower opens, the boards change the evening, the Fairy Gathering comes when it is called, Serendipity plays, out under the arch and in again by the ring of jade')
}

const sky = page => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.faerieSky ?? '{"sent":0,"hung":0,"hits":0,"planted":0,"ball":null}'))
/** Where to stand for a trigger at one of these: on the meadow, with nothing nearer in its way and a hand's breadth to miss by. The hand is held as `pullAt` holds it. */
export function openSpot(kind, places, high) {
  for (const to of places) for (let far = 1.6; far < 9; far += 0.4) for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2, x = to[0] + Math.sin(a) * far, z = to[2] + Math.cos(a) * far; if (Math.hypot(x, z) > 13 || !plantable(x, z) || to[2] - z < 0.8) continue
    const from = [x, high - 0.15, z + 0.3], d = to.map((v, i) => v - from[i]), l = Math.hypot(...d), finds = (u, v) => { const w = [d[0] / l + u, d[1] / l + v, d[2] / l], m = Math.hypot(...w), found = aimAt(from, w.map(v => v / m)); return !!found && typeof found.what === 'object' && kind in found.what }
    if ([[0, 0], [0.012, 0], [-0.012, 0], [0, 0.012], [0, -0.012]].every(([u, v]) => finds(u, v))) return { x, z, to }
  }
  return assert.fail('nowhere to stand for a ' + kind)
}
/** From here on, all that answers is kept, not only the last: a frog comes down again within a second, and moths go up from wherever a hand goes. */
const listen = page => page.evaluate(() => {
  const canvas = document.querySelector('#world'), heard = window.__glenHeard = []
  window.__glenEar?.disconnect(); window.__glenEar = new MutationObserver(records => { for (const { oldValue } of records.slice(1)) heard.push(oldValue ?? ''); heard.push(canvas.dataset.faerieAnswer ?? '') })
  window.__glenEar.observe(canvas, { attributeFilter: ['data-faerie-answer'], attributeOldValue: true })
})
/** How often one kind has answered by now, as the glen counts them, since it was listened to. */
const heard = (page, kind) => page.evaluate(kind => Math.max(0, ...window.__glenHeard.filter(said => said.startsWith(kind + ':')).map(said => Number(said.split(':')[1]))), kind)
const hears = (page, kind, least = 1) => until(page, kind + ' answers', ([kind, least]) => window.__glenHeard.some(said => said.startsWith(kind + ':') && Number(said.split(':')[1]) >= least), [kind, least])
/** By hand over the harp, then by trigger: a light up into the sky, a flower into the moss, and a dandelion clock on its way. */
async function playInXR(page, move, from) {
  const stand = [3.7, 2.9], hand = to => page.evaluate(([x, y, z]) => { const { position, controllers: { right } } = window.__holodeckTestDevice; right.quaternion.set(0, 0, 0, 1); right.position.set(position.x + x, y, position.z - z) }, to), a = harpString(0).foot, b = harpString(11).foot
  await move(stand[0] - from[0], stand[1] - from[1]); await until(page, 'the harp', ([x, z]) => { const at = document.querySelector('#world').dataset.faerieAt.split(',').map(Number); return Math.hypot(at[0] - x, at[2] - z) < 0.3 }, stand); await settle(page, 6)
  const [x, , z] = await at(page)
  for (let i = 0; i <= 9; i++) { const u = -0.1 + 1.2 * i / 9; await hand([a[0] + (b[0] - a[0]) * u - x, 1, a[2] + (b[2] - a[2]) * u - z]); await settle(page, 2) }
  await settle(page, 6); assert.ok(await heard(page, 'string') >= 8, 'a hand over the harp plays it: ' + await page.evaluate(() => window.__glenHeard.join(' ')))
  await page.evaluate(() => { const [x, y, z] = window.__glenHand; window.__holodeckTestDevice.controllers.right.position.set(x, y, z) })
  // A drum under the other hand's blow, and with the trigger a frog, a lantern and a door, each from where it is the first thing in the way.
  const drum = [DRUMS[0].at[0] + 0.55, DRUMS[0].at[2] - 0.75]; await move(drum[0] - x, drum[1] - z); await settle(page, 6)
  const top = drumTop(0), by = await at(page); await hand([top[0] - by[0], top[1] + 0.35, top[2] - by[2]]); await settle(page, 4); await hand([top[0] - by[0], top[1] + 0.02, top[2] - by[2]]); await hears(page, 'drum')
  await page.evaluate(() => { const [x, y, z] = window.__glenHand; window.__holodeckTestDevice.controllers.right.position.set(x, y, z) }); await settle(page, 4)
  let here = await at(page)
  for (const [kind, places] of [['frog', FROGS.map(f => [f.at[0], 0.13 * f.size, f.at[2]])], ['bell', LANTERNS.map(l => l.at)], ['door', DOORS.map(d => d.at)]]) {
    const spot = openSpot(kind, places, here[1]); await move(spot.x - here[0], spot.z - here[2]); await settle(page, 6); here = await at(page)
    for (let i = 0; i < 4 && !await heard(page, kind); i++) { await pullAt(page, spot.to.map((v, k) => v - here[k])); await page.waitForTimeout(400) }
    assert.ok(await heard(page, kind), 'a trigger at a ' + kind + ' is answered: ' + await page.evaluate(() => window.__glenHeard.join(' ')))
  }
  const free = [2.4, -5.2]; await move(free[0] - here[0], free[1] - here[2]); await settle(page, 8)
  const was = await sky(page), has = (what, more) => until(page, what, more => { const now = JSON.parse(document.querySelector('#world').dataset.faerieSky ?? '{}'); return Object.entries(more).every(([key, least]) => now[key] >= least) }, more)
  // Something that hangs or drifts in between takes the trigger first, and rightly: then a little further aside.
  for (let i = 0; i < 5 && (await sky(page)).sent === was.sent; i++) { await pullAt(page, [0.4 - 0.5 * i, 5, 4]); await page.waitForTimeout(400) }
  await has('a light sent up by trigger', { sent: was.sent + 1 }); await has('and it hangs there', { hung: 1 })
  for (let i = 0; i < 5 && (await sky(page)).planted === was.planted; i++) { await pullAt(page, [0.35 * (i % 2 ? -i : i), -1.6, 1.7]); await page.waitForTimeout(400) }
  await has('a flower planted by trigger', { planted: was.planted + 1 })
  const { hits } = await sky(page); for (let i = 0; i < 6 && (await sky(page)).hits === hits; i++) { await pullAfter(page, () => JSON.parse(document.querySelector('#world').dataset.faerieSky).ball); await page.waitForTimeout(300) }
  await has('a dandelion clock batted by trigger', { hits: hits + 1 })
  const now = await at(page); await move(from[0] - now[0], from[1] - now[2]); await settle(page, 6)
}
/** A headset: one hand along the mushrooms, and a step under the arch and out. */
export async function gatherInXR(page) {
  const move = (x, z) => page.evaluate(([x, z]) => { const d = window.__holodeckTestDevice; d.position.x += x; d.position.z -= z }, [x, z])
  await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1))
  await inTheGlen(page); await page.waitForTimeout(600)
  const [px, , pz] = await at(page), cap = capTop(0), side = [cap[0] + 0.3, cap[2] - 0.45]
  await move(side[0] - px, side[1] - pz); await until(page, 'the mushrooms', ([x, z]) => { const at = document.querySelector('#world').dataset.faerieAt.split(',').map(Number); return Math.hypot(at[0] - x, at[2] - z) < 0.3 }, side); await settle(page, 6)
  await page.evaluate(() => { const { right } = window.__holodeckTestDevice.controllers; window.__glenHand = [right.position.x, right.position.y, right.position.z] })
  const reach = async note => { const to = capTop(note), now = await at(page); await page.evaluate(([x, y, z]) => { const { position, controllers: { right } } = window.__holodeckTestDevice; right.quaternion.set(0, 0, 0, 1); right.position.set(position.x + x, y, position.z - z) }, [to[0] - now[0], to[1], to[2] - now[2]]); await settle(page, 6) }
  await listen(page); await reach(0); await hears(page, 'cap'); const first = await heard(page, 'cap')
  assert.ok(CAPS.length === 12); await reach(1); await hears(page, 'cap', first + 1)
  await page.evaluate(() => { const [x, y, z] = window.__glenHand; window.__holodeckTestDevice.controllers.right.position.set(x, y, z) })
  assert.equal(await world(page, 'faerieBroken'), '')
  await playInXR(page, move, side)
  // Before the booth a trigger at Serendipity asks her down to dance; then back to where they came in.
  const [bx, , bz] = boothPoint([0, 0, 6]); await move(bx - side[0], bz - side[1]); await settle(page, 6); await askSerendipityDown(page, GLEN.origin, boothPoint)
  await move(px - bx, pz - bz); await settle(page, 4)
  // Whoever comes out is turned to look down the street, to the east. A head that looks east already needs no turn, so the emulator's floor stays square to the world for whatever is tried after this.
  await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, -Math.SQRT1_2, 0, Math.SQRT1_2)); await settle(page, 6)
  const [x, , z] = await at(page); await move(-x, ARCH.at[2] - 0.9 - z); await isIn(page, 'superfamous')
  await until(page, 'the city', () => document.querySelector('#world').dataset.superfamous === 'built', undefined, 120000); await byGate(page)
  await goTo(page, 'hall'); await isIn(page, 'hub')
  await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1)); await settle(page, 6)
  const east = () => page.evaluate(() => Number(document.querySelector('#world').dataset.xrPoseX)), from = await east()
  await move(0.4, 0); await settle(page, 6); const went = await east() - from; await move(-0.4, 0); await settle(page, 4)
  assert.ok(Math.abs(went - 0.4) < 0.05, 'a step east is a step east: ' + went)
  console.log('PASS emulated Quest walks the Faerie Frequency, plays two mushrooms, the harp and a drum by hand, a frog, a lantern and a door by trigger, sends a light up, plants a flower and bats a dandelion clock by trigger, asks Serendipity down by trigger, and steps out under the arch')
}
