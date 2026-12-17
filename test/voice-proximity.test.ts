import { test } from 'node:test'
import assert from 'node:assert/strict'
import { directionalPan, proximityVolume } from '../apps/client/src/voiceProximity.ts'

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

test('stereo balance follows the listener head rather than world axes', () => {
  const listener = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const
  const head = { position: [...listener.position] as [number, number, number],
    rotation: [...listener.rotation] as [number, number, number, number] }
  assert.equal(directionalPan(head, [5, 0, 0]), 1)
  assert.equal(directionalPan(head, [-5, 0, 0]), -1)
  assert.equal(directionalPan(head, [0, 0, 5]), 0)
  assert.equal(directionalPan(head, [0, 0, 0]), 0)
  assert.equal(directionalPan({ ...head, rotation: [0, 1, 0, 0] }, [5, 0, 0]), -1)
  const yaw = Math.SQRT1_2
  assert.ok(Math.abs(directionalPan({ ...head, rotation: [0, yaw, 0, yaw] }, [0, 0, -5]) - 1) < 1e-9)
  assert.equal(directionalPan(null, [5, 0, 0]), 0)
  assert.equal(directionalPan(head, [NaN, 0, 0]), 0)
  assert.equal(directionalPan({ ...head, rotation: [0, 0, 0, 0] }, [5, 0, 0]), 0)
})
