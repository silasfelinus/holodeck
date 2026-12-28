import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, truncateSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { prepareBatch } from '../tools/unreal-export-batch.mjs'
import { deliverBatch } from '../tools/unreal-batch-delivery.mjs'
import { LIBRARY_ID, assetName, libraryProgress, packName, parseArgs, publishLibrary, run, safeName } from '../tools/unreal-library.mjs'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'

// A one-triangle GLB; `seed` makes the bytes (and so the digest) differ.
function glb(seed = 0) {
  const doc = { asset: { version: '2.0' }, buffers: [{ byteLength: 36 }],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    accessors: [{ bufferView: 0, componentType: 5126, type: 'VEC3', count: 3 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }] }
  const raw = Buffer.from(JSON.stringify(doc))
  const json = Buffer.concat([raw, Buffer.alloc((4 - raw.length % 4) % 4, 32)])
  const buf = Buffer.alloc(28 + json.length + 36)
  buf.write('glTF'); buf.writeUInt32LE(2, 4); buf.writeUInt32LE(buf.length, 8)
  buf.writeUInt32LE(json.length, 12); buf.writeUInt32LE(0x4e4f534a, 16)
  json.copy(buf, 20); buf.writeUInt32LE(36, 20 + json.length)
  buf.writeUInt32LE(0x004e4942, 24 + json.length)
  buf.writeFloatLE(seed, 28 + json.length)
  return buf
}
// The converter's real delivery step, for a pack folder called "Forest Pack".
function delivered(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'ue-library-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const source = join(root, 'Forest Pack'), priv = join(root, 'private')
  for (const path of [source, priv]) mkdirSync(path)
  const inventory = Buffer.from(JSON.stringify({ schemaVersion: 1, engine: '5.7.4',
    assets: ['SM_Fern', 'SM_Log'].map(assetName => ({ packageName: '/Game/Forest/Meshes/' + assetName,
      assetName, className: 'StaticMesh', dependencies: [] })) }))
  const ledger = { schemaVersion: 1, packs: [{ sourcePath: source, mount: 'Forest',
    license: 'fab-standard-personal', ueOnly: false, privateProjectUse: true, registryPilot: true,
    entitlement: { kind: 'fab-library-record', reference: 'synthetic acquired record fixture' } }] }
  const ledgerPath = join(root, 'ledger.json')
  writeFileSync(ledgerPath, JSON.stringify(ledger))
  const deliver = (name, seeds, when = new Date()) => {
    const folder = join(root, name), batch = prepareBatch(inventory, ledger, source)
    mkdirSync(folder)
    writeFileSync(join(folder, 'inventory.json'), inventory)
    writeFileSync(join(folder, 'batch-request.json'), JSON.stringify(batch))
    batch.requests.forEach((req, i) => {
      writeFileSync(join(folder, req.filename), glb(seeds[i]))
      writeFileSync(join(folder, req.filename + '.receipt.json'), JSON.stringify({
        schemaVersion: 1, objectPath: req.objectPath, filename: req.filename, status: 'exported', warnings: [] }))
    })
    const delivery = deliverBatch(source, folder, ledgerPath, priv)
    for (const row of delivery.delivered) utimesSync(row.modelPath, when, when)
    return delivery
  }
  const delivery = deliver('unreal-inventory-test', [1, 2])
  assert.equal(delivery.delivered.length, 2)
  return { root, priv, ledger, ledgerPath, delivery, deliver }
}

test('names come from the pack folder and the Unreal object, made safe for Windows and the catalogue', () => {
  assert.equal(packName('E:\\Fab\\Forest Pack'), 'Forest Pack')
  assert.equal(packName('/mnt/fab/Forest Pack/'), 'Forest Pack')
  assert.equal(assetName('/Game/Forest/Meshes/SM_Fern.SM_Fern'), 'SM_Fern')
  assert.equal(safeName('a:b*c?. ', 'x'), 'a b c')
  assert.equal(safeName('..', 'Model'), 'Model')
  assert.equal(safeName('CON', 'Model'), 'Model')
  assert.equal(safeName('config', 'Unreal pack'), 'Unreal pack config')
})

test('delivered models land as named files per pack, rerun copies nothing, and a withdrawn licence takes them back out', t => {
  const f = delivered(t)
  const first = publishLibrary(f.priv, f.ledgerPath)
  assert.deepEqual([first.models, first.packs, first.copied, first.unchanged, first.failed.length], [2, 1, 2, 0, 0])
  const pack = join(f.priv, 'unreal-library', 'Forest Pack')
  assert.deepEqual(readdirSync(pack).sort(), ['SM_Fern.glb', 'SM_Log.glb'])
  assert.deepEqual(readFileSync(join(pack, 'SM_Fern.glb')), glb(1))
  // Source candidates are never touched.
  for (const row of f.delivery.delivered) assert.ok(existsSync(row.modelPath))
  const again = publishLibrary(f.priv, f.ledgerPath)
  assert.deepEqual([again.copied, again.unchanged], [0, 2])
  // A damaged copy (same size, other bytes) is noticed and copied again.
  writeFileSync(join(pack, 'SM_Log.glb'), Buffer.alloc(glb(2).length, 1))
  assert.equal(publishLibrary(f.priv, f.ledgerPath).copied, 1)
  assert.deepEqual(readFileSync(join(pack, 'SM_Log.glb')), glb(2))
  f.ledger.packs[0].ueOnly = true
  writeFileSync(f.ledgerPath, JSON.stringify(f.ledger))
  const withdrawn = publishLibrary(f.priv, f.ledgerPath)
  assert.deepEqual([withdrawn.models, withdrawn.withdrawn, withdrawn.unlicensed], [0, 2, 2])
  assert.equal(existsSync(pack), false)
})

test('a first copy that was cut off is taken over: no second names, no failures, spare copies removed', t => {
  const f = delivered(t)
  const pack = join(f.priv, 'unreal-library', 'Forest Pack')
  publishLibrary(f.priv, f.ledgerPath)
  const manifest = join(f.priv, 'unreal-library', '.library.json')
  // Cut off before the list was written, three times over.
  for (let i = 0; i < 3; i++) {
    rmSync(manifest)
    const again = publishLibrary(f.priv, f.ledgerPath)
    assert.deepEqual([again.models, again.copied, again.unchanged, again.failed], [2, 0, 2, []])
    assert.deepEqual(readdirSync(pack).sort(), ['SM_Fern.glb', 'SM_Log.glb'])
  }
  // A spare that an older version made under a second name goes; anything else stays.
  const fern = f.delivery.delivered.find(row => readFileSync(row.modelPath).equals(glb(1))).sha256.slice(0, 8)
  writeFileSync(join(pack, 'SM_Fern-' + fern + '.glb'), glb(1))
  writeFileSync(join(pack, 'SM_Log-' + fern + '.glb'), 'my own file')
  rmSync(manifest)
  assert.equal(publishLibrary(f.priv, f.ledgerPath).models, 2)
  assert.deepEqual(readdirSync(pack).sort(), ['SM_Fern.glb', 'SM_Log-' + fern + '.glb', 'SM_Log.glb'].sort())
  // The older version listed the second name and forgot the first: one copy is left here too.
  const list = JSON.parse(readFileSync(manifest, 'utf8')), row = Object.values(list.entries).find(entry => entry.file === 'SM_Fern.glb')
  row.file = 'SM_Fern-' + fern + '.glb'
  writeFileSync(manifest, JSON.stringify(list))
  writeFileSync(join(pack, row.file), glb(1))
  assert.deepEqual([publishLibrary(f.priv, f.ledgerPath).models, readdirSync(pack).filter(name => name.startsWith('SM_Fern'))], [2, ['SM_Fern-' + fern + '.glb']])
})

test('the list is saved along the way and progress is told', t => {
  const f = delivered(t), seen = []
  const manifest = join(f.priv, 'unreal-library', '.library.json')
  publishLibrary(f.priv, f.ledgerPath, { everyMs: 0, progress: row => {
    const list = JSON.parse(readFileSync(manifest, 'utf8'))
    assert.deepEqual(list.progress, row)
    assert.deepEqual(libraryProgress(f.priv), row)
    seen.push([row.doing, row.checked, row.total, Object.keys(list.known).length, Object.keys(list.entries).length])
  } })
  assert.deepEqual(seen, [['looked up', 1, 2, 1, 0], ['looked up', 2, 2, 2, 0], ['done', 1, 2, 2, 1], ['done', 2, 2, 2, 2]])
  assert.equal(libraryProgress(f.priv), null)
})

test('a model it already has is not read again', t => {
  const f = delivered(t)
  publishLibrary(f.priv, f.ledgerPath)
  // Emptied in place, so its folder looks the same: only a run that opens the models would notice.
  for (const row of f.delivery.delivered) truncateSync(row.modelPath, 0)
  const again = publishLibrary(f.priv, f.ledgerPath)
  assert.deepEqual([again.unchanged, again.copied, again.failed], [2, 0, []])
})

test('a model converted twice is in the library once, as the newest, with every older copy gone', t => {
  const f = delivered(t), pack = join(f.priv, 'unreal-library', 'Forest Pack')
  publishLibrary(f.priv, f.ledgerPath)
  const older = f.delivery.delivered.find(row => readFileSync(row.modelPath).equals(glb(1))).sha256
  // An unlisted second copy of the older conversion, from a run that was cut off.
  writeFileSync(join(pack, 'SM_Fern-' + older.slice(0, 8) + '.glb'), glb(1))
  f.deliver('unreal-inventory-again', [11, 2], new Date(Date.now() + 60_000))
  const result = publishLibrary(f.priv, f.ledgerPath)
  assert.deepEqual([result.models, result.older, result.withdrawn, result.doubles, result.failed], [2, 1, 1, 1, []])
  assert.deepEqual(readdirSync(pack).sort(), ['SM_Fern.glb', 'SM_Log.glb'])
  assert.deepEqual(readFileSync(join(pack, 'SM_Fern.glb')), glb(11))
  assert.equal(publishLibrary(f.priv, f.ledgerPath).copied, 0)
  assert.equal(readdirSync(join(f.priv, 'unreal-candidates')).length, 3, 'the deliveries themselves stay')
})

test('two fills never run at once: the command waits for the converter and then does its own', async t => {
  const f = delivered(t), media = join(f.root, 'media'), lines = []
  mkdirSync(media); mkdirSync(join(f.root, '3d-assets'))
  writeFileSync(join(media, 'media-id.key'), Buffer.alloc(32, 7))
  writeFileSync(join(media, 'media-config.json'), JSON.stringify({ schemaVersion: 1, roots: [{ id: 'models', label: '3D assets', root: join(f.root, '3d-assets'),
    enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['model'] }] }))
  const lock = join(f.root, 'unreal-library-run.lock')
  mkdirSync(lock)
  writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, token: 'converter' }))
  assert.throws(() => publishLibrary(f.priv, f.ledgerPath), /already running/)
  let waits = 0
  const result = await run({ media, private: f.priv, ledger: f.ledgerPath, 'max-mb': 32, 'max-triangles': 250_000 },
    { log: line => lines.push(line), wait: { sleep: async () => { if (++waits === 2) rmSync(lock, { recursive: true }) } } })
  assert.equal(waits, 2)
  assert.equal(result.models, 2)
  assert.equal(lines.filter(line => /filling the library itself/.test(line)).length, 1)
  assert.equal(existsSync(lock), false)
})

test('a file someone else put there is never overwritten, and heavy models stay out', t => {
  const f = delivered(t)
  const pack = join(f.priv, 'unreal-library', 'Forest Pack')
  mkdirSync(pack, { recursive: true })
  writeFileSync(join(pack, 'SM_Fern.glb'), 'my own file')
  const result = publishLibrary(f.priv, f.ledgerPath)
  assert.equal(readFileSync(join(pack, 'SM_Fern.glb'), 'utf8'), 'my own file')
  const fern = readdirSync(pack).find(name => /^SM_Fern-[a-f0-9]{8}\.glb$/.test(name))
  assert.ok(fern, 'second name used')
  assert.equal(result.models, 2)
  // Over the size or triangle limit: left out, and the earlier copies taken back.
  const heavy = publishLibrary(f.priv, f.ledgerPath, { maxBytes: glb(1).length - 1 })
  assert.deepEqual([heavy.heavy, heavy.models, heavy.withdrawn], [2, 0, 2])
  assert.equal(readFileSync(join(pack, 'SM_Fern.glb'), 'utf8'), 'my own file')
  assert.equal(publishLibrary(f.priv, f.ledgerPath, { maxTriangles: 0 }).heavy, 2)
})

test('run adds an admin-only library that only admins can open, and the catalogue lists the named models', async t => {
  const f = delivered(t)
  const media = join(f.root, 'media'), models = join(f.root, '3d-assets'), work = join(f.root, 'work')
  for (const path of [media, models, work]) mkdirSync(path)
  writeFileSync(join(work, 'fab-entitlements.json'), readFileSync(f.ledgerPath))
  writeFileSync(join(media, 'media-id.key'), Buffer.alloc(32, 7))
  const modelsRoot = { id: 'models', label: '3D assets', root: models, enabled: true, allowedUserIds: [1, 2],
    classification: 'reviewed-general', kinds: ['model', 'image'] }
  writeFileSync(join(media, 'media-config.json'), JSON.stringify({ schemaVersion: 1, roots: [modelsRoot] }))
  const lines = []
  const result = await run(parseArgs(['--media', media, '--private', f.priv, '--work', work]), { log: line => lines.push(line) })
  assert.equal(result.ok, true)
  assert.equal(result.added, true)
  assert.ok(lines.some(line => /Library > All libraries > 3D assets · Unreal vault/.test(line)))
  const config = JSON.parse(readFileSync(join(media, 'media-config.json'), 'utf8'))
  const entry = config.roots.find(root => root.id === LIBRARY_ID)
  assert.equal(entry.adminOnly, true)
  assert.deepEqual(entry.allowedUserIds, [1, 2])
  assert.deepEqual(entry.kinds, ['model'])
  const again = await run(parseArgs(['--media', media, '--private', f.priv, '--work', work]), { log: () => {} })
  assert.equal(again.added, false)
  const identity = { identify: async bearer => ({ id: Number(bearer), admin: bearer === '1' }), authorize: async () => false }
  const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 7), roots: config.roots })
  assert.ok((await catalog.libraries('1')).some(row => row.id === LIBRARY_ID))
  assert.equal((await catalog.libraries('2')).some(row => row.id === LIBRARY_ID), false)
  const page = await catalog.browse('1', LIBRARY_ID)
  assert.deepEqual(page.items.map(item => item.name).sort(), ['SM_Fern.glb', 'SM_Log.glb'])
  const folders = await catalog.folders('1', LIBRARY_ID)
  assert.ok(folders.folders.some(folder => folder.name === 'Forest Pack'))
  const sha = createHash('sha256').update(glb(1)).digest('hex')
  assert.ok(f.delivery.delivered.some(row => row.sha256 === sha))
})

test('the command asks for the folders it needs', () => {
  assert.throws(() => parseArgs([]), /--media/)
  assert.throws(() => parseArgs(['--media', 'D:\\holodeck-media']), /--private/)
  assert.throws(() => parseArgs(['--media', 'D:\\holodeck-media', '--private', 'Z:\\kindrobots\\unreal-private']), /--work/)
  const options = parseArgs(['--media', 'D:\\holodeck-media', '--private', 'Z:\\kindrobots\\unreal-private', '--work', '/work'])
  assert.equal(options.ledger, join('/work', 'fab-entitlements.json'))
  assert.throws(() => parseArgs(['--media', '/m', '--private', '/p', '--work', '/w', '--max-mb', '0']), /--max-mb/)
})
