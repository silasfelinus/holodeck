// The Dream Theatre (Conductor resonance-worlds t-021): in from the Places list and by its own
// doors on Fuse Street, down on the velvet sofa and up again, over to the hi-fi, and out by the
// doors at the back; and in an emulated headset, a pull at the sofa and a step through the doors.
import assert from 'node:assert/strict'
import { ARRIVAL, DOORS, DREAM, SEATS } from '../../../packages/dream-theatre/plan.ts'
import { placeOf, spotOf } from '../../../packages/superfamous/town.ts'
import { click, stepInto, until } from './city-town.mjs'
import { goTo, settle } from './page-tools.mjs'

const isIn = (page, zone) => until(page, 'zone ' + zone, zone => document.querySelector('#world').dataset.zone === zone, zone, 120000)
const dream = page => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.dream ?? '{}'))
const waits = (page, what, wanted) => until(page, what, wanted => { const now = JSON.parse(document.querySelector('#world').dataset.dream ?? '{}'); return !!now.at && Object.entries(wanted).every(([key, value]) => key === 'near' ? Math.hypot(now.at[0] - value[0], now.at[2] - value[1]) < (value[2] ?? 0.6) : now[key] === value) }, wanted, 120000)
const hold = async (page, key, axis, more) => {
  await page.keyboard.down(key)
  try { await until(page, 'a walk by ' + key, ([axis, more]) => { const v = JSON.parse(document.querySelector('#world').dataset.dream).at[axis]; return more[0] === '>' ? v > more[1] : v < more[1] }, [axis, more], 120000) } finally { await page.keyboard.up(key) }
}
const front = placeOf('dream-theatre'), street = spotOf(front), sofa = SEATS.find(s => s.id === 'sofa')
const byItsFront = page => until(page, 'its front on Fuse Street', ([x, z]) => { const at = document.querySelector('#world').dataset.superfamousAt?.split(',').map(Number); return !!at && Math.hypot(at[0] - x, at[2] - z) < 2 }, [street.feet[0], street.feet[2]], 120000)
/** Where they are put down, or, for whoever was still walking backwards as they came in, between there and the doors. */
const inside = async page => { await isIn(page, 'dream-theatre'); await waits(page, 'inside the doors', { near: [ARRIVAL.feet[0], ARRIVAL.feet[2], ARRIVAL.feet[2] - DOORS.at[2]] }) }

export async function anEveningAtTheTheatre(page, shots) {
  await goTo(page, 'dream-theatre'); await inside(page); await settle(page, 3)
  const world = page.locator('#world'), back = page.locator('#go-back')
  assert.equal(await world.getAttribute('data-effect-world'), 'theatre', 'with music effects of its own')
  assert.equal((await dream(page)).effects, true)
  await until(page, 'the screen over the stage', () => { const { up, world, broken } = JSON.parse(document.querySelector('#world').dataset.theatre); return up && world === 'theatre' && broken === '' })
  if (shots) { await page.waitForTimeout(4000); await page.screenshot({ path: shots + '/holodeck-dream-theatre.png' }) }
  // Down on the sofa, where they stay, and up again by walking.
  const [x, y, z] = (await dream(page)).at, pitch = Math.atan2(ARRIVAL.look[1] - y, ARRIVAL.look[2] - z)
  await click(page, [sofa.at[0] - x, 0.8 - y, sofa.at[2] - z], pitch); await waits(page, 'the sofa', { sat: 'sofa', near: [sofa.at[0], sofa.at[2], 0.1] })
  await settle(page, 6); const sits = (await dream(page)).at; assert.ok(sits[1] < 1.3 && Math.abs(sits[2] - sofa.at[2]) < 0.1, 'they sit: ' + sits)
  if (shots) await page.screenshot({ path: shots + '/holodeck-dream-theatre-sofa.png' })
  await world.focus(); await hold(page, 'w', 2, ['>', -2.6]); const up = await dream(page); assert.ok(up.sat === null && Math.abs(up.at[1] - 1.65) < 0.1, 'and stand: ' + JSON.stringify(up.at))
  // Over to the hi-fi, which opens its programme for whoever comes near.
  await hold(page, 'w', 2, ['>', -0.9]); await hold(page, 'a', 0, ['<', -4.6])
  await until(page, 'the hi-fi', () => 'toggle' in JSON.parse(document.querySelector('#world').dataset.dream).player, undefined, 120000)
  if (shots) await page.screenshot({ path: shots + '/holodeck-dream-theatre-hifi.png' })
  assert.equal((await dream(page)).broken, '', 'everything in it can be drawn')
  // Back to the street by the button, in by its own doorway, and out of the doors backwards.
  assert.equal(await back.textContent(), 'Back to Fuse Street'); await back.evaluate(button => button.click()); await isIn(page, 'superfamous'); await byItsFront(page)
  if (shots) { await page.waitForTimeout(2500); await page.screenshot({ path: shots + '/holodeck-dream-theatre-front.png' }) }
  // They come out with their back to it.
  await world.focus(); await stepInto(page, 's', 'dream-theatre'); await inside(page)
  // The doors let them out again once they have stood still.
  await waits(page, 'the doors', { doors: true }); await stepInto(page, 's', 'superfamous'); await byItsFront(page)
  console.log('PASS the Dream Theatre: in from the Places list, down on the sofa and up again, the hi-fi, and out and in by its doors on Fuse Street')
}

export async function theTheatreInXR(page) {
  const move = (x, z) => page.evaluate(([x, z]) => { const d = window.__holodeckTestDevice; d.position.x += x; d.position.z -= z }, [x, z])
  await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1))
  await goTo(page, 'dream-theatre'); await inside(page); await settle(page, 6)
  const rest = await page.evaluate(() => { const { right } = window.__holodeckTestDevice.controllers; return [right.position.x, right.position.y, right.position.z] }), [x, y, z] = (await dream(page)).at
  await page.evaluate(([right, up, ahead]) => {
    const { position, controllers: { right: hand } } = window.__holodeckTestDevice, yaw = -Math.atan2(right, ahead - 0.3) / 2, pitch = Math.atan2(up + 0.15, Math.hypot(right, ahead - 0.3)) / 2
    hand.position.set(position.x, position.y - 0.15, position.z - 0.3); hand.quaternion.set(Math.cos(yaw) * Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch), -Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
  }, [sofa.at[0] - x, 0.8 - y, sofa.at[2] - z])
  const pull = value => page.evaluate(value => window.__holodeckTestDevice.controllers.right.updateButtonValue('trigger', value), value)
  await settle(page, 4); await pull(1); try { await settle(page, 4) } finally { await pull(0) }
  await waits(page, 'at the sofa', { near: [sofa.at[0], sofa.at[2], 0.4] }); assert.ok((await dream(page)).at[1] > 1.2, 'as high as they are over their own floor')
  await page.evaluate(([x, y, z]) => { const { right } = window.__holodeckTestDevice.controllers; right.position.set(x, y, z); right.quaternion.set(0, 0, 0, 1) }, rest)
  // Out by a step through the doors.
  const now = (await dream(page)).at; await move(DOORS.at[0] - now[0], DOORS.at[2] + 0.8 - now[2]); await waits(page, 'by the doors', { near: [DOORS.at[0], DOORS.at[2] + 0.8] }); await settle(page, 4)
  await move(0, -1.2); await isIn(page, 'superfamous'); await byItsFront(page)
  assert.ok(DREAM.origin[2] > 0); await goTo(page, 'hall'); await isIn(page, 'hub')
  console.log('PASS emulated Quest takes a seat in the Dream Theatre and steps out by its doors')
}
