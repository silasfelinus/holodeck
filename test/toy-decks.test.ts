import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DeckTable, PLAYING_DECKS, customDeck } from '../packages/toys/decks.ts'

test('classic has 52 unique cards and Kind Robots has both jokers', () => {
  const [classic, robots] = PLAYING_DECKS
  assert.equal(new Set(classic!.cards.map(c => c.id)).size, 52)
  assert.equal(new Set(robots!.cards.map(c => c.id)).size, 54)
  assert.equal(robots!.cards.filter(c => c.rank === 'Joker').length, 2)
})

test('random draws take unique slots; taking and laying out preserve the whole deck', () => {
  const table = new DeckTable()
  const last = table.pile.at(-1)
  assert.equal(table.draw(() => .99999), last)
  const first = table.pile[0]
  assert.equal(table.draw(() => 0), first)
  assert.equal(table.left, 50)
  table.takeAll()
  assert.equal(table.left, 0)
  assert.equal(table.draw(), undefined)
  assert.equal(new Set(table.hand.map(c => c.id)).size, 52)
  table.layOut()
  assert.equal(table.hand.length, 0)
  assert.equal(table.table.length, 52)
  table.layOut()
  assert.equal(table.table.length, 52)
})

test('mix known cards into a finite custom deck; ignore stale IDs and reject an empty recipe', () => {
  const [a, b] = PLAYING_DECKS, pool = [...a!.cards, ...b!.cards]
  assert.equal(customDeck(pool, new Set(['stale'])), undefined)
  const recipe = customDeck([...pool, b!.cards[53]!], new Set([pool[0]!.id, b!.cards[53]!.id, 'stale']))!
  const table = new DeckTable()
  table.deal(recipe)
  assert.throws(() => table.draw(() => 1), RangeError)
  table.draw(() => .7)
  table.layOut()
  assert.equal(table.table.length, 2)
  table.deal()
  assert.equal(table.table.length, 0)
  assert.equal(table.left, 2)
})