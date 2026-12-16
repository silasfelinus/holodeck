import { test } from 'node:test'
import assert from 'node:assert/strict'
import { burst, stepFragments, MAX_FRAGMENTS, FRAGMENT_LIFETIME } from '../packages/cube-world/voxelEffects.ts'

test('cosmetic bursts are deterministic and bounded without changing their input', () => {
  const origin = { x: 0, y: 1.5, z: 5 }
  const first = burst([], origin, 7, false)
  assert.equal(first.length, 8)
  assert.deepEqual(first, burst([], origin, 7, false))
  let state = first
  for (let i = 0; i < 100; i++) state = burst(state, origin, i, false)
  assert.equal(state.length, MAX_FRAGMENTS)
  assert.equal(first.length, 8)
  assert.deepEqual(origin, { x: 0, y: 1.5, z: 5 })
  assert.deepEqual(burst(first, { ...origin, x: Infinity }, 1, false), first)
})

test('reduced effects clear instantly; normal fragments expire', () => {
  let state = burst([], { x: 0, y: 1, z: 5 }, 42, false)
  assert.deepEqual(stepFragments(state, true), [])
  assert.deepEqual(burst(state, { x: 0, y: 1, z: 5 }, 42, true), [])
  for (let i = 0; i < FRAGMENT_LIFETIME; i++) state = stepFragments(state, false)
  assert.deepEqual(state, [])
})
