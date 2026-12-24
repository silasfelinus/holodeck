// The Resonance Engine on synthetic, original music through the same spectra
// two Web Audio AnalyserNodes produce, and on the repository's own songs.
// Timings here are the model's own; real headset latency still needs measuring
// on a Quest 2.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CAREFUL_EVERY_MS, CAREFUL_FFT, CAREFUL_MAX_DB, CAREFUL_MIN_DB, EffectRack, FLASH_LEVEL, FLOOR_RIPPLES, FULL_PROFILE, FlashGuard, GLOWING_TRIM, HueEase,
  LIVING_SKY, MAX_BRIGHTNESS_SWING, MAX_FLASHES_PER_SECOND, PITCH_HUES, PitchReader, QUICK_FFT, QUICK_MAX_DB, QUICK_MIN_DB, RAINBOW, ROOM_LIGHT,
  ResonanceEngine, SILENCE, bandLevel, chordColors, concentration, defineEffect, noteColor, strongest, worldHue, BANDS,
} from '../packages/resonance/index.ts'
import type { Resonance, ResonanceEvent } from '../packages/resonance/index.ts'
import { heroSong } from '../packages/hero/songs.ts'
import { beatTime, timeBeat } from '../packages/hero/tempo.ts'

const RATE = 44100
const FPS = 72

// ---- Synthetic sound ----
const tables = new Map<number, { cos: Float64Array; sin: Float64Array; window: Float64Array; re: Float64Array; im: Float64Array }>()
/** Byte spectrum of the window ending at `end`, as AnalyserNode.getByteFrequencyData gives with no smoothing. */
function spectrum(samples: Float32Array, end: number, n: number, low: number, high: number) {
  let table = tables.get(n)
  if (!table) {
    table = { cos: new Float64Array(n / 2), sin: new Float64Array(n / 2), window: new Float64Array(n), re: new Float64Array(n), im: new Float64Array(n) }
    for (let i = 0; i < n / 2; i++) { table.cos[i] = Math.cos(2 * Math.PI * i / n); table.sin[i] = -Math.sin(2 * Math.PI * i / n) }
    for (let i = 0; i < n; i++) table.window[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / n) + 0.08 * Math.cos(4 * Math.PI * i / n)
    tables.set(n, table)
  }
  const { cos, sin, window, re, im } = table
  for (let i = 0; i < n; i++) { re[i] = (samples[end - n + i] ?? 0) * window[i]!; im[i] = 0 }
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { const t = re[i]!; re[i] = re[j]!; re[j] = t }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size / 2, step = n / size
    for (let start = 0; start < n; start += size) for (let k = 0; k < half; k++) {
      const a = start + k, b = a + half, wr = cos[k * step]!, wi = sin[k * step]!
      const tr = re[b]! * wr - im[b]! * wi, ti = re[b]! * wi + im[b]! * wr
      re[b] = re[a]! - tr; im[b] = im[a]! - ti; re[a] = re[a]! + tr; im[a] = im[a]! + ti
    }
  }
  const out = new Uint8Array(n / 2)
  for (let k = 0; k < n / 2; k++) {
    const db = 10 * Math.log10((re[k]! ** 2 + im[k]! ** 2) / n / n + 1e-24)
    out[k] = Math.max(0, Math.min(255, Math.round(255 * (db - low) / (high - low))))
  }
  return out
}
const quickAt = (samples: Float32Array, end: number) => spectrum(samples, end, QUICK_FFT, QUICK_MIN_DB, QUICK_MAX_DB)
const carefulAt = (samples: Float32Array, end: number) => spectrum(samples, end, CAREFUL_FFT, CAREFUL_MIN_DB, CAREFUL_MAX_DB)

let seed = 7
const noise = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 2 ** 31 - 1 }
const silence = (seconds: number) => new Float32Array(Math.round(seconds * RATE))
/** A note with overtones, as an instrument has. */
function play(samples: Float32Array, midi: number, from: number, to: number, volume = 0.1, overtones = [1, 0.6, 0.45, 0.3, 0.2]) {
  const hz = 440 * 2 ** ((midi - 69) / 12), start = Math.round(from * RATE), end = Math.min(samples.length, Math.round(to * RATE))
  for (let h = 0; h < overtones.length; h++) for (let i = start; i < end; i++) {
    const t = (i - start) / RATE
    samples[i]! += volume * overtones[h]! * Math.min(1, t / 0.01, (to - from - t) / 0.02) * Math.sin(2 * Math.PI * hz * (h + 1) * t)
  }
  return samples
}
function kick(samples: Float32Array, at: number, volume = 0.7) {
  for (let i = 0, start = Math.round(at * RATE); i < RATE * 0.12 && start + i < samples.length; i++) { const t = i / RATE; samples[start + i]! += volume * Math.exp(-t * 32) * Math.sin(2 * Math.PI * 62 * t) }
}
function hat(samples: Float32Array, at: number, volume = 0.25) {
  let last = 0
  for (let i = 0, start = Math.round(at * RATE); i < RATE * 0.05 && start + i < samples.length; i++) { const n = noise(); samples[start + i]! += volume * Math.exp(-i / RATE * 90) * (n - last); last = n }
}
function clickTrack(seconds: number, periodMs: number, firstMs = 300) {
  const samples = silence(seconds), clicks: number[] = []
  for (let at = firstMs; at < seconds * 1000 - 50; at += periodMs) {
    clicks.push(at)
    const start = Math.round(at * RATE / 1000)
    for (let i = 0; i < RATE * 0.09 && start + i < samples.length; i++) {
      const t = i / RATE
      samples[start + i]! += 0.8 * Math.exp(-t * 40) * Math.sin(2 * Math.PI * 62 * t) + 0.15 * Math.exp(-t * 120) * Math.sin(2 * Math.PI * 1800 * t)
    }
  }
  // A quiet bed underneath, so it is not a perfect silence between clicks.
  for (let i = 0; i < samples.length; i++) samples[i]! += noise() * 0.001
  return { samples, clicks }
}
type Frame = { t: number; sound: Resonance }
function run(samples: Float32Array | null, seconds: number, { offsetMs = 0, engine = new ResonanceEngine(), startMs = 0, careful = true, piece = 'a' } = {}): Frame[] {
  const frames: Frame[] = []
  let read = -Infinity
  for (let f = 0; f * 1000 / FPS < seconds * 1000; f++) {
    const t = f * 1000 / FPS, end = Math.round(t * RATE / 1000), due = careful && !!samples && t - read >= CAREFUL_EVERY_MS
    if (due) read = t
    const sound = engine.update({ quick: samples && quickAt(samples, end), careful: due ? carefulAt(samples!, end) : null,
      sampleRate: RATE, nowMs: startMs + t, position: t / 1000, offsetMs, piece })
    frames.push({ t: startMs + t, sound: { ...sound, chroma: sound.chroma.slice(), harmony: sound.harmony.slice(), signature: sound.signature.slice() } })
  }
  return frames
}
/** Frame times where the beat rises through half height. */
function pulses(frames: Frame[]) {
  const out: number[] = []
  for (let i = 1; i < frames.length; i++) if (frames[i]!.sound.beat >= 0.5 && frames[i - 1]!.sound.beat < 0.5) out.push(frames[i]!.t)
  return out
}
const times = (frames: Frame[], event: ResonanceEvent) => frames.filter(f => f.sound.events.includes(event)).map(f => f.t / 1000)
const nearest = (t: number, list: number[]) => list.reduce((best, x) => Math.abs(x - t) < Math.abs(best - t) ? x : best, Infinity)
const mostInASecond = (list: number[]) => Math.max(0, ...list.map(t => list.filter(x => x >= t && x < t + 1000).length))

// ---- What it hears ----
test('bands follow where the sound is: a sweep moves from bass to treble', () => {
  const samples = silence(6)
  let phase = 0
  for (let i = 0; i < samples.length; i++) { phase += 2 * Math.PI * 40 * Math.pow(200, i / samples.length) / RATE; samples[i] = 0.5 * Math.sin(phase) }
  const at = (s: number, band: keyof typeof BANDS) => bandLevel(quickAt(samples, Math.round(s * RATE)), RATE, BANDS[band])
  assert.ok(at(0.4, 'low') > at(0.4, 'mid') && at(0.4, 'low') > at(0.4, 'treble'))
  assert.ok(at(3.2, 'mid') > at(3.2, 'treble'))
  assert.ok(at(5.6, 'treble') > at(5.6, 'low'))
  const frames = run(samples, 6), sound = (s: number) => frames[Math.round(s * FPS)]!.sound
  assert.ok(sound(0.6).low > sound(0.6).treble && sound(5.7).treble > sound(5.7).low && sound(5.7).active > 0.95)
  assert.equal(pulses(frames).length <= 2, true, 'a smooth sweep is not a run of beats')
})

test('sub-bass is told apart from bass', () => {
  const tone = (hz: number) => silence(1).map((_, i) => 0.4 * Math.sin(2 * Math.PI * hz * i / RATE))
  const read = (hz: number) => { const s = carefulAt(tone(hz), RATE); return { sub: bandLevel(s, RATE, BANDS.sub), bass: bandLevel(s, RATE, BANDS.bass) } }
  assert.ok(read(38).sub > read(38).bass + 0.2, JSON.stringify(read(38)))
  assert.ok(read(110).bass > read(110).sub + 0.2, JSON.stringify(read(110)))
})

test('all twelve notes are known by name, whatever the octave, overtones and all', () => {
  for (let pitch = 0; pitch < 12; pitch++) for (const octave of [48, 60, 72]) {
    const heard = new PitchReader().read(carefulAt(play(silence(0.4), octave + pitch, 0, 0.4), Math.round(0.35 * RATE)), RATE)
    assert.equal(strongest(heard.chroma), pitch, 'midi ' + (octave + pitch))
    assert.ok(heard.clarity > 0.5, 'clear: ' + heard.clarity)
  }
})

test('a chord shows its own notes, and drums and hiss show none', () => {
  const chord = silence(0.5)
  for (const midi of [57, 60, 64]) play(chord, midi, 0, 0.5)
  const heard = new PitchReader().read(carefulAt(chord, Math.round(0.45 * RATE)), RATE)
  const three = [...heard.chroma.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([pitch]) => pitch).sort((a, b) => a - b)
  assert.deepEqual(three, [0, 4, 9], 'A minor is A, C and E')
  const hiss = silence(3).map(() => noise() * 0.3)
  const frames = run(hiss, 3)
  assert.ok(frames.at(-1)!.sound.noteSure < 0.2, 'hiss has no note: ' + frames.at(-1)!.sound.noteSure)
  assert.equal(concentration(new Float32Array(12).fill(1)) < 1e-6, true)
})

test('a recording that is not tuned to A = 440 is followed', () => {
  // B with its fifth and octave, most of a quarter tone flat, as an old tape can be.
  const reader = new PitchReader(), samples = silence(4)
  for (const midi of [59, 66, 71]) play(samples, midi - 0.4, 0, 4)
  for (let i = 0; i < 60; i++) reader.read(carefulAt(samples, Math.round((0.3 + i * 0.05) * RATE)), RATE)
  assert.ok(Math.abs(reader.tuning + 0.4) < 0.05, 'tuning ' + reader.tuning)
  assert.equal(strongest(reader.read(carefulAt(samples, 3 * RATE), RATE).chroma), 11)
})

test('the leading note follows a melody without flicker, and each piece keeps a look of its own', () => {
  const melody = [60, 64, 67, 72, 69, 65, 62, 67], samples = silence(8)
  melody.forEach((midi, i) => play(samples, midi, i, i + 1))
  const engine = new ResonanceEngine(), frames = run(samples, 8, { engine })
  melody.forEach((midi, i) => assert.equal(frames[Math.round((i + 0.7) * FPS)]!.sound.note, midi % 12, 'note ' + i))
  assert.ok(times(frames, 'note').length <= melody.length + 1, 'changes: ' + times(frames, 'note').length)
  const look = frames.at(-1)!.sound.signature
  assert.ok(Math.abs(look.reduce((a, b) => a + b, 0) - 1) < 1e-3)
  assert.equal(strongest(look), 0, 'C and G lead this one: ' + [...look].map(v => v.toFixed(2)))
  // Another piece starts from nothing.
  const other = run(play(silence(2), 66, 0, 2), 2, { engine, startMs: 8000, piece: 'b' })
  assert.equal(strongest(other.at(-1)!.sound.signature), 6)
  assert.ok(other.at(-1)!.sound.signature[0]! < 0.05)
})

test('drums are heard apart: kick low, hi-hat high', () => {
  const samples = silence(4)
  for (let i = 0; i < 4; i++) { kick(samples, 0.5 + i); hat(samples, 1 + i) }
  const frames = run(samples, 4), low = times(frames, 'hit-low'), high = times(frames, 'hit-high')
  for (let i = 0; i < 4; i++) assert.ok(low.some(t => t - (0.5 + i) >= 0 && t - (0.5 + i) < 0.06), 'kick ' + i + ': ' + low)
  for (let i = 0; i < 3; i++) assert.ok(high.some(t => t - (1 + i) >= 0 && t - (1 + i) < 0.06), 'hat ' + i + ': ' + high)
  assert.ok(low.length <= 5, 'the hi-hat is no kick: ' + low)
})

// ---- Beats ----
test('silence makes no beats, and everything eases back to calm when the sound stops', () => {
  const quiet = run(silence(4), 4)
  assert.equal(pulses(quiet).length, 0)
  assert.ok(quiet.every(f => f.sound.active < 0.05 && f.sound.beat === 0 && f.sound.calm > 0.95 && !f.sound.events.length))
  const { samples } = clickTrack(4, 500), engine = new ResonanceEngine()
  const playing = run(samples, 4, { engine })
  assert.ok(playing.at(-1)!.sound.active > 0.9)
  const stopped = run(null, 5, { engine, startMs: 4000 }), after = (s: number) => stopped[Math.round(s * FPS)]!.sound
  assert.ok(after(0.5).active < playing.at(-1)!.sound.active && after(0.5).active > 0.4, 'eases, does not snap')
  assert.ok(after(4.9).active < 0.05 && after(4.9).low < 0.01 && after(4.9).beat < 0.05 && after(4.9).calm > 0.95)
  assert.deepEqual([...times(playing, 'start'), ...times(stopped, 'silence')].length, 2)
})

test('a click track gives one beat per click, on time, and finds the tempo', () => {
  for (const period of [500, 640, 400]) {
    const { samples, clicks } = clickTrack(10, period), frames = run(samples, 10, { careful: false }), seen = pulses(frames)
    const steady = seen.filter(t => t > 4500), expected = clicks.filter(t => t > 4500 && t < 9900)
    assert.ok(Math.abs(steady.length - expected.length) <= 1, steady.length + ' beats for ' + expected.length + ' clicks')
    const errors = steady.map(t => t - nearest(t, clicks))
    assert.ok(errors.every(e => Math.abs(e) < 35), 'within 35 ms of each click in the model: ' + JSON.stringify(errors.map(Math.round)))
    assert.ok(Math.abs(frames.at(-1)!.sound.bpm! - 60000 / period) < 1.5, String(frames.at(-1)!.sound.bpm))
    assert.ok(frames.at(-1)!.sound.beatSure > 0.4)
    // The first beats follow detection, before any tempo is known.
    const first = seen.filter(t => t < 2000)
    assert.ok(first.length >= 2 && first.every(t => t - nearest(t, clicks) >= 0 && t - nearest(t, clicks) < 45))
  }
})

test('the manual beat offset moves beats later, and earlier once the tempo is steady', () => {
  const { samples, clicks } = clickTrack(9, 500)
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const error = (offsetMs: number) => mean(pulses(run(samples, 9, { offsetMs, careful: false })).filter(t => t > 4500).map(t => t - nearest(t, clicks)))
  const base = error(0)
  assert.ok(Math.abs(error(80) - base - 80) < 20, 'later by about 80 ms')
  assert.ok(Math.abs(error(-60) - base + 60) < 20, 'earlier by about 60 ms, by prediction')
})

/** The first `seconds` of one of the repository's own songs, plainly synthesised. */
function perform(id: string, seconds: number) {
  const song = heroSong(id)!, samples = silence(seconds), at = (beat: number) => beatTime(song.tempo, beat)
  for (const e of song.events) {
    const from = at(e.beat)
    if (from >= seconds) continue
    if (e.voice === 'kick' || e.voice === 'gran' || e.voice === 'tom') kick(samples, from, 0.35 * e.velocity)
    else if (e.voice === 'hat' || e.voice === 'snare' || e.voice === 'clap' || e.voice === 'crash') hat(samples, from, 0.12 * e.velocity)
    else if (e.voice !== 'cannon') play(samples, e.midi, from, Math.max(from + 0.06, at(e.beat + e.length)), 0.05 * e.velocity)
  }
  return { song, samples }
}
test('real arrangements keep their tempo and beat, off-beats, eighth notes and all', () => {
  for (const id of ['bovine-intervention', 'galop', 'rakes-of-marshmallow']) {
    const { song, samples } = perform(id, 24), frames = run(samples, 24, { careful: false }).filter(f => f.t > 9000)
    const right = frames.filter(f => { const b = Math.floor(timeBeat(song.tempo, f.t / 1000)), bpm = 60 / (beatTime(song.tempo, b + 1) - beatTime(song.tempo, b)); return f.sound.bpm !== null && Math.abs(f.sound.bpm / bpm - 1) < 0.05 })
    assert.ok(right.length / frames.length > 0.85, id + ' tempo right for ' + right.length / frames.length)
    const beats = times(frames, 'beat'), on = beats.filter(t => Math.abs(beatTime(song.tempo, Math.round(timeBeat(song.tempo, t))) - t) < 0.08)
    assert.ok(on.length / beats.length > 0.85, id + ' on the beat ' + on.length + ' of ' + beats.length)
  }
})

// ---- The shape of a piece ----
test('a change in the music is a new section, close to when it happens, and a steady groove is not', () => {
  const samples = silence(26)
  for (let t = 0; t < 26; t += 0.5) { if (t >= 14) { kick(samples, t); hat(samples, t + 0.25) } play(samples, t < 14 ? 60 + (t * 2 % 3) * 4 : 57 + (t * 2 % 3) * 5, t, t + 0.45, t < 14 ? 0.05 : 0.12) }
  const sections = times(run(samples, 26), 'section')
  assert.equal(sections.length, 1, 'sections at ' + sections)
  assert.ok(sections[0]! >= 14 && sections[0]! < 17.5, 'heard at ' + sections[0])
})

test('a long steady rise builds to a crescendo; one step up does not', () => {
  const swell = (level: (t: number) => number) => {
    const samples = silence(18)
    for (let t = 0; t < 18; t += 0.5) for (const midi of [48, 55, 60, 64]) play(samples, midi, t, t + 0.48, 0.12 * level(t))
    return run(samples, 18)
  }
  const rising = swell(t => 10 ** ((Math.min(t, 16) - 16) * 1.3 / 20))
  assert.ok(times(rising, 'crescendo').length === 1, 'once: ' + times(rising, 'crescendo'))
  assert.ok(Math.max(...rising.map(f => f.sound.build)) > 0.7)
  assert.ok(rising[Math.round(16.5 * FPS)]!.sound.intensity > rising[Math.round(5 * FPS)]!.sound.intensity + 0.2, 'and the music is bigger at the top')
  assert.deepEqual(times(swell(t => t < 9 ? 0.25 : 1), 'crescendo'), [])
})

test('a stall, a short pause and a seek leave the section alone; two seconds of silence end the music', () => {
  const samples = silence(12)
  for (let t = 0; t < 12; t += 0.5) { kick(samples, t); play(samples, 57 + (t * 2 % 3) * 5, t, t + 0.45) }
  const engine = new ResonanceEngine(), frames = run(samples, 12, { engine }), before = frames.at(-1)!.sound
  const quiet = (nowMs: number) => engine.update({ quick: null, sampleRate: RATE, nowMs, position: 12, piece: 'a' })
  assert.ok(!quiet(12_014).events.includes('silence'), 'one empty frame')
  const again = engine.update({ quick: quickAt(samples, 11.9 * RATE), careful: null, sampleRate: RATE, nowMs: 12_028, position: 3, piece: 'a' })
  assert.ok(!again.events.includes('start'), 'and the music is simply still there')
  assert.equal(again.section, before.section)
  assert.ok(again.sectionAge >= before.sectionAge, 'the section goes on, though the listener went back nine seconds')
  const ends: string[] = []
  for (let ms = 12_042; ms < 15_000; ms += 14) ends.push(...quiet(ms).events.filter(e => e !== 'beat'))
  assert.deepEqual(ends, ['silence'])
})

test('a steady tempo is held, and no tempo means not sure of one', () => {
  const held = run(clickTrack(14, 500).samples, 14, { careful: false }).filter(f => f.t > 5000).map(f => f.sound.bpm)
  assert.ok(held.every(v => v !== null && Math.abs(v - 120) < 2), 'held throughout')
  const free = silence(12)
  for (const t of [0.4, 1.3, 1.75, 3.1, 3.9, 5.35, 6.0, 7.45, 8.1, 9.6, 10.2, 11.5]) kick(free, t)
  assert.ok(run(free, 12, { careful: false }).every(f => f.sound.bpm !== null || f.sound.beatSure < 0.35))
})

test('without the careful ear there is still a beat, and no guess at notes', () => {
  const samples = play(silence(4), 60, 0, 4)
  for (let t = 0.3; t < 4; t += 0.5) kick(samples, t)
  const last = run(samples, 4, { careful: false }).at(-1)!.sound
  assert.ok(last.active > 0.9 && last.low > 0 && last.sub === last.bass)
  assert.equal(last.note, null)
  assert.equal(last.noteSure, 0)
})

// ---- Colour ----
test('twelve notes, twelve colours, and a world palette never reorders them', () => {
  assert.equal(new Set(PITCH_HUES).size, 12)
  assert.equal(new Set(PITCH_HUES.map((_, pitch) => noteColor(pitch).map(v => v.toFixed(2)).join())).size, 12)
  for (const pull of [0, 0.5, 0.9]) for (const center of [0, 200, 310]) {
    const hues = PITCH_HUES.map(h => worldHue(h, { ...RAINBOW, center, pull }))
    let around = 0
    for (let i = 0; i < 12; i++) { const step = (hues[(i + 1) % 12]! - hues[i]! + 360) % 360; assert.ok(step > 0 && step < 180, 'in order at ' + i); around += step }
    assert.ok(Math.abs(around - 360) < 1e-6, 'once round the circle')
  }
  const chord = new Float32Array(12); chord[0] = 1; chord[4] = 0.7; chord[7] = 0.6; chord[2] = 0.1
  assert.deepEqual(chordColors(chord).map(n => n.pitch), [0, 4, 7])
  assert.deepEqual(chordColors(new Float32Array(12)), [])
})

test('colour glides the short way round and never flashes', () => {
  const ease = new HueEase()
  ease.update(350, 1, 16)
  assert.equal(ease.hue, 350, 'nothing showed yet, so it starts there')
  for (let i = 0; i < 200; i++) ease.update(350, 1, 16)
  let last = ease.hue
  for (let i = 0; i < 400; i++) {
    ease.update(20, 1, 16)
    const step = (ease.hue - last + 540) % 360 - 180
    assert.ok(step >= 0 && step < 1, 'step ' + step)
    last = ease.hue
  }
  assert.ok(Math.abs(ease.hue - 20) < 1)
  for (let i = 0; i < 400; i++) ease.update(null, 0, 16)
  assert.ok(ease.amount < 0.01)
})

// ---- The flash limit and the effects ----
test('a hard limit of three full-field flashes a second, whatever the music', () => {
  // Eight clicks a second, far faster than the limit.
  const frames = run(clickTrack(6, 125).samples, 6, { careful: false })
  assert.ok(mostInASecond(times(frames, 'beat').map(t => t * 1000)) <= MAX_FLASHES_PER_SECOND)
  // Directly: a beat every 100 ms for three seconds.
  const guard = new FlashGuard(), seen: number[] = []
  let above = false
  for (let t = 0; t < 3000; t += 10) {
    const value = guard.limit((t % 100) < 30 ? 1 : 0, t)
    if (value >= FLASH_LEVEL && !above) seen.push(t)
    above = value >= FLASH_LEVEL
  }
  assert.ok(mostInASecond(seen) <= MAX_FLASHES_PER_SECOND && seen.length >= 6)
})

const loud: Resonance = { ...SILENCE, active: 1, calm: 0, beat: 1, energy: 1, low: 1, bass: 1, sub: 1, events: ['beat'] }
test('brightness swing is capped at every strength', () => {
  for (const [spec, cap] of [[LIVING_SKY, MAX_BRIGHTNESS_SWING], [ROOM_LIGHT, MAX_BRIGHTNESS_SWING / 2]] as const) for (const strength of [0, 0.25, 1, 7, Number.NaN]) {
    const rack = new EffectRack()
    let seen = -1
    rack.mount(spec, ({ values }) => { seen = values.brightness })
    rack.update(loud, { ...FULL_PROFILE, strength }, 16)
    assert.ok(seen >= 0 && seen <= cap + 1e-9, strength + ' -> ' + seen)
    if (!(strength > 0)) assert.equal(seen, 0)
  }
  assert.ok(MAX_BRIGHTNESS_SWING <= 0.2)
})

test('an effect that fills the view cannot be declared on anything that could flash', () => {
  const cost = { draws: 1, triangles: 2, particles: 0 }
  const make = (more: object) => () => defineEffect({ id: 'test-effect', label: 'Test', follows: 'Test', channels: {}, cost, ...more } as Parameters<typeof defineEffect>[0])
  assert.doesNotThrow(make({ fullField: true, channels: { brightness: { mix: { beat: 1 }, peak: 0.2 } }, fires: { on: ['section'] } }))
  assert.throws(make({ fullField: true, channels: { glow: { mix: { hitHigh: 1 } } } }), /may not follow hitHigh/)
  assert.throws(make({ fullField: true, fires: { on: ['hit-low'] } }), /may not fire on hit-low/)
  assert.throws(make({ fullField: true, channels: { brightness: { mix: { beat: 1 }, peak: 0.5 } } }), /too far/)
  assert.throws(make({ fullField: true, channels: { glow: { mix: { beat: 1 }, peak: 5 } } }), /too far/)
  assert.doesNotThrow(make({ fullField: true, channels: { height: { mix: { intensity: 1 }, peak: 5, light: false } } }))
  assert.throws(make({ channels: { glow: { mix: { loudness: 1 } } } }), /unknown signal/)
  assert.throws(make({ fires: { on: ['hit-low'], when: { lowe: 0.4 } } }), /unknown signal: lowe/)
  assert.throws(make({ id: 'No Spaces' }), /id/)
  assert.throws(make({ cost: { ...cost, particles: -1 } }), /cost/)
})

test('the rack eases channels, fires bursts apart, answers a person\'s settings and adds up the cost', () => {
  const rack = new EffectRack()
  const puff = defineEffect({ id: 'spore-puff', label: 'Spores puff', follows: 'Kick drums.', cost: { draws: 1, triangles: 200, particles: 64 },
    channels: { size: { mix: { low: 1 }, rest: 0.2, peak: 1, up: 50, down: 400 } }, fires: { on: ['hit-low'], gapMs: 300, when: { low: 0.4 } } })
  let fired = 0, size = 0
  const away = rack.mount(puff, frame => { size = frame.values.size; if (frame.fired) fired++ })
  rack.mount(GLOWING_TRIM, () => {}); rack.mount(FLOOR_RIPPLES, () => {})
  assert.throws(() => rack.mount(puff, () => {}), /already here/)
  assert.equal(rack.cost().particles, 64)
  const hit: Resonance = { ...loud, events: ['hit-low'] }
  for (let i = 0; i < 60; i++) rack.update(hit, FULL_PROFILE, 10)
  assert.equal(fired, 2, 'every 300 ms at most')
  assert.ok(size > 0.99)
  rack.update({ ...SILENCE }, FULL_PROFILE, 40)
  assert.ok(size > 0.85, 'falls slowly')
  for (let i = 0; i < 200; i++) rack.update(hit, { ...FULL_PROFILE, bass: 0.3 }, 20)
  assert.equal(fired, 2, 'too little bass left to set it off')
  assert.ok(Math.abs(size - (0.2 + 0.8 * 0.3)) < 0.01)
  for (let i = 0; i < 200; i++) rack.update(hit, { ...FULL_PROFILE, reacting: false }, 20)
  assert.ok(Math.abs(size - 0.2) < 1e-3 && fired === 2, 'reduced effects: at rest')
  away()
  assert.deepEqual(rack.list().map(e => e.id), ['glowing-trim', 'floor-ripples'])
})
