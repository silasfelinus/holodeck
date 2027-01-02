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

test('animals are paired with clips that share their skeleton, everyday clips first', () => {
  const root = mkdtempSync(join(tmpdir(), 'fab-characters-'))
  try {
    const source = join(root, 'pack'), mount = 'Unicorns', at = name => '/Game/' + mount + '/' + name
    mkdirSync(source)
    const row = (name, className, dependencies = []) => ({ packageName: at(name), assetName: name.split('/').pop(), className, dependencies })
    const inventory = Buffer.from(JSON.stringify({ schemaVersion: 1, engine: '5.7.4', assets: [
      row('Skel', 'Skeleton'), row('Other', 'Skeleton'), row('Mat', 'Material', ['/Engine/EngineResources/Black']),
      row('SK_Unicorn', 'SkeletalMesh', [at('Skel'), at('Mat'), '/Script/ClothingSystemRuntimeNv']),
      row('Attack', 'AnimSequence', [at('Skel')]), row('Idle_01', 'AnimSequence', [at('Skel')]),
      row('Broken', 'AnimSequence', [at('Skel'), '/Plugin/Missing']), row('Dance', 'AnimSequence', [at('Other')]),
      row('Rock', 'StaticMesh', [at('Mat')]), row('Tree', 'StaticMesh'),
    ] }))
    const ledger = { schemaVersion: 1, packs: [{ sourcePath: source, mount, license: 'fab-standard-personal', ueOnly: false,
      privateProjectUse: true, registryPilot: true, entitlement: { kind: 'fab-library-record', reference: 'synthetic acquired record fixture' } }] }
    const batch = prepareBatch(inventory, ledger, source, { kind: 'characters', limit: 5 })
    assert.equal(batch.kind, 'characters')
    assert.deepEqual(batch.requests.map(r => r.objectPath), [at('SK_Unicorn') + '.SK_Unicorn'])
    assert.deepEqual(batch.requests[0].clips, [at('Idle_01') + '.Idle_01', at('Attack') + '.Attack'])
    assert.equal(batch.requests[0].clipsLeftOut, 1)
    assert.equal(batch.requests[0].publicRelease, 'needs-licence-check')
    // Ordinary batches keep their old shape, so earlier archives still match.
    const plain = prepareBatch(inventory, ledger, source)
    assert.equal('kind' in plain, false)
    assert.equal('publicRelease' in plain.requests.find(r => r.objectPath.endsWith('Tree')), false)
    const revisit = prepareBatch(inventory, ledger, source, { kind: 'engine-textures' })
    assert.deepEqual(revisit.requests.map(r => r.objectPath), [at('Rock') + '.Rock'])
    assert.throws(() => prepareBatch(inventory, { ...ledger, packs: [] }, source, { kind: 'characters' }), /held/)
    assert.throws(() => prepareBatch(inventory, ledger, source, { kind: 'other' }), /Unknown conversion kind/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('models that lack a texture convert with it named, except in a copied project folder', () => {
  const root = mkdtempSync(join(tmpdir(), 'fab-batch-'))
  try {
    const f = fixture(root), lost = '/Game/Elsewhere/Textures/T_Wood_D', at = '/Game/' + mount + '/'
    const inventory = Buffer.from(JSON.stringify({ schemaVersion: 1, engine: '5.7.4', assets: [
      { packageName: at + 'A', assetName: 'A', className: 'StaticMesh', dependencies: [at + 'MI_A'] },
      { packageName: at + 'B', assetName: 'B', className: 'StaticMesh', dependencies: [at + 'MI_A', '/Engine/EngineMaterials/DefaultDiffuse'] },
      { packageName: at + 'C', assetName: 'C', className: 'StaticMesh', dependencies: [] },
      { packageName: at + 'MI_A', assetName: 'MI_A', className: 'MaterialInstanceConstant', dependencies: [lost] },
    ] }))
    const all = prepareBatch(inventory, f.ledger, f.source)
    assert.deepEqual(all.requests.map(row => row.missingTextures), [[lost], [lost], undefined])
    // The two extra visits never convert the same model twice.
    assert.equal(prepareBatch(inventory, f.ledger, f.source, { kind: 'missing-textures' }).requests.length, 2)
    assert.equal(prepareBatch(inventory, f.ledger, f.source, { kind: 'engine-textures' }).requests.length, 0)
    f.ledger.packs[0].projectFolder = '/project/Content/Pack'
    assert.equal(prepareBatch(inventory, f.ledger, f.source).held.length, 2)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
