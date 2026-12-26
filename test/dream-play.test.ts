// What there is to play with in the Dream Theatre (Conductor resonance-worlds t-030): that the Toy
// Orchestra plays each its own part, that everything one can point at or touch answers in tune and
// once, that what is thrown comes down again, and that none of it stands before a picture.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DreamHearing } from '../packages/dream-theatre/hearing.ts'
import { BOXES, CANNONS, DECK, DESK, FESTOONS, FOOTLIGHTS, HORNS, LEVERS, MASTS, MOON, ORCHESTRA, ORRERY, POPCORN, SEATS, TREES, alongString, leverAt } from '../packages/dream-theatre/plan.ts'
import type { PlayerId, Vec3 } from '../packages/dream-theatre/plan.ts'
import { DreamPlay, HANDFULS, HANDFUL_LIFE, LEVER_NAMES, LEVER_STAYS, SOLO, airshipAt, bellows, cranesAt, planetAt, rayUnder, whaleAt } from '../packages/dream-theatre/play.ts'
import type { Kind } from '../packages/dream-theatre/play.ts'
import * as shapes from '../packages/dream-theatre/playShapes.ts'
import { triangles } from '../packages/dream-theatre/shapes.ts'
import { EffectRack, FULL_PROFILE, PRESETS, SILENCE } from '../packages/resonance/index.ts'
import type { EffectProfile, Resonance, ResonanceEvent } from '../packages/resonance/index.ts'

const DT = 1000 / 72, HOME: Vec3 = [0, 1.65, -9.3], PLAYING: Resonance = { ...SILENCE, active: 1, calm: 0 }, notes = (...on: number[]) => { const c = new Float32Array(12); for (const n of on) c[n] = 1; return c }
class Hall {
  readonly rack = new EffectRack(); readonly dream = new DreamHearing(); readonly play = new DreamPlay(); now = 0; readonly heard: { kind: Kind; id: number; note: number }[] = []
  private readonly profile: EffectProfile
  constructor(profile = FULL_PROFILE) { this.profile = profile; this.dream.mount(this.rack, () => {}); this.dream.onConfetti = (side, hard) => this.play.cannon(side, hard); this.play.onPlay = (kind, id, _at, note) => this.heard.push({ kind, id, note }) }
  run(sound: Partial<Resonance>, seconds: number, events: (t: number) => ResonanceEvent[] = () => [], eyes = HOME, look: (h: Hall) => void = () => {}) {
    for (let t = 0; t < seconds * 1000; t += DT) { this.rack.update({ ...PLAYING, ...sound, events: events(t) }, this.profile, DT); this.play.step(DT, this.now += DT / 1000, eyes, this.dream.heard, this.dream); look(this) }
    return this
  }
}
/** How far each joint of a toy has moved about, over a while. */
const moved = (hall: Hall, sound: Partial<Resonance>, seconds: number, events?: (t: number) => ResonanceEvent[]) => {
  const low = new Float32Array(28).fill(9), high = new Float32Array(28).fill(-9)
  hall.run(sound, seconds, events, HOME, ({ play }) => play.angles.forEach((a, i) => { low[i] = Math.min(low[i]!, a); high[i] = Math.max(high[i]!, a) }))
  return (id: PlayerId, joint: number) => { const i = ORCHESTRA.findIndex(p => p.id === id) * 4 + joint; return high[i]! - low[i]! }
}
const every = (ms: number, event: ResonanceEvent) => (t: number): ResonanceEvent[] => t % ms < DT ? [event] : []

test('each toy plays its own part: a kick is the one arm of the badger, a snare the other, a cymbal the hare', () => {
  const kick = moved(new Hall(), { low: 1, hitLow: 1 }, 3, every(500, 'hit-low')), snare = moved(new Hall(), { mid: 1, hitMid: 1 }, 3, every(500, 'hit-mid')), hat = moved(new Hall(), { treble: 1, hitHigh: 1 }, 3, every(500, 'hit-high'))
  assert.ok(kick('drums', 0) > 0.6 && kick('drums', 1) < 0.2, `the kick ${kick('drums', 0)} ${kick('drums', 1)}`); assert.ok(snare('drums', 1) > 0.6 && snare('drums', 0) < 0.2, 'the snare'); assert.ok(hat('cymbals', 0) > 0.5 && kick('cymbals', 0) < 0.25, 'the cymbals')
  const rest = moved(new Hall(), {}, 4), low = moved(new Hall(), { sub: 1, bass: 1, low: 1 }, 4), chord = moved(new Hall(), { harmony: notes(0, 4, 7), chroma: notes(0, 4, 7), mid: 1 }, 4)
  assert.ok(low('bass', 0) > rest('bass', 0) * 2, 'the bear bows a bass line'); assert.ok(chord('squeezebox', 0) > rest('squeezebox', 0) * 1.6, 'the frog squeezes a chord')
  let step = 0; const tune = new Hall(); for (const note of [0, 4, 7, 9]) { const before = tune.play.angles[ORCHESTRA.findIndex(p => p.id === 'fiddle') * 4]!; tune.run({ noteSure: 1, note, chroma: notes(note) }, 0.4); step = Math.max(step, Math.abs(tune.play.angles[ORCHESTRA.findIndex(p => p.id === 'fiddle') * 4]! - before)) }
  assert.ok(step > 0.3, 'the fox draws a stroke for each note')
  for (const all of [new Hall().run({ ...SILENCE }, 6).play, tune.play]) { assert.ok(all.angles.every(Number.isFinite)); assert.ok(all.poses.every(Number.isFinite)) }
  // The frog keeps hold of his bellows.
  assert.ok(Math.abs(bellows(0) - 1.03) < 0.01 && bellows(0.9) > 2.5)
})
test('with no music, or with effects off, the toys only breathe', () => {
  const still = moved(new Hall({ ...FULL_PROFILE, reacting: false }), { low: 1, mid: 1, treble: 1, bass: 1 }, 4, t => t % 500 < DT ? ['hit-low', 'hit-mid', 'hit-high'] : [])
  for (const [id, joint] of [['drums', 0], ['drums', 1], ['cymbals', 0], ['trumpet', 0]] as const) assert.ok(still(id, joint) < 0.1, id + ' ' + still(id, joint))
})

/** What each of them is, seen from the middle of the hall. */
const THINGS: [Kind, number, (p: DreamPlay) => readonly number[]][] = [
  ...ORCHESTRA.map(({ at, tall }, i): [Kind, number, () => Vec3] => ['player', i, () => [at[0], at[1] + tall * 0.7, at[2]]]), ...[3, 8].map((i): [Kind, number, () => Vec3] => ['footlight', i, () => FOOTLIGHTS[i]!.at]), ...HORNS.map((h, i): [Kind, number, () => Vec3] => ['horn', i, () => h.mouth]),
  ...BOXES.map((b, i): [Kind, number, () => Vec3] => ['box', i, () => [b.at[0], b.at[1] + 1.5 * b.size, b.at[2]]]), ['moon', 0, () => MOON.at], ['lamp', 0, () => ORRERY], ['planet', 4, () => planetAt(4, 0)], ['popcorn', 0, () => POPCORN], ['tree', 0, () => [TREES[0]!.at[0], 1.35 * TREES[0]!.size, TREES[0]!.at[2]]],
  ...LEVERS.map((_, i): [Kind, number, () => Vec3] => ['lever', i, () => { const [x, y, z] = leverAt(i); return [x, y + 0.2, z] }]), ['whale', 0, () => whaleAt(0).at], ['cranes', 1, () => cranesAt(1, 0, 0.5)], ['airship', 2, () => { const [x, y, z] = airshipAt(2, 0); return [x, y + 3, z] }],
]
test('everything answers a trigger, in a note that fits, and is where it is drawn', () => {
  for (const [kind, id, where] of THINGS) {
    const { play, heard } = new Hall().run({ harmony: notes(2, 6, 9), chroma: notes(2, 6, 9) }, 0.1), at = where(play)
    // From close by, so that nothing else is on the way.
    const middle = [0, kind === 'popcorn' ? 2 : 1.6, 0], full = at.map((v, i) => v - middle[i]!), far = Math.hypot(...full), way = full.map(v => v / far), from = at.map((v, i) => v - way[i]! * Math.min(1.1, far * 0.5)), found = play.find(from, way)
    assert.equal(found?.kind, kind, `${kind} ${id}: ${found?.kind}`); assert.equal(found!.id, id)
    play.strike(found!); assert.equal(play.went[kind], 1); assert.ok([2, 6, 9].includes(heard[0]!.note) || kind === 'footlight' || kind === 'airship', `${kind} plays ${heard[0]!.note}`)
    assert.ok(play.struck.some(v => v > 0.5), kind)
  }
})
test('a hand strikes once for each time it comes to something', () => {
  const { play } = new Hall(), { at, tall } = ORCHESTRA[1]!, on: Vec3 = [at[0], at[1] + tall * 0.6, at[2]], off: Vec3 = [0, 1.4, 0]
  assert.deepEqual(play.touch([{ side: 'left', at: on }, { side: 'right', at: off }]), ['left']); assert.deepEqual(play.touch([{ side: 'left', at: on }, { side: 'right', at: on }]), ['right'])
  assert.deepEqual(play.touch([{ side: 'left', at: off }]), []); assert.deepEqual(play.touch([{ side: 'left', at: on }]), ['left']); assert.equal(play.went.player, 3)
  const [x, y, z] = leverAt(0); assert.deepEqual(play.touch([{ side: 'left', at: [x, y + 0.3, z] }]), ['left']); assert.equal(play.levers[0]!.down, true)
})
test('a solo is a solo, and comes to its end', () => {
  const hall = new Hall(), i = ORCHESTRA.findIndex(p => p.id === 'trumpet'); hall.play.strike({ kind: 'player', id: i, at: ORCHESTRA[i]!.at })
  let lit = 0, others = 0; hall.run({ ...SILENCE }, 1, undefined, HOME, ({ play }) => { lit = Math.max(lit, play.poses[i * 4 + 3]!); others = Math.max(others, play.poses[3]!) }); assert.ok(lit > 0.8 && others < 0.2, `${lit} ${others}`)
  hall.run({ ...SILENCE }, SOLO + 1); assert.ok(hall.play.poses[i * 4 + 3]! < 0.2); assert.ok(Math.abs(hall.play.angles[i * 4]!) < 0.05, 'the trumpet is down again')
})
test('the levers bring things down, by themselves go up again, and the lamps stay as they were left', () => {
  const hall = new Hall(); assert.equal(LEVER_NAMES.length, LEVERS.length)
  for (const i of [0, 1, 2, 3]) hall.play.strike({ kind: 'lever', id: i, at: leverAt(i) })
  hall.run({ ...SILENCE }, 8); assert.ok(hall.play.falling.every(f => f > 0.95)); assert.ok(hall.play.lampsDown > 0.95)
  hall.run({ ...SILENCE }, LEVER_STAYS); assert.ok(hall.play.falling.every(f => f < 0.05)); assert.ok(hall.play.lampsDown > 0.95); hall.play.strike({ kind: 'lever', id: 3, at: leverAt(3) }); hall.run({ ...SILENCE }, 1); assert.ok(hall.play.lampsDown < 0.05)
  hall.play.strike({ kind: 'lever', id: 4, at: leverAt(4) }); assert.ok(hall.play.cheers.every(c => c === 1) && hall.play.solos.every(s => s === 0)); assert.equal(hall.play.handfuls.filter(h => h.age === 0 && h.paper === 'gold').length, CANNONS.length)
})
test('snares fire the cannons one after the other, a drop fires both, and never more than can be drawn', () => {
  const hall = new Hall(); hall.run({ hitMid: 1, mid: 1, intensity: 0.8 }, 4, every(250, 'hit-mid')); const shots = hall.dream.went.confetti!; assert.ok(shots >= 3 && shots <= 10, String(shots)); assert.equal(hall.play.handfuls.length, HANDFULS)
  assert.ok(hall.play.handfuls.some(h => h.at[0] < 0 && h.age < HANDFUL_LIFE) && hall.play.handfuls.some(h => h.at[0] > 0 && h.age < HANDFUL_LIFE), 'from both ends')
  const { look } = PRESETS.rave, soft = new Hall({ reacting: true, strength: look.intensity, bass: look.bass, settings: { ...look, locomotion: 'world', screen: false, soft: true } }).run({ hitMid: 1, mid: 1, low: 1, intensity: 0.8 }, 6, () => ['hit-mid', 'hit-low', 'drop'] as ResonanceEvent[])
  assert.equal(soft.dream.went.confetti, undefined, 'not with flashing turned down'); assert.ok(soft.play.angles.every(Number.isFinite))
  hall.run({ ...SILENCE }, HANDFUL_LIFE + 1); assert.ok(hall.play.handfuls.every(h => h.age === HANDFUL_LIFE), 'and it is swept up')
})
test('the sunburst in the floor is a piano for whoever walks on it, not for whoever stands or arrives there', () => {
  assert.equal(rayUnder(0, 5), 0); assert.equal(rayUnder(5, 0), 3); assert.equal(rayUnder(0, 0.5), null); assert.equal(rayUnder(0, 11), null)
  const hall = new Hall(); hall.run({ ...SILENCE }, 1, undefined, [0, 1.65, 5]); assert.equal(hall.play.went.ray, undefined, 'arriving')
  hall.run({ ...SILENCE }, 1, undefined, [5, 1.65, 0]); hall.run({ ...SILENCE }, 1, undefined, [0, 1.65, 0.3]); hall.run({ ...SILENCE }, 1, undefined, [5, 1.65, 0]); assert.equal(hall.play.went.ray, 1, 'a step off and back is no new note'); assert.equal(hall.heard.at(-1)!.note, 3)
})
test('night comes on with the music and goes with it', () => {
  const hall = new Hall().run({ intensity: 0.6, energy: 0.6 }, 25); assert.ok(hall.dream.now.dusk > 0.7, String(hall.dream.now.dusk)); hall.run({ ...SILENCE }, 60); assert.ok(hall.dream.now.dusk < 0.1, String(hall.dream.now.dusk))
})
test('its models hold together, stay clear of the people, and are no more than a headset can draw', () => {
  let all = 0; const { orchestra, festoons, rose, sprig, props, levers, town, airship, whale, guests } = shapes, garden = shapes.garden()
  for (const [name, make, many] of [['orchestra', orchestra, 1], ['festoons', festoons, 1], ['rose', rose, garden.roses.length], ['sprig', sprig, garden.leaves.length], ['props', props, 1], ['levers', levers, 1], ['town', town, 1], ['airship', airship, 8], ['whale', whale, 1], ['guests', guests, 1]] as const) {
    const s = make(), corners = s.positions.length / 3; all += triangles(s) * many
    for (const [what, list, each] of [['positions', s.positions, 3], ['normals', s.normals, 3], ['colors', s.colors, 4], ['own', s.own, 4]] as const) { assert.equal(list.length, corners * each, name + ' ' + what); assert.ok(list.every(Number.isFinite), name + ' ' + what) }
    assert.ok(s.indices.every(i => i >= 0 && i < corners), name)
  }
  assert.ok(all < 90_000, String(all)); assert.equal(shapes.pivots().length, ORCHESTRA.length * 4 * 3)
  for (const f of FESTOONS) for (let i = 0; i <= 12; i++) { const [x, y, z] = alongString(f, i / 12); assert.ok(Math.hypot(x, z) > DECK.walk || y > 3.4, `a string at ${y}`) }
  for (const [x, , z] of MASTS) assert.ok(Math.hypot(x, z) > DECK.walk); assert.ok(SEATS.every(s => Math.hypot(s.at[0] - DESK.at[0], s.at[2] - DESK.at[2]) > 2))
})
