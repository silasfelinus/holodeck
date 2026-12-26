// A controller's trigger in a music world of the emulated headset: at a place, and at Serendipity
// behind her decks. A trigger answers when it is let go, so nothing is waited for while it is held.
import assert from 'node:assert/strict'
import { settle } from './page-tools.mjs'
import { until } from './city-town.mjs'
import { AT_DESK, STAGE } from '../../../packages/choreography/index.ts'

const world = (page, key) => page.evaluate(key => document.querySelector('#world').dataset[key] ?? '', key)
/** The visitor's eyes, in the metres of a world whose middle is `origin`. */
export const eyesIn = (page, origin) => page.evaluate(origin => { const { xrPoseX, xrPoseY, xrPoseZ } = document.querySelector('#world').dataset; return [xrPoseX, xrPoseY, xrPoseZ].map((v, i) => Number(v) - origin[i]) }, origin)
export const step = (page, x, z) => page.evaluate(([x, z]) => { const d = window.__holodeckTestDevice; d.position.x += x; d.position.z -= z }, [x, z])
/** One pull of the right trigger at a place that is so far to the right of the eyes, above them and ahead; the hand goes back after it. */
export async function pullAt(page, way) {
  const button = value => page.evaluate(value => window.__holodeckTestDevice.controllers.right.updateButtonValue('trigger', value), value)
  const was = await page.evaluate(([right, up, ahead]) => {
    const below = -0.15, forward = 0.3, { position, controllers: { right: hand } } = window.__holodeckTestDevice, was = [hand.position.x, hand.position.y, hand.position.z]
    const yaw = -Math.atan2(right, ahead - forward) / 2, pitch = Math.atan2(up - below, Math.hypot(right, ahead - forward)) / 2
    hand.position.set(position.x, position.y + below, position.z - forward)
    hand.quaternion.set(Math.cos(yaw) * Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch), -Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    return was
  }, way)
  await settle(page, 4); await button(1)
  try { await settle(page, 4) } finally { await button(0); await settle(page, 4) }
  await page.evaluate(([x, y, z]) => { const { right } = window.__holodeckTestDevice.controllers; right.position.set(x, y, z); right.quaternion.set(0, 0, 0, 1) }, was)
}
/** From before a booth, a trigger at Serendipity asks her down to dance. By herself she goes from one deck to the other: a pull at each until one finds her. */
export async function askSerendipityDown(page, origin, boothPoint) {
  await until(page, 'Serendipity at the decks', () => /serendipity:desk/.test(document.querySelector('#world').dataset.djs ?? ''), undefined, 120000); await settle(page, 4)
  const eyes = await eyesIn(page, origin), before = await world(page, 'djAsked'), asked = async () => { const now = await world(page, 'djAsked'); return now !== before && now.startsWith('serendipity:') }
  for (const x of (await world(page, 'djs')).includes('sabrina') ? [AT_DESK.shared] : [AT_DESK.alone, -AT_DESK.alone, AT_DESK.alone]) {
    await pullAt(page, boothPoint([x, STAGE.high + 1.2, AT_DESK.z]).map((v, i) => v - eyes[i]))
    if (await asked()) return
  }
  assert.fail('a trigger at Serendipity asks her down: ' + await world(page, 'djs'))
}
