import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CATS, Cats } from '../packages/toys/cats.ts'
import type { CatEvent } from '../packages/toys/cats.ts'
import { DISCO, Disco, shine } from '../packages/toys/laser.ts'
import { SPRING, height, lands, spring, sprung, steady } from '../packages/toys/springs.ts'
import type { Pad } from '../packages/toys/springs.ts'
import { Horde } from '../packages/toys/horde.ts'
import { Balls } from '../packages/toys/balls.ts'
import { boxWorld } from '../packages/toys/world.ts'
import type { Vec3 } from '../packages/toys/world.ts'
import { Solids } from '../packages/superfamous/solids.ts'

const DT = 1 / 72
const yard = boxWorld(new Solids([
  { min: [-10, 0, 10], max: [10, 5, 11] }, { min: [-10, 0, -11], max: [10, 5, -10] }, { min: [10, 0, -11], max: [11, 5, 11] }, { min: [-11, 0, -11], max: [-10, 5, 11] }, { min: [3, 0, 3], max: [4, 1, 5] },
] as never))

test('light goes through whoever it meets and off walls, and is worth more round a corner', () => {
  const beam = shine([0, 1.4, 0], [0.7, 0, 0.7], yard, [{ id: 1, at: [2, 1.4, 2], radius: 0.4 }, { id: 2, at: [6, 1.4, 6], radius: 0.4 }])
  assert.deepEqual(beam.hits.map(hit => [hit.target, hit.trick]), [[1, 1], [2, 1]])
  const bent = shine([0, 1.4, 0], [1, 0, 0.5], yard, [{ id: 3, at: [6, 1.4, 7], radius: 0.4 }])
  assert.equal(bent.legs.length, 4); assert.equal(bent.hits[0]?.trick, 3, 'off one wall')
  for (const leg of bent.legs) assert.ok(Math.abs(leg.to[0]) <= 10 && Math.abs(leg.to[2]) <= 10, 'it stays in the yard')
  assert.ok(shine([0, 1, 0], [0, 1, 0], yard, []).legs.length === 1, 'and goes out at the top')
})
test('a mirror ball hangs over heads and finds whoever is there, and nobody through a wall', () => {
  const disco = new Disco([0, 1.4, 0], [0, 0, 1]), there = [{ id: 1, at: [-5, 0.5, 5] as Vec3, radius: 0.3 }, { id: 2, at: [14, 0.5, 0] as Vec3, radius: 0.3 }], hit = new Set<number>()
  let high = 0
  for (let t = 0; t < DISCO.seconds; t += DT) for (const beam of disco.step(DT, yard, there)) { for (const one of beam.hits) hit.add(one.target); high = disco.at[1] }
  assert.ok(disco.over && high > 1.8 && high < 3.6 && disco.at[2] > 1 && disco.at[2] < 9, disco.at.join())
  assert.deepEqual([...hit], [1])
})
test('every cat comes down on its feet and walks back in, whatever was in the way', () => {
  const cats = new Cats(4), home: Vec3 = [0, 1.2, 0], did = new Map<number, string[]>()
  for (let i = 0; i < CATS.lives; i++) { const a = i / CATS.lives * Math.PI * 2; assert.ok(cats.fire([0, 1.3, 0], [Math.sin(a) * 0.9, 0.44, Math.cos(a) * 0.9])) }
  assert.equal(cats.fire([0, 1.3, 0], [0, 0, 1]), null, 'nine lives, and no tenth')
  let t = 0
  for (; t < 40 && cats.out; t += DT) for (const event of cats.step(DT, yard, [], home, 0)) {
    did.set(event.cat.id, [...did.get(event.cat.id) ?? [], event.kind])
    if (event.kind === 'feet') assert.ok(Math.abs(Math.sin(event.cat.roll)) < 1e-6, 'the right way up')
  }
  assert.equal(cats.in, CATS.lives, `all home after ${t.toFixed(1)} s`)
  assert.equal(did.size, CATS.lives)
  for (const kinds of did.values()) assert.ok(kinds.includes('feet') && kinds.at(-1) === 'home', kinds.join())
})
test('a cat rides whoever it lands on until they are gone, and nothing takes a cat away', () => {
  const cats = new Cats(2), target = { id: 7, at: [0, 0.5, 6] as Vec3, radius: 0.4 }, events: CatEvent[] = []
  cats.fire([0, 1.2, 0], [0, 0.1, 0.99])
  let gone = false
  for (let t = 0; t < 25; t += DT) { const here = cats.step(DT, yard, gone ? [] : [target], [0, 1.2, 0], 0); events.push(...here); if (events.filter(e => e.kind === 'claw').length >= 3) gone = true }
  assert.equal(events.filter(e => e.kind === 'grab').length, 1); assert.equal(events.filter(e => e.kind === 'claw').length, 3)
  assert.equal(cats.in, CATS.lives)
  // With nowhere to go home to they stay about, all nine of them.
  for (let i = 0; i < CATS.lives; i++) cats.fire([0, 1.2, 0], [0, 0.3, 0.9])
  for (let t = 0; t < 5; t += DT) cats.step(DT, yard, [], null, 0)
  assert.equal(cats.list.length, CATS.lives); assert.equal(cats.out, CATS.lives)
  for (let t = 0; t < 40 && cats.out; t += DT) cats.step(DT, yard, [], [0, 0.2, 0], 0)
  assert.equal(cats.out, 0, 'and find it again when it is back')
})
test('a trampoline sends whoever comes down on it higher every time, over the roofs in the end', () => {
  const pad: Pad = { id: 1, at: [0, 0, 0], press: 0, mega: false }
  let y = SPRING.high, v = spring(0), most = 0, bounces = 0
  for (let t = 0; t < 60 && bounces < 14; t += DT) { const was = y; v -= SPRING.weight * DT; y += v * DT; most = Math.max(most, y); if (lands([pad], [0.2, y, 0], [0.2, was, 0], -v)) { v = spring(-v); y = SPRING.high; bounces++ } }
  assert.ok(height(spring(0)) > 1.4 && height(spring(0)) < 2, 'a hop to begin with')
  assert.ok(most > 24 && most < 28, `${most.toFixed(1)} m`); assert.ok(height(spring(0, true)) > 38, 'and the special is something else')
  // Somebody who ran onto its edge is over the middle again when they come down.
  const up = spring(6), go = steady(pad, [0.9, SPRING.high, -0.3], up), air = 2 * up / SPRING.weight
  assert.ok(Math.hypot(0.9 + go.x * air, -0.3 + go.z * air) < 1e-9)
  assert.equal(lands([pad], [2, 0.3, 0], [2, 0.5, 0], 3), null, 'not beside it'); assert.equal(lands([pad], [0, 0.3, 0], [0, 0.2, 0], -5), null, 'not on the way up')
})
test('one of the horde that walks onto a trampoline goes up, comes down sore, and that is nobody\'s shot', () => {
  const horde = new Horde()
  horde.start(5, 0)
  for (let t = 0; t < 20 && !horde.foes.length; t += DT) horde.step(DT, [0, 1.65, 0], 1.65, yard)
  const foe = horde.foes[0]!, events: string[] = []
  assert.ok(horde.fling(foe.id, 8, [0, 0, 1])); assert.equal(horde.fling(foe.id, 8, [0, 0, 1]), false, 'one at a time')
  let high = 0
  for (let t = 0; t < 4; t += DT) { for (const event of horde.step(DT, [0, 1.65, 0], 1.65, yard)) if ('foe' in event && event.foe === foe) events.push(event.kind); high = Math.max(high, foe.at[1]) }
  assert.ok(high > 3 && high < 4, high.toFixed(1) + ' m'); assert.deepEqual(events, ['done']); assert.equal(horde.score, 0)
})
test('balls come off a trampoline as well', () => {
  const pad: Pad = { id: 1, at: [0, 0, 4], press: 0, mega: false }, struck: Pad[] = [], balls = new Balls(3)
  balls.shoot([0, 1.4, 2.4], [0, -0.45, 0.9])
  const world = sprung(yard, () => [pad], one => struck.push(one))
  for (let t = 0; t < 0.4; t += DT) balls.step(DT, world, [])
  assert.deepEqual(struck, [pad])
})
