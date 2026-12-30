import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FlapCycle, wingLift, wingWorld } from '../apps/client/src/butterflyWings.ts'

const head = { x: 0, y: 1.6, z: 0 }
const hands = (y: number, span = 0.41) => [{ x: -span, y, z: 0 }, { x: span, y, z: 0 }] as const
test('wings require a neutral, raised and real two-arm downstroke', () => {
  const f = new FlapCycle()
  assert.equal(f.step(0, head, ...hands(1.47), false), false)
  assert.equal(f.step(200, head, ...hands(0.95), false), false)
  assert.equal(f.step(350, head, ...hands(1.46), false), false)
  assert.equal(f.step(520, head, ...hands(0.95), false), true)
  assert.equal(f.step(720, head, ...hands(0.95), false), false)
  assert.equal(f.step(850, head, ...hands(1.46), false), false)
  assert.equal(f.step(875, head, ...hands(0.95), false), false, 'tracking spike')
})
test('ordinary one-hand reach, head bob, and a lost pose cannot earn lift', () => {
  const f = new FlapCycle(), [left, right] = hands(0.95)
  f.step(0, head, left, right, false)
  assert.equal(f.step(200, head, hands(1.46)[0], right, false), false)
  assert.equal(f.step(300, head, left, right, false), false)
  f.step(400, head, ...hands(1.48), false)
  f.step(500, head, left, undefined, false)
  assert.equal(f.step(640, head, left, right, false), false)
  assert.equal(f.step(800, { ...head, y: 1.98 }, ...hands(1.33), false), false)
  assert.equal(f.step(980, head, left, right, false), false)
  f.step(1000, head, ...hands(1.48), false)
  assert.equal(f.step(2000, head, left, right, false), false, 'paused gesture')
})
test('smaller strokes support a seated arm range; comfort and ceiling bound ascent', () => {
  const f = new FlapCycle(), seat = { ...head, y: 1.18 }
  assert.equal(f.step(100, seat, ...hands(0.71, 0.28), true), false)
  assert.equal(f.step(250, seat, ...hands(0.93, 0.28), true), false)
  assert.equal(f.step(400, seat, ...hands(0.71, 0.28), true), true)
  assert.ok(wingLift(0, true) < wingLift(0, false))
  assert.equal(wingLift(1.3, true), 0)
  assert.equal(wingLift(2.7, false), 0)
  assert.equal(wingWorld('abyssal'), false)
})
