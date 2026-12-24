// What the Resonance Engine hears with (Conductor resonance-worlds t-002).
// Pure: it reads byte spectra exactly as a Web Audio AnalyserNode gives them,
// with no DOM and no Web Audio, so node can test it with synthetic sound.
//
// Two spectra are read. The quick one (a 46 ms window, every frame) is for
// timing: beats, hits and the mid and treble bands. The careful one (a 185 ms
// window, about twenty times a second) is for everything that needs to tell
// close pitches apart: the twelve notes, sub-bass from bass, and loudness.

export const QUICK_FFT = 2048
export const QUICK_MIN_DB = -90
export const QUICK_MAX_DB = -20
/** Light smoothing, so onsets stay sharp. Tests use none; the difference is under one frame. */
export const QUICK_SMOOTHING = 0.2

export const CAREFUL_FFT = 8192
export const CAREFUL_MIN_DB = -100
export const CAREFUL_MAX_DB = -10
/** Time between two careful reads. */
export const CAREFUL_EVERY_MS = 48

export type Range = readonly [number, number]
export const BANDS = {
  sub: [24, 60], bass: [60, 160], mid: [160, 2500], treble: [2500, 10000],
  /** Sub-bass and bass together, as the quick spectrum hears them; the beat comes from here. */
  low: [30, 160],
} as const satisfies Record<string, Range>
export type Band = keyof typeof BANDS

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
export const unit = (value: number) => clamp(Number.isFinite(value) ? value : 0, 0, 1)
/** Moves `current` towards `target`, reaching 63% of the way in `ms`. */
export const ease = (current: number, target: number, deltaMs: number, ms: number) =>
  current + (target - current) * (1 - Math.exp(-Math.max(0, deltaMs) / ms))
export const smooth = (t: number) => { const x = unit(t); return x * x * (3 - 2 * x) }

const TOP_BINS = 8
const top = new Float64Array(TOP_BINS)
/**
 * Level (0..1) of one band: the mean of its loudest few bins, so one strong
 * note counts as much as a wide wash.
 */
export function bandLevel(spectrum: ArrayLike<number>, sampleRate: number, [low, high]: Range): number {
  const hz = sampleRate / (spectrum.length * 2)
  const from = Math.max(1, Math.floor(low / hz)), to = Math.min(spectrum.length - 1, Math.ceil(high / hz))
  if (to < from) return 0
  const count = Math.min(TOP_BINS, to - from + 1)
  top.fill(-1)
  for (let i = from; i <= to; i++) {
    const value = spectrum[i] ?? 0
    if (value <= top[count - 1]!) continue
    let j = count - 1
    while (j > 0 && top[j - 1]! < value) { top[j] = top[j - 1]!; j-- }
    top[j] = value
  }
  let sum = 0
  for (let i = 0; i < count; i++) sum += Math.max(0, top[i]!)
  return sum / (count * 255)
}

/** Power of each byte step of the careful spectrum. */
const POWER = Float64Array.from({ length: 256 }, (_, v) => v === 0 ? 0 : 10 ** ((CAREFUL_MIN_DB + v / 255 * (CAREFUL_MAX_DB - CAREFUL_MIN_DB)) / 10))
/** Loudness in decibels of a careful spectrum, from 30 Hz to 10 kHz; low bass counts for less, as it does to an ear. */
export function loudness(careful: ArrayLike<number>, sampleRate: number): number {
  const hz = sampleRate / (careful.length * 2)
  const from = Math.max(1, Math.floor(30 / hz)), to = Math.min(careful.length - 1, Math.ceil(10000 / hz))
  let sum = 0
  for (let i = from; i <= to; i++) { const f = i * hz; sum += POWER[careful[i]! & 255]! * (f < 200 ? f / 200 : 1) }
  return 10 * Math.log10(sum + 1e-10)
}

/**
 * Notices a sudden rise in one signal: a drum, a pluck, a chord struck. The
 * bar it has to clear follows how much the signal moves by itself.
 */
export class RiseFinder {
  private times: number[] = []
  private values: number[] = []
  private above = false
  private last = -Infinity
  private readonly floor: number
  private readonly spread: number
  private readonly gapMs: number
  constructor(floor: number, spread: number, gapMs: number) { this.floor = floor; this.spread = spread; this.gapMs = gapMs }
  /** `rise` is how much the signal went up since the frame before. Returns the strength of a hit (0..1), or 0. */
  update(rise: number, now: number): number {
    this.times.push(now); this.values.push(rise)
    while (this.times.length && now - this.times[0]! > 1500) { this.times.shift(); this.values.shift() }
    let sum = 0, square = 0
    for (const v of this.values) { sum += v; square += v * v }
    const mean = sum / this.values.length
    const bar = Math.max(this.floor, mean + this.spread * Math.sqrt(Math.max(0, square / this.values.length - mean * mean)))
    const above = rise >= bar
    const hit = above && !this.above && now - this.last >= this.gapMs
    this.above = above
    if (!hit) return 0
    this.last = now
    return clamp(0.35 + (rise / bar - 1) * 0.4, 0.35, 1)
  }
  reset() { this.times = []; this.values = []; this.above = false; this.last = -Infinity }
}
