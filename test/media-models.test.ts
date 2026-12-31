import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog, intakeDisplayName } from '../packages/media-catalog/index.ts'
import { mediaMime } from '../packages/media-catalog/delivery.ts'
import { createServer } from 'node:http'
import { handleMediaRequest } from '../apps/room-service/media.ts'
import { clipLabel, startingClip, modelMoveChoices, modelExtension, modelScale, readModelBytes } from '../apps/client/src/modelFormat.ts'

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

test('a picture saved beside a model becomes its picture, not a photo of its own', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-model-pictures-'))
  try {
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9])
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a3a3b07b0000000049454e44ae426082', 'hex')
    await mkdir(join(root, 'Eidoverse'), { recursive: true })
    await writeFile(join(root, 'Eidoverse', 'crow.glb'), glb())
    await writeFile(join(root, 'Eidoverse', 'crow_preview.jpg'), jpg)
    await writeFile(join(root, 'Eidoverse', 'Bench.glb'), glb())
    await writeFile(join(root, 'Eidoverse', 'bench.png'), png)
    await writeFile(join(root, 'Eidoverse', 'corn.glb'), glb())
    await writeFile(join(root, 'Eidoverse', 'poster.png'), png)
    // The same name in another folder is not this model's picture.
    await mkdir(join(root, 'other'))
    await writeFile(join(root, 'other', 'corn.png'), png)
    const identity = { async identify(bearer: string) { return bearer === '1' ? { id: 1, admin: false } : null }, async authorize() { return false } }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 9), roots: [
      { id: 'models', label: '3D assets', root, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['model', 'image'] },
    ] })
    const all = await catalog.browse('1', 'models', { limit: 50 })
    assert.deepEqual(all.items.map(item => item.name).sort(), ['Bench.glb', 'corn.glb', 'corn.png', 'crow.glb', 'poster.png'])
    const byName = Object.fromEntries(all.items.map(item => [item.name, item]))
    assert.equal(byName['corn.glb']!.picture, undefined)
    assert.equal(byName['poster.png']!.picture, undefined)
    for (const name of ['crow.glb', 'Bench.glb']) {
      const picture = byName[name]!.picture!
      assert.match(picture, /^[0-9a-f]{64}$/)
      const read = await catalog.readRange('1', 'models', picture, 'bytes=0-3')
      assert.match(read.mime, /^image\//, 'the picture is still readable through the same access check')
    }
    await assert.rejects(catalog.readRange('2', 'models', byName['crow.glb']!.picture!, 'bytes=0-3'), /Media unavailable/)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('an animal starts at rest when it can, and its animation names read as words', () => {
  assert.equal(startingClip(['Attack', 'ANIM_Unicorn_Idle_01', 'Walk']), 1)
  assert.equal(startingClip(['Attack', 'Walk']), 0)
  assert.equal(clipLabel('ANIM_Unicorn_Walk_Fwd'), 'Unicorn Walk Fwd')
  assert.equal(clipLabel('__'), 'Animation')
})

test('private family dance is opt-in and never an ordinary model move', () => {
  const names = ['FamilyDance', 'Running', 'Idle', 'Walking']
  assert.deepEqual(modelMoveChoices(names, true), { regular: [1, 2, 3], dance: 0, initial: 2 })
  assert.deepEqual(modelMoveChoices(names, false), { regular: [1, 2, 3], dance: undefined, initial: 2 })
  assert.deepEqual(modelMoveChoices(['FamilyDance'], true), { regular: [], dance: 0, initial: undefined })
  assert.deepEqual(modelMoveChoices(['FamilyDance', 'Walk', 'FamilyDance'], true), { regular: [1], dance: undefined, initial: 1 })
  assert.equal(modelMoveChoices(['familydance', 'Dance'], true).dance, undefined)
})

test('Vault Studio handoff is only for the exact authorized runtime copy', async () => {
  const root = await mkdtemp(join(tmpdir(), 'vault-studio-'))
  let server: ReturnType<typeof createServer> | undefined
  try {
    const dir = join(root, 'Pack')
    const sourceSha256 = hex('a'), data = glb()
    await mkdir(dir)
    await writeFile(join(dir, 'Model.glb'), data)
    const { createHash } = await import('node:crypto')
    const row = { pack: 'Pack', file: 'Model.glb', from: 'runtime-v1', bytes: data.length,
      sha256: createHash('sha256').update(data).digest('hex') }
    const manifest = (entries: Record<string, unknown>) => writeFile(join(root, '.library.json'),
      JSON.stringify({ schemaVersion: 1, kind: 'unreal-library', entries }))
    await manifest({ [sourceSha256]: row })
    let enabled = true
    const identity = {
      async identify(bearer: string) {
        return bearer === 'owner' ? { id: 1, admin: enabled } : bearer === 'other' ? { id: 2, admin: true } : null
      },
      async authorize() { return false },
    }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 9), roots: [
      { id: 'unreal-vault', label: 'Vault', root, enabled: true, allowedUserIds: [1],
        adminOnly: true, classification: 'reviewed-general', kinds: ['model'] },
    ] })
    const { items: [model] } = await catalog.browse('owner', 'unreal-vault', { kind: 'model', limit: 10 })
    assert.ok(model)
    assert.deepEqual(await catalog.unrealStudioHandoff('owner', 'unreal-vault', model.id), { sourceSha256 })
    server = createServer((req, res) => { void handleMediaRequest(catalog, req, res, req.headers.authorization ?? '') })
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const url = 'http://127.0.0.1:' + address.port + '/media/libraries/unreal-vault/items/' + model.id + '/studio-source'
    const response = await fetch(url, { headers: { Authorization: 'owner' } })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.deepEqual(await response.json(), { sourceSha256 })
    for (const who of ['other', 'unsigned']) {
      const denied = await fetch(url, { headers: { Authorization: who } })
      assert.equal(denied.status, 403)
      assert.deepEqual(await denied.json(), { error: 'forbidden' })
    }
    const extra = await fetch(url + '?source=' + sourceSha256, { headers: { Authorization: 'owner' } })
    assert.equal(extra.status, 404)
    await extra.text()

    for (const who of ['other', 'unsigned']) await assert.rejects(catalog.unrealStudioHandoff(who, 'unreal-vault', model.id), /Media unavailable/)
    await assert.rejects(catalog.unrealStudioHandoff('owner', 'models', model.id), /Media unavailable/)
    await assert.rejects(catalog.unrealStudioHandoff('owner', 'unreal-vault', sourceSha256), /Media unavailable/)
    for (const entries of [
      { [sourceSha256]: { ...row, from: 'original' } },
      { [sourceSha256]: { ...row, sha256: hex('1') } },
      { [sourceSha256]: row, [hex('b')]: row },
      { [sourceSha256]: { ...row, pack: '../Pack' } },
    ]) {
      await manifest(entries)
      await assert.rejects(catalog.unrealStudioHandoff('owner', 'unreal-vault', model.id), /Media unavailable/)
    }
    await manifest({ [sourceSha256]: row })
    enabled = false
    await assert.rejects(catalog.unrealStudioHandoff('owner', 'unreal-vault', model.id), /Media unavailable/)
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()))
    await rm(root, { recursive: true, force: true })
  }
})
