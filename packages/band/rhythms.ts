// Drum rhythms to learn (owner direction 2026-12-23: "this should function as
// best as possible for training drum rhythms"). The beats every drummer starts
// with, easiest first, each a bar or a few written as sixteenths; and what a
// training makes of a round: a word on what to mend, and the next speed. The
// foot is shown and sounded and never scored ("say when the foot beats happen,
// we just won't score them"). Pure and deterministic, unit tested.
import { RIG_BARS } from './rig-trainer.ts'
import type { RigChart, RigNote, RigRun, RigTarget } from './rig-trainer.ts'
import { RIG_LABELS, TRACE_ORDER } from './rig.ts'
import type { DrumPart } from './rig.ts'

/** One line of a rhythm: sixteenths, four to a group; x is a hit, R and L say with which stick. */
type Lines = Partial<Record<DrumPart, string>>
export type Rhythm = { id: string; name: string; how: string; lines: Lines }
const STEPS = 16
const EIGHTHS = 'x.x.x.x.x.x.x.x.', BACKBEAT = '....x.......x...'

export const RHYTHMS: readonly Rhythm[] = [
  { id: 'first', name: 'First beat', how: 'One hand keeps time, the other plays 2 and 4.', lines: { hat: 'x...x...x...x...', snare: BACKBEAT, kick: 'x.......x.......' } },
  { id: 'rock', name: 'Rock beat', how: 'Eighths on the hi-hat, snare on 2 and 4.', lines: { hat: EIGHTHS, snare: BACKBEAT, kick: 'x.......x.......' } },
  { id: 'rock-push', name: 'Rock with a push', how: 'The rock beat, with a second kick just after 3.', lines: { hat: EIGHTHS, snare: BACKBEAT, kick: 'x.......x.x.....' } },
  { id: 'half-time', name: 'Half-time', how: 'One big snare on 3. Leave it room.', lines: { hat: EIGHTHS, snare: '........x.......', kick: 'x.....x.........' } },
  { id: 'dance', name: 'Four on the floor', how: 'Kick on every beat, hi-hat between them.', lines: { hat: '..x...x...x...x.', snare: BACKBEAT, kick: 'x...x...x...x...' } },
  { id: 'toms', name: 'Floor tom drive', how: 'The rock beat, moved to the floor tom.', lines: { 'tom-3': EIGHTHS, snare: BACKBEAT, kick: 'x.......x.......' } },
  { id: 'one-drop', name: 'One drop', how: 'Reggae: nothing on 1, snare and kick together on 3.', lines: { hat: EIGHTHS, snare: '........x.......', kick: '........x.......' } },
  { id: 'fill', name: 'Beat and a fill', how: 'Three bars of rock, then round the toms.', lines: {
    crash: 'x...............' + '................'.repeat(3), hat: '..x.x.x.x.x.x.x.' + EIGHTHS.repeat(2) + 'x.x.x.x.........', snare: BACKBEAT.repeat(3) + '....x...xx......',
    'tom-1': '................'.repeat(3) + '..........xx....', 'tom-2': '................'.repeat(3) + '............xx..', 'tom-3': '................'.repeat(3) + '..............xx', kick: 'x.......x.......'.repeat(4) } },
  { id: 'paradiddle', name: 'Paradiddle', how: 'Right left right right, left right left left.', lines: { snare: 'RLRRLRLLRLRRLRLL', kick: 'x...x...x...x...' } },
  { id: 'sixteenths', name: 'Sixteenths', how: 'Both sticks on the hi-hat, the right one drops to the snare.', lines: { hat: 'RLRL.LRLRLRL.LRL', snare: '....R.......R...', kick: 'x.......x.x.....' } },
  { id: 'bossa', name: 'Bossa nova', how: 'Steady ride, and the snare plays across it.', lines: { ride: EIGHTHS, snare: 'x.....x.....x...' + '....x.....x.....', kick: 'x.....x.x.....x.' } },
  { id: 'funk', name: 'Funk', how: 'The kick and the snare answer each other off the beat.', lines: { hat: EIGHTHS, snare: '....x..x.x..x..x', kick: 'x.x.......x..x..' } },
]
export const rhythmBars = (rhythm: Rhythm) => Math.max(...Object.values(rhythm.lines).map(line => line.length)) / STEPS

/** A rhythm as something to play, for `bars` bars of four beats. */
export function rhythmChart(rhythm: Rhythm, bars = RIG_BARS): RigChart {
  const notes: RigNote[] = []
  for (let step = 0; step < bars * STEPS; step++) for (const target of [...TRACE_ORDER, 'kick'] as const) {
    const line = rhythm.lines[target], mark = line?.[step % line.length]
    if (!mark || mark === '.') continue
    if (target === 'kick') notes.push({ step, target, length: 1, hand: 'foot', cue: true })
    else if (mark === 'x') notes.push({ step, target, length: 1, hand: target === 'snare' || target === 'crash' ? 'left' : 'right' })
    else notes.push({ step, target, length: 1, hand: mark === 'L' ? 'left' : 'right', stick: mark as 'L' | 'R' })
  }
  return { station: 'drums', level: 'easy', bars, stepsInBar: STEPS, notes }
}

/** The first `steps` of a part played to the player before it is theirs. */
export const listenFirst = (chart: RigChart, steps: number): RigChart =>
  ({ ...chart, notes: chart.notes.map(n => n.step < steps ? { ...n, cue: true, listen: true } : n) })

/** Every note judged in the round that began at `from`, up to `to`, in seconds. */
const round = (run: RigRun, from: number, to: number) => run.log.filter(e => e.at >= from - 0.01 && e.at < to - 0.01)
/** What share of a round was in time, or null when nothing in it was. */
export function roundAccuracy(run: RigRun, from: number, to: number): number | null {
  const all = round(run, from, to), hit = all.filter(e => e.late !== null).length
  return hit ? hit / all.length : null
}
const label = (target: RigTarget) => typeof target === 'string' && target !== 'strum' ? RIG_LABELS[target] : 'It'
/** The one thing to mend after a round, in a few words. */
export function roundReport(run: RigRun, from: number, to: number): string {
  const all = round(run, from, to)
  if (!all.some(e => e.late !== null)) return ''
  const parts = [...new Set(all.map(e => e.target))].map(target => {
    const its = all.filter(e => e.target === target), late = its.flatMap(e => e.late === null ? [] : [e.late])
    return { target, of: its.length, missed: its.length - late.length, late: late.length >= 3 ? late.reduce((a, b) => a + b) / late.length : 0 }
  })
  const worst = parts.sort((a, b) => b.missed / b.of - a.missed / a.of)[0]!
  if (worst.missed / worst.of >= 0.2) return label(worst.target) + ': ' + (worst.of - worst.missed) + ' of ' + worst.of
  const off = parts.sort((a, b) => Math.abs(b.late) - Math.abs(a.late))[0]!
  if (Math.abs(off.late) > 0.03) return label(off.target) + (off.late > 0 ? ' a little late' : ' a little early')
  return parts.some(p => p.missed) ? 'Nearly clean' : 'Clean'
}

export const SLOWEST = 0.4, FIRST_PACE = 0.6
/** The speed for the next round: up a little after a good one, down after a poor one, the same where nothing was heard. */
export function nextPace(pace: number, accuracy: number | null): number {
  if (accuracy === null) return pace
  const by = accuracy >= 0.9 ? 0.05 : accuracy < 0.6 ? -0.05 : 0
  return Math.round(Math.min(1, Math.max(SLOWEST, pace + by)) * 100) / 100
}
