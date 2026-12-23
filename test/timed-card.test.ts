import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CARD_SECONDS, TimedCard, cardClick } from '../apps/client/src/timedCard.ts'

test('instructions put themselves away when their time is up, and last longer while used', () => {
  const card = new TimedCard()
  assert.equal(card.shown, false)
  card.show(CARD_SECONDS.arriving, 1000)
  assert.equal(card.expire(20_999), false)
  assert.equal(card.shown, true)
  assert.equal(card.expire(21_001), true, 'said once, at the moment it goes')
  assert.equal(card.shown, false)
  assert.equal(card.expire(30_000), false)
  card.keep(60, 30_000)
  assert.equal(card.shown, false, 'using something else never brings it back')
  card.show(CARD_SECONDS.arriving, 40_000)
  card.keep(CARD_SECONDS.called, 50_000)
  assert.equal(card.expire(109_000), false)
  card.keep(1, 109_000)
  assert.equal(card.expire(111_000), true)
})

test('one click of the left thumbstick hides what is up, or brings back what belongs to the place', () => {
  const hall = { here: false, near: false }
  assert.equal(cardClick(false, hall), 'help')
  assert.equal(cardClick(true, hall), 'hide')
  assert.equal(cardClick(false, { here: true, near: true }), 'hide')
  assert.equal(cardClick(false, { here: true, near: false }), 'place', 'put away, or left behind in another room')
  assert.equal(cardClick(true, { here: true, near: false }), 'hide')
})
