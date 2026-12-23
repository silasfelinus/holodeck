import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MOVEMENTS, NightRun, placeAt, sumNight } from '../packages/hero/nam/night.ts'
import type { Pose } from '../packages/hero/nam/night.ts'
import type { Movement, NamPlace } from '../packages/hero/nam/night.ts'
import { ALL_LINES, FOUND, LAST_WARNING, LOUD, PROTESTS, Protest, SLIPPED, THANKS, spokenSeconds } from '../packages/hero/nam/friend.ts'
import { chartForSong } from '../packages/hero/chart.ts'
import { LANDMARK_BARS, Timing, mark } from '../packages/hero/nam/landmarks.ts'
import type { Landmark, Marks, NamAct } from '../packages/hero/nam/landmarks.ts'
import type { SceneId } from '../packages/hero/nam/scenes.ts'
import { NAM_RECORDINGS, NightOrchestra, findTick, scoreOf } from '../packages/hero/nam/recordings.ts'
import type { NamSynth } from '../packages/hero/nam/sound.ts'
import { StageClock } from '../packages/hero/stage-clock.ts'
import { NightShow } from '../packages/hero/nam/show.ts'
import type { NightHost, NightOptions } from '../packages/hero/nam/show.ts'
import { LOOP_IDS, ONCE_IDS, loopSamples, onceSamples, whisper } from '../packages/hero/nam/sounds.ts'
import { Glow, NoiseMeter, OrchestraMeter, endingFor } from '../packages/hero/nam/stakes.ts'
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

test('standing still in it shakes him, and the orchestra does not wait for ever', () => {
  const { night, helped } = play('village', 'medium', false, false)
  assert.equal(night.flinches, night.cues.length)
  assert.ok(night.nerve < 0.3)
  assert.ok(helped > 0, 'the nearest blasts ring the triangle for him')
  assert.equal(sumNight([night]).stars, 0, 'but that is not playing')
  assert.ok(night.stops > 0 && night.orchestra.level < 0.1)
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

test('Sully answers each ting with a little less patience, and thanks anyone who lets one go', () => {
  const sully = new Protest(), said: string[] = []
  const hear = (one: Protest) => { const line = one.next; if (line) { one.take(); said.push(line.id) } }
  for (let i = 0; i < 24; i++) { sully.hit(false); hear(sully); hear(sully) }
  assert.deepEqual(said, PROTESTS.map(one => one.id), 'one answer to a strike, in order, and then he has run out')
  assert.ok(PROTESTS.every((line, i) => i === 0 || line.hush <= PROTESTS[i - 1]!.hush), 'and whispers less and less')
  assert.equal(sully.found(), FOUND)
  said.length = 0
  const good = new Protest()
  for (let i = 0; i < 9; i++) { good.missed(); hear(good) }
  assert.deepEqual(said, THANKS.map(one => one.id))
  assert.equal(good.found(), SLIPPED, 'and is found out anyway')
  said.length = 0
  const fine = new Protest()
  for (let i = 0; i < 10; i++) { fine.hit(true); hear(fine) }
  assert.deepEqual([said[4], said[9]], ['fine-1', 'fine-2'])
  for (let i = 0; i < 3; i++) { fine.stray(); hear(fine) }
  assert.deepEqual([said[10], said[12]], ['off-1', 'off-2'])
  // Told off for his own room, he is not thanked for not one sound.
  const talker = new Protest(), thanked: string[] = []
  talker.warn('room'); talker.take()
  for (let i = 0; i < THANKS.length; i++) { talker.missed(); if (talker.next) { thanked.push(talker.next.id); talker.take() } }
  assert.deepEqual(thanked, THANKS.slice(0, -1).map(line => line.id))
})

type Hands = 'perfect' | 'fair' | 'poor' | 'silent' | 'frantic'
type Night = { show: NightShow; now: number; lines: { id: string; at: number; ends: number }[]; parts: { id: string; at: number }[]; places: string[]; flashes: number[]; heard: SceneId[]; stops: { act: string; why: string; at: number; again: boolean }[]; listened: boolean[]; surges: number[]; leadIns: number[]; run(seconds?: number, until?: () => boolean): void }
/** A whole evening with nobody in it but the show, at sixty frames a second. */
function evening(hands: Hands, { level = 'medium' as (typeof LEVELS)[number], order = MOVEMENTS, marks, room, more = true, ...options }: NightOptions & { level?: (typeof LEVELS)[number]; order?: readonly Movement[]; marks?: (id: NamAct) => Marks; room?: (night: Night) => number | null; more?: boolean } = {}): Night {
  const clock = { time: 0, start(music: { leadIn?: number }, lead: number) { night.leadIns.push(music.leadIn ?? -1); this.time = -lead }, pump() {}, stop() {}, get heard() { return this.time } }
  const synth = new Proxy({ context: { get currentTime() { return night.now } } }, { get: (target, key) => key in target ? target[key as 'context'] : () => 0 })
  const night: Omit<Night, 'show'> & { show?: NightShow } = { now: 0, lines: [], parts: [], places: [], flashes: [], heard: [], stops: [], listened: [], surges: [], leadIns: [], run }
  const dark = () => (night.show?.house ?? 0) < 0.021
  const flash = (glow: boolean) => { if (!glow) night.flashes.push(night.now) }
  const cut = (steps: readonly number[] | 'now') => { if (steps !== 'now' && !dark()) for (const step of steps) night.flashes.push(night.now + step) }
  const host = {
    synth, clock, hush() {}, pop() {}, scene() {}, heard: (id: SceneId) => night.heard.push(id),
    say(line: { id: string; text: string; speed: number }) { const ends = night.now + spokenSeconds(line.text, line.speed); night.lines.push({ id: line.id, at: night.now, ends }); return ends - night.now },
    place(place: NamPlace, steps: readonly number[] | 'now') { night.places.push(place); cut(steps) }, glimpse: (_: NamPlace, steps: readonly number[]) => cut(steps),
    blast: (_: number, __: number, glow: boolean) => flash(glow), flare: flash, flinch: flash,
    struck: (_: number, __: string, glow: boolean) => { if (night.places.at(-1) === 'dark' && !night.show!.scene) flash(glow) },
    listen: (on: boolean) => night.listened.push(on), room: () => room?.(night as Night) ?? null, surge: (step: number, glow: boolean) => { night.surges.push(step); flash(glow) },
    recorded: marks && ((m: Movement) => ({ buffer: {} as AudioBuffer, zero: 6.4, leadIn: 6, marks: marks(m.id) })),
  } as unknown as NightHost
  const show = night.show = new NightShow(host, level, order, options)
  const struck = new Set<unknown>()
  let frame = 0, notes = 0
  function run(seconds = 60 * 20, until = () => show.done) {
    const from = night.now
    while (night.now - from < seconds && !until()) {
      const id = show.scene ?? show.movement.id
      if (night.parts.at(-1)?.id !== id) night.parts.push({ id, at: night.now })
      night.now += 1 / 60
      clock.time += 1 / 60
      frame++
      if (!show.scene && hands !== 'silent') for (const note of show.night.chart.notes) if (!struck.has(note) && note.time <= show.time) { struck.add(note); notes++; if ((hands !== 'poor' || notes % 3 === 0) && (hands !== 'fair' || notes % 4)) show.strike(note.lane, note.time + (hands === 'fair' && notes % 2 ? 0.1 : 0)) }
      if (more && show.asked) show.strike(1)
      if (hands === 'frantic' && frame % 7 === 0) show.strike(frame % 3)
      show.tick(1 / 60, hands === 'perfect' ? suited(show.night.next(show.time, 0.3)?.move) : STILL)
    }
  }
  return night as Night
}
const mostInASecond = (flashes: readonly number[]) => Math.max(0, ...flashes.map(from => flashes.filter(at => at >= from && at < from + 1).length))
const ORDER = ['backstage', 'debut', 'lights', 'quiet', 'water', 'marsh', 'road', 'village', 'edge', 'perimeter', 'listen', 'finale', 'bow', 'home']
/** What the epilogue would lose its point without, and everything hung on the music. */
const ALWAYS = ['pre-1', 'pre-5', 'debut-1', 'debut-2', 'debut-5', 'debut-3', 'warn-1', 'warn-2', 'flee-1', 'flee-2', 'flee-3', 'water-1', 'water-2', 'marsh-1', 'marsh-2', 'marsh-3', 'marsh-5', 'marsh-4', 'road-1', 'road-2', 'village-3', 'village-1', 'village-2', 'village-4', 'edge-1', 'edge-2', 'dark-1', 'dark-4', 'dark-2', 'dark-5', 'dark-3', ...[1, 2, 3, 4, 5, 6, 7].map(n => 'answer-' + n), 'end-5', 'end-1', 'end-2', 'end-3', 'end-6', 'end-4', ...[4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => 'home-' + n)]

test('the whole night runs from backstage to one light left on, however it is played', () => {
  assert.equal(new Set(ALL_LINES.map(line => line.id)).size, 135)
  for (const [hands, opening, ending] of [['perfect', 'home-1e', 'encore'], ['fair', 'home-1b', 'polite'], ['poor', 'home-1b', 'polite'], ['silent', 'home-1c', 'quiet']] as const) for (const level of LEVELS) {
    // Anything less than fair is only heard to the end by a night that cannot break off.
    const night = evening(hands, { level, falls: false })
    night.run()
    const name = hands + ' ' + level
    assert.ok(night.show.done, name)
    assert.deepEqual(night.parts.map(part => part.id), ORDER, name)
    assert.deepEqual(night.places, ['backstage', 'hall', 'quiet', 'treeline', 'marsh', 'village', 'dark', 'finale', 'hall', 'afterwards'], name)
    assert.ok(night.now > 12 * 60 && night.now < 15 * 60, name + ' lasts ' + night.now)
    assert.deepEqual(night.heard, ORDER.filter(id => !(id in LANDMARK_BARS)), name)
    const ids = night.lines.map(line => line.id)
    for (const id of [...ALWAYS, opening]) assert.ok(ids.includes(id), name + ' never says ' + id)
    assert.equal(ids.filter(id => id.startsWith('home-1') && !/1[0-4]b?$/.test(id)).length, 1, name)
    assert.ok(ids.includes(hands === 'silent' ? 'slipped' : 'found'), name)
    assert.equal(night.show.result.ending, ending, name)
    night.lines.forEach((line, i) => assert.ok(i === 0 || line.at >= night.lines[i - 1]!.ends, name + ': ' + line.id + ' talks over ' + night.lines[i - 1]?.id))
    if (hands === 'perfect') { assert.equal(night.show.result.stars, 5); assert.ok(level === 'easy' || ids.includes('fine-3')) }
    if (hands === 'silent') assert.equal(night.show.result.stars, 0)
  }
})

test('never more than three flashes in any one second, and none at all when it is gentle', () => {
  for (const hands of ['perfect', 'silent', 'frantic'] as const) for (const level of LEVELS) {
    const night = evening(hands, { level, falls: false, build: 'blazes' })
    night.run()
    assert.ok(night.flashes.length > 40, 'there is still something to see')
    assert.ok(mostInASecond(night.flashes) <= 3, hands + ' ' + level)
    const gentle = evening(hands, { level, falls: false, build: 'blazes', gentle: true })
    gentle.run()
    assert.ok(mostInASecond(gentle.flashes) <= 1, 'gentle: a change of place at most')
  }
})

test('a recording brings its own times, and the whole night moves with it', () => {
  const quiet = movement('quiet'), written = new Timing(quiet.song, 'quiet')
  const beat = (name: Landmark<'quiet'>) => mark('quiet', name)
  assert.deepEqual(written.missing, [])
  // Half as slow again, and a second of silence before it starts.
  const marks = Object.fromEntries(Object.keys(LANDMARK_BARS.quiet).map(name => [name, 1 + written.at(beat(name as 'found')) * 1.5]))
  const slow = new Timing(quiet.song, 'quiet', marks)
  for (const at of [4, 11.5, 40, 68, 101, 159]) { assert.ok(Math.abs(slow.at(at) - (1 + written.at(at) * 1.5)) < 0.01); assert.ok(Math.abs(slow.beat(slow.at(at)) - at) < 0.01) }
  // One it has no time for is placed from the one before, and is on the list.
  const { 'run-3': _, ...fewer } = marks
  const gap = new Timing(quiet.song, 'quiet', fewer)
  assert.deepEqual(gap.missing, ['run-3'])
  assert.ok(gap.at(beat('run-3')) > gap.at(beat('run-2')) && gap.at(beat('run-3')) < gap.at(beat('run-4')))
  assert.throws(() => new Timing(quiet.song, 'quiet', { ...marks, found: 0 }))

  // The lengths the production bible asks of the recordings: 14 minutes, 15 at the most.
  const asked: Record<NamAct, number> = { debut: 95, quiet: 145, marsh: 120, village: 95, perimeter: 85, finale: 130 }
  const night = evening('perfect', { marks: id => { const { song } = movement(id), timing = new Timing(song, id), rate = asked[id] / timing.at(song.beats); return Object.fromEntries(Object.entries(LANDMARK_BARS[id]).map(([name, bar]) => [name, timing.at(bar * song.beatsPerBar) * rate])) } })
  night.run()
  assert.ok(night.now > 13 * 60 && night.now < 15 * 60, 'lasts ' + night.now)
  assert.equal(night.show.result.accuracy, 1)
  assert.deepEqual(night.leadIns, [0, 6, 6, 6, 6, 6], 'the prelude has already tuned up for the first act')
  assert.deepEqual(ALWAYS.filter(id => !night.lines.some(line => line.id === id)), [])
  assert.ok(night.lines.filter(line => line.id.startsWith('ting-')).length >= 10 && mostInASecond(night.flashes) <= 3)
})

test('a scene he has sat through can be skipped, by one press and not by many', () => {
  const first = evening('silent', { falls: false })
  first.run(3)
  assert.equal(first.show.breathe(), false, 'not the first time')
  const again = evening('silent', { heard: ORDER as SceneId[], falls: false })
  again.run(0.2)
  assert.equal(again.show.breathe(), false, 'nor as it opens')
  again.run(1)
  assert.equal(again.show.breathe(), true)
  assert.equal(again.show.scene, null)
  again.run(600, () => again.show.scene === 'lights' && again.show.age > 6)
  assert.ok(again.lines.some(line => line.id === 'warn-3') && !again.lines.some(line => line.id === 'warn-2'))
  // The epilogue waits for its first line, and ignores a hand in a hurry.
  first.run(900, () => first.show.scene === 'home' && first.show.age > 1)
  for (let i = 0; i < 60; i++) { assert.equal(first.show.breathe(), false); first.run(0.1) }
  first.run(1)
  assert.ok(first.show.breathe() && first.show.done, 'one clear press goes')
})

test('the orchestra stays for anyone who mostly plays, and not for one who does not', () => {
  for (const level of LEVELS) {
    for (const hands of ['perfect', 'fair'] as const) {
      const night = evening(hands, { level })
      night.run()
      assert.ok(night.show.done && !night.show.offer, hands + ' ' + level + ' reaches the end')
      assert.equal(night.show.result.stops, 0)
    }
    for (const hands of ['silent', 'poor'] as const) for (const m of MOVEMENTS) {
      // Four of thirteen is enough for the first act, which wants him to stay.
      if (hands === 'poor' && m.id === 'debut') continue
      const night = evening(hands, { level, order: [m] })
      night.run(300, () => !!night.show.offer || night.show.done)
      assert.equal(night.show.offer?.why, 'orchestra', [hands, level, m.id].join(' '))
      assert.ok(night.show.night.run.judged.filter(judged => judged === 'miss').length >= 4, 'and not at the first slip')
      assert.equal(night.places.at(-1), 'backstage')
      night.run(8)
      assert.ok(night.lines.some(line => line.id === 'stop-1'))
    }
  }
})

test('an act that broke off can be played again, played on, or left', () => {
  const broken = (hands: Hands = 'silent') => { const night = evening(hands, { order: [movement('marsh')] }); night.run(300, () => !!night.show.offer); return night }
  const again = broken()
  assert.equal(again.show.breathe(), false, 'nothing to skip')
  again.show.strike(1)
  assert.ok(again.show.offer, 'a hand still going is not an answer')
  again.run(3)
  again.show.strike(1)
  assert.equal(again.show.scene, null)
  assert.ok(again.show.time < 0 && again.show.orchestra > 0.6 && !again.show.offer, 'one ting later it is at the first note')
  again.run(300, () => !!again.show.offer)
  assert.equal(again.show.offer!.times, 2)
  again.run(8)
  assert.ok(again.lines.some(line => line.id === 'stop-2'))
  again.show.leave()
  assert.deepEqual([again.show.done, again.show.result.ending, again.show.result.stops], [true, 'curtain', 2])

  const on = broken()
  on.show.playOn()
  on.run()
  assert.ok(on.show.done && !on.show.offer && on.show.result.ending !== 'curtain', 'nothing breaks it off again')
  // A night that broke off once is still applauded, but not asked for more.
  assert.deepEqual([endingFor({ played: true, stars: 5, stops: 1 }), endingFor({ played: true, stars: 5, stops: 0 }), endingFor({ played: true, stars: 4, stops: 0 }), endingFor({ played: true, stars: 3, stops: 3 }), endingFor({ played: true, stars: 1, stops: 0 }), endingFor({ played: false, stars: 0, stops: 9 })], ['standing', 'encore', 'standing', 'warm', 'polite', 'quiet'])
})

test('in the dark only what is not written fills the meter, and never without a warning', () => {
  const quiet = movement('quiet')
  for (const level of LEVELS) {
    // Every written note, and nothing else: it never gets near.
    const right = new NightRun(quiet, level)
    let most = 0
    for (const note of right.chart.notes) { if (!right.hiding(note.time)) break; right.strike(note.lane, note.time + 0.1); right.tick(note.time + 0.12, STILL); most = Math.max(most, right.noise!.level) }
    assert.ok(most > 0 && most < 0.35, level)
    const banging = evening('frantic', { level, order: [quiet] })
    banging.run(120, () => !!banging.show.offer)
    assert.equal(banging.show.offer?.why, 'noise', level)
    const ids = banging.lines.map(line => line.id), last = banging.lines.findIndex(line => LOUD.some(({ id }) => id === line.id) || line.id === LAST_WARNING.id)
    assert.ok(last >= 0 && last < ids.indexOf('fall-1'), 'Sully said so first')
  }
  const meter = new NoiseMeter()
  for (let i = 0; i < 9; i++) { meter.stray(false); meter.tick(0.01) }
  assert.ok(!meter.full, 'not before he has been told')
  meter.told(); meter.tick(1.5); meter.stray(false)
  assert.ok(meter.full)
  const fading = new NoiseMeter()
  fading.stray(false)
  for (let i = 0; i < 300; i++) fading.tick(1 / 60)
  assert.equal(fading.level, 0, 'one slip is forgotten in a few seconds')
})

test('a noise in the real room counts only while he has to be quiet, and a still one is praised', () => {
  const quiet = movement('quiet')
  const noisy = evening('perfect', { order: [quiet], room: night => night.show.time > 5 ? 0.8 : 0 })
  noisy.run(120, () => !!noisy.show.offer)
  assert.equal(noisy.show.offer?.why, 'noise')
  assert.ok(noisy.lines.some(line => line.id.startsWith('room-')) && !noisy.lines.some(line => line.id.startsWith('loud-1')))
  assert.deepEqual(noisy.listened, [true, false], 'the microphone is let go of when the act stops')
  const still = evening('perfect', { room: () => 0 })
  still.run()
  assert.ok(still.lines.some(line => line.id === 'room-4'))
  assert.deepEqual(still.listened, [true, false])
  // Loud from the moment the trees look round: nobody minds any more.
  const after = evening('perfect', { order: [quiet], room: night => night.show.noise === null ? 1 : 0 })
  after.run()
  assert.ok(after.show.done && after.show.result.stops === 0)
  assert.ok(!evening('perfect', { order: [quiet] }).lines.some(line => line.id === 'room-4'))
})

test('the longer he keeps time the brighter it burns, as far as he has asked for', () => {
  const kept = (hands: Hands, build: 'calm' | 'builds' | 'blazes') => { const night = evening(hands, { build, falls: false }); let most = 0; night.run(1200, () => { most = Math.max(most, night.show.glow.power); return night.show.done }); return { most, surges: night.surges } }
  const calm = kept('perfect', 'calm'), builds = kept('perfect', 'builds'), blazes = kept('perfect', 'blazes'), poor = kept('poor', 'blazes')
  assert.deepEqual([calm.most, calm.surges], [0, []])
  assert.deepEqual(builds.surges, [1, 2, 3, 4], 'one step at a time, over the whole night')
  assert.ok(builds.most > 0.55 && blazes.most === 1 && poor.surges.length === 0)
  const glow = new Glow('builds')
  for (let i = 0; i < 40; i++) glow.hit(2, true)
  const before = glow.kept
  glow.lapse(1)
  assert.ok(glow.kept < before && glow.kept > before - 0.13, 'one lapse dims it and does not put it out')
})

test('notes that come slowly weigh more than notes that come quickly', () => {
  const every = (gap: number) => Array.from({ length: 60 }, (_, i) => ({ time: i * gap }))
  const lost = (gap: number) => { const meter = new OrchestraMeter(every(gap), 'medium'); let i = 0; while (!meter.gone) meter.miss(i++); return i }
  assert.equal(lost(6), 4)
  assert.ok(lost(0.3) >= 15)
})

test('each part can be started over, and the night still ends', () => {
  for (const id of ORDER) {
    const night = evening('perfect', { heard: ORDER as SceneId[] })
    const here = () => (night.show.scene ?? night.show.movement.id) === id && night.show.age > 5
    while (!here() && !night.show.done) { night.run(1, here); if (night.show.scene && night.show.scene !== id) night.show.breathe() }
    const { score } = night.show
    night.show.again()
    assert.ok(night.show.age === 0 && (night.show.scene ?? night.show.movement.id) === id && night.show.score <= score, id)
    night.run()
    assert.ok(night.show.done && night.places.at(-1) === 'afterwards', id)
  }
})

test('the last ting waits for him, and so does the light', () => {
  const night = evening('silent', { falls: false })
  night.run(900, () => night.show.movement.id === 'finale' && !night.show.scene && night.show.night.waits !== null && night.show.time >= night.show.night.waits!)
  night.run(5)
  assert.equal(night.show.scene, null, 'still waiting')
  night.show.strike(0)
  assert.equal(night.show.night.waits, null)
  night.run(900, () => night.lines.some(line => line.id === 'home-13b'))
  night.run(4)
  night.show.strike(1)
  night.run()
  assert.equal(night.lines.at(-1)!.id, 'home-14')
  assert.ok(night.lines.some(line => line.id === 'home-1b'), 'one note is not silence')
})

test('one act alone is announced, played and applauded', () => {
  for (const m of MOVEMENTS) {
    const night = evening('perfect', { order: [m] })
    night.run()
    assert.deepEqual(night.parts.map(part => part.id), ['programme', m.id])
    assert.match(night.lines[0]!.id, /^act-\d$/)
    assert.ok(night.show.done && night.show.result.stars === 5)
  }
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
  for (const id of ['song:' + NIGHT_SONG, 'gentle:on', 'falls:off', 'build:blazes', 'room:on', 'start']) {
    const b = buttons.find(one => one.id === id)!
    assert.equal(deskButtonAt(view, (b.x + b.w / 2) / w, (b.y + b.h / 2) / h), id)
  }
  for (const a of buttons) for (const b of buttons) if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, a.id + ' over ' + b.id)
  const turned = deskButtons({ ...view, gentle: true, falls: false, build: 'blazes', room: true }).map(b => b.id)
  for (const id of ['gentle:off', 'falls:on', 'build:calm', 'room:off']) assert.ok(turned.includes(id), 'and back again: ' + id)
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
