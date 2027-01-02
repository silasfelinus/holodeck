import assert from 'node:assert/strict'
import test from 'node:test'
import { kindRobotsAdapter } from '../packages/kr-adapter/index.ts'
import { projectResourceCards, resourceDeck } from '../packages/toys/resource-decks.ts'
import { DeckTable, MAX_CARDS } from '../packages/toys/decks.ts'
const row = { id: 1, name: 'Character', title: 'Harbor', taxonomy: 'SETTING', isPublic: true, isMature: false, isActive: true }
test('even an admin listing is narrowed to public and the exact viewer, omitting inactive and mature', () => {
  const source = { success: true, data: [row, { ...row, id: 2, isPublic: false, userId: 70 },
    { ...row, id: 3, isPublic: false, userId: 71 }, { ...row, id: 4, isMature: true }, { ...row, id: 5, isActive: false }, { ...row, id: 6, isActive: undefined }] }
  assert.deepEqual(projectResourceCards(source, 'character', null).map(c => c.resource.sourceId), [1])
  assert.deepEqual(projectResourceCards(source, 'character', 70).map(c => c.resource.sourceId), [1, 2])
  assert.deepEqual(projectResourceCards(source, 'character', 71).map(c => c.resource.sourceId), [1, 3])
  assert.deepEqual(Object.keys(projectResourceCards(source, 'character', 70)[0]!).sort(), ['id', 'label', 'resource'])
})
test('All Facets fits in honest volumes and selecting a canonical taxonomy never mixes types', () => {
  const cards = projectResourceCards({ success: true, data: Array.from({ length: MAX_CARDS + 1 },
    (_, i) => ({ ...row, id: i + 1, taxonomy: i === MAX_CARDS ? 'DREAM_TYPE' : 'SETTING' })) }, 'facet', null)
  const first = resourceDeck(cards, 'facet')!
  assert.equal(first.name, 'All Facets 1/2')
  assert.equal(first.cards.length, MAX_CARDS)
  const second = resourceDeck(cards, 'facet', undefined, 1)!
  assert.equal(second.cards.length, 1)
  const only = resourceDeck(cards, 'facet', 'DREAM_TYPE')!
  assert.equal(only.cards[0]!.id, second.cards[0]!.id)
  const table = new DeckTable(only)
  assert.equal(table.draw()?.id, only.cards[0]!.id)
  assert.equal(table.draw(), undefined)
})
test('fixed upstream, exact bearer only, and catalog filtering happen on each request', async () => {
  const calls: string[] = []
  const adapter = kindRobotsAdapter('https://example.test', async (url, init) => {
    assert.equal(new URL(String(url)).origin, 'https://example.test')
    assert.equal(init?.redirect, 'error')
    calls.push(new Headers(init.headers).get('authorization') ?? '')
    return Response.json({ success: true, data: [row, { ...row, id: 2, isPublic: false, userId: 42 }] })
  })
  assert.equal((await adapter.resourceCards!('', null, 'character')).length, 1)
  assert.equal((await adapter.resourceCards!('caller.jwt.test', 42, 'facet')).length, 2)
  assert.deepEqual(calls, ['', 'Bearer caller.jwt.test'])
})

test('a late response from the previous viewer cannot repopulate the client', async t => {
  const { ResourceCatalog } = await import('../apps/client/src/resourceCatalog.ts')
  const catalog = new ResourceCatalog()
  let finish!: (value: Response) => void
  t.mock.method(globalThis, 'fetch', () => new Promise<Response>(resolve => { finish = resolve }))
  catalog.connect({ origin: 'https://room.example', bearer: 'private:first' })
  const previous = catalog.load('character')
  catalog.connect({ origin: 'https://room.example', bearer: '' })
  finish(Response.json({ actorId: 1, cards: [] }))
  assert.equal(await previous, null)
  const next = catalog.load('character')
  finish(Response.json({ actorId: 1, cards: [] }))
  await assert.rejects(next, /unavailable/, 'a guest never accepts a signed-in receipt')
})
