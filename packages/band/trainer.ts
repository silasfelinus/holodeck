// The lead trainers (owner direction 2026-12-21: "I'm not good at sax, so I can
// also use a sax hero style training game", then "Add accordion hero").
// Notes come down five lanes, one
// per note of the key's pentatonic scale, in time with the band. The player
// holds the thumbstick toward the lane's direction and blows (trigger) as the
// note reaches the line. Charts are generated from the song's own key and
// progression, so every chart is original. Pure and deterministic.
import { STEPS_PER_BEAT, stepTime } from './clock.ts'
import type { Transport } from './clock.ts'
import { chordAtBar, pentatonic, pitchClass, progression } from './theory.ts'
import type { MusicKey, ProgressionId } from './theory.ts'

export const LANES = 5
/** The thumbstick direction for each lane: the fingering guide the trainer shows. */
export const LANE_FINGERING = ['centre', 'left', 'up', 'right', 'down'] as const
export type Fingering = typeof LANE_FINGERING[number]
export const SAX_LOW = 61
/** The accordion's melody side sits a little lower than the sax. */
export const ACCORDION_LOW = 55
export type Lead = 'sax' | 'accordion'
export const TRAINER_LEVELS = ['easy', 'medium', 'hard'] as const
export type TrainerLevel = typeof TRAINER_LEVELS[number]
export const TRAINER_SPEEDS = [0.5, 0.75, 1] as const

export const WINDOWS = { perfect: 0.07, good: 0.14 } as const
export const POINTS = { perfect: 100, good: 50 } as const

export type ChartNote = { step: number; lane: number; length: number }
export type Chart = { level: TrainerLevel; bars: number; stepsInBar: number; notes: ChartNote[] }

/** MIDI notes for the five lanes in this key, for the sax or the accordion. */
export const laneNotes = (key: MusicKey, lead: Lead = 'sax') => pentatonic(key, lead === 'accordion' ? ACCORDION_LOW : SAX_LOW)

/** Which lane a thumbstick position selects; a small dead zone keeps the centre lane steady. */
export function laneFromStick(x: number, y: number, dead = 0.45): number {
  if (Math.hypot(x, y) < dead) return 0
  // WebXR thumbsticks report up as negative y.
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? 1 : 3
  return y < 0 ? 2 : 4
}

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Lanes whose note belongs to the bar's chord, so the line always fits the harmony. */
function chordLanes(key: MusicKey, id: ProgressionId, bar: number): number[] {
  const chord = chordAtBar(key, id, bar)
  const classes = new Set(chord.notes.map(pitchClass))
  const lanes = laneNotes(key).map((note, lane) => classes.has(pitchClass(note)) ? lane : -1).filter(l => l >= 0)
  return lanes.length ? lanes : [0]
}

/**
 * A chart for this song: at least eight bars, a whole number of passes
 * through the progression. Easy is two long notes a bar, medium a note a beat,
 * hard eighths with offbeats. Steps never overlap within the chart.
 */
export function makeChart(key: MusicKey, id: ProgressionId, transport: Transport, level: TrainerLevel, seed = 7): Chart {
  const length = progression(id).degrees.length
  const bars = Math.max(1, Math.ceil(8 / length)) * length
  const stepsInBar = transport.beatsPerBar * STEPS_PER_BEAT
  const random = rng(seed * 31 + key.root * 7 + bars + (level === 'easy' ? 1 : level === 'medium' ? 2 : 3))
  const notes: ChartNote[] = []
  let last = 0
  for (let bar = 0; bar < bars; bar++) {
    const lanes = chordLanes(key, id, bar)
    const pick = () => {
      // Step to a neighbouring chord tone most of the time: easier to follow.
      const near = lanes.filter(l => Math.abs(l - last) <= 2)
      const pool = near.length && random() < 0.8 ? near : lanes
      last = pool[Math.floor(random() * pool.length)]!
      return last
    }
    const at = (offset: number, len: number) => notes.push({ step: bar * stepsInBar + offset, lane: pick(), length: len })
    if (level === 'easy') {
      at(0, 6)
      if (transport.beatsPerBar === 4) at(8, 6)
      if (bar % 2 === 1 && transport.beatsPerBar === 3) at(8, 3)
    } else if (level === 'medium') {
      for (let beat = 0; beat < transport.beatsPerBar; beat++) {
        if (beat === transport.beatsPerBar - 1 && bar % 2 === 1) { at(beat * 4, 2); at(beat * 4 + 2, 2) } else at(beat * 4, 3)
      }
    } else {
      for (let eighth = 0; eighth < transport.beatsPerBar * 2; eighth++) {
        const offbeat = eighth % 2 === 1
        if (offbeat && random() < 0.35) continue
        if (!offbeat && eighth > 0 && random() < 0.15) continue
        at(eighth * 2, 1)
      }
    }
  }
  return { level, bars, stepsInBar, notes }
}

export type Judgement = 'perfect' | 'good' | 'miss'
export type TrainerRun = {
  chart: Chart
  /** Step 0 of the chart sounds at this audio time. */
  origin: number
  transport: Transport
  judged: (Judgement | null)[]
  score: number
  combo: number
  bestCombo: number
  counts: Record<Judgement, number>
  /** Last judgement, for the flash on the highway. */
  last: { judgement: Judgement; lane: number; at: number } | null
}

export function startRun(chart: Chart, origin: number, transport: Transport): TrainerRun {
  return { chart, origin, transport, judged: chart.notes.map(() => null), score: 0, combo: 0, bestCombo: 0,
    counts: { perfect: 0, good: 0, miss: 0 }, last: null }
}

export const multiplier = (combo: number) => Math.min(4, 1 + Math.floor(combo / 8))
export const noteTime = (run: TrainerRun, note: ChartNote) => stepTime(run.origin, note.step, run.transport)

function judge(run: TrainerRun, index: number, judgement: Judgement, at: number): TrainerRun {
  const judged = run.judged.slice()
  judged[index] = judgement
  const counts = { ...run.counts, [judgement]: run.counts[judgement] + 1 }
  if (judgement === 'miss') return { ...run, judged, counts, combo: 0, last: { judgement, lane: run.chart.notes[index]!.lane, at } }
  const combo = run.combo + 1
  return { ...run, judged, counts, combo, bestCombo: Math.max(run.bestCombo, combo), score: run.score + POINTS[judgement] * multiplier(run.combo),
    last: { judgement, lane: run.chart.notes[index]!.lane, at } }
}

/** A blow on `lane` at audio time `at`: scores the nearest waiting note in that lane, or breaks the combo if none is near. */
export function trainerHit(run: TrainerRun, lane: number, at: number): TrainerRun {
  let best = -1, bestError = Infinity
  run.chart.notes.forEach((note, i) => {
    if (run.judged[i] || note.lane !== lane) return
    const error = Math.abs(noteTime(run, note) - at)
    if (error <= WINDOWS.good && error < bestError) { best = i; bestError = error }
  })
  if (best < 0) return { ...run, combo: 0, last: { judgement: 'miss', lane, at } }
  return judge(run, best, bestError <= WINDOWS.perfect ? 'perfect' : 'good', at)
}

/** Notes that slid past the line unplayed become misses. */
export function trainerTick(run: TrainerRun, now: number): TrainerRun {
  let next = run
  run.chart.notes.forEach((note, i) => {
    if (!next.judged[i] && now - noteTime(run, note) > WINDOWS.good) next = judge(next, i, 'miss', now)
  })
  return next
}

export const runFinished = (run: TrainerRun) => run.judged.every(j => j !== null)

/** Accuracy 0..1, and one to three stars for the results card. */
export function runResult(run: TrainerRun): { accuracy: number; stars: 0 | 1 | 2 | 3 } {
  const total = run.chart.notes.length || 1
  const accuracy = (run.counts.perfect + run.counts.good * 0.5) / total
  return { accuracy, stars: accuracy >= 0.9 ? 3 : accuracy >= 0.7 ? 2 : accuracy >= 0.4 ? 1 : 0 }
}

/** The chart's note starting on this step, if any: the sax on auto plays the medium chart. */
export function chartNoteAt(chart: Chart, step: number): ChartNote | undefined {
  const span = chart.bars * chart.stepsInBar
  const local = ((step % span) + span) % span
  return chart.notes.find(note => note.step === local)
}
