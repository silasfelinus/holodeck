import assert from 'node:assert/strict'
import { test } from 'node:test'
import { XRVoiceGate } from '../apps/client/src/xrVoiceGate.ts'
test('requires a fresh release after entering or joining while held', () => {
  const gate = new XRVoiceGate()
  assert.equal(gate.update(false, true), false)
  assert.equal(gate.update(true, true), false)
  assert.equal(gate.update(true, false), false)
  assert.equal(gate.update(true, true), true)
  assert.equal(gate.update(true, true), true)
  assert.equal(gate.update(true, false), false)
})
test('loss of input, session, focus or consent resets the gate', () => {
  const gate = new XRVoiceGate()
  gate.update(true, false)
  assert.equal(gate.update(true, true), true)
  assert.equal(gate.update(true, null), false)
  assert.equal(gate.update(true, true), false)
  gate.update(true, false)
  assert.equal(gate.update(true, true), true)
  assert.equal(gate.update(false, true), false)
  assert.equal(gate.update(true, true), false)
  gate.update(true, false)
  gate.reset()
  assert.equal(gate.update(true, true), false)
})
