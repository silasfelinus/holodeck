// Sound for the Resonance Engine's tests, made here: plain synthesis, the
// spectra two Web Audio AnalyserNodes would give, and a set of pieces. The
// repository's own songs are used, and well-known tunes long out of copyright.
import { CAREFUL_FFT, CAREFUL_MAX_DB, CAREFUL_MIN_DB, QUICK_FFT, QUICK_MAX_DB, QUICK_MIN_DB } from '../../packages/resonance/index.ts'
import { HERO_SONGS, heroSong } from '../../packages/hero/songs.ts'
import { tune } from '../../packages/hero/notation.ts'
import type { SongEvent } from '../../packages/hero/notation.ts'
import { beatTime } from '../../packages/hero/tempo.ts'
import type { TempoMap } from '../../packages/hero/tempo.ts'

export const RATE = 44100

const tables = new Map<number, { cos: Float64Array; sin: Float64Array; window: Float64Array; re: Float64Array; im: Float64Array }>()
/** Byte spectrum of the window ending at `end`, as AnalyserNode.getByteFrequencyData gives with no smoothing. */
export function spectrum(samples: Float32Array, end: number, n: number, low: number, high: number) {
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
export const quickAt = (samples: Float32Array, end: number) => spectrum(samples, end, QUICK_FFT, QUICK_MIN_DB, QUICK_MAX_DB)
export const carefulAt = (samples: Float32Array, end: number) => spectrum(samples, end, CAREFUL_FFT, CAREFUL_MIN_DB, CAREFUL_MAX_DB)

let seed = 7
export const noise = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 2 ** 31 - 1 }
export const silence = (seconds: number) => new Float32Array(Math.round(seconds * RATE))
/** A note with overtones, as an instrument has. */
export function play(samples: Float32Array, midi: number, from: number, to: number, volume = 0.1, overtones = [1, 0.6, 0.45, 0.3, 0.2]) {
  const hz = 440 * 2 ** ((midi - 69) / 12), start = Math.round(from * RATE), end = Math.min(samples.length, Math.round(to * RATE))
  for (let h = 0; h < overtones.length; h++) for (let i = start; i < end; i++) {
    const t = (i - start) / RATE
    samples[i]! += volume * overtones[h]! * Math.min(1, t / 0.01, (to - from - t) / 0.02) * Math.sin(2 * Math.PI * hz * (h + 1) * t)
  }
  return samples
}
export function kick(samples: Float32Array, at: number, volume = 0.7) {
  for (let i = 0, start = Math.round(at * RATE); i < RATE * 0.12 && start + i < samples.length; i++) { const t = i / RATE; samples[start + i]! += volume * Math.exp(-t * 32) * Math.sin(2 * Math.PI * 62 * t) }
}
export function hat(samples: Float32Array, at: number, volume = 0.25) {
  let last = 0
  for (let i = 0, start = Math.round(at * RATE); i < RATE * 0.05 && start + i < samples.length; i++) { const n = noise(); samples[start + i]! += volume * Math.exp(-i / RATE * 90) * (n - last); last = n }
}

type Score = { id: string; title: string; key: string; tempo: TempoMap; events: SongEvent[]; beats: number }
const plain = (id: string, title: string, key: string, bpm: number, beats: number, melody: string, chords: string, chordUnit: number): Score =>
  ({ id, title, key, tempo: [{ beat: 0, bpm }], beats, events: [...tune('strings', 0, melody), ...tune('strings', 0, chords, { unit: chordUnit, velocity: 0.45 })] })
/** Tunes from before 1900 with plain chords under them; two are in C major, two in D major and two in A minor, the hardest to tell apart. */
const TUNES: readonly Score[] = [
  plain('twinkle', 'Twinkle, Twinkle', 'C major', 100, 32,
    'C4:2 C4:2 G4:2 G4:2 A4:2 A4:2 G4:4 F4:2 F4:2 E4:2 E4:2 D4:2 D4:2 C4:4 G4:2 G4:2 F4:2 F4:2 E4:2 E4:2 D4:4 G4:2 G4:2 F4:2 F4:2 E4:2 E4:2 D4:4',
    'C3+E3+G3 C3+E3+G3 F3+A3+C4 C3+E3+G3 F3+A3+C4 C3+E3+G3 G2+B2+D3 C3+E3+G3 C3+E3+G3 F3+A3+C4 C3+E3+G3 G2+B2+D3 C3+E3+G3 F3+A3+C4 C3+E3+G3 G2+B2+D3', 2),
  plain('saints', 'When the Saints', 'C major', 126, 32,
    'r:2 C4:2 E4:2 F4:2 G4:8 r:2 C4:2 E4:2 F4:2 G4:8 r:2 C4:2 E4:2 F4:2 G4:4 E4:4 C4:4 E4:4 D4:8',
    'C3+E3+G3:4 C3+E3+G3:4 C3+E3+G3:4 C3+E3+G3:2 G2+B2+D3+F3:2', 2),
  plain('ode', 'Ode to Joy', 'D major', 112, 32,
    'F#4:2 F#4:2 G4:2 A4:2 A4:2 G4:2 F#4:2 E4:2 D4:2 D4:2 E4:2 F#4:2 F#4:3 E4 E4:4 F#4:2 F#4:2 G4:2 A4:2 A4:2 G4:2 F#4:2 E4:2 D4:2 D4:2 E4:2 F#4:2 E4:3 D4 D4:4',
    'D3+A3 A2+E3 B2+D3 A2+C#3 D3+A3 A2+E3 A2+C#3 D3+F#3', 4),
  plain('gymnopedie', 'Gymnopédie No. 1', 'D major', 76, 36,
    'r:24 r:2 F#5:2 A5:2 G5:2 F#5:2 C#5:2 B4:2 C#5:2 D5:2 A4:6 F#4:6 F#4:6',
    'G2 B3+D4+F#4:2 D2 A3+C#4+F#4:2 '.repeat(6), 1),
  plain('frere', 'Frère Jacques', 'F major', 108, 32,
    'F4:2 G4:2 A4:2 F4:2 F4:2 G4:2 A4:2 F4:2 A4:2 Bb4:2 C5:4 A4:2 Bb4:2 C5:4 C5 D5 C5 Bb4 A4:2 F4:2 C5 D5 C5 Bb4 A4:2 F4:2 F4:2 C4:2 F4:4 F4:2 C4:2 F4:4',
    'F2+C3+A3 C3+E3 F2+C3+A3 C3+E3 '.repeat(4), 2),
  plain('minuet', 'Minuet in G', 'G major', 120, 24,
    'D5:2 G4 A4 B4 C5 D5:2 G4:2 G4:2 E5:2 C5 D5 E5 F#5 G5:2 G4:2 G4:2 C5:2 D5 C5 B4 A4 B4:2 C5 B4 A4 G4 F#4:2 G4 A4 B4 G4 A4:6',
    'G3+B3+D4 B2+D3 C3+E3 B2+G3 A2+C3 G2+B2 D3+F#3 D3+A3', 3),
  plain('elise', 'Für Elise', 'A minor', 72, 12,
    'E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 A4:1.5 C4:0.5 E4:0.5 A4:0.5 B4:1.5 E4:0.5 G#4:0.5 B4:0.5 C5:1.5 E4:0.5 E5:0.5 D#5:0.5 E5:0.5 D#5:0.5 E5:0.5 B4:0.5 D5:0.5 C5:0.5 A4:1.5 C4:0.5 E4:0.5 A4:0.5 B4:1.5 E4:0.5 C5:0.5 B4:0.5 A4:3',
    'r:8 A2 E3 A3 r:3 E2 E3 G#3 r:3 A2 E3 A3 r:9 A2 E3 A3 r:3 E2 E3 G#3 r:3 A2 E3 A3', 0.25),
  plain('greensleeves', 'Greensleeves', 'A minor', 132, 48,
    'A4:2 C5:4 D5:2 E5:3 F5 E5:2 D5:4 B4:2 G4:3 A4 B4:2 C5:4 A4:2 A4:3 G#4 A4:2 B4:4 G#4:2 E4:4 A4:2 C5:4 D5:2 E5:3 F5 E5:2 D5:4 B4:2 G4:3 A4 B4:2 C5:3 B4 A4:2 G#4:3 F#4 G#4:2 A4:6 A4:4',
    'A2+E3 A2+E3 G2+D3 G2+B2 A2+E3 A2+C3 E2+B2 E2+G#2 A2+E3 A2+E3 G2+D3 G2+B2 F2+C3 E2+B2 A2+E3 A2+C3', 3),
]
/** Every piece there is to compare: the seven Triangle Hero songs and eight old tunes. */
export const PIECES: readonly { id: string; title: string; key?: string }[] = [...HERO_SONGS.map(({ id, title }) => ({ id, title })), ...TUNES.map(({ id, title, key }) => ({ id, title, key }))]

/** Some seconds of a piece from `from` on, plainly synthesised; the old tunes go round again for as long as asked. */
export function perform(id: string, seconds: number, from = 0, volume = 1) {
  const tuned = TUNES.find(t => t.id === id), song = tuned ?? heroSong(id)!, samples = silence(seconds)
  const at = (beat: number) => beatTime(song.tempo, beat) - from
  for (let round = 0; ; round++) {
    const start = round * song.beats
    if (at(start) >= seconds || (round && !tuned)) break
    for (const e of song.events) {
      const on = at(start + e.beat)
      if (on >= seconds || on < 0) continue
      if (e.voice === 'kick' || e.voice === 'gran' || e.voice === 'tom') kick(samples, on, 0.35 * e.velocity * volume)
      else if (e.voice === 'hat' || e.voice === 'snare' || e.voice === 'clap' || e.voice === 'crash') hat(samples, on, 0.12 * e.velocity * volume)
      else if (e.voice !== 'cannon') play(samples, e.midi, on, Math.max(on + 0.06, at(start + e.beat + e.length)), 0.05 * e.velocity * volume)
    }
  }
  return { song, samples }
}
/** A pop song of our own, squeezed as records are until it is loud all the time: what a level that only knows a peak hears as one long note. */
export function loudRecord(bars = 16, bpm = 112) {
  const B = 60 / bpm, s = silence(bars * 4 * B + 1), at = (b: number, q: number) => (b * 4 + q) * B
  const chords = [[57, 60, 64, 69], [53, 57, 60, 65], [48, 55, 60, 64], [55, 59, 62, 67]], low = [33, 29, 36, 31], tune = [76, 74, 72, 69, 72, 76, 81, 79, 76, 72, 67, 71, 74, 79, 76, 72]
  for (let b = 0; b < bars; b++) {
    const c = chords[b % 4]!, big = b >= 8 && b < 16 || b >= 20 ? 1 : .6
    for (const n of c) { play(s, n, at(b, 0), at(b, 4), .05 * big + .02); play(s, n + 12, at(b, 0), at(b, 4), .02 * big) }
    for (let q = 0; q < 8; q++) play(s, low[b % 4]!, at(b, q / 2), at(b, q / 2 + .48), .22, [1, .7, .4, .2])
    for (let q = 0; q < 4; q++) { kick(s, at(b, q), .55); hat(s, at(b, q + .5), .22); hat(s, at(b, q), .1); if (q % 2) for (let i = 0, o = Math.round(at(b, q) * RATE); i < RATE * .16; i++) s[o + i]! += .3 * Math.exp(-i / RATE * 22) * noise() }
    for (let q = 0; q < 4; q++) play(s, tune[(b * 4 + q) % 16]!, at(b, q), at(b, q + .92), .11, [1, .8, .6, .5, .4, .3, .2])
  }
  // Air and room, then a compressor and a limiter, as at a mastering desk.
  let env = 0, low_ = 0
  for (let i = 0; i < s.length; i++) { low_ += (noise() - low_) * .5; s[i]! += low_ * .02 }
  for (let i = 0; i < s.length; i++) { const v = Math.abs(s[i]!); env += (v - env) * (v > env ? .02 : .00012); s[i] = Math.tanh(s[i]! * (.42 / Math.max(.08, env)) * .9) * .92 }
  return s
}
