import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Toolkit, TOOLS } from '../apps/client/src/toolkitState.ts'

test('tool registry, equip, stow, handedness and comfort are private local state', () => {
  const state = new Toolkit()
  assert.equal(TOOLS.tablet.label, 'Creator tablet')
  assert.equal(state.equipped, null)
  state.toggle('tablet')
  assert.equal(state.equipped, 'tablet')
  state.toggle('tablet')
  assert.equal(state.equipped, null)
  state.equip('tablet')
  state.setHand('right')
  assert.equal(state.equipped, null)
  assert.equal(state.hand, 'right')
  state.equip('tablet')
  state.setHand('right')
  assert.equal(state.equipped, 'tablet')
  state.stow()
  assert.equal(state.equipped, null)
  assert.equal(state.snapAngle, 30)
  state.cycleSnap()
  assert.equal(state.snapAngle, 45)
  state.cycleSnap()
  assert.equal(state.snapAngle, 15)
  state.cycleSnap()
  assert.equal(state.snapAngle, 30)
})
