import test from 'node:test'
import assert from 'node:assert/strict'
import { BubbleToys, BUBBLE_TOYS } from '../packages/toys/bubbleToys.ts'
import { ITEMS } from '../packages/toys/items.ts'
import { shape } from '../packages/toys/shapes.ts'
import type { World } from '../packages/toys/world.ts'

const floor: World = { trace: () => null, under: () => 0 }
const start = { at: [0, 0, 0] as [number, number, number], yaw: 0 }
const advance = (toys: BubbleToys, frames: number, gentle = false, near = true) => {
  for (let i = 0; i < frames; i++) toys.step(0.05, gentle, floor, near ? [0, 0.4, 0] : null, () => 0, [])
}

test('machine is absent until placed; toggling stops without discarding its placement', () => {
  const toys = new BubbleToys(1)
  advance(toys, 40)
  assert.equal(toys.emitted, 0)
  toys.toggle(null)
  assert.equal(toys.placed, null)
  toys.toggle(start)
  advance(toys, 40)
  assert.ok(toys.emitted >= 3)
  toys.toggle(null)
  const emitted = toys.emitted
  advance(toys, 110)
  assert.equal(toys.emitted, emitted)
  assert.equal(toys.bubbles.list.length, 0)
  assert.equal(toys.placed?.on, false)
  toys.toggle(null)
  advance(toys, 2, false, false)
  assert.equal(toys.emitted, emitted)
  advance(toys, 2)
  assert.equal(toys.emitted, emitted + 1)
  toys.clear()
  assert.equal(toys.placed, null)
  assert.equal(toys.bubbles.list.length, 0)
})

test('trigger emissions and automation share one comfort budget', () => {
  const toys = new BubbleToys(2)
  toys.toggle(start)
  for (let i = 0; i < 45; i++) {
    toys.blow([0, 0.5, 0], [0, 0, 1], 0, false, floor)
    advance(toys, 1)
  }
  assert.equal(toys.bubbles.list.length, BUBBLE_TOYS.limit)
  advance(toys, 1, true)
  assert.equal(toys.bubbles.list.length, BUBBLE_TOYS.gentleLimit)
  assert.ok(toys.bubbles.list.every(one => one.lives === BUBBLE_TOYS.life))
  assert.equal(ITEMS['bubble-gun'].weapon, false)
  assert.equal(ITEMS['bubble-machine'].board, null)
  for (const id of ['bubble-gun', 'bubble-machine'] as const) {
    assert.ok(shape(id).indices.length > 0)
    assert.ok(shape(id).indices.length / 3 < 5000)
  }
})
