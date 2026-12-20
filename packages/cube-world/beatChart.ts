// Renderer-neutral, bounded analysis of already-decoded mono PCM.
export const BEAT_VERSION = 1
export const MAX_BEAT_SECONDS = 180
export type BeatAnalysis = {
  durationMs: number; onsetsMs: number[]; bpm: number | null
  offsetMs: number | null; confidence: number
}
export type BeatDifficulty = 'relaxed' | 'endurance' | 'competitive'
export type BeatNote = {
  id: number; timeMs: number; hand: 'left' | 'right'
  direction: 'up' | 'down' | 'left' | 'right'
  x: number; y: number
}
export type BeatChart = {
  version: number; fingerprint: string; seed: number; difficulty: BeatDifficulty
  durationMs: number; bpm: number; offsetMs: number; notes: BeatNote[]
}
export function analyzeBeat(samples: Float32Array, sampleRate: number): BeatAnalysis {
  if (!(samples instanceof Float32Array) || !Number.isInteger(sampleRate) ||
      sampleRate < 8000 || sampleRate > 48000 || samples.length < sampleRate ||
      samples.length > sampleRate * MAX_BEAT_SECONDS) throw Error('Invalid PCM bounds')
  const hop = Math.round(sampleRate / 100)
  const flux: number[] = []
  let previous = 0, sum = 0, square = 0
  for (let start = 0; start + hop <= samples.length; start += hop) {
    let energy = 0
    for (let j = start; j < start + hop; j++) {
      const sample = samples[j]!
      if (!Number.isFinite(sample) || Math.abs(sample) > 1) throw Error('Invalid PCM sample')
      energy += sample * sample
    }
    const rms = Math.sqrt(energy / hop)
    const rise = Math.max(0, rms - previous)
    flux.push(rise); sum += rise; square += rise * rise; previous = rms
  }
  for (let j = flux.length * hop; j < samples.length; j++) {
    if (!Number.isFinite(samples[j]) || Math.abs(samples[j]!) > 1) throw Error('Invalid PCM sample')
  }
  const mean = sum / flux.length
  const threshold = Math.max(0.015, mean + 2 * Math.sqrt(Math.max(0, square / flux.length - mean * mean)))
  const onsetsMs: number[] = []
  for (let i = 0; i < flux.length; i++) {
    const ms = Math.round(i * hop * 1000 / sampleRate)
    if (flux[i]! >= threshold && flux[i]! >= (flux[i - 1] ?? 0) &&
        flux[i]! > (flux[i + 1] ?? 0) && ms - (onsetsMs.at(-1) ?? -MIN_ONSET_GAP_MS) >= MIN_ONSET_GAP_MS) onsetsMs.push(ms)
  }
  const durationMs = Math.floor(samples.length * 1000 / sampleRate)
  const { bpm, offsetMs, confidence } = estimateTempo(onsetsMs)
  return { durationMs, onsetsMs, bpm, offsetMs, confidence }
}
/** Shortest gap between two onsets the analyser will report, in milliseconds. */
export const MIN_ONSET_GAP_MS = 180
export type TempoEstimate = { bpm: number | null; offsetMs: number | null; confidence: number; periodMs: number | null }
/**
 * Tempo from onset times (ms, ascending). Shared by the offline chart analyser
 * above and the live music pulse (t-105), so there is one beat detector.
 */
export function estimateTempo(onsetsMs: readonly number[]): TempoEstimate {
  const gaps = onsetsMs.slice(1).map((ms, i) => ms - onsetsMs[i]!)
  if (gaps.length < 4) return { bpm: null, offsetMs: null, confidence: 0, periodMs: null }
  // Score candidate pulse periods at 5ms resolution. Missing pulses may be
  // integer multiples; require direct support too, rather than inventing a grid.
  let bestPeriod = 0, bestScore = 0
  for (let period = 335; period <= 1000; period += 5) {
    let direct = 0, aligned = 0
    for (const gap of gaps) {
      const multiple = Math.round(gap / period)
      if (multiple >= 1 && multiple <= 4 && Math.abs(gap - multiple * period) <= 25) {
        aligned++
        if (multiple === 1) direct++
      }
    }
    const score = (aligned + direct) / (2 * gaps.length)
    if (score > bestScore) { bestScore = score; bestPeriod = period }
  }
  if (bestScore < 0.65) return { bpm: null, offsetMs: null, confidence: bestScore, periodMs: null }
  const directGaps = gaps.filter(gap => Math.abs(gap - bestPeriod) <= 25)
  const period = directGaps.reduce((a, b) => a + b, 0) / directGaps.length
  const bpm = Math.round(600000 / period) / 10
  return { bpm, offsetMs: Math.round(onsetsMs[0]! % period), confidence: bestScore, periodMs: period }
}
export function buildBeatChart(
  analysis: BeatAnalysis, fingerprint: string, seed: number, difficulty: BeatDifficulty,
  manual?: { bpm: number; offsetMs: number },
): BeatChart {
  if (!/^[0-9a-f]{64}$/.test(fingerprint) || !Number.isSafeInteger(seed) ||
      !['relaxed', 'endurance', 'competitive'].includes(difficulty) ||
      !Number.isSafeInteger(analysis.durationMs) || analysis.durationMs < 1000 ||
      analysis.durationMs > MAX_BEAT_SECONDS * 1000) throw Error('Invalid chart identity')
  const bpm = manual?.bpm ?? analysis.bpm
  const offsetMs = manual?.offsetMs ?? analysis.offsetMs
  if ((!manual && !(analysis.confidence >= 0.65 && analysis.confidence <= 1)) ||
      bpm === null || !Number.isFinite(bpm) || bpm < 60 || bpm > 180 ||
      offsetMs === null || !Number.isFinite(offsetMs) || offsetMs < 0 || offsetMs >= 60000 / bpm)
    throw Error('Manual tempo and offset required')
  const period = 60000 / bpm
  const spacing = difficulty === 'relaxed' ? period * 2 : difficulty === 'competitive' ? period / 2 : period
  const notes: BeatNote[] = []
  let random = (seed ^ Number.parseInt(fingerprint.slice(0, 8), 16)) >>> 0
  const next = () => { random = (Math.imul(random, 1664525) + 1013904223) >>> 0; return random / 0x100000000 }
  const directions = ['up', 'down', 'left', 'right'] as const
  for (let i = 0; offsetMs + i * spacing < analysis.durationMs; i++) {
    const timeMs = Math.round(offsetMs + i * spacing)
    if (timeMs >= analysis.durationMs) break
    const hand = i % 2 === 0 ? 'left' : 'right'
    // Positions relative to calibrated chest; no stepping or cross-body reach.
    notes.push({ id: i + 1, timeMs, hand, direction: directions[Math.floor(next() * 4)]!,
      x: (hand === 'left' ? -1 : 1) * (0.25 + next() * 0.15), y: (next() - 0.5) * 0.4 })
  }
  return { version: BEAT_VERSION, fingerprint, seed, difficulty, durationMs: analysis.durationMs, bpm, offsetMs, notes }
}
