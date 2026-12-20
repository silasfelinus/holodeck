import test from 'node:test'
import assert from 'node:assert/strict'
import { meshChoicesFromPublicCatalog, meshReference, parseMeshReference, parseMeshChoices } from '../packages/scene-protocol/mesh-catalog.ts'
import { tabletActionAt } from '../apps/client/src/toolkitState.ts'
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
test('tablet asset page hit regions are admin-gated and leave object controls intact', () => {
  assert.equal(tabletActionAt('objects', 600, 175), null)
  assert.equal(tabletActionAt('objects', 600, 175, false, false, false, undefined, true), 'assets')
  assert.equal(tabletActionAt('assets', 400, 380), 'asset-place')
  assert.equal(tabletActionAt('assets', 400, 455), 'objects')
  assert.equal(tabletActionAt('objects', 400, 300), 'next')
})

import { kindRobotsAdapter } from '../packages/kr-adapter/index.ts'
import { createHash } from 'node:crypto'
test('adapter uses fixed authorized runtime route and checks digest and media type', async () => {
  const bytes = Buffer.from('example model bytes')
  const hash = createHash('sha256').update(bytes).digest('hex')
  const ref = {kind: 'asset' as const, ...meshReference({...item, sha256: hash})}
  const requests: string[] = []
  const adapter = kindRobotsAdapter('https://kindrobots.example', async (input) => {
    requests.push(String(input))
    return new Response(bytes, {headers: {'content-type': 'model/gltf-binary', etag: '"' + hash + '"'}})
  })
  assert.equal(await adapter.authorize('token', ref), true)
  assert.deepEqual(await adapter.meshBytes!(ref, 'token'), bytes)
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
  assert.equal(tabletActionAt('objects', 300, 450, false, false, false, undefined, true, true), 'asset-transform')
  assert.equal(tabletActionAt('asset-transform', 500, 250), 'rotate-right')
})



test('private imports are returned only by the authorized catalog and use the viewer bearer for bytes', async () => {
  const bytes = Buffer.from('private runtime bytes')
  const hash = createHash('sha256').update(bytes).digest('hex')
  const choice = { ...item, bytes: bytes.length, sha256: hash, private: true as const }
  const ref = { kind: 'asset' as const, ...meshReference(choice) }
  const adapter = kindRobotsAdapter('https://kindrobots.example', async (input, init) => {
    const token = new Headers(init?.headers).get('Authorization')
    if (token !== 'Bearer admin') return new Response(null, { status: 403 })
    if (String(input).endsWith('?scope=admin')) return Response.json({ success: true,
      data: [{ id: choice.id, title: choice.title, private: true, runtime: choice }] })
    return new Response(bytes, { headers: { 'content-type': 'model/gltf-binary', etag: '"' + hash + '"' } })
  })
  assert.deepEqual(await adapter.meshCatalog!('admin'), [choice])
  await assert.rejects(adapter.meshCatalog!('guest'), /unavailable/)
  assert.equal(await adapter.authorize('guest', ref), false)
  assert.equal(await adapter.authorize('admin', ref), true)
  await assert.rejects(adapter.meshBytes!(ref, 'guest'), /unavailable/)
  assert.deepEqual(await adapter.meshBytes!(ref, 'admin'), bytes)
})
