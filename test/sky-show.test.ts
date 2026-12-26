// The show overhead, what floats about to be batted, and ears that hear a loud record move
// (Conductor resonance-worlds t-030): each act by itself, all of them on a song, and what
// somebody's own settings and hands make of them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BEHIND, BLOOM_SPARKS, CAREFUL_EVERY_MS, EffectRack, FIGURES, FULL_PROFILE, Floaters, HARD, KEPT, KEPT_LIFE, OPENS_AT, PRESETS, PROGRAMMES, ResonanceEngine, SILENCE, SKY_STYLES, SkyShow, WorldColor, inTune, reach,
} from '../packages/resonance/index.ts'
import type { EffectProfile, FloaterStyle, PresetId, Resonance, ResonanceEvent, SkyStyle, V3 } from '../packages/resonance/index.ts'
import { RATE, carefulAt, loudRecord, quickAt } from './fixtures/music.ts'

const DT = 1000 / 60, notes = (...on: number[]) => { const c = new Float32Array(12); for (const n of on) c[n] = 1; return c }
const chosen = (id: PresetId, more = {}): EffectProfile => { const { look } = PRESETS[id]; return { reacting: look.music, strength: look.intensity, bass: look.bass, settings: { ...FULL_PROFILE.settings, ...look, ...more } } }
const AWAKE: Resonance = { ...SILENCE, active: 1, calm: 0 }
class Night {
  readonly rack = new EffectRack(); readonly color = new WorldColor('abyssal'); readonly show: SkyShow; profile: EffectProfile
  constructor(profile = chosen('immersive'), style: SkyStyle = SKY_STYLES.abyssal) { this.profile = profile; this.show = new SkyShow(style, this.color); this.show.mount(this.rack) }
  frame(sound: Resonance, each?: () => void) { this.color.update(sound, DT, this.profile.reacting); this.rack.update(sound, this.profile, DT); this.show.step(DT, [0, 1.6, 0], [0, 0, 1]); each?.() }
  hear(sound: Partial<Resonance>, seconds = 2, events: (t: number) => ResonanceEvent[] = () => [], each?: () => void) { for (let t = 0; t < seconds * 1000; t += DT) this.frame({ ...AWAKE, ...sound, events: events(t) }, each); return this.show }
}
/** One record, heard once for all the tests here. */
let record: Resonance[] | null = null
function heard() {
  if (record) return record
  const samples = loudRecord(14), engine = new ResonanceEngine(); let read = -Infinity; record = []
  for (let t = 0; t < samples.length / RATE * 1000; t += DT) {
    const end = Math.round(t * RATE / 1000), due = t - read >= CAREFUL_EVERY_MS; if (due) read = t
    const sound = engine.update({ quick: quickAt(samples, end), careful: due ? carefulAt(samples, end) : null, sampleRate: RATE, nowMs: t, position: t / 1000, piece: 'loud' })
    record.push({ ...sound, chroma: sound.chroma.slice(), harmony: sound.harmony.slice(), signature: sound.signature.slice(), octaves: sound.octaves.slice() })
  }
  return record
}

test('a record that is loud all the time still moves things: every band swings within each second', () => {
  const song = heard().slice(60 * 8)
  for (const key of ['low', 'bass', 'mid', 'treble'] as const) {
    let sum = 0, many = 0
    for (let i = 0; i + 60 <= song.length; i += 60) { const one = song.slice(i, i + 60).map(s => s[key]); sum += Math.max(...one) - Math.min(...one); many++ }
    assert.ok(sum / many > 0.22, `${key} swings ${(sum / many).toFixed(2)}`)
    assert.ok(song.every(s => s[key] >= 0 && s[key] <= 1))
  }
})

test('a note that is held never goes out altogether, and silence is still silence', () => {
  const samples = new Float32Array(RATE * 12); for (let i = 0; i < samples.length; i++) samples[i] = 0.3 * Math.sin(2 * Math.PI * 110 * i / RATE)
  const engine = new ResonanceEngine(); let last: Resonance = SILENCE
  for (let t = 0; t < 12000; t += 25) last = engine.update({ quick: quickAt(samples, Math.round(t * RATE / 1000)), sampleRate: RATE, nowMs: t, position: t / 1000 })
  assert.ok(last.low > 0.2, `${last.low}`)
  for (let t = 12000; t < 20000; t += 25) last = engine.update({ quick: null, sampleRate: RATE, nowMs: t, position: 0 })
  assert.ok(last.low < 0.01 && last.active < 0.01)
})

test('the settings in the middle give more than their number, and the ends stay where they are', () => {
  assert.equal(reach(0), 0); assert.equal(reach(1), 1); assert.ok(reach(0.75) > 0.85 && reach(0.3) < 0.3)
  let was = 0; for (let s = 0.01; s <= 1; s += 0.01) { assert.ok(reach(s) >= was && reach(s) <= 1); was = reach(s) }
})

test('each world has a sky of its own, with four things to draw that stay in their box', () => {
  const styles = Object.values(SKY_STYLES) as SkyStyle[]
  assert.equal(new Set(styles.map(s => s.veil)).size, styles.length); assert.equal(new Set(styles.map(s => s.spark)).size, styles.length)
  const all = styles.flatMap(s => s.figures); assert.equal(new Set(all).size, all.length, 'no figure is in two skies')
  for (const s of styles) { assert.equal(s.figures.length, 4); assert.ok(s.high > s.low + 8 && s.radius > 20); assert.equal(new Set(Object.values(s.words)).size, 6) }
  for (const [name, figure] of Object.entries(FIGURES)) { assert.equal(figure.length, BLOOM_SPARKS); assert.ok(figure.every(p => p.every(v => Number.isFinite(v) && Math.abs(v) <= 1.12)), name); assert.ok(Math.max(...figure.map(p => p[1])) - Math.min(...figure.map(p => p[1])) > 0.9, name) }
})

test('each act answers to its own part of the music', () => {
  const at = (event: ResonanceEvent) => (t: number): ResonanceEvent[] => t >= 200 && t < 200 + DT ? [event] : []
  assert.equal(new Night().hear({ low: 1 }, 1, at('hit-low')).went.ring, 1)
  assert.ok(new Night().hear({ intensity: 1 }, 1, at('drop')).went.bloom! >= 3); assert.ok(new Night().hear({}, 1, at('section')).went.volley === 1)
  const sung = new Night(); sung.hear({ noteSure: 1, chroma: notes(4), note: 4, mid: 1 }, 2); assert.ok(sung.show.notes[4]! > 0.6 && sung.show.notes[5]! < 0.05)
  assert.ok(new Night().hear({ treble: 1 }, 1).now.spark > 0.5); assert.ok(new Night().hear({ intensity: 1, low: 1 }, 1).now.spark < 0.05)
  // The line goes up with the tune, and down again.
  const line = new Night(); line.hear({ noteSure: 1, note: 0 }, 1); line.hear({ noteSure: 1, note: 4 }, 0.8); const high = line.show.line[0]!.high; assert.ok(high > 0.2, `${high}`); line.hear({ noteSure: 1, note: 0 }, 0.8); assert.ok(line.show.line[0]!.high < high - 0.2)
})

test('on a loud record there is always something going on, and it is never the same for long', () => {
  const night = new Night(), leads = new Set<string>(); let empty = 0, longest = 0
  for (const sound of heard()) { night.frame(sound); const { show } = night, on = show.now.veils > 0.1 && show.notes.some(n => n > 0.1) || show.blooms.some(b => show.shows(b).lit > 0.05); empty = on ? 0 : empty + DT; longest = Math.max(longest, empty); leads.add(JSON.stringify(Object.entries(show.share).filter(([, v]) => v > 0.9).map(([k]) => k))) }
  assert.ok(longest < 4000, `${longest} ms of nothing`); const { went } = night.show
  assert.ok(went.bloom! >= 6 && went.ring! >= 10 && went.comet! >= 2, JSON.stringify(went)); assert.ok(went.bloom! < 40, 'and no barrage')
  // Six parts of a song in a row never have the same leaders twice running.
  const parts = new Night(), order: string[] = []
  for (let i = 0; i < 12; i++) { parts.hear({ section: i, intensity: 0.4 }, 9, t => t < DT ? ['section'] : []); order.push(Object.entries(parts.show.share).filter(([, v]) => v > 0.95).map(([k]) => k).sort().join()) }
  for (let i = 1; i < order.length; i++) assert.notEqual(order[i], order[i - 1]); assert.ok(new Set(order).size >= 4, order.join(' | '))
  for (const p of PROGRAMMES) assert.ok(p.length >= 2); assert.ok(BEHIND > 0.3)
})

test('nothing overhead can flash: no light rises more than three times in a second, and reduced flashing only lets it swell', () => {
  const all: Partial<Resonance> = { low: 1, hitMid: 1, hitLow: 1, treble: 1, intensity: 1, noteSure: 1, chroma: notes(0, 4, 7), note: 0 }, sharp = (): ResonanceEvent[] => ['hit-low', 'hit-mid', 'note', 'drop', 'section', 'crescendo']
  for (const soft of [false, true]) {
    const night = new Night(chosen('rave', { soft })), rises: Record<string, number[]> = {}, was: Record<string, number> = {}, up: Record<string, boolean> = {}; let t = 0, steepest = 0
    night.hear(all, 12, sharp, () => {
      t += DT; const { show } = night, now: Record<string, number> = {}
      show.rings.forEach((r, i) => { now['ring' + i] = show.ringLit(r) }); show.blooms.forEach((b, i) => { now['bloom' + i] = show.shows(b).lit })
      for (const [id, v] of Object.entries(now)) { const d = v - (was[id] ?? 0); steepest = Math.max(steepest, d); if (d > 0.002 && !up[id]) { up[id] = true; (rises[id] ??= []).push(t) } else if (d < -0.002) up[id] = false; was[id] = v }
    })
    for (const [id, at] of Object.entries(rises)) for (const from of at) assert.ok(at.filter(x => x >= from && x < from + 1000).length <= 3, id)
    if (soft) { assert.equal(night.show.went.ring, undefined); assert.ok(steepest < 0.04, `${steepest}`) } else assert.ok(night.show.went.ring! <= 18)
  }
})

test('with effects off or no music the sky rests, and leaving puts everything away', () => {
  const off = new Night({ ...FULL_PROFILE, reacting: false }).hear({ low: 1, intensity: 1, noteSure: 1, chroma: notes(3) }, 4, () => ['hit-low', 'hit-mid', 'note', 'drop']); assert.deepEqual(off.went, {}); assert.ok(off.notes.every(n => n === 0) && off.now.veils === 0)
  const night = new Night(); night.hear({ intensity: 1, low: 1, noteSure: 1, chroma: notes(2) }, 5, () => ['hit-low', 'hit-mid']); night.hear({ ...SILENCE }, 16); assert.ok(night.show.now.veils < 0.02 && night.show.blooms.every(b => night.show.shows(b).lit === 0))
  night.show.leave(); assert.equal(night.rack.list().length, 0); night.show.mount(night.rack); assert.equal(night.rack.list().length, 6); assert.equal(night.rack.cost().draws, 1)
})

test('somebody can send one up themselves: it goes where they point, opens in tune, stays, and makes room for the next', () => {
  const night = new Night(), { show } = night, sent: number[] = [], opened: { at: V3; note: number }[] = []
  show.onSend = (_from, note) => sent.push(note); show.onOpen = (at, note) => opened.push({ at: [...at], note })
  assert.equal(show.launch([0, 1.4, 0], [0, 0.1, 1]), false, 'straight ahead is not the sky'); assert.equal(show.launch([0, 1.4, 0], [0, -1, 0]), false)
  assert.equal(show.launch([0, 1.4, 0], [0.5, 1, 0.8]), true); night.hear({ active: 1, harmony: notes(2, 6, 9) }, 3)
  assert.equal(opened.length, 1); const [x, y, z] = opened[0]!.at; assert.ok(y > SKY_STYLES.abyssal.low && y < SKY_STYLES.abyssal.high); assert.ok(Math.abs(x / z - 0.5 / 0.8) < 0.02 && z > 0)
  assert.equal(opened[0]!.note, sent[0]); const mine = () => show.blooms.filter(b => b.kept && b.age < b.life)
  assert.equal(mine().length, 1); night.hear({}, 10); assert.ok(show.shows(mine()[0]!).lit > 0.2, 'still there after ten seconds')
  // Music blooms round it and never takes its place.
  night.hear({ intensity: 1, hitMid: 1 }, 12, () => ['drop', 'hit-mid']); assert.equal(mine().length, 1)
  for (let i = 0; i < KEPT + 3; i++) { show.launch([0, 1.4, 0], [Math.sin(i), 1.2, Math.cos(i)]); night.hear({}, 2.5) }
  assert.ok(mine().length <= KEPT + 1, `${mine().length}`); night.hear({}, KEPT_LIFE + 3); assert.equal(mine().length, 0)
  assert.ok([2, 6, 9].includes(inTune(notes(2, 6, 9), 5))); assert.ok([0, 2, 4, 7, 9].includes(inTune(null, 8)))
})

const STYLE: FloaterStyle = { look: 'bubble', many: 12, size: [0.13, 0.3], middle: [0, 0], ring: [2.5, 8], high: [1, 2.2], glides: 1.3, lifts: 0.9 }
const drift = (f: Floaters, seconds: number, eyes: V3 = [0, 1.6, 0], sound = { ...AWAKE }) => { for (let t = 0; t < seconds * 1000; t += DT) f.step(DT, eyes, sound) }
test('what floats stays about, at the height of a hand, out of the ground and out of people', () => {
  const f = new Floaters({ ...STYLE, ground: (x, z) => 0.05 * x + 0.02 * z }); for (let i = 0; i < 6; i++) { drift(f, 10, [Math.sin(i) * 4, 1.6, Math.cos(i) * 4]); for (const b of f.all) { assert.ok(b.at.every(Number.isFinite)); assert.ok(Math.hypot(b.at[0] - b.home[0], b.at[2] - b.home[2]) < 3.5 && b.at[1] > 0.05 && b.at[1] < 4, b.at.join()) } }
})
test('a hand that comes into one hits it once, as hard as it was going, and a jump of the tracking hits nothing', () => {
  const f = new Floaters(STYLE), hits: { hard: number; side: string | null }[] = []; f.onHit = (_at, _note, hard, side) => hits.push({ hard, side }); drift(f, 1)
  const ball = f.all[0]!, [x, y, z] = ball.at, dt = DT / 1000
  for (let i = 0; i < 40; i++) { f.touch([{ side: 'left', at: [x - 0.8 + i * dt * 1.5, y, z] }], dt); f.step(DT, [0, 1.6, -9], AWAKE) }
  assert.equal(hits.length, 1); assert.equal(hits[0]!.side, 'left'); assert.ok(ball.at[0] > x + 0.2, 'and it is off'); assert.ok(ball.lit > 0.3 && !ball.flies)
  f.touch([], dt); const other = f.all[4]!; f.touch([{ side: 'right', at: [other.at[0], other.at[1] - 5, other.at[2]] }], dt); f.touch([{ side: 'right', at: [...other.at] }], dt); assert.equal(hits.length, 1, 'five metres in a frame is no blow')
})
test('one that is hit hard and upward sails into the sky, opens there, and comes back', () => {
  const f = new Floaters(STYLE), opened: V3[] = []; f.onOpen = at => opened.push(at); drift(f, 1)
  const ball = f.all[2]!, [x, y, z] = ball.at, dt = DT / 1000
  for (let i = 0; i < 20; i++) f.touch([{ side: 'left', at: [x, y - 0.75 + i * dt * (HARD + 1.5), z] }], dt)
  assert.ok(ball.flies); drift(f, 4); assert.equal(opened.length, 1); assert.ok(opened[0]![1] > OPENS_AT); assert.equal(ball.there, 0); drift(f, 14); assert.ok(ball.there > 0.9 && !ball.flies && Math.hypot(ball.at[0] - ball.home[0], ball.at[2] - ball.home[2]) < 2)
  // Pointed at and pressed, from a distance.
  const next = f.all[5]!, from = [next.at[0], next.at[1], next.at[2] - 4], was = next.at[2]; assert.equal(f.find(from, [0, 0, 1])?.floater, next); assert.ok(f.poke(from, [0, 0, 1], 'right')); drift(f, 0.6); assert.ok(next.at[2] > was + 0.5); assert.equal(f.poke([0, 40, 0], [0, 1, 0]), false)
})
