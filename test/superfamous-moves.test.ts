import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAFE, CITY, cityPlan } from '../packages/superfamous/plan.ts'
import type { Vec3 } from '../packages/superfamous/plan.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { Body, Course, HOVER, JET, RING, SCORES_KEY, SWING, Scores, Streak, flyOn, shoot, thrust, yank } from '../packages/superfamous/moves.ts'
import type { Push, Rope } from '../packages/superfamous/moves.ts'
import { RUSH, Rush, THINGS } from '../packages/superfamous/rush.ts'

const plan = cityPlan(), solids = new Solids(plan.solids), dt = 1 / 72
const idle: Push = { walk: [0, 0, 0], force: [0, 0, 0], ropes: [], look: [0, 0, 1], jump: false, drag: 0.1, most: 40 }

test('jetpack: hands pointed down go up, forward ones go back, and letting go lands', () => {
  const body = new Body()
  let at: Vec3 = [0, 1.65, 0]
  for (let i = 0; i < 144; i++) at = body.move(solids, at, 1.65, dt, { ...idle, force: thrust([[0, -1, 0], [0, -1, 0]]), drag: JET.drag, most: JET.most })
  assert.ok(at[1] > 12, 'two seconds up: ' + at[1])
  // One hand almost holds you: a slow way down.
  const before = body.speed[1]
  for (let i = 0; i < 36; i++) at = body.move(solids, at, 1.65, dt, { ...idle, force: thrust([[0, -1, 0]]), drag: 0 })
  assert.ok(Math.abs(body.speed[1] - before) < 0.6)
  assert.ok(thrust([[0, -0.7, -0.7]])[2] > 6, 'hands back, body forward')
  for (let i = 0; i < 600 && !body.grounded; i++) at = body.move(solids, at, 1.65, dt, idle)
  assert.ok(body.grounded && Math.abs(at[1] - 1.65) < 0.01)
})

test('swinging: a line catches, carries across the city off the pavement, and never through a wall', () => {
  // Down the avenue: a line up to the left, then one up to the right, as anybody would.
  const body = new Body(), streak = new Streak()
  let at: Vec3 = [0, 24, -90], rope: Rope | null = null, held = 0, left = false, lowest = Infinity
  body.grounded = false; body.speed = [0, 0, 10]
  for (let i = 0; i < 72 * 16 && at[2] < 95; i++) {
    if (!rope && held <= 0) { rope = shoot(solids, at, [left ? -0.5 : 0.5, 0.5, 0.71], [0, 0, 1]); left = !left; held = 0.2 }
    // Let go once past the anchor and rising.
    if (rope && at[2] > rope.anchor[2] + 3 && body.speed[1] > 1) { rope = null; flyOn(body.speed); held = 0.35 }
    held -= dt
    const was = at
    at = body.move(solids, at, 1.65, dt, { ...idle, ropes: rope ? [rope] : [], drag: SWING.drag, most: SWING.most })
    streak.step(was, at, !!rope, body.grounded && at[1] < 2)
    lowest = Math.min(lowest, at[1] - 1.65)
    assert.ok(solids.free([at[0], at[1] - 0.8, at[2]], 0.3), 'inside something at ' + at)
  }
  assert.ok(at[2] > 60, 'got only to ' + at); assert.ok(lowest > 0.5, 'touched the street'); assert.ok(streak.metres > 140)
  assert.equal(shoot(solids, [0, 40, -140], [0, 0, -1]), null, 'nothing there to hang from')
})

test('a line takes hold from the street, an arm pulled back reels in, and all of that speed is theirs on letting go', () => {
  const ride = (pull: boolean) => {
    const body = new Body(), rope = shoot(solids, [0, 1.65, -60], [0.35, 0.6, 0.72], [0, 0, 1])!
    let at: Vec3 = [0, 1.65, -60], jolt = 0
    for (let i = 0; i < 72; i++) {
      if (pull && i === 20) yank(rope, at, body.speed)
      const was = [...body.speed]
      at = body.move(solids, at, 1.65, dt, { ...idle, ropes: [rope], drag: SWING.drag, most: SWING.most })
      if (i && !(pull && i === 20)) jolt = Math.max(jolt, Math.hypot(...body.speed.map((v, k) => v - was[k]!)))
    }
    return { at, speed: Math.hypot(...body.speed), jolt, body }
  }
  const calm = ride(false), quick = ride(true)
  assert.ok(calm.at[1] > 3 && calm.at[2] > -56, 'off the street within a second: ' + calm.at)
  assert.ok(quick.speed > calm.speed + 2, `${quick.speed} against ${calm.speed}`)
  // Never a jerk: no frame changes their speed by more than a brisk walk.
  assert.ok(calm.jolt < 2 && quick.jolt < 2, 'jolted by ' + Math.max(calm.jolt, quick.jolt))
  const before = Math.hypot(...quick.body.speed); flyOn(quick.body.speed); assert.ok(Math.hypot(...quick.body.speed) > before)
  // Any street is a street to swing in: looked at from the middle of it, there is always something to hang from.
  let caught = 0
  for (let i = 0; i < 120; i++) { const a = i * 2.39996; if (shoot(solids, [0, 1.65, -80 + i], [Math.sin(a) * 0.9, 0.35, Math.cos(a) * 0.9])) caught++ }
  assert.ok(caught > 114, caught + ' of 120')
})

test('speed and jumps: quick legs, and a jump that clears a car', () => {
  const body = new Body()
  let at: Vec3 = [2, 1.65, -95], top = 0
  for (let i = 0; i < 72 * 3; i++) at = body.move(solids, at, 1.65, dt, { ...idle, walk: [0, 0, 22] })
  assert.ok(at[2] > -45)
  at = body.move(solids, at, 1.65, dt, { ...idle, walk: [0, 0, 22], jump: true })
  for (let i = 0; i < 200 && !body.grounded; i++) { at = body.move(solids, at, 1.65, dt, { ...idle, walk: [0, 0, 22] }); top = Math.max(top, at[1] - 1.65) }
  assert.ok(top > 2.5 && body.grounded)
})

test('the runway: every ring hangs in free air, each in reach of the last, and the clock stops at the end', () => {
  assert.ok(plan.rings.length >= 12)
  plan.rings.forEach((ring, i) => {
    assert.ok(solids.free(ring, 2.2), 'ring ' + i + ' is in a wall'); assert.ok(ring[1] < CITY.ceiling - 5)
    if (i) { const last = plan.rings[i - 1]!, long = Math.hypot(...ring.map((v, k) => v - last[k]!)); assert.ok(long > 12 && long < 62, 'ring ' + i + ' is ' + long + ' away') }
  })
  assert.ok(Math.hypot(plan.rings[0]![0] - CAFE.arrival[0], plan.rings[0]![2] - CAFE.arrival[2]) < 40)
  const course = new Course(plan.rings)
  let at: Vec3 = [plan.rings[0]![0], plan.rings[0]![1], plan.rings[0]![2] - 6], done = 0
  for (const ring of plan.rings) for (let k = 0; k < 400; k++) {
    const d = ring.map((v, i) => v - at[i]!) as Vec3, long = Math.hypot(...d), to = long < 0.2 ? ring : at.map((v, i) => v + d[i]! / long * 0.2) as Vec3, event = course.step(at, to, 0.02)
    at = to
    if (event && 'time' in event) done = event.time
    if (long < 0.2) break
  }
  assert.ok(done > 10 && !course.running); assert.ok(RING > 3)
})

test('rush hour: it can be run by dodging, ducking and jumping, not by standing still, and it gets faster', () => {
  const run = (seed: number, clever: boolean) => {
    const rush = new Rush(seed); let x = 0, y = 0, up = 0, duck = false, close = 0
    for (let i = 0; i < 72 * 90 && !rush.over; i++) {
      if (clever) {
        // Looks at the next row only, and moves no faster than a stick does.
        const ahead = rush.things.filter(t => t.z + THINGS[t.kind].deep > rush.metres - 0.3).sort((a, b) => a.z - b.z), first = ahead[0]
        const row = ahead.filter(t => first && t.z < first.z + 6 && t.kind !== 'fence' && t.kind !== 'banner'), wide = first && (first.kind === 'fence' || first.kind === 'banner') ? first : undefined
        duck = wide?.kind === 'banner' && wide.z - rush.metres < rush.speed * 0.35
        if (wide?.kind === 'fence' && wide.z - rush.metres < rush.speed * 0.3 && y === 0) up = RUSH.jump
        let goal = x, best = Infinity
        for (let g = -RUSH.half; g <= RUSH.half; g += 0.1) { const room = Math.min(9, ...row.map(t => Math.abs(g - t.x) - THINGS[t.kind].half)); const cost = Math.abs(g - x) + (room < 0.42 ? 50 : 0); if (cost < best) { best = cost; goal = g } }
        x += Math.max(-7 * dt, Math.min(7 * dt, goal - x))
      }
      up -= RUSH.weight * dt; y = Math.max(0, y + up * dt); if (!y) up = Math.max(0, up)
      for (const e of rush.step(dt, { x, y: y + (duck ? 1.0 : 1.65) }, y)) if (e.kind === 'close') close++
    }
    return { metres: rush.metres, lives: rush.lives, close, speed: rush.speed }
  }
  for (const seed of [1, 2, 3, 4, 5, 6]) { const good = run(seed, true), idle = run(seed, false); assert.ok(good.metres > 1500, seed + ' ended at ' + JSON.stringify(good)); assert.ok(idle.metres < 700, 'standing still got ' + idle.metres) }
  assert.ok(new Rush(1).speedAt(2000) > 35)
  assert.deepEqual(new Rush(9).things.map(t => t.x), new Rush(9).things.map(t => t.x))
})

test('scores: the five best with their letters, in order, kept on the device', () => {
  const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } }, scores = new Scores(store), of = (s: Scores, game: 'rush' | 'rings') => s.best(game).map(row => row.score)
  assert.equal(scores.add('rush', 300), 1); assert.equal(scores.add('rush', 500), 1); assert.equal(scores.add('rush', 400), 2)
  scores.letter('rush', 2, 0, 1); scores.letter('rush', 2, 1, -1)
  assert.equal(scores.best('rush')[1]!.who, 'D9T'); assert.equal(scores.who, 'D9T')
  for (const n of [600, 700]) scores.add('rush', n)
  assert.equal(scores.add('rush', 100), null); assert.deepEqual(of(new Scores(store), 'rush'), [700, 600, 500, 400, 300]); assert.equal(new Scores(store).who, 'D9T')
  scores.add('rings', 60); assert.equal(scores.add('rings', 45.27), 1); assert.deepEqual(of(scores, 'rings'), [45.3, 60])
  assert.equal(scores.add('swing', NaN), null)
  kept.set(SCORES_KEY, '{"who":"<b>","rush":["9",{"score":-4},{"score":12,"who":"lol"}]}'); assert.deepEqual(new Scores(store).best('rush'), [{ score: 12, who: 'CAT' }])
})

test('hovering hangs still in the air, drifts with the stick, sinks when asked and lands softly', () => {
  const solids = new Solids([]), body = new Body(), still: Push = { walk: [0, 0, 0], force: [0, 0, 0], ropes: [], look: [0, 0, 1], jump: false, drag: 0.3, most: 20 }
  let at: Vec3 = [0, 31.65, 0]
  body.grounded = false; body.speed = [6, 9, 0]
  const fly = (push: Push, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 72) at = body.move(solids, at, 1.65, 1 / 72, push) }
  fly({ ...still, hover: { rise: 0 } }, 3)
  const hung = [...at]
  assert.ok(Math.hypot(...body.speed) < 0.02, 'it comes to rest'); assert.ok(hung[1]! > 31.65 && hung[1]! < 36)
  fly({ ...still, hover: { rise: 0 } }, 20)
  assert.ok(Math.hypot(at[0] - hung[0]!, at[1] - hung[1]!, at[2] - hung[2]!) < 0.02, 'and stays there')
  fly({ ...still, walk: [0, 0, 40], hover: { rise: 0 } }, 2)
  assert.ok(at[2] > 6 && at[2] <= 2 * HOVER.drift + 0.01, 'a gentle drift, however hard the push')
  assert.ok(Math.abs(at[1] - hung[1]!) < 0.05)
  fly({ ...still, hover: { rise: -1 } }, 12)
  assert.ok(body.grounded); assert.ok(Math.abs(at[1] - 1.65) < 0.05); assert.ok(body.landed < 11)
  // Without it the same visitor falls.
  at = [0, 31.65, 0]; body.grounded = false; body.speed = [0, 0, 0]
  fly(still, 1)
  assert.ok(at[1] < 29)
})


test('a web catch adds a short pull once, without a one-frame jerk', () => {
  const ride = (fresh: boolean) => {
    const body = new Body(), at: Vec3 = [0, 1.65, -60]
    const rope = shoot(solids, at, [0.35, 0.6, 0.72], [0, 0, 1])!
    if (!fresh) rope.catchLeft = 0
    body.move(solids, at, 1.65, dt, { ...idle, ropes: [rope], drag: SWING.drag })
    return body.speed
  }
  const normal = ride(false), tugged = ride(true)
  assert.ok(tugged[1] > normal[1] && tugged[2] > normal[2])
  assert.ok(Math.hypot(...tugged.map((value, axis) => value - normal[axis]!)) < 0.5)
})

test('a swing off a building preserves horizontal speed; releasing walk stops only grounded feet', () => {
  const wall = new Solids([{ min: [1, 0, -10], max: [4, 20, 10] }])
  const body = new Body()
  body.grounded = false
  body.speed = [12, 0, 5]
  const hit = body.move(wall, [0.4, 5, 0], 1.65, 0.05, { ...idle, weight: 0, drag: 0, bounce: SWING.bounce })
  assert.ok(hit[0] < 1)
  assert.deepEqual(body.speed, [-12, 0, 5])
  body.grounded = true
  body.speed = [0, 0, 5]
  assert.deepEqual(body.move(wall, [0, 1.65, 0], 1.65, dt, idle), [0, 1.65, 0])
  body.grounded = false
  body.speed = [0, 0, 5]
  assert.ok(body.move(wall, [0, 5, 0], 1.65, dt, idle)[2] > 0)
})
