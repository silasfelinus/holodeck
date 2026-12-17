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
test('private delivery deduplicates bytes, preserves separate provenance and resumes safely', t => {
  const f = fixture(t)
  const args = [f.source, f.folder, f.ledgerPath, f.dest]
  const first = deliverBatch(...args)
  assert.equal(first.delivered.length, 2)
  assert.equal(first.held[0].status, 'unconfirmed')
  assert.equal(first.delivered[0].modelPath, first.delivered[1].modelPath)
  assert.notEqual(first.delivered[0].receiptPath, first.delivered[1].receiptPath)
  assert.deepEqual(deliverBatch(...args), first)
  assert.equal(readdirSync(join(f.dest, 'unreal-candidates')).length, 1)
  assert.deepEqual(readFileSync(first.delivered[0].modelPath), glb())
  assert.equal(JSON.parse(readFileSync(first.delivered[0].receiptPath)).catalogApproved, false)
  const changed = glb(); changed[changed.length - 1] = 1
  writeFileSync(first.delivered[0].modelPath, changed)
  assert.throws(() => deliverBatch(...args), /conflict/)
})
test('current entitlement and disjoint storage are required before delivery', t => {
  const f = fixture(t)
  assert.throws(() => deliverBatch(f.source, f.folder, f.ledgerPath, f.source), /disjoint/)
  f.ledger.packs[0].ueOnly = true
  writeFileSync(f.ledgerPath, JSON.stringify(f.ledger))
  assert.throws(() => deliverBatch(f.source, f.folder, f.ledgerPath, f.dest), /held/)
  assert.deepEqual(readdirSync(f.dest), [])
})
