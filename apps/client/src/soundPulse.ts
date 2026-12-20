// Music pulse analysis (Conductor holodeck t-105, part 2). Pure: it takes one
// frequency spectrum per frame, exactly what a Web Audio AnalyserNode gives,
// and turns it into the SkyDrive the sky and the room effects follow. No DOM
// and no Web Audio here, so node can test it with synthetic sound.
//
// Beats come from onsets in the low end; tempo comes from the same estimator
// Beat Breaker's chart analyser uses (packages/cube-world/beatChart.ts), so
// there is one beat detector. With a steady tempo the pulses are predicted,
// which lets the manual offset move them earlier as well as later.
import { MIN_ONSET_GAP_MS, estimateTempo } from '../../../packages/cube-world/beatChart.ts'
import { BEAT_OFFSET_LIMIT, SILENT_DRIVE } from './skyModel.ts'
import type { SkyDrive } from './skyModel.ts'

/** Analyser settings the browser side uses; tests build spectra the same way. */
export const PULSE_FFT_SIZE = 2048
export const PULSE_MIN_DB = -90
export const PULSE_MAX_DB = -20
/** Light smoothing, so onsets stay sharp. Tests use none; the difference is under one frame. */
export const PULSE_SMOOTHING = 0.2
export const BANDS = { bass: [30, 160], mid: [160, 2500], treble: [2500, 10000] } as const

export type Bands = { bass: number; mid: number; treble: number }

const TOP_BINS = 8
const top = new Float64Array(TOP_BINS)
/**
 * Level (0..1) of each band of a byte frequency spectrum: the mean of its
 * loudest few bins, so one strong note counts as much as a wide wash.
 */
export function bandLevels(spectrum: ArrayLike<number>, sampleRate: number, fftSize = spectrum.length * 2): Bands {
  const hz = sampleRate / fftSize
  const level = ([low, high]: readonly [number, number]) => {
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
  return { bass: level(BANDS.bass), mid: level(BANDS.mid), treble: level(BANDS.treble) }
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const ease = (current: number, target: number, deltaMs: number, ms: number) =>
  current + (target - current) * (1 - Math.exp(-Math.max(0, deltaMs) / ms))

export type PulseInput = {
  /** Byte frequency data of what is audible now, or null when nothing followed is playing. */
  spectrum: ArrayLike<number> | null
  sampleRate: number
  /** Monotonic milliseconds. */
  nowMs: number
  /** Seconds into what is playing (shared media follows the room's shared clock). */
  position: number
  /** Manual beat correction in ms; positive makes pulses land later. */
  offsetMs?: number
}
export type PulseState = SkyDrive & { bpm: number | null; locked: boolean }

/** Turns spectra into level, bands, beats, tempo, slow energy and drops. */
export class PulseAnalyser {
  private bands: Bands = { bass: 0, mid: 0, treble: 0 }
  private peaks: Bands = { bass: 0.12, mid: 0.12, treble: 0.12 }
  private previous = 0
  private flux: { t: number; v: number }[] = []
  private onsets: number[] = []
  private lastOnset = -Infinity
  private beatAt = -Infinity
  private period: number | null = null
  private anchor = 0
  private lastSupport = -Infinity
  private energy = 0
  private fast = 0
  private surge = 0
  private lastSurge = -Infinity
  private active = 0
  private lastNow: number | null = null
  private position = 0
  private aboveThreshold = false
  private lastLoud = -Infinity

  reset() { Object.assign(this, new PulseAnalyser()) }

  update(input: PulseInput): PulseState {
    const now = input.nowMs
    const delta = this.lastNow === null ? 16 : clamp(now - this.lastNow, 0, 250)
    this.lastNow = now
    const offset = clamp(Number.isFinite(input.offsetMs) ? input.offsetMs! : 0, -BEAT_OFFSET_LIMIT, BEAT_OFFSET_LIMIT)
    const raw = input.spectrum ? bandLevels(input.spectrum, input.sampleRate, PULSE_FFT_SIZE) : null
    // Sound counts as present for two seconds after anything audible, so quiet gaps between beats do not fade it.
    if (raw && Math.max(raw.bass, raw.mid, raw.treble) > 0.12) this.lastLoud = now
    const present = !!raw && now - this.lastLoud < 2000
    this.active = ease(this.active, present ? 1 : 0, delta, present ? 250 : 1500)
    if (Number.isFinite(input.position)) this.position = Math.max(0, input.position)
    if (!raw) {
      for (const key of ['bass', 'mid', 'treble'] as const) this.bands[key] = ease(this.bands[key], 0, delta, 300)
      this.energy = ease(this.energy, 0, delta, 1500); this.fast = ease(this.fast, 0, delta, 300)
      this.surge = ease(this.surge, 0, delta, 600)
      this.previous = 0; this.flux = []; this.aboveThreshold = false; this.loudSince = -Infinity
      if (this.period !== null && now - this.lastSupport > 4 * this.period) this.period = null
      return this.state(now, offset)
    }
    // Loudness-independent: each band is measured against its own slowly falling peak.
    for (const key of ['bass', 'mid', 'treble'] as const) {
      this.peaks[key] = Math.max(raw[key], this.peaks[key] * Math.exp(-delta / 6000), 0.06)
      const level = clamp(raw[key] / this.peaks[key], 0, 1)
      this.bands[key] = ease(this.bands[key], level, delta, level > this.bands[key] ? 25 : 180)
    }
    const level = (this.bands.bass + this.bands.mid + this.bands.treble) / 3
    this.energy = ease(this.energy, level, delta, 2500)
    this.fast = ease(this.fast, level, delta, 250)
    if (this.energy > 0.05 && this.fast > this.energy * 1.7 && now - this.lastSurge > 4000 && now > 3000 + this.firstLoud(now)) {
      this.surge = 1; this.lastSurge = now
    } else this.surge = ease(this.surge, 0, delta, 900)
    // Onsets: a rise in the low end above an adaptive threshold.
    const low = raw.bass + 0.35 * raw.mid
    const rise = Math.max(0, low - this.previous)
    this.previous = low
    this.flux.push({ t: now, v: rise })
    while (this.flux.length && now - this.flux[0]!.t > 1500) this.flux.shift()
    let sum = 0, square = 0
    for (const sample of this.flux) { sum += sample.v; square += sample.v * sample.v }
    const mean = sum / this.flux.length
    const threshold = Math.max(0.03, mean + 1.6 * Math.sqrt(Math.max(0, square / this.flux.length - mean * mean)))
    const above = rise >= threshold
    if (above && !this.aboveThreshold && now - this.lastOnset >= MIN_ONSET_GAP_MS) this.onset(now, offset)
    this.aboveThreshold = above
    if (this.period !== null && now - this.lastSupport > 4 * this.period) this.period = null
    return this.state(now, offset)
  }

  private loudSince = -Infinity
  private firstLoud(now: number) { if (this.loudSince === -Infinity) this.loudSince = now; return this.loudSince }

  private onset(now: number, offset: number) {
    this.lastOnset = now
    this.onsets.push(now)
    while (this.onsets.length > 16 || (this.onsets.length && now - this.onsets[0]! > 8000)) this.onsets.shift()
    const first = this.onsets[0]!
    const tempo = estimateTempo(this.onsets.map(t => Math.round(t - first)))
    const fits = this.period !== null && Math.abs(((now - this.anchor) / this.period) - Math.round((now - this.anchor) / this.period)) * this.period <= 60
    if (tempo.periodMs !== null) {
      if (this.period === null || Math.abs(this.period - tempo.periodMs) > 25 || !fits) this.anchor = now
      else this.anchor += ((now - this.anchor) - Math.round((now - this.anchor) / this.period) * this.period) * 0.3
      this.period = tempo.periodMs
      this.lastSupport = now
    } else if (fits) this.lastSupport = now
    // Without a steady tempo, the pulse can only follow the onset, never lead it.
    if (this.period === null) this.beatAt = now + Math.max(0, offset)
  }

  private state(now: number, offset: number): PulseState {
    let beatAt = this.beatAt
    if (this.period !== null) {
      // Predicted beats, shifted by the manual offset, earlier or later.
      const k = Math.floor((now - this.anchor - offset) / this.period)
      beatAt = this.anchor + offset + k * this.period
    }
    const since = now - beatAt
    const beat = since >= 0 ? Math.exp(-since / 110) : 0
    return {
      bass: this.bands.bass * this.active, mid: this.bands.mid * this.active, treble: this.bands.treble * this.active,
      beat: beat * this.active, energy: this.energy * this.active, position: this.position, active: this.active,
      surge: this.surge * this.active,
      bpm: this.period !== null ? Math.round(600000 / this.period) / 10 : null, locked: this.period !== null,
    }
  }
}

/** At most this many full-field flashes in any second, whatever the intensity. */
export const MAX_FLASHES_PER_SECOND = 3
/** Beat level counted as a flash when it rises through it. */
export const FLASH_LEVEL = 0.45
/** The largest brightness swing the sky and lights may make, at full intensity. */
export const MAX_BRIGHTNESS_SWING = 0.2

/**
 * Hard photosensitivity limit: a beat that would be the fourth flash inside
 * one second is held below the flash level until the second has passed.
 */
export class FlashGuard {
  private flashes: number[] = []
  private above = false
  private held = false
  limit(beat: number, nowMs: number): number {
    const value = clamp(Number.isFinite(beat) ? beat : 0, 0, 1)
    while (this.flashes.length && nowMs - this.flashes[0]! >= 1000) this.flashes.shift()
    if (value < FLASH_LEVEL) { this.above = false; this.held = false; return value }
    if (this.above) return this.held ? FLASH_LEVEL * 0.9 : value
    this.above = true
    if (this.flashes.length >= MAX_FLASHES_PER_SECOND) { this.held = true; return FLASH_LEVEL * 0.9 }
    this.flashes.push(nowMs)
    this.held = false
    return value
  }
  reset() { this.flashes = []; this.above = this.held = false }
}

/** Brightness of the sky dome this frame: 1 at rest, never more than 1 + MAX_BRIGHTNESS_SWING. */
export function pulseBrightness(drive: SkyDrive, intensity: number): number {
  const swing = MAX_BRIGHTNESS_SWING * clamp(Number.isFinite(intensity) ? intensity : 0, 0, 1)
  const amount = 0.7 * clamp(drive.beat, 0, 1) + 0.3 * clamp(drive.energy, 0, 1)
  return 1 + swing * clamp(amount, 0, 1)
}

/** The drive the sky gets: silent unless this person's sky reacts to sound. */
export function guardedDrive(state: PulseState, guard: FlashGuard, nowMs: number, reactive: boolean): SkyDrive {
  if (!reactive) { guard.reset(); return { ...SILENT_DRIVE, position: state.position } }
  return { bass: state.bass, mid: state.mid, treble: state.treble, beat: guard.limit(state.beat, nowMs),
    energy: state.energy, position: state.position, active: state.active, surge: state.surge }
}
