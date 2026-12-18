import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { prepareBatch } from '../tools/unreal-export-batch.mjs'
import { runPackWindows } from '../tools/unreal-pack-windows.mjs'

function fixture(root) {
  const source = join(root, 'pack')
  mkdirSync(source)
  const mount = 'Kobo_ForestVillage'
  const inventory = Buffer.from(JSON.stringify({ schemaVersion: 1, engine: '5.7.4',
    assets: [['A', []], ['B', ['/Plugin/Missing']], ['C', []]].map(([name, dependencies]) => ({
      packageName: '/Game/' + mount + '/Meshes/' + name, assetName: name,
      className: 'StaticMesh', dependencies,
    })) }))
  const ledger = { schemaVersion: 1, packs: [{ sourcePath: source, mount,
    license: 'fab-standard-personal', ueOnly: false, privateProjectUse: true, registryPilot: true,
    entitlement: { kind: 'fab-library-record', reference: 'synthetic acquired record fixture' } }] }
  const inventoryPath = join(root, 'inventory.json'), ledgerPath = join(root, 'ledger.json')
  writeFileSync(inventoryPath, inventory)
  writeFileSync(ledgerPath, JSON.stringify(ledger))
  const args = [source, root, 'editor', inventoryPath, ledgerPath, 'private']
  function window(offset, limit, reused = false) {
    const plan = prepareBatch(inventory, ledger, source, { offset, limit })
    return { ...plan, status: reused ? 'archived-batch-reused' : 'batch-finished',
      folder: 'fixture-folder', archive: 'fixture-archive',
      results: plan.requests.map(request => ({ request, status: 'exported-pending-validation',
        catalogApproved: false })) }
  }
  return { args, window, ledgerPath, ledger }
}

test('bounded pack resumes archive-first windows and counts held assets without deleting scratch', () => {
  const root = mkdtempSync(join(tmpdir(), 'fab-pack-windows-'))
  try {
    const f = fixture(root), calls = [], archives = []
    const deps = {
      run: (...args) => {
        const { offset, limit } = args.at(-1)
        calls.push(offset)
        return f.window(offset, limit, offset === 0)
      },
      archive: (...args) => {
        archives.push(args)
        assert.deepEqual(args.at(-1), { reclaim: false })
        return { archive: 'new-archive', delivered: 1 }
      },
    }
    const first = runPackWindows(...f.args, { limit: 1, maxWindows: 2 }, deps)
    assert.equal(first.status, 'window-limit')
    assert.equal(first.nextOffset, 2)
    assert.equal(first.held, 1)
    assert.deepEqual(calls, [0])
    assert.equal(archives.length, 0)
    const second = runPackWindows(...f.args, { offset: first.nextOffset, limit: 1 }, deps)
    assert.equal(second.status, 'end-of-pack')
    assert.equal(second.nextOffset, null)
    assert.deepEqual(calls, [0, 2])
    assert.equal(archives.length, 1)
    assert.equal(second.catalogApproved, false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('incomplete or changed entitlement stops at original offset rather than skipping work', () => {
  const root = mkdtempSync(join(tmpdir(), 'fab-pack-stop-'))
  try {
    const f = fixture(root)
    const archive = () => assert.fail('must not archive incomplete evidence')
    const failed = runPackWindows(...f.args, { limit: 2 }, {
      run: () => ({ ...f.window(0, 2), status: 'engine-interrupted' }), archive,
    })
    assert.equal(failed.status, 'stopped')
    assert.equal(failed.nextOffset, 0)
    const changed = runPackWindows(...f.args, { limit: 2 }, {
      run: () => {
        writeFileSync(f.ledgerPath, JSON.stringify({ ...f.ledger, packs: [] }))
        return f.window(0, 2)
      }, archive,
    })
    assert.equal(changed.status, 'stopped')
    assert.match(changed.windows[0].reason, /ledger changed/)
    assert.equal(changed.nextOffset, 0)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
