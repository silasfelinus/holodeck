import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { prepareBatch, collectBatch } from '../tools/unreal-export-batch.mjs'

const mount = 'Kobo_ForestVillage'
function fixture(root) {
  const source = join(root, 'pack')
  mkdirSync(source)
  const rows = [['A', []], ['B', ['/Plugin/Missing']], ['C', ['/Script/NavigationSystem']]]
  const inventory = Buffer.from(JSON.stringify({ schemaVersion: 1, engine: '5.7.4',
    assets: rows.map(([name, dependencies]) => ({ packageName: '/Game/' + mount + '/Meshes/' + name,
      assetName: name, className: 'StaticMesh', dependencies })) }))
  const ledger = { schemaVersion: 1, packs: [{ sourcePath: source, mount,
    license: 'fab-standard-personal', ueOnly: false, privateProjectUse: true, registryPilot: true,
    entitlement: { kind: 'fab-library-record', reference: 'synthetic acquired record fixture' } }] }
  return { source, inventory, ledger }
}

test('batch windows skip blocked dependencies and preserve deterministic next offset', () => {
  const root = mkdtempSync(join(tmpdir(), 'fab-batch-'))
  try {
    const f = fixture(root)
    const batch = prepareBatch(f.inventory, f.ledger, f.source, { limit: 2 })
    assert.equal(batch.requests.length, 1)
    assert.equal(batch.held.length, 1)
    assert.match(batch.held[0].reasons.join(' '), /Missing/)
    assert.equal(batch.nextOffset, 2)
    const next = prepareBatch(f.inventory, f.ledger, f.source, { offset: 2, limit: 2 })
    assert.equal(next.requests.length, 1)
    assert.equal(next.nextOffset, null)
    assert.deepEqual(next.requests[0].engineReferences, ['/Script/NavigationSystem'])
    assert.throws(() => prepareBatch(f.inventory, f.ledger, f.source, { limit: 26 }), /limit/)
    assert.throws(() => prepareBatch(f.inventory, { schemaVersion: 1, packs: [] }, f.source), /held/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('interrupted batch retains per-item failures and never trusts unreceipted output', () => {
  const root = mkdtempSync(join(tmpdir(), 'fab-batch-'))
  try {
    const f = fixture(root)
    const batch = prepareBatch(f.inventory, f.ledger, f.source)
    const [first, second] = batch.requests
    writeFileSync(join(root, 'inventory.json'), f.inventory)
    writeFileSync(join(root, first.filename + '.receipt.json'), JSON.stringify({
      schemaVersion: 1, objectPath: first.objectPath, filename: first.filename,
      status: 'failed', error: 'fixture export failure',
    }))
    writeFileSync(join(root, second.filename), 'partial')
    const result = collectBatch(root, batch)
    assert.equal(result.status, 'engine-interrupted')
    assert.deepEqual(result.results.map(row => row.status), ['failed', 'unconfirmed'])
    assert.equal(result.catalogApproved, false)
    writeFileSync(join(root, 'inventory.json'), Buffer.concat([f.inventory, Buffer.from(' ')]))
    assert.throws(() => collectBatch(root, batch), /Fresh registry/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
