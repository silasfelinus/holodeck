import test from 'node:test'
import assert from 'node:assert/strict'
import { meshChoicesFromPublicCatalog, meshReference, parseMeshReference, parseMeshChoices } from '../packages/scene-protocol/mesh-catalog.ts'
import { MENU, tabletActionAt } from '../apps/client/src/toolkitState.ts'
const sha = 'a'.repeat(64)
const item = { id: 42, title: 'Garden sculpture', bytes: 500, sha256: sha, triangles: 400 }
test('catalog selects only bounded reviewed runtime copies and pins exact digest', () => {
  assert.deepEqual(meshChoicesFromPublicCatalog({success: true, data: [
    {id: 1, title: 'Original only'}, {id: 42, title: item.title, runtime: item},
    {id: 43, title: 'Heavy', runtime: {...item, triangles: 10001}}
  ]}), [item])
  assert.deepEqual(parseMeshReference(meshReference(item)), { id: 42, sha256: sha })
  assert.equal(parseMeshReference({...meshReference(item), revision: 2}), null)
  assert.equal(parseMeshReference({id: 'https://example.com', revision: 1}), null)
  assert.throws(() => parseMeshChoices([item, item]))
  assert.throws(() => parseMeshChoices([{...item, sha256: '../bad'}]))
})
test('tablet asset page hit regions are admin-gated and lead back to the menu', () => {
  const models = [MENU.models.x + 5, MENU.models.y + 5] as const
  assert.equal(tabletActionAt('library-player', ...models), null)
  assert.equal(tabletActionAt('library-player', ...models, false, false, false, true), 'assets')
  assert.equal(tabletActionAt('assets', 400, 380), 'asset-place')
  assert.equal(tabletActionAt('assets', 100, 455), 'library-player')
  assert.equal(tabletActionAt('assets', 500, 455), null, 'nothing to turn until a model is selected')
})

import { kindRobotsAdapter } from '../packages/kr-adapter/index.ts'
import { createHash } from 'node:crypto'
test('adapter uses fixed public runtime route and checks digest and media type', async () => {
  const bytes = Buffer.from('example model bytes')
  const hash = createHash('sha256').update(bytes).digest('hex')
  const ref = {kind: 'asset' as const, ...meshReference({...item, sha256: hash})}
  const requests: string[] = []
  const adapter = kindRobotsAdapter('https://kindrobots.example', async (input) => {
    requests.push(String(input))
    return new Response(bytes, {headers: {'content-type': 'model/gltf-binary', etag: '"' + hash + '"'}})
  })
  assert.equal(await adapter.authorize('token', ref), true)
  assert.deepEqual(await adapter.meshBytes!(ref), bytes)
  assert.equal(await adapter.authorize('token', {...ref, id: 'unsafe'}), false)
  assert.equal(await adapter.authorize('token', {...ref, id: meshReference(item).id}), false)
  assert.ok(requests.every(url => url === 'https://kindrobots.example/api/art/meshes/42/runtime'))
})

import { editMeshTransform } from '../packages/scene-protocol/mesh-catalog.ts'
test('tablet prop transform stays normalized and bounded', () => {
  const transform = {position: [1, 2, 3], rotation: [0, 0, 0, 1], scale: [1, 1, 1]} as const
  const scaled = editMeshTransform({position: [...transform.position], rotation: [...transform.rotation], scale: [...transform.scale]}, 'scale-up')
  assert.deepEqual(scaled.scale, [1.25, 1.25, 1.25])
  const rotated = editMeshTransform(scaled, 'rotate-right')
  assert.ok(Math.abs(Math.hypot(...rotated.rotation) - 1) < 0.00001)
  assert.deepEqual(rotated.position, [1, 2, 3])
  assert.equal(tabletActionAt('assets', 500, 450, false, false, false, true, true), 'asset-transform')
  assert.equal(tabletActionAt('asset-transform', 500, 250), 'rotate-right')
  assert.equal(tabletActionAt('asset-transform', 100, 450), 'assets')
})

