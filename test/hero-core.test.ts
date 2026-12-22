import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HERO_SONGS, heroSong, setlistFor } from '../packages/hero/songs.ts'
import { chartForBeats, chartForSong } from '../packages/hero/chart.ts'
import { HERO_INSTRUMENTS, HERO_LEVELS, lanesInPlay, soundingLane } from '../packages/hero/instruments.ts'
import { GRANDEUR_READY, HeroRun, ROLL_POINTS, starsFor, titleFor } from '../packages/hero/run.ts'
import { SPOONS_BURST, SPOONS_PACE, SPOONS_REACH } from '../packages/hero/spoons-part.ts'
import { spoonShape } from '../packages/hero/spoon-shape.ts'
import { midiOf, strikes, tune, tuneBeats } from '../packages/hero/notation.ts'
import { beatTime, timeBeat } from '../packages/hero/tempo.ts'

test('tempo: steady, gliding and back again', () => {
  const steady = [{ beat: 0, bpm: 120 }]
  assert.equal(beatTime(steady, 4), 2)
  const glide = [{ beat: 0, bpm: 60 }, { beat: 60, bpm: 120 }]
  // Sixty beats while the tempo doubles: 60/slope * ln 2.
  assert.ok(Math.abs(beatTime(glide, 60) - 60 * Math.log(2)) < 1e-9)
  assert.ok(Math.abs(beatTime(glide, 62) - beatTime(glide, 60) - 1) < 1e-9, 'the last tempo holds')
  for (const beat of [0, 3.5, 40, 61, 200]) assert.ok(Math.abs(timeBeat(glide, beatTime(glide, beat)) - beat) < 1e-6)
})

test('notation: notes, chords, rests, rolls', () => {
  assert.equal(midiOf('C4'), 60)
  assert.equal(midiOf('Bb2'), 46)
  assert.throws(() => midiOf('H2'))
  const line = tune('strings', 8, 'C4 r:2 E4+G4:4', { unit: 0.5, gate: 1 })
  assert.deepEqual(line.map(e => [e.beat, e.midi, e.length]), [[8, 60, 0.5], [9.5, 64, 2], [9.5, 67, 2]])
  assert.equal(tuneBeats('C4 r:2 | E4+G4:4'), 3.5)
  assert.deepEqual(strikes(1, 'b.l. b~~~'), [{ beat: 4, lane: 1, length: 0 }, { beat: 6, lane: 0, length: 0 }, { beat: 8, lane: 1, length: 4 }])
})

test('every song plays at every level, inside its own length, on a playable chart', () => {
  assert.ok(HERO_SONGS.length >= 5)
  assert.equal(new Set(HERO_SONGS.map(s => s.id)).size, HERO_SONGS.length)
  for (const song of HERO_SONGS) {
    for (const event of song.events) {
      assert.ok(event.beat >= 0 && event.beat < song.beats, `${song.id} event at ${event.beat}`)
      assert.ok(event.midi >= 20 && event.midi <= 110 && event.velocity > 0 && event.velocity <= 1)
    }
    const counts = HERO_LEVELS.map(level => {
      const chart = chartForSong(song, level)
      assert.deepEqual(chart.lanes, lanesInPlay(level))
      chart.notes.forEach((note, i) => {
        assert.ok(chart.lanes.includes(note.lane))
        assert.ok(note.time >= 0 && note.time + note.roll <= chart.duration)
        const last = chart.notes[i - 1]
        if (last) assert.ok(note.time - last.time > 0.14, `${song.id} ${level} strikes too close at ${note.time}`)
      })
      for (let golden = 0; golden < chart.goldenCount; golden++) assert.ok(chart.notes.some(n => n.golden === golden), `${song.id} ${level} golden ${golden}`)
      return chart.notes.length
    })
    if (song.longRest) assert.deepEqual(counts, [1, 1, 1])
    else assert.ok(counts[0]! < counts[1]! && counts[1]! < counts[2]!, `${song.id} gets harder: ${counts}`)
  }
  const song = heroSong('galop')!
  const slow = chartForSong(song, 'hard', 0.5), full = chartForSong(song, 'hard')
  assert.ok(Math.abs(slow.notes[9]!.time - full.notes[9]!.time * 2) < 1e-9, 'practice speed stretches the chart')
})

test('a perfect performance: five stars, every golden passage, Grandeur doubles points', () => {
  const chart = chartForSong(heroSong('bovine-intervention')!, 'hard')
  const run = new HeroRun(chart)
  let doubled = false
  for (const note of chart.notes) {
    const before = run.tally.score
    const hit = run.strike(note.lane, note.time + 0.02)
    assert.equal(hit.kind, 'hit')
    if (run.unleashed) doubled ||= run.tally.score - before === 800
    if (run.grandeur >= GRANDEUR_READY) run.unleash()
  }
  const result = run.result()
  assert.equal(result.stars, 5)
  assert.ok(result.flawless && result.accuracy === 1 && run.finished)
  assert.ok(doubled, 'four times the combo, twice the Grandeur')
  assert.ok(run.mood > 0.95)
  assert.equal(titleFor('cowbell', result.stars), 'The One They Asked For')
})

test('misses, stray strikes and lost golden passages', () => {
  const chart = chartForSong(heroSong('mountain-king')!, 'medium')
  const run = new HeroRun(chart)
  const golden = chart.notes.findIndex(n => n.golden === 0)
  run.tick(chart.notes[golden]!.time + 1e-6)
  assert.ok(run.tally.counts.miss >= golden, 'everything before it went by')
  run.tick(chart.duration + 1)
  assert.ok(run.finished && run.grandeur === 0 && !run.isGoldenAlive(0))
  assert.equal(run.mood, 0)
  assert.equal(run.result().stars, 0)
  assert.equal(run.unleash(), false)
  assert.equal(starsFor(0.86), 4)
})

test('easy takes any lane; hard wants the right one; a wrong one breaks the combo', () => {
  const song = heroSong('galop')!
  const easy = new HeroRun(chartForSong(song, 'easy'))
  assert.equal(easy.strike(2, easy.chart.notes[0]!.time).kind, 'hit')
  const hard = new HeroRun(chartForSong(song, 'hard'))
  const note = hard.chart.notes.find(n => n.roll === 0)!
  hard.tick(note.time - 0.1)
  const wrong = hard.strike((note.lane + 1) % 3, note.time)
  assert.equal(wrong.kind, 'stray')
  assert.equal(hard.tally.combo, 0)
  assert.equal(hard.strike(note.lane, note.time + 0.1).kind, 'hit', 'and there is still time to fix it')
})

test('rolls pay for every strike while they last, but not for a buzz', () => {
  const run = new HeroRun(chartForSong(heroSong('mountain-king')!, 'hard'))
  const roll = run.chart.notes.find(n => n.roll > 1)!
  run.tick(roll.time - 0.05)
  run.strike(roll.lane, roll.time)
  const score = run.tally.score
  assert.deepEqual(run.strike(0, roll.time + 0.01), { kind: 'roll', index: run.chart.notes.indexOf(roll), points: 0 })
  const second = run.strike(roll.lane, roll.time + 0.2)
  assert.ok(second.kind === 'roll' && second.points === ROLL_POINTS)
  assert.equal(run.tally.score, score + ROLL_POINTS)
  assert.equal(run.strike(roll.lane, roll.time + roll.roll + 0.3).kind === 'roll', false)
})

test('The Long Rest: one note, and the house hears you fidget', () => {
  const chart = chartForSong(heroSong('the-long-rest')!, 'hard')
  const run = new HeroRun(chart)
  const early = run.strike(1, 5)
  assert.ok(early.kind === 'stray' && early.duringRest)
  assert.equal(run.strike(1, chart.notes[0]!.time).kind, 'hit')
  assert.ok(run.result().flawless && run.result().strays === 1)
})

test('a chart from a recording follows its beats and the nudge', () => {
  const beats = Array.from({ length: 128 }, (_, i) => 1.5 + i * 0.42)
  const grid = { beats, offbeats: beats.map((_, i) => (i % 8 === 3 ? 0.9 : 0.1)), duration: 56 }
  const easy = chartForBeats(grid, 'easy'), medium = chartForBeats(grid, 'medium'), hard = chartForBeats(grid, 'hard')
  assert.equal(medium.notes.length, 128)
  assert.equal(easy.notes.length, 64)
  assert.ok(hard.notes.length > 128)
  assert.equal(medium.goldenCount, 2)
  const nudged = chartForBeats(grid, 'medium', { nudge: -0.05 })
  assert.ok(Math.abs(nudged.notes[5]!.time - medium.notes[5]!.time + 0.05) < 1e-9)
})

test('instruments: triangle, cowbell and spoons are ready, the harmonica has its place', () => {
  for (const instrument of Object.values(HERO_INSTRUMENTS)) assert.equal(instrument.lanes.length, 3)
  const ready = Object.values(HERO_INSTRUMENTS).filter(i => i.ready).map(i => i.id)
  assert.deepEqual(ready, ['triangle', 'cowbell', 'spoons'])
  // Each has songs of its own at the top of its setlist, and every other song after them.
  for (const id of ready) {
    const list = setlistFor(id)
    assert.ok(list[0]!.bestOn === id && list[1]!.bestOn === id)
    assert.deepEqual(new Set(list), new Set(HERO_SONGS))
  }
})

test('a spoons part is steady, fast and playable by a moving hand', () => {
  const FINGERS = 1
  for (const song of HERO_SONGS) {
    if (song.longRest) { assert.equal(chartForSong(song, 'hard', 1, 'spoons').notes.length, 1); continue }
    const perBar = HERO_LEVELS.map(level => {
      const { notes, lanes, ghosts } = chartForSong(song, level, 1, 'spoons')
      assert.ok(ghosts, 'an extra clack inside a run is forgiven')
      assert.ok(notes.every(n => lanes.includes(n.lane)))
      const quickest = level === 'hard' ? SPOONS_BURST : SPOONS_PACE[level]
      let run = 0
      notes.forEach((note, i) => {
        const before = notes[i - 1]
        if (!before) return
        const gap = note.time - before.time - before.roll
        assert.ok(gap >= quickest - 0.006, `${song.id} ${level} ${note.time}: ${gap}`)
        // Down, up, down, up: the same way twice only after a pause.
        if (level !== 'easy' && gap < 0.4) assert.notEqual(note.lane, before.lane)
        // Time to reach the fingers and come back.
        if (level === 'hard' && (note.lane === FINGERS || before.lane === FINGERS)) assert.ok(gap >= SPOONS_REACH - 0.002)
        // The quickest bounces come in bursts of three, never in a stream.
        run = gap < 0.11 ? run + 1 : 0
        assert.ok(run <= 2, `${song.id} ${note.time}: ${run + 1} at full tilt`)
      })
      if (level === 'hard') for (const note of notes) if (note.roll) assert.equal(note.lane, FINGERS)
      const bars = new Set(notes.map(n => Math.floor((timeBeat(song.tempo, n.time) + 0.02) / 4)))
      return notes.length / bars.size
    })
    // Many notes to the bar is what spoons are for; children on Easy keep the beat.
    assert.ok(perBar[0]! >= 3 && perBar[0]! <= 4.1 && perBar[1]! >= 6 && perBar[2]! >= 7.3, song.id + ' ' + perBar.map(n => n.toFixed(1)))
    assert.ok(chartForSong(song, 'hard', 1, 'spoons').notes.length > 1.6 * chartForSong(song, 'hard').notes.length)
  }
  const grid = { beats: Array.from({ length: 64 }, (_, i) => 1 + i * 0.5), offbeats: Array.from({ length: 64 }, () => 0.2), duration: 40 }
  const own = HERO_LEVELS.map(level => chartForBeats(grid, level, { instrument: 'spoons' }).notes)
  assert.deepEqual(own.map(notes => Math.round(notes.length / 16)), [4, 8, 12])
  assert.deepEqual(own[1]!.slice(0, 5).map(n => n.lane), [0, 2, 0, 2, 0])
  assert.deepEqual([0, 1, 2].map(n => soundingLane('spoons', [1], 1, n)), [0, 2, 0], 'one lane still bounces')
  assert.equal(soundingLane('spoons', [0, 1, 2], 1, 1), 1)
})

test('ghost notes: an extra clack in a run costs nothing, a loose one does', () => {
  const chart = chartForSong(heroSong('rakes-of-marshmallow')!, 'medium', 1, 'spoons')
  const run = new HeroRun(chart), [first, second] = chart.notes as [typeof chart.notes[0], typeof chart.notes[0]]
  run.strike(first.lane, first.time)
  assert.deepEqual(run.strike(first.lane, first.time + 0.02), { kind: 'stray', duringRest: false, ghost: true })
  run.strike(second.lane, second.time)
  assert.equal(run.tally.combo, 2)
  const lone = new HeroRun({ ...chart, ghosts: 0 })
  lone.strike(first.lane, first.time); lone.strike(first.lane, first.time + 0.02)
  assert.equal(lone.tally.combo, 0)
})

test('holding on through a roll pays for every bounce and never touches the next note', () => {
  const run = new HeroRun(chartForSong(heroSong('spoonlight-sonata')!, 'hard', 1, 'spoons'))
  const at = run.chart.notes.findIndex(n => n.roll > 1), roll = run.chart.notes[at]!, next = run.chart.notes[at + 1]!
  run.tick(roll.time - 0.05)
  assert.equal(run.rattle(roll.time), false, 'a roll has to be caught first')
  run.strike(roll.lane, roll.time)
  const score = run.tally.score
  assert.ok(run.rattle(roll.time + 0.01) && run.tally.score === score, 'too soon to pay')
  assert.ok(run.rattle(roll.time + 0.1) && run.tally.score === score + ROLL_POINTS)
  assert.ok(run.rattle(roll.time + roll.roll - 0.001))
  assert.equal(run.judged[at + 1], null)
  assert.equal(run.rattle(roll.time + roll.roll + 0.01), false)
  assert.equal(run.strike(next.lane, next.time).kind, 'hit')
  const free = new HeroRun(run.chart), flick = free.chart.notes.find(n => n.lane === 1)!
  assert.deepEqual([flick.time - 1, flick.time - 0.05, flick.time].map(t => free.awaits(1, t)), [false, true, true])
  assert.equal(free.awaits(0, flick.time), false)
  assert.equal(titleFor('spoons', 5), 'The Sterling Thunder')
})

test('the spoon is one closed skin with its bowl hollowed toward the player', () => {
  for (const part of ['whole', 'bowl', 'handle'] as const) {
    const { positions: p, indices, uvs } = spoonShape(part, 0.6)
    assert.ok(p.every(Number.isFinite) && Math.max(...indices) < p.length / 3 && uvs.length / 2 === p.length / 3)
    let volume = 0
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => p.slice(indices[i + k]! * 3, indices[i + k]! * 3 + 3)) as [number[], number[], number[]]
      volume += (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6
    }
    assert.ok(volume > 0, part + ' faces outward')
  }
})
