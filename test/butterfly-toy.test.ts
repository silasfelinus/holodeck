import assert from 'node:assert/strict'
import test from 'node:test'
import { ButterflyFlight, BUTTERFLY_TRIP } from '../packages/toys/butterflyFlight.ts'
import { ITEMS, shelfOf } from '../packages/toys/items.ts'
import { PICTURED, shape } from '../packages/toys/shapes.ts'
import { long } from '../packages/toys/world.ts'
import type { Vec3, World } from '../packages/toys/world.ts'

const dock: Vec3 = [0, 1, 0]
const free: World = { trace: () => null, under: () => 0 }

test('the Butterfly is a painted light Party toy with a dock and distinct articulated wings', () => {
  const item = ITEMS.butterfly
  assert.ok(shelfOf('party').includes('butterfly') && !item.weapon && item.board === null && item.tap)
  assert.deepEqual(PICTURED.butterfly?.map(x => x.shape), ['butterfly-body', 'butterfly-left', 'butterfly-right'])
  const left = shape('butterfly-left'), right = shape('butterfly-right')
  assert.ok(left.positions.some((x, i) => i % 3 === 0 && x < -0.25))
  assert.ok(right.positions.some((x, i) => i % 3 === 0 && x > 0.25))
  assert.ok(left.colors.length > 240 && left.positions.length === right.positions.length)
})

test('the butterfly flies and hovers within reach, can be recalled, and comes back by itself', () => {
  for (const manual of [false, true]) {
    const flight = new ButterflyFlight(dock, [0,0,1])
    let moving = true, far = 0, time = 0
    while (moving && time < BUTTERFLY_TRIP + 3) {
      moving = flight.step(1 / 60, dock, free)
      far = Math.max(far, long([flight.at[0], flight.at[1] - 1, flight.at[2]]))
      time += 1 / 60
      if (manual && !flight.returning && time > 1.5) flight.recall()
    }
    assert.ok(far > 0.8 && far < 1.3)
    assert.equal(moving, false)
    assert.ok(manual ? time < 3.0 : time > BUTTERFLY_TRIP)
    assert.ok(long([flight.at[0], flight.at[1] - 1, flight.at[2]]) < 0.09)
  }
})

test('obstructions cause a recall instead of passing through, non-finite time cannot poison transforms', () => {
  const flight = new ButterflyFlight(dock, [0, 1, 0])
  assert.equal(flight.step(Infinity,dock,free), true)
  assert.equal(flight.age, 0)
  const wall: World = { ...free, trace: (_,to) => to[2] >= 0.20 ? { at: 0.2, point: [0,1,0.2], normal: [0,0,-1] } : null }
  let on = true
  for (let i = 0; i < 180 && on; i++) {
    on = flight.step(1/60,dock,wall)
    assert.ok(flight.at[2] < 0.20)
  }
  assert.equal(on,false)
  assert.equal(new ButterflyFlight(dock,[1,0,0]).step(0.016,[20,1,0],free),false)
})
