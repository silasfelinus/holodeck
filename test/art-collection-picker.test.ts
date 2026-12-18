import assert from 'node:assert/strict'
import test from 'node:test'
import { parseArtCollectionChoices } from '../apps/client/src/artCollectionState.ts'
test('collection selection consumes only bounded unique labels and identifiers', () => {
  const row = { id: 1, label: 'Sketches' }
  assert.deepEqual(parseArtCollectionChoices([row]), [row])
  for (const value of [[row, row], [{ ...row, path: '/private' }], [{ ...row, label: '' }], [{ ...row, id: 0 }], Array.from({ length: 65 }, (_, i) => ({ ...row, id: i + 1 }))])
    assert.throws(() => parseArtCollectionChoices(value), /Invalid/)
})
