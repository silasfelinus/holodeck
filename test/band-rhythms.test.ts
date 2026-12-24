import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RHYTHMS, SLOWEST, listenFirst, nextPace, rhythmBars, rhythmChart, roundAccuracy, roundReport } from '../packages/band/rhythms.ts'
import { nextRound, rigHit, rigNoteTime, rigResult, rigStep, rigTick, roundChart, roundEnd, startRigRun } from '../packages/band/rig-trainer.ts'
import type { RigRun } from '../packages/band/rig-trainer.ts'

const four = { bpm: 60, beatsPerBar: 4 as const, swing: 0 }
const rock = RHYTHMS.find(r => r.id === 'rock')!

test('every rhythm is whole bars that two hands can play, with a foot that is only shown', () => {
  assert.equal(new Set(RHYTHMS.map(r => r.id)).size, RHYTHMS.length)
  for (const rhythm of RHYTHMS) {
    for (const line of Object.values(rhythm.lines)) assert.ok(/^[xRL.]+$/.test(line) && [16, 32, 64].includes(line.length), rhythm.id + ' ' + line.length)
    assert.ok([1, 2, 4].includes(rhythmBars(rhythm)))
    const { notes } = rhythmChart(rhythm, 4), hands = new Map<number, number>()
    for (const n of notes) if (n.hand !== 'foot') hands.set(n.step, (hands.get(n.step) ?? 0) + 1)
    assert.ok([...hands.values()].every(n => n <= 2), rhythm.id)
    assert.ok(notes.some(n => n.target === 'kick') && notes.every(n => !!n.cue === (n.target === 'kick')), rhythm.id)
    assert.ok(notes.every((n, i) => !i || n.step >= notes[i - 1]!.step))
    // A stick is named once at a time.
    for (const hand of ['L', 'R']) assert.equal(new Set(notes.filter(n => n.stick === hand).map(n => n.step)).size, notes.filter(n => n.stick === hand).length)
  }
})
/** A round played with the snare left out and the hi-hat early. */
const play = (run: RigRun, end: number, late: (target: unknown) => number | null) => {
  for (const note of run.chart.notes) {
    const at = rigNoteTime(run, note)
    if (at >= end) break
    const by = note.cue ? null : late(note.target)
    run = rigTick(run, at - 0.1)
    if (by !== null) run = rigHit(run, note.target, at + by)
  }
  return rigTick(run, end + 0.05)
}
test('the rhythm is played to them first, then it is theirs, and the foot never counts', () => {
  const chart = listenFirst(roundChart(rhythmChart(rock, 4)), 32)
  assert.ok(chart.notes.filter(n => n.listen).every(n => n.step < 32 && n.cue))
  let run = play(startRigRun(chart, 10, four), 10 + 16, () => null)
  // Two bars of listening are not judged; the two after them are, without the kick.
  assert.equal(run.counts.miss, 2 * (8 + 2))
  assert.equal(rigHit(run, 'kick', rigNoteTime(run, run.chart.notes.find(n => n.step === 64 && n.cue)!)), run)
  run = nextRound(run, 26.5)
  assert.ok(run.origin === 26 && !run.chart.notes.some(n => n.listen))
  run = play(run, 42, () => 0)
  assert.equal(run.counts.perfect, 4 * (8 + 2))
  assert.equal(roundAccuracy(run, 26, 42), 1)
  const once = play(startRigRun(rhythmChart(rock, 4), 0, four), 16, () => 0)
  assert.deepEqual(rigResult(once), { accuracy: 1, stars: 3 })
})
test('a round says the one thing to mend, and the speed follows how it went', () => {
  const begin = () => startRigRun(roundChart(rhythmChart(rock, 4)), 0, four), said = (late: (t: unknown) => number | null) => { const run = play(begin(), 16, late); return [roundReport(run, 0, 16), roundAccuracy(run, 0, 16)] }
  assert.deepEqual(said(() => 0.01), ['Clean', 1])
  assert.deepEqual(said(t => t === 'hat' ? -0.05 : 0), ['Hi-hat a little early', 1])
  assert.deepEqual(said(t => t === 'snare' ? null : 0), ['Snare: 0 of 8', 0.8])
  assert.deepEqual(said(() => null), ['', null])
  assert.equal(nextPace(0.6, 1), 0.65)
  assert.equal(nextPace(0.6, 0.8), 0.6)
  assert.equal(nextPace(0.6, 0.3), 0.55)
  assert.equal(nextPace(0.6, null), 0.6)
  assert.deepEqual([nextPace(1, 1), nextPace(SLOWEST, 0.1)], [1, SLOWEST])
})
test('a new speed takes over on the bar line, and every note keeps its place', () => {
  const faster = { ...four, bpm: 80 }, run = { ...startRigRun(roundChart(rhythmChart(rock, 4)), 5, four), after: faster }
  assert.equal(roundEnd(run), 21)
  assert.equal(rigNoteTime(run, { step: 60 }), 20)
  assert.equal(rigNoteTime(run, { step: 64 }), 21)
  assert.equal(rigNoteTime(run, { step: 68 }), 21.75)
  assert.equal(rigStep(run, 20), 60)
  assert.equal(rigStep(run, 21.75), 68)
  const next = nextRound(play(run, 21, () => 0), 21.3)
  assert.deepEqual([next.origin, next.transport, next.after], [21, faster, undefined])
  assert.equal(rigNoteTime(next, { step: 4 }), 21.75)
})
