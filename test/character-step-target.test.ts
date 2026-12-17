import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boundedCharacterStep } from '../apps/client/src/characterStepTarget.ts'

test('cardinal and near diagonal steps preserve target and source elevation', () => {
  assert.deepEqual(boundedCharacterStep([0, 0.8, 0], [1, 9, 0]), [1, 0.8, 0])
  assert.deepEqual(boundedCharacterStep([1, 2, 3], [1.4, 0, 3.4]), [1.4, 2, 3.4])
})
test('distant floor picks become a single bounded horizontal step', () => {
  const result = boundedCharacterStep([0, 0.8, 0], [30, 0, -40])
  assert.ok(result)
  assert.equal(result[1], 0.8)
  assert.ok(Math.abs(Math.hypot(result[0], result[2]) - 0.999) < 1e-9)
  assert.ok(result[0] > 0 && result[2] < 0)
})
test('invalid and stationary requests produce no step', () => {
  assert.equal(boundedCharacterStep([0, 0, 0], [0, 8, 0]), null)
  assert.equal(boundedCharacterStep([0, 0, 0], [NaN, 0, 1]), null)
  assert.equal(boundedCharacterStep([Infinity, 0, 0], [0, 0, 1]), null)
})
