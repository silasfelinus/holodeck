import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog, intakeDisplayName } from '../packages/media-catalog/index.ts'
import { mediaMime } from '../packages/media-catalog/delivery.ts'
import { modelExtension, modelScale, readModelBytes } from '../apps/client/src/modelFormat.ts'

const glb = () => {
  const head = Buffer.alloc(12)
  head.write('glTF', 0, 'ascii'); head.writeUInt32LE(2, 4); head.writeUInt32LE(40, 8)
  return Buffer.concat([head, Buffer.alloc(28)])
}
const hex = (c: string) => c.repeat(64)

test('model formats are sniffed conservatively', () => {
  assert.equal(mediaMime('.glb', glb()), 'model/gltf-binary')
  const v1 = glb(); v1.writeUInt32LE(1, 4)
  assert.equal(mediaMime('.glb', v1), undefined)
  assert.equal(mediaMime('.glb', Buffer.from('<html>no</html>')), undefined)
  assert.equal(mediaMime('.gltf', Buffer.from(' {"asset":{"version":"2.0"}}')), 'model/gltf+json')
  assert.equal(mediaMime('.gltf', Buffer.from('<script>')), undefined)
  assert.equal(mediaMime('.obj', Buffer.from('# Blender\nv 0 0 0\n')), 'model/obj')
  assert.equal(mediaMime('.obj', Buffer.from('<svg onload=x>')), undefined)
  assert.equal(mediaMime('.obj', Buffer.from([0, 1, 2, 3])), undefined)
  assert.equal(mediaMime('.stl', Buffer.from('solid cube\n')), 'model/stl')
  assert.equal(mediaMime('.stl', Buffer.alloc(84, 7)), 'model/stl')
  assert.equal(mediaMime('.stl', Buffer.from('<html>')), undefined)
  assert.equal(mediaMime('.fbx', Buffer.from('Kaydara FBX Binary  \0')), 'model/x-fbx')
  assert.equal(mediaMime('.fbx', Buffer.from('; FBX 7.4.0 project file')), 'model/x-fbx')
  assert.equal(mediaMime('.fbx', Buffer.from('PK\x03\x04')), undefined)
})

test('3D models from any folder are listed and readable; intake hash folders show the original name', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-models-'))
  try {
    const intake = join(root, 'portable-candidates', hex('a'))
    const loose = join(root, 'props', 'chairs')
    await mkdir(intake, { recursive: true }); await mkdir(loose, { recursive: true })
    await writeFile(join(intake, 'model.glb'), glb())
    await writeFile(join(intake, 'source-' + hex('b') + '.json'), JSON.stringify({ schemaVersion: 1,
      provenance: { root: 'original-kr-house-v1', path: 'nexus-lounge.glb' } }))
    await writeFile(join(loose, 'Stool v2.obj'), '# stool\nv 0 0 0\n')
    await writeFile(join(loose, 'fake.glb'), '<html>not a model</html>')
    await writeFile(join(loose, 'notes.txt'), 'ignored')
    const identity = { async identify(bearer: string) { return bearer === '1' ? { id: 1, admin: false } : null }, async authorize() { return false } }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 9), roots: [
      { id: 'models', label: '3D assets', root, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['model', 'image'] },
    ] })
    const top = await catalog.browse('1', 'models', { limit: 50 })
    const shelves = await catalog.folders('1', 'models', 0, 50)
    const rootFolder = (shelves.folders ?? shelves.items ?? []).find((folder: { parentId: string | null }) => folder.parentId === null)
    const all = rootFolder ? await catalog.browse('1', 'models', { kind: 'model', folderId: rootFolder.id, recursive: true, limit: 50 }) : top
    const names = all.items.map((item: { name: string }) => item.name).sort()
    assert.deepEqual(names, ['Stool v2.obj', 'fake.glb', 'nexus-lounge.glb'])
    const candidates = shelves.folders.find((folder: { name: string }) => folder.name === 'portable-candidates')
    assert.ok(candidates)
    const inner = await catalog.folders('1', 'models', 0, 50, undefined, candidates.id)
    assert.deepEqual(inner.folders.map((folder: { name: string }) => folder.name), ['nexus-lounge'])
    const lounge = all.items.find((item: { name: string }) => item.name === 'nexus-lounge.glb')!
    const read = await catalog.readRange('1', 'models', lounge.id, 'bytes=0-11')
    assert.equal(read.mime, 'model/gltf-binary')
    const fake = all.items.find((item: { name: string }) => item.name === 'fake.glb')!
    await assert.rejects(catalog.readRange('1', 'models', fake.id, 'bytes=0-11'), /Media unavailable/)
    assert.ok(!JSON.stringify(all).includes(root))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('intake names must keep the model extension and stay plain file names', () => {
  assert.equal(intakeDisplayName({ provenance: { path: 'Content/Props/wall.glb' } }, 'model.glb'), 'wall.glb')
  assert.equal(intakeDisplayName({ provenance: { path: 'C:\\packs\\Rock.fbx' } }, 'model.fbx'), 'Rock.fbx')
  assert.equal(intakeDisplayName({ provenance: { path: 'wall.obj' } }, 'model.glb'), undefined)
  assert.equal(intakeDisplayName({ provenance: { path: '.hidden.glb' } }, 'model.glb'), undefined)
  assert.equal(intakeDisplayName({ provenance: {} }, 'model.glb'), undefined)
  assert.equal(intakeDisplayName(null, 'model.glb'), undefined)
})

test('client keeps metre-scale models real size and fits outliers', () => {
  assert.equal(modelExtension('Nexus Lounge.GLB'), '.glb')
  assert.equal(modelExtension('scene.usdz'), undefined)
  assert.equal(modelScale({ x: 9.6, y: 3.1, z: 9.3 }), 1)
  assert.equal(modelScale({ x: 0.5, y: 1.2, z: 0.4 }), 1)
  assert.equal(modelScale({ x: 1600, y: 800, z: 400 }), 0.001)
  assert.equal(modelScale({ x: 0.01, y: 0.02, z: 0.01 }), 80)
  assert.equal(modelScale({ x: 0, y: 0, z: 0 }), undefined)
})

test('client reads model bytes in bounded authorized chunks and refuses non-model content', async () => {
  const body = new Uint8Array(10).map((_, i) => i)
  const calls: string[] = []
  const fetcher = (async (_url: string, init: RequestInit) => {
    const range = (init.headers as Record<string, string>).Range
    calls.push(range)
    const [, a, b] = /bytes=(\d+)-(\d+)/.exec(range)!
    return new Response(body.slice(Number(a), Number(b) + 1), { status: 206, headers: { 'Content-Type': 'model/gltf-binary' } })
  }) as unknown as typeof fetch
  const access = { origin: 'https://room', bearer: 't' }
  const bytes = await readModelBytes(access, { library: 'models', item: hex('c'), name: 'a.glb', bytes: 10 }, fetcher)
  assert.deepEqual(Array.from(bytes!), Array.from(body))
  assert.deepEqual(calls, ['bytes=0-9'])
  const html = (async () => new Response('<html>', { status: 206, headers: { 'Content-Type': 'text/html' } })) as unknown as typeof fetch
  assert.equal(await readModelBytes(access, { library: 'models', item: hex('c'), name: 'a.glb', bytes: 6 }, html), undefined)
  assert.equal(await readModelBytes(access, { library: 'models', item: hex('c'), name: 'a.glb', bytes: 0 }, fetcher), undefined)
})
