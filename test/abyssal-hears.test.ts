// The ways the ocean hears music (Conductor resonance-worlds t-010): each by itself, all of
// them on a song, and what the presets and somebody's own limits make of them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUDGET, DETAILS } from '../packages/abyssal/detail.ts'
import { OCEAN_EFFECTS } from '../packages/abyssal/effects.ts'
import { AWAKE, LOOP_SECONDS, ROUND, SeaHearing, keepTime } from '../packages/abyssal/hearing.ts'
import { FIGURES, MANTAS, SCHOOLS, STAGES, figureAt, figureOf, figureSize, loopAt, poseAt } from '../packages/abyssal/life.ts'
import { PILLARS, WATERS, ground } from '../packages/abyssal/plan.ts'
import { CAREFUL_EVERY_MS, EffectRack, FULL_PROFILE, PRESETS, ResonanceEngine, SILENCE } from '../packages/resonance/index.ts'
import type { EffectProfile, PresetId, Resonance, ResonanceEvent } from '../packages/resonance/index.ts'
import { RATE, carefulAt, hat, kick, play, quickAt, silence } from './fixtures/music.ts'

const DT = 1000 / 72, notes = (...on: number[]) => { const c = new Float32Array(12); for (const n of on) c[n] = 1; return c }
const AWAKE_SOUND: Resonance = { ...SILENCE, active: 1, calm: 0 }
class Sea {
  readonly rack = new EffectRack(); readonly sea = new SeaHearing(); profile: EffectProfile
  constructor(profile = FULL_PROFILE) { this.profile = profile; this.sea.mount(this.rack, () => {}) }
  hear(sound: Partial<Resonance>, seconds = 2, events: (t: number) => ResonanceEvent[] = () => []) { for (let t = 0; t < seconds * 1000; t += DT) this.rack.update({ ...AWAKE_SOUND, ...sound, events: events(t) }, this.profile, DT); return this.sea }
}
const chosen = (id: PresetId, more = {}): EffectProfile => { const { look } = PRESETS[id]; return { reacting: look.music, strength: look.intensity, bass: look.bass, settings: { ...look, locomotion: 'world', screen: false, soft: false, ...more } } }
const once = (event: ResonanceEvent) => (t: number): ResonanceEvent[] => t >= 200 && t < 200 + DT ? [event] : []

test('there are more than twelve, each says what is seen and what does it, and none of them costs a drawing', () => {
  const { rack } = new Sea()
  assert.ok(OCEAN_EFFECTS.length >= 12); assert.deepEqual(rack.list().map(e => e.id).sort(), OCEAN_EFFECTS.map(e => e.id).sort())
  for (const key of ['id', 'label', 'follows'] as const) assert.equal(new Set(OCEAN_EFFECTS.map(e => e[key])).size, OCEAN_EFFECTS.length)
  assert.equal(rack.cost().draws, 0); assert.ok(DETAILS[0]!.motes + rack.cost().particles <= BUDGET.particles)
})

/** One number for each thing that somebody would see. */
const shown = ({ now, rings, notes: pillars, chord, schools, ruins, puffs }: SeaHearing) => ({
  swell: now.swell, ripples: Math.max(...rings.lit), dance: now.dance, jellyfish: now.beat, pillars: Math.max(...pillars), corals: Math.max(...chord), sparks: now.spark,
  figures: Math.max(...schools.map(s => s.come)), mantas: now.mantas.loop < LOOP_SECONDS ? 1 : 0, ruins: ruins[0].ruin !== ROUND[0] ? 1 : 0, bubbles: Math.max(...puffs.map(p => p.age < 1 ? 1 : 0)), rising: now.climb, wave: now.wave.radius && now.wave.lit, daylight: now.wide,
})
type Shown = keyof ReturnType<typeof shown>
test('each part of the music has its own answer, and leaves the others alone', () => {
  const cases: [Shown[], Partial<Resonance>, ResonanceEvent?][] = [
    [['swell'], { sub: 1 }], [['ripples'], { low: 1 }, 'hit-low'], [['dance'], { mid: 1 }], [['jellyfish'], { beat: 1 }], [['pillars', 'corals'], { noteSure: 0.15, chroma: notes(4) }], [['sparks'], { treble: 1 }],
    [['figures'], { noteSure: 0.8, note: 7 }, 'note'], [['mantas', 'ruins'], {}, 'section'], [['bubbles'], { hitMid: 1 }, 'hit-mid'], [['rising'], { build: 1 }], [['wave'], { surge: 1 }, 'drop'],
  ]
  for (const [names, sound, event] of cases) {
    const seen = shown(new Sea().hear(sound, 0.7, event ? once(event) : undefined))
    for (const [name, value] of Object.entries(seen) as [Shown, number][]) if (names.includes(name)) assert.ok(value > 0.05, `${name} answers to ${names}: ${value}`); else assert.ok(value < 0.26, `${name} is not for ${names}: ${value}`)
  }
  assert.ok(new Sea().hear({ intensity: 1 }, 3).now.wide > 0.8)
  // A pillar for each note, and no other.
  const { notes: lit } = new Sea().hear({ noteSure: 1, chroma: notes(9) }); assert.deepEqual([...lit].map(v => v > 0.5), PILLARS.map(p => p.note === 9))
})

test('the sea rests when the music does, and whoever has effects off only knows it at rest', () => {
  const one = new Sea(), loud: Partial<Resonance> = { sub: 1, bass: 1, low: 1, mid: 1, treble: 1, intensity: 1, energy: 1, noteSure: 1, note: 2, chroma: notes(2) }
  one.hear(loud, 8, () => ['hit-low', 'hit-mid', 'note']); assert.ok(one.sea.now.awake > 0.95 && one.sea.schools.every(s => s.come > 0.3))
  one.hear({ ...SILENCE }, 20); const seen = shown(one.sea); for (const [name, value] of Object.entries(seen)) if (name !== 'corals') assert.ok(value < 0.03, `${name}: ${value}`)
  assert.ok(one.sea.now.awake < 0.05 && one.sea.now.tide < 0.02 && one.sea.schools.every(s => s.come === 0 && s.worn < 0.01), 'every school is back on its round')
  const off = new Sea({ ...FULL_PROFILE, reacting: false }).hear(loud, 6, () => ['hit-low', 'hit-mid', 'note', 'section', 'drop']); assert.deepEqual(off.went, {}); assert.equal(off.now.awake, 0); assert.equal(off.now.spark, 0)
  one.sea.leave(); assert.equal(one.rack.list().length, 0); assert.equal(one.sea.now.swell, 0)
})

test('nothing can flash: rings and bubbles keep apart, colour in the water has no light, and reduced flashing takes the strikes out', () => {
  const all: Partial<Resonance> = { low: 1, hitMid: 1, intensity: 1, noteSure: 1, chroma: notes(0), note: 0 }, sharp: () => ResonanceEvent[] = () => ['hit-low', 'hit-mid', 'drop', 'beat']
  const wild = new Sea().hear(all, 10, sharp); assert.ok(wild.went.ripple! <= 24 && wild.went.puff! <= 27, JSON.stringify(wild.went))
  const [r, g, b] = wild.tide(); assert.ok(Math.hypot(r, g, b) > 0.05); assert.ok(Math.abs(0.2126 * r + 0.7152 * g + 0.0722 * b) < 1e-6)
  const soft = new Sea(chosen('rave', { soft: true })).hear(all, 10, sharp); for (const went of ['ripple', 'puff', 'wave']) assert.equal(soft.went[went], undefined, went); assert.ok(soft.now.beat <= 0.3)
})

test('schools swim their figures in clear water, and neighbours on the circle of fifths never share one', () => {
  for (let note = 0; note < 12; note++) { assert.notEqual(figureOf(note), figureOf((note + 7) % 12)); assert.ok(FIGURES[figureOf(note)]) }
  assert.equal(new Set(Array.from({ length: 12 }, (_, n) => figureOf(n))).size, FIGURES.length)
  SCHOOLS.forEach((school, k) => {
    const stage = STAGES[k]!, size = figureSize(school)
    for (let figure = 0; figure < FIGURES.length; figure++) for (let i = 0; i < 200; i++) {
      const [x, y, z] = figureAt(figure, i / 200, i * 0.618 % 1, i * 0.7), at = [stage[0] + x * size, stage[1] + (y + (figure ? 0 : i % 3 - 1) * 0.6) * size, stage[2] - z * size] as const
      assert.ok(at[1] - ground(at[0], at[2]) > 0.8 && at[1] < WATERS.ceiling, `${school.many} of ${FIGURES[figure]} at ${at}`)
      if (at[1] < 8.4) for (const p of PILLARS) assert.ok(Math.hypot(p.at[0] - at[0], p.at[2] - at[2]) > 0.9, 'round a pillar')
    }
  })
})

test('a manta loops up and over and comes out where it was going', () => {
  for (const round of MANTAS) for (let t = 0; t < 90; t += 9) {
    const pose = poseAt(round, t); assert.equal(loopAt(pose, 0, round.size), pose)
    const over = loopAt(pose, 0.5, round.size), out = loopAt(pose, 0.9999, round.size)
    assert.ok(over.at[1] > pose.at[1] + 2 && over.at[1] < WATERS.ceiling + 8); assert.ok(Math.hypot(...out.at.map((v, i) => v - pose.at[i]!)) < 0.02)
    for (let k = 0; k < 1; k += 0.05) { const { at } = loopAt(pose, k, round.size); assert.ok(at[1] - ground(at[0], at[2]) > 0.9) }
  }
})

test('swimmers come into time with a beat, and keep their own without one', () => {
  let turn = 0.4, beats = 0; for (let t = 0; t < 6; t += DT / 1000) { beats += 2 * DT / 1000; turn = keepTime(turn, 5.5, beats, 4, 1, DT / 1000) }
  const off = Math.abs((turn - beats / 4) % 1); assert.ok(Math.min(off, 1 - off) < 0.15, `${off}`)
  let alone = 0; for (let t = 0; t < 11; t += DT / 1000) alone = keepTime(alone, 5.5, 0, 4, 0, DT / 1000); assert.ok(Math.abs(alone - 2) < 0.02)
})

/** Twenty-four seconds of an original piece: chords and a tune by themselves, and then with drums and bass. */
function piece() {
  const s = silence(24), beat = 0.5, tune = [69, 72, 76, 74, 72, 67, 64, 67]
  for (let bar = 0; bar < 12; bar++) {
    const at = bar * 2, big = bar >= 6, chord = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]][bar % 4]!
    for (const n of chord) play(s, n, at, at + 1.95, big ? 0.08 : 0.03)
    for (let i = 0; i < 4; i++) { play(s, tune[(bar * 4 + i) % 8]!, at + i * beat, at + i * beat + 0.45, big ? 0.14 : 0.08); if (big) { kick(s, at + i * beat, 0.6); hat(s, at + (i + 0.5) * beat, 0.4) } }
  }
  return s
}
function listen(profile: EffectProfile) {
  const samples = piece(), engine = new ResonanceEngine(), one = new Sea(profile), quiet = { spark: 0, corals: 0 }, full = { spark: 0, corals: 0 }; let read = -Infinity, before: Record<string, number> = {}
  for (let t = 0; t < 24000; t += 1000 / 60) {
    const end = Math.round(t * RATE / 1000), due = t - read >= CAREFUL_EVERY_MS; if (due) read = t
    one.rack.update(engine.update({ quick: quickAt(samples, end), careful: due ? carefulAt(samples, end) : null, sampleRate: RATE, nowMs: t, position: t / 1000, piece: 'a' }), profile, 1000 / 60)
    const part = t < 12000 ? quiet : full; part.spark += one.sea.now.spark; part.corals += one.sea.now.corals
    if (t < 12000) before = { ...one.sea.went }
  }
  return { sea: one.sea, quiet, full, before }
}
test('on a song: rings with the drums, figures with the tune, and more of everything from ambient to rave', () => {
  const { sea, quiet, full, before } = listen(chosen('immersive'))
  assert.ok((sea.went.ripple ?? 0) - (before.ripple ?? 0) >= 18, 'most of the twenty-four kicks: ' + JSON.stringify([before, sea.went]))
  assert.ok(sea.went.figure! >= 4 && sea.schools.every(s => s.come === 1), JSON.stringify(sea.went)); assert.ok(sea.tune.some(v => Math.abs(v) > 0.1), 'the ribbon has a tune to carry')
  assert.ok(full.spark > quiet.spark * 1.5 && full.corals > quiet.corals); assert.ok(sea.now.mantas.sure > 0.5, 'and the mantas know the time')
  assert.ok(sea.went.ruin! >= 1, 'the drums are a new part of the song'); assert.equal(AWAKE[ROUND[1]]!.id, 'arch')
  const ambient = listen(chosen('ambient')), rave = listen(chosen('rave'))
  assert.ok(ambient.full.spark < full.spark * 0.6 && rave.full.spark > full.spark * 1.08); assert.ok(ambient.full.corals < full.corals && full.corals < rave.full.corals)
  assert.equal(ambient.sea.went.ripple, undefined, 'nothing strikes in ambient'); assert.ok(rave.sea.went.figure! > sea.went.figure! * 1.5, 'the schools turn together')
})
