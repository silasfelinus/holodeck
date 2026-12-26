// The Abyssal Symphony, in the page and in an emulated headset: down from the Places list,
// up off the ground and back, a thing that answers, out by the ring of water to the sluice
// where the drains end, and in again; and Serendipity at the booth, who comes down to dance.
import assert from 'node:assert/strict'
import { goTo, settle } from './page-tools.mjs'
import { ARRIVAL, GATE, PIECES, PILLARS, boothPoint, ground } from '../../../packages/abyssal/plan.ts'
import { AT_DESK, STAGE } from '../../../packages/choreography/index.ts'
import { chimes } from '../../../packages/abyssal/shapes.ts'
import { SLUICE } from '../../../packages/superfamous/sluice.ts'
import { ABYSS_SPACE } from '../src/spaceLayout.ts'
import { click, stepInto, until } from './city-town.mjs'
import { pullAfter, pullAt } from './trigger.mjs'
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

const djs = (page, what, test) => until(page, what, where => new RegExp('serendipity:' + where).test(document.querySelector('#world').dataset.djs ?? ''), test, 120000)
/** Her middle while she works the decks, so far along the desk. */
const atDecks = x => boothPoint([x, STAGE.high + 1.2, AT_DESK.z])
/** From the way in to the booth, where Serendipity turns up, and a press on her brings her down to the dance floor. */
async function theBooth(page, shots) {
  await down(page); const [, y] = await at(page), pitch = PITCH(y)
  await page.locator('#world').focus()
  const until_ = (axis, more) => until(page, 'the booth', ([axis, more]) => Number(document.querySelector('#world').dataset.abyssalAt.split(',')[axis]) > more, [axis, more], 120000)
  // The software renderer can fall to about one frame a second. Use the real
  // Shift swim control for the long approach; the same arrival and DJ checks follow.
  await hold(page, 'Shift', () => hold(page, 'w', () => until_(2, -8)))
  await hold(page, 'd', () => until_(0, 3))
  await djs(page, 'Serendipity at the decks', 'desk'); await settle(page, 4)
  if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: shots + '/holodeck-abyssal-booth.png' }) }
  assert.match(await world(page, 'djCostumes'), /serendipity:(The medusa|no model)/, 'dressed for the sea, and her costume can be drawn')
  const eyes = await at(page); if (eyes[2] < -4) { await hold(page, 'w', () => until_(2, -4)); await settle(page, 4) }
  // By herself she may be at either deck: a click at each until one finds her.
  const asked = async () => (await world(page, 'djAsked')).startsWith('serendipity:')
  for (const x of (await world(page, 'djs')).includes('sabrina') ? [AT_DESK.shared] : [AT_DESK.alone, -AT_DESK.alone]) {
    const now = await at(page), her = atDecks(x)
    assert.ok(Math.hypot(...her.map((v, i) => v - now[i])) < 12, 'near enough to press: ' + now)
    await click(page, her.map((v, i) => v - now[i]), pitch); await settle(page, 6)
    if (await asked()) break
  }
  assert.ok(await asked(), 'Serendipity asked down')
  await djs(page, 'Serendipity on the dance floor', 'floor')
}

export async function swimTheSanctuary(page, shots) {
  await down(page); await page.waitForTimeout(1500)
  const [x, y, z] = await at(page)
  assert.ok(Math.hypot(x - ARRIVAL.feet[0], z - ARRIVAL.feet[2]) < 1 && Math.abs(y - ARRIVAL.feet[1] - 1.65) < 0.3, 'a few steps in from the ring: ' + [x, y, z])
  assert.equal(await world(page, 'abyssalStanding'), 'true')
  assert.equal(await world(page, 'effectWorld'), 'abyssal', 'with music effects of its own')
  // Shift-click beckons a school without walking toward the pointer.
  const stage = await page.locator('#world').boundingBox()
  assert.ok(stage, 'full underwater canvas')
  const before = await at(page)
  for (const [u, v] of [[0.85, 0.36], [0.15, 0.35], [0.9, 0.2], [0.55, 0.15]]) {
    await hold(page, 'Shift', () => page.mouse.click(stage.x + stage.width * u, stage.y + stage.height * v))
    if ((await world(page, 'abyssalGesture')) === 'fish') break
  }
  await until(page, 'the school follows the current', () => Number(document.querySelector('#world').dataset.abyssalCurrent ?? 0) > 0.12)
  assert.ok(Math.hypot(...(await at(page)).map((v, i) => v - before[i])) < 0.3, 'only the school moves')
  if (shots) await page.screenshot({ path: shots + '/holodeck-abyssal.png' })
  // The pearl lantern, by the path.
  const lantern = PIECES.find(piece => piece.id === 'lantern').at
  await click(page, [lantern[0] - x, lantern[1] + 1 - y, lantern[2] - z], Math.atan2(ARRIVAL.look[1] - y, ARRIVAL.look[2] - z))
  await pressed(page, 'lantern')
  await page.locator('#world').focus()
  // The plankton streams to two hands held together, and bursts from them when they part.
  await hold(page, 'b', () => until(page, 'plankton between the hands', () => /gather:/.test(document.querySelector('#world').dataset.abyssalHands ?? '')))
  await until(page, 'and out from them', () => /burst:/.test(document.querySelector('#world').dataset.abyssalHands ?? ''))
  // A click up at open water sends a light there, and one at a pillar plays it.
  const was = await sky(page), pitch = Math.atan2(ARRIVAL.look[1] - y, ARRIVAL.look[2] - z)
  for (const u of [0.62, 0.38, 0.8]) { await page.mouse.click(stage.x + stage.width * u, stage.y + stage.height * 0.02); await page.waitForTimeout(500); if ((await sky(page)).sent > was.sent) break }
  await skyHas(page, 'a light sent up by a click', { sent: was.sent + 1 })
  for (const { at: [px, , pz], tall } of [PILLARS[5], PILLARS[6]]) { const now = await at(page); await click(page, [px - now[0], tall * 0.6 - now[1], pz - now[2]], pitch); await page.waitForTimeout(500) }
  await plays(page, 'pillar', 1)
  if (shots) await page.screenshot({ path: shots + '/holodeck-abyssal-pillar.png' })
  // Up off the ground, where they stay, and down to it again.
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
  await theBooth(page, shots)
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  console.log('PASS the Abyssal Symphony: in from the Places list, up into the water and down, the lantern, out and in by the sluice, and Serendipity comes from her decks to the dance floor')
}

const sky = page => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.abyssalSky ?? '{"sent":0,"hung":0,"hits":0,"ball":null}'))
const skyHas = (page, what, more) => until(page, what, more => { const now = JSON.parse(document.querySelector('#world').dataset.abyssalSky ?? '{}'); return Object.entries(more).every(([key, least]) => now[key] >= least) }, more)
const plays = (page, kind, least) => until(page, 'the ' + kind, ([kind, least]) => (JSON.parse(document.querySelector('#world').dataset.abyssalSky ?? '{}').played?.[kind] ?? 0) >= least, [kind, least])
const times = async (page, kind) => (await sky(page)).played?.[kind] ?? 0
/** In the hall by trigger: up at the open water sends a light there, and at the nearest bubble bats it. Then a hand into one. */
async function playInXR(page, move) {
  const back = await at(page); await move(0.6 - back[0], -3 - back[2]); await settle(page, 6)
  const was = await sky(page); await pullAt(page, [0.4, 5, 5]); await skyHas(page, 'a light sent up by trigger', { sent: was.sent + 1 }); await skyHas(page, 'and it hangs there', { hung: 1 })
  let hits = (await sky(page)).hits
  // It drifts, and the emulated headset draws slowly: the hand goes with it.
  for (let i = 0; i < 6 && (await sky(page)).hits === hits; i++) await pullAfter(page, () => JSON.parse(document.querySelector('#world').dataset.abyssalSky).ball)
  assert.ok((await sky(page)).hits > hits, 'a bubble batted by trigger')
  hits = (await sky(page)).hits
  for (let i = 0; i < 8 && (await sky(page)).hits === hits; i++) {
    const { ball } = await sky(page); if (!ball) { await settle(page, 4); continue }
    // A swing through it, from one side to the other.
    for (const aside of [-0.45, -0.2, 0, 0.2]) { await page.evaluate(([x, y, z]) => { const { position, controllers: { right } } = window.__holodeckTestDevice; right.position.set(position.x + x, position.y + y, position.z - z + 0.05) }, [ball[0] + aside, ball[1], ball[2]]); await settle(page, 1) }
  }
  assert.ok((await sky(page)).hits > hits, 'a bubble batted by hand')
  // What else is there to play, by trigger: some of it swims, and a bubble may drift between, so a hand that goes with each pulls until it answers.
  for (const kind of ['drum', 'pillar', 'seahorse', 'jelly', 'squid', 'manta']) {
    const before = await times(page, kind)
    for (let i = 0; i < 9 && (await times(page, kind)) === before; i++) await pullAfter(page, ([kind, i]) => { const all = JSON.parse(document.querySelector('#world').dataset.abyssalSky).toys[kind]; return all[i % all.length] }, [kind, i])
    assert.ok((await times(page, kind)) > before, 'a trigger at the ' + kind)
  }
  // And by hand: a blow on a drum from above, and a stroke for a seahorse.
  const { right } = { right: point => page.evaluate(([x, y, z]) => { const { position, controllers: { right } } = window.__holodeckTestDevice; right.position.set(position.x + x, position.y + y, position.z - z + 0.05) }, point) }
  for (const kind of ['drum', 'seahorse']) {
    const { toys } = await sky(page), [x, y, z] = toys[kind][0]; await move(x, z - 0.45); await settle(page, 6); const before = await times(page, kind)
    for (let i = 0; i < 6 && (await times(page, kind)) === before; i++) { const [a, b, c] = (await sky(page)).toys[kind][0]; for (const over of [0.35, 0.15, 0, 0.3]) { await right([a, b + over, c]); await settle(page, 2) } }
    assert.ok((await times(page, kind)) > before, 'a hand at the ' + kind)
  }
  await page.evaluate(() => { const [x, y, z] = window.__swimHand, { right } = window.__holodeckTestDevice.controllers; right.position.set(x, y, z); right.quaternion.set(0, 0, 0, 1) })
  const now = await at(page); await move(back[0] - now[0], back[2] - now[2]); await settle(page, 4)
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
  await playInXR(page, move)
  // Before the booth, a trigger at Serendipity asks her down to dance; then back to where they came in.
  const [bx, , bz] = boothPoint([0, 0, 6]); await move(bx - px, bz - pz)
  await djs(page, 'Serendipity at the decks', 'desk'); await settle(page, 4)
  const eyes = await at(page), both = (await world(page, 'djs')).includes('sabrina')
  // By herself she goes from one deck to the other, further apart than a press forgives: a pull at each until one finds her.
  // A trigger answers when it is let go, so nothing can be waited for while it is held.
  const before = await world(page, 'djAsked'), centers = both ? [AT_DESK.shared] : [AT_DESK.alone, -AT_DESK.alone]
  for (const x of centers) {
    const her = atDecks(x).map((v, i) => v - eyes[i])
    await page.evaluate(([right, up, ahead]) => {
      const below = -0.15, forward = 0.3
      const { position, controllers: { right: hand } } = window.__holodeckTestDevice
      const yaw = -Math.atan2(right, ahead - forward) / 2, pitch = Math.atan2(up - below, Math.hypot(right, ahead - forward)) / 2
      hand.position.set(position.x, position.y + below, position.z - forward)
      hand.quaternion.set(Math.cos(yaw) * Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch), -Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    }, her)
    await settle(page, 4); await right({ trigger: 1 })
    try { await settle(page, 4) } finally { await right({ trigger: 0 }); await settle(page, 4) }
    const asked = await world(page, 'djAsked')
    if (asked !== before && asked.startsWith('serendipity:')) break
  }
  await until(page, 'Serendipity asked down', before => { const asked = document.querySelector('#world').dataset.djAsked ?? ''; return asked !== before && asked.startsWith('serendipity:') }, before)
  await page.evaluate(() => { const [x, y, z] = window.__swimHand, { right } = window.__holodeckTestDevice.controllers; right.position.set(x, y, z); right.quaternion.set(0, 0, 0, 1) })
  await move(px - bx, pz - bz); await settle(page, 4)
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
  console.log('PASS emulated Quest swims in the Abyssal Symphony by stick and by button, plays the singing coral by hand, sends a light up, bats bubbles and plays drums, pillars, jellyfish, seahorses, squid and a manta by trigger or by hand, asks Serendipity down from her decks, and steps through the sluice and back')
}
