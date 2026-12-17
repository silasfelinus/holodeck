import { BEAT_VERSION, MAX_BEAT_SECONDS } from './beatChart.ts'
import type { BeatChart, BeatDifficulty, BeatNote } from './beatChart.ts'

export const BEAT_SCORING_VERSION = 1
const WINDOWS = {
  relaxed: { timing: 180, perfect: 75, radius: 0.20 },
  endurance: { timing: 130, perfect: 55, radius: 0.16 },
  competitive: { timing: 90, perfect: 35, radius: 0.12 },
} as const satisfies Record<BeatDifficulty, { timing: number; perfect: number; radius: number }>
export type BeatReach = 'compact' | 'standard'
export type BeatSwing = Pick<BeatNote, 'id' | 'hand' | 'direction' | 'x' | 'y'>
export type BeatJudgment = 'perfect' | 'good' | 'miss' | 'ignored'
type Phase = 'ready' | 'running' | 'paused' | 'finished'
const MAX_SWINGS = 10000
const MAX_NOTES = 1081

// All positions are chest-relative metres. Compact reach applies to both
// rendering and hit testing; it must not alter the original cached chart.
export function beatPlacement(note: BeatNote, reach: BeatReach) {
  const scale = reach === 'compact' ? 0.65 : 1
  return { x: note.x * scale, y: note.y * scale }
}
function validNote(note: BeatNote, previous: number, duration: number, index: number) {
  return note.id === index + 1 && Number.isSafeInteger(note.timeMs) &&
    note.timeMs > previous && note.timeMs >= 0 && note.timeMs < duration &&
    (note.hand === 'left' || note.hand === 'right') &&
    ['up', 'down', 'left', 'right'].includes(note.direction) &&
    Number.isFinite(note.x) && Number.isFinite(note.y) &&
    Math.abs(note.x) <= 0.4 && Math.abs(note.y) <= 0.2 &&
    (note.hand === 'left' ? note.x < 0 : note.x > 0)
}

// Local practice, not an authoritative ranking receipt. Caller supplies the
// current position of the existing audio player, never wall-clock deltas.
export class BeatScoring {
  readonly #chart: BeatChart
  readonly #reach: BeatReach
  readonly #offset: number
  #phase: Phase = 'ready'
  #audioMs = 0
  #cursor = 0
  #resolved = new Set<number>()
  #hits = 0
  #missed = 0
  #swings = 0
  #badSwings = 0
  #combo = 0
  #bestCombo = 0
  #score = 0
  constructor(chart: BeatChart, reach: BeatReach = 'standard', latencyMs = 0) {
    if (chart.version !== BEAT_VERSION || !/^[0-9a-f]{64}$/.test(chart.fingerprint) ||
        !Number.isSafeInteger(chart.durationMs) || chart.durationMs < 1000 ||
        chart.durationMs > MAX_BEAT_SECONDS * 1000 ||
        !Object.hasOwn(WINDOWS, chart.difficulty) ||
        !['compact', 'standard'].includes(reach) ||
        !Number.isFinite(latencyMs) || Math.abs(latencyMs) > 200 ||
        !Array.isArray(chart.notes) || !chart.notes.length || chart.notes.length > MAX_NOTES ||
        !chart.notes.every((n, i) => validNote(n, chart.notes[i - 1]?.timeMs ?? -1, chart.durationMs, i)))
      throw Error('Invalid rhythm practice chart or calibration')
    this.#chart = { ...chart, notes: chart.notes.map(n => ({ ...n })) }
    this.#reach = reach
    this.#offset = latencyMs
  }
  get snapshot() {
    const attempts = this.#hits + this.#missed + this.#badSwings
    return { phase: this.#phase, audioMs: this.#audioMs, hits: this.#hits,
      missed: this.#missed, swings: this.#swings, badSwings: this.#badSwings,
      combo: this.#combo, bestCombo: this.#bestCombo, score: this.#score,
      accuracy: attempts ? this.#hits / attempts : 0, total: this.#chart.notes.length }
  }
  start() {
    if (this.#phase === 'ready' || this.#phase === 'paused') this.#phase = 'running'
  }
  pause() { if (this.#phase === 'running') this.#phase = 'paused' }
  restart() {
    this.#phase = 'ready'; this.#audioMs = 0; this.#cursor = 0; this.#resolved.clear()
    this.#hits = 0; this.#missed = 0; this.#swings = 0; this.#badSwings = 0
    this.#combo = 0; this.#bestCombo = 0; this.#score = 0
  }
  #miss(note: BeatNote) {
    if (this.#resolved.has(note.id)) return
    this.#resolved.add(note.id); this.#missed++; this.#combo = 0
  }
  // A backward seek requires restart; pause never consumes notes.
  advance(audioMs: number): boolean {
    if (this.#phase !== 'running' || !Number.isFinite(audioMs) ||
        audioMs < this.#audioMs || audioMs > this.#chart.durationMs) return false
    this.#audioMs = audioMs
    const corrected = audioMs - this.#offset
    const window = WINDOWS[this.#chart.difficulty].timing
    while (this.#cursor < this.#chart.notes.length) {
      const note = this.#chart.notes[this.#cursor]!
      if (note.timeMs + window >= corrected) break
      this.#miss(note); this.#cursor++
    }
    return true
  }
  // Use one target ID from local collision detection. Duplicate/expired
  // callbacks cannot award points. Incorrect swings break the combo.
  swing(input: BeatSwing, audioMs: number): BeatJudgment {
    if (!this.advance(audioMs) || this.#swings >= MAX_SWINGS) return 'ignored'
    if (!Number.isSafeInteger(input.id) || input.id < 1 ||
        input.id > this.#chart.notes.length || !Number.isFinite(input.x) ||
        !Number.isFinite(input.y) || Math.abs(input.x) > 0.6 ||
        Math.abs(input.y) > 0.4) return 'ignored'
    const note = this.#chart.notes[input.id - 1]!
    if (this.#resolved.has(note.id)) return 'ignored'
    this.#swings++
    const rules = WINDOWS[this.#chart.difficulty]
    const error = Math.abs(audioMs - this.#offset - note.timeMs)
    const position = beatPlacement(note, this.#reach)
    if (error > rules.timing || input.hand !== note.hand ||
        input.direction !== note.direction ||
        Math.hypot(input.x - position.x, input.y - position.y) > rules.radius) {
      this.#badSwings++; this.#combo = 0; return 'miss'
    }
    this.#resolved.add(note.id); this.#hits++; this.#combo++
    this.#bestCombo = Math.max(this.#combo, this.#bestCombo)
    const perfect = error <= rules.perfect
    this.#score += (perfect ? 100 : 60) * Math.min(4, 1 + Math.floor(this.#combo / 5))
    return perfect ? 'perfect' : 'good'
  }
  // Explicit audio-ended callback settles remaining notes once.
  finish(): boolean {
    if (this.#phase !== 'running' || this.#audioMs !== this.#chart.durationMs) return false
    for (const note of this.#chart.notes) this.#miss(note)
    this.#phase = 'finished'
    return true
  }
}
