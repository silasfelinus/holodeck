import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampBpm, nextBarStep, retime, stepAt, stepPosition, stepTime, stepsDue, stepsPerBar } from '../packages/band/clock.ts'
import type { Transport } from '../packages/band/clock.ts'
import { PROGRESSIONS, UKE_STRINGS, chordAtBar, degreeChord, midiToHz, pentatonic, pitchClass, romanNumeral, ukeShape } from '../packages/band/theory.ts'
import { DRUM_PATTERN_IDS, DRUM_VOICES, KIT_IDS, cycleCell, patternSteps, voiceSound } from '../packages/band/kits.ts'
import {
  INSTRUMENT_KINDS, MAX_INSTRUMENTS, addInstrument, defaultSong, parseSong, removeInstrument, setMeter, updateInstrument,
} from '../packages/band/song.ts'
import type { DrumsPart, LooperPart, Song } from '../packages/band/song.ts'
import { autoEvents, bandStep, barPosition } from '../packages/band/auto.ts'
import {
  LANES, WINDOWS, laneFromStick, laneNotes, makeChart, noteTime, runFinished, runResult, startRun, trainerHit, trainerTick,
} from '../packages/band/trainer.ts'

const four: Transport = { bpm: 120, beatsPerBar: 4, swing: 0 }

test('the beat clock: steps are sixteenths, swing delays every second one, nothing scheduled twice', () => {
  assert.equal(stepTime(10, 4, four), 10.5, 'a beat at 120 bpm is half a second')
  assert.equal(stepsPerBar(four), 16)
  const swung = { ...four, swing: 0.5 }
  assert.equal(stepTime(0, 1, swung), 0.125 + 0.0625)
  assert.equal(stepTime(0, 2, swung), 0.25, 'even steps stay on the grid')
  // Frame-sized windows cover every step exactly once.
  for (const transport of [four, swung, { bpm: 77, beatsPerBar: 3, swing: 0.2 } as Transport]) {
    const seen: number[] = []
    for (let t = 0; t < 8; t += 1 / 72) seen.push(...stepsDue(0, t, t + 1 / 72, transport))
    assert.deepEqual(seen, Array.from({ length: seen.length }, (_, i) => i), 'in order, no gaps or repeats')
    assert.ok(seen.length >= Math.floor(8 / (60 / transport.bpm / 4)) - 1)
  }
  assert.deepEqual(stepsDue(0, 1, 1, four), [])
  assert.equal(stepAt(0, 0.124, four), 0)
  assert.equal(stepAt(0, 0.125, four), 1)
  // A tempo change keeps the band at the same place in the song.
  const faster = { ...four, bpm: 150 }
  const origin = retime(0, 3, four, faster)
  assert.ok(Math.abs(stepPosition(origin, 3, faster) - stepPosition(0, 3, four)) < 1e-9)
  assert.equal(nextBarStep(0, 0.01, four), 16)
  assert.equal(nextBarStep(0, 0, four), 0)
  assert.equal(clampBpm(400), 200)
  assert.equal(clampBpm(Number.NaN), 100)
})

test('theory: diatonic chords, numerals, progressions and pentatonic lanes', () => {
  const C = { root: 0, mode: 'major' as const }
  assert.deepEqual(degreeChord(C, 1).notes, [60, 64, 67])
  assert.equal(degreeChord(C, 6).name, 'Am')
  assert.equal(degreeChord(C, 7).quality, 'diminished')
  assert.equal(romanNumeral(C, 5), 'V')
  assert.equal(romanNumeral(C, 2), 'ii')
  const Am = { root: 9, mode: 'minor' as const }
  assert.equal(degreeChord(Am, 1).name, 'Am')
  assert.equal(degreeChord(Am, 3).name, 'C')
  assert.equal(chordAtBar(C, 'pop', 1).name, 'G')
  assert.equal(chordAtBar(C, 'pop', 5).name, 'G', 'progressions wrap')
  assert.equal(chordAtBar(C, 'blues', 4).name, 'F7')
  assert.deepEqual(chordAtBar(C, 'blues', 0).notes, [60, 64, 67, 70])
  assert.equal(Math.round(midiToHz(69)), 440)
  assert.deepEqual(pentatonic(C, 61).map(pitchClass), [0, 2, 4, 7, 9])
  assert.ok(pentatonic(C, 61)[0]! >= 61)
  for (const p of PROGRESSIONS) assert.ok(p.degrees.every(d => d >= 1 && d <= 7), p.id)
})

test('ukulele shapes: every chord of every key has an open-position fingering with root and third', () => {
  for (let root = 0; root < 12; root++) for (const mode of ['major', 'minor'] as const) for (let degree = 1; degree <= 6; degree++) {
    const chord = degreeChord({ root, mode }, degree)
    const shape = ukeShape(chord)
    const sounding = new Set(shape.notes.map(pitchClass))
    assert.ok(sounding.has(pitchClass(chord.notes[0]!)) && sounding.has(pitchClass(chord.notes[1]!)), chord.name)
    assert.ok(shape.frets.every(f => f >= 0 && f <= 5))
    shape.frets.forEach((f, i) => assert.equal(shape.notes[i], UKE_STRINGS[i]! + f))
  }
  assert.deepEqual(ukeShape(degreeChord({ root: 0, mode: 'major' }, 1)).frets, [0, 0, 0, 3], 'C is the familiar one-finger shape')
  assert.deepEqual(ukeShape(degreeChord({ root: 0, mode: 'major' }, 6)).frets, [2, 0, 0, 0], 'Am')
})

test('drum kits: every kit sounds every voice, tweaks scale it, patterns fill the bar', () => {
  for (const kit of KIT_IDS) for (const voice of DRUM_VOICES) {
    const s = voiceSound(kit, voice)
    assert.ok(s.pitch > 20 && s.decay > 0 && s.level > 0 && s.noise >= 0 && s.noise <= 1, kit + ' ' + voice)
  }
  const tuned = voiceSound('studio', 'kick', { tune: 2, decay: 0.5, level: 0.5 })
  assert.equal(tuned.pitch, voiceSound('studio', 'kick').pitch * 2)
  for (const id of DRUM_PATTERN_IDS) {
    const steps = patternSteps(id, 16)
    assert.ok(DRUM_VOICES.every(v => steps[v].length === 16))
    assert.ok(DRUM_VOICES.some(v => steps[v].some(x => x > 0)), id)
  }
  assert.equal(patternSteps('rock', 12).kick.length, 12)
  assert.deepEqual([cycleCell(0), cycleCell(1), cycleCell(0.55)], [1, 0.55, 0])
})

test('songs: the default band has every instrument, survives a JSON round trip, and bad data is refused', () => {
  const song = defaultSong()
  assert.deepEqual(song.instruments.map(i => i.kind), [...INSTRUMENT_KINDS])
  assert.deepEqual(parseSong(JSON.parse(JSON.stringify(song))), song)
  let more: Song = song
  for (let i = 0; i < 20; i++) more = addInstrument(more, 'drums')
  assert.equal(more.instruments.length, MAX_INSTRUMENTS)
  assert.equal(new Set(more.instruments.map(i => i.id)).size, MAX_INSTRUMENTS, 'unique ids')
  const fewer = removeInstrument(song, 'keys-1')
  assert.ok(!fewer.instruments.some(i => i.id === 'keys-1'))
  assert.equal(addInstrument(fewer, 'keys').instruments.at(-1)!.id, 'keys-1', 'ids are reused once free')
  const waltz = setMeter(song, 3)
  const drums = waltz.instruments.find(i => i.kind === 'drums') as DrumsPart
  assert.equal(drums.steps.kick.length, 12)
  assert.deepEqual(parseSong(JSON.parse(JSON.stringify(waltz))), waltz)
  const bad = (change: (s: any) => void) => { const s = JSON.parse(JSON.stringify(song)); change(s); assert.throws(() => parseSong(s)) }
  bad(s => { s.version = 2 })
  bad(s => { s.name = '' })
  bad(s => { s.name = 'x'.repeat(41) })
  bad(s => { s.transport.bpm = 999 })
  bad(s => { s.transport.beatsPerBar = 5 })
  bad(s => { s.extra = 1 })
  bad(s => { s.instruments[0].steps.kick.push(1) })
  bad(s => { s.instruments[0].id = '../x' })
  bad(s => { s.instruments.find((i: any) => i.kind === 'mic').mode = 'auto' })
  bad(s => { s.instruments.push(s.instruments[0]) })
  bad(s => { s.instruments.find((i: any) => i.kind === 'looper').layers = [{ id: 'layer-1', muted: false, events: [{ step: 99, part: 'keys-1', note: 60, velocity: 1, length: 1 }] }] })
  const looped = updateInstrument<LooperPart>(song, 'looper-1', l => ({ ...l, layers: [{ id: 'layer-1', muted: false, events: [{ step: 3, part: 'keys-1', note: 64, velocity: 0.8, length: 2 }] }] }))
  assert.deepEqual(parseSong(JSON.parse(JSON.stringify(looped))), looped)
  // A song saved before the kit had a third tom and a ride opens with both silent.
  const older = JSON.parse(JSON.stringify(defaultSong()))
  for (const part of older.instruments) if (part.kind === 'drums') for (const table of [part.steps, part.tweaks]) { delete table['mid-tom']; delete table.ride }
  assert.deepEqual(parseSong(older), defaultSong())
  delete older.instruments[0].steps.kick
  assert.throws(() => parseSong(older), 'but a table missing one of the first eight is damaged')
})

test('auto play: every auto instrument plays in the first bars, live and muted parts stay silent', () => {
  const song = defaultSong()
  const played = new Set<string>()
  for (let step = 0; step < 64; step++) for (const e of bandStep(song, step)) {
    played.add(e.part)
    assert.ok(e.velocity > 0 && e.velocity <= 1 && e.length >= 1)
    if (e.voice) assert.equal(e.notes.length, 0); else assert.ok(e.notes.length > 0 && e.notes.every(n => n >= 24 && n <= 108))
  }
  for (const part of song.instruments) assert.equal(played.has(part.id), part.mode === 'auto', part.id)
  const drums = song.instruments[0]!
  assert.ok(autoEvents(song, drums, 0).some(e => e.voice === 'kick'), 'rock starts on the kick')
  assert.deepEqual(autoEvents(song, { ...drums, muted: true }, 0), [])
  assert.deepEqual(autoEvents(song, { ...drums, mode: 'live' }, 0), [])
  // The uke strums the bar's chord: G in the second bar of the pop progression in C.
  const uke = song.instruments.find(i => i.kind === 'uke')!
  const strum = autoEvents(song, uke, 16)[0]!
  assert.equal(strum.strum, 'down')
  assert.deepEqual(new Set(strum.notes.map(pitchClass)), new Set([7, 11, 2]))
  assert.deepEqual(barPosition(song, 21), { bar: 1, inBar: 5, beat: 1, sub: 1, stepsInBar: 16 })
  // Sax on auto plays chord tones of the medium chart.
  const sax = { ...song.instruments.find(i => i.kind === 'sax')!, mode: 'auto' as const }
  const lanes = laneNotes(song.key)
  const notes = Array.from({ length: 64 }, (_, s) => autoEvents(song, sax, s)).flat()
  assert.ok(notes.length >= 12 && notes.every(e => lanes.includes(e.notes[0]!)))
  // The accordion's oom-pah: bass on beats one and three, a chord between.
  const accordion = { ...song.instruments.find(i => i.kind === 'accordion')!, mode: 'auto' as const }
  const bar = Array.from({ length: 16 }, (_, s) => autoEvents(song, accordion, s))
  assert.equal(bar[0]![0]!.notes.length, 1)
  assert.equal(bar[4]![0]!.notes.length, 3)
  assert.equal(bar[8]![0]!.notes.length, 1)
  assert.deepEqual(bar[2], [])
  const melody = { ...accordion, style: 'melody' as const }
  assert.ok(Array.from({ length: 64 }, (_, s) => autoEvents(song, melody, s)).flat().every(e => laneNotes(song.key, 'accordion').includes(e.notes[0]!)))
})

test('sax trainer: charts fit the song, the stick picks lanes, and timing is scored', () => {
  const key = { root: 7, mode: 'major' as const }
  for (const level of ['easy', 'medium', 'hard'] as const) {
    const chart = makeChart(key, 'pop', four, level)
    assert.equal(chart.bars, 8)
    assert.ok(chart.notes.every(n => n.lane >= 0 && n.lane < LANES && n.step >= 0 && n.step < chart.bars * 16))
    assert.equal(new Set(chart.notes.map(n => n.step)).size, chart.notes.length, 'one note at a time')
    assert.deepEqual(makeChart(key, 'pop', four, level), chart, 'deterministic')
  }
  const counts = ['easy', 'medium', 'hard'].map(l => makeChart(key, 'pop', four, l as 'easy').notes.length)
  assert.ok(counts[0]! < counts[1]! && counts[1]! < counts[2]!, 'harder levels have more notes')
  assert.equal(makeChart(key, 'blues', four, 'easy').bars, 12)
  assert.equal(laneFromStick(0, 0), 0)
  assert.equal(laneFromStick(-0.9, 0.1), 1)
  assert.equal(laneFromStick(0.1, -0.9), 2)
  assert.equal(laneFromStick(0.9, 0), 3)
  assert.equal(laneFromStick(0, 0.9), 4)

  const chart = makeChart(key, 'pop', four, 'easy')
  let run = startRun(chart, 100, four)
  const [first, second, third] = chart.notes
  run = trainerHit(run, first!.lane, noteTime(run, first!) + 0.02)
  assert.equal(run.judged[0], 'perfect')
  assert.equal(run.score, 100)
  run = trainerHit(run, second!.lane, noteTime(run, second!) - (WINDOWS.perfect + 0.03))
  assert.equal(run.judged[1], 'good')
  assert.equal(run.combo, 2)
  run = trainerHit(run, (third!.lane + 1) % LANES, noteTime(run, third!))
  assert.equal(run.judged[2], null, 'a wrong note scores nothing')
  assert.equal(run.combo, 0, 'and breaks the combo')
  run = trainerTick(run, noteTime(run, third!) + WINDOWS.good + 0.01)
  assert.equal(run.judged[2], 'miss')
  run = trainerTick(run, 1e6)
  assert.ok(runFinished(run))
  assert.equal(runResult(run).stars, 0)
  assert.equal(run.bestCombo, 2)
})
