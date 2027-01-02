import assert from 'node:assert/strict'
import test from 'node:test'
import { Grasp } from '../packages/toys/hold.ts'
import { canGripItem } from '../packages/toys/items.ts'
import { JUGGLING, wristTumble } from '../packages/toys/jugglingKit.ts'
import { LONG } from '../packages/toys/rods.ts'
import { stuffOf } from '../packages/toys/stuff.ts'

test('grip-only pickup is available for the circus props without changing special tablet actions', () => {
  for (const id of Object.keys(JUGGLING)) {
    assert.equal(canGripItem(id, true), true)
    assert.equal(canGripItem(id, false), true)
  }
  for (const id of ['bubble-machine', 'deck', 'hat-surprise', 'left', null]) assert.equal(canGripItem(id, true), false)
  assert.equal(canGripItem('poi', true), false)
  assert.equal(canGripItem('plunger', false), false)
})

test('a prop taken from the tablet belongs to the squeeze that selected it', () => {
  const grip = new Grasp()
  grip.forget(true)
  assert.equal(grip.step(true, 0, true), null)
  assert.equal(grip.step(false, 0.01, true), 'drop')
  assert.equal(grip.step(false, 0.02, false), null)
  assert.equal(grip.step(true, 0.03, false), 'take')
})

test('juggling rotates with the wrist, not hand translation, and limits extreme tracking jumps', () => {
  assert.deepEqual(wristTumble([0, 1, 0], [0, 3, 0], [0, 3, 0]), [0, 0, 0])
  assert.deepEqual(wristTumble([0, 1, 0], [0, 3, 0], [0, 3, .75]), [5, 0, 0])
  assert.equal(Math.hypot(...wristTumble([0, 1, 0], [0, 0, 0], [0, 0, 99])), 24)
})

test('long props sit in the palm by the handle and distribute more mass toward the head', () => {
  for (const id of ['juggling-club', 'juggling-torch'] as const) {
    const grip = -JUGGLING[id].gripToCenter[1], form = LONG[id]!
    assert.ok(grip > form.foot && grip < -.06)
    assert.ok(form.head - grip > .18)
    assert.ok(form.share > 0.5)
    assert.ok(stuffOf(id).weight > stuffOf('juggling-ball').weight)
  }
})
