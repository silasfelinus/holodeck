import { test } from 'node:test'
import assert from 'node:assert/strict'
import { movementCue, movementReached, CUE_INTERVAL, CUE_DURATION } from '../packages/cube-world/movement.ts'

test('optional movement cues are deterministic and expire on fixed ticks', () => {
  assert.equal(movementCue(CUE_INTERVAL - 1), null)
  assert.deepEqual(movementCue(CUE_INTERVAL), { id: 1, kind: 'left' })
  assert.deepEqual(movementCue(CUE_INTERVAL + CUE_DURATION - 1), { id: 1, kind: 'left' })
  assert.equal(movementCue(CUE_INTERVAL + CUE_DURATION), null)
  assert.deepEqual(movementCue(CUE_INTERVAL * 2), { id: 2, kind: 'right' })
  assert.deepEqual(movementCue(CUE_INTERVAL * 3), { id: 3, kind: 'lower' })
  assert.equal(movementCue(Infinity), null)
})
test('small optional movement counts, not extreme movement or tracking jumps', () => {
  assert.equal(movementReached('left', { x: -0.16, y: 0, z: 0 }), true)
  assert.equal(movementReached('right', { x: 0.16, y: 0, z: 0 }), true)
  assert.equal(movementReached('lower', { x: 0, y: -0.13, z: 0 }), true)
  assert.equal(movementReached('lower', { x: 0, y: 0, z: 0 }), false)
  assert.equal(movementReached('left', { x: -1, y: 0, z: 0 }), false)
  assert.equal(movementReached('right', { x: 0.16, y: 0, z: 1 }), false)
  assert.equal(movementReached('right', { x: NaN, y: 0, z: 0 }), false)
})
