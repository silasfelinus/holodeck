// Which of the twelve notes are sounding (Conductor resonance-worlds t-002).
// This is not transcription: a full mix is folded onto the twelve pitch
// classes, with how sure it is, which is enough to give music its colours.
import { CAREFUL_MAX_DB, CAREFUL_MIN_DB, ease, smooth, unit } from './spectrum.ts'

export const PITCHES = 12
export const PITCH_NAMES = ['C', 'C sharp', 'D', 'E flat', 'E', 'F', 'F sharp', 'G', 'A flat', 'A', 'B flat', 'B'] as const
/** Octaves followed one by one: C2 (65 Hz) up to C8. */
export const OCTAVES = 6
const LOWEST_HZ = 62
const HIGHEST_HZ = 4200
const STEP_DB = (CAREFUL_MAX_DB - CAREFUL_MIN_DB) / 255
/** A peak counts when it stands this far over what surrounds it, and within REACH of the loudest one. */
const STANDS_OUT = 9 / STEP_DB
const REACH = 42 / STEP_DB
const MAX_PEAKS = 48
/** How loud an instrument's overtones usually are beside its note; that much of a higher peak is put down to the note below. */
const OVERTONES = [1, 0.7, 0.5, 0.38, 0.28, 0.2] as const

export type PitchReading = {
  /** Strength of each pitch class, C first, adding up to 1; all zero when no note stands out. */
  chroma: Float32Array
  /** Share of the sounding notes in each octave, C2 to C3 first. */
  octaves: Float32Array
  /** 0 for drums, noise and silence, 1 for clear notes. */
  clarity: number
}

/** 0 for all twelve alike, 1 for a single note. */
export function concentration(chroma: ArrayLike<number>): number {
  let sum = 0, entropy = 0
  for (let i = 0; i < PITCHES; i++) sum += Math.max(0, chroma[i]!)
  if (sum <= 0) return 0
  for (let i = 0; i < PITCHES; i++) { const p = Math.max(0, chroma[i]!) / sum; if (p > 0) entropy -= p * Math.log(p) }
  return unit(1 - entropy / Math.log(PITCHES))
}
/** The strongest pitch class, or null when nothing sounds. */
export function strongest(chroma: ArrayLike<number>): number | null {
  let best = -1, value = 0
  for (let i = 0; i < PITCHES; i++) if (chroma[i]! > value) { value = chroma[i]!; best = i }
  return best < 0 ? null : best
}

export class PitchReader {
  private readonly hz = new Float64Array(MAX_PEAKS)
  private readonly amp = new Float64Array(MAX_PEAKS)
  /** Recordings are not all tuned to A = 440: the usual miss, as a turning arrow, so the fold can follow it. */
  private tuneX = 4
  private tuneY = 0
  private readonly out: PitchReading = { chroma: new Float32Array(PITCHES), octaves: new Float32Array(OCTAVES), clarity: 0 }

  /** How far this recording sits from A = 440, in semitones (-0.5 to 0.5). */
  get tuning() { return Math.atan2(this.tuneY, this.tuneX) / (2 * Math.PI) }
  retune() { this.tuneX = 4; this.tuneY = 0 }

  /** The result is reused by the next call. */
  read(careful: ArrayLike<number>, sampleRate: number): PitchReading {
    const { chroma, octaves } = this.out
    chroma.fill(0); octaves.fill(0); this.out.clarity = 0
    const bin = sampleRate / (careful.length * 2)
    const from = Math.max(8, Math.ceil(LOWEST_HZ / bin)), to = Math.min(careful.length - 9, Math.floor(HIGHEST_HZ / bin))
    let loudest = 0
    for (let i = from; i <= to; i++) if (careful[i]! > loudest) loudest = careful[i]!
    if (loudest < 20 / STEP_DB) return this.out
    let count = 0
    for (let i = from; i <= to && count < MAX_PEAKS; i++) {
      const b = careful[i]!, a = careful[i - 1]!, c = careful[i + 1]!
      if (b <= a || b < c || b < loudest - REACH) continue
      const around = (careful[i - 8]! + careful[i - 7]! + careful[i - 6]! + careful[i + 6]! + careful[i + 7]! + careful[i + 8]!) / 6
      if (b - around < STANDS_OUT) continue
      const bend = a - 2 * b + c
      this.hz[count] = (i + (bend < 0 ? 0.5 * (a - c) / bend : 0)) * bin
      this.amp[count] = 10 ** ((b - loudest) * STEP_DB / 20)
      count++
    }
    if (!count) return this.out
    const tuning = this.tuning
    let total = 0, turnX = 0, turnY = 0
    for (let i = 0; i < count; i++) {
      const hz = this.hz[i]!
      let own = this.amp[i]!
      // Peaks come lowest first, so what a lower note explains is known by now.
      for (let j = 0; j < i; j++) {
        const h = Math.round(hz / this.hz[j]!)
        if (h >= 2 && h <= OVERTONES.length && Math.abs(hz / this.hz[j]! - h) < 0.02 * h) own = Math.min(own, Math.max(0.12 * this.amp[i]!, this.amp[i]! - this.amp[j]! * OVERTONES[h - 1]!))
      }
      const midi = 69 + 12 * Math.log2(hz / 440)
      const weight = own ** 0.8
      turnX += weight * Math.cos(2 * Math.PI * midi); turnY += weight * Math.sin(2 * Math.PI * midi)
      const note = Math.round(midi - tuning), miss = midi - tuning - note
      const fit = weight * Math.exp(-(miss * miss) / 0.09)
      chroma[((note % 12) + 12) % 12]! += fit
      const octave = Math.floor(note / 12) - 3
      if (octave >= 0) octaves[Math.min(OCTAVES - 1, octave)]! += fit
      total += fit
    }
    this.tuneX = this.tuneX * 0.992 + turnX * 0.06; this.tuneY = this.tuneY * 0.992 + turnY * 0.06
    if (total <= 0) return this.out
    for (let i = 0; i < PITCHES; i++) chroma[i]! /= total
    for (let i = 0; i < OCTAVES; i++) octaves[i]! /= total
    this.out.clarity = smooth((concentration(chroma) - 0.06) / 0.26)
    return this.out
  }
}

/**
 * The leading note, without flicker: another note takes over only when it is
 * clearly stronger for a moment.
 */
export class NoteLead {
  pitch: number | null = null
  private rival: number | null = null
  private since = 0
  private readonly margin: number
  private readonly holdMs: number
  constructor(margin = 1.15, holdMs = 90) { this.margin = margin; this.holdMs = holdMs }
  update(chroma: ArrayLike<number>, sure: number, now: number): boolean {
    const best = sure > 0.12 ? strongest(chroma) : null
    if (best === null) { if (sure < 0.04) this.pitch = null; this.rival = null; return false }
    if (best === this.pitch) { this.rival = null; return false }
    if (this.pitch !== null && chroma[best]! < chroma[this.pitch]! * this.margin) { this.rival = null; return false }
    if (this.rival !== best) { this.rival = best; this.since = now }
    if (this.pitch !== null && now - this.since < this.holdMs) return false
    this.pitch = best; this.rival = null
    return true
  }
  reset() { this.pitch = null; this.rival = null }
}

/** Eases twelve values towards a reading; quicker up than down. */
export function easeChroma(current: Float32Array, target: ArrayLike<number> | null, weight: number, deltaMs: number, upMs: number, downMs: number) {
  for (let i = 0; i < PITCHES; i++) {
    const to = target ? target[i]! * weight : 0
    current[i] = ease(current[i]!, to, deltaMs, to > current[i]! ? upMs : downMs)
  }
}
