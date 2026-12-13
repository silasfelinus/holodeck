import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hashInput, makeReceipt } from '../tools/benchmark-receipt.mjs'

const digest = 'a'.repeat(64)
function run(overrides = {}) {
  return {
    category: 'prop', attempt: 'cold', startedAt: '2026-12-13T00:00:00Z',
    host: 'synthetic-test', gpu: 'synthetic-test', provider: 'fixture',
    modelRevision: 'fixture-v1', checkpointSha256: digest, license: 'fixture',
    settings: { seed: 7 },
    measurements: { queueMs: 10, loadMs: 20, inferenceMs: 30, textureMs: null,
      exportMs: 10, peakVramMiB: null, peakRamMiB: null },
    status: 'success', recovered: true, ...overrides,
  }
}
test('preserves explicit missing measurements and input identity', () => {
  const receipt = makeReceipt(run(), digest, { sha256: digest, bytes: 100 })
  assert.equal(receipt.measurements.peakVramMiB, null)
  assert.equal(receipt.measurements.queueMs, 10)
  assert.equal(receipt.inputSha256, digest)
  assert.equal(receipt.output.bytes, 100)
})
test('rejects missing evidence and inconsistent output', () => {
  assert.throws(() => makeReceipt(run({ measurements: {} }), digest, {}), /Missing queueMs/)
  assert.throws(() => makeReceipt(run(), digest, null), /match run status/)
  assert.throws(() => makeReceipt(run({ checkpointSha256: 'bad' }), digest, {}), /checkpoint/)
  assert.throws(() => makeReceipt(run({ attempt: 'warm' }), digest, {}), /attempt/)
})
test('records failures without inventing outputs', () => {
  const r = makeReceipt(run({ status: 'failed', failure: 'fixture OOM', recovered: false }), digest, null)
  assert.equal(r.failure, 'fixture OOM')
  assert.equal(r.output, null)
  assert.equal(r.recovered, false)
})
test('hashes actual input bytes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'holodeck-receipt-'))
  try {
    const file = join(dir, 'input')
    await writeFile(file, 'abc')
    assert.equal(await hashInput(file), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
