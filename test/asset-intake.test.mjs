import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { scanVault, stageReviewedGlb } from '../tools/asset-intake.mjs'

function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'vault-intake-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const fab = join(root, 'fab'), ue = join(root, 'cinemai'), work = join(root, 'work')
  for (const folder of [fab, ue, work]) mkdirSync(folder)
  mkdirSync(join(fab, 'Kit'))
  mkdirSync(join(ue, 'Content', 'Pack'), { recursive: true })
  return { fab, ue, work }
}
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
test('scan classifies both vaults, caches bounded GLB inspections and detects duplicates', t => {
  const { fab, ue, work } = fixture(t)
  writeFileSync(join(fab, 'Kit', 'a.glb'), glb())
  writeFileSync(join(fab, 'Kit', 'b.glb'), glb())
  writeFileSync(join(ue, 'Content', 'Pack', 'Chair.uasset'), 'fixture')
  writeFileSync(join(fab, 'archive.zip'), 'not opened')
  const first = scanVault(fab, ue, work, { limit: 1 }).report
  assert.equal(first.counts.pendingGlbs, 1)
  const second = scanVault(fab, ue, work, { limit: 1 }).report
  assert.equal(second.counts.newGlbInspections, 1)
  assert.equal(second.counts.uniqueInspectedGlbs, 1)
  assert.equal(second.counts.pendingGlbs, 0)
  assert.equal(second.files.find(r => r.path.endsWith('b.glb')).duplicateOf, 'fab:Kit/a.glb')
  assert.equal(second.packs.find(p => p.pack === 'Pack').formats['unreal-package'], 1)
  assert.equal(scanVault(fab, ue, work).report.counts.newGlbInspections, 0)
})
test('reject overlapping vault/workspace and skip symlinks', t => {
  const { fab, ue, work } = fixture(t)
  assert.throws(() => scanVault(fab, ue, join(fab, 'Kit')), /separate/)
  symlinkSync(ue, join(fab, 'link'), 'dir')
  assert.equal(scanVault(fab, ue, work).report.skipped[0].reason, 'link-or-redirect')
})
test('stage exact reviewed GLB, resume and reject changed or unreviewed bytes', t => {
  const { fab, ue, work } = fixture(t)
  const original = join(fab, 'Kit', 'a.glb')
  writeFileSync(original, glb())
  const { output, report } = scanVault(fab, ue, work)
  const asset = { root: 'fab', path: 'Kit/a.glb', sha256: report.files[0].inspection.metrics.sha256,
    evidence: 'synthetic fixture only', conversion: 'allowed', privateBrowserDelivery: 'allowed' }
  const review = join(work, 'review.json')
  writeFileSync(review, JSON.stringify({ schemaVersion: 1, assets: [{ ...asset, conversion: 'unreviewed' }] }))
  assert.throws(() => stageReviewedGlb(output, review, work), /rights review/)
  writeFileSync(review, JSON.stringify({ schemaVersion: 1, assets: [asset] }))
  const first = stageReviewedGlb(output, review, work)
  assert.deepEqual(first, stageReviewedGlb(output, review, work))
  assert.deepEqual(readFileSync(join(first[0].folder, 'model.glb')), readFileSync(original))
  const changed = glb(); changed[changed.length - 1] = 1
  writeFileSync(original, changed)
  assert.throws(() => stageReviewedGlb(output, review, work), /changed/)
})
