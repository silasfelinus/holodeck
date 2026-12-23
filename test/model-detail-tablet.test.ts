import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tabletActionAt, isLibraryTabletAction } from '../apps/client/src/toolkitState.ts'

test('the Library page has the whole tablet face and does its own hit testing', () => {
  for (const [x, y] of [[40, 100], [40, 260], [250, 470], [620, 470]] as const) assert.equal(tabletActionAt('library', x, y), null)
  for (const action of ['lib-model-place', 'lib-model-remove', 'lib-model-clip', 'lib-model-back', 'lib-up', 'lib-stop']) assert.equal(isLibraryTabletAction(action), true)
  for (const action of ['lib-model-delete', 'lib-row-0', 'lib-page-next']) assert.equal(isLibraryTabletAction(action), false)
})
