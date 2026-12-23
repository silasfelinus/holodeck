// Hearing a real ukulele (owner direction 2026-12-23: "training in sync with
// playing for reals"; his has an output jack). A jack or a microphone gives
// sound, not notes, so this finds the strums in it and which notes each one
// holds: enough to say whether the player strummed on the beat, and on the
// right chord. Works on short pieces of samples as they arrive and keeps a
// quarter of a second. Pure and deterministic, unit tested on plucked strings.
import { pitchClass } from './theory.ts'

/** One strum: when it began, how hard, and how strongly each of the twelve notes rings in it (0..1). */
export type Strum = { at: number; velocity: number; notes: number[] }

/** Seconds of a strum that are listened to: long enough to tell neighbouring notes apart, short enough for eighths. */
const LISTEN = 0.2
/** The pick's own click says nothing about the chord. */
const SKIP = 0.02
/** Strums nearer than this are one. */
const APART = 0.12
/** The notes a ukulele's strings begin on, up to the seventh fret and five more. */
const LOWEST = 59, HIGHEST = 81

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** How strongly a sound holds one frequency (Goertzel, over a Hann window). */
function strength(samples: Float32Array, rate: number, frequency: number): number {
  const w = 2 * Math.PI * frequency / rate, c = 2 * Math.cos(w), n = samples.length
  let a = 0, b = 0
  for (let i = 0; i < n; i++) { const s = samples[i]! * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)) + c * a - b; b = a; a = s }
  return Math.sqrt(Math.max(0, a * a + b * b - c * a * b)) / n
}
/** The twelve notes in a piece of sound, the strongest at 1. */
export function notesIn(samples: Float32Array, rate: number): number[] {
  const notes = new Array<number>(12).fill(0)
  for (let midi = LOWEST; midi <= HIGHEST; midi++) {
    // Higher up, more of what is heard is overtones of the strings below.
    const heard = strength(samples, rate, hz(midi)) * (midi <= 74 ? 1 : 0.6)
    notes[pitchClass(midi)] = Math.max(notes[pitchClass(midi)]!, heard)
  }
  const most = Math.max(...notes)
  return most > 0 ? notes.map(n => Math.round(Math.sqrt(n / most) * 1000) / 1000) : notes
}

const fit = (notes: readonly number[], chord: readonly number[]) => {
  const inside = chord.reduce((sum, n) => sum + notes[n]!, 0) / chord.length
  const outside = notes.reduce((sum, v, n) => chord.includes(n) ? sum : sum + v, 0) / (12 - chord.length)
  return inside - outside
}
const TRIADS = Array.from({ length: 24 }, (_, i) => { const root = i % 12, third = i < 12 ? 4 : 3; return { root, minor: i >= 12, notes: [root, (root + third) % 12, (root + 7) % 12] } })
/** The major or minor chord a strum sounds most like. */
export function chordIn(notes: readonly number[]): { root: number; minor: boolean } {
  const best = TRIADS.reduce((a, b) => fit(notes, b.notes) > fit(notes, a.notes) ? b : a)
  return { root: best.root, minor: best.minor }
}
/** Whether a strum is this chord: no other explains it clearly better. Kind to a muffled string. */
export function isChord(notes: readonly number[], chord: readonly number[]): boolean {
  const wanted = [...new Set(chord.map(pitchClass))]
  const best = Math.max(...TRIADS.map(t => fit(notes, t.notes)))
  return best > 0.15 && fit(notes, wanted) > best - 0.06
}

export class StrumFinder {
  private readonly kept: Float32Array
  /** Samples heard so far. */
  private heard = 0
  private before = 0
  private quiet = 0.002
  private readonly loud: { at: number; level: number }[] = []
  private open: { sample: number; at: number; peak: number } | null = null
  private last = -Infinity
  private readonly rate: number
  constructor(rate: number) { this.rate = rate; this.kept = new Float32Array(Math.ceil(rate * 0.5)) }

  /** The next piece of sound, whose last sample was heard at `end` seconds; answers the strums it completes. */
  feed(samples: Float32Array, end: number): Strum[] {
    const out: Strum[] = [], size = Math.max(64, Math.round(this.rate * 0.005))
    for (let from = 0; from < samples.length; from += size) {
      const piece = samples.subarray(from, Math.min(samples.length, from + size))
      // A fresh pick is bright and a ringing string is not, so strums show best in how fast the sound changes.
      let energy = 0
      for (let i = 0; i < piece.length; i++) { const v = piece[i]!; this.kept[(this.heard + i) % this.kept.length] = v; energy += (v - this.before) ** 2; this.before = v }
      this.heard += piece.length
      const level = Math.sqrt(energy / piece.length), at = end - (samples.length - from - piece.length) / this.rate
      // The room's own noise: falls to it quickly, rises to it slowly.
      this.quiet += (level - this.quiet) * (level < this.quiet ? 0.05 : 0.0004)
      while (this.loud.length && at - this.loud[0]!.at > 0.06) this.loud.shift()
      const before = this.loud.length ? this.loud.reduce((sum, l) => sum + l.level, 0) / this.loud.length : level
      this.loud.push({ at, level })
      if (this.open) this.open.peak = Math.max(this.open.peak, level)
      const strikes = level > Math.max(0.002, this.quiet * 2.5) && level > before * 1.6 && at - this.last > APART
      if (strikes) {
        if (this.open) this.finish(out)
        this.last = at
        this.open = { sample: this.heard - piece.length, at: at - piece.length / this.rate, peak: level }
      } else if (this.open && this.heard - this.open.sample >= (SKIP + LISTEN) * this.rate) this.finish(out)
    }
    return out
  }
  private finish(out: Strum[]) {
    const { sample, at, peak } = this.open!
    this.open = null
    const from = sample + Math.round(SKIP * this.rate), count = Math.min(Math.round(LISTEN * this.rate), this.heard - from)
    // Cut short by the next strum, there may be too little to tell a chord by; it still counts as a strum.
    const piece = new Float32Array(Math.max(0, count))
    for (let i = 0; i < piece.length; i++) piece[i] = this.kept[(from + i) % this.kept.length]!
    out.push({ at, velocity: Math.min(1, 0.25 + peak * 8), notes: notesIn(piece, this.rate) })
  }
}
