import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GAMES, gameOwnsLocation, isGameId, parseGameRequest } from './games.ts'

test('every registered physical arcade cabinet opens its own exact source game', () => {
  const cabinets = Object.entries(GAMES).filter(([id]) => id.startsWith('arcade-'))
  assert.equal(cabinets.length, 34)
  for (const [id, game] of cabinets) {
    const slug = id.slice('arcade-'.length)
    assert.ok(isGameId(id))
    assert.equal(game.path, '/play/arcade?game=' + slug)
    assert.deepEqual(parseGameRequest({ game: id, codecs: ['vp8'] }), { game: id, codecs: ['vp8'] })
    assert.equal(gameOwnsLocation(id as keyof typeof GAMES, '/play/arcade', '?game=' + slug), true)
    assert.equal(gameOwnsLocation(id as keyof typeof GAMES, '/play/arcade', ''), false)
    assert.equal(gameOwnsLocation(id as keyof typeof GAMES, '/play/arcade', '?game=unknown'), false)
    assert.equal(gameOwnsLocation(id as keyof typeof GAMES, '/play/arcade', '?game=' + slug + '&game=unknown'), false)
    assert.equal(gameOwnsLocation(id as keyof typeof GAMES, '/play/arcade-other', '?game=' + slug), false)
  }
})

test('unknown cabinet IDs and arbitrary routes are rejected; existing arcade hall keeps navigation', () => {
  assert.throws(() => parseGameRequest({ game: 'arcade-missing', codecs: ['vp8'] }))
  assert.throws(() => parseGameRequest({ game: 'https://example.com', codecs: ['vp8'] }))
  assert.ok(gameOwnsLocation('arcade', '/play/arcade', '?game=butterfly-blaster'))
  assert.ok(gameOwnsLocation('slime-city', '/play/slime-city', ''))
  assert.ok(!gameOwnsLocation('slime-city', '/play/arcade', '?game=butterfly-blaster'))
})
