// Neon Neko Underground, in the page and in an emulated headset (Conductor resonance-worlds
// t-018, t-022, t-030): in from the Places list, everything built and drawn, the club awake, and
// Serendipity at her decks in what she wears there. What hands and rare events do is in
// test/neon-life.test.ts and test/neon-play.test.ts, where nothing has to be waited for.
import assert from 'node:assert/strict'
import { goTo, settle } from './page-tools.mjs'
import { until } from './city-town.mjs'
import { askSerendipityDown, eyesIn, pullAt, step } from './trigger.mjs'
import { CLUB } from '../../../packages/neon/club.ts'
import { BEANS, CANNONS, CANNON_HIGH, GRID, LUCKY, PAW, RAIN_SIGN, SIGNS, TREES, boothPoint, onPaw, padAt, placed } from '../../../packages/neon/plan.ts'

const world = (page, key) => page.evaluate(key => document.querySelector('#world').dataset[key] ?? '', key)
const isIn = (page, zone) => until(page, 'zone ' + zone, zone => document.querySelector('#world').dataset.zone === zone, zone)
async function theClub(page) {
  await goTo(page, 'neon'); await isIn(page, 'neon')
  await until(page, 'the club', () => { const { neon, neonNow } = document.querySelector('#world').dataset; return neon === 'built' && !!neonNow }, undefined, 120000)
  await until(page, 'its own effects', () => document.querySelector('#world').dataset.effectWorld === 'neon')
  await until(page, 'Serendipity at the decks', () => /serendipity:desk/.test(document.querySelector('#world').dataset.djs ?? ''), undefined, 120000)
  await settle(page, 6)
  assert.match(await world(page, 'djCostumes'), /serendipity:(The netrunner|no model)/, 'dressed for the club, and her costume can be drawn')
  assert.equal(JSON.parse(await world(page, 'neonNow')).broken, '', 'everything in it can be drawn')
}
const now = page => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.neonNow))
const counts = async (page, what) => { const { went, sky, hits } = await now(page); return what === 'sent' ? sky.sent : what === 'hits' ? hits : went[what] ?? 0 }
/** Tries a thing a few times: something that flies or drifts may be in between, and rightly takes the press first. */
async function answers(page, what, attempt, tries = 5) {
  const was = await counts(page, what)
  for (let i = 0; i < tries; i++) { await attempt(i); await page.waitForTimeout(300); if (await counts(page, what) > was) return }
  assert.fail(what + ' did not answer: ' + JSON.stringify(await now(page)))
}
export async function nightAtTheClub(page, shots) {
  await theClub(page)
  // How often rare events come is one answer for every world.
  const rare = page.locator('#effects-panel select[aria-label="Rare events"]'), choose = how => rare.evaluate((list, how) => { list.value = how; list.dispatchEvent(new Event('change')) }, how), chosen = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('holodeck.effect-profiles')).current).map(s => s.rare))
  assert.equal(await rare.inputValue(), 'sometimes'); await choose('never'); assert.ok((await chosen()).every(how => how === 'never')); await choose('sometimes'); assert.ok((await chosen()).every(how => how === 'sometimes'))
  // A press with the mouse at the glass: that tile sounds, and light runs out from it.
  const { x, y, width, height } = await page.locator('#world').boundingBox()
  await answers(page, 'tile', i => page.mouse.click(x + width * (0.46 + 0.03 * i), y + height * (0.74 + 0.03 * i)))
  if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: shots + '/holodeck-neon-neko.png' }) }
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  assert.doesNotMatch(await world(page, 'djs'), /desk|floor/, 'the booth is left behind')
  console.log('PASS Neon Neko Underground: built and drawn, with Serendipity in costume at her decks, a tile of its glass played, and out to the city again')
}
/** By hand: a pad of the beat machine, the paw drum and a fog cannon. By trigger: rain, a tree, a tile of the glass, a ball, and a light up into the sky. */
async function playInXR(page, x, z) {
  const here = () => eyesIn(page, CLUB.origin), to = async (x, z) => { const [a, , b] = await here(); await step(page, x - a, z - b); await settle(page, 6) }
  const hand = async at => { const [x, y, z] = await here(); await page.evaluate(([x, y, z]) => { const { position, controllers: { right } } = window.__holodeckTestDevice; right.quaternion.set(0, 0, 0, 1); right.position.set(position.x + x, position.y + y, position.z - z) }, [at[0] - x, at[1] - y, at[2] - z]); await settle(page, 4) }
  const was = await page.evaluate(() => { const { right } = window.__holodeckTestDevice.controllers; return [right.position.x - window.__holodeckTestDevice.position.x, right.position.y, right.position.z - window.__holodeckTestDevice.position.z] }), rest = () => page.evaluate(([x, y, z]) => { const { position, controllers: { right } } = window.__holodeckTestDevice; right.position.set(position.x + x, y, position.z + z) }, was)
  const by = async (what, at, from) => answers(page, what, async () => { for (const f of [1, 0.7, 0.4, 0.15, 0, -0.12, -0.25, 0.4, 1]) await hand(at.map((v, i) => v + from[i] * f)) })
  const pull = (what, at) => answers(page, what, async () => { const eyes = await here(); await pullAt(page, (typeof at === 'function' ? await at(eyes) : at).map((v, i) => v - eyes[i])) })
  await to(7.7, 0.6); await by('pad', placed(GRID.at, GRID.yaw, padAt(20)), [-0.35, 0, 0])
  await to(-7.3, 0.6); await by('bean', placed(PAW.at, PAW.yaw, onPaw(BEANS[0].u, BEANS[0].v)), [0, 0.4, 0])
  await to(CANNONS[0][0] + 0.5, CANNONS[0][2] - 0.4); await by('fog', [CANNONS[0][0], CANNON_HIGH, CANNONS[0][2]], [0, 0.4, 0]); await rest()
  await to(-4.2, -8.4); await pull('sign', SIGNS[RAIN_SIGN].at)
  await to(7.6, -11.6); await pull('tree', [TREES[1].at[0], TREES[1].crown, TREES[1].at[2]])
  await to(0, -5.4); await pull('tile', ([x, , z]) => [x + 0.4, 0, z + 2.4])
  await answers(page, 'sent', i => pullAt(page, [0.6 - 0.4 * i, 7, 3]))
  await answers(page, 'hits', async () => { const [a, b, c] = (await world(page, 'neonBall')).split(',').map(Number); if (Number.isFinite(c)) await pullAt(page, [a, b, c]) }, 8)
  assert.equal((await now(page)).broken, ''); assert.match(await world(page, 'neonDetail'), /^[0-3]$/)
  await to(x, z); await settle(page, 4)
}
export async function clubInXR(page) {
  await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1))
  await theClub(page)
  // A trigger reaches what the club has of its own, and the booth.
  const [x, y, z] = await eyesIn(page, CLUB.origin), beckoned = () => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.neonNow).went.luck ?? 0), before = await beckoned()
  await pullAt(page, [LUCKY.at[0] - x, LUCKY.high + 0.35 - y, LUCKY.at[2] - z])
  await until(page, 'the lucky cat', before => (JSON.parse(document.querySelector('#world').dataset.neonNow).went.luck ?? 0) > before, before)
  await playInXR(page, x, z)
  const [bx, , bz] = boothPoint([0, 0, 6]); await step(page, bx - x, bz - z); await settle(page, 6)
  await askSerendipityDown(page, CLUB.origin, boothPoint)
  await step(page, x - bx, z - bz); await settle(page, 4)
  await goTo(page, 'hall'); await isIn(page, 'hub'); await settle(page, 6)
  const [from] = await eyesIn(page, [0, 0, 0]); await step(page, 0.4, 0); await settle(page, 6); const went = (await eyesIn(page, [0, 0, 0]))[0] - from; await step(page, -0.4, 0); await settle(page, 4)
  assert.ok(Math.abs(went - 0.4) < 0.05, 'a step east is still a step east: ' + went)
  console.log('PASS emulated Quest has the lucky cat of Neon Neko Underground beckon by trigger, plays its beat machine, paw drum and fog by hand and its rain, blossom, glass, sky and balls by trigger, and asks Serendipity down from her decks')
}
