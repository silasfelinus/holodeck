import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { prepareBatch } from '../tools/unreal-export-batch.mjs'
import { deliverBatch } from '../tools/unreal-batch-delivery.mjs'

function glb() {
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
  return buf
}
function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'ue-delivery-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const source = join(root, 'source'), folder = join(root, 'unreal-inventory-test'), dest = join(root, 'private')
  for (const path of [source, folder, dest]) mkdirSync(path)
  const mount = 'Pack'
  const inventory = Buffer.from(JSON.stringify({ schemaVersion: 1, engine: '5.7.4',
    assets: ['A', 'B', 'C'].map(assetName => ({ packageName: '/Game/Pack/Meshes/' + assetName,
      assetName, className: 'StaticMesh', dependencies: [] })) }))
  const ledger = { schemaVersion: 1, packs: [{ sourcePath: source, mount,
    license: 'fab-standard-personal', ueOnly: false, privateProjectUse: true, registryPilot: true,
    entitlement: { kind: 'fab-library-record', reference: 'synthetic acquired record fixture' } }] }
  const ledgerPath = join(root, 'ledger.json')
  writeFileSync(ledgerPath, JSON.stringify(ledger))
  const batch = prepareBatch(inventory, ledger, source)
  writeFileSync(join(folder, 'inventory.json'), inventory)
  writeFileSync(join(folder, 'batch-request.json'), JSON.stringify(batch))
  for (const req of batch.requests.slice(0, 2)) {
    writeFileSync(join(folder, req.filename), glb())
    writeFileSync(join(folder, req.filename + '.receipt.json'), JSON.stringify({
      schemaVersion: 1, objectPath: req.objectPath, filename: req.filename,
      status: 'exported', warnings: [] }))
  }
  return { source, folder, dest, ledgerPath, ledger, batch }
}

import { prepareDeliveredRuntime } from '../tools/unreal-runtime-prepare.mjs'
import { createHash } from 'node:crypto'

function fakePrepare({ source, sha256, output }) {
  const bytes = readFileSync(source)
  mkdirSync(output)
  writeFileSync(join(output, 'model.glb'), bytes)
  writeFileSync(join(output, 'receipt.json'), JSON.stringify({
    schemaVersion: 1, status: 'runtime-candidate', approval: 'not-reviewed',
    sourceSha256: sha256, triangleBudget: 10000,
    metrics: { schemaVersion: 1, triangles: 1, sourceTriangles: 1, meshObjects: 1,
      blenderVersion: '5.2.5', optimization: 'none' },
    artifact: { filename: 'model.glb', bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex') },
  }))
}

test('delivered bytes become digest-bound private runtime review candidates and are reused', t => {
  const f = fixture(t)
  const delivery = deliverBatch(f.source, f.folder, f.ledgerPath, f.dest)
  let calls = 0
  const prepare = opts => { calls++; fakePrepare(opts) }
  const run = () => prepareDeliveredRuntime(f.dest, f.ledgerPath, {}, { prepare })
  const first = run()
  assert.equal(first.attempted, 1)
  assert.equal(first.results.length, 1)
  assert.equal(first.results[0].status, 'ready-for-review')
  assert.equal(first.results[0].reused, false)
  const model = delivery.delivered[0].modelPath
  const folder = join(model, '..', 'runtime-v1')
  const review = JSON.parse(readFileSync(join(folder, 'import-review.json')))
  assert.equal(review.sourceSha256, delivery.delivered[0].sha256)
  assert.equal(review.catalogApproved, false)
  assert.equal(review.publicDistribution, false)
  assert.deepEqual(readFileSync(model), glb())
  assert.equal(run().results[0].reused, true)
  assert.equal(calls, 1)
  f.ledger.packs[0].ueOnly = true
  writeFileSync(f.ledgerPath, JSON.stringify(f.ledger))
  assert.equal(run().results[0].status, 'held')
  assert.equal(calls, 1)
})

test('bad geometry receipt and modified source are held without publishing runtime', t => {
  const f = fixture(t)
  const delivery = deliverBatch(f.source, f.folder, f.ledgerPath, f.dest)
  const model = delivery.delivered[0].modelPath
  const result = prepareDeliveredRuntime(f.dest, f.ledgerPath, {}, { prepare: opts => {
    fakePrepare(opts)
    const path = join(opts.output, 'receipt.json')
    const receipt = JSON.parse(readFileSync(path))
    receipt.metrics.triangles = 10001
    writeFileSync(path, JSON.stringify(receipt))
  } })
  assert.equal(result.results[0].status, 'held')
  assert.ok(!readdirSync(join(model, '..')).includes('runtime-v1'))
  const changed = glb(); changed[changed.length - 1] = 1
  writeFileSync(model, changed)
  const bad = prepareDeliveredRuntime(f.dest, f.ledgerPath, {}, { prepare: () => assert.fail('must not run') })
  assert.equal(bad.results[0].status, 'held')
})

test('a stale runtime receipt is never reused after its bytes change', t => {
  const f = fixture(t)
  const delivery = deliverBatch(f.source, f.folder, f.ledgerPath, f.dest)
  const run = () => prepareDeliveredRuntime(f.dest, f.ledgerPath, {}, { prepare: fakePrepare })
  assert.equal(run().results[0].status, 'ready-for-review')
  const model = join(delivery.delivered[0].modelPath, '..', 'runtime-v1', 'model.glb')
  const changed = glb(); changed[changed.length - 1] = 1
  writeFileSync(model, changed)
  assert.equal(run().results[0].status, 'held')
})
