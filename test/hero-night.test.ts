import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MOVEMENTS, NightRun, placeAt, sumNight } from '../packages/hero/nam/night.ts'
import type { Pose } from '../packages/hero/nam/night.ts'
import { FOUND, PROTESTS, Protest, SLIPPED, THANKS, WARNING, spokenSeconds } from '../packages/hero/nam/friend.ts'
import { chartForSong } from '../packages/hero/chart.ts'
import { LANDMARK_BARS, mark } from '../packages/hero/nam/landmarks.ts'
import type { Landmark, NamAct } from '../packages/hero/nam/landmarks.ts'
import { NAM_RECORDINGS, NightOrchestra, findTick, scoreOf } from '../packages/hero/nam/recordings.ts'
import type { NamSynth } from '../packages/hero/nam/sound.ts'
import { StageClock } from '../packages/hero/stage-clock.ts'
import { NightShow } from '../packages/hero/nam/show.ts'
import type { NightHost } from '../packages/hero/nam/show.ts'
import { LOOP_IDS, ONCE_IDS, loopSamples, onceSamples, whisper } from '../packages/hero/nam/sounds.ts'
import { DUCK, LEAN, headPose, triangleAt, volley, waterLevel } from '../apps/client/src/heroNightLayout.ts'
import { HERO_DESK, NIGHT_SONG, deskButtonAt, deskButtons } from '../apps/client/src/heroStageLayout.ts'
import type { DeskView } from '../apps/client/src/heroStageLayout.ts'
import { HERO_SONGS } from '../packages/hero/songs.ts'

const LEVELS = ['easy', 'medium', 'hard'] as const
const STILL: Pose = { lean: 0, low: false }
const suited = (move: string | undefined): Pose => ({ lean: move === 'left' ? -1 : move === 'right' ? 1 : 0, low: move === 'duck' || move === 'under' })
const movement = (id: string) => MOVEMENTS.find(m => m.id === id)!

/** Plays one scene: strikes every note if `hands`, moves in time if `body`. */
function play(id: string, level: (typeof LEVELS)[number], hands: boolean, body: boolean) {
  const night = new NightRun(movement(id), level)
  const { notes, duration } = night.chart
  let next = 0, helped = 0
  for (let at = -1; at < duration + 1; at += 1 / 60) {
    while (hands && next < notes.length && notes[next]!.time <= at) { night.strike(notes[next]!.lane, notes[next]!.time); next++ }
    helped += night.tick(at, body ? suited(night.next(at, 0.3)?.move) : STILL).events.filter(event => event.kind === 'helped').length
  }
  return { night, helped }
}

test('every scene can be played clean at every level, and harder asks for more', () => {
  for (const { id, song } of MOVEMENTS) {
    const counts = LEVELS.map(level => {
      const { night } = play(id, level, true, true)
      const result = sumNight([night])
      assert.equal(result.accuracy, 1, id + ' ' + level)
      assert.equal(result.flinches, 0)
      assert.equal(result.clears, night.cues.length)
      assert.equal(result.stars, 5)
      for (const event of song.events) assert.ok(event.beat >= 0 && event.beat < song.beats, id)
      return [night.chart.notes.length, night.cues.length] as const
    })
    assert.ok(counts[0]![0] > 0 && counts[2]![0] >= counts[0]![0] && counts[2]![1] >= counts[0]![1], id)
  }
})

test('standing still in it never ends the night, it only shakes him', () => {
  const { night, helped } = play('village', 'medium', false, false)
  assert.equal(night.flinches, night.cues.length)
  assert.ok(night.nerve < 0.3)
  assert.ok(helped > 0, 'the nearest blasts ring the triangle for him')
  assert.equal(sumNight([night]).stars, 0, 'but that is not playing')
})

test('out there an extra ting counts; in the dark, and in the hall, it does not', () => {
  for (const [id, counts] of [['debut', false], ['quiet', false], ['marsh', true], ['village', true], ['finale', true]] as const) {
    const night = new NightRun(movement(id), 'hard')
    const first = night.chart.notes[0]!
    night.strike(first.lane, first.time)
    const before = night.run.tally
    // Between the first two notes, well clear of both.
    const outcome = night.strike(first.lane, first.time + first.roll + 0.2)
    assert.equal(outcome.kind, counts ? 'extra' : 'stray', id)
    assert.equal(night.run.tally.combo, counts ? before.combo : 0)
    assert.equal(night.run.tally.score > before.score, counts)
  }
})

test('Sully warns first, then loses patience one line at a time and never over himself', () => {
  const sully = new Protest(), said: { id: string; at: number }[] = []
  let freeAt = 0
  for (let at = 0; at < 90; at += 0.05) {
    if (at > 8 && Math.round(at * 20) % 14 === 0) sully.struck()
    const line = sully.next(at, one => spokenSeconds(one.text, one.speed))
    if (!line) continue
    assert.ok(at >= freeAt)
    freeAt = at + spokenSeconds(line.text, line.speed)
    said.push({ id: line.id, at })
  }
  assert.deepEqual(said.map(one => one.id), [...WARNING, ...PROTESTS].map(one => one.id))
  assert.ok(PROTESTS.every((line, i) => i === 0 || line.hush <= PROTESTS[i - 1]!.hush), 'and whispers less and less')
  assert.equal(sully.found(), FOUND)
  // Anyone who does as they are told is thanked for it, and found out anyway.
  const good = new Protest(), thanks: string[] = []
  for (let at = 0; at < 60; at += 0.05) { if (at > 8 && Math.round(at * 20) % 80 === 0) good.missed(); const line = good.next(at, () => 2); if (line) thanks.push(line.id) }
  assert.deepEqual(thanks, [...WARNING, ...THANKS].map(one => one.id))
  assert.equal(good.found(), SLIPPED)
})

test('the whole night runs through six scenes and ends back in the hall', () => {
  let now = 0
  const clock = { time: 0, start(_: unknown, lead: number) { this.time = -lead }, pump() {}, stop() {}, get heard() { return this.time } }
  const synth = new Proxy({ context: { get currentTime() { return now } } }, { get: (target, key) => key in target ? target[key as 'context'] : () => 0 })
  const scenes: string[] = [], places: string[] = [], lines: string[] = []
  const host = {
    synth, clock, say: (line: { id: string; text: string }) => { lines.push(line.id); return spokenSeconds(line.text) }, hush() {},
    place: (place: string) => places.push(place), glimpse() {}, blast() {}, flinch() {}, struck() {}, pop() {}, scene: (m: { id: string }) => scenes.push(m.id),
  } as unknown as NightHost
  const show = new NightShow(host, 'medium', MOVEMENTS)
  const struck = new Set<unknown>()
  for (let i = 0; i < 60 * 60 * 18 && !show.done; i++) {
    now += 1 / 60
    clock.time += 1 / 60
    for (const note of show.night.chart.notes) if (!struck.has(note) && note.time <= show.time) { struck.add(note); show.strike(note.lane, note.time) }
    show.tick(1 / 60, suited(show.night.next(show.time, 0.3)?.move))
  }
  assert.ok(show.done)
  assert.deepEqual(scenes, ['debut', 'quiet', 'marsh', 'village', 'perimeter', 'finale'])
  assert.deepEqual(places, ['hall', 'quiet', 'treeline', 'marsh', 'village', 'dark', 'finale', 'hall'])
  assert.deepEqual(lines.slice(0, 3), ['warn-1', 'warn-2', 'ting-1'])
  assert.ok(lines.includes('found') && show.result.stars === 5)
  assert.equal(placeAt(movement('finale'), 999), 'hall')
})

test('the sounds of the night are finite and never clip; a whisper keeps the length and loses the voice', () => {
  const rate = 16000
  for (const samples of [...ONCE_IDS.map(id => onceSamples(rate, id)), ...LOOP_IDS.map(id => loopSamples(rate, id))].flat()) {
    let peak = 0
    for (const value of samples as Float32Array) { assert.ok(Number.isFinite(value)); peak = Math.max(peak, Math.abs(value)) }
    assert.ok(peak > 0.2 && peak <= 1)
  }
  // A buzzing 125 Hz voice: strong at its pitch before, not after.
  const voice = Float32Array.from({ length: rate }, (_, i) => ((i * 125 / rate) % 1) - 0.5)
  const at = (samples: Float32Array, hz: number) => { let re = 0, im = 0, all = 0; samples.forEach((x, i) => { re += x * Math.cos(2 * Math.PI * hz * i / rate); im += x * Math.sin(2 * Math.PI * hz * i / rate); all += x * x }); return (re * re + im * im) / (all * samples.length) }
  const breath = whisper(voice, rate, 1)
  assert.ok(Math.abs(breath.length - voice.length) < rate * 0.1)
  assert.ok(at(breath, 125) < at(voice, 125) * 0.2)
})

test('the head alone says duck, lean and stay, at any height', () => {
  for (const standing of [1.1, 1.62, 1.95]) {
    assert.deepEqual(headPose({ x: 0.05, y: standing - 0.05 }, standing), STILL)
    assert.deepEqual(headPose({ x: -LEAN - 0.02, y: standing - 0.05 }, standing), { lean: -1, low: false })
    assert.deepEqual(headPose({ x: 0, y: standing - DUCK - 0.02 }, standing), { lean: 0, low: true })
    // A held move survives a small wobble back.
    assert.equal(headPose({ x: LEAN - 0.03, y: standing }, standing, { lean: 1, low: false }).lean, 1)
    assert.equal(headPose({ x: LEAN - 0.03, y: standing }, standing).lean, 0)
    // Going low enough for the move goes under the water; standing does not.
    assert.ok(waterLevel(standing) < standing - 0.1 && waterLevel(standing) > standing - DUCK)
    assert.ok(triangleAt('marsh', standing)[1] > standing, 'overhead')
    assert.ok(triangleAt('village', standing)[1] < standing - 0.2, 'at the chest')
    // The rounds miss a head that has moved and cross one that has not.
    for (const move of ['left', 'right', 'duck'] as const) {
      const near = (x: number, y: number) => Math.min(...volley(move, standing).map(p => Math.hypot(p[0] - x, p[1] - y)))
      const { lean, low } = suited(move)
      assert.ok(near(0, standing) < 0.22, move)
      assert.ok(near(lean * (LEAN + 0.05), low ? standing - DUCK - 0.05 : standing) > near(0, standing) + 0.08, move)
    }
  }
})

test('Nam Edition is on the desk with the triangle, and only there', () => {
  const view: DeskView = { instrument: 'triangle', songs: HERO_SONGS, song: NIGHT_SONG, level: 'easy', speed: 1, nudge: 0, playing: false, copy: { title: '', state: 'none' } }
  const buttons = deskButtons(view)
  const [w, h] = HERO_DESK.pixels
  for (const id of ['song:' + NIGHT_SONG, 'gentle:on', 'gentle:off', 'start']) {
    const b = buttons.find(one => one.id === id)!
    assert.equal(deskButtonAt(view, (b.x + b.w / 2) / w, (b.y + b.h / 2) / h), id)
  }
  for (const a of buttons) for (const b of buttons) if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, a.id + ' over ' + b.id)
  assert.ok(!deskButtons({ ...view, instrument: 'cowbell' }).some(b => b.id === 'song:' + NIGHT_SONG))
})

test('every act has a recording of exactly the notes it is charted from', () => {
  assert.deepEqual(NAM_RECORDINGS.map(r => r.id), MOVEMENTS.map(m => m.id))
  for (const { id, score, zero, leadIn } of NAM_RECORDINGS) {
    const { song } = movement(id)
    assert.equal(scoreOf(song), score, id + ' has changed: perform it again (scripts/kind-band-soundtrack in Kind Robots)')
    assert.ok(zero >= leadIn)
    assert.notEqual(scoreOf({ ...song, tempo: [{ beat: 0, bpm: 99 }] }), score, 'another tempo is another performance')
  }
})

test('the tick is found wherever a decoder leaves it, and its absence is survived', () => {
  for (const late of [0, 0.026, 0.049]) {
    const samples = new Float32Array(48000)
    samples[Math.round((0.1 + late) * 48000)] = 0.6
    samples[40000] = 0.9
    assert.ok(Math.abs(findTick(samples, 48000) - 0.1 - late) < 0.001)
  }
  assert.equal(findTick(new Float32Array(4800), 48000), 0.1)
})

test('an act whose recording is late, missing or of other notes is left to the synthesizer', async () => {
  const samples = new Float32Array(48000)
  samples[4800 + 1200] = 0.7
  const context = { decodeAudioData: async () => ({ getChannelData: () => samples, sampleRate: 48000 }) } as unknown as BaseAudioContext
  let working = false
  const orchestra = new NightOrchestra(context, async () => { if (!working) throw new Error('offline'); return new ArrayBuffer(8) })
  const { song } = movement('marsh')
  assert.equal(await orchestra.prepare('marsh'), null)
  assert.equal(orchestra.take('marsh', song), null)
  working = true
  await orchestra.gather(MOVEMENTS.map(m => m.id))
  assert.equal(orchestra.progress, 1)
  assert.equal(orchestra.take('marsh', song), null, 'fetched is not yet unpacked')
  await orchestra.prepare('marsh')
  const ready = orchestra.take('marsh', song)!
  const { zero } = NAM_RECORDINGS.find(r => r.id === 'marsh')!
  assert.ok(Math.abs(ready.zero - 0.125 - zero) < 0.001, 'measured from where the tick landed')
  assert.equal(orchestra.take('marsh', movement('village').song), null)
  orchestra.keep(['village'])
  assert.equal(orchestra.take('marsh', song), null)
})

test('a recorded act puts beat 0 on song time 0, however much of the lead-in there is room for', () => {
  for (const lead of [1.5, 2.6, 7]) {
    const started: number[][] = []
    const param = { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} }
    const node = { gain: param, connect: (to: unknown) => to, disconnect() {}, start: (...at: number[]) => started.push(at), stop() {} }
    const context = { currentTime: 10, createBufferSource: () => ({ ...node }), createGain: () => ({ ...node }) }
    const clock = new StageClock(context as unknown as AudioContext, { recordingInput: node } as unknown as NamSynth)
    clock.start({ kind: 'performance', buffer: {} as AudioBuffer, zero: 3.1, leadIn: 2.6, ends: 60 }, lead)
    const [at, from] = started[0]!
    assert.ok(Math.abs(clock.time + lead) < 1e-9)
    assert.ok(Math.abs((at! - 10 - lead) - (from! - 3.1)) < 1e-9, 'the buffer and the song keep the same time')
    assert.ok(at! >= 10)
  }
})

test('every act is laid out on its named moments, in order, and each level has a part of its own', () => {
  for (const { id, song } of MOVEMENTS) {
    const act = id as NamAct
    const beats = Object.keys(LANDMARK_BARS[act]).map(name => mark(act, name as Landmark<typeof act>))
    assert.ok(beats.every((beat, i) => beat < song.beats && (i === 0 || beat > beats[i - 1]!)), id)
    const [easy, medium, hard] = LEVELS.map(level => new NightRun(movement(id), level).chart.notes)
    if (id === 'debut') { assert.ok([easy, medium, hard].every(part => part!.length === 13)); continue }
    assert.ok(easy!.length < medium!.length && medium!.length < hard!.length, id)
    // Written for the level, not what is left when the full part is thinned.
    for (const [level, part] of [['easy', easy], ['medium', medium]] as const) {
      const thinned = chartForSong({ ...song, charts: undefined }, level).notes
      assert.notDeepEqual(part!.map(note => note.time), thinned.map(note => note.time), id + ' ' + level)
    }
    for (const part of [easy, medium, hard]) part!.forEach((note, i) => { const last = part![i - 1]; if (last) assert.ok(note.time >= last.time + last.roll - 0.001, `${id} ${i}`) })
  }
})
