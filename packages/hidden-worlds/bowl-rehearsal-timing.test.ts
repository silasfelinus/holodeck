import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BOWL_SECONDS, BOWL_CUES, advanceBowl } from './bowl-rehearsal-timing.ts'
import type { BowlSplash } from './bowl-rehearsal-timing.ts'

test('reviewed choreography plays each takeoff and landing once per loop', () => {
  for (const rate of [24, 30, 60, 90, 120, 144]) {
    let time = 0
    const cues: BowlSplash[] = []
    for (let i = 0; i < BOWL_SECONDS * rate * 2 + 1; i++) {
      const frame = advanceBowl(time, 1 / rate)
      time = frame.time
      cues.push(...frame.cues)
    }
    assert.equal(cues.length, BOWL_CUES.length * 2, String(rate))
    assert.deepEqual(cues, Array.from({ length: 20 }, (_, i) => i % 2 ? 'slap' : 'flick'))
  }
})

test('rehearsal clock wraps and rejects invalid or unbounded deltas', () => {
  assert.deepEqual(advanceBowl(NaN, Infinity), { time: 0, cues: [] })
  assert.deepEqual(advanceBowl(1, -10), { time: 1, cues: [] })
  assert.equal(advanceBowl(0, 2).time, .05)
  assert.ok(advanceBowl(11.99, .02).time < .02)
  assert.deepEqual(advanceBowl((32 - 1) / 24, .01).cues, [])
})
