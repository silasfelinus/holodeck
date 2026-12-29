import assert from 'node:assert/strict'
import test from 'node:test'
import { SOUNDSCAPES, SoundscapeJet, SoundscapeJump, flightClimb, flightVector, jetClimb, jetNozzle, soundscapePace } from '../apps/client/src/soundscapePowers.ts'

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


test('jet grip requires release after a transition and honours occupied or horizontal hands', () => {
  const jet = new SoundscapeJet()
  assert.equal(jet.step('faerie', true, true, 1), 0)
  assert.equal(jet.step('faerie', true, false, 0), 0)
  assert.equal(jet.step('faerie', false, true, jetNozzle(-1, true)), 0)
  assert.equal(jet.step('faerie', true, true, 1), 0)
  assert.equal(jet.step('faerie', true, false, 0), 0)
  assert.equal(jet.step('faerie', true, true, jetNozzle(-0.1, false)), 0)
  assert.equal(jet.step('faerie', true, true, jetNozzle(-1, false)), 1)
  assert.equal(jet.step('sunset', true, true, 1), 0)
  jet.step('sunset', true, false, 0)
  jet.reset()
  assert.equal(jet.step('sunset', true, true, 1), 0)
})

test('jet approaches a comfort-dependent local height cap without crossing it', () => {
  for (const comfort of [false, true]) {
    let height = 0
    for (let step = 0; step < 300; step++) height += 0.05 * jetClimb(height, comfort, 1)
    const cap = comfort ? 1.2 : 2.8
    assert.ok(height <= cap && height > cap - 0.01)
    assert.equal(jetClimb(cap, comfort, 1), 0)
  }
})


test('True Flight holds and brakes before its dry height and floor limits', () => {
  for (const gentle of [true, false]) {
    let height = 0
    for (let i = 0; i < 120; i++) height += flightClimb(height, gentle, 1) * 0.05
    const cap = gentle ? 1.5 : 3.8
    assert.ok(height <= cap && height > cap - 0.01)
    assert.equal(flightClimb(height, gentle, 0), 0)
    for (let i = 0; i < 120; i++) {
      height += flightClimb(height, gentle, -1) * 0.05
      assert.ok(height >= 0)
    }
    assert.ok(height < 0.01)
  }
  assert.equal(flightClimb(2, false, Infinity), 0)
})

test('True Flight respects one or two pointing hands without synthetic drift', () => {
  assert.deepEqual(flightVector([[0, 2, 0]]), [0, 1, 0])
  assert.deepEqual(flightVector([[1, 0, 0], [2, 0, 0]]), [1.35, 0, 0])
  assert.equal(flightVector([[1, 0, 0], [-1, 0, 0]]), null)
  assert.equal(flightVector([[Infinity, 0, 0]]), null)
  assert.equal(flightVector([]), null)
})
