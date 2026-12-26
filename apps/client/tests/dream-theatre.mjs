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
/** What there is to play with, and what has answered (dreamPlay.ts). */
const toys = async page => (await dream(page)).toys, times = async (page, kind) => (await toys(page)).played[kind] ?? 0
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
  // From the sofa: a click at one of the Toy Orchestra, at a footlight, and up over the hall, where a light of their own opens.
  const sofaPitch = Math.atan2(sofa.look[1] - sits[1], sofa.look[2] - sits[2])
  for (const [kind, which] of [['player', 1], ['footlight', 4]]) { const before = await times(page, kind); for (let i = 0; i < 5 && (await times(page, kind)) === before; i++) { const all = (await toys(page)).places[kind]; await click(page, all[(which + i) % all.length], sofaPitch); await page.waitForTimeout(500) } assert.ok((await times(page, kind)) > before, 'a click at a ' + kind) }
  { const { sent } = await toys(page), stage = await world.boundingBox(); for (const u of [0.55, 0.42, 0.68, 0.3]) { await page.mouse.click(stage.x + stage.width * u, stage.y + stage.height * 0.02); await page.waitForTimeout(500); if ((await toys(page)).sent > sent) break } assert.ok((await toys(page)).sent > sent, 'a light sent up by a click') }
  if (shots) await page.screenshot({ path: shots + '/holodeck-dream-theatre-solo.png' })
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
  console.log('PASS the Dream Theatre: in from the Places list, down on the sofa, where a toy plays, a footlight rings and a light goes up, and up again, the hi-fi, and out and in by its doors on Fuse Street')
}

/** By trigger and by hand in an emulated headset: a light sent up, a balloon batted, and a few of whatever else answers. */
async function playInXR(page, move) {
  const rest = await page.evaluate(() => { const { right } = window.__holodeckTestDevice.controllers; return [right.position.x, right.position.y, right.position.z] })
  // The mark over the hi-fi takes whoever pulls at it there: then back to where they were.
  const spot = [5.4, 0.4], stay = async () => { const now = (await dream(page)).at; if (Math.hypot(now[0] - spot[0], now[2] - spot[1]) > 0.6) { await move(spot[0] - now[0], spot[1] - now[2]); await settle(page, 12); await page.waitForTimeout(400) } }
  const back = (await dream(page)).at; await stay()
  const pull = async ([right, up, ahead]) => {
    // The controller lies a hand's breadth along what it points at.
    await page.evaluate(([right, up, ahead]) => { const { position, controllers: { right: hand } } = window.__holodeckTestDevice, far = Math.hypot(right, up, ahead) || 1, yaw = -Math.atan2(right, ahead) / 2, pitch = Math.atan2(up, Math.hypot(right, ahead)) / 2; hand.position.set(position.x + right / far * 0.1, position.y + up / far * 0.1, position.z - ahead / far * 0.1); hand.quaternion.set(Math.cos(yaw) * Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch), -Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)) }, [right, up, ahead])
    const press = value => page.evaluate(value => window.__holodeckTestDevice.controllers.right.updateButtonValue('trigger', value), value)
    await settle(page, 4); await press(1); try { await settle(page, 3) } finally { await press(0) } await settle(page, 4)
  }
  const { sent } = await toys(page); for (const way of [[0.4, 5, 5], [-2, 6, 3], [3, 6, 1]]) { if ((await toys(page)).sent > sent) break; await pull(way) } assert.ok((await toys(page)).sent > sent, 'a light sent up by trigger')
  // Balloons drift, and one may hang between: a pull at each until it answers.
  for (const kind of ['player', 'lever', 'horn', 'box', 'airship', 'whale']) {
    const before = await times(page, kind); for (let i = 0; i < 9 && (await times(page, kind)) === before; i++) { await stay(); const all = (await toys(page)).places[kind].sort((a, b) => b[0] - a[0]); await pull(all[i % all.length]) }
    assert.ok((await times(page, kind)) > before, 'a trigger at the ' + kind)
  }
  let { hits } = await toys(page); for (let i = 0; i < 8 && (await toys(page)).hits === hits; i++) { const { ball } = await toys(page); await stay(); if (ball) await pull(ball) } assert.ok((await toys(page)).hits > hits, 'a balloon batted by trigger')
  const hand = point => page.evaluate(([x, y, z]) => { const { position, controllers: { right } } = window.__holodeckTestDevice; right.position.set(position.x + x, position.y + y, position.z - z + 0.05) }, point)
  for (const kind of ['lever', 'player']) {
    const [x, , z] = (await toys(page)).places[kind][kind === 'lever' ? 0 : 5]; await move(x - (kind === 'lever' ? 0.4 : 0), z - 0.6); await settle(page, 6); const before = await times(page, kind)
    for (let i = 0; i < 6 && (await times(page, kind)) === before; i++) { const [a, b, c] = (await toys(page)).places[kind][kind === 'lever' ? 0 : 5]; for (const [over, ahead] of [[0.6, 0], [0.1, 0], [0, 0.08], [0, 0], [0, -0.08], [-0.1, 0], [0.6, 0]]) { await hand([a, b + over, c + ahead]); await settle(page, 2) } }
    assert.ok((await times(page, kind)) > before, 'a hand at the ' + kind)
  }
  ({ hits } = await toys(page))
  for (let i = 0; i < 8 && (await toys(page)).hits === hits; i++) { const { ball } = await toys(page); if (!ball) { await settle(page, 4); continue } for (const aside of [-0.45, -0.2, 0, 0.2]) { await hand([ball[0] + aside, ball[1], ball[2]]); await settle(page, 1) } }
  assert.ok((await toys(page)).hits > hits, 'a balloon batted by hand')
  await page.evaluate(([x, y, z]) => { const { right } = window.__holodeckTestDevice.controllers; right.position.set(x, y, z); right.quaternion.set(0, 0, 0, 1) }, rest)
  const now = (await dream(page)).at; await move(back[0] - now[0], back[2] - now[2]); await settle(page, 4)
}

export async function theTheatreInXR(page) {
  const move = (x, z) => page.evaluate(([x, z]) => { const d = window.__holodeckTestDevice; d.position.x += x; d.position.z -= z }, [x, z])
  await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1))
  await goTo(page, 'dream-theatre'); await inside(page); await settle(page, 6); await playInXR(page, move)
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
  console.log('PASS emulated Quest sends a light up, bats balloons, asks toys, levers, horns, boxes, a balloon and the whale by trigger or by hand, takes a seat in the Dream Theatre and steps out by its doors')
}
