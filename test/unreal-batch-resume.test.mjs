import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { packageFingerprint, findCompletedBatch } from '../tools/unreal-batch-resume.mjs'

function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'ue-resume-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const source = join(root, 'source'), workspace = join(root, 'work')
  const content = join(source, 'Content'), folder = join(workspace, 'unreal-inventory-fixture')
  mkdirSync(content, { recursive: true }); mkdirSync(folder, { recursive: true })
  return { source, workspace, content, folder }
}

test('package fingerprints include sidecar bytes, not only registry metadata or file sizes', t => {
  const f = fixture(t)
  writeFileSync(join(f.content, 'Pot.uasset'), 'abc')
  writeFileSync(join(f.content, 'Pot.ubulk'), 'xyz')
  const before = packageFingerprint(f.content)
  assert.equal(before.files, 2)
  writeFileSync(join(f.content, 'ignored.txt'), 'ignored')
  assert.deepEqual(packageFingerprint(f.content), before)
  writeFileSync(join(f.content, 'Pot.ubulk'), 'xyw')
  assert.notEqual(packageFingerprint(f.content).sha256, before.sha256)
})

test('reuse only an exact complete window with matching reinspection', t => {
  const f = fixture(t)
  const identity = { source: f.source, sourceFingerprint: { sha256: 'fixture' } }
  const batch = { requests: [{ objectPath: '/Game/Pack/Pot.Pot', filename: 'fixture.glb' }] }
  const result = { status: 'batch-finished', results: [{ status: 'exported-pending-validation' }] }
  const put = (name, data) => writeFileSync(join(f.folder, name), JSON.stringify(data))
  put('batch-cache-identity.json', identity)
  put('batch-request.json', batch)
  put('batch-result.json', result)
  put('batch-engine-result.json', { schemaVersion: 1, results: [{ ...batch.requests[0], status: 'exported' }] })
  const collect = () => result
  assert.deepEqual(findCompletedBatch(f.workspace, identity, batch, collect), result)
  assert.equal(findCompletedBatch(f.workspace, { ...identity, changed: true }, batch, collect), null)
  assert.equal(findCompletedBatch(f.workspace, identity, batch, () => ({
    ...result, results: [{ status: 'inspection-failed' }],
  })), null)
  put('batch-result.json', { ...result, status: 'engine-interrupted' })
  assert.equal(findCompletedBatch(f.workspace, identity, batch, collect), null)
})
