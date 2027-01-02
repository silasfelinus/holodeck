import test from 'node:test'
import assert from 'node:assert/strict'
import { Bubbles } from '../packages/toys/bubbles.ts'
import { BubbleToys, BUBBLE_TOYS } from '../packages/toys/bubbleToys.ts'
import { ITEMS } from '../packages/toys/items.ts'
import { shape } from '../packages/toys/shapes.ts'
import { toyAt, toySpots, type ToyView } from '../apps/client/src/toyTablet.ts'
import { ArToyWorld } from '../packages/hidden-worlds/ar-toy-world.ts'
import { createRoomModel } from '../packages/hidden-worlds/room-model.ts'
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

test('seeded stationary burps vary spacing and count without breaking comfort limits', () => {
  function rhythm(gentle: boolean) {
    const toys = new BubbleToys(13), rhythm: number[] = []
    toys.toggle(start)
    for (let i = 0; i < 240; i++) {
      const emitted = toys.emitted
      advance(toys, 1, gentle)
      rhythm.push(toys.emitted - emitted)
      assert.ok(toys.bubbles.list.length <= (gentle ? BUBBLE_TOYS.gentleLimit : BUBBLE_TOYS.limit))
    }
    return rhythm
  }
  const normal = rhythm(false), gentle = rhythm(true)
  assert.deepEqual(normal, rhythm(false))
  assert.ok(normal.some(count => count > 1))
  assert.ok(gentle.every(count => count <= 1))
  const frames = normal.flatMap((count, frame) => count ? [frame] : [])
  assert.ok(new Set(frames.slice(1).map((frame, i) => frame - frames[i]!)).size > 2)
})

test('wind steers running machine bubbles by room direction and intensity only', () => {
  function drift(direction: number, intensity: number) {
    const toys = new BubbleToys(6)
    for (let i = 0; i < direction; i++) toys.turnWind()
    for (let i = 0; i < intensity; i++) toys.changeWindStrength()
    toys.toggle(start)
    advance(toys, 1)
    const machine = toys.bubbles.list[0]!
    const handheld = toys.blow([3, 0.5, 0], [0, 0, 1], 0, false, floor)
    toys.toggle(null)
    advance(toys, 50)
    return { machine: machine.at[0], handheld: handheld.at[0] }
  }
  const calm = drift(0, 0), east = drift(2, 3), west = drift(6, 3), low = drift(2, 1)
  assert.ok(east.machine > low.machine + 0.5 && low.machine > calm.machine)
  assert.ok(west.machine < calm.machine - 0.8)
  assert.equal(east.handheld, calm.handheld)
  assert.equal(west.handheld, calm.handheld)
})

test('stationary bubbles rebound from a toy-world wall and pop once on a nearby character', () => {
  const toys = new BubbleToys(3)
  toys.toggle(start)
  advance(toys, 1)
  toys.toggle(null)
  const bubble = toys.bubbles.list[0]!
  bubble.at = [0.3, 0.7, 0]
  bubble.v = [4, 0, 0]
  const wall = createRoomModel({ planes: [{ id: 'virtual', label: 'wall',
    center: [0.5, 0.7, 0], normal: [-1, 0, 0], u: [0, 0, 1], width: 1, height: 1,
  }] })
  let bounced = false
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(toys.step(0.05, false, wall, null, () => 0, []), [])
    bounced ||= bubble.v[0] < 0
  }
  assert.ok(bounced)
  while (bubble.age < 0.6) toys.step(0.05, false, wall, null, () => 0, [])
  const character = { at: bubble.at, reach: 0.22 }
  assert.equal(toys.step(0.05, false, wall, null, () => 0, [], [character]).some(event => event.bubble.id === bubble.id), true)
  assert.deepEqual(toys.step(0.05, false, wall, null, () => 0, [], [character]), [])
})


test('a bubble that meets a surface of the real room bursts there, and the bare floor is as before', () => {
  const face = createRoomModel({ planes: [{ id: 'table', label: 'table', center: [0, 0.7, 0], normal: [0, 1, 0], u: [1, 0, 0], width: 1, height: 1 }] }).surfaces
  for (const [surfaces, bursts] of [[face, true], [[], false]] as const) {
    const room = new ArToyWorld(), bubbles = new Bubbles(2); room.track(0, surfaces)
    const bubble = bubbles.blow([0, 0.9, 0], [0, -1, 0], 3); bubble.at = [0, 0.9, 0]; bubble.v = [0, -3, 0]
    const popped = Array.from({ length: 8 }, () => bubbles.step(1 / 72, room, [])).flat()
    assert.deepEqual(popped.map(event => event.touched), bursts ? [true] : [])
    if (bursts) assert.ok(Math.abs(bubble.at[1] - 0.7 - bubble.radius) < 0.02)
  }
})

test('both stationary machine wind controls have matching tablet touch targets', () => {
  const view = { shelves: [{ id: 'party', name: 'Party', open: true }], cards: [], limit: null,
    machine: 'Running', wind: { direction: 0, strength: 0 } } as unknown as ToyView
  for (const key of ['wind-direction', 'wind-strength'] as const) {
    const hit = toySpots(view, false).find(spot => spot.key === key)
    assert.ok(hit)
    assert.equal(toyAt(view, false, hit.x + hit.width / 2, hit.y + hit.height / 2), key)
    assert.equal(toyAt({ ...view, wind: null }, false, hit.x + hit.width / 2, hit.y + hit.height / 2), null)
  }
})
