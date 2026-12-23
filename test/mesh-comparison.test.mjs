import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ASSETS, buildComparison, reconcileComparison, submitNextLocal, recordComparison, inspectLocalJob } from '../tools/mesh-comparison.mjs'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

function manifest() {
  return { schemaVersion: 1, suiteId: 'synthetic', seed: 42, budgetCents: 0, cloud: {},
    references: Object.fromEntries(ASSETS.map((a, i) => [a.id, {
      artImageId: i + 1, sha256: (i + 1).toString(16).padStart(64, '0'), rightsCleared: true
    }])) }
}
function receipt(run, i = 1) {
  return { requestKey: run.requestKey, inputSha256: run.expectedInputSha256, provider: run.provider,
    model: run.model, modelRevision: 'fixture-v1', checkpointSha256: 'e'.repeat(64),
    stagedInputSha256: run.expectedInputSha256, settings: { seed: 42 }, license: 'fixture',
    startedAt: '2026-12-23T00:00:00Z', jobId: i, status: 'success', recovered: true, chargedCents: 0,
    measurements: Object.fromEntries(['queueMs', 'inferenceMs', 'textureMs', 'exportMs', 'peakVramMiB',
      'peakRamMiB', 'cleanupMs', 'questFrameMs'].map(k => [k, null])),
    raw: { sha256: 'a'.repeat(64), bytes: 1024, estimatedDefinitionTriangles: 50000, embeddedImages: 1 },
    runtime: { sha256: 'b'.repeat(64), bytes: 1024, estimatedDefinitionTriangles: 9000, embeddedImages: 1 },
    scores: { silhouette: 4, referenceFidelity: 4, backPlausibility: 4, surface: 4, texture: 4, gameReadiness: 4 },
    reviewer: 'fixture', maxTexturePixels: 1024, catalog: null }
}
test('ten distinct prompts, same reference and seed across both local profiles', () => {
  const m = manifest()
  const p = buildComparison(m)
  assert.equal(ASSETS.length, 10)
  assert.equal(p.runs.length, 20)
  assert.deepEqual(p, buildComparison(m))
  assert.equal(new Set(p.runs.map(r => r.requestKey)).size, 20)
  for (let i = 0; i < 20; i += 2) {
    assert.equal(p.runs[i].expectedInputSha256, p.runs[i + 1].expectedInputSha256)
    assert.equal(p.runs[i].submission.payload.mesh3d.seed, 42)
  }
})
test('cloud is offline only, quote gated and inputs match the local lane', () => {
  const m = manifest()
  m.cloud.meshy = { model: 'fixture-model', maxCentsPerRun: 10, quoteReference: 'fixture quote' }
  assert.throws(() => buildComparison(m), /cap/)
  m.budgetCents = 100
  const p = buildComparison(m)
  assert.equal(p.runs.length, 30)
  assert.ok(p.runs.slice(20).every(r => r.submission === null))
  assert.equal(p.runs[20].expectedInputSha256, p.runs[0].expectedInputSha256)
  m.references[ASSETS[0].id].rightsCleared = false
  assert.throws(() => buildComparison(m), /reference/)
})
test('runtime budget and texture are independent of successful generation', () => {
  const m = manifest()
  const runs = buildComparison(m).runs
  const r1 = receipt(runs[0])
  const r2 = receipt(runs[1], 2)
  r2.runtime.embeddedImages = 0
  const report = reconcileComparison(m, [r1, r2])
  assert.equal(report.results[0].usable, true)
  assert.equal(report.results[1].usable, false)
  assert.equal(report.next.requestKey, runs[2].requestKey)
  r1.recovered = false
  assert.equal(reconcileComparison(m, [r1]).next, null)
  assert.throws(() => reconcileComparison(m, [r1, r2]), /unresolved/)
})
test('receipt binds staged input and catalog digest; rejects skipped or duplicate jobs', () => {
  const m = manifest()
  const [first, second] = buildComparison(m).runs
  assert.throws(() => reconcileComparison(m, [receipt(second)]), /prefix/)
  assert.throws(() => reconcileComparison(m, [receipt(first), receipt(second)]), /Duplicate/)
  const r = receipt(first)
  r.stagedInputSha256 = 'f'.repeat(64)
  assert.throws(() => reconcileComparison(m, [r]), /matched job/)
  r.stagedInputSha256 = r.inputSha256
  r.catalog = { jobId: 2, state: 'approved', sha256: r.runtime.sha256, deliveryReceiptSha256: 'c'.repeat(64) }
  assert.throws(() => reconcileComparison(m, [r]), /Catalog/)
})
test('actual cloud overrun is recorded and stops advancement', () => {
  const m = manifest()
  m.cloud.meshy = { model: 'fixture', maxCentsPerRun: 10, quoteReference: 'fixture' }
  m.budgetCents = 100
  const runs = buildComparison(m).runs
  const entries = runs.slice(0, 20).map((r, i) => receipt(r, i + 1))
  entries.push({ ...receipt(runs[20]), jobId: null, chargedCents: 11,
    billingReference: 'fixture', providerTaskId: 'fixture-task' })
  const report = reconcileComparison(m, entries)
  assert.equal(report.chargedCents, 11)
  assert.equal(report.budgetExceeded, true)
  assert.equal(report.next, null)
})
test('submission only uses existing ArtJob API with stable key, and never calls paid provider', async () => {
  const m = manifest()
  const runs = buildComparison(m).runs
  let calls = 0
  const fetcher = async (url, opts) => {
    calls++
    assert.equal(url, 'https://kindrobots.org/api/art/queue/mesh-enqueue')
    assert.equal(opts.redirect, 'error')
    assert.deepEqual(JSON.parse(opts.body), runs[0].submission)
    return { ok: true, json: async () => ({ success: true, data: { jobId: 73, status: 'PENDING', deduplicated: true } }) }
  }
  assert.equal((await submitNextLocal(m, [], 'fixture-token', fetcher)).jobId, 73)
  const completed = runs.map((r, i) => receipt(r, i + 1))
  await assert.rejects(submitNextLocal(m, completed, 'fixture-token', fetcher), /No eligible/)
  assert.equal(calls, 1)
})
test('record rejects different reference bytes before inspecting outputs', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'mesh-comparison-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'reference.png')
  await writeFile(file, 'wrong bytes')
  const m = manifest()
  const [run] = buildComparison(m).runs
  await assert.rejects(recordComparison(m, run.requestKey, {}, file), /Reference bytes mismatch/)
})

test('catalog inspection binds the actual ArtJob and delivery; never approves', async () => {
  const m = manifest()
  const [run] = buildComparison(m).runs
  const payload = { ...run.submission.payload, meshRequestKey: run.requestKey,
    meshDelivery: { deliveryReceiptSha256: 'c'.repeat(64), receipt: {
      jobId: 99, attempt: 1, referenceArtImageId: 1, status: 'private-delivery',
      artifact: { sha256: 'a'.repeat(64) } } } }
  const job = { id: 99, engine: 'COMFY', projectSlug: 'holodeck', status: 'DONE', attempts: 1, payload }
  const fetcher = async (url, options) => {
    assert.equal(url, 'https://kindrobots.org/api/art/queue/99')
    assert.equal(options.method, undefined)
    return { ok: true, json: async () => ({ success: true, data: { job } }) }
  }
  const result = await inspectLocalJob(m, run.requestKey, 99, 'fixture', fetcher)
  assert.equal(result.catalog.state, 'private-delivery')
  payload.meshCatalog = { status: 'approved', sha256: 'a'.repeat(64) }
  assert.equal((await inspectLocalJob(m, run.requestKey, 99, 'fixture', fetcher)).catalog.state, 'approved')
  payload.meshRequestKey = 'wrong'
  await assert.rejects(inspectLocalJob(m, run.requestKey, 99, 'fixture', fetcher), /does not match/)
})
