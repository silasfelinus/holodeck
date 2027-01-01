import assert from 'node:assert/strict'
import test from 'node:test'
import { shelfOf } from '../packages/toys/items.ts'

test('AR keeps the musical handheld bubble toy and the stationary machine', () => {
  const bubbleToys = (ar: boolean) => shelfOf('party', ar).filter(id => id.startsWith('bubble'))
  assert.deepEqual(bubbleToys(true), ['bubbles', 'bubble-machine'])
  assert.deepEqual(bubbleToys(false), ['bubbles', 'bubble-machine', 'bubble-gun'])
})

test('the suction-cup launcher appears only in the AR toy shelf', () => {
  assert.equal(shelfOf('toys', true).filter(id => id === 'plunger').length, 1)
  assert.deepEqual(shelfOf('toys', true).filter(id => id !== 'plunger'), shelfOf('toys'))
})
