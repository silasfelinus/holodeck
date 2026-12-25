// Neon Neko Underground, in the page and in an emulated headset (Conductor resonance-worlds
// t-018, t-022): in from the Places list, everything built and drawn, the club awake, and
// Serendipity at her decks in what she wears there. What hands and rare events do is in
// test/neon-life.test.ts, where nothing has to be waited for.
import assert from 'node:assert/strict'
import { goTo, settle } from './page-tools.mjs'
import { until } from './city-town.mjs'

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
  if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: shots + '/holodeck-neon-neko.png' }) }
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  assert.doesNotMatch(await world(page, 'djs'), /desk|floor/, 'the booth is left behind')
  console.log('PASS Neon Neko Underground: built and drawn, with Serendipity in costume at her decks, and out to the city again')
}
export async function clubInXR(page) {
  await theClub(page)
  await goTo(page, 'hall'); await isIn(page, 'hub')
  console.log('PASS emulated Quest visits Neon Neko Underground, with Serendipity in costume at her decks')
}
