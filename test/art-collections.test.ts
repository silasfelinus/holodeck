import assert from 'node:assert/strict'
import test from 'node:test'
import { readArtCollections, ART_COLLECTION_LIMIT } from '../packages/kr-adapter/art-collections.ts'
test('only bounded public safe active metadata crosses the catalog boundary', async () => {
  const row = { id: 1, label: ' Sketches ', isPublic: true, isMature: false, isActive: true, path: '/private', promptString: 'hidden' }
  const data = [row, row, {...row, id: 2, isMature: true}, {...row, id: 3, isPublic: false}, {...row, id: 4, isActive: false},
    ...Array.from({ length: 100 }, (_, i) => ({ ...row, id: i + 10 }))]
  const items = await readArtCollections(Response.json({ success: true, data }))
  assert.equal(items.length, ART_COLLECTION_LIMIT)
  assert.deepEqual(items[0], { id: 1, label: 'Sketches' })
  assert.equal(items[1]!.id, 10)
  await assert.rejects(readArtCollections(Response.json({ success: false, data: [] })), /unavailable/)
  await assert.rejects(readArtCollections(new Response('x'.repeat(1024*1024+1))), /unavailable/)
})
