import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BANDS, RoomEar, bandsOf } from '../packages/hero/nam/listen.ts'

const power = (db: number) => 10 ** (db / 10)
const STILL = -70
type Moment = { game: number; voice?: number; touch?: boolean }
/** A room with the game playing in it: `back` decibels of it come out of the speakers into the microphone, a little late. */
function room(back: number, seconds: number, at: (t: number, i: number) => Moment) {
  const ear = new RoomEar(), heard: { t: number; loud: number }[] = [], late: number[] = []
  for (let i = 0; i < seconds * 60; i++) {
    const t = i / 60, { game, voice, touch } = at(t, i)
    // Nothing holds still: every band wavers a few decibels from look to look.
    const waver = (band: number, n: number) => 3 * Math.sin(i * (0.7 + band * 0.31) + n)
    late.push(game)
    const echo = late[Math.max(0, i - 6)]!
    const mic = Array.from({ length: BANDS }, (_, band) => power(STILL + waver(band, 1)) + power(echo + back + waver(band, 2)) + (voice === undefined ? 0 : power(voice + waver(band, 3))))
    if (touch) ear.touched()
    heard.push({ t, loud: ear.hear(mic, Array.from({ length: BANDS }, (_, band) => power(game + waver(band, 4))), 1 / 60) })
  }
  return { ear, between: (from: number, to: number) => heard.filter(one => one.t >= from && one.t < to).reduce((sum, one) => sum + one.loud / 60, 0) }
}
/** Loud, soft, and stops: an orchestra creeping. */
const creeping = (t: number) => -34 + 14 * Math.sin(t * 1.3) + (Math.floor(t * 2) % 3 ? 0 : -18)

test('the game never sets itself off, through headphones, a laptop or a loud phone', () => {
  for (const back of [-90, -38, -20, -8]) assert.ok(room(back, 60, t => ({ game: creeping(t) })).between(0, 60) < 2, 'coming back at ' + back)
})

test('somebody talking is heard over it, and a louder voice counts for more', () => {
  for (const back of [-90, -30]) {
    const talk = (voice: number) => room(back, 40, t => ({ game: creeping(t), voice: t > 20 && t < 23 && t % 0.5 < 0.36 ? voice : undefined }))
    const spoken = talk(-42).between(20, 24), raised = talk(-34).between(20, 24)
    assert.ok(spoken > 0.8 && raised > spoken, `${back}: ${spoken} ${raised}`)
    assert.ok(talk(-42).between(25, 40) < 0.2, 'and it is over when it is over')
  }
})

test('a knock is too short to count, and so is the player own hand on the glass', () => {
  const strikes = (t: number, i: number) => i > 300 && i % 40 === 0
  const taps = room(-30, 30, (t, i) => ({ game: creeping(t), touch: strikes(t, i), voice: i > 300 && (i % 40 < 9 || i % 40 > 37) ? -36 : undefined }))
  assert.ok(taps.between(0, 30) < 0.3, String(taps.between(0, 30)))
  const knock = room(-90, 30, (t, i) => ({ game: creeping(t), voice: i % 300 < 4 ? -30 : undefined }))
  assert.equal(knock.between(6, 30), 0)
})

test('it says nothing before it knows the room', () => {
  const { ear, between } = room(-10, 2, t => ({ game: creeping(t), voice: -30 }))
  assert.equal(ear.ready, false)
  assert.equal(between(0, 2), 0)
  // A tone lands in the one band that holds it.
  const bands = bandsOf(Float32Array.from({ length: 1024 }, (_, i) => (i === Math.round(1200 / (24000 / 1024)) ? -20 : -Infinity)), 48000, new Float64Array(BANDS))
  assert.equal(bands.filter(value => value > 0).length, 1)
})
