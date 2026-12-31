import assert from 'node:assert/strict'
import { test } from 'node:test'
import { arButtonHit, arButtonLabel, arIntent, hasPassthrough } from '../apps/client/src/arControl.ts'

test('only the primary AR tablet control owns its rectangle', () => {
  assert.equal(arButtonHit(251, 44), true)
  for (const [x, y] of [[219, 44], [288, 44], [250, 72], [250, 17]]) assert.equal(arButtonHit(x, y), false)
})
test('changing VR to AR ends VR; it cannot chain a request without a fresh press', () => {
  assert.equal(arIntent(true, false, 'vr'), 'end-vr')
  assert.equal(arIntent(true, true, 'none'), 'wait')
  assert.equal(arIntent(true, false, 'none'), 'enter-ar')
  assert.equal(arIntent(true, false, 'ar'), 'end-ar')
  assert.equal(arIntent(true, true, 'none', 'vr'), 'wait')
  assert.equal(arIntent(true, false, 'none', 'vr'), 'enter-vr')
  assert.equal(arIntent(false, false, 'none'), 'wait')
})
test('the primary control tells the player what a fresh press will do in either direction', () => {
  assert.deepEqual(['in-vr', 'to-ar', 'active', 'to-vr', 'active-ar-only'].map(state =>
    arButtonLabel(state as Parameters<typeof arButtonLabel>[0])),
  ['To AR', 'Enter AR', 'To VR', 'Enter VR', 'Exit AR'])
})
test('only transparent XR blend modes are accepted as passthrough', () => {
  assert.equal(hasPassthrough('alpha-blend'), true)
  assert.equal(hasPassthrough('additive'), true)
  assert.equal(hasPassthrough('opaque'), false)
  assert.equal(hasPassthrough(undefined), false)
})
