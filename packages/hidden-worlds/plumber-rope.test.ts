import test from 'node:test'
import assert from 'node:assert/strict'
import { ROPE_DEPTHS, ROPE_HEIGHT, ROPE_HALF_LENGTH, RopePracticeController } from './plumber-controller.ts'
const still = { x: 0, z: 0, jump: false, slide: false }
test('balance walking stays on the first rope even at its ends', () => {
  const c = new RopePracticeController()
  for (let i = 0; i < 240; i++) {
    const a = c.step({ ...still, x: 1, z: 1 }, 1 / 60)
    assert.equal(a.motion, 'ropeBalance')
    assert.equal(a.position[1], ROPE_HEIGHT)
    assert.equal(a.position[2], ROPE_DEPTHS[0])
  }
  assert.equal(c.position[0], ROPE_HALF_LENGTH)
  assert.equal(c.step(still, 1 / 60).motion, 'ropeIdle')
})
test('rope transfer performs an airborne flip, lands on the other rope, and is edge triggered', () => {
  const c = new RopePracticeController()
  let peak = ROPE_HEIGHT, sawFlip = false, opposite = false
  for (let i = 0; i < 100; i++) {
    const a = c.step({ ...still, jump: true }, 1 / 60)
    peak = Math.max(peak, a.position[1])
    sawFlip ||= a.motion === 'ropeTransferFlip' && a.pose.angles.hips[0] > 150
    opposite ||= a.position[2] === ROPE_DEPTHS[1]
  }
  assert.ok(sawFlip && opposite && peak > ROPE_HEIGHT + .4)
  assert.equal(c.position[1], ROPE_HEIGHT)
  assert.equal(c.position[2], ROPE_DEPTHS[1])
  assert.equal(c.motion, 'ropeIdle')
  c.step(still, 1 / 60)
  for (let i = 0; i < 100; i++) c.step({ ...still, jump: true }, 1 / 60)
  assert.equal(c.position[2], ROPE_DEPTHS[0])
  assert.equal(c.position[1], ROPE_HEIGHT)
})
