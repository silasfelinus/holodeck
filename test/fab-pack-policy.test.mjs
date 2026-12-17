import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { classifyPackLicense, planPackCandidates, preparePackPilot } from '../tools/fab-pack-policy.mjs'

const mount = 'Kobo_ForestVillage'
const path = '/Game/' + mount + '/Meshes/SM-Pot-01'
const objectPath = path + '.SM-Pot-01'
function fixture(root, deps = []) {
  const source = join(root, 'pack')
  const inventory = Buffer.from(JSON.stringify({ schemaVersion: 1, engine: '5.7.4', assets: [
    { packageName: path, assetName: 'SM-Pot-01', className: 'StaticMesh', dependencies: deps },
  ] }))
  const entry = { sourcePath: source, mount, license: 'fab-standard-personal', ueOnly: false,
    privateProjectUse: true, registryPilot: true,
    entitlement: { kind: 'fab-library-record', reference: 'synthetic acquired record fixture' } }
  return { source, inventory, entry, ledger: { schemaVersion: 1, packs: [entry] } }
}
test('one acquired pack record authorizes a bounded local registry pilot without per-object prompt', () => {
  const root = mkdtempSync(join(tmpdir(), 'fab-policy-'))
  try {
    const f = fixture(root, ['/Script/NavigationSystem'])
    mkdirSync(f.source)
    const result = preparePackPilot(f.inventory, f.ledger, f.source, objectPath)
    assert.equal(result.approvalMode, 'pack-ledger-private-candidate')
    assert.equal(result.dependencyAudit, 'registry-closure-only')
    assert.equal(result.generativeAI, 'not-authorized')
    assert.deepEqual(result.engineReferences, ['/Script/NavigationSystem'])
    assert.equal(planPackCandidates(f.inventory, f.ledger, f.source, [objectPath]).plan.executable, false)
    assert.throws(() => preparePackPilot(f.inventory, { schemaVersion: 1, packs: [] }, f.source, objectPath), /held/)
    assert.throws(() => preparePackPilot(f.inventory, { schemaVersion: 1, packs: [{ ...f.entry, registryPilot: false }] }, f.source, objectPath), /not enabled/)
    const other = fixture(root, ['/Game/OtherPack/Missing'])
    assert.throws(() => preparePackPilot(other.inventory, other.ledger, other.source, objectPath), /Missing/)
    assert.throws(() => preparePackPilot(f.inventory, { schemaVersion: 1, packs: [{ ...f.entry, mount: 'Other' }] }, f.source, objectPath), /mount/)
    assert.throws(() => preparePackPilot(f.inventory, { schemaVersion: 1, packs: [f.entry, f.entry] }, f.source, objectPath), /Duplicate/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('unknown and UE-only licenses, ambiguous scope, and y or public listing evidence are held', () => {
  const f = fixture(tmpdir()).entry
  assert.equal(classifyPackLicense({ ...f, ueOnly: true }), 'blocked-ue-only')
  assert.equal(classifyPackLicense({ ...f, license: 'ue-marketplace' }), 'held-license')
  assert.equal(classifyPackLicense({ ...f, license: 'unknown' }), 'held-license')
  assert.equal(classifyPackLicense({ ...f, ueOnly: undefined }), 'held-scope')
  assert.equal(classifyPackLicense({ ...f, entitlement: { kind: 'fab-library-record', reference: 'y' } }), 'held-entitlement')
  assert.equal(classifyPackLicense({ ...f, entitlement: { kind: 'public-listing', reference: 'a current listing is not an acquisition' } }), 'held-entitlement')
})
