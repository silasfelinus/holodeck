// Bare hands in the emulated Quest: the browser smoke hands over a page that is
// in VR with its controllers up and the left stick set to walk, and gets it back so.
import assert from 'node:assert/strict'

export async function useBareHands(page) {
  const world = page.locator('#world')
  const becomes = (key, value) => page.waitForFunction(([key, value]) => document.querySelector('#world')?.dataset[key] === value, [key, value], { timeout: 15000 })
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
  const pulled = async (side, x, z, frames = 40) => {
    const from = await standing()
    await page.evaluate(async ({ side, x, z, frames }) => {
      const hand = window.__holodeckTestDevice.hands[side], [hx, hy, hz] = [side === 'left' ? -0.2 : 0.2, -0.3, 0.35]
      window.__hand(side, hx, hy, hz); await window.__frames(3)
      hand.updatePinchValue(1); await window.__frames(4)
      window.__hand(side, hx + x, hy, hz + z); await window.__frames(frames)
      hand.updatePinchValue(0); window.__hand(side, hx, hy, hz); await window.__frames(4)
    }, { side, x, z, frames })
    const to = await standing()
    return Math.hypot(to[0] - from[0], to[1] - from[1])
  }
  assert.ok(await pulled('left', 0, 0) < 0.01, 'a pinch that stays where it is goes nowhere')
  assert.ok(await pulled('left', 0, 0.15) > 0.2, 'a pinch pushed ahead walks')
  // The other hand, tilted at the floor just ahead: pushed ahead it aims, and letting go jumps there.
  const jumped = await standing()
  await page.evaluate(async () => {
    const { right } = window.__holodeckTestDevice.hands, tilt = [-0.4617, 0, 0, 0.887]
    window.__hand('right', 0.2, -0.3, 0.35, tilt); await window.__frames(4)
    right.updatePinchValue(1); await window.__frames(4)
    window.__hand('right', 0.2, -0.3, 0.5, tilt); await window.__frames(12)
    right.updatePinchValue(0); await window.__frames(8)
    window.__hand('right', 0.2, -0.3, 0.35)
  })
  const landed = await standing()
  assert.ok(Math.hypot(landed[0] - jumped[0], landed[1] - jumped[1]) > 0.2, 'a pinch of the other hand pushed ahead and let go teleports')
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
  await page.evaluate(() => { window.__holodeckTestDevice.hands.left.setPin(null); window.__holodeckTestDevice.primaryInputMode = 'controller' })
  await becomes('xrHands', '2')
  await becomes('bareHands', 'none')
  console.log('PASS emulated Quest 3 puts its controllers down: bare hands walk by a pull, teleport, close as a grip, and open and put away the tablet by the wrist')
}
