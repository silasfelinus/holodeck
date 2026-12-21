import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tabletActionAt, isLibraryTabletAction, LIBRARY_MODEL } from '../apps/client/src/toolkitState.ts'

const at = (x: number, y: number, detail: boolean) => tabletActionAt('library', x, y, false, false, false, false, false, false, detail)

test('a chosen 3D model turns the Library page into its details, with Back, Place and Remove', () => {
  const { back, place, remove, picture } = LIBRARY_MODEL
  assert.equal(at(back.x + 5, back.y + 5, true), 'lib-model-back')
  assert.equal(at(place.x + 5, place.y + 5, true), 'lib-model-place')
  assert.equal(at(remove.x + 5, remove.y + 5, true), 'lib-model-remove')
  // The picture and text are not buttons, and the row and page controls are hidden.
  assert.equal(at(picture.x + 10, picture.y + 10, true), null)
  assert.equal(at(40, 260, true), null)
  assert.equal(at(40, 170, true), null)
  // Playback and Style stay where they were.
  assert.equal(at(200, 170, true), 'library-player')
  assert.equal(at(400, 170, true), 'looks')
  // Without a chosen model the same spots are the list again.
  assert.equal(at(40, 260, false), 'lib-row-0')
  assert.equal(at(back.x + 5, back.y + 5, false), 'lib-up')
  assert.equal(at(place.x + 5, place.y + 5, false), 'lib-page-prev')
  for (const action of ['lib-model-place', 'lib-model-remove', 'lib-model-back']) assert.equal(isLibraryTabletAction(action), true)
  assert.equal(isLibraryTabletAction('lib-model-delete'), false)
})
