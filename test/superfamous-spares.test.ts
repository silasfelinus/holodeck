import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cityPlan } from '../packages/superfamous/plan.ts'
import type { Vec3 } from '../packages/superfamous/plan.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { ARMS, Carry, Climber, Spares } from '../packages/superfamous/arms.ts'
import { HOLE, Holes, sizeOf, spat, widthOf } from '../packages/superfamous/hole.ts'
import { Herd } from '../packages/superfamous/wild.ts'

const plan = cityPlan(), solids = new Solids(plan.solids), dt = 1 / 72, tall = 1.65, NONE: Vec3 = [0, 0, 0]
const box = (min: Vec3, max: Vec3) => ({ min, max }) as (typeof plan.solids)[number]

test('spare arms: they hold you over the street, climb a wall you walk into, step onto its roof, come down again and catch a fall', () => {
  const yard = new Solids([box([4, 0, -20], [12, 15, 20]), box([-1, 0, 6], [1, 1.4, 9])]), carry = new Carry()
  let at: Vec3 = [0, tall, 0]
  const go = (seconds: number, wish: Vec3, look: Vec3, let1 = false) => { let most = 0; for (let i = 0; i < seconds * 72; i++) { const was = [...carry.speed]; at = carry.step(yard, at, tall, dt, wish, look, let1 && !i); if (i || !let1) most = Math.max(most, Math.hypot(...carry.speed.map((v, k) => v - was[k]!))) } return most }
  go(2, NONE, [0, 0, 1]); assert.ok(Math.abs(at[1] - tall - ARMS.ride) < 0.1, 'rides at ' + at[1])
  // Over a cab without going round it.
  go(1.6, [0, 0, ARMS.pace], [0, 0, 1]); assert.ok(at[2] > 9 && Math.abs(at[0]) < 0.1, 'over it to ' + at)
  const jolt = go(4.5, [ARMS.pace, 0, 0], [1, 0, 0])
  assert.ok(at[1] > 15 + tall && at[0] > 4, 'up on the roof: ' + at); assert.ok(jolt < 2.2, 'jolted by ' + jolt)
  // Off the edge backwards, looking at the wall: they hold on, and go down it.
  go(0.2, NONE, [1, 0, 0]); at = [2.6, 14, 0]; carry.begin(NONE)
  go(1, NONE, [1, 0, 0]); assert.ok(at[1] > 13.5, 'hangs there: ' + at)
  go(1, [-ARMS.pace, 0, 0], [1, 0, 0]); assert.ok(at[1] < 9 && at[0] > 2 && at[0] < 3.4, 'came down to ' + at)
  // Far from any wall there is only falling, and being caught.
  at = [-30, 40, 0]; carry.begin(NONE); let fastest = 0
  for (let i = 0; i < 72 * 6; i++) { at = carry.step(yard, at, tall, dt, NONE, [0, 0, 1], false); fastest = Math.min(fastest, carry.speed[1]) }
  assert.ok(Math.abs(at[1] - tall - ARMS.ride) < 0.1); assert.ok(fastest > -14)
  const high = at[1]; go(0.4, NONE, [0, 0, 1], true); assert.ok(at[1] > high + 1.5 && at[2] > 2, 'a push off')
})

test('spare arms anywhere in town: never into a wall, never jerked, and always a hand on something near a wall', () => {
  for (let run = 0; run < 12; run++) {
    const carry = new Carry(), spares = new Spares(), a = run * 2.39996
    let at: Vec3 = [(run % 5 - 2) * 2, tall, -70 + run * 11], top = 0, took = 0
    for (let i = 0; i < 72 * 10; i++) {
      const turn = a + Math.floor(i / 200) * 1.3, wish: Vec3 = [Math.sin(turn) * ARMS.pace, 0, Math.cos(turn) * ARMS.pace]
      at = carry.step(solids, at, tall, dt, wish, wish, false); top = Math.max(top, at[1])
      took += spares.step(solids, dt, at, turn, carry.speed, carry.wall).length
      assert.ok(solids.free([at[0], at[1] - 0.8, at[2]], 0.3), 'inside something at ' + at)
      spares.hands.forEach((hand, n) => { const s = Spares.shoulder(n, at, turn), far = Math.hypot(...hand.at.map((v, k) => v - s[k]!)); assert.ok(far < ARMS.reach * 1.9, `a hand ${far} m off`) })
    }
    assert.ok(took > 20, 'only ' + took + ' holds')
  }
})

test('social climber: whoever climbs gets there, higher all the time, and whoever stays on the street does not', () => {
  for (const seed of [2, 5, 9]) {
    const game = new Climber(solids, seed), carry = new Carry()
    let at: Vec3 = [0, tall, -30], look: Vec3 = [0, 0, 1], top = 0
    for (let i = 0; i < 72 * 200 && !game.over && game.score < 12; i++) {
      const goal = game.prize?.at
      let wish: Vec3 = NONE, off = false
      if (goal) {
        const d: Vec3 = [goal[0] - at[0], goal[1] - at[1], goal[2] - at[2]], flat = Math.hypot(d[0], d[2]) || 1
        // Under it they look at the wall it is on.
        look = flat < 3 ? [-game.prize!.face[0], 0, -game.prize!.face[2]] : [d[0] / flat, 0, d[2] / flat]
        // Straight at it and up; past its height, along and down.
        const down = d[1] < -2 && flat < 4
        wish = down ? [-look[0] * ARMS.pace, 0, -look[2] * ARMS.pace] : [look[0] * ARMS.pace, 0, look[2] * ARMS.pace]
      }
      at = carry.step(solids, at, tall, dt, wish, look, off); top = Math.max(top, at[1])
      game.step(dt, at, look)
    }
    assert.ok(game.score >= 8, `seed ${seed}: ${game.score}, ${game.lives} left`); assert.ok(top > 6)
  }
  const idle = new Climber(solids, 3)
  for (let i = 0; i < 72 * 60 && !idle.over; i++) idle.step(dt, [0, tall, -30], [0, 0, 1])
  assert.ok(idle.over && !idle.score)
})

test('a black hole: held longer it is larger, it stops short of walls, drags things round and in, and spits them out all round', () => {
  assert.equal(sizeOf(0), HOLE.least); assert.equal(sizeOf(9), 1)
  const holes = new Holes(), wall = new Solids([box([-5, 0, 8], [5, 20, 10])]), seen: string[] = []
  const hole = holes.throw([0, 1.4, 0], [0, 1, 14], 1, 0)
  const things: Vec3[] = [[6, 0.7, 2], [-7, 5, 4], [0, 0.5, -3], [40, 1, 0]], gone = things.map(() => 0)
  let last = things.map(t => Math.hypot(t[0] - hole.at[0], t[2] - hole.at[2]))
  for (let i = 0, now = 0; i < 72 * 8; i++, now += dt) {
    for (const event of holes.step(now, dt, wall)) seen.push(event.kind)
    if (holes.holes.length) assert.ok(hole.at[2] < 7.2 && widthOf(hole, now) > 0)
    things.forEach((t, n) => { if (gone[n]) return; const by = holes.over(t); if (by && holes.drag(by, t, dt)) { gone[n] = now; by.eaten++ } })
  }
  assert.deepEqual(seen, ['opens', 'burps', 'bursts']); assert.ok(gone.slice(0, 3).every(t => t > 0 && t < 5), 'gone at ' + gone); assert.equal(gone[3], 0); assert.equal(hole.eaten, 3); void last; last = []
  assert.ok(new Set([0, 1, 2, 3].map(n => Math.sign(spat(n, 4)[0]) + ',' + Math.sign(spat(n, 4)[2]))).size >= 3)
  // Two near one another are one, and larger; a third is one too many.
  const pair = new Holes(), free = new Solids([])
  pair.throw([0, 3, 0], NONE, 0.8, 0); pair.throw([3, 3, 0], NONE, 0.8, 0)
  let merged = false
  for (let now = 0; now < 3; now += dt) merged ||= pair.step(now, dt, free).some(e => e.kind === 'merges')
  assert.ok(merged && pair.holes.length === 1 && pair.holes[0]!.size > 0.9)
})

test('cheese heist: holes thrown in time keep the clockwork rats off the cheese, and without them it is gone', () => {
  const play = (throws: boolean) => {
    const eyes: Vec3 = [0, tall, -34], herd = new Herd([0, 0, -34], solids, 4), holes = new Holes()
    let last = -9
    for (let i = 0, now = 0; i < 72 * 150 && !herd.over && herd.score < 60; i++, now += dt) {
      const near = [...herd.rats].filter(r => !holes.over(r.at)).sort((a, b) => Math.hypot(a.at[0] - eyes[0], a.at[2] - eyes[2]) - Math.hypot(b.at[0] - eyes[0], b.at[2] - eyes[2]))[0]
      // A second in the hand, and no more than one every second and a half.
      if (throws && near && now - last > 1.5) { const d: Vec3 = [near.at[0] - eyes[0], -1, near.at[2] - eyes[2]], long = Math.hypot(...d); holes.throw([eyes[0], 1.3, eyes[2]], d.map(v => v / long * 12) as Vec3, 0.7, now, HOLE.herd); last = now }
      holes.step(now, dt, solids)
      herd.step(dt)
      herd.rats.forEach((rat, n) => { const by = holes.over(rat.at); if (by && holes.drag(by, rat.at, dt)) herd.catch(n) })
    }
    return herd.score
  }
  const busy = play(true), idle = play(false)
  assert.ok(busy > 25, 'swallowed ' + busy); assert.equal(idle, 0)
})
