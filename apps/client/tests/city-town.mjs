// The town in the city, in the page and in an emulated headset: to a shop front by
// its sign, up to Superfamous, down the manhole to Slime City, and in and out of the Space Couch's house.
import assert from 'node:assert/strict'
import { AVENUES, PLACES, placeOf, ringSigns, spotOf } from '../../../packages/superfamous/town.ts'
import { HOUSE, housePoint } from '../../../packages/superfamous/townHouse.ts'
import { couchLocal } from '../src/spaceLayout.ts'
import { goTo } from './page-tools.mjs'

const state = page => page.evaluate(() => { const { zone, superfamousAt, superfamousPlace, town, house, ladder, slimeCity, couchSet, cameraX, cameraZ, xrPoseX, xrPoseY, xrPoseZ } = document.querySelector('#world').dataset; return { zone, superfamousAt, superfamousPlace, town, house, ladder, slimeCity, couchSet, cameraX, cameraZ, xr: [xrPoseX, xrPoseY, xrPoseZ].map(Number) } })
export async function until(page, what, test, arg, timeout = 60000) {
  try { await page.waitForFunction(test, arg, { timeout }) } catch (error) { console.error('The town: waiting for ' + what, await state(page)); throw error }
}
const isIn = (page, zone) => until(page, 'zone ' + zone, zone => document.querySelector('#world').dataset.zone === zone, zone)
const near = (page, x, z, far = 1.2) => until(page, `${x}, ${z}`, ([x, z, far]) => { const at = document.querySelector('#world').dataset.superfamousAt?.split(',').map(Number); return !!at && Math.hypot(at[0] - x, at[2] - z) < far }, [x, z, far])

/** Clicks what is so many metres right of, above and ahead of the page's eyes, which look `pitch` radians up. */
export async function click(page, [right, up, ahead], pitch = 0) {
  const canvas = page.locator('#world'), { width, height } = await canvas.boundingBox(), focal = height / (2 * Math.tan(0.4))
  const y = up * Math.cos(pitch) - ahead * Math.sin(pitch), z = ahead * Math.cos(pitch) + up * Math.sin(pitch)
  await canvas.click({ position: { x: width / 2 + right / z * focal, y: height / 2 - y / z * focal } })
}
/** A tile of the open deck, by its place on the picture: the panel hangs 1.35 m off and a little low, tipped back. */
export const tile = (page, x, y, pitch = 0) => { const up = (384 - y) / 1024 * 1.5; return click(page, [(x / 1024 - 0.5) * 1.5, -0.16 + up * Math.cos(0.1), 1.35 + up * Math.sin(0.1)], pitch) }
/** To a place by the open deck's own page of its street. Its tile is counted here as the deck lays them (superfamousCity.ts, `powerPage`), so a new place in the street moves no test. */
export async function tileTo(page, id, pitch = 0) {
  const { avenue } = placeOf(id), at = 1 + PLACES.filter(place => place.avenue === avenue).findIndex(place => place.id === id)
  await tile(page, 146 + Object.keys(AVENUES).indexOf(avenue) * 243.4, 198, pitch); await page.waitForTimeout(800)
  await tile(page, 186 + at % 3 * 326, 286 + Math.floor(at / 3) * 104, pitch)
}
const hold = async (page, key, then) => { await page.keyboard.down(key); try { await then() } finally { await page.keyboard.up(key) } }
/** Short steps into a zone: on a slow runner one long frame of a held key slides far past its door. */
export const stepInto = async (page, key, zone) => {
  const world = page.locator('#world')
  for (let step = 0; step < 90 && await world.getAttribute('data-zone') !== zone; step++) {
    await page.keyboard.down(key)
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await page.keyboard.up(key)
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  }
  await isIn(page, zone)
}

export async function walkTheTown(page, shots) {
  const canvas = page.locator('#world')
  // From the dock, always the middle of the crossing, looking up Splice Avenue.
  await goTo(page, 'hall'); await isIn(page, 'hub')
  await goTo(page, 'city'); await isIn(page, 'superfamous'); await near(page, 0, 0)
  await canvas.focus()
  if (shots) { await until(page, 'its pictures', () => JSON.parse(document.querySelector('#world').dataset.town ?? '{}').hung >= 20, undefined, 9000).catch(() => {}); await page.waitForTimeout(3000); await page.screenshot({ path: shots + '/holodeck-town.png' }) }
  const sign = ringSigns().find(s => s.place.id === 'save-the-plumber')
  await click(page, [sign.at[0], sign.at[1] - 1.65, sign.at[2]], Math.atan2(0.95, 20))
  await until(page, 'the plumber', () => document.querySelector('#world').dataset.superfamousPlace === 'save-the-plumber' && JSON.parse(document.querySelector('#world').dataset.town).front === 'save-the-plumber')
  await page.waitForTimeout(500)
  if (shots) await page.screenshot({ path: shots + '/holodeck-town-front.png' })
  // Up through the smog to Superfamous, by its tile on Fuse Street's page of the deck.
  await page.keyboard.press('p'); await page.waitForTimeout(400)
  await tileTo(page, 'superfamous')
  await until(page, 'the terrace', () => { const { superfamousLift, superfamousAt } = document.querySelector('#world').dataset; return superfamousLift === 'up' && Number(superfamousAt?.split(',')[1]) > 100 })
  if (shots) { await page.waitForTimeout(500); await page.screenshot({ path: shots + '/holodeck-town-superfamous.png' }) }
  // The deck knows every place: The Long Drain, then Slime City.
  await page.keyboard.press('p'); await page.waitForTimeout(400)
  await tileTo(page, 'slime-city')
  await until(page, 'the alley', () => document.querySelector('#world').dataset.superfamousPlace === 'slime-city')
  if (shots) { await page.waitForTimeout(500); await page.screenshot({ path: shots + '/holodeck-town-manhole.png' }) }
  await hold(page, 'w', () => isIn(page, 'slime-city'))
  await until(page, 'the foot of the ladder', () => document.querySelector('#world').dataset.ladder === 'off')
  assert.equal(JSON.parse(await canvas.getAttribute('data-slime-city')).inside, true)
  if (shots) await page.screenshot({ path: shots + '/holodeck-town-ladder.png' })
  // Back to the middle, and to the house at the end of the avenue. Its door opens on the room itself.
  await goTo(page, 'city'); await isIn(page, 'superfamous'); await near(page, 0, 0)
  await canvas.focus()
  await page.keyboard.press('p'); await page.waitForTimeout(400)
  await click(page, [(146 / 1024 - 0.5) * 1.5, -0.16 + (384 - 198) / 1024 * 1.5 * Math.cos(0.1), 1.35 + (384 - 198) / 1024 * 1.5 * Math.sin(0.1)], Math.atan2(0.95, 20)); await page.waitForTimeout(400)
  await click(page, [0, -0.16 + (384 - 286) / 1024 * 1.5 * Math.cos(0.1), 1.35 + (384 - 286) / 1024 * 1.5 * Math.sin(0.1)], Math.atan2(0.95, 20))
  await until(page, 'the house', () => document.querySelector('#world').dataset.superfamousPlace === 'space-couch' && document.querySelector('#world').dataset.house === 'true')
  await page.waitForTimeout(500)
  if (shots) await page.screenshot({ path: shots + '/holodeck-town-house.png' })
  await hold(page, 'w', () => isIn(page, 'space-couch'))
  await page.waitForTimeout(500)
  if (shots) await page.screenshot({ path: shots + '/holodeck-town-inside.png' })
  await stepInto(page, 's', 'superfamous')
  const [x, , z] = HOUSE.door
  await near(page, x, z, 4)
  // In again, and off to the middle by the dock: nobody is sent through the house's door on the way.
  await hold(page, 'w', () => isIn(page, 'space-couch'))
  await goTo(page, 'city'); await isIn(page, 'superfamous'); await near(page, 0, 0)
  console.log('PASS the town: a sign to a shop front, up to Superfamous, the deck to an alley, down the ladder to Slime City, and in and out of the Space Couch\'s house')
}

/** To the duck behind the circus by the deck, on foot into its plughole, and out of the bath again. */
export async function downThePlughole(page, shots) {
  await goTo(page, 'hall'); await isIn(page, 'hub')
  await goTo(page, 'city'); await isIn(page, 'superfamous'); await near(page, 0, 0)
  // Its tile is in the deck's lowest row, which the usual page is too low to show whole.
  const usual = page.viewportSize(); await page.setViewportSize({ width: usual.width, height: 1000 }); await page.waitForTimeout(800)
  await page.locator('#world').focus()
  await page.keyboard.press('p'); await page.waitForTimeout(800)
  await tileTo(page, 'pond', Math.atan2(0.95, 20))
  const { feet } = spotOf(placeOf('pond'))
  await near(page, feet[0], feet[2]); assert.equal((await state(page)).superfamousPlace, 'pond')
  await page.waitForTimeout(500)
  if (shots) await page.screenshot({ path: shots + '/holodeck-town-ducks.png' })
  await page.setViewportSize(usual)
  await hold(page, 'w', () => isIn(page, 'finders-keepers'))
  await until(page, 'a memo about ducks', () => { const { huntRoom, huntPage, huntFound } = document.querySelector('#world').dataset; return huntRoom === 'ducks' && huntPage === 'memo' && /^0\/[45]$/.test(huntFound ?? '') })
  if (shots) await page.screenshot({ path: shots + '/holodeck-ducks.png' })
  await page.locator('#go-back').click(); await isIn(page, 'superfamous')
  await until(page, 'the duck again', () => Number(document.querySelector('#world').dataset.superfamousAt?.split(',')[0]) > 100)
  console.log('PASS What the Duck?!: to the duck behind the circus by the deck, in by its plughole on foot, and out again')
}

/** A headset walks into the house and out again: everything turns with it, and nothing jumps. */
export async function visitTheHouseInXR(page) {
  const move = (x, z) => page.evaluate(([x, z]) => { const d = window.__holodeckTestDevice; d.position.x += x; d.position.z -= z }, [x, z])
  await page.evaluate(() => { window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1); document.querySelector('[data-go="city"]').click() })
  await isIn(page, 'superfamous')
  await until(page, 'the city', () => document.querySelector('#world').dataset.superfamous === 'built')
  await near(page, 0, 0)
  const [x, , z] = HOUSE.door, step = z + 6
  await move(0, step); await near(page, 0, step)
  await move(x, 0); await near(page, x, step)
  await until(page, 'its open door', () => document.querySelector('#world').dataset.house === 'true')
  const inside = housePoint([0, 0, HOUSE.enter + 0.4])[2]
  await move(0, inside - step); await isIn(page, 'space-couch'); await page.waitForTimeout(700)
  const at = couchLocal((await state(page)).xr)
  assert.ok(Math.hypot(at[0], at[2] - HOUSE.enter - 0.4) < 0.3, 'just inside the room: ' + at)
  // The same step back leads out of the same door: the world was turned, not the wearer.
  await move(0, step - inside); await isIn(page, 'superfamous'); await near(page, x, step)
  await goTo(page, 'hall'); await isIn(page, 'hub')
  console.log('PASS emulated Quest walks into the Space Couch\'s house in the city and out again')
}
