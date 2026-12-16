import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aimStep, targetPlacement } from '../packages/cube-world/comfort.ts'
import { practiceTarget } from '../packages/cube-world/practice.ts'

test('comfort placement is deterministic and stays inside the stationary target envelope', () => {
  for (const stance of ['seated', 'standing'] as const) {
    const center = stance === 'seated' ? 1.25 : 1.65
    for (const reach of ['compact', 'standard', 'wide'] as const) {
      for (const height of ['low', 'center', 'high'] as const) {
        for (let id = 1; id <= 100; id++) {
          const target = practiceTarget(42, id, stance)
          const result = targetPlacement(target, stance, reach, height)
          assert.deepEqual(result, targetPlacement(target, stance, reach, height))
          assert.ok(Math.abs(result.x) <= 1.96)
          assert.ok(Math.abs(result.y - center) <= 0.84)
          assert.equal(result.z, target.z)
        }
      }
    }
  }
})

test('keyboard aim is bounded even when held and rejects non-finite input', () => {
  let aim = { x: 0, y: 0 }
  for (let i = 0; i < 100; i++) aim = aimStep(aim, 1, -1)
  assert.deepEqual(aim, { x: 2.5, y: -1.1 })
  assert.deepEqual(aimStep(aim, Infinity, 0), { x: 0, y: 0 })
})
