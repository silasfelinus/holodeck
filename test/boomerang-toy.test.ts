import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BoomerangFlight } from '../packages/toys/boomerangFlight.ts'
import { ITEMS, shelfOf } from '../packages/toys/items.ts'
import { shape } from '../packages/toys/shapes.ts'
import type { Vec3, World } from '../packages/toys/world.ts'

const clear: World = { trace: () => null, under: () => 0 }
const at: Vec3 = [2, 1, 3]
const way: Vec3 = [0, 0, 1]
const settle = (flight: BoomerangFlight, hand: Vec3, world = clear) => {
  for (let i = 0; i < 280; i++) {
    const status = flight.step(1 / 72, hand, world)
    if (status === 'caught' || status === 'recovered') return status
  }
  return flight.status
}

test('the Assets toy uses a local shape and does not offer a weapon board', () => {
  assert.ok(shelfOf('toys').includes('boomerang'))
  assert.equal(ITEMS.boomerang.weapon, false)
  assert.equal(ITEMS.boomerang.board, null)
  assert.ok(shape('boomerang'))
})
test('a seated toss without motion curves to mirrored sides and catches comfortably', () => {
  const left = new BoomerangFlight(at, way, [0, 0, 0], 'left')
  const right = new BoomerangFlight(at, way, [0, 0, 0], 'right')
  for (let i = 0; i < 48; i++) { left.step(1 / 72, at, clear); right.step(1 / 72, at, clear) }
  assert.ok(left.at[0] > at[0] + 0.4 && right.at[0] < at[0] - 0.4)
  assert.ok(left.at[2] > at[2] + 1 && right.at[2] === left.at[2])
  assert.equal(settle(left, at), 'caught')
  assert.equal(settle(right, at), 'caught')
})
test('early recall returns to the moved hand; clear catches can repeat', () => {
  for (let i = 0; i < 4; i++) {
    const flight = new BoomerangFlight(at, way, [0, 0.25, 0.8], 'right')
    for (let j = 0; j < 20; j++) flight.step(1 / 72, at, clear)
    flight.recall()
    assert.equal(flight.status, 'returning')
    assert.equal(settle(flight, [2.2, 1.2, 3.2]), 'caught')
  }
})
test('wall contact stops the arc; an obstructed return is recovered without a chase', () => {
  const flight = new BoomerangFlight(at, way, [0, 0, 1], 'right')
  for (let i = 0; i < 18; i++) flight.step(1 / 72, at, clear)
  const stuck = [...flight.at]
  const blocked: World = { ...clear, trace: from => ({ at: 0, point: from, normal: [0, 0, -1] }) }
  assert.equal(flight.step(1 / 72, at, blocked), 'returning')
  assert.deepEqual(flight.at, stuck)
  assert.equal(settle(flight, at, blocked), 'recovered')
  assert.deepEqual(flight.at, stuck)
})
test('non-finite tracking and a room-scale teleport end rather than stretch a throw', () => {
  assert.equal(new BoomerangFlight(at, way, [0,0,0], 'right').step(0.01, [Infinity, 0, 0], clear), 'recovered')
  assert.equal(new BoomerangFlight(at, way, [0,0,0], 'right').step(0.01, [0, 0, 40], clear), 'recovered')
})

test('a small or still release travels farther without a long arm swing', () => {
  const still = new BoomerangFlight(at, way, [0, 0, 0], 'right')
  const tiny = new BoomerangFlight(at, way, [0, 0, 1.25], 'right')
  const huge = new BoomerangFlight(at, way, [0, 0, 1000], 'right')
  for (let i = 0; i < 2; i++) still.step(0.05, at, clear)
  assert.ok(still.at[2] - at[2] > 0.50, 'outbound progress is visible in the first tenth of a second')
  for (const flight of [still, tiny, huge]) while (flight.status === 'flying') flight.step(1 / 90, at, clear)
  assert.ok(Math.abs(still.at[2] - at[2] - 2.25) < 0.001)
  assert.ok(tiny.at[2] - at[2] > 2.65)
  assert.ok(huge.at[2] - at[2] <= 3.601, 'a tracking spike cannot extend the range')
  assert.equal(settle(huge, at), 'caught')
  assert.ok(huge.age < 2.1, 'long throws still come back promptly')
})
test('a near-hand obstruction cannot produce false catch feedback', () => {
  const flight = new BoomerangFlight(at, way, [0,0,0], 'left')
  flight.step(0.02, at, clear)
  flight.recall()
  const blocked: World = { ...clear, trace: from => ({ at: 0, point: from, normal: [0, 0, -1] }) }
  assert.equal(flight.step(0.01, at, blocked), 'returning')
  assert.equal(flight.step(0.01, at, clear), 'caught')
  assert.deepEqual(flight.at, at)
})
