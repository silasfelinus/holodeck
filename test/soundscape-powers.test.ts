import assert from 'node:assert/strict'
import test from 'node:test'
import { SOUNDSCAPES, SoundscapeJump, soundscapePace } from '../apps/client/src/soundscapePowers.ts'

test('Speed boosts native walking or swimming only inside the four Soundscapes', () => {
  for (const zone of SOUNDSCAPES) {
    assert.ok(soundscapePace(zone, 'speed', false, false) > 1)
    assert.ok(soundscapePace(zone, 'speed', true, false) < soundscapePace(zone, 'speed', false, false))
    assert.equal(soundscapePace(zone, 'speed', false, true), 1)
    assert.equal(soundscapePace(zone, 'jet', false, false), 1)
  }
  for (const zone of ['superfamous', 'hub', 'dream-theatre', 'media-room', 'infinite-gallery', 'wizbattle', 'desktop']) {
    assert.equal(soundscapePace(zone, 'speed', false, false), 1)
  }
})

test('jump fires once only after release and never carries through travel or a busy tablet', () => {
  const jump = new SoundscapeJump()
  assert.equal(jump.step('faerie', true, true), false)
  assert.equal(jump.step('faerie', true, false), false)
  assert.equal(jump.step('faerie', true, true), true)
  assert.equal(jump.step('faerie', true, true), false)
  assert.equal(jump.step('neon', true, true), false)
  assert.equal(jump.step('neon', false, true), false)
  assert.equal(jump.step('neon', true, true), false)
  assert.equal(jump.step('neon', true, false), false)
  assert.equal(jump.step('neon', true, true), true)
})
