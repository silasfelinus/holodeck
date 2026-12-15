import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newPractice, practiceTarget, practiceShot, tickPractice, togglePractice } from '../packages/cube-world/practice.ts'

test('seeded practice targets stay ahead and within a bounded angular area', () => {
  for (const stance of ['seated', 'standing'] as const) {
    for (let n = 1; n <= 200; n++) {
      const target = practiceTarget(42, n, stance)
      assert.deepEqual(target, practiceTarget(42, n, stance))
      assert.ok(Math.abs(target.x) <= 1.7 && target.z >= 4.5 && target.z < 5.9)
      assert.ok(Math.abs(target.y - (stance === 'seated' ? 1.25 : 1.65)) <= 0.55)
      assert.ok(target.size >= 0.55 && target.size <= 0.9)
    }
  }
})
test('practice counts only active hits and never advances on pause or long background stalls', () => {
  let state = newPractice(42, 'standing')
  assert.equal(practiceShot(state, 1), state)
  state = togglePractice(state)
  state = practiceShot(state, null)
  state = practiceShot(state, 1)
  assert.equal(state.hits, 1); assert.equal(state.shots, 2)
  assert.equal(state.target.id, 2)
  state = practiceShot(state, 1)
  assert.equal(state.hits, 1)
  state = tickPractice(state, 50_000)
  assert.equal(state.elapsedMs, 250)
  state = togglePractice(state)
  assert.equal(tickPractice(state, 250), state)
  state = togglePractice(state)
  for (let i = 0; i < 240; i++) state = tickPractice(state, 250)
  assert.equal(state.phase, 'finished')
  assert.equal(state.elapsedMs, 60_000)
  assert.equal(practiceShot(state, 2), state)
})
