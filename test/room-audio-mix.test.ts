import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RoomAudioMix, roomVolume, voiceLevelActive } from '../apps/client/src/roomAudioMix.ts'
test('room gain is bounded; ducking preserves base setting and releases after hold', () => {
  const mix = new RoomAudioMix()
  assert.deepEqual(mix.update(0.8, true, false, 0), { gain: 0.8, ducked: false })
  assert.deepEqual(mix.update(0.8, true, true, 100), { gain: 0.2, ducked: true })
  assert.deepEqual(mix.update(0.4, true, false, 300), { gain: 0.1, ducked: true })
  assert.deepEqual(mix.update(0.4, true, false, 800), { gain: 0.4, ducked: false })
  assert.deepEqual(mix.update(0.4, true, true, 900), { gain: 0.1, ducked: true })
  assert.deepEqual(mix.update(0.4, false, true, 901), { gain: 0.4, ducked: false })
  assert.equal(roomVolume(NaN), 0.5); assert.equal(roomVolume(-1), 0); assert.equal(roomVolume(2), 1)
})
test('voice activity requires recent valid audible RTP telemetry', () => {
  assert.equal(voiceLevelActive(0.02, 800, 1000), true)
  for (const value of [undefined, NaN, -1, 1.1, 0.001]) assert.equal(voiceLevelActive(value, 800, 1000), false)
  assert.equal(voiceLevelActive(0.2, 100, 1000), false)
  assert.equal(voiceLevelActive(0.2, 1100, 1000), false)
})
