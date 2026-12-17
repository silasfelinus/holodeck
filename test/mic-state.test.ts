import assert from 'node:assert/strict'
import { test } from 'node:test'
import { microphoneState } from '../apps/client/src/micState.ts'
const track = { readyState: 'live' as const, enabled: true, muted: false }
test('microphone indicator requires room consent and an enabled live track', () => {
  assert.equal(microphoneState(false, false, [track]), 'off')
  assert.equal(microphoneState(true, false, [track]), 'joining')
  assert.equal(microphoneState(false, true, [{ ...track, enabled: false }]), 'muted')
  assert.equal(microphoneState(false, true, [track]), 'live')
})
test('ended and device-muted inputs never appear as active speech', () => {
  assert.equal(microphoneState(false, true, []), 'unavailable')
  assert.equal(microphoneState(false, true, [{ ...track, readyState: 'ended' }]), 'unavailable')
  assert.equal(microphoneState(false, true, [{ ...track, muted: true }]), 'unavailable')
})
