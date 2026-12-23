import assert from 'node:assert/strict'
import test from 'node:test'
import { WALK_FRAME, WALK_STEP, walkSteps } from '../apps/client/src/walkSteps.ts'
import { HUB } from '../apps/client/src/launchHubLayout.ts'

test('an ordinary frame is one whole step', () => {
  for (const length of [0, 0.03, WALK_STEP, NaN]) assert.deepEqual(walkSteps(length), { count: 1, scale: 1 })
})

test('a long frame is walked in short steps that add up to it', () => {
  for (const length of [0.21, 0.5, 1, WALK_FRAME]) {
    const { count, scale } = walkSteps(length)
    assert.ok(length * scale <= WALK_STEP + 1e-9, `${length} m in steps of ${length * scale}`)
    assert.ok(Math.abs(count * scale - 1) < 1e-9)
  }
})

test('a stalled frame never carries anybody past a doorway', () => {
  for (const length of [3, 12, 500]) {
    const { count, scale } = walkSteps(length)
    assert.ok(Math.abs(count * scale * length - WALK_FRAME) < 1e-9)
  }
  // The hall's doorways answer from this far inside to just past their wall.
  assert.ok(WALK_FRAME < HUB.reach + 0.32 + HUB.wallThickness / 2 + 0.5)
})
