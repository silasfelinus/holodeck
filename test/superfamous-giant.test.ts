import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Vec3 } from '../packages/superfamous/plan.ts'
import { GIANT, SPURTS, Stride, bend, grow, handsOf, heightOf, paceOf } from '../packages/superfamous/giant.ts'
import { SIZE } from '../packages/superfamous/wild.ts'
import { TOUCH, Touch } from '../packages/superfamous/touch.ts'

const dt = 1 / 72

test('growing lifts the eyes, a nod stays a nod, and nothing jumps as they pass their own size', () => {
  assert.equal(heightOf(1, 1.7, 1.7), 1.7)
  assert.ok(Math.abs(heightOf(6, 1.7, 1.7) - 10.2) < 1e-9)
  // Down on one knee: half a metre, for a giant too.
  assert.ok(Math.abs(heightOf(6, 1.7, 1.7) - heightOf(6, 1.2, 1.7) - 0.5) < 1e-9)
  assert.ok(Math.abs(heightOf(1.0001, 1.2, 1.7) - heightOf(0.9999, 1.2, 1.7)) < 1e-3)
  // Small eyes are near the street, whatever they duck under, and never below it.
  assert.ok(Math.abs(heightOf(1 / 6, 1.7, 1.7) - 1.7 / 6) < 1e-9)
  for (const tall of [1.6, 1.2, 0.6]) { const low = heightOf(1 / 6, tall, 1.7); assert.ok(low >= GIANT.low && low <= heightOf(1 / 6, tall + 0.05, 1.7) && low < 0.35) }
  assert.ok(handsOf(6) === 6 && handsOf(1) === 1 && handsOf(1 / 6) === GIANT.hand)
})

test('up and down go no faster than a fast lift, slower still for whoever wants it gentle, and arrive', () => {
  for (const gentle of [false, true]) for (const [from, to] of [[1, SIZE.most], [SIZE.most, 1], [4, 1 / 6]] as const) {
    let size = from as number, seconds = 0, fastest = 0
    while (size !== to && seconds < 20) { const next = grow(size, to, 1.65, dt, true, gentle); if (next > 0) fastest = Math.max(fastest, Math.abs(next - size) * 1.65 / dt); size = next; seconds += dt }
    assert.equal(size, to); assert.ok(seconds < (gentle ? 4 : 2.5), seconds + ' s'); assert.ok(fastest <= (gentle ? GIANT.gentle : GIANT.rise) + 0.01, 'rose at ' + fastest)
  }
  assert.ok(SPURTS.every(([after, size], i) => !i || (after > SPURTS[i - 1]![0] && size > SPURTS[i - 1]![1])) && SPURTS.at(-1)![1] <= SIZE.most)
  assert.ok(paceOf(6) < 0.6 && paceOf(1) === 1 && paceOf(1 / 6) > 1.5)
})

test('two feet take turns under a walking giant, come down flat, and never trail far behind', () => {
  for (const size of [1.5, 4, 7]) {
    const stride = new Stride(), pace = 3.2 * size * paceOf(size), flat = () => 0
    let at: Vec3 = [0, 0, 0], steps = 0, both = 0, last = 0
    stride.step(dt, at, [0, 0, 0], 0, size, true, flat)
    for (let i = 0; i < 72 * 6; i++) {
      at = [0, 0, at[2] + pace * dt]
      const down = stride.step(dt, at, [0, 0, pace], 0, size, true, flat)
      if (down.length > 1) both++
      for (const foot of down) { steps++; assert.ok(Math.abs(foot[1]) < 1e-9); const side = Math.sign(foot[0]); assert.notEqual(side, last, 'the same foot twice'); last = side }
      for (const foot of stride.feet) assert.ok(Math.abs(foot.at[2] - at[2]) < 1.45 * size, `size ${size}: a foot ${foot.at[2] - at[2]} m off`)
    }
    assert.ok(steps > 5 && !both, `size ${size}: ${steps} steps`)
    // Standing, the feet come home and stay.
    for (let i = 0; i < 72 * 4; i++) stride.step(dt, at, [0, 0, 0], 0, size, true, flat)
    assert.equal(stride.step(dt, at, [0, 0, 0], 0, size, true, flat).length, 0)
    for (const foot of stride.feet) assert.ok(Math.hypot(foot.at[0], foot.at[2] - at[2]) < 0.3 * size)
  }
  // A landing is one step with both.
  const stride = new Stride()
  assert.equal(stride.step(dt, [0, 9, 0], [0, 0, 0], 0, 4, false, () => 0).length, 0)
  assert.equal(stride.step(dt, [0, 0, 0], [0, 0, 0], 0, 4, true, () => 0).length, 2)
  assert.ok(heads(bend([0, 0, 0], [0, 1.2, 0], 0.7, 0.7, [0, 0, 1])))
})
const heads = ([x, y, z]: Vec3) => Math.abs(x) < 1e-9 && Math.abs(y - 0.6) < 1e-6 && z > 0.3 && Math.abs(Math.hypot(y, z) - 0.7) < 1e-6

test('the meter: a finger that comes to it presses once, and hands that meet over something else do not', () => {
  const touch = new Touch(), slide = (from: number, to: number, busy = false) => { let presses = 0; for (let i = 0; i <= 20; i++) if (touch.step(from + (to - from) * i / 20, busy)) presses++; return presses }
  assert.equal(slide(0.3, 0.01), 1); assert.equal(slide(0.01, 0.04), 0, 'still on it')
  assert.equal(slide(0.04, 0.2), 0); assert.equal(slide(0.2, 0.02), 1)
  // Both triggers held and the hands pushed together, to shrink: letting go there is no press.
  assert.equal(slide(0.02, 0.5), 0); assert.equal(slide(0.5, 0.01, true), 0); assert.equal(slide(0.01, 0.01), 0)
  assert.equal(slide(0.01, 0.3), 0); assert.equal(touch.step(null, false), false); assert.equal(touch.step(TOUCH.press / 2, false), false, 'seen first on top of it')
})
