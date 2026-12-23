import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FINGER_STROKE, KitFinder, RestingEnds, STICK_STROKE, StrokeFinder, namePlaces, padStruck, placeKit } from '../packages/band/motion.ts'
import type { Strike } from '../packages/band/motion.ts'
import { DEFAULT_RIG, TRACE_ORDER, withPart } from '../packages/band/rig.ts'
import type { Vec3 } from '../packages/band/rig.ts'

function random(seed: number) { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 } }
/** A stick's tip: up before each stroke, down onto it, and off again, seen `rate` times a second with jitter, drawn 90 times a second. */
function strokes(times: number[], rate: number, jitter: number, seed = 1, height = 0.16) {
  const r = random(seed), end = times.at(-1)! + 400, out: Strike[] = [], finder = new StrokeFinder(STICK_STROKE)
  const where = (t: number) => {
    const next = times.find(x => x >= t), last = times.findLast(x => x < t)
    // Down in the last 90 ms, a rebound in the 90 after.
    const down = next === undefined ? 1 : Math.min(1, (next - t) / 90), up = last === undefined ? 1 : Math.min(1, (t - last) / 90)
    return height * Math.min(down, up)
  }
  let seen: Vec3 = [0, height, 0], tick = -1
  for (let t = 0; t < end; t += 1000 / 90) {
    const now = Math.floor(t / (1000 / rate))
    if (now !== tick) { tick = now; seen = [(r() - 0.5) * jitter, where(t) + (r() - 0.5) * jitter, (r() - 0.5) * jitter] }
    const s = finder.feed(t, seen)
    if (s) out.push(s)
  }
  return out
}

test('strokes are found once each, in time, at the rates a headset tracks hands', () => {
  for (const rate of [90, 60, 30]) for (const gapMs of [600, 300, 200]) for (let seed = 1; seed < 6; seed++) {
    const r = random(seed * 7), times = Array.from({ length: 16 }, (_, i) => 500 + i * gapMs + r() * 20)
    const found = strokes(times, rate, 0.006, seed)
    assert.equal(found.length, times.length, rate + ' Hz, ' + gapMs + ' ms apart')
    // Late by one look at most, and steady enough for the same Perfect window as every other way to play.
    const off = found.map((s, i) => s.at - times[i]!), mean = off.reduce((a, b) => a + b) / off.length
    assert.ok(off.every(o => Math.abs(o - mean) < 45), rate + ' Hz: ' + off.map(o => o.toFixed(0)))
  }
})
test('a hand that hovers, drifts or jitters strikes nothing, and one lost on its way down still landed', () => {
  const r = random(3), finder = new StrokeFinder(STICK_STROKE)
  for (let t = 0; t < 8000; t += 14) assert.equal(finder.feed(t, [0, 0.8 + 0.08 * Math.sin(t / 900) + (r() - 0.5) * 0.01, 0]), undefined)
  const lost = new StrokeFinder(STICK_STROKE)
  let strike: Strike | undefined
  for (let t = 0; t < 60; t += 14) strike ??= lost.feed(t, [0, 1 - t * 0.002, 0])
  for (let t = 60; t < 400; t += 14) strike ??= lost.feed(t, null)
  assert.ok(strike && strike.at < 100 && strike.point[1] < 0.9)
  // A finger that presses and stays down is one press.
  const key = new StrokeFinder(FINGER_STROKE)
  let presses = 0
  for (let t = 0; t < 1500; t += 14) if (key.feed(t, [0, 0.76 - 0.015 * Math.min(1, Math.max(0, (t - 300) / 70)) + (r() - 0.5) * 0.001, 0])) presses++
  assert.equal(presses, 1)
})
test('a stroke counts for the pad it is on or beside, and for the one that is asked for between two', () => {
  for (const part of TRACE_ORDER) { const p = DEFAULT_RIG.parts[part]; assert.equal(padStruck(DEFAULT_RIG, [p.x + 0.05, p.y - 0.03, p.z - 0.05]), part) }
  const a = DEFAULT_RIG.parts['tom-1'], b = DEFAULT_RIG.parts['tom-2'], between: Vec3 = [(a.x + b.x) / 2, 0.8, (a.z + b.z) / 2]
  assert.equal(padStruck(DEFAULT_RIG, between, ['tom-1']), 'tom-1')
  assert.equal(padStruck(DEFAULT_RIG, between, ['tom-2']), 'tom-2')
  assert.equal(padStruck(DEFAULT_RIG, [0, 1.6, 0]), undefined)
})

/** A real kit set up a little differently, somewhere else in the room, played by someone whose sticks are seen a few centimetres off. */
function room(seed: number, parts: readonly (typeof TRACE_ORDER)[number][], noise = 0.045) {
  const r = random(seed), wobble = (by: number) => (r() - 0.5) * 2 * by
  let real = DEFAULT_RIG
  for (const part of TRACE_ORDER) { const p = real.parts[part]; real = withPart(real, part, { ...p, x: p.x + wobble(0.07), y: p.y + wobble(0.05), z: p.z + wobble(0.07) }) }
  const turn = wobble(Math.PI), c = Math.cos(turn), s = Math.sin(turn), dx = wobble(2), dz = wobble(2)
  const out = (p: Vec3): Vec3 => [p[0] * c + p[2] * s + dx, p[1], -p[0] * s + p[2] * c + dz]
  const finder = new KitFinder()
  for (let hit = 0; hit < 6; hit++) for (const part of parts) { const p = real.parts[part]; finder.add(out([p.x + wobble(noise), p.y + wobble(0.025), p.z + wobble(noise)])) }
  return { finder, real, out, seat: out([wobble(0.12), 1.25, wobble(0.12)]) }
}
test('playing round a real kit finds every pad and names it, whichever way it faces', () => {
  let sure = 0
  for (let seed = 1; seed <= 40; seed++) {
    const { finder, real, out, seat } = room(seed, TRACE_ORDER)
    assert.equal(finder.found.length, 7, 'seed ' + seed)
    const named = namePlaces(DEFAULT_RIG, finder.found, seat)!
    for (const part of TRACE_ORDER) { const p = real.parts[part], q = out([p.x, p.y, p.z]), at = named.touches[part]!; assert.ok(Math.hypot(at[0] - q[0], at[2] - q[2]) < 0.07, 'seed ' + seed + ' ' + part) }
    if (named.sure) sure++
    const placed = placeKit(DEFAULT_RIG, finder.found, seat, false)!
    assert.equal(placed.kept, false)
  }
  assert.ok(sure >= 38, sure + ' of 40')
})
test('a kit traced before is found again from a few of its pads and keeps its own layout', () => {
  let right = 0, wrong = 0
  for (let seed = 1; seed <= 40; seed++) {
    const { finder, real, out, seat } = room(seed, ['snare', 'tom-1', 'tom-3', 'hat'])
    const placed = placeKit(real, finder.found, seat, true)
    if (!placed?.sure) continue
    const p = real.parts.snare, there = out([p.x, p.y, p.z]), c = Math.cos(placed.move.turn), s = Math.sin(placed.move.turn)
    const x = there[0] * c + there[2] * s + placed.move.dx, z = -there[0] * s + there[2] * c + placed.move.dz
    if (Math.hypot(x - p.x, z - p.z) < 0.08) { right++; if (placed.kept) assert.equal(placed.rig, real) } else wrong++
  }
  assert.ok(right >= 32 && wrong === 0, right + ' right, ' + wrong + ' wrong')
})
test('pads that say their own names over a cable are named by it, and stray strokes are left out', () => {
  const { finder, seat } = room(5, ['snare', 'tom-2', 'ride'])
  finder.add([9, 1, 9])
  assert.equal(finder.places.length, 4)
  assert.equal(finder.found.length, 3)
  const named = new KitFinder()
  for (let i = 0; i < 3; i++) for (const part of ['tom-1', 'tom-2', 'snare'] as const) named.add([DEFAULT_RIG.parts[part].x, 0.8, DEFAULT_RIG.parts[part].z], part)
  assert.deepEqual(Object.keys(namePlaces(DEFAULT_RIG, named.found, [0, 1.2, 0])!.touches).sort(), ['snare', 'tom-1', 'tom-2'])
  assert.equal(namePlaces(DEFAULT_RIG, finder.found.slice(0, 2), seat), undefined)
})
test('fingertips resting on both ends of the keyboard measure it, moving ones do not', () => {
  const ends = new RestingEnds()
  let done: [Vec3, Vec3] | undefined
  for (let t = 0; t < 1000; t += 14) assert.equal(ends.feed(t, [0, 0.75, 0], [1.198, 0.75, t / 5000]), undefined)
  for (let t = 1000; t < 2600; t += 14) done ??= ends.feed(t, [0, 0.75, 0], [1.198, 0.751, 0.2])
  assert.ok(done)
  for (let t = 0; t < 3000; t += 14) assert.equal(ends.feed(t, [0, 0.75, 0], [0.4, 0.75, 0]), undefined)
})
