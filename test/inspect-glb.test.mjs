import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { inspectGlb, inspectFile, MAX_FILE_BYTES, MAX_SOURCE_BUNDLE_BYTES } from '../tools/inspect-glb.mjs'
import { mkdtempSync, writeFileSync, rmSync, truncateSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

function fixture(change = () => {}) {
  const doc = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: 36 }],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
  }
  change(doc)
  const json = Buffer.from(JSON.stringify(doc))
  const n = Math.ceil(json.length / 4) * 4
  const out = Buffer.alloc(20 + n + 8 + 36, 0)
  out.writeUInt32LE(0x46546c67, 0)
  out.writeUInt32LE(2, 4)
  out.writeUInt32LE(out.length, 8)
  out.writeUInt32LE(n, 12)
  out.writeUInt32LE(0x4e4f534a, 16)
  out.fill(32, 20, 20 + n)
  json.copy(out, 20)
  out.writeUInt32LE(36, 20 + n)
  out.writeUInt32LE(0x004e4942, 24 + n)
  return out
}

test('measures a synthetic triangle GLB deterministically', () => {
  const bytes = fixture()
  const a = inspectGlb(bytes)
  assert.equal(a.bytes, bytes.length)
  assert.equal(a.estimatedDefinitionTriangles, 1)
  assert.equal(a.meshDefinitions, 1)
  assert.match(a.sha256, /^[a-f0-9]{64}$/)
  assert.deepEqual(a, inspectGlb(bytes))
})

test('rejects broken headers, lengths and unexpected external references', () => {
  const bad = fixture()
  bad.writeUInt32LE(0, 0)
  assert.throws(() => inspectGlb(bad), /magic/)
  assert.throws(() => inspectGlb(fixture().subarray(0, -1)), /length/)
  assert.throws(() => inspectGlb(fixture(d => { d.buffers[0].uri = '../data.bin' })), /embedded buffer/)
  assert.throws(() => inspectGlb(fixture(d => { d.images = [{ uri: 'https://example.com/x.png' }] })), /URI/)
  assert.throws(() => inspectGlb(fixture(d => { d.bufferViews[0].byteLength = 999 })), /buffer view/)
  assert.throws(() => inspectGlb(fixture(d => { d.meshes[0].primitives[0].attributes.POSITION = 8 })), /reference/)
})

test('fails explicitly for unsupported topology and malformed counts', () => {
  assert.throws(() => inspectGlb(fixture(d => { d.meshes[0].primitives[0].mode = 5 })), /triangle lists/)
  assert.throws(() => inspectGlb(fixture(d => { d.accessors[0].count = 4 })), /element count/)
  assert.throws(() => inspectGlb(fixture(d => { d.meshes = [] })), /No triangle/)
})

test('inspects a local file without changing its bytes', () => {
  const directory = mkdtempSync(join(tmpdir(), 'holodeck-glb-'))
  try {
    const file = join(directory, 'fixture.glb')
    const bytes = fixture()
    writeFileSync(file, bytes)
    assert.deepEqual(inspectFile(file), inspectGlb(bytes))
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('source bundle inspection is opt-in, bounded and hashes the full file', () => {
  const directory = mkdtempSync(join(tmpdir(), 'holodeck-large-glb-'))
  try {
    const file = join(directory, 'bundle.glb')
    const binBytes = MAX_FILE_BYTES + 4
    const bytes = fixture(d => { d.buffers[0].byteLength = binBytes })
    const binStart = 20 + bytes.readUInt32LE(12)
    const length = binStart + 8 + binBytes
    bytes.writeUInt32LE(length, 8)
    bytes.writeUInt32LE(binBytes, binStart)
    writeFileSync(file, bytes)
    truncateSync(file, length)
    const before = statSync(file)
    assert.throws(() => inspectFile(file), /inspection limits/)
    const result = inspectFile(file, { sourceBundle: true })
    assert.equal(result.bytes, length)
    assert.equal(result.estimatedDefinitionTriangles, 1)
    const expected = createHash('sha256').update(bytes)
    const zero = Buffer.alloc(1024 * 1024)
    for (let remaining = length - bytes.length; remaining > 0;) {
      const count = Math.min(remaining, zero.length)
      expected.update(zero.subarray(0, count))
      remaining -= count
    }
    assert.equal(result.sha256, expected.digest('hex'))
    assert.equal(statSync(file).mtimeMs, before.mtimeMs)
    truncateSync(file, length - 4)
    assert.throws(() => inspectFile(file, { sourceBundle: true }), /length/)
    truncateSync(file, MAX_SOURCE_BUNDLE_BYTES + 1)
    assert.throws(() => inspectFile(file, { sourceBundle: true }), /inspection limits/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
