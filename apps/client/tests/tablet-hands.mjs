// The tablet worked by hand in an emulated headset (Conductor holodeck/t-154): by the stick and
// trigger of the hand that holds it, by a fingertip of the other, and whose stick moves you meanwhile.
import assert from 'node:assert/strict'
import { goTo, tabsOf } from './page-tools.mjs'
import { until } from './city-town.mjs'
import { TAB_X, tabWidth } from '../src/toolkitState.ts'
import { playWithToysInXR } from './toys.mjs'

const world = (page, key) => page.evaluate(key => document.querySelector('#world').dataset[key] ?? '', key)

export async function workTheTabletInXR(page) {
  // An administrator has Messages too, and narrower tabs.
  const tabs = await tabsOf(page), wide = tabWidth(tabs.length), tabKey = id => [TAB_X(tabs.indexOf(id), tabs.length), 85, wide].join()
  await page.evaluate(() => {
    const device = window.__holodeckTestDevice, session = window.__holodeckTestSession, { left, right } = device.controllers
    const frames = async count => { while (count--) await new Promise(resolve => session.requestAnimationFrame(resolve)) }
    const was = [left, right].map(({ position: p, quaternion: q }) => [p.x, p.y, p.z, q.x, q.y, q.z, q.w])
    // One frame for a push or a press: kept over two slow ones, the highlight would take a second step.
    window.__hands = {
      frames,
      async stick(hand, x, y) { device.controllers[hand].updateAxes('thumbstick', x, y); await frames(1); device.controllers[hand].updateAxes('thumbstick', 0, 0); await frames(3) },
      async button(hand, name) { device.controllers[hand].updateButtonValue(name, 1); await frames(1); device.controllers[hand].updateButtonValue(name, 0); await frames(3) },
      /** Both hands before the wearer, the right one off to its side and pointing past the tablet. */
      ready() {
        const { x, y, z } = device.position
        device.quaternion.set(0, 0, 0, 1)
        left.position.set(x - 0.15, y - 0.35, z - 0.35); left.quaternion.set(0, 0, 0, 1)
        right.position.set(x + 0.35, y - 0.3, z - 0.2); right.quaternion.set(0, 0, 0, 1)
      },
      /** The right first fingertip to this pixel of the tablet's face, so many millimetres before it. */
      async finger(px, py, front) {
        const c = [left.position.x, left.position.y + 0.115, left.position.z - 0.13], h = device.position
        const unit = v => { const n = Math.hypot(...v); return v.map(a => a / n) }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
        const out = unit([h.x - c[0], h.y - c[1], h.z - c[2]]), across = unit(cross(out.map(v => -v), [0, 1, 0])), up = cross(across, out.map(v => -v))
        const [, x, y, mm] = document.querySelector('#world').dataset.xrTabletFinger.split(' ').map(Number)
        const move = [(px - x) * 0.226 / 768, (y - py) * 0.156 / 512, (front - mm) / 1000], p = right.position
        right.position.set(...[0, 1, 2].map(i => [p.x, p.y, p.z][i] + across[i] * move[0] + up[i] * move[1] + out[i] * move[2]))
        await frames(3)
        return document.querySelector('#world').dataset.xrTabletFinger
      },
      back() { [left, right].forEach((hand, i) => { const [x, y, z, a, b, c, d] = was[i]; hand.position.set(x, y, z); hand.quaternion.set(a, b, c, d) }) },
    }
    window.__hands.ready()
  })
  const hands = (name, ...args) => page.evaluate(([name, args]) => window.__hands[name](...args), [name, args])
  const pose = async () => [Number(await world(page, 'xrPoseX')), Number(await world(page, 'xrPoseZ'))]
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const pageOpen = id => until(page, 'the ' + id + ' page', id => document.querySelector('#world').dataset.xrTabletPage === id, id)
  const stands = zone => until(page, 'zone ' + zone, zone => document.querySelector('#world').dataset.zone === zone, zone)

  // By the hand that has it: its stick moves a highlight, its trigger or X presses, and nobody goes anywhere.
  assert.equal(await world(page, 'xrTeleportHand'), 'right')
  await hands('button', 'left', 'y-button')
  await until(page, 'the tablet in the left hand', () => document.querySelector('#world').dataset.xrTabletHolder === 'left')
  await until(page, 'no teleporting', () => document.querySelector('#world').dataset.xrTeleportHand === 'none')
  const stood = await pose(), focus = () => world(page, 'xrTabletFocus')
  await hands('stick', 'left', 0, 1)
  assert.notEqual(await focus(), '', 'a push of the stick brings out the highlight')
  for (let i = 0; i < 6 && !(await focus()).endsWith(',85,' + wide); i++) await hands('stick', 'left', 0, -1)
  for (let i = 0; i < tabs.length && await focus() !== tabKey('powers'); i++) await hands('stick', 'left', -1, 0)
  assert.equal(await focus(), tabKey('powers'), 'the stick reaches the tabs')
  await hands('button', 'left', 'trigger'); await pageOpen('powers')
  await hands('stick', 'left', 1, 0); await hands('button', 'left', 'x-button'); await pageOpen('places')
  assert.ok(apart(stood, await pose()) < 0.02, 'the stick of the hand with the tablet moves nobody')

  // The free hand: one stick to go and to turn.
  const go = async push => {
    const from = await pose()
    await page.evaluate(push => window.__holodeckTestDevice.controllers.right.updateAxes('thumbstick', 0, push), push)
    try { await until(page, 'a step', ([x, z]) => { const d = document.querySelector('#world').dataset; return Math.hypot(Number(d.xrPoseX) - x, Number(d.xrPoseZ) - z) > 0.35 }, from) }
    finally { await page.evaluate(() => window.__holodeckTestDevice.controllers.right.updateAxes('thumbstick', 0, 0)) }
    await hands('frames', 2)
    const to = await pose()
    return Math.atan2((to[0] - from[0]) * -push, (to[1] - from[1]) * -push)
  }
  const ahead = await go(1)
  await hands('stick', 'right', 1, 0)
  const turned = (await go(-1) - ahead) * 180 / Math.PI
  assert.ok(Math.abs(((turned + 540) % 360) - 180 - Number(await world(page, 'snapAngle'))) < 6, 'one push to the side is one turn to the right: ' + turned)

  // By touch: a finger to a tab and back is a press, and that hand's stick then turns to the next tab in place of moving anybody.
  await page.evaluate(() => { const { left, right } = window.__holodeckTestDevice.controllers; right.position.set(left.position.x + 0.05, left.position.y + 0.1, left.position.z + 0.05) })
  await hands('frames', 3)
  const [x, y] = [TAB_X(tabs.length - 1, tabs.length) + wide / 2, 117], still = await pose()
  await hands('finger', x, y, 30)
  const near = await hands('finger', x, y, 30)
  assert.ok(near.startsWith('right') && Math.abs(near.split(' ')[1] - x) < 25 && Math.abs(near.split(' ')[2] - y) < 25, 'the finger is before the last tab: ' + near)
  await hands('finger', x, y, -4)
  assert.equal(await world(page, 'xrTabletPage'), 'places', 'a finger presses as it lifts')
  await hands('finger', x, y, 30); await pageOpen('comfort')
  // The map of the controls, by the same finger: it opens on what is in the hands.
  for (const front of [30, 30, -4, 30]) await hands('finger', 384, 181, front)
  await pageOpen('controls'); assert.equal(await world(page, 'controlsMap'), 'motion walk')
  await hands('stick', 'right', 1, 0); await pageOpen('powers')
  assert.ok(apart(still, await pose()) < 0.02, 'a hand at the tablet moves nobody')

  // Put away with the stick still pushed over: nothing happens until it has been let go, and then it walks as before.
  await hands('ready')
  await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateAxes('thumbstick', 0, -1))
  await hands('button', 'left', 'y-button')
  await until(page, 'the tablet away', () => document.querySelector('#world').dataset.xrTool === 'none')
  await hands('frames', 4)
  assert.ok(apart(still, await pose()) < 0.02, 'a push that began on the tablet ends there')
  await until(page, 'teleporting again', () => document.querySelector('#world').dataset.xrTeleportHand === 'right')
  await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateAxes('thumbstick', 0, 0)); await hands('frames', 2)
  await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateAxes('thumbstick', 0, 1))
  try { await until(page, 'walking again', ([x, z]) => { const d = document.querySelector('#world').dataset; return Math.hypot(Number(d.xrPoseX) - x, Number(d.xrPoseZ) - z) > 0.3 }, still) }
  finally { await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateAxes('thumbstick', 0, 0)) }
  console.log('PASS the tablet in an emulated headset: worked by the stick, trigger and X of the hand that has it and by a finger of the other, whose stick walks and turns, and the usual controls once it is away')

  // Over the city on a jetpack: it opens in a hand that is flying, and lets nobody fall.
  await goTo(page, 'city'); await stands('superfamous')
  await until(page, 'the city', () => document.querySelector('#world').dataset.superfamous === 'built')
  const high = async () => Number((await world(page, 'superfamousAt')).split(',')[1])
  await hands('ready')
  assert.equal(await world(page, 'superfamousMove'), 'jet')
  const street = await high()
  await page.evaluate(() => { for (const hand of Object.values(window.__holodeckTestDevice.controllers)) { hand.quaternion.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); hand.updateButtonValue('squeeze', 1) } })
  const above = height => until(page, height + ' m up', height => Number(document.querySelector('#world').dataset.superfamousAt.split(',')[1]) > height, height, 60000)
  try {
    await above(street + 4)
    await hands('button', 'left', 'y-button')
    await until(page, 'the tablet', () => document.querySelector('#world').dataset.xrTabletHolder === 'left')
    await above(await high() + 1)
  } finally { await page.evaluate(() => { for (const hand of Object.values(window.__holodeckTestDevice.controllers)) hand.updateButtonValue('squeeze', 0) }) }
  await until(page, 'hanging there', () => document.querySelector('#world').dataset.superfamousMoored === 'true')
  await hands('frames', 30)
  const hung = await high()
  await hands('frames', 8)
  assert.ok(hung > street + 4 && Math.abs(await high() - hung) < 0.3, 'hands off, with the tablet out, nobody falls: ' + [street, hung, await high()])
  await hands('ready'); await hands('button', 'left', 'y-button')
  await until(page, 'coming down once it is away', height => Number(document.querySelector('#world').dataset.superfamousAt.split(',')[1]) < height, hung - 2, 60000)
  await goTo(page, 'hall'); await stands('hub')
  await hands('frames', 6)
  await playWithToysInXR(page)
  await page.evaluate(() => { window.__hands.back(); delete window.__hands })
  console.log('PASS over the city the tablet opens in a flying hand, holds an emulated Quest in the air and lets it down once it is away')
}
