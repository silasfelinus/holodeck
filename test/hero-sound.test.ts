import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findBeats, recount } from '../packages/hero/beats.ts'
import { DRUM_SAMPLES, applauseSamples, cheerSamples, coughSamples, cowbellSamples, gaspSamples, rattleSamples, spoonsSamples, banjoSamples, timpaniSamples, triangleSamples } from '../packages/hero/samples.ts'

const RATE = 22050
const energy = (s: Float32Array, from: number, to: number) => {
  let sum = 0
  for (let i = Math.floor(from * RATE); i < Math.min(s.length, Math.floor(to * RATE)); i++) sum += s[i]! ** 2
  return sum / ((to - from) * RATE)
}

test('struck sounds are loud, finite and die away; the triangle rings on, a held one does not', () => {
  const sounds = [
    ...[0, 1, 2].flatMap(lane => [triangleSamples(RATE, lane), cowbellSamples(RATE, lane), spoonsSamples(RATE, lane)]),
    spoonsSamples(RATE, 0, true), rattleSamples(RATE), ...[64, 256, 1024].map(hz => banjoSamples(RATE, hz)),
    ...Object.values(DRUM_SAMPLES).map(make => make(RATE)), timpaniSamples(RATE), gaspSamples(RATE), coughSamples(RATE),
  ]
  for (const sound of sounds) {
    let peak = 0
    for (const value of sound) { assert.ok(Number.isFinite(value)); peak = Math.max(peak, Math.abs(value)) }
    assert.ok(peak > 0.4 && peak <= 0.91)
    assert.ok(Math.abs(sound[sound.length - 1]!) < 0.001, 'no click at the end')
  }
  const open = triangleSamples(RATE, 1), held = triangleSamples(RATE, 1, true)
  assert.ok(energy(open, 1, 1.5) > energy(open, 0, 0.1) * 0.01, 'still ringing after a second')
  assert.ok(held.length < RATE / 3)
  assert.ok(energy(cowbellSamples(RATE, 0), 0.15, 0.2) < energy(cowbellSamples(RATE, 2), 0.15, 0.2), 'the mouth rings longer than the heel')
  // A clack is over at once; a rake is still going when a clack has gone.
  assert.ok(energy(spoonsSamples(RATE, 2), 0.1, 0.13) < energy(spoonsSamples(RATE, 1), 0.1, 0.13))
  for (const loop of [applauseSamples(RATE, 2, 60), cheerSamples(RATE, 2)]) {
    const parts = [0, 1, 2, 3].map(i => energy(loop, i * 0.4, i * 0.4 + 0.4))
    assert.ok(Math.min(...parts) > Math.max(...parts) * 0.15, 'the crowd keeps going')
  }
})

/** A made-up band: kick and snare, hats, a moving bass line and a wash of noise. */
function pretendBand(bpm: number, seconds: number, drift = 0) {
  const out = new Float32Array(RATE * seconds), beats: number[] = []
  const add = (sound: Float32Array, at: number, level: number) => { const start = Math.round(at * RATE); for (let i = 0; i < sound.length && start + i < out.length; i++) out[start + i]! += sound[i]! * level }
  const kick = DRUM_SAMPLES.kick(RATE), snare = DRUM_SAMPLES.snare(RATE), hat = DRUM_SAMPLES.hat(RATE)
  let at = 0.73
  for (let i = 0; at < seconds - 0.5; i++) {
    const gap = 60 / (bpm * (1 + drift * Math.sin(i / 25)))
    beats.push(at)
    add(i % 2 ? snare : kick, at, 0.5); add(hat, at, 0.25); add(hat, at + gap / 2, 0.2)
    const hz = [55, 65.4, 49, 73.4][Math.floor(i / 4) % 4]!
    for (let j = 0; j < gap * RATE && Math.round(at * RATE) + j < out.length; j++) out[Math.round(at * RATE) + j]! += 0.14 * Math.sin(2 * Math.PI * hz * j / RATE) + 0.05 * Math.sin(2 * Math.PI * hz * 8 * j / RATE)
    at += gap
  }
  let seed = 7
  for (let i = 0; i < out.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; out[i]! += (seed / 2147483648 - 1) * 0.03 }
  return { out, beats }
}

test('the beat is found through a whole song, even one that breathes', async () => {
  for (const [bpm, drift] of [[141, 0], [96, 0.02], [118, 0.03]] as const) {
    const { out, beats } = pretendBand(bpm, 60, drift)
    const found = await findBeats(out, RATE)
    assert.ok(Math.abs(found.bpm - bpm) < bpm * 0.03, `${bpm}: found ${found.bpm}`)
    const inside = beats.filter(time => time > 3 && time < 57)
    const errors = inside.map(time => Math.min(...found.beats.map(b => Math.abs(b - time))))
    const good = errors.filter(e => e < 0.04).length / errors.length
    assert.ok(good > 0.95, `${bpm}: ${Math.round(good * 100)}% of beats within 40 ms, worst ${Math.max(...errors)}`)
    const bias = inside.map(time => found.beats.reduce((a, b) => Math.abs(b - time) < Math.abs(a - time) ? b : a) - time).sort((a, b) => a - b)
    assert.ok(Math.abs(bias[Math.floor(bias.length / 2)]!) < 0.015, `${bpm}: median bias ${bias[Math.floor(bias.length / 2)]}`)
    assert.ok(found.confidence > 0.3)
    assert.equal(recount(found, 'double').beats.length, found.beats.length * 2 - 1)
    assert.equal(recount(found, 'half').beats.length, Math.ceil(found.beats.length / 2))
    assert.equal(recount(found, 'shift').beats[0], found.beats[1])
  }
})

test('a recording that is too short is refused in words', async () => {
  await assert.rejects(findBeats(new Float32Array(RATE), RATE), /between five seconds/)
})
