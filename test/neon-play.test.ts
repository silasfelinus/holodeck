// What there is to play with in Neon Neko Underground, and one thing on the roof for each part of
// the music (Conductor resonance-worlds t-030).
import assert from 'node:assert/strict'
import test from 'node:test'
import { airship, beatMachine, cannons, drones, edge, lanterns, masts, pawDrum, signs, trees, vines } from '../packages/neon/garden.ts'
import { BALLS, BEATS, BIKE, ClubPlay, PLAY_EFFECTS, PLAYS_ON, ROWS, bikeAt, bikeLit, ringFar, ringLit } from '../packages/neon/play.ts'
import type { Answer, What } from '../packages/neon/play.ts'
import { BASKET, BEANS, BOARDS, CANNONS, CANNON_HIGH, CLUB_SCREENS, DECKS, DRONES, GRID, LANES, LANTERNS, LUCKY, PADS, PAW, PODIUMS, RAIL, RAIN_SIGN, ROOF, ROUND, SIGNS, SPEAKERS, TILES, TREES, WALL, droneAt, onPaw, padAt, placed, railPoint, shipAt } from '../packages/neon/plan.ts'
import type { Shape, Vec3 } from '../packages/neon/blob.ts'
import { EffectRack, FULL_PROFILE, SILENCE, SKY_STYLES } from '../packages/resonance/index.ts'
import type { EffectProfile, Resonance } from '../packages/resonance/index.ts'

const FRAME = 1000 / 60
class Roof {
  readonly rack = new EffectRack(); readonly play = new ClubPlay(); profile: EffectProfile = FULL_PROFILE; t = 0; readonly heard: (Answer & { side: string | null })[] = []
  constructor() { this.play.mount(this.rack); this.play.onAnswer = (a, side) => { this.heard.push({ ...a, side }) } }
  go(seconds: number, sound: Partial<Resonance> = {}, beats: ((t: number) => number) | null = null, notes: number[] = []) {
    for (let i = 0; i < Math.round(seconds * 60); i++) { this.t += 1 / 60; this.rack.update({ ...SILENCE, ...sound, events: i ? [] : sound.events ?? [] }, this.profile, FRAME); this.play.step(FRAME, beats ? beats(this.t) : null, notes) }
    return this
  }
  /** From somewhere on the floor, straight at a place. */
  at(from: Vec3, to: Vec3) { const d = to.map((v, i) => v - from[i]!) as Vec3, l = Math.hypot(...d); return this.play.find(from, d.map(v => v / l) as Vec3) }
  /** A hand that comes from `from` to `to`, stays, and goes back. */
  hand(from: Vec3, to: Vec3, frames = 8, side = 'right') { const did: string[] = []; for (const [a, b] of [[from, to], [to, from]] as const) for (let i = 0; i <= frames; i++) did.push(...this.play.touch([{ side, at: a.map((v, k) => v + (b[k]! - v) * i / frames) as Vec3 }], 1 / 60)); this.play.touch([], 1 / 60); return did.length }
}
const count = (r: Roof, kind: Answer['kind']) => r.heard.filter(a => a.kind === kind).length
const LOUD: Partial<Resonance> = { active: 1, calm: 0, intensity: 0.8, energy: 0.8, beatSure: 0.9 }

test('kick, snare, cymbals, chord, melody and a drop each move something that none of the others does', () => {
  const does = (sound: Partial<Resonance>) => { const r = new Roof(); r.go(0.12, { active: 1, ...sound }); const { now, went, signs: lit } = r.play; r.go(0.2, { active: 1, ...sound, events: [] }); return { ring: went.ring ?? 0, bike: went.bike ?? 0, fog: went.fog ?? 0, confetti: went.confetti ?? 0, jump: now.jump, glint: now.glint, garden: now.garden, sign: Math.max(...lit) } }
  const kick = does({ hitLow: 1, low: 0.8, events: ['hit-low'] }), snare = does({ hitMid: 1, events: ['hit-mid'] }), hat = does({ hitHigh: 1, treble: 0.7, events: ['hit-high'] }), tune = does({ noteSure: 0.9, note: 4, events: ['note'] }), chord = does({ mid: 0.8, energy: 0.6 }), drop = does({ intensity: 1, events: ['drop'] })
  assert.equal(kick.ring, 1); for (const other of [snare, hat, tune, chord, drop]) assert.equal(other.ring, 0)
  assert.ok(snare.jump > 0.4 && snare.sign > 0.6); for (const other of [kick, hat, tune, drop]) assert.ok(other.jump < 0.05 && other.sign < 0.5)
  assert.ok(hat.glint > 0.6); for (const other of [kick, snare, tune, chord]) assert.ok(other.glint < 0.2)
  assert.equal(tune.bike, 1); for (const other of [kick, snare, hat, chord, drop]) assert.equal(other.bike, 0)
  assert.ok(chord.garden > snare.garden + 0.1); assert.equal(drop.fog, CANNONS.length); assert.equal(drop.confetti, 1)
  const r = new Roof(); r.go(0.1, { ...LOUD, events: ['section'] }); const was = r.play.picture; r.go(0.1, { ...LOUD, events: ['section'] }); assert.ok(r.play.picture > was, 'another part of the song has another picture')
})
test('a ring goes out over the whole roof and dies away; bikes ride the rail all the way round', () => {
  assert.ok(ringFar(0) < 1.5 && ringFar(1) > 12); assert.equal(ringLit({ age: 9, much: 1 }), 0); for (let a = 0; a < 1.6; a += 0.1) assert.ok(ringFar(a + 0.1) > ringFar(a))
  for (let s = 0; s < RAIL; s += 0.5) { const a = railPoint(s), b = railPoint(s + 0.5); assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) <= 0.501); assert.ok(Math.abs(Math.abs(a[0]) - ROOF.x) < 0.001 || a[2] === ROOF.front || a[2] === ROOF.back) }
  assert.deepEqual(railPoint(0), railPoint(RAIL)); for (const way of [1, -1]) assert.ok(bikeAt({ from: 2, way, age: 5 }) >= 0 && bikeAt({ from: 2, way, age: 5 }) < RAIL); assert.equal(bikeLit({ age: BIKE, much: 1 }), 0)
})
test('everything answers a ray from the floor, with a note that fits the song', () => {
  const r = new Roof(), harmony = SILENCE.harmony.map((_, i) => [0, 4, 7].includes(i) ? 1 : 0); r.go(0.3, { ...LOUD, harmony })
  const from: Vec3 = [0, 1.65, -5], all: [What, number, Vec3][] = [
    ...SIGNS.map((s, i) => ['sign', i, s.at] as [What, number, Vec3]), ...LANTERNS.map((l, i) => ['lantern', i, [l.at[0], l.at[1] - 0.3, l.at[2]]] as [What, number, Vec3]),
    ...CANNONS.map((c, i) => ['cannon', i, [c[0], CANNON_HIGH - 0.12, c[2]]] as [What, number, Vec3]), ['pad', 0, placed(GRID.at, GRID.yaw, padAt(0))], ['pad', 39, placed(GRID.at, GRID.yaw, padAt(39))], ['ear', 0, placed(GRID.at, GRID.yaw, padAt(40))], ['ear', 1, placed(GRID.at, GRID.yaw, padAt(41))],
  ]
  for (const [what, index, at] of all) { const aim = r.at(from, at); assert.ok(aim, what + ' ' + index + ' is not found'); if (what !== 'lantern' && what !== 'sign') assert.deepEqual([aim.what, aim.index], [what, index]) }
  BEANS.forEach((b, i) => { const aim = r.at([-6.6, 1.65, 0.95], placed(PAW.at, PAW.yaw, onPaw(b.u, b.v))); assert.deepEqual([aim?.what, aim?.index], ['bean', i]) })
  TREES.forEach((t, i) => { const aim = r.at([t.at[0] * 0.4, 1.65, t.at[2] - Math.sign(t.at[2]) * 2], [t.at[0], t.crown, t.at[2]]); assert.equal(aim?.what, 'tree'); assert.equal(aim!.index, i) })
  for (let i = 0; i < DRONES; i++) { const { at } = r.play.drone(i); assert.equal(r.at([at[0], 1.65, at[2] - 1], at)?.what, 'drone') }
  assert.equal(r.at(from, shipAt(r.play.ownTime).at)?.what, 'ship')
  for (const [what, index, at] of [...all, ['bean', 1, onPaw(0, 0)], ['tree', 2, TREES[2]!.at], ['drone', 1, [0, 3, 0]], ['ship', 0, [0, 20, 30]]] as [What, number, Vec3][]) r.play.press({ what, index, at, far: 1 }, 'left')
  for (const kind of ['sign', 'lantern', 'cannon', 'pad', 'ear', 'bean', 'tree', 'drone', 'ship'] as const) assert.ok(count(r, kind) > 0, kind)
  for (const a of r.heard) { assert.equal(a.side, 'left'); if ('note' in a && a.kind !== 'pad') assert.ok([0, 4, 7].includes(a.note % 12), a.kind + ' plays ' + a.note) }
})
test('hands: a pad is pushed in once a touch, a bean struck and not lifted through, a button pressed, blossom brushed', () => {
  const r = new Roof(); r.go(0.1); const out = (at: Vec3, by: Vec3): Vec3 => at.map((v, i) => v + by[i]!) as Vec3
  const pad = placed(GRID.at, GRID.yaw, padAt(19)), before = r.play.pads[19]!; assert.equal(r.hand(out(pad, [-0.3, 0, 0]), pad), 1); assert.equal(r.play.pads[19], 1 - before); assert.equal(count(r, 'pad'), 1)
  const bean = placed(PAW.at, PAW.yaw, onPaw(BEANS[0]!.u, BEANS[0]!.v)); r.hand(out(bean, [0, 0.35, 0]), bean); assert.equal(count(r, 'bean'), 1); assert.equal(r.play.went.bean, 1)
  r.hand(out(bean, [0, -0.35, 0]), out(bean, [0, 0.01, 0])); assert.equal(count(r, 'bean'), 1, 'not from below')
  const top: Vec3 = [CANNONS[0]![0], CANNON_HIGH, CANNONS[0]![2]]; r.hand(out(top, [0, 0.4, 0]), top); assert.equal(count(r, 'cannon'), 1); assert.ok(r.play.cannons[0]! < 1)
  const t = TREES[0]!; r.hand([t.at[0] + 2, t.crown - 0.6, t.at[2]], [t.at[0] + 0.5, t.crown - 0.6, t.at[2]]); assert.equal(count(r, 'tree'), 1); assert.ok(r.play.went.petals)
  // A hand that is suddenly somewhere else, as when it was lost for a moment, has touched nothing.
  r.play.touch([{ side: 'left', at: [0, 1, 0] }], 1 / 60); const heard = r.heard.length; r.play.touch([{ side: 'left', at: pad }], 1 / 60); assert.equal(r.heard.length, heard)
})
test('the beat machine plays eighths in time with the song, loops what is down, and stops by itself', () => {
  const r = new Roof(); r.go(0.5, LOUD, t => t * 2); assert.equal(r.heard.length, 0, 'silent until somebody touches it')
  r.play.press({ what: 'ear', index: 1, at: [0, 0, 0], far: 1 }); r.heard.length = 0; r.go(4, LOUD, t => t * 2)
  const beat = BEATS[1]!, wanted = beat.join('').split('').filter(c => c === 'x').length, steps = r.heard.filter(a => a.kind === 'step'); assert.ok(Math.abs(steps.length - 2 * wanted) <= 5, steps.length + ' of ' + 2 * wanted)
  assert.deepEqual(new Set(steps.map(s => s.kind === 'step' && s.row)), new Set(ROWS)); assert.ok(beat.every(row => row.length === GRID.steps) && BEATS.every(b => b.length === ROWS.length))
  r.play.press({ what: 'ear', index: 0, at: [0, 0, 0], far: 1 }); r.heard.length = 0; r.go(3, LOUD, t => t * 2); assert.equal(count(r, 'step'), 0, 'cleared')
  r.play.press({ what: 'pad', index: 3, at: [0, 0, 0], far: 1 }); r.heard.length = 0; r.go(4, {}); assert.ok(count(r, 'step') >= 1 && count(r, 'step') <= 2, 'also with no music')
  r.go(PLAYS_ON); r.heard.length = 0; r.go(5); assert.equal(count(r, 'step'), 0, 'nobody touched it for a while')
})
test('the cloud makes it rain for a while, the other signs go out and come on, the glass has its tiles', () => {
  const r = new Roof(); r.play.press({ what: 'sign', index: RAIN_SIGN, at: SIGNS[RAIN_SIGN]!.at, far: 1 }); r.go(6); assert.ok(r.play.wet > 0.95); r.play.press({ what: 'sign', index: RAIN_SIGN, at: SIGNS[RAIN_SIGN]!.at, far: 1 }); r.go(9); assert.ok(r.play.wet < 0.05); assert.equal(r.play.signOn[RAIN_SIGN], 1)
  const other = (RAIN_SIGN + 1) % SIGNS.length; r.play.press({ what: 'sign', index: other, at: [0, 0, 0], far: 1 }); r.go(2); assert.ok(r.play.signs[other]! < 0.1); r.play.press({ what: 'sign', index: other, at: [0, 0, 0], far: 1 }); r.go(2); assert.ok(r.play.signs[other]! > 0.3)
  const down = (x: number, z: number) => { const d: Vec3 = [x, -1.6, z + 5], l = Math.hypot(...d); return r.play.tile([0, 1.6, -5], d.map(v => v / l) as Vec3) }
  assert.ok(down(1, 0)); assert.equal(down(TILES.half + 1, 0), null); assert.equal(r.play.tile([0, 1.6, -5], [0, 1, 0]), null); assert.equal(count(r, 'tile'), 1)
})
test('reduced flashing keeps rings, fog and confetti away and signs from flaring; nothing goes on after leaving', () => {
  const soft = new Roof(); soft.profile = { ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, soft: true } }
  for (let i = 0; i < 40; i++) soft.go(0.25, { ...LOUD, hitLow: 1, hitMid: 1, hitHigh: 1, low: 1, treble: 1, events: ['hit-low', 'hit-mid', 'hit-high', 'drop', 'section'] })
  for (const what of ['ring', 'fog', 'confetti']) assert.equal(soft.play.went[what] ?? 0, 0, what); assert.ok(soft.play.now.jump <= 0.45 && soft.play.now.glint <= 0.45)
  // A sign never goes up and down more than three times in a second, however hard the snare is hit.
  const hard = new Roof(), kept: number[][] = []; for (let i = 0; i < 80; i++) { hard.go(0.125, { ...LOUD, hitMid: 1, events: ['hit-mid'] }); kept.push(Array.from(hard.play.signs)) }
  for (let s = 0; s < SIGNS.length; s++) { let ups = 0; for (let i = 41; i < 80; i++) if (kept[i]![s]! - kept[i - 1]![s]! > 0.1) ups++; assert.ok(ups / 4.9 < 3, SIGNS[s]!.picture) }
  assert.equal(hard.rack.list().length, PLAY_EFFECTS.length); hard.play.leave(); assert.equal(hard.rack.list().length, 0); assert.equal(hard.play.now.kick, 0); assert.equal(hard.play.runs, 0)
})
test('nothing new stands in the way: in, to the booth, before the screens, round the floor', () => {
  const things: { name: string; at: Vec3; r: number }[] = [{ name: 'beat machine', at: GRID.at, r: 1.3 }, { name: 'paw drum', at: PAW.at, r: 0.7 }, ...CANNONS.map((at, i) => ({ name: 'cannon ' + i, at, r: 0.2 })), ...TREES.map((t, i) => ({ name: 'tree ' + i, at: t.at, r: 0.6 }))]
  const clear: { name: string; at: readonly number[]; r: number }[] = [{ name: 'the way in', at: [0, 0, -11], r: 1.6 }, { name: 'the decks', at: DECKS.at, r: 1.9 }, { name: 'the lucky cat', at: LUCKY.at, r: 1.2 }, { name: 'the basket', at: BASKET, r: 0.6 }, ...PODIUMS.map((p, i) => ({ name: 'podium ' + i, at: p.at, r: p.radius })), ...SPEAKERS.map((s, i) => ({ name: 'speaker ' + i, at: s, r: 0.5 })), ...CLUB_SCREENS.spots.map(s => ({ name: 'the place before ' + s.id, at: s.eyes, r: 1.2 }))]
  for (const t of things) { assert.ok(Math.abs(t.at[0]) < ROOF.x && t.at[2] > ROOF.back && t.at[2] < ROOF.front, t.name + ' is on the roof'); for (const c of clear) assert.ok(Math.hypot(t.at[0] - c.at[0]!, t.at[2] - c.at[2]!) > t.r + c.r, t.name + ' stands in ' + c.name) }
  // The glass stays free, and what hangs or flies does so over everybody's head and never before a film.
  for (const t of things) assert.ok(Math.abs(t.at[0]) > TILES.half || t.at[2] < TILES.from || t.at[2] > TILES.to, t.name)
  for (const l of LANTERNS) assert.ok(l.at[1] - 0.6 > 2.6); for (let i = 0; i < DRONES; i++) for (let t = 0; t < 60; t++) assert.ok(droneAt(i, t).at[1] > 2.7)
  assert.ok(BALLS.high[0] + BALLS.size[0] > 0.8 && WALL.z > 8); for (const lane of LANES) assert.ok(Math.abs(lane.at) > (lane.along === 'x' ? ROOF.front : ROOF.x) + 2, 'traffic keeps off the roof'); for (const b of BOARDS) assert.ok(Math.abs(b.at[0]) > ROOF.x || b.at[2] < ROOF.back)
  for (const p of [GRID.at, PAW.at, ...CANNONS]) assert.ok(ROUND.some(([x, z]) => Math.hypot(x - p[0], z - p[2]) < 0.01), 'the small cat walks round it')
})
test('it says what it costs, and all of it with the sky and the balls stays within a Quest 2', () => {
  const size = (s: Shape) => { for (const v of s.positions as number[]) if (!Number.isFinite(v)) assert.fail('not a number'); return s.indices.length / 3 }, say = (id: string) => PLAY_EFFECTS.find(e => e.id === id)!.cost.triangles
  const made = { 'neon-kick': size(beatMachine()) + size(pawDrum()) + size(cannons()), 'neon-snare': size(signs()) + size(lanterns()), 'neon-hats': size(drones()), 'neon-garden': size(trees(TREES.map((_, i) => i))) + [0, 1, 2, 3].reduce((n, i) => n + size(edge(i as 0)), 0) + size(vines()), 'neon-boards': size(airship()) + size(masts()) + BOARDS.length * 2 }
  for (const [id, triangles] of Object.entries(made)) assert.ok(triangles <= say(id) && triangles > say(id) * 0.8, `${id}: ${triangles} of ${say(id)}`)
  const all = PLAY_EFFECTS.reduce((n, e) => ({ draws: n.draws + e.cost.draws, triangles: n.triangles + e.cost.triangles }), { draws: 0, triangles: 0 }); assert.ok(all.draws <= 24 && all.triangles <= 48_000, JSON.stringify(all)); assert.ok(SKY_STYLES.neon)
  assert.equal(PADS, 40)
})
