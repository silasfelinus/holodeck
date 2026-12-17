import { test } from 'node:test'
import assert from 'node:assert/strict'
import { proximityVolume } from '../apps/client/src/voiceProximity.ts'

test('nearby speech retains full volume, fades smoothly, and reaches silence', () => {
  assert.equal(proximityVolume([0, 0, 0], [0, 0, 2]), 1)
  assert.equal(proximityVolume([0, 0, 0], [0, 0, 7]), 0.5)
  assert.equal(proximityVolume([0, 0, 0], [0, 0, 12]), 0)
  assert.equal(proximityVolume([0, 0, 0], [0, 0, 99]), 0)
  assert.equal(proximityVolume([0, 0, 0], [0, 7, 0]), 0.5)
  assert.ok(proximityVolume([0, 0, 0], [3, 0, 0]) > proximityVolume([0, 0, 0], [9, 0, 0]))
})
test('unavailable or invalid positional data is silent in proximity mode', () => {
  assert.equal(proximityVolume(null, [0, 0, 0]), 0)
  assert.equal(proximityVolume([0, 0, 0], null), 0)
  assert.equal(proximityVolume([0, 0, 0], [NaN, 0, 0]), 0)
})
