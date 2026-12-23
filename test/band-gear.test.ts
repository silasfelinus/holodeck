import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ClockGap, KIT_NOTES, kindOfPort, parseGearSend, parseStageSend, readMidi } from '../packages/band/gear.ts'
import type { GearEvent } from '../packages/band/gear.ts'
import { GearRelay } from '../packages/band/gear-relay.ts'
import type { RelayMember } from '../packages/band/gear-relay.ts'
import { DRUM_PARTS } from '../packages/band/rig.ts'
import { Lateness, drumChart, keysChart, ukeChart, nextRound, roundChart, rigFinished, rigHit, rigNoteTime, rigResult, rigTick, startRigRun, waiting } from '../packages/band/rig-trainer.ts'
import { defaultSong } from '../packages/band/song.ts'
import type { DrumsPart } from '../packages/band/song.ts'
import { chordAtBar, pitchClass } from '../packages/band/theory.ts'
import { DRUM_PATTERN_IDS, patternSteps } from '../packages/band/kits.ts'

test('a TD-17 and an MX88 are known by name, and their messages by what was played', () => {
  assert.equal(kindOfPort('TD-17'), 'drums')
  assert.equal(kindOfPort('TD-17 MIDI', 'Roland'), 'drums')
  assert.equal(kindOfPort('Yamaha MX Series-1', 'Yamaha Corporation'), 'keys')
  assert.equal(kindOfPort('Yamaha MX Series-2', 'Yamaha Corporation'), undefined, 'its remote-control port plays nothing')
  assert.equal(kindOfPort('MX88'), 'keys')
  assert.equal(kindOfPort('Midi Through Port-0'), undefined)
  assert.equal(kindOfPort('Some USB Piano'), 'keys')
  assert.deepEqual(readMidi([0x99, 38, 127], 'drums', 5), { from: 'drums', at: 5, type: 'on', note: 38, velocity: 1 })
  assert.equal(readMidi([0x89, 38, 64], 'drums', 5), undefined)
  assert.deepEqual(readMidi([0x90, 60, 0], 'keys', 5), { from: 'keys', at: 5, type: 'off', note: 60 }, 'a silent note on is a release')
  assert.equal(readMidi([0xb9, 4, 90], 'drums', 5), undefined, 'the hi-hat pedal\'s travel is not a hit')
  for (const other of [[0xf8], [0xfe], [0xb0, 1, 64], [0xe0, 0, 64], []]) assert.equal(readMidi(other, 'keys', 5), undefined)
  // Every pad of the kit has at least one note.
  for (const part of DRUM_PARTS) assert.ok(Object.values(KIT_NOTES).some(n => n.part === part), part)
})

test('the relay carries one account\'s playing to its own headset only, checked, and slows a flood', () => {
  let now = 0
  const relay = new GearRelay(() => now)
  const member = (actorId: number, role: 'gear' | 'stage') => { const heard: { type: string }[] = []; const m: RelayMember & { heard: typeof heard } = { actorId, role, heard, send: text => void heard.push(JSON.parse(text)) }; return m }
  const kit = member(1, 'gear'), stage = member(1, 'stage'), other = member(2, 'stage')
  relay.join(kit)
  assert.deepEqual(kit.heard, [{ type: 'there', there: false }])
  relay.receive(kit, JSON.stringify({ type: 'has', has: { drums: true, keys: false, uke: false } }))
  relay.join(other); relay.join(stage)
  assert.deepEqual(stage.heard, [{ type: 'there', there: true }, { type: 'has', has: { drums: true, keys: false, uke: false } }], 'a headset that comes later still hears what is plugged in')
  assert.deepEqual(kit.heard.at(-1), { type: 'there', there: true })
  const events: GearEvent[] = [{ from: 'drums', at: 12.5, type: 'on', note: 38, velocity: 0.5 }]
  relay.receive(kit, JSON.stringify({ type: 'gear', events }))
  assert.deepEqual(stage.heard.at(-1), { type: 'gear', events })
  assert.deepEqual(other.heard, [{ type: 'there', there: false }])
  relay.receive(stage, JSON.stringify({ type: 'ping', sent: 3 }))
  assert.deepEqual(kit.heard.at(-1), { type: 'ping', sent: 3 })
  assert.throws(() => relay.receive(stage, JSON.stringify({ type: 'gear', events })), 'a headset plays nothing into the kit')
  assert.throws(() => relay.receive(kit, '{'))
  assert.throws(() => { for (let i = 0; i < 1000; i++) relay.receive(kit, JSON.stringify({ type: 'pong', sent: 1, here: 2 })) }, /Too many/)
  now = 1000
  relay.receive(kit, JSON.stringify({ type: 'pong', sent: 1, here: 2 }))
  relay.leave(kit)
  assert.deepEqual(stage.heard.at(-1), { type: 'there', there: false })
  for (let i = 0; i < 4; i++) assert.equal(relay.join(member(3, 'gear')), true)
  assert.equal(relay.join(member(3, 'gear')), false)
  for (const bad of [null, { type: 'gear', events: [] }, { type: 'gear', events: [{ from: 'drums', at: 1, type: 'on', note: 200, velocity: 1 }] }, { type: 'gear', events: [{ from: 'sax', at: 1, type: 'off', note: 2 }] }, { type: 'has', has: { drums: 1, keys: true, uke: false } }, { type: 'pong', sent: 1 }]) assert.throws(() => parseGearSend(bad))
  assert.throws(() => parseStageSend({ type: 'ping' }))
})

test('the clock gap goes by the quickest trip, so slow wifi does not move a hit', () => {
  const gap = new ClockGap()
  assert.equal(gap.here(50), 50)
  // Their clock is 5000 ahead. One slow, lopsided trip and one quick one.
  gap.add(100, 5100 + 90, 200)
  gap.add(300, 5300 + 4, 308)
  assert.equal(gap.trip, 8)
  assert.equal(gap.here(5310), 310)
  gap.add(400, 5400, 9999)
  assert.equal(gap.trip, 8, 'a trip that got lost says nothing')
})

const four = { bpm: 120, beatsPerBar: 4 as const, swing: 0 }, three = { ...four, beatsPerBar: 3 as const }
test('every drum pattern becomes a part two hands and a foot can play, and harder levels have more of it', () => {
  for (const id of DRUM_PATTERN_IDS) for (const t of [four, three]) {
    const part = { steps: patternSteps(id, t.beatsPerBar * 4) }
    const charts = (['easy', 'medium', 'hard'] as const).map(level => drumChart(part, t, level))
    for (const chart of charts) {
      const steps = new Map<number, number>()
      for (const n of chart.notes) {
        assert.ok(n.step >= 0 && n.step < chart.bars * chart.stepsInBar)
        if (n.hand !== 'foot') steps.set(n.step, (steps.get(n.step) ?? 0) + 1)
      }
      assert.ok([...steps.values()].every(n => n <= 2), id + ' asks for a third hand')
      assert.ok(chart.notes.length >= chart.bars * 2, id + ' ' + chart.level + ' has something to play')
      assert.ok(chart.notes.every((n, i) => !i || n.step >= chart.notes[i - 1]!.step), 'in order')
    }
    assert.ok(charts[0]!.notes.length < charts[2]!.notes.length, id)
  }
  const hard = drumChart({ steps: patternSteps('rock', 16) }, four, 'hard')
  for (const pad of ['tom-1', 'tom-2', 'tom-3', 'crash', 'kick', 'snare', 'hat'] as const) assert.ok(hard.notes.some(n => n.target === pad), pad)
})

test('the keyboard part stays in the song\'s key and on the keyboard; the left hand joins on Hard', () => {
  const song = defaultSong()
  for (const root of [0, 6, 11]) for (const level of ['easy', 'medium', 'hard'] as const) {
    const chart = keysChart({ ...song, key: { root, mode: 'minor' } }, level)
    assert.ok(chart.notes.every(n => typeof n.target === 'number' && n.target >= 36 && n.target <= 84))
    assert.equal(chart.notes.some(n => n.hand === 'left'), level === 'hard')
  }
})

test('the kick counts neither way where only the hands are seen, and what is asked for now is known', () => {
  const drums = defaultSong().instruments.find(i => i.kind === 'drums') as DrumsPart
  const chart = drumChart(drums, four, 'medium'), free = (note: { target: unknown }) => note.target === 'kick'
  let run = startRigRun(chart, 10, four)
  for (const note of chart.notes) {
    const at = rigNoteTime(run, note)
    assert.ok(waiting(run, at).includes(note.target))
    run = rigTick(run, at, free)
    if (note.target !== 'kick') run = rigHit(run, note.target, at)
  }
  run = rigTick(run, 1000, free)
  assert.ok(rigFinished(run) && run.judged.includes('free'))
  assert.equal(run.counts.miss, 0)
  assert.deepEqual(rigResult(run), { accuracy: 1, stars: 3 })
  assert.deepEqual(waiting(run, 1000), [])
})
test('hits score by the shared rules: extra taps on a drum are free, a wrong key is not', () => {
  const drums = defaultSong().instruments.find(i => i.kind === 'drums') as DrumsPart
  const chart = drumChart(drums, four, 'medium')
  let run = startRigRun(chart, 10, four)
  for (const note of chart.notes) run = rigHit(rigTick(run, rigNoteTime(run, note)), note.target, rigNoteTime(run, note) + 0.01)
  assert.ok(rigFinished(run))
  assert.deepEqual(rigResult(run), { accuracy: 1, stars: 3 })
  assert.equal(run.bestCombo, chart.notes.length)
  let tapped = startRigRun(chart, 10, four)
  tapped = rigHit(tapped, chart.notes[0]!.target, 10)
  assert.equal(rigHit(tapped, 'tom-2', 10.02).combo, 1)
  const keys = startRigRun(keysChart(defaultSong(), 'easy'), 10, four)
  const first = rigHit(keys, keys.chart.notes[0]!.target, 10)
  assert.equal(first.combo, 1)
  assert.equal(rigHit(first, 61, 10.02).combo, 0)
  assert.ok(rigFinished(rigTick(keys, 1000)) && rigResult(rigTick(keys, 1000)).stars === 0)
})

test('the ukulele part follows the band\'s chords, and only the right chord is perfect', () => {
  const song = defaultSong()
  const [easy, medium, hard] = (['easy', 'medium', 'hard'] as const).map(level => ukeChart(song, { strum: 'island' }, level, 2)) as [ReturnType<typeof ukeChart>, ReturnType<typeof ukeChart>, ReturnType<typeof ukeChart>]
  assert.ok(easy.notes.length < medium.notes.length && medium.notes.length < hard.notes.length && hard.notes.some(n => n.up))
  // Two bars of counting in, so the part begins on the song's third bar.
  for (const n of hard.notes) assert.equal(n.chord!.name, chordAtBar(song.key, song.progression, 2 + Math.floor(n.step / 16)).name)
  assert.ok(ukeChart({ ...song, transport: three }, { strum: 'pick' }, 'hard').notes.every(n => n.step % 12 < 12))
  const ringing = (notes: number[]) => Array.from({ length: 12 }, (_, i) => notes.map(pitchClass).includes(i) ? 0.9 : 0.1)
  const run = startRigRun(easy, 0, four), first = easy.notes[0]!
  assert.equal(rigHit(run, 'strum', 0, ringing(first.chord!.notes)).last!.judgement, 'perfect')
  const wrong = rigHit(run, 'strum', 0, ringing([first.chord!.notes[0]! + 1, first.chord!.notes[0]! + 5, first.chord!.notes[0]! + 8]))
  assert.equal(wrong.last!.judgement, 'good')
  assert.ok(wrong.last!.heard)
  const event = { from: 'uke', at: 1, type: 'strum', velocity: 1, notes: ringing([0, 4, 7]) } as const
  assert.deepEqual(parseGearSend({ type: 'gear', events: [event] }), { type: 'gear', events: [event] })
  assert.throws(() => parseGearSend({ type: 'gear', events: [{ ...event, notes: [1] }] }))
})

test('training goes round with the band, with nothing lost at the join', () => {
  const song = { ...defaultSong(), progression: 'blues' as const }
  for (const chart of [drumChart({ steps: patternSteps('rock', 16) }, four, 'hard'), keysChart(song, 'medium', 2), ukeChart(song, { strum: 'island' }, 'hard', 2)]) {
    const seconds = chart.bars * chart.stepsInBar * 60 / four.bpm / 4
    let run = startRigRun(roundChart(chart), 10, four), rounds = 0, hits = 0
    // Every note of three rounds, played on time.
    for (let round = 0; round < 3; round++) for (const note of chart.notes) {
      const at = 10 + round * seconds + (rigNoteTime(startRigRun(chart, 0, four), note))
      const next = nextRound(run, at); if (next !== run) rounds++
      run = rigHit(rigTick(next, at), note.target, at)
      assert.equal(run.last!.judgement, 'perfect'); hits++
    }
    assert.ok(rounds >= 1)
    assert.deepEqual(run.counts, { perfect: hits, good: 0, miss: 0 })
  }
  // The ukulele's chords come round where the band's do.
  const uke = ukeChart(song, { strum: 'island' }, 'easy', 2), late = rigHit(startRigRun(uke, 0, four), 'strum', 0.05).last!
  assert.equal(uke.bars % 12, 0)
  assert.equal(late.late, 0.05)
})

test('a player whose hits all arrive late is learned from the hits, and then scores', () => {
  for (const late of [0.16, 0.05, -0.03]) for (const id of ['rock', 'disco', 'half-time'] as const) {
  const chart = drumChart({ steps: patternSteps(id, 16) }, four, 'medium')
  let run = startRigRun(chart, 0, four)
  const lateness = new Lateness()
  for (const note of chart.notes) { const at = rigNoteTime(run, note) + late; run = rigHit(rigTick(run, at - lateness.seconds), note.target, lateness.hear(run, note.target, at)) }
  run = rigTick(run, 1000)
  assert.ok(Math.abs(lateness.seconds - late) < 0.005, id + ' ' + late + ' learned as ' + lateness.seconds)
  assert.ok(rigResult(run).accuracy > 0.85, 'only the first few suffer: ' + rigResult(run).accuracy)
  }
  assert.equal(new Lateness(9).seconds, 0.25)
})
