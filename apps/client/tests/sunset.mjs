// Nuclear Sunset, in the page and in an emulated headset (Conductor resonance-worlds t-033): in
// from the Places list, a surfboard and a television under a click, the boards by the radio, the
// Half-Lifes' own tune, a rare event when it is called, the sisters in what they wear here, and
// through the drain to Slag Causeway and back. The rest is in test/sunset.test.ts.
import assert from 'node:assert/strict'
import { goTo, settle } from './page-tools.mjs'
import { BEACH, BINGO, BOARDS, DRUM, DRUMS, boothPoint } from '../../../packages/sunset/plan.ts'
import { Bingo } from '../../../packages/sunset/bingo.ts'
import { TARGETS, aimAt } from '../../../packages/sunset/play.ts'
import { POST } from '../../../packages/sunset/signs.ts'
import { OUTFALL } from '../../../packages/superfamous/outfall.ts'
import { click, stepInto, until } from './city-town.mjs'
import { askSerendipityDown, eyesIn, pullAfter, pullAt, step } from './trigger.mjs'

const world = (page, key) => page.evaluate(key => document.querySelector('#world').dataset[key] ?? '', key)
const isIn = (page, zone) => until(page, 'zone ' + zone, zone => document.querySelector('#world').dataset.zone === zone, zone)
const at = async page => (await world(page, 'sunsetAt')).split(',').map(Number)
const says = (page, key, wanted) => until(page, key + ' ' + wanted, ([key, wanted]) => new RegExp(wanted).test(document.querySelector('#world').dataset[key] ?? ''), [key, wanted])
const PITCH = Math.atan2(BEACH.look[1] - BEACH.arrival[1], BEACH.look[2] - BEACH.arrival[2])
/** One of the five boards beside the radio (sunsetSigns.ts, BOARDS). */
const pressBoard = async (page, row) => { const eyes = await at(page); await click(page, [POST.at[0] + 0.3, POST.at[1] + (0.5 - (row + 0.5) / 5) * POST.high, POST.at[2] - 0.2].map((v, i) => v - eyes[i]), PITCH) }
const byDrain = page => until(page, 'Slag Causeway', ([x, z]) => { const at = document.querySelector('#world').dataset.superfamousAt?.split(',').map(Number); return !!at && Math.hypot(at[0] - x, at[2] - z) < 6 }, [OUTFALL.at[0], OUTFALL.at[2]])

async function onTheBeach(page) {
  await goTo(page, 'sunset'); await isIn(page, 'sunset')
  await until(page, 'the beach', () => { const { sunset, sunsetAt } = document.querySelector('#world').dataset; return sunset === 'built' && !!sunsetAt }, undefined, 120000)
  await until(page, 'the way in', ([x, z]) => { const at = document.querySelector('#world').dataset.sunsetAt.split(',').map(Number); return Math.hypot(at[0] - x, at[2] - z) < 1.5 }, [BEACH.arrival[0], BEACH.arrival[2]])
  await settle(page, 3)
}
/** One of a kind that is in view of the page, and the first thing a click there would find, with room to miss by a little. */
function inView(kind, eyes) {
  for (const target of TARGETS) {
    if (target.kind !== kind) continue
    const d = target.at.map((v, i) => v - eyes[i]), l = Math.hypot(...d); if (d[2] < 1 || Math.abs(d[0] / d[2]) > 0.75 || Math.abs(d[1] / d[2]) > 0.36) continue
    const finds = (u, v) => { const w = [d[0] / l + u, d[1] / l + v, d[2] / l], m = Math.hypot(...w); return aimAt(eyes, w.map(v => v / m))?.what.kind === kind }
    if ([[0, 0], [0.012, 0], [-0.012, 0], [0, 0.012], [0, -0.012]].every(([u, v]) => finds(u, v))) return d
  }
  return assert.fail('no ' + kind + ' in view from ' + eyes)
}
/** Something may drift in between, and rightly takes the press first: then once more. */
async function answers(page, kind, attempt, tries = 5) {
  const count = async () => { const [what, many] = (await world(page, 'sunsetAnswer')).split(':'); return what === kind ? Number(many) : 0 }, was = await count()
  for (let i = 0; i < tries; i++) { await attempt(i); for (let k = 0; k < 6; k++) { await page.waitForTimeout(120); if (await count() > was) return } }
  assert.fail(kind + ' did not answer: ' + await world(page, 'sunsetAnswer'))
}

export async function eveningAtTheBeach(page, shots) {
  await onTheBeach(page)
  assert.equal(await world(page, 'effectWorld'), 'sunset', 'with music effects of its own')
  if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: shots + '/holodeck-sunset.png' }) }
  for (const kind of ['tube', 'board']) await answers(page, kind, async () => click(page, inView(kind, await at(page)), PITCH))
  assert.equal(JSON.parse(await world(page, 'sunsetPlayer')).running, false, 'nothing plays by itself')
  await pressBoard(page, 0); await says(page, 'effectPreset', '^ambient$'); await pressBoard(page, 1); await says(page, 'effectPreset', '^immersive$')
  await pressBoard(page, 3); await says(page, 'sunsetGig', '^true$'); await says(page, 'sunsetPlays', '^true$')
  if (shots) { await page.waitForTimeout(6000); await page.screenshot({ path: shots + '/holodeck-sunset-half-lifes.png' }) }
  await pressBoard(page, 3); await says(page, 'sunsetPlays', '^false$')
  await pressBoard(page, 4); await says(page, 'sunsetWonder', '^sunset-grunion-run$')
  await until(page, 'Serendipity at the decks', () => /serendipity:desk/.test(document.querySelector('#world').dataset.djs ?? ''), undefined, 300000)
  assert.match(await world(page, 'djCostumes'), /serendipity:(The swimmer|no model)/, 'and her costume can be drawn')
  assert.equal(await world(page, 'sunsetBroken'), '', 'everything in it can be drawn')
  // Backwards into the drain, and out where Slag Causeway stops; and in again.
  await onTheBeach(page); await page.locator('#world').focus()
  await stepInto(page, 's', 'superfamous'); await byDrain(page)
  await until(page, 'the beach put away', () => document.querySelector('#world').dataset.sunsetInside === 'false')
  await stepInto(page, 'w', 'sunset'); await until(page, 'the beach again', () => document.querySelector('#world').dataset.sunsetInside === 'true')
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  console.log('PASS Nuclear Sunset: in from the Places list, a television and a surfboard answer, the boards change the evening, the Half-Lifes play, the grunion run when they are called, Serendipity plays, and through the drain to Slag Causeway and back')
}

/** By hand: a surfboard and a steel drum. By trigger: a television, a ball out of the bingo cage, a light over the water and a beach ball; and a square of the card by standing on it. */
export async function beachInXR(page) {
  await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1))
  await onTheBeach(page)
  const here = () => eyesIn(page, BEACH.origin), to = async (x, z) => { const [a, , b] = await here(); await step(page, x - a, z - b); await until(page, 'a place on the sand', ([x, z]) => { const at = document.querySelector('#world').dataset.sunsetAt.split(',').map(Number); return Math.hypot(at[0] - x, at[2] - z) < 0.3 }, [x, z]); await settle(page, 4) }
  const [x, , z] = await here(), was = await page.evaluate(() => { const { position, controllers: { right } } = window.__holodeckTestDevice; return [right.position.x - position.x, right.position.y - position.y, right.position.z - position.z] })
  const rest = () => page.evaluate(([x, y, z]) => { const { position, controllers: { right } } = window.__holodeckTestDevice; right.position.set(position.x + x, position.y + y, position.z + z) }, was)
  const hand = async at => { const [x, y, z] = await here(); await page.evaluate(([x, y, z]) => { const { position, controllers: { right } } = window.__holodeckTestDevice; right.quaternion.set(0, 0, 0, 1); right.position.set(position.x + x, position.y + y, position.z - z) }, [at[0] - x, at[1] - y, at[2] - z]); await settle(page, 2) }
  const by = (kind, at, from) => answers(page, kind, async () => { for (const f of [1, 0.6, 0.3, 0, 0.5, 1]) await hand(at.map((v, i) => v + from[i] * f)) })
  const pull = (kind, at) => answers(page, kind, async () => { const eyes = await here(); await pullAt(page, at.map((v, i) => v - eyes[i])) })
  await to(BOARDS[4].at[0] + 0.8, BOARDS[4].at[2] - 0.2); await by('board', [BOARDS[4].at[0], 1.25, BOARDS[4].at[2]], [0.7, 0, 0])
  await to(DRUMS[1].at[0], DRUMS[1].at[2] - 0.9); await by('pan', [DRUMS[1].at[0], DRUM.high, DRUMS[1].at[2]], [0, 0.6, 0]); await rest()
  const set = TARGETS.find(t => t.kind === 'tube' && t.index === 3); await to(set.at[0] - 1.2, set.at[2] - 3); await pull('tube', set.at)
  // Balls out of the cage until one is on the card, and then a step onto its square.
  await to(BINGO.at[0], BINGO.at[2] - 3.4); const draw = TARGETS.find(t => t.kind === 'draw'), card = async () => JSON.parse(await world(page, 'sunsetBingo'))
  for (let i = 0; i < 75 && (await card()).waits < 0; i++) { const { called } = await card(); await pull('ball', draw.at); await until(page, 'the call', called => JSON.parse(document.querySelector('#world').dataset.sunsetBingo).called > called, called) }
  const [bx, , bz] = Bingo.square((await card()).waits), { stamped } = await card(); await to(bx, bz)
  await until(page, 'a square stamped', stamped => JSON.parse(document.querySelector('#world').dataset.sunsetBingo).stamped > stamped, stamped)
  await to(0, 2); const sky = () => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.sunsetSky)), { sent } = await sky()
  for (let i = 0; i < 5 && (await sky()).sent === sent; i++) { await pullAt(page, [0.5 - 0.4 * i, 7, 3]); await page.waitForTimeout(400) }
  assert.ok((await sky()).sent > sent, 'a light sent up by trigger')
  const { hits } = await sky(); for (let i = 0; i < 8 && (await sky()).hits === hits; i++) { await pullAfter(page, () => JSON.parse(document.querySelector('#world').dataset.sunsetSky).ball); await page.waitForTimeout(300) }
  assert.ok((await sky()).hits > hits, 'a beach ball batted by trigger')
  assert.equal(await world(page, 'sunsetBroken'), ''); assert.match(await world(page, 'sunsetDetail'), /^[0-3]$/)
  const [dx, , dz] = boothPoint([0, 0, 6]); await to(dx, dz); await askSerendipityDown(page, BEACH.origin, boothPoint)
  // Into the drain on foot: out on the causeway, looking the same way along the street. A head that looks east already needs no turn, so the emulator's floor stays square to the world afterwards.
  await to(x, z); await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, -Math.SQRT1_2, 0, Math.SQRT1_2)); await settle(page, 6)
  await to(0, -21.6); await step(page, 0, -1.4); await isIn(page, 'superfamous')
  await until(page, 'the city', () => document.querySelector('#world').dataset.superfamous === 'built', undefined, 120000); await byDrain(page)
  await goTo(page, 'hall'); await isIn(page, 'hub')
  console.log('PASS emulated Quest plays a surfboard and a steel drum by hand on Nuclear Sunset, changes a television, draws and stamps a bingo ball, sends a light up and bats a beach ball by trigger, asks Serendipity down, and walks out through the drain')
}
