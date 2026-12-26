// Neon Neko Underground, in the page and in an emulated headset (Conductor resonance-worlds
// t-018, t-022): in from the Places list, everything built and drawn, the club awake, and
// Serendipity at her decks in what she wears there. What hands and rare events do is in
// test/neon-life.test.ts, where nothing has to be waited for.
import assert from 'node:assert/strict'
import { goTo, settle } from './page-tools.mjs'
import { until } from './city-town.mjs'
import { askSerendipityDown, eyesIn, pullAt, step } from './trigger.mjs'
import { CLUB } from '../../../packages/neon/club.ts'
import { LUCKY, boothPoint } from '../../../packages/neon/plan.ts'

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
export async function nightAtTheClub(page, shots) {
  await theClub(page)
  // How often rare events come is one answer for every world.
  const rare = page.locator('#effects-panel select[aria-label="Rare events"]'), choose = how => rare.evaluate((list, how) => { list.value = how; list.dispatchEvent(new Event('change')) }, how), chosen = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('holodeck.effect-profiles')).current).map(s => s.rare))
  assert.equal(await rare.inputValue(), 'sometimes'); await choose('never'); assert.ok((await chosen()).every(how => how === 'never')); await choose('sometimes'); assert.ok((await chosen()).every(how => how === 'sometimes'))
  if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: shots + '/holodeck-neon-neko.png' }) }
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  assert.doesNotMatch(await world(page, 'djs'), /desk|floor/, 'the booth is left behind')
  console.log('PASS Neon Neko Underground: built and drawn, with Serendipity in costume at her decks, and out to the city again')
}
export async function clubInXR(page) {
  await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1))
  await theClub(page)
  // A trigger reaches what the club has of its own, and the booth.
  const [x, y, z] = await eyesIn(page, CLUB.origin), beckoned = () => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.neonNow).went.luck ?? 0), before = await beckoned()
  await pullAt(page, [LUCKY.at[0] - x, LUCKY.high + 0.35 - y, LUCKY.at[2] - z])
  await until(page, 'the lucky cat', before => (JSON.parse(document.querySelector('#world').dataset.neonNow).went.luck ?? 0) > before, before)
  const [bx, , bz] = boothPoint([0, 0, 6]); await step(page, bx - x, bz - z); await settle(page, 6)
  await askSerendipityDown(page, CLUB.origin, boothPoint)
  await step(page, x - bx, z - bz); await settle(page, 4)
  await goTo(page, 'hall'); await isIn(page, 'hub'); await settle(page, 6)
  const [from] = await eyesIn(page, [0, 0, 0]); await step(page, 0.4, 0); await settle(page, 6); const went = (await eyesIn(page, [0, 0, 0]))[0] - from; await step(page, -0.4, 0); await settle(page, 4)
  assert.ok(Math.abs(went - 0.4) < 0.05, 'a step east is still a step east: ' + went)
  console.log('PASS emulated Quest has the lucky cat of Neon Neko Underground beckon by trigger, and asks Serendipity down from her decks')
}
