// The Space Couch in the page and in an emulated headset: in through the
// hall's doorway, onto the couch, up through the ceiling, and home again.
import assert from 'node:assert/strict'
import { HUB, HUB_SPAWN } from '../src/launchHubLayout.ts'
import { COUCH_SPACE, couchLocal, couchPoint } from '../src/spaceLayout.ts'
import { CONSOLE, COUCH, RIDER } from '../../../packages/space-couch/room.ts'

const world = page => page.locator('#world')
const state = page => page.evaluate(() => { const { zone, couchMode, couchSeated, couchLid, couchMeeting, couchMet, couchAt, xrPoseX, xrPoseY, xrPoseZ, cameraX, cameraZ, xrFrames } = document.querySelector('#world').dataset; return { zone, couchMode, couchSeated, couchLid, couchMeeting, couchMet, couchAt, xr: [xrPoseX, xrPoseY, xrPoseZ], camera: [cameraX, cameraZ], xrFrames } })
async function until(page, key, want, timeout = 45000) {
  try {
    await page.waitForFunction(({ key, want }) => { const value = document.querySelector('#world')?.dataset[key] ?? ''; return want === '*' ? value !== '' : want.startsWith('~') ? value.includes(want.slice(1)) : value === want }, { key, want }, { timeout })
  } catch (error) { console.error('Space Couch: waiting for ' + key + ' = ' + want, await state(page)); throw error }
}

export async function rideTheCouchFlat(page, walkTo) {
  const canvas = world(page)
  // From the spawn, up to the south-east doorway's line, then straight at it.
  await walkTo('z', HUB_SPAWN.position[2] + 1.3, 'w', 's')
  await page.keyboard.down('d')
  try { await until(page, 'zone', 'space-couch', 20000) } finally { await page.keyboard.up('d') }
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
  await page.locator('#reset').click()
  await until(page, 'zone', 'hub')
  await page.waitForFunction(z => Math.abs(Number(document.querySelector('#world')?.dataset.cameraZ) - z) < 0.08, HUB_SPAWN.position[2])
  await canvas.focus()
  console.log('PASS the Space Couch: walk in, sit, armrest, launch, meet someone, fly and come home')
}

export async function rideTheCouchInXR(page) {
  const pose = async () => (await state(page)).xr.map(Number)
  // The emulator's tracking space is right-handed: its z runs the other way. Nothing here has turned it yet.
  const at = await pose(), door = HUB.apothem - 0.35, s = Math.sin(COUCH_SPACE.yaw), c = Math.cos(COUCH_SPACE.yaw)
  await page.evaluate(({ dx, dz }) => { const d = window.__holodeckTestDevice; d.quaternion.set(0, 0, 0, 1); d.position.x += dx; d.position.z -= dz }, { dx: HUB.center[0] + s * door - at[0], dz: HUB.center[2] + c * door - at[2] })
  await until(page, 'zone', 'space-couch', 20000)
  // Point the right controller, held at the eyes, `right`, `up` and `ahead` of where the emulated head faces, and pull its trigger.
  const press = (right, up, ahead) => page.evaluate(async ([right, up, ahead]) => {
    const device = window.__holodeckTestDevice, controller = device.controllers.right, wait = ms => new Promise(resolve => setTimeout(resolve, ms))
    const yaw = -Math.atan2(right, ahead) / 2, pitch = Math.atan2(up, Math.hypot(right, ahead)) / 2
    controller.position.set(device.position.x, device.position.y, device.position.z)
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
  // From here the emulated head faces the TV, so everything on the couch is simply right, up and ahead of it.
  const part = ([x, y, z]) => [x - RIDER.x, y - RIDER.eyes, z - RIDER.z]
  await press(...part(CONSOLE.launch))
  await until(page, 'couchLid', 'open', 20000)
  // A fingertip on the red button.
  await page.evaluate(([x, y, z]) => { const d = window.__holodeckTestDevice; d.controllers.right.quaternion.set(0, 0, 0, 1); d.controllers.right.position.set(d.position.x + x, d.position.y + y, d.position.z - z) }, part(CONSOLE.launch))
  await until(page, 'couchMode', 'ascent', 20000)
  await press(...part(CONSOLE.side))
  await until(page, 'couchMode', 'flight')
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
