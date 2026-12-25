// The Space Couch in the page and in an emulated headset: in through the
// hall's doorway, onto the couch, up through the ceiling, and home again.
import assert from 'node:assert/strict'
import { tap } from './page-tools.mjs'
import { HUB, HUB_SPAWN } from '../src/launchHubLayout.ts'
import { COUCH_SPACE, couchLocal, couchPoint } from '../src/spaceLayout.ts'
import { CONSOLE, COUCH, RIDER } from '../../../packages/space-couch/room.ts'

const world = page => page.locator('#world')
const state = page => page.evaluate(() => { const { zone, couchMode, couchSeated, couchLid, couchMeeting, couchMet, couchAt, couchPanel, couchCredits, couchJob, couchRaid, couchVisitor, xrPoseX, xrPoseY, xrPoseZ, cameraX, cameraZ, xrFrames } = document.querySelector('#world').dataset; return { zone, couchMode, couchSeated, couchLid, couchMeeting, couchMet, couchAt, couchPanel, couchCredits, couchJob, couchRaid, couchVisitor, xr: [xrPoseX, xrPoseY, xrPoseZ], camera: [cameraX, cameraZ], xrFrames } })
async function until(page, key, want, timeout = 45000) {
  try {
    await page.waitForFunction(({ key, want }) => { const value = document.querySelector('#world')?.dataset[key] ?? ''; return want === '*' ? value !== '' : want.startsWith('~') ? value.includes(want.slice(1)) : value === want }, { key, want }, { timeout })
  } catch (error) { console.error('Space Couch: waiting for ' + key + ' = ' + want, await state(page)); throw error }
}

/** A couch that has been out before: an autopilot, some money, and a job for the bar that only wants handing in. The room reads it when it is first built, so this comes before any visit. */
export const packTheCouch = page => page.evaluate(() => localStorage.setItem('holodeck.space-couch.v1', JSON.stringify({ credits: 300, cargo: { springsteel: 5 }, levels: { autopilot: 1 }, quests: { done: [], active: 'table-four', count: 0 } })))

export async function rideTheCouchFlat(page) {
  const canvas = world(page)
  // Pressing reset works on the next frame and lets go of every held key, so stand at the spawn first.
  await page.waitForFunction(([x, z]) => { const { zone, cameraX, cameraZ } = document.querySelector('#world').dataset; return zone === 'hub' && Math.abs(Number(cameraX) - x) < 0.08 && Math.abs(Number(cameraZ) - z) < 0.08 }, [HUB_SPAWN.position[0], HUB_SPAWN.position[2]], { timeout: 10000 })
  // From the spawn the south-east doorway is straight to the right.
  await page.evaluate(() => { const walk = window.__walk = [], tick = () => { const { zone, cameraX, cameraZ, hubDestination, house } = document.querySelector('#world').dataset, now = [zone, cameraX, cameraZ, hubDestination, house].join(' '); if (now !== walk.at(-1)?.[1]) walk.push([Math.round(performance.now()), now]); requestAnimationFrame(tick) }; tick() })
  // Short steps: a slow runner's long frame would slide somebody holding the key right past it.
  for (let step = 0; step < 60 && await canvas.getAttribute('data-zone') === 'hub'; step++) {
    await page.keyboard.down('d')
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await page.keyboard.up('d')
    await page.evaluate(() => new Promise(resolve => { let last; const tick = () => { const now = document.querySelector('#world').dataset.cameraX; if (now === last) resolve(); else { last = now; requestAnimationFrame(tick) } }; tick() }))
  }
  await until(page, 'zone', 'space-couch', 10000).catch(async error => { console.error(await page.evaluate(() => window.__walk.map(at => at.join(' ')).join('\n'))); throw error })
  assert.equal(await canvas.getAttribute('data-hub-destination'), 'space-couch')
  await page.keyboard.press('Enter')
  await until(page, 'couchSeated', 'true')
  await page.keyboard.press('o')
  await until(page, 'couchLid', 'open')
  await page.keyboard.press('l')
  await until(page, 'couchMode', 'ascent')
  await page.waitForTimeout(600)
  await page.keyboard.press('n')
  await until(page, 'couchMode', 'flight')
  await page.waitForTimeout(600)
  // The autopilot takes the job in hand first: to Serendipity, on Ione's shoulder.
  await page.keyboard.press('n')
  await until(page, 'couchPanel', 'bar', 90000)
  const row = async (key, then) => { await page.waitForTimeout(100); await page.keyboard.press(key); if (then) await until(page, 'couchPanel', then, 10000) }
  await row('1')
  await until(page, 'couchJob', '', 10000)
  assert.equal(await canvas.getAttribute('data-couch-credits'), '350', 'paid for the springsteel')
  await row('2', 'board')
  await row('5', 'bar')
  await row('3', 'shop0')
  await row('2')
  await until(page, 'couchCredits', '290', 10000)
  await row('5', 'bar')
  await row('4', 'tables')
  await row('1', 'blackjack')
  // The cards are really shuffled. Two stands; two again leaves the table. A blackjack ends the hand on the deal, so there the first two leaves.
  for (let press = 0; press < 2 && await canvas.getAttribute('data-couch-panel') === 'blackjack'; press++) {
    await row('2')
    await page.evaluate(() => new Promise(resolve => { let left = 3; const tick = () => left-- ? requestAnimationFrame(tick) : resolve(); tick() }))
  }
  // Trouble on the terrace: in behind a card table, shoot, duck, and think better of it.
  await until(page, 'couchPanel', 'tables', 10000)
  await row('5', 'raid-casino')
  await row('1')
  await until(page, 'couchRaid', '~casino:0:', 60000)
  await page.keyboard.down('f')
  await page.waitForTimeout(1200)
  await page.keyboard.up('f')
  await page.keyboard.down('s')
  await page.waitForTimeout(500)
  await page.keyboard.up('s')
  await page.keyboard.press('x')
  await page.keyboard.press('x')
  await until(page, 'couchRaid', '', 10000)
  await until(page, 'couchPanel', 'tables', 10000)
  assert.match(await page.evaluate(() => localStorage.getItem('holodeck.space-couch.v1')), /"springs":1/, 'the couch keeps what it buys')
  await page.waitForTimeout(600)
  await page.keyboard.press('n')
  await until(page, 'couchMeeting', '*', 90000)
  const id = await canvas.getAttribute('data-couch-meeting')
  await page.keyboard.press('1')
  await until(page, 'couchMeeting', id + ':said')
  await page.keyboard.press('Enter')
  await until(page, 'couchMeeting', '')
  assert.ok((await canvas.getAttribute('data-couch-met')).includes(id))
  const from = await canvas.getAttribute('data-couch-at')
  await page.keyboard.down('w')
  try { await page.waitForFunction(from => document.querySelector('#world').dataset.couchAt !== from, from) } finally { await page.keyboard.up('w') }
  await page.keyboard.press('l')
  await until(page, 'couchMode', 'descent')
  await page.waitForTimeout(600)
  await page.keyboard.press('n')
  await until(page, 'couchMode', 'room')
  assert.equal(await canvas.getAttribute('data-couch-seated'), 'true', 'home, still on the couch')
  // Every trip leaves something between the cushions.
  await until(page, 'couchRummage', 'true', 10000)
  await page.waitForTimeout(600)
  await page.keyboard.press('r')
  await until(page, 'couchRummage', 'false', 10000)
  // And the quick way: straight up and straight back. The armrest is still open.
  assert.equal(await canvas.getAttribute('data-couch-lid'), 'open')
  await page.waitForTimeout(600)
  await page.keyboard.press('k')
  await until(page, 'couchMode', 'flight', 10000)
  await page.waitForTimeout(600)
  await page.keyboard.press('l')
  await until(page, 'couchMode', 'room', 15000)
  await page.waitForTimeout(800)
  await page.keyboard.press('s')
  await until(page, 'couchSeated', 'false')
  await tap(page, '#reset')
  await until(page, 'zone', 'hub')
  await page.waitForFunction(z => Math.abs(Number(document.querySelector('#world')?.dataset.cameraZ) - z) < 0.08, HUB_SPAWN.position[2])
  await canvas.focus()
  console.log('PASS the Space Couch: walk in, sit, armrest, launch, hand in a job, buy an upgrade, play a hand, step into a mission, meet someone, fly, come home and reach between the cushions')
}

export async function rideTheCouchInXR(page) {
  const pose = async () => (await state(page)).xr.map(Number)
  // The emulator's tracking space is right-handed: its z runs the other way. Nothing here has turned it yet.
  const at = await pose(), door = HUB.apothem - 0.35, s = Math.sin(COUCH_SPACE.yaw), c = Math.cos(COUCH_SPACE.yaw)
  await page.evaluate(({ dx, dz }) => { const d = window.__holodeckTestDevice; d.quaternion.set(0, 0, 0, 1); d.position.x += dx; d.position.z -= dz }, { dx: HUB.center[0] + s * door - at[0], dz: HUB.center[2] + c * door - at[2] })
  await until(page, 'zone', 'space-couch', 20000)
  // Point the right controller, held before the eyes, `right`, `up` and `ahead` of where the emulated head faces, and pull its trigger.
  const press = (right, up, ahead) => page.evaluate(async ([right, up, ahead]) => {
    const device = window.__holodeckTestDevice, controller = device.controllers.right, wait = ms => new Promise(resolve => setTimeout(resolve, ms))
    const yaw = -Math.atan2(right, ahead) / 2, pitch = Math.atan2(up, Math.hypot(right, ahead)) / 2
    // A little way along what it points at: exactly in the eyes it has no place on the picture, and Babylon's own pointer throws.
    const far = Math.hypot(right, up, ahead) / 0.1
    controller.position.set(device.position.x + right / far, device.position.y + up / far, device.position.z - ahead / far)
    controller.quaternion.set(Math.cos(yaw) * Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch), -Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    await wait(400)
    controller.updateButtonValue('trigger', 1)
    await wait(300)
    controller.updateButtonValue('trigger', 0)
    await wait(300)
  }, [right, up, ahead])
  await page.waitForTimeout(500)
  const eyes = await pose(), seat = couchPoint([COUCH[0], 0.72, COUCH[2]])
  assert.ok(Math.abs(couchLocal(eyes)[2]) < 3, 'inside, near the doorway')
  await press(seat[0] - eyes[0], seat[1] - eyes[1], seat[2] - eyes[2])
  await until(page, 'couchSeated', 'true', 20000)
  await page.waitForTimeout(700)
  const cushion = couchPoint([COUCH[0] + RIDER.x, RIDER.eyes, COUCH[2] + RIDER.z]), seated = async () => Math.hypot(...(await pose()).map((v, i) => v - cushion[i]))
  assert.ok(await seated() < 0.1, 'the headset is on the cushion: ' + JSON.stringify([await pose(), cushion]))
  // Sitting is no game yet; flying is, and then both sticks clicked together are the tablet.
  const tabletBy = by => page.waitForFunction(by => document.querySelector('#world').dataset.xrTabletBy === by, by, { timeout: 20000 })
  await tabletBy('buttons')
  // From here the emulated head faces the TV, so everything on the couch is simply right, up and ahead of it.
  const part = ([x, y, z]) => [x - RIDER.x, y - RIDER.eyes, z - RIDER.z]
  await press(...part(CONSOLE.launch))
  await until(page, 'couchLid', 'open', 20000)
  // A fingertip on the red button.
  await page.evaluate(([x, y, z]) => { const d = window.__holodeckTestDevice; d.controllers.right.quaternion.set(0, 0, 0, 1); d.controllers.right.position.set(d.position.x + x, d.position.y + y, d.position.z - z) }, part(CONSOLE.launch))
  await until(page, 'couchMode', 'ascent', 20000)
  await press(...part(CONSOLE.side))
  await until(page, 'couchMode', 'flight')
  await tabletBy('sticks')
  const from = (await state(page)).couchAt
  await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateAxes('thumbstick', 0, -1))
  try { await page.waitForFunction(from => { const [x, , z] = document.querySelector('#world').dataset.couchAt.split(',').map(Number), [a, , b] = from.split(',').map(Number); return Math.hypot(x - a, z - b) > 3 }, from, { timeout: 45000 }) }
  finally { await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateAxes('thumbstick', 0, 0)) }
  assert.ok(await seated() < 0.1, 'the solar system moves; whoever sits on the couch does not')
  await press(...part(CONSOLE.launch))
  await until(page, 'couchMode', 'descent')
  await press(...part(CONSOLE.side))
  await until(page, 'couchMode', 'room')
  await page.waitForTimeout(900)
  await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateAxes('thumbstick', 0, -1))
  try { await until(page, 'couchSeated', 'false', 20000) } finally { await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateAxes('thumbstick', 0, 0)) }
  assert.equal(await page.locator('#enter').textContent(), 'Exit VR')
  console.log('PASS emulated Quest rides the Space Couch: seat, armrest, red button, flight and home, without leaving VR')
}
