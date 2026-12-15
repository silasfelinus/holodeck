import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MediaClock, correction } from '../apps/client/src/mediaClock.ts'
import { parseMediaCommand, parseMediaEvent } from '../packages/scene-protocol/media.ts'
test('clock uses low-latency monotonic samples and ignores invalid probes', () => {
  const clock = new MediaClock()
  assert.equal(clock.now(100), undefined)
  clock.sample(100, 140, 10120)
  clock.sample(200, 1000, 10600)
  assert.equal(clock.now(300), 10300)
  clock.sample(500, 10000, 1)
  assert.equal(clock.now(400), 10400)
  clock.clear()
  assert.equal(clock.now(500), undefined)
})
test('drift correction seeks large differences and gently changes playback rate', () => {
  assert.deepEqual(correction(1, 2, true), { seek: true, rate: 1 })
  assert.deepEqual(correction(1, 1.3, true), { seek: false, rate: 1.04 })
  assert.deepEqual(correction(1.3, 1, true), { seek: false, rate: 0.96 })
  assert.deepEqual(correction(1, 1.2, false), { seek: true, rate: 1 })
})
test('media clock and self events are exact and validated', () => {
  const nonce = 'a'.repeat(32)
  assert.deepEqual(parseMediaCommand({ type: 'media-clock', nonce }), { type: 'media-clock', nonce })
  assert.deepEqual(parseMediaEvent({ type: 'media-clock', nonce, at: 1000 }), { type: 'media-clock', nonce, at: 1000 })
  assert.throws(() => parseMediaEvent({ type: 'media-clock', nonce, at: -1 }))
  assert.throws(() => parseMediaCommand({ type: 'media-clock', nonce, bearer: 'bad' }))
})
