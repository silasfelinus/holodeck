// The Faerie Frequency without a renderer (Conductor resonance-worlds t-016, t-017): where
// everything stands, what the music does to it, what hands do, the three rare events and the
// booth. What it looks like still needs eyes, and a headset.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boothControls, boothStill } from '../packages/faerie/booth.ts'
import { CLOUDS, CLOUD_SPECKS, GLEN_EFFECTS } from '../packages/faerie/effects.ts'
import { AT_HOME, GlenHands, LEAP, PLANTED, aimAt, groundAt, tuning } from '../packages/faerie/hands.ts'
import type { GlenBody } from '../packages/faerie/hands.ts'
import { GlenHearing, KICK_LIFE } from '../packages/faerie/hearing.ts'
import { FAIRIES, FIGURES, FOLK, FOLK_LASTS, LIGHTS, capTop, fairyAt, fairyHome, folkAt, gatherAt, mothAt } from '../packages/faerie/life.ts'
import { ARCH, BOOTH, BUSHES, CAPS, CROWNS, DAISIES, DOORS, DRUMS, EDGE, EMBERS, FERNS, FLOWERS, FROGS, GLEN, GRASS, HARP, LANTERNS, LEAVES, OAK, POOL, SEATS, SHRUBS, SPIRES, STONES, TOADSTOOLS, TREES, VINES, WOOD_GATE, drumTop, ground, harpString, leaves, noise, plantable, taken } from '../packages/faerie/plan.ts'
import type { Vec3 } from '../packages/faerie/plan.ts'
import { daisy, door, frog, harp, shrub, spire, vine } from '../packages/faerie/lush.ts'
import { acornFolk, bellflower, clump, crown, eye, fern, floor, flyer, oak, things, toadstool, trail, tree, tuft, water } from '../packages/faerie/shapes.ts'
import type { Shape } from '../packages/faerie/shapes.ts'
import { FAIRY_GATHERING, GLEN_WONDERS, GROVE_WAKES, GlenWonders, LANTERN_MIGRATION } from '../packages/faerie/wonders.ts'
import { FLOOR } from '../packages/choreography/index.ts'
import { EffectRack, FAERIE, FULL_PROFILE, PRESETS, SILENCE, controlsOf, offersPreset } from '../packages/resonance/index.ts'
import type { MusicEvent, Resonance } from '../packages/resonance/index.ts'

const far = (a: Vec3, b: Vec3) => Math.hypot(...a.map((v, i) => v - b[i]!)), triangles = (s: Shape) => s.indices.length / 3
const chord = (...notes: number[]) => Float32Array.from({ length: 12 }, (_, i) => notes.includes(i) ? 1 : 0)
const loud = (beats: number, more: Partial<Resonance> = {}): Resonance => ({ ...SILENCE, active: 1, calm: 0, mid: 0.7, treble: 0.6, low: 0.7, bass: 0.7, sub: 0.6, intensity: 0.7, energy: 0.6, bpm: 120, beatSure: 0.9, beatPhase: beats % 1, beatCount: Math.floor(beats), chroma: chord(0, 4, 7), harmony: chord(0, 4, 7), note: 4, noteSure: 0.9, ...more })
/** Plays `seconds` of something, 60 frames a second. */
function play(rack: EffectRack, seconds: number, sound: (t: number, frame: number) => Resonance, profile = FULL_PROFILE, each: () => void = () => {}) { for (let f = 0; f < seconds * 60; f++) { rack.update(sound(f / 60, f), profile, 1000 / 60); each() } }
const every = (seconds: number, frame: number, ...events: MusicEvent[]) => frame % Math.round(seconds * 60) === 0 ? events : []

test('there is a way in, a way out and nothing in the way', () => {
  assert.ok(!leaves(GLEN.arrival[0], GLEN.arrival[2]) && !leaves(...([GLEN.altar[0], GLEN.altar[2]] as const)), 'whoever comes in is in')
  assert.ok(leaves(0, ARCH.at[2] - 1) && leaves(0, EDGE + 1) && leaves(EDGE + 1, 0) && !leaves(5, ARCH.at[2] - 1), 'out by the arch, or off between the trees')
  assert.ok(EDGE < GLEN.radius, 'and both before the zone ends')
  assert.ok(WOOD_GATE.at.every(Number.isFinite))
  for (let t = 0; t <= 1; t += 0.05) { const z = GLEN.arrival[2] + t * (GLEN.altar[2] - 1.6 - GLEN.arrival[2]); for (const tr of TREES) assert.ok(Math.hypot(tr.at[0], tr.at[2] - z) > 2); assert.ok(Math.abs(ground(0, z)) < 0.01, 'level') }
  for (const s of SEATS) { assert.ok(!leaves(s.at[0], s.at[2]), s.id); for (const t of TREES) assert.ok(Math.hypot(t.at[0] - s.at[0], t.at[2] - s.at[2]) > 1.6, s.id) }
  assert.deepEqual(CAPS.map(c => c.note), Array.from({ length: 12 }, (_, i) => i), 'a trail of twelve, C first')
  for (const [i, c] of CAPS.entries()) if (i) { const d = far(c.at, CAPS[i - 1]!.at); assert.ok(d > 0.4 && d < 1.8, 'a hand goes from one to the next: ' + d) }
  assert.equal(new Set(LANTERNS.map(l => l.note)).size, 12); assert.equal(new Set(FLOWERS.map(f => f.note)).size, 12)
  assert.ok(noise(3.2, 1.1) >= 0 && noise(3.2, 1.1) <= 1 && STONES.length > 20)
})

test('it is made in code, whole, and light enough for a Quest 2', () => {
  const near = TREES.filter(t => !t.far).length, parts: Record<string, [Shape, number]> = {
    floor: [floor(), 1], things: [things(), 1], trail: [trail(), 1], oak: [oak(), 1], eyes: [eye(), 2], water: [water(), 1], trees: [tree(), near], farTrees: [tree(true), TREES.length - near], leaves: [clump(), LEAVES.length], bushes: [clump(56, 11), BUSHES.length],
    grass: [tuft(), GRASS.length], ferns: [fern(), FERNS.length], flowers: [bellflower(), FLOWERS.length], fairies: [flyer('fairy'), FAIRIES], moths: [flyer('moth'), 3], folk: [acornFolk(), FOLK], booth: [boothStill(), 1], desk: [boothControls().shape, 1],
    crowns: [crown(), CROWNS.length], daisies: [daisy(), DAISIES.length], spires: [spire(), SPIRES.length], vines: [vine(), VINES.length], shrubs: [shrub(), SHRUBS.length], harp: [harp(), 1], frogs: [frog(), FROGS.length], doors: [door(), DOORS.length], toadstools: [toadstool(), TOADSTOOLS.length + DRUMS.length], planted: [bellflower(), PLANTED],
  }
  let sum = 0
  for (const [name, [s, many]] of Object.entries(parts)) {
    const n = s.positions.length / 3
    assert.ok(n > 0 && n < 65536 && s.normals.length === n * 3 && s.colors.length === n * 4 && s.own.length === n * 2, name)
    assert.ok(s.indices.every(i => i >= 0 && i < n) && [...s.positions, ...s.normals, ...s.colors, ...s.own].every(Number.isFinite), name)
    sum += triangles(s) * many
  }
  // Both sisters in costume are about 71,000 of the 290,000 that a world may have.
  assert.ok(sum + 2 * (EMBERS.length + HARP.strings) < 219_000, 'with nothing left out for being behind somebody: ' + sum)
  assert.ok(520 + LIGHTS + 160 + CLOUDS * CLOUD_SPECKS < 2300, 'small lights')
  const f = bellflower(); assert.equal(f.opened.length, f.positions.length); assert.ok(f.opened.some((v, i) => Math.abs(v - f.positions[i]!) > 0.02), 'it opens')
})

test('at least twelve things in the glen follow music, each something of its own', () => {
  assert.ok(GLEN_EFFECTS.length >= 12); assert.equal(new Set(GLEN_EFFECTS.map(e => e.id)).size, GLEN_EFFECTS.length); assert.equal(new Set(GLEN_EFFECTS.map(e => e.follows)).size, GLEN_EFFECTS.length)
  const rack = new EffectRack(), glen = new GlenHearing(); glen.mount(rack, () => {})
  assert.equal(rack.list().length, GLEN_EFFECTS.length)
  play(rack, 6, () => SILENCE); assert.ok(glen.now.awake < 0.05 && glen.now.bloom < 0.05 && glen.now.climb < 0.05, 'in silence it keeps its own evening')
  let seen = 0; play(rack, 24, (t, f) => { const notes = [0, 4, 7, 11][Math.floor(t) % 4]!; return loud(t * 2, { note: notes, chroma: chord(notes), build: Math.max(0, (t - 12) / 12), height: 0.5 + 0.4 * Math.sin(t), events: [...every(0.5, f, 'beat', 'hit-low'), ...every(0.7, f, 'hit-mid'), ...every(1, f, 'note'), ...(f === 1430 ? ['crescendo' as const] : []), ...(f === 900 ? ['section' as const] : []), ...(f === 1200 ? ['drop' as const] : [])] }) }, FULL_PROFILE, () => { seen = Math.max(seen, glen.now.wave.lit) })
  for (const what of ['run', 'figure', 'spores', 'wake', 'ripple', 'wave', 'petals', 'kick', 'strand']) assert.ok(glen.went[what]! > 0, what)
  const { now } = glen
  for (const [what, v] of Object.entries({ bloom: now.bloom, ferns: now.ferns, leaves: now.leaves, climb: now.climb, mist: now.mist, runes: now.runes, stones: now.stones, spark: now.spark, wide: now.wide, wave: seen, dance: now.fairies.come, spires: now.spires, trees: now.trees, dew: now.dew, frogs: now.frogs })) assert.ok(v > 0.25, what + ' ' + v)
  glen.leave(); assert.equal(rack.list().length, 0); assert.equal(glen.now.bloom, 0)
})
test('flowers open for the notes that sound, and light runs along the mushrooms by semitones', () => {
  const rack = new EffectRack(), glen = new GlenHearing(); glen.mount(rack, () => {})
  play(rack, 3, (_, f) => loud(0, { chroma: chord(9), harmony: chord(9), note: 2, events: every(1, f, 'note') }))
  assert.ok(glen.blooms[9]! > 0.5 && glen.blooms[3]! < 0.1, [...glen.blooms].join())
  const lit: number[] = [], before = glen.caps.slice()
  play(rack, 1.6, (_, f) => loud(0, { note: 8, events: f === 0 ? ['note'] : [] }), FULL_PROFILE, () => { glen.caps.forEach((v, n) => { if (v > before[n]! + 0.2 && lit.at(-1) !== n) lit.push(n) }); before.set(glen.caps) })
  assert.deepEqual(lit, [3, 4, 5, 6, 7, 8], 'every one on the way')
})

const eyes: Vec3 = [0, 1.65, -8], body = (more: Partial<GlenBody> = {}): GlenBody => ({ eyes, yaw: 0, apart: false, pointsAt: null, hands: [], ...more })
const hand = (at: Vec3, speed = 0.2, sweep = 0) => ({ side: 'right' as const, at, speed, sweep })
test('seven things hands and bodies do in the glen', () => {
  const glen = new GlenHands(), go = (b: GlenBody | null, seconds: number, at: Vec3 = eyes) => { const said: string[] = []; for (let f = 0; f < seconds * 60; f++) for (const e of glen.step(at, b, 1 / 60)) said.push(e.kind); return said }
  // A flower opens in a cupped hand, and lets its light go afterwards.
  const f = FLOWERS[20]!, cup = aimAt([f.at[0], 3, f.at[2]], [0, -1, 0])!; assert.ok('object' === typeof cup.what && 'flower' in cup.what)
  assert.ok(go(body({ hands: [hand([f.at[0], 0.55 * f.size, f.at[2]])] }), 2).includes('cup')); assert.ok(glen.touched[7]! > 0.8, 'open: ' + [...glen.touched].join())
  assert.ok(go(body(), 2).includes('glow')); assert.ok(glen.touched[7]! < 0.1)
  // The mushrooms are a scale for a hand that goes along them.
  const played: number[] = []; for (const c of CAPS) for (let i = 0; i < 6; i++) for (const e of glen.step(eyes, body({ hands: [hand(capTop(c.note), 1.5)] }), 1 / 60)) if (e.kind === 'cap') played.push(e.note)
  assert.deepEqual(played, CAPS.map(c => c.note)); assert.ok(glen.caps[11]! > 0.5)
  // Rings from a hand on the pool and from every step on it.
  assert.ok(go(body({ hands: [hand([POOL.at[0], 0.1, POOL.at[2]], 0.6)] }), 1).filter(k => k === 'ripple').length >= 2)
  assert.ok(go(body(), 0.1, [POOL.at[0], 1.65, POOL.at[2]]).includes('ripple'))
  // The arch lets blossom go when somebody sweeps through it.
  assert.ok(go(body({ hands: [hand([0, 1.6, ARCH.at[2]], 2, 0.9)] }), 0.5).includes('blossom'))
  // Arms thrown open before the oak wake it, and only before it.
  assert.ok(!go(body({ apart: true, yaw: Math.PI }), 0.2).includes('oak')); assert.ok(go(body({ apart: true }), 0.1).includes('oak')); go(body(), 3); assert.ok(glen.oak > 0.8)
  // Fireflies come to a finger.
  go(body({ pointsAt: [2, 2, -4] }), 2); assert.ok(glen.pointing > 0.8); assert.deepEqual(glen.pointer, [2, 2, -4])
  // And whoever keeps still has moths, until they move.
  go(body(), 0.1, [4, 1.65, -8]); assert.ok(go(body(), 12).includes('moths')); assert.ok(glen.moths > 0.9); go(body(), 3, [1.5, 1.65, -8]); assert.ok(glen.moths < 0.1)
  glen.reset(); assert.ok(glen.moths === 0 && glen.oak === 0 && glen.caps.every(c => c === 0))
})
test('a mouse and a trigger reach the same things from further off', () => {
  const glen = new GlenHands(), at = (to: Vec3) => { const d = to.map((v, i) => v - eyes[i]!) as Vec3, l = Math.hypot(...d); return aimAt(eyes, d.map(v => v / l) as Vec3) }
  const c = CAPS[0]!, cap = at([c.at[0], c.high * 0.86 + c.wide * 0.2, c.at[2]])!; assert.deepEqual(cap.what, { cap: 0 }); assert.equal(glen.press(cap.what)[0]!.kind, 'cap')
  assert.equal(aimAt([0, 1.65, 6], [0, 0.24, 0.97])!.what, 'oak'); assert.equal(glen.press('oak')[0]!.kind, 'oak')
  const pool = aimAt([-5, 1.65, 0.4], (d => { const l = Math.hypot(...d); return d.map(v => v / l) as Vec3 })([POOL.at[0] + 5, -1.65, POOL.at[2] - 0.4]))!; assert.ok('object' === typeof pool.what && 'pool' in pool.what)
  assert.equal(aimAt(eyes, [0, 1, 0]), null)
})
test('fairies, moths and acorn folk stay in the glen, over the ground, and never jump', () => {
  for (let figure = 0; figure < FIGURES.length; figure++) for (let i = 0; i < FAIRIES; i++) for (let k = 0; k < 40; k++) { const p = fairyAt(i, figure, k * 1.7, k, 1), q = fairyAt(i, figure, k * 1.7 + 0.02, k + 0.01, 1); assert.ok(p[1] > 0.6 && Math.hypot(p[0], p[2]) < 12, FIGURES[figure] + ' ' + p); if (figure !== 2 || k % 8) assert.ok(far(p, q) < 0.3 || figure === 2, `${FIGURES[figure]} ${far(p, q)}`) }
  for (let i = 0; i < FAIRIES; i++) for (let t = 0; t < 100; t += 3) assert.ok(fairyHome(i, t)[1] > 0.5)
  for (let i = 0; i < 3; i++) { const p = mothAt(i, eyes, 0, 5, 1), d = far(p, eyes); assert.ok(d > 0.6 && d < 1.2 && p[1] < eyes[1], 'in reach, and not in the face: ' + d) }
  let out = 0
  for (let i = 0; i < FOLK; i++) for (let t = 0; t < FOLK_LASTS; t += 0.7) { const w = folkAt(i, t); if (!w.there) continue; out++; assert.ok(Math.abs(w.at[1] - ground(w.at[0], w.at[2])) < 0.25); assert.ok(far(w.at, GLEN.altar) > 1.4 && Math.hypot(w.at[0] - POOL.at[0], w.at[2] - POOL.at[2]) > POOL.wide, 'round the altar and past the pool: ' + w.at) }
  assert.ok(out > 200); assert.equal(folkAt(0, FOLK_LASTS + 1).there, 0)
})

test('three rare events, each with its own music, none of them common', () => {
  assert.equal(GLEN_WONDERS.length, 3); assert.equal(new Set(GLEN_WONDERS.map(w => w.id)).size, 3)
  for (const w of GLEN_WONDERS) assert.ok(w.chance! <= 0.3 && w.cooldown! >= 600 && w.lasts >= 40, w.id)
  const came = (sound: (t: number, f: number) => Resonance, seconds: number) => { const rack = new EffectRack(), glen = new GlenWonders(() => 0), ids = new Set<string>(); glen.mount(rack); play(rack, seconds, sound, FULL_PROFILE, () => { if (glen.on) ids.add(glen.on) }); return [...ids] }
  assert.ok(came((t, f) => loud(t * 2, { events: f === 4200 ? ['crescendo'] : [] }), 72).includes(FAIRY_GATHERING.id))
  assert.ok(came((t, f) => loud(t * 2, { events: f === 4200 ? ['drop'] : [] }), 72).includes(GROVE_WAKES.id))
  assert.ok(came(t => t < 70 ? loud(t * 2, { beatSure: 0.4, intensity: t > 55 ? 0.65 : 0.45 }) : loud(0, { intensity: 0.2, beatSure: 0.1, noteSure: 0.7 }), 80).includes(LANTERN_MIGRATION.id))
  assert.deepEqual(came(() => SILENCE, 60), [], 'and nothing without music')
})
test('the Fairy Gathering: hundreds of lights arrive, dance in rings, build a tower and open as a flower, over everybody and inside the glen', () => {
  const rack = new EffectRack(), glen = new GlenWonders(() => 1), voices: string[] = []; glen.onVoice = (id, part) => voices.push(id + part); glen.mount(rack)
  assert.ok(glen.canCall && glen.call(), 'the altar calls it'); assert.ok(!glen.canCall && !glen.call(), 'once')
  const at: Record<string, { come: number; tower: number; flower: number }> = {}; let t = 0
  let last: Vec3[] | null = null, fastest = 0
  play(rack, FAIRY_GATHERING.lasts + 2, () => SILENCE, FULL_PROFILE, () => { t += 1 / 60; const g = glen.now.gather; if (Math.abs(t - Math.round(t)) < 0.009) at[Math.round(t)] = { ...g }
    const now = [0, 1, 2, 3, 4, 5].map(i => gatherAt((i * 0.171 + 0.02) % 1, (i * 0.618) % 1, g)); if (last && g.come > 0.99) now.forEach((p, i) => { fastest = Math.max(fastest, far(p, last![i]!) * 60) }); last = now })
  assert.ok(LIGHTS >= 300); assert.ok(at[3]!.come > 0 && at[3]!.come < 0.3 && at[20]!.come > 0.95 && at[20]!.tower === 0, 'a few first, then all'); assert.ok(at[44]!.tower > 0.9 && at[44]!.flower === 0); assert.ok(at[60]!.flower > 0.9); assert.equal(glen.now.gather.come, 0); assert.equal(glen.on, null)
  assert.deepEqual(voices, [0, 1, 2].map(n => FAIRY_GATHERING.id + n)); assert.ok(fastest < 9, 'a dance and not a race: ' + fastest)
  for (const [tower, flower] of [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1]] as const) for (let i = 0; i < 300; i++) { const p = gatherAt((i + 0.5) / 300, (i * 0.618) % 1, { come: 1, tower, flower, turn: 3 }); assert.ok(p[1] > 0.4 && p[1] < 11 && Math.hypot(p[0], p[2] - 1) < 9, p.join()) }
  glen.leave(); assert.ok(!glen.call(), 'nobody comes to an empty glen'); glen.mount(rack); assert.ok(glen.canCall, 'the next visit may call again')
})
test('nobody comes to somebody who wants the wood to themselves', () => {
  const rack = new EffectRack(), glen = new GlenWonders(() => 0), alone = { ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, creatures: 0 } }; glen.mount(rack)
  play(rack, 72, (t, f) => loud(t * 2, { events: f === 4200 ? ['crescendo'] : [] }), alone); assert.equal(glen.on, null)
})

test('a booth, screens and the presets of its own', () => {
  const still = boothStill(), { shape, parts } = boothControls(); assert.ok(triangles(still) + triangles(shape) < 7500, String(triangles(still) + triangles(shape)))
  assert.ok(parts.length >= 6 && parts.every(p => p.from >= 0 && p.to > p.from && p.to <= shape.positions.length / 3), 'what hands move (dj-booth.test.ts)')
  // Room to dance before it, and to walk up to it.
  const s = Math.sin(BOOTH.yaw), c = Math.cos(BOOTH.yaw); for (const t of TREES) for (const z of [0, FLOOR.at[1]]) assert.ok(Math.hypot(t.at[0] - BOOTH.at[0] - s * z, t.at[2] - BOOTH.at[2] - c * z) > 3, 'a tree on the dance floor')
  assert.ok(far(OAK.at, BOOTH.at) > 10)
  for (const control of ['motion', 'particles', 'creatures', 'movement', 'dance', 'djs', 'screen'] as const) assert.ok(controlsOf(FAERIE).includes(control), control)
  for (const id of ['ambient', 'immersive', 'rave'] as const) assert.ok(offersPreset(FAERIE, id) && PRESETS[id])
})

test('the kick drum sends a ring out through the moss and the toadstools bounce, never more than twice in a second and a half', () => {
  const rack = new EffectRack(), glen = new GlenHearing(); glen.mount(rack, () => {})
  let most = 0, bounced = 0; const far_: number[] = []
  play(rack, 9, (t, f) => loud(t * 3, { events: every(1 / 3, f, 'beat', 'hit-low') }), FULL_PROFILE, () => { most = Math.max(most, ...glen.now.kicks.map(k => k.lit)); bounced = Math.max(bounced, glen.now.bounce); far_.push(glen.now.kicks[0]!.radius) })
  assert.ok(most > 0.5 && bounced > 0.6, most + " " + bounced); assert.ok(Math.max(...far_) > 15, 'as far as the trees'); assert.ok(glen.went.kick! <= 9 / 0.43 + 1 && glen.went.kick! > 9, String(glen.went.kick))
  const soft = new EffectRack(), calm = new GlenHearing(); calm.mount(soft, () => {}); let least = 0
  play(soft, 6, (t, f) => loud(t * 2, { events: every(0.5, f, 'beat', 'hit-low') }), { ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, soft: true } }, () => { least = Math.max(least, ...calm.now.kicks.map(k => k.lit)) })
  assert.ok(least < 0.5 * most, 'with reduced flashing hardly any of it: ' + least)
  glen.leave(); glen.mount(rack, () => {}); play(rack, 0.1, () => SILENCE); assert.ok(glen.now.kicks.every(k => k.lit < 0.01) && KICK_LIFE < 2)
})
test('light runs down the blossom of the note that has come, and of no other', () => {
  const rack = new EffectRack(), glen = new GlenHearing(); glen.mount(rack, () => {})
  play(rack, 0.6, (_, f) => loud(0, { note: 7, events: f === 0 ? ['note'] : [] }))
  assert.ok(glen.runs[7]! > 0.3 && glen.runs[7]! < 0.8 && glen.runLit[7]! > 0.4, String(glen.runs[7])); assert.ok(glen.runs.every((v, n) => n === 7 || v > 2))
})
test('there is more to grow, and none of it in the way', () => {
  for (const [name, list] of Object.entries({ SPIRES, SHRUBS })) { assert.ok(list.length > 60, name); assert.equal(new Set(list.map(g => g.note)).size, 12, name); for (const g of list) assert.ok(!taken(g.at[0], g.at[2]), name + ' ' + g.at) }
  assert.ok(VINES.length > 60 && VINES.every(v => v.at[1] - v.size > 3.3), 'nobody has blossom in the face'); assert.ok(DAISIES.length > 1000 && DAISIES.every(d => !taken(d.at[0], d.at[2], -0.1))); assert.ok(CROWNS.length > 40 && EMBERS.every(e => Math.hypot(e.at[0], e.at[2]) > 17))
  // The board by the way in (t-029) stands at -2.2, -7.3 and wants 1.2 m to either side.
  for (const g of SPIRES) assert.ok(Math.hypot(g.at[0] + 2.2, g.at[2] + 7.3) > 1.3, 'before the guide board: ' + g.at)
  const spots: [string, Vec3, number][] = [['harp', HARP.at, 0.9], ...DRUMS.map((d, i): [string, Vec3, number] => ['drum' + i, d.at, d.wide]), ...TOADSTOOLS.map((d, i): [string, Vec3, number] => ['toadstool' + i, d.at, d.wide * 0.3])]
  for (const [name, at, r] of spots) { if (!name.startsWith('toadstool')) assert.ok(!taken(at[0], at[2]), name); for (const t of TREES) assert.ok(Math.hypot(t.at[0] - at[0], t.at[2] - at[2]) > r + 1, name) }
  for (const f of FROGS) assert.ok(Math.hypot(f.at[0] - POOL.at[0], f.at[2] - POOL.at[2]) < POOL.wide - 0.3)
  for (const d of DOORS) { assert.ok(d.at[1] - ground(d.at[0], d.at[2]) > 0.7 && d.at[1] - ground(d.at[0], d.at[2]) < 1.4 && !leaves(d.at[0], d.at[2]), 'a door is where a hand can knock'); const out: Vec3 = [d.at[0] + Math.sin(d.yaw), 0, d.at[2] + Math.cos(d.yaw)]; for (const t of TOADSTOOLS) assert.ok(Math.hypot(t.at[0] - out[0], t.at[2] - out[2]) > 0.8, 'and nothing stands before it') }
})
test('a harp, three drums, four frogs, three doors and flowers of one\'s own', () => {
  const glen = new GlenHands(), said: { kind: string; index?: number }[] = [], go = (b: GlenBody | null, seconds: number) => { for (let f = 0; f < seconds * 60; f++) said.push(...glen.step(eyes, b, 1 / 60)) }, count = (kind: string) => said.filter(e => e.kind === kind).length
  // Tuned to the song, and always upward.
  for (const harmony of [null, chord(0, 4, 7), chord(2, 5, 9)]) { const t = tuning(harmony); assert.equal(t.length, HARP.strings); assert.ok(t.every((n, i) => !i || n > t[i - 1]!), t.join()); if (harmony) assert.ok(t.every(n => harmony[n % 12]! > 0), t.join()) }
  // A hand drawn across it plays every string once, in order, and back again the other way.
  const from = harpString(0).foot, to = harpString(11).foot, along = (u: number): Vec3 => [from[0] + (to[0] - from[0]) * u, 0.95, from[2] + (to[2] - from[2]) * u]
  for (let f = 0; f <= 40; f++) said.push(...glen.step(eyes, body({ hands: [hand(along(-0.08 + 1.16 * f / 40), 1.5)] }), 1 / 60))
  assert.deepEqual(said.filter(e => e.kind === 'string').map(e => e.index), Array.from({ length: 12 }, (_, i) => i)); assert.ok(glen.strings[11]! > 0.5); said.length = 0
  for (let f = 40; f >= 0; f--) said.push(...glen.step(eyes, body({ hands: [hand(along(-0.08 + 1.16 * f / 40), 1.5)] }), 1 / 60)); assert.deepEqual(said.filter(e => e.kind === 'string').map(e => e.index), Array.from({ length: 12 }, (_, i) => 11 - i))
  // A drum answers once for each blow.
  go(null, 0.1); for (let n = 0; n < 3; n++) { const [x, y, z] = drumTop(0); go(body({ hands: [hand([x, y, z], 2)] }), 0.1); go(body({ hands: [hand([x, y + 0.4, z], 2)] }), 0.1) } assert.equal(count('drum'), 3)
  // A frog that is touched leaps, comes down on its own pad with a ring on the water, and may be asked again.
  const f = FROGS[1]!; go(body({ hands: [hand([f.at[0], 0.2, f.at[2]])] }), 0.1); assert.equal(count('frog'), 1); assert.ok(glen.frogs[1]! < LEAP); said.length = 0; go(null, LEAP); assert.ok(count('ripple') === 1 && glen.frogs[1] === LEAP)
  // Whoever is knocked for comes out and goes in again.
  go(body({ hands: [hand(DOORS[0]!.at)] }), 0.1); assert.equal(count('door'), 1); go(null, 3); assert.ok(glen.doors[0]!.out > 0.9 && glen.doors[1]!.out === 0); go(null, AT_HOME); assert.equal(glen.doors[0]!.out, 0)
  // Flowers grow where nothing else is, and the first makes room for the twenty-fifth.
  assert.ok(plantable(3, -5) && !plantable(GLEN.altar[0], GLEN.altar[2]) && !plantable(POOL.at[0], POOL.at[2]) && !plantable(HARP.at[0], HARP.at[2])); assert.equal(glen.plant(3, -5).length, 1); assert.equal(glen.plant(3.05, -5).length, 0, 'not on top of one another')
  let sown = 1; for (let i = 0; i < 400; i++) { const a = i * 2.4, r = 2 + i * 0.03; sown += glen.plant(Math.sin(a) * r, Math.cos(a) * r - 1).length } assert.ok(sown > PLANTED); assert.equal(glen.planted.length, PLANTED); assert.notDeepEqual(glen.planted[0]!.at, [3, 0, -5])
  glen.reset(); assert.ok(!glen.planted.length && glen.strings.every(v => v === 0) && glen.frogs.every(v => v === LEAP))
})
test('all of it answers a trigger from further off as well', () => {
  const glen = new GlenHands(), press = (stand: Vec3, to: Vec3) => { const d = to.map((v, i) => v - stand[i]!) as Vec3, l = Math.hypot(...d), found = aimAt(stand, d.map(v => v / l) as Vec3); return found ? glen.press(found.what)[0]! : null }
  for (const i of [0, 5, 11]) { const { foot, top } = harpString(i), e = press([2.6, 1.65, 1.2], [foot[0], (foot[1] + top[1]) / 2, foot[2]])!; assert.ok(e.kind === 'string' && e.index === i, 'string ' + i + ' ' + JSON.stringify(e)) }
  DRUMS.forEach((d, i) => { const e = press([d.at[0] + 0.4, 1.65, d.at[2] - 1.4], drumTop(i))!; assert.ok(e.kind === 'drum' && e.index === i, 'drum ' + i + ' ' + JSON.stringify(e)) })
  FROGS.forEach((f, i) => { const e = press([-6.4, 1.65, 0.1], [f.at[0], 0.12, f.at[2]])!; assert.ok(e.kind === 'frog' && e.index === i, JSON.stringify(e)) })
  DOORS.forEach((d, i) => { const e = press([d.at[0] + Math.sin(d.yaw) * 2, 1.65, d.at[2] + Math.cos(d.yaw) * 2], d.at)!; assert.ok(e.kind === 'door' && e.index === i, JSON.stringify(e)) })
  for (const l of LANTERNS) { const e = press([l.at[0] * 0.4, 1.65, l.at[2] * 0.4], l.at)!; assert.ok(e.kind === 'bell' && e.note === l.note, JSON.stringify(e)) }
  assert.deepEqual(groundAt([0, 2, 0], [0, -1, 0]), [0, 0]); assert.equal(groundAt([0, 2, 0], [0, 0.2, 0.98]), null)
})
