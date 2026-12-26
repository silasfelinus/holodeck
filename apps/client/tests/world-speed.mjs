// The music worlds' speed test, on the page and in an emulated headset (Conductor
// resonance-worlds t-025): it begins with one press, goes to the first world and measures it,
// stops with one press, and leaves everything as it was. How fast the machine that runs
// this is says nothing about a headset, so no number is looked at.
import assert from 'node:assert/strict'
import { press, tap } from './page-tools.mjs'
import { until } from './city-town.mjs'

const world = (page, key) => page.evaluate(key => document.querySelector('#world').dataset[key] ?? '', key)
const results = page => page.evaluate(() => JSON.parse(localStorage.getItem('holodeck:world-speed-tests') ?? '[]'))
const mine = page => page.evaluate(() => JSON.stringify([localStorage.getItem('holodeck.effect-profiles'), JSON.parse(localStorage.getItem('holodeck.rare-events') ?? '{}').last ?? null]))
/** From a test that has just begun until a step has been measured and it has been stopped. */
async function measured(page, from, before, was, stop) {
  await until(page, 'the first music world', () => document.querySelector('#world').dataset.zone === 'abyssal', undefined, 60000)
  await until(page, 'a step of the speed test', was => { const [r] = JSON.parse(localStorage.getItem('holodeck:world-speed-tests') ?? '[]'); return !!r && r.id !== was && r.steps.length > 0 }, was, 150000)
  if (await world(page, 'worldSpeed') !== 'idle') await stop()
  await until(page, 'the end of the speed test', () => document.querySelector('#world').dataset.worldSpeed === 'idle')
  await until(page, 'the way back', zone => document.querySelector('#world').dataset.zone === zone, from, 60000)
  const [result] = await results(page)
  assert.equal(result.steps[0].id, 'abyssal/ambient'); assert.equal(result.end, 'stopped'); assert.ok(result.steps[0].triangles > 1000 && result.steps[0].drawCalls > 5, 'the ocean was there: ' + JSON.stringify(result.steps[0]))
  assert.equal(await mine(page), before, 'what they chose, and when something rare last came, are as they were')
  return result
}
/** `button` is where the tablet beside the picture has it now. */
export async function speedOnThePage(page, button) {
  const from = await world(page, 'zone'), before = await mine(page), was = (await results(page))[0]?.id
  await press(page, button)
  assert.notEqual(await world(page, 'worldSpeed'), '', 'one press on the tablet begins it')
  const result = await measured(page, from, before, was, () => tap(page, '#world-speed-start'))
  assert.equal(result.immersive, false); assert.match(await page.locator('#world-speed-report').textContent(), /abyssal\/ambient/)
  console.log('PASS the music worlds\u2019 speed test begins with one press on the tablet, measures the ocean, stops with one, and brings them back with their own settings')
}
export async function speedInXR(page, click, roomOrigin, bearer) {
  const from = await world(page, 'zone'), before = await mine(page), was = (await results(page))[0]?.id
  await click('#world-speed-start')
  const result = await measured(page, from, before, was, () => click('#world-speed-start'))
  assert.equal(result.immersive, true)
  let kept
  for (let i = 0; i < 20 && !kept?.results?.length; i++) {
    kept = await page.evaluate(async ([url, bearer]) => (await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' }, body: '{"action":"load"}', credentials: 'omit' })).json(), [roomOrigin + '/account/world-speed-tests', bearer])
    if (!kept.results?.length) await page.waitForTimeout(500)
  }
  assert.equal(kept.results?.[0]?.id, result.id, 'the room service has the result: ' + JSON.stringify(kept).slice(0, 200))
  await page.evaluate(() => localStorage.removeItem('holodeck:world-speed-tests'))
  console.log('PASS the music worlds\u2019 speed test runs in the headset from one press, stops with one and leaves its result with the account')
}
