import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { prepareBatch } from '../tools/unreal-export-batch.mjs'
import { deliverPartial, runPackWindows } from '../tools/unreal-pack-windows.mjs'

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

test('one unusable model is skipped with its error while the rest of the window is delivered', () => {
  const root = mkdtempSync(join(tmpdir(), 'fab-pack-partial-'))
  try {
    const f = fixture(root), partials = []
    const spoil = (count, status = 'inspection-failed') => (...args) => {
      const { offset, limit } = args.at(-1), window = f.window(offset, limit)
      window.results = window.results.map((row, i) => i < count ? { request: row.request, status, error: 'bad number' } : row)
      return window
    }
    const archive = () => assert.fail('a partial window is not a whole batch')
    const partial = (...args) => { partials.push(args.at(-1)); return { delivered: 1, evidence: 'kept.json' } }
    const result = runPackWindows(...f.args, { limit: 3, reclaim: true }, { run: spoil(1), archive, partial })
    assert.equal(result.status, 'end-of-pack')
    assert.equal(result.windows[0].delivered, 1)
    assert.equal(result.windows[0].skipped.length, 1)
    assert.match(result.windows[0].skipped[0].objectPath, /Meshes\/A\.A$/)
    assert.deepEqual(partials, [{ reclaim: true }])
    // Nothing usable, or an item the engine never reached, still stops for a retry.
    for (const run of [spoil(2), spoil(1, 'unconfirmed')]) {
      const stopped = runPackWindows(...f.args, { limit: 3 }, { run, archive, partial })
      assert.equal(stopped.status, 'stopped')
      assert.equal(stopped.nextOffset, 0)
      assert.match(stopped.windows[0].reason, /^Incomplete window/)
    }
    assert.equal(partials.length, 1)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a partial window keeps its errors and removes only its own staging folder', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'fab-partial-scratch-')))
  try {
    const folder = join(root, 'unreal-inventory-abc123'), other = join(root, 'unreal-inventory-zzz')
    for (const path of [folder, other]) mkdirSync(path)
    writeFileSync(join(folder, 'batch-result.json'), '{"errors":1}')
    const deliver = () => ({ delivered: [{}, {}] })
    const result = deliverPartial('source', root, folder, 'ledger', 'private', { reclaim: true }, deliver)
    assert.equal(result.delivered, 2)
    assert.equal(readFileSync(result.evidence, 'utf8'), '{"errors":1}')
    assert.equal(existsSync(folder), false)
    assert.equal(existsSync(other), true)
    assert.throws(() => deliverPartial('source', root, root, 'ledger', 'private', { reclaim: true }, deliver), /exact direct child/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
