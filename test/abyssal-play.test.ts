import assert from 'node:assert/strict'
import test from 'node:test'
import { DRUMMER, DRUMS, MY_RING, SEAHORSES, SQUAD, SQUID, SeaPlay, WORMS, fanWorms, garlands, meadows } from '../packages/abyssal/play.ts'
import type { Hand, Kind } from '../packages/abyssal/play.ts'
import { drum, garland, seahorse, squid, tuft, worm } from '../packages/abyssal/playShapes.ts'
import { GIANTS, SMALL, clearance } from '../packages/abyssal/life.ts'
import { ARRIVAL, PILLARS, POSTS, SEATS, ground } from '../packages/abyssal/plan.ts'
import type { Vec3 } from '../packages/abyssal/plan.ts'

const QUIET = { harmony: new Float32Array(12), active: 0 }, FAR: Vec3 = [0, 60, 0]
const harmony = new Float32Array(12); harmony.set([1, 0, 0, 0, 0.8, 0, 0, 0.9]); const SONG = { harmony, active: 1 }
type Told = { kind: Kind; id: number; note: number; high: number; at: Vec3 }
const sea = (sound = QUIET) => { const play = new SeaPlay(), told: Told[] = []; play.onPlay = (kind, id, at, note, _hard, high) => { told.push({ kind, id, note, high, at }) }; play.step(16, 0, FAR, [], sound, 0); return { play, told } }
const toward = (from: Vec3, to: readonly number[]) => { const d = to.map((v, i) => v - from[i]!), long = Math.hypot(...d); return d.map(v => v / long) }

test('nearly everything that somebody points at answers', () => {
  const { play, told } = sea(), eyes: Vec3 = [0, 1.65, -3.4]
  const wants: [Kind, number, readonly number[], Vec3?][] = [
    ['drum', 2, DRUMS[2]!.at, [-5, 1.6, -1]], ['pillar', 0, [PILLARS[0]!.at[0], 3, PILLARS[0]!.at[2]]], ['pipe', 5, [30, 8, 14], [15, 9, 10]], ['jelly', 0, play.jelly(0, 0).at, [-10, 12, 20]],
    ['manta', 0, [], undefined], ['squid', 0, play.squid(0, 0).at, [0, 10, 0]], ['seahorse', 0, play.seahorse(0, 0).at], ['worms', 0, []],
  ]
  for (const [kind, id, at, from = eyes] of wants) {
    if (kind === 'manta') { play.strike({ kind, id, at: [0, 12, 0] }); play.step(400, 0.4, FAR, [], QUIET, 0); play.step(400, 0.8, FAR, [], QUIET, 0); assert.ok(play.looping(0) > 0); continue }
    if (kind === 'worms') { const w = play.worms[0]!, eye: Vec3 = [w.at[0] * 0.88, w.at[1] + 1.5, w.at[2] * 0.88]; assert.equal(play.find(eye, toward(eye, [w.at[0], w.at[1] + w.size * 0.7, w.at[2]]))!.kind, 'worms'); continue }
    const found = play.find(from, toward(from, at)); assert.ok(found, kind); assert.equal(found.kind, kind)
    if (['drum', 'pillar', 'seahorse'].includes(kind)) assert.equal(found.id, id, kind)
    play.strike(found); assert.equal(told.at(-1)!.kind, kind)
  }
  assert.equal(play.find(eyes, toward(eyes, [0, 1.65, -30])), null, 'nothing stands in the way in')
})

test('five drums within reach of somebody who stands between them, and no wrong note on them', () => {
  const [x, z] = DRUMMER.at
  for (const d of DRUMS) { assert.ok(Math.abs(Math.hypot(d.at[0] - x, d.at[2] - z) - 0.78) < 0.01); assert.ok(d.at[1] > 0.6 && d.at[1] < 1.05) }
  DRUMS.forEach((a, i) => DRUMS.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) > a.radius + b.radius, 'one hand, one drum')))
  for (const { at } of SEATS) assert.ok(DRUMS.every(d => Math.hypot(d.at[0] - at[0], d.at[2] - at[2]) > 1.2))
  for (const p of POSTS) assert.ok(DRUMS.every(d => Math.hypot(d.at[0] - p.at[0], d.at[2] - p.at[1]) > d.radius + 0.1))
  const { play, told } = sea(SONG), hand = (side: string, at: Vec3): Hand => ({ side, at })
  for (const d of DRUMS) { assert.deepEqual(play.touch([hand('left', [d.at[0], d.at[1] + 0.02, d.at[2]])]), ['left']); assert.deepEqual(play.touch([hand('left', [d.at[0], d.at[1], d.at[2]])]), [], 'once for each blow'); play.touch([hand('left', [x, 2, z])]) }
  assert.equal(told.length, 5); assert.ok(told.every(t => [0, 4, 7].includes(t.note)), 'all of them in the chord')
  // And a ring runs out from it over the floor.
  play.step(80, 1, FAR, [], SONG, 0); const lit = play.ringLit(); assert.ok(lit > 0.5); for (let t = 0; t < MY_RING.life; t += 0.05) play.step(50, 1 + t, FAR, [], SONG, 0); assert.equal(play.ringLit(), 0)
})

test('the pillars are the twelve notes, by hand as well', () => {
  const { play, told } = sea()
  for (const p of PILLARS) { play.touch([{ side: 'right', at: [p.at[0] * 0.95, 1.4, p.at[2] * 0.95] }]); play.touch([]) }
  assert.deepEqual(told.map(t => t.note), Array.from({ length: 12 }, (_, i) => i)); assert.ok(told.every(t => t.kind === 'pillar'))
})

test('a bed of fan worms closes before a hand, each on a note of the song, and opens again', () => {
  const { play, told } = sea(SONG), bed = play.worms[4]!
  assert.equal(play.open(bed), 1)
  let felt = 0; for (let i = 0; i < 60; i++) { const k = i / 60 * 1.4 - 0.7; felt += play.step(16, i / 60, FAR, [{ side: 'right', at: [bed.at[0] + k, bed.at[1] + 0.35, bed.at[2]] }], SONG, 0).length }
  assert.ok(felt > 0 && told.length > 0); assert.ok(told.length <= 60 * 0.016 / 0.07 + 1, 'a run of notes, not a rattle'); assert.ok(told.every(t => [0, 4, 7].includes(t.note)))
  play.step(16, 2, FAR, [{ side: 'right', at: [bed.at[0], bed.at[1] + 0.3, bed.at[2]] }], SONG, 0); assert.ok(play.open(bed) < 0.1)
  play.step(16, 3, FAR, [], SONG, 0); assert.equal(play.open(bed), 1)
  // Pointed at, it closes from there outward and opens behind.
  play.strike({ kind: 'worms', id: 4, at: bed.at }); for (let i = 0; i < 40; i++) play.step(16, 4, FAR, [], SONG, 0); assert.ok(play.open(bed) < 0.2)
  for (let i = 0; i < 160; i++) play.step(16, 5, FAR, [], SONG, 0); assert.equal(play.open(bed), 1)
})

test('what lives there keeps clear of the ground, and comes back', () => {
  assert.ok(clearance(SQUAD) > 2)
  const { play } = sea(), before = Array.from({ length: SQUID }, (_, i) => play.squid(i, 3).at)
  play.strike({ kind: 'squid', id: 0, at: before[0]! }); for (let i = 0; i < 90; i++) play.step(16, 3, FAR, [], QUIET, 0)
  const off = before.map((at, i) => Math.hypot(...play.squid(i, 3).at.map((v, k) => v - at[k]!))); assert.ok(off.every(d => d > 2), 'off in all directions: ' + off)
  for (let i = 0; i < 400; i++) play.step(16, 3, FAR, [], QUIET, 0); before.forEach((at, i) => assert.ok(Math.hypot(...play.squid(i, 3).at.map((v, k) => v - at[k]!)) < 0.01))
  for (let t = 0; t < 70; t += 3) for (let i = 0; i < SEAHORSES.length; i++) { const { at } = play.seahorse(i, t, t * 2, 1); assert.ok(at[1] > ground(at[0], at[2]) + 0.4 && at[1] < ground(at[0], at[2]) + 11) }
  play.strike({ kind: 'seahorse', id: 1, at: [0, 0, 0] }); play.step(100, 3, FAR, [], QUIET, 0); assert.ok(play.spin(1) > 0)
  play.strike({ kind: 'jelly', id: GIANTS.length + 3, at: [0, 0, 0] }); assert.equal(play.jellies[GIANTS.length + 3], 1); assert.equal(play.jellies.length, GIANTS.length + SMALL.length)
})

test('the beds and meadows are the same every time, stand on the ground, and leave room to be', () => {
  const worms = fanWorms(), grass = meadows(); assert.equal(worms.length, WORMS); assert.deepEqual(fanWorms(), worms); assert.deepEqual(meadows(), grass); assert.ok(grass.length > 500 && garlands().length >= 48)
  for (const { at } of [...worms, ...grass]) { assert.ok(Math.abs(at[1] - ground(at[0], at[2])) < 0.1); for (const s of [...SEATS.map(s => s.at), ARRIVAL.feet]) assert.ok(Math.hypot(at[0] - s[0], at[2] - s[2]) > 0.9); assert.ok(Math.hypot(at[0] + 2.8, at[2] + 25.1) > 1.8, 'clear of the guide board') }
  for (const s of [squid(), seahorse(), drum(4), worm(), garland(), tuft()]) { for (const list of [s.positions, s.normals, s.colors, s.own]) assert.ok(list.every(Number.isFinite)); assert.ok(s.indices.every(i => i < s.positions.length / 3)) }
})
