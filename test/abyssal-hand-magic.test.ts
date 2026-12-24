import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HandMagic } from '../packages/abyssal/handMagic.ts'
import type { HandMagicEvent } from '../packages/abyssal/handMagic.ts'
import type { Vec3 } from '../packages/abyssal/plan.ts'

const hand = (at: Vec3, closed = false) => [{side: 'left' as const, at, closed}]

test('an open stroke paints a trail; a deliberate straight push makes one ring', () => {
  const sea = new HandMagic()
  const stroke = [0, 0.1, 0.2, 0.3, 0.4].flatMap((x, i) => sea.hands(hand([x, 0, 0]), i * 0.05))
  assert(stroke.some(e => e.kind === 'trail'))
  assert.deepEqual(stroke.filter(e => e.kind === 'ring').map(e => e.direction), [[1, 0, 0]])
})

test('a closed hand gathers once until opened', () => {
  const sea = new HandMagic()
  const held = Array.from({length: 30}, (_, i) => sea.hands(hand([0, 0, 0], true), i * 0.05)).flat()
  assert.deepEqual(held.map(e => e.kind), ['gather'])
  sea.hands(hand([0, 0, 0]), 1.51)
  assert.equal(Array.from({length: 12}, (_, i) => sea.hands(hand([0, 0, 0], true), 1.56 + i * 0.05)).flat().filter(e => e.kind === 'gather').length, 1)
})

test('a deliberate circle creates a vortex, an out-and-back line does not', () => {
  const sea = new HandMagic(), events: HandMagicEvent[] = []
  for (let i = 0; i <= 32; i++) {
    const theta = i / 32 * Math.PI * 2
    events.push(...sea.hands(hand([0.22 * Math.cos(theta), 0.22 * Math.sin(theta), 0]), i * 0.04))
  }
  assert.equal(events.filter(e => e.kind === 'vortex').length, 1)
  sea.reset()
  assert.equal(Array.from({length: 25}, (_, i) => sea.hands(hand([0.03 * Math.min(i, 24 - i), 0, 0]), i * 0.04)).flat().filter(e => e.kind === 'vortex').length, 0)
})

test('pointing emits a normalized school cue with a cooldown', () => {
  const sea = new HandMagic()
  assert.equal(sea.point([0, 0, 0], [0, 0, 0], 0), null)
  assert.deepEqual(sea.point([1, 2, 3], [0, 0, 2], 0), {kind: 'fish', at: [1, 2, 3], direction: [0, 0, 1]})
  assert.equal(sea.point([1, 2, 3], [0, 0, 2], 0.5), null)
})

test('steady gaze invites creatures once, but movement or stale eyes cannot', () => {
  const sea = new HandMagic(), watch = (x: number, now: number) => sea.watch([x, 0, 0], [0, 0, 1], now)
  assert.equal(Array.from({length: 45}, (_, i) => watch(i / 10, i * 0.1)).flat().length, 0)
  sea.reset()
  assert.deepEqual(Array.from({length: 45}, (_, i) => watch(0.01 * Math.sin(i), i * 0.1)).flat().map(e => e.kind), ['still'])
  sea.reset()
  assert.equal(watch(0, 0).length, 0)
  assert.equal(watch(0, 5).length, 0)
})

test('tracking breaks and teleports do not become gestures', () => {
  const sea = new HandMagic()
  sea.hands(hand([0, 0, 0]), 0)
  sea.hands(hand([0.08, 0, 0]), 0.04)
  sea.hands([], 0.08)
  assert.deepEqual(sea.hands(hand([0.4, 0, 0]), 0.12), [])
  assert.deepEqual(sea.hands(hand([4, 0, 0]), 0.18), [])
  assert.deepEqual(sea.hands(hand([4.2, 0, 0]), 0.8), [])
})
