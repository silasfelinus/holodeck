import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tabletActionAt, isLibraryTabletAction } from '../apps/client/src/toolkitState.ts'

test('Media catalog model details reserve the content body but leave the shared tabs reachable', () => {
  assert.equal(tabletActionAt('library', 40, 100), 'powers')
  for (const [x, y] of [[40, 260], [250, 470], [620, 470]] as const) assert.equal(tabletActionAt('library', x, y), null)
  for (const action of ['lib-model-place', 'lib-model-remove', 'lib-model-clip', 'lib-model-back', 'lib-up', 'lib-stop']) assert.equal(isLibraryTabletAction(action), true)
  for (const action of ['lib-model-delete', 'lib-row-0', 'lib-page-next']) assert.equal(isLibraryTabletAction(action), false)
})

test('only Vault details opt into a separate Studio action without changing ordinary models', async () => {
  const { libraryModelAt } = await import('../apps/client/src/libraryTabletLayout.ts')
  assert.equal(libraryModelAt(649, 450), 'lib-model-remove')
  assert.equal(libraryModelAt(649, 450, false, false, true), 'lib-model-studio')
  assert.equal(libraryModelAt(490, 450, false, false, true), 'lib-model-remove')
  assert.equal(libraryModelAt(315, 450, false, false, true), 'lib-model-place')
  assert.equal(isLibraryTabletAction('lib-model-studio'), true)
})
