import assert from 'node:assert/strict'
import { test } from 'node:test'
import { characterGazeTarget, stepCharacterGaze } from '../apps/client/src/characterGaze.ts'
test('gaze tracks only a nearby front-facing viewer within authored yaw bounds', () => {
  assert.equal(characterGazeTarget(1, 1, 2), Math.PI / 4)
  assert.equal(characterGazeTarget(-1, 1, 2), -Math.PI / 4)
  assert.equal(characterGazeTarget(100, 1, 3), 65 * Math.PI / 180)
  for (const [x, z, distance] of [[1, -1, 2], [1, 1, 7], [0, 0, 1], [1, 1, 0.1], [NaN, 1, 2]])
    assert.equal(characterGazeTarget(x!, z!, distance!), 0)
})
test('gaze turns at a bounded speed and returns smoothly to neutral', () => {
  const step = stepCharacterGaze(0, Math.PI / 4, 50)
  assert.ok(Math.abs(step - Math.PI / 36) < 1e-12)
  assert.equal(stepCharacterGaze(step, 0, 100), 0)
  assert.equal(stepCharacterGaze(0, 0.001, 1000), 0.001)
  assert.equal(stepCharacterGaze(0, NaN, 50), 0)
})
