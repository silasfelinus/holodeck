// Live tempo and beats (Conductor resonance-worlds t-002). A drummer's ear:
// it keeps the last few seconds of "something was struck here", looks for the
// spacing at which that repeats, and then for where in that spacing the
// strikes fall. A song with busy eighth notes, off-beats or missing beats
// still repeats at its beat, which a count of the gaps between strikes misses.
//
// Beat Breaker keeps its own offline estimator (packages/cube-world/beatChart.ts):
// its charts and scores are versioned, so they must not change under it.
import { MIN_ONSET_GAP_MS } from '../cube-world/beatChart.ts'
import { RiseFinder, clamp } from './spectrum.ts'

/** One step of the strike record, and how much of it is kept. */
const STEP_MS = 10
const KEPT = 700
/** The beat is looked for between 60 and 190 a minute. */
const SHORT = 31
const LONG = 100
const LOOK_EVERY_MS = 400
/** How well the music has to repeat before a tempo is believed, and kept. */
const BELIEVE = 0.24
const KEEP = 0.13

export class BeatFinder {
  private readonly record = new Float32Array(KEPT)
  private readonly line = new Float32Array(KEPT)
  private readonly match = new Float32Array(LONG * 4 + 8)
  private head = 0
  private filled = 0
  private stepAt: number | null = null
  private peak = 0
  private usual = 0.02
  private lookAt = 0
  /** Another tempo than the one held, and how often in a row it was heard. */
  private rival = 0
  private heard = 0
  /** Looks in a row that put the beat elsewhere in the spacing. */
  private shifted = 0
  private doubted = 0
  private anchor = 0
  private previousLow = 0
  private readonly rises = new RiseFinder(0.03, 1.6, MIN_ONSET_GAP_MS)
  private struckAt = -Infinity
  private counted = -Infinity
  /** Milliseconds between beats, or null while no steady tempo is heard. */
  period: number | null = null
  sure = 0
  count = 0

  /**
   * `low` is the low-end level that single strikes are found in, for the beats
   * before a tempo is known; `struck` is how much rose anywhere this frame.
   */
  hear(low: number, struck: number, now: number, offset: number) {
    const rise = Math.max(0, low - this.previousLow)
    this.previousLow = low
    if (this.rises.update(rise, now) > 0) this.struckAt = now + Math.max(0, offset)
    this.write(rise + struck, now)
    if (now - this.lookAt >= LOOK_EVERY_MS) { this.lookAt = now; this.look(now) }
  }
  /** Nothing to hear: the record runs on empty, and the tempo is forgotten when it has. */
  quiet(now: number) {
    this.previousLow = 0; this.rises.reset(); this.write(0, now)
    if (this.period !== null && now - this.lookAt > 4 * this.period) this.forget()
  }
  private forget() { this.period = null; this.sure = 0; this.heard = 0; this.shifted = 0; this.doubted = 0; this.filled = 0; this.usual = 0.02 }

  private write(value: number, now: number) {
    if (this.stepAt === null || now - this.stepAt > 1000) { this.stepAt = now; this.peak = 0 }
    this.peak = Math.max(this.peak, value)
    // Loud and quiet passages count alike: a strike is measured against the ones around it.
    if (now - this.stepAt < STEP_MS) return
    this.usual = Math.max(this.usual * 0.998, this.peak, 0.01)
    const strength = Math.min(1, this.peak / this.usual)
    while (now - this.stepAt >= STEP_MS) {
      this.record[this.head] = strength; this.head = (this.head + 1) % KEPT; this.filled = Math.min(KEPT, this.filled + 1)
      this.stepAt += STEP_MS
    }
    this.peak = 0
  }

  private look(now: number) {
    const n = this.filled
    if (n < 280) return
    // The newest strikes count most; what the record always holds is taken off.
    let mean = 0
    for (let i = 0; i < n; i++) { this.line[i] = this.record[(this.head - 1 - i + KEPT) % KEPT]!; mean += this.line[i]! }
    mean /= n
    let whole = 0
    for (let i = 0; i < n; i++) { this.line[i] = (this.line[i]! - mean) * (1 - 0.6 * i / n); whole += this.line[i]! ** 2 }
    if (whole < 1e-4) { this.doubt(); return }
    const last = Math.min(this.match.length - 1, Math.floor(n * 0.6))
    for (let lag = SHORT - 1; lag <= last; lag++) {
      let sum = 0
      for (let i = lag; i < n; i++) sum += this.line[i]! * this.line[i - lag]!
      this.match[lag] = sum / whole
    }
    const near = (lag: number) => {
      const at = Math.round(lag)
      let best = 0
      for (let i = at - 1; i <= at + 1; i++) if (i >= SHORT - 1 && i <= last) best = Math.max(best, this.match[i]!)
      return best
    }
    let best = 0, bestScore = 0
    for (let lag = SHORT; lag <= Math.min(LONG, last - 1); lag++) {
      if (this.match[lag]! < this.match[lag - 1]! || this.match[lag]! < this.match[lag + 1]!) continue
      let score = this.match[lag]!, parts = 1
      for (const [times, weight] of [[2, 0.7], [3, 0.35], [4, 0.6]] as const) if (lag * times <= last) { score += weight * near(lag * times); parts += weight }
      score /= parts
      // People tap nearer two beats a second than one or three.
      score *= Math.exp(-0.5 * (Math.log2(lag * STEP_MS / 500) / 0.75) ** 2)
      if (this.period !== null && Math.abs(lag * STEP_MS / this.period - 1) < 0.05) score *= 1.25
      if (score > bestScore) { bestScore = score; best = lag }
    }
    if (!best || bestScore < (this.period === null ? BELIEVE : KEEP)) { this.doubt(); return }
    // Four beats on, the same spacing is measured four times as finely.
    let period = best, times = 1
    for (const t of [2, 4]) {
      const centre = period * t, reach = Math.max(2, Math.round(centre * 0.03))
      if (centre + reach + 1 > last) break
      let at = Math.round(centre)
      for (let i = Math.round(centre - reach); i <= centre + reach; i++) if (this.match[i]! > this.match[at]!) at = i
      const a = this.match[at - 1]!, b = this.match[at]!, c = this.match[at + 1]!, bend = a - 2 * b + c
      if (b < 0.6 * this.match[best]!) break
      period = (at + (bend < 0 ? clamp(0.5 * (a - c) / bend, -0.5, 0.5) : 0)) / t; times = t
    }
    if (times === 1) {
      const a = this.match[best - 1]!, b = this.match[best]!, c = this.match[best + 1]!, bend = a - 2 * b + c
      period = best + (bend < 0 ? clamp(0.5 * (a - c) / bend, -0.5, 0.5) : 0)
    }
    // Where in that spacing the strikes fall, from the last few beats.
    const beats = Math.min(8, Math.floor((n - 2) / period))
    let phase = 0, most = -Infinity
    for (let p = 0; p < period; p++) {
      let sum = 0
      for (let k = 0; k < beats; k++) {
        const at = p + k * period, i = Math.floor(at), f = at - i
        sum += (this.line[i]! * (1 - f) + (this.line[i + 1] ?? 0) * f) * (1 - 0.06 * k)
      }
      if (sum > most) { most = sum; phase = p }
    }
    const spacing = period * STEP_MS, beatAt = (this.stepAt ?? now) - STEP_MS / 2 - phase * STEP_MS
    this.doubted = 0
    const same = this.period !== null && Math.abs(spacing / this.period - 1) < 0.06
    if (same) {
      this.heard = 0
      const miss = (beatAt - this.anchor) - Math.round((beatAt - this.anchor) / spacing) * spacing
      // A small miss is steered out; the other half of the beat is only believed when it is heard again and again.
      const far = Math.abs(miss) > 0.25 * spacing
      this.shifted = far ? this.shifted + 1 : 0
      if (!far || this.shifted >= 4) { this.anchor = this.lastBeat(now) + (far ? miss : miss * 0.45); this.shifted = 0 }
      this.period = this.period! + (spacing - this.period!) * 0.35
    } else {
      // A tempo is believed when two looks agree on it, and gives way to another only when four do.
      this.heard = this.heard > 0 && Math.abs(spacing / this.rival - 1) < 0.06 ? this.heard + 1 : 1
      this.rival = spacing
      if (this.heard >= (this.period === null ? 2 : 4)) { this.anchor = beatAt; this.period = spacing; this.heard = 0; this.shifted = 0 }
    }
    if (this.period !== null) this.sure = clamp(bestScore * 1.7, 0.2, 1)
  }
  private lastBeat(now: number) { return this.anchor + Math.floor((now - this.anchor) / this.period!) * this.period! }
  private doubt() {
    this.heard = 0
    if (this.period === null) return
    this.sure *= 0.7
    if (++this.doubted >= 6) { this.period = null; this.sure = 0; this.doubted = 0 }
  }

  /** The beat envelope before the flash limit, and the place between two beats. */
  read(now: number, offset: number): { level: number; phase: number } {
    let at = this.struckAt, phase = 0
    if (this.period !== null) {
      // Predicted beats, shifted by the manual offset, earlier or later.
      const beats = (now - this.anchor - offset) / this.period
      at = this.anchor + offset + Math.floor(beats) * this.period
      phase = beats - Math.floor(beats)
    }
    const since = now - at
    if (since >= 0 && at - this.counted > (this.period ?? MIN_ONSET_GAP_MS) * 0.5) { this.counted = at; this.count++ }
    return { level: since >= 0 ? Math.exp(-since / 110) : 0, phase }
  }
}
