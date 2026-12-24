// Bare hands in the emulated Quest: the browser smoke hands over a page that is
// in VR with its controllers up and the left stick set to walk, and gets it back so.
import assert from 'node:assert/strict'
import { HUB_SPAWN, hubGateReturn } from '../src/launchHubLayout.ts'

export async function useBareHands(page) {
  const world = page.locator('#world')
  const where = () => world.evaluate(({ dataset: d }) => ` (${d.zone}, ${d.hubDestination ?? 'no door'}, at ${d.xrPoseX} ${d.xrPoseZ})`)
  const becomes = (key, value) => page.waitForFunction(([key, value]) => document.querySelector('#world')?.dataset[key] === value, [key, value], { timeout: 15000 })
  assert.equal(await world.getAttribute('data-zone'), 'hub', 'the bare hands start in the hall' + await where())
  const stand = async (x, z) => {
    await page.evaluate(([x, z]) => {
      const d = document.querySelector('#world').dataset, { position } = window.__holodeckTestDevice
      position.x += x - Number(d.xrPoseX); position.z += Number(d.xrPoseZ) - z
    }, [x, z])
    await page.waitForFunction(([x, z]) => { const d = document.querySelector('#world').dataset; return Math.hypot(Number(d.xrPoseX) - x, Number(d.xrPoseZ) - z) < 0.1 }, [x, z], { timeout: 15000 })
  }
  // Open floor, all doorways far off: a pinch pointed at one goes through it, as a trigger does.
  await stand(HUB_SPAWN.position[0], HUB_SPAWN.position[2])
  await page.evaluate(() => {
    const device = window.__holodeckTestDevice, session = window.__holodeckTestSession
    window.__fists = []
    for (const kind of ['squeezestart', 'squeezeend']) session.addEventListener(kind, event => window.__fists.push(kind + ' ' + event.inputSource.handedness))
    device.quaternion.set(0, 0, 0, 1)
    window.__hand = (side, x, y, z, turn = [0, 0, 0, 1]) => { const hand = device.hands[side]; hand.position.set(device.position.x + x, device.position.y + y, device.position.z - z); hand.quaternion.set(...turn) }
    window.__frames = count => new Promise(resolve => { const tick = () => --count > 0 ? session.requestAnimationFrame(tick) : resolve(); session.requestAnimationFrame(tick) })
    device.primaryInputMode = 'hand'
    window.__hand('left', -0.2, -0.3, 0.35); window.__hand('right', 0.2, -0.3, 0.35)
  })
  await becomes('bareHands', 'LR')
  assert.equal(await world.getAttribute('data-xr-hands'), '0', 'no glove is left behind')
  const standing = async () => [Number(await world.getAttribute('data-xr-pose-x')), Number(await world.getAttribute('data-xr-pose-z'))]
  // Tilted at the floor just ahead, where a press means nothing. Held until it has carried them, or for so many frames.
  const tilt = [-0.4617, 0, 0, 0.887]
  const pulled = async (side, z, frames, turn = tilt) => {
    const from = await standing()
    await page.evaluate(async ({ side, z, frames, turn, from }) => {
      const hand = window.__holodeckTestDevice.hands[side], [hx, hy, hz] = [side === 'left' ? -0.2 : 0.2, -0.3, 0.35], d = document.querySelector('#world').dataset
      window.__hand(side, hx, hy, hz, turn); await window.__frames(3)
      hand.updatePinchValue(1); await window.__frames(4)
      window.__hand(side, hx, hy, hz + z, turn)
      while (frames-- > 0 && Math.hypot(Number(d.xrPoseX) - from[0], Number(d.xrPoseZ) - from[1]) < 0.25) await window.__frames(1)
      hand.updatePinchValue(0); window.__hand(side, hx, hy, hz); await window.__frames(4)
    }, { side, z, frames, turn, from })
    const to = await standing()
    return Math.hypot(to[0] - from[0], to[1] - from[1])
  }
  const still = await pulled('left', 0, 12)
  assert.ok(still < 0.01, 'a pinch that stays where it is goes nowhere, not ' + still + await where())
  const walked = await pulled('left', 0.15, 200)
  assert.ok(walked > 0.2, 'a pinch pushed ahead walks, not ' + walked + await where())
  // The other hand, tilted at the floor just ahead: pushed ahead it aims, and letting go jumps there.
  const jumped = await standing()
  await page.evaluate(async tilt => {
    const { right } = window.__holodeckTestDevice.hands
    window.__hand('right', 0.2, -0.3, 0.35, tilt); await window.__frames(4)
    right.updatePinchValue(1); await window.__frames(4)
    window.__hand('right', 0.2, -0.3, 0.5, tilt); await window.__frames(12)
    right.updatePinchValue(0); await window.__frames(8)
    window.__hand('right', 0.2, -0.3, 0.35)
  }, tilt)
  const landed = await standing()
  assert.ok(Math.hypot(landed[0] - jumped[0], landed[1] - jumped[1]) > 0.2, 'a pinch of the other hand pushed ahead and let go teleports' + await where())
  // A closed hand is a grip, told once as it closes and once as it opens.
  await page.evaluate(async () => { const hand = window.__holodeckTestDevice.hands.right; hand.poseId = 'fist'; await window.__frames(4); hand.poseId = 'default'; await window.__frames(4) })
  assert.deepEqual(await page.evaluate(() => window.__fists), ['squeezestart right', 'squeezeend right'])
  // The palm looked at shows the small tablet by the wrist, which a finger of the other hand touches: once to open, once to put away.
  const touchedWrist = () => page.evaluate(async () => {
    const device = window.__holodeckTestDevice, d = document.querySelector('#world').dataset, { left, right } = device.hands
    const from = (x, y, z) => [device.position.x + x, device.position.y + y, device.position.z - z]
    left.poseId = 'open'; right.poseId = 'point'
    // Fingers up, the palm to the eyes.
    left.setPin({ anchor: 'wrist', target: from(-0.05, -0.2, 0.4), wristRotation: [0, Math.SQRT1_2, -Math.SQRT1_2, 0] })
    await window.__frames(30)
    if (!d.wristButton) return 'no wrist tablet, hands ' + d.bareHands
    right.setPin({ anchor: 'index-tip', target: from(...d.wristButton.split(',').map(Number)) })
    await window.__frames(8)
    right.setPin(null); window.__hand('right', 0.3, -0.35, 0.3)
    await window.__frames(8)
    return d.xrTabletHolder ?? 'none'
  })
  assert.equal(await touchedWrist(), 'left', 'a finger on the wrist tablet opens the tablet in that hand')
  assert.equal(await touchedWrist(), 'none', 'and puts it away')
  // Pointed at the gate of the Infinite Gallery, a pull away from it only walks; and a hand put away there presses nothing.
  await page.evaluate(() => { const { left, right } = window.__holodeckTestDevice.hands; left.setPin(null); left.poseId = right.poseId = 'default' })
  const [gateX, , gateZ] = hubGateReturn().position
  await stand(gateX, gateZ - 0.4)
  assert.ok(await pulled('left', -0.15, 200, [0, 0, 0, 1]) > 0.2, 'a pull back from the gate walks' + await where())
  assert.equal(await world.getAttribute('data-zone'), 'hub', 'a pull is no press on the gate it points at')
  await page.evaluate(async () => { window.__holodeckTestDevice.primaryInputMode = 'controller'; await window.__frames(8) })
  assert.equal(await world.getAttribute('data-zone'), 'hub', 'nor is a hand put away')
  await becomes('xrHands', '2')
  await becomes('bareHands', 'none')
  console.log('PASS emulated Quest 3 puts its controllers down: bare hands walk by a pull, teleport, close as a grip, and open and put away the tablet by the wrist')
}
