// Playing along on the real-kit instruments (owner direction 2026-12-23:
// "allowing for training in sync with playing for reals"). The song's own
// drum pattern becomes a drum part, and its key and chords become a keyboard
// part; notes fall onto the pads and keys themselves. The same points, timing
// windows and combos as every Kind Band game. It works the same whether a hit
// comes from a controller, a real pad or a real key. Pure and deterministic.
import { STEPS_PER_BEAT, stepSeconds, stepTime } from './clock.ts'
import type { Transport } from './clock.ts'
import { DRUM_VOICES } from './kits.ts'
import type { DrumVoice } from './kits.ts'
import type { DrumPart } from './rig.ts'
import type { DrumsPart, Song, UkePart } from './song.ts'
import { UKE_PATTERNS } from './auto.ts'
import { chordIn, isChord } from './listen.ts'
import { NOTE_NAMES, chordAtBar, pentatonic, pitchClass, progression } from './theory.ts'
import { makeChart } from './trainer.ts'
import type { TrainerLevel } from './trainer.ts'
import { WINDOWS, accuracyOf, applyJudgement, emptyTally, judgementFor } from '../hero/scoring.ts'
import type { Judgement, Tally } from '../hero/scoring.ts'

/** A pad, a key as its MIDI note, or the ukulele's strings. */
export type RigTarget = DrumPart | number | 'strum'
export type RigNote = { step: number; target: RigTarget; /** Steps. */ length: number; hand: 'left' | 'right' | 'foot'; /** A strum's chord, and whether it goes up. */ chord?: { name: string; notes: number[] }; up?: boolean; /** Shown and sounded for the player, and never asked for: the foot, and what is played to them first. */ cue?: boolean; listen?: boolean; /** With which stick, where the rhythm says. */ stick?: 'L' | 'R' }
export type RigChart = { station: 'drums' | 'keys' | 'uke'; level: TrainerLevel; bars: number; stepsInBar: number; notes: RigNote[] }

const PAD_OF: Record<DrumVoice, DrumPart> = {
  kick: 'kick', snare: 'snare', clap: 'snare', hat: 'hat', 'open-hat': 'hat', 'high-tom': 'tom-1', 'mid-tom': 'tom-2', 'low-tom': 'tom-3', crash: 'crash', ride: 'ride',
}
const LEFT: ReadonlySet<DrumPart> = new Set(['snare', 'crash', 'tom-1'])
/** What is worth keeping when a step asks for more than two hands. */
const FIRST: readonly DrumPart[] = ['kick', 'snare', 'crash', 'tom-1', 'tom-2', 'tom-3', 'ride', 'hat', 'hat-pedal']
/** Two beats around the kit, a sixteenth at a time. */
const FILL: readonly DrumPart[] = ['snare', 'snare', 'tom-1', 'tom-1', 'tom-2', 'tom-2', 'tom-3', 'tom-3']
export const RIG_BARS = 16

/**
 * The song's own drum pattern as something to play. Easy is what falls on the
 * beat, medium what falls on the eighths, hard all of it, with a crash into
 * each half and a fill around the toms out of it. Never more than two hands,
 * and the foot is only shown: the headset cannot see it.
 */
export function drumChart(part: Pick<DrumsPart, 'steps'>, transport: Transport, level: TrainerLevel, bars = RIG_BARS): RigChart {
  const stepsInBar = transport.beatsPerBar * STEPS_PER_BEAT, every = level === 'easy' ? 4 : level === 'medium' ? 2 : 1
  const pattern = (step: number) => {
    const pads = new Set<DrumPart>()
    for (const voice of DRUM_VOICES) if ((part.steps[voice][step] ?? 0) > 0) pads.add(PAD_OF[voice])
    return pads
  }
  const count = Array.from({ length: stepsInBar }, (_, s) => s).filter(s => s % every === 0 && pattern(s).size).length
  const notes: RigNote[] = []
  for (let bar = 0; bar < bars; bar++) for (let s = 0; s < stepsInBar; s += every) {
    let pads = pattern(s)
    // A pattern with next to nothing on this grid gets a steady hi-hat to hold on to.
    if (count < 3 && s % STEPS_PER_BEAT === 0) pads.add('hat')
    if (level === 'hard') {
      const filled = s - (stepsInBar - FILL.length)
      if (bar % 4 === 3 && filled >= 0) { pads = new Set([FILL[filled]!]); if (s % STEPS_PER_BEAT === 0) pads.add('kick') }
      if (bar % 4 === 0 && s === 0) { pads.delete('hat'); pads.delete('ride'); pads.add('crash'); pads.add('kick') }
    }
    const list = FIRST.filter(p => pads.has(p)), hands = list.filter((p): p is DrumPart => p !== 'kick' && p !== 'hat-pedal').slice(0, 2)
    for (const target of list) {
      if (target === 'kick') notes.push({ step: bar * stepsInBar + s, target, length: 1, hand: 'foot', cue: true })
      else if (hands.includes(target)) notes.push({ step: bar * stepsInBar + s, target, length: 1, hand: LEFT.has(target) ? 'left' : 'right' })
    }
  }
  return { station: 'drums', level, bars, stepsInBar, notes }
}

/** The keyboard part: a tune in the song's key around middle C for the right hand, and on Hard the chord's root and fifth for the left. `from` is the bar of the song it begins on. */
export function keysChart(song: Pick<Song, 'key' | 'progression' | 'transport'>, level: TrainerLevel, from = 0): RigChart {
  const tune = makeChart(song.key, song.progression, song.transport, level, 5, from), lanes = pentatonic(song.key, 60)
  const notes: RigNote[] = tune.notes.map(n => ({ step: n.step, target: lanes[n.lane]!, length: n.length, hand: 'right' as const }))
  if (level === 'hard') for (let bar = 0; bar < tune.bars; bar++) {
    const root = 36 + pitchClass(chordAtBar(song.key, song.progression, bar + from).root), half = Math.floor(song.transport.beatsPerBar / 2) * STEPS_PER_BEAT
    notes.push({ step: bar * tune.stepsInBar, target: root, length: half - 1, hand: 'left' }, { step: bar * tune.stepsInBar + half, target: root + 7, length: half - 1, hand: 'left' })
  }
  notes.sort((a, b) => a.step - b.step)
  return { station: 'keys', level, bars: tune.bars, stepsInBar: tune.stepsInBar, notes }
}

/** The ukulele's part: the song's chords, strummed twice a bar on Easy, on every beat on Medium, and in the part's own pattern on Hard. */
export function ukeChart(song: Pick<Song, 'key' | 'progression' | 'transport'>, part: Pick<UkePart, 'strum'>, level: TrainerLevel, from = 0): RigChart {
  const stepsInBar = song.transport.beatsPerBar * STEPS_PER_BEAT, notes: RigNote[] = []
  // A plucked pattern is no strum: it plays the plain one.
  const pattern = UKE_PATTERNS[part.strum === 'pick' ? 'down' : part.strum]
  // A whole number of times through the chords, so it can go round with the band.
  const length = progression(song.progression).degrees.length, bars = Math.ceil(RIG_BARS / length) * length
  for (let bar = 0; bar < bars; bar++) {
    const { name, notes: tones } = chordAtBar(song.key, song.progression, bar + from), chord = { name, notes: tones }
    for (let eighth = 0; eighth * 2 < stepsInBar; eighth++) {
      const slot = level === 'hard' ? pattern[eighth] : eighth % 2 ? '-' : level === 'medium' || eighth % 4 === 0 ? 'D' : '-'
      if (slot && slot !== '-') notes.push({ step: bar * stepsInBar + eighth * 2, target: 'strum', length: 2, hand: 'right', chord, up: slot === 'U' })
    }
  }
  return { station: 'uke', level, bars, stepsInBar, notes }
}

export type RigRun = Tally & {
  chart: RigChart
  /** Step 0 of the chart sounds at this audio time. */
  origin: number
  transport: Transport
  /** The tempo from the second half of a `roundChart` on, where a training changes it. */
  after?: Transport
  /** The last notes judged: when each was due, and how late it was struck, or null for a miss. */
  log: { target: RigTarget; step: number; at: number; late: number | null }[]
  /** 'free' is a note that was not asked for: it counts neither way. */
  judged: (Judgement | 'free' | null)[]
  /** Everything before this note is judged. */
  from: number
  last: { judgement: Judgement; target: RigTarget; at: number; /** Seconds after the note, for a hit on one. */ late?: number; /** The chord heard in place of the right one. */ heard?: string } | null
}
export const startRigRun = (chart: RigChart, origin: number, transport: Transport): RigRun =>
  ({ chart, origin, transport, judged: chart.notes.map(() => null), from: 0, log: [], ...emptyTally(), last: null })
/** Seconds from the start of a `roundChart` to its second half, and the step that is at. */
const halfway = (run: Pick<RigRun, 'chart' | 'transport'>) => { const step = run.chart.bars / 2 * run.chart.stepsInBar; return { step, seconds: step * stepSeconds(run.transport) } }
export const roundEnd = (run: RigRun) => run.origin + halfway(run).seconds
export function rigNoteTime(run: RigRun, note: Pick<RigNote, 'step'>): number {
  if (run.after) { const { step, seconds } = halfway(run); if (note.step >= step) return stepTime(run.origin + seconds, note.step - step, run.after) }
  return stepTime(run.origin, note.step, run.transport)
}
/** How many steps into the chart audio time `at` is. */
export function rigStep(run: RigRun, at: number): number {
  const { step, seconds } = halfway(run), since = at - run.origin
  return run.after && since > seconds ? step + (since - seconds) / stepSeconds(run.after) : since / stepSeconds(run.transport)
}

function judge(run: RigRun, index: number, judgement: Judgement, at: number, late?: number, heard?: string): RigRun {
  const judged = run.judged.slice()
  judged[index] = judgement
  let from = run.from
  while (from < judged.length && judged[from]) from++
  const note = run.chart.notes[index]!, log = [...run.log.slice(-299), { target: note.target, step: note.step, at: rigNoteTime(run, note), late: judgement === 'miss' ? null : late ?? 0 }]
  return { ...run, ...applyJudgement(run, judgement), judged, from, log, last: { judgement, target: run.chart.notes[index]!.target, at, ...(late === undefined ? {} : { late }), ...(heard ? { heard } : {}) } }
}
function pass(run: RigRun, index: number): RigRun {
  const judged = run.judged.slice()
  judged[index] = 'free'
  let from = run.from
  while (from < judged.length && judged[from]) from++
  return { ...run, judged, from }
}
/** What is waiting to be hit about now. */
export const waiting = (run: RigRun, at: number, within = 0.22): RigTarget[] => {
  const out: RigTarget[] = []
  for (let i = run.from; i < run.chart.notes.length; i++) {
    const note = run.chart.notes[i]!, off = rigNoteTime(run, note) - at
    if (off > within) break
    if (!run.judged[i] && off > -within) out.push(note.target)
  }
  return out
}
/** The waiting note a hit on `target` at `at` is nearest to, and how late it was. */
function nearest(run: RigRun, target: RigTarget, at: number): { index: number; late: number } | undefined {
  const within = WINDOWS.good
  let best: { index: number; late: number } | undefined
  for (let i = run.from; i < run.chart.notes.length; i++) {
    const note = run.chart.notes[i]!
    const late = at - rigNoteTime(run, note)
    if (late < -within) break
    if (note.target !== target || late > within || run.judged[i] || note.cue) continue
    if (!best || Math.abs(late) < Math.abs(best.late)) best = { index: i, late }
  }
  return best
}
/**
 * A hit on a pad or a key. An extra tap on a drum costs nothing, because real
 * drummers put taps between the notes, and one between strums is a strum in
 * the pattern's gap; a wrong key breaks the combo. `notes` is what a strum was
 * heard to hold: in time but on another chord, it is no better than good.
 */
export function rigHit(run: RigRun, target: RigTarget, at: number, notes?: readonly number[]): RigRun {
  const found = nearest(run, target, at)
  if (found) {
    const chord = run.chart.notes[found.index]!.chord
    if (!notes || !chord || isChord(notes, chord.notes)) return judge(run, found.index, judgementFor(found.late)!, at, found.late)
    const other = chordIn(notes)
    return judge(run, found.index, 'good', at, found.late, NOTE_NAMES[other.root] + (other.minor ? 'm' : ''))
  }
  return run.chart.station !== 'keys' ? run : { ...run, combo: 0, last: { judgement: 'miss', target, at } }
}
/** Notes nobody played in time are missed, but for those that were only shown. */
export function rigTick(run: RigRun, now: number): RigRun {
  let next = run
  for (let i = run.from; i < run.chart.notes.length; i++) {
    if (now - rigNoteTime(run, run.chart.notes[i]!) <= WINDOWS.good) break
    if (next.judged[i]) continue
    if (run.chart.notes[i]!.cue) next = pass(next, i)
    else next = judge(next, i, 'miss', now)
  }
  return next
}
/** The part twice over, for training: what comes round next is always in sight. */
export const roundChart = (chart: RigChart): RigChart =>
  ({ ...chart, bars: chart.bars * 2, notes: [...chart.notes, ...chart.notes.map(n => ({ ...n, step: n.step + chart.bars * chart.stepsInBar }))] })
/** Once a round of a `roundChart` is over, the next one becomes the first. The same run while it is not. */
export function nextRound(run: RigRun, now: number): RigRun {
  const half = run.chart.notes.length / 2, { step, seconds } = halfway(run)
  if (run.from < half || now < run.origin + seconds + 0.2) return run
  // What comes round is the second half, so what was only played to the player at the start is theirs from now on.
  const later = run.chart.notes.slice(half), { after, ...rest } = run
  return { ...rest, chart: { ...run.chart, notes: [...later.map(n => ({ ...n, step: n.step - step })), ...later] }, transport: after ?? run.transport, origin: run.origin + seconds, judged: [...run.judged.slice(half), ...new Array<null>(half).fill(null)], from: run.from - half }
}
export const rigFinished = (run: RigRun) => run.from >= run.chart.notes.length
export function rigResult(run: RigRun): { accuracy: number; stars: 0 | 1 | 2 | 3 } {
  const accuracy = accuracyOf(run, run.chart.notes.length - run.judged.filter(j => j === 'free').length)
  return { accuracy, stars: accuracy >= 0.9 ? 3 : accuracy >= 0.7 ? 2 : accuracy >= 0.4 ? 1 : 0 }
}

/**
 * How late this player's hits reach the game: the sound's way to their ears
 * and the hit's way back. Learned from the hits themselves, so nobody has to
 * set it. On a steady hi-hat a late hit is as near the next note as its own,
 * so every hit names each note it could be, and the delay that explains most
 * of the last hits wins.
 */
export class Lateness {
  private readonly seen: number[][] = []
  private value: number
  constructor(start = 0) { this.value = Number.isFinite(start) ? Math.min(0.25, Math.max(-0.1, start)) : 0 }
  get seconds() { return this.value }
  /** A hit at the raw time `at`; answers the time to score it by. */
  hear(run: RigRun, target: RigTarget, at: number): number {
    const could: number[] = []
    for (const note of run.chart.notes) {
      const late = at - rigNoteTime(run, note)
      if (late < -0.1) break
      if (note.target === target && late <= 0.25) could.push(late)
    }
    if (could.length) {
      this.seen.push(could)
      if (this.seen.length > 24) this.seen.shift()
      if (this.seen.length >= 6) this.learn()
    }
    return at - this.value
  }
  private learn() {
    let best: number[] = [], value = this.value
    for (const guess of this.seen.flat()) {
      const near = this.seen.flatMap(could => { const c = could.filter(l => Math.abs(l - guess) < 0.035); return c.length ? [c[0]!] : [] })
      if (near.length > best.length || (near.length === best.length && Math.abs(guess) < Math.abs(value))) { best = near; value = guess }
    }
    if (best.length < this.seen.length * 0.6) return
    best.sort((a, b) => a - b)
    this.value = best[Math.floor(best.length / 2)]!
  }
}
