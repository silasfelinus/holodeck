import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildBenchmarkPlan, reconcileBenchmark } from '../tools/benchmark-plan.mjs'
import { makeReceipt } from '../tools/benchmark-receipt.mjs'

const manifest = () => ({
  schemaVersion: 1,
  suiteId: 'synthetic-suite',
  seed: 42,
  references: {
    prop: { artImageId: 1, sha256: 'a'.repeat(64), rightsCleared: true },
    furniture: { artImageId: 2, sha256: 'b'.repeat(64), rightsCleared: true },
    character: { artImageId: 3, sha256: 'c'.repeat(64), rightsCleared: true },
  },
})

function entry(run, jobId = 1, overrides = {}) {
  const observation = {
    category: run.category, attempt: run.attempt, startedAt: '2026-12-14T00:00:00Z',
    host: 'synthetic', gpu: 'synthetic', provider: 'fixture',
    modelRevision: 'fixture-v1', checkpointSha256: 'd'.repeat(64),
    license: 'fixture', settings: { profile: run.profile, seed: 42 },
    measurements: { queueMs: 2, loadMs: null, inferenceMs: 10,
      textureMs: null, exportMs: 3, peakVramMiB: null, peakRamMiB: null },
    status: 'success', recovered: true, ...overrides,
  }
  return {
    requestKey: run.submission.requestKey, jobId,
    receipt: makeReceipt(observation, run.expectedInputSha256,
      observation.status === 'success' ? { sha256: 'e'.repeat(64), bytes: 100 } : null),
  }
}

test('plans the same 18 jobs with matched inputs, fixed seed and stable keys', () => {
  const plan = buildBenchmarkPlan(manifest())
  assert.deepEqual(plan, buildBenchmarkPlan(manifest()))
  assert.equal(plan.runs.length, 18)
  assert.equal(new Set(plan.runs.map(run => run.submission.requestKey)).size, 18)
  assert.deepEqual(plan.runs.slice(0, 3).map(run => run.attempt), ['cold', 'warm-1', 'warm-2'])
  assert.deepEqual(plan.runs.slice(0, 6).map(run => run.submission.payload.mesh3d.referenceArtImageId),
    [1, 1, 1, 1, 1, 1])
  assert.ok(plan.runs.every(run => run.submission.payload.mesh3d.seed === 42))
  assert.ok(plan.runs.every(run => !Object.hasOwn(run.submission.payload, 'workflow')))
})

test('rejects unapproved, missing, duplicate or malformed references and extra fields', () => {
  const m = manifest()
  m.references.prop.rightsCleared = false
  assert.throws(() => buildBenchmarkPlan(m), /rights-cleared/)
  const duplicate = manifest()
  duplicate.references.character.sha256 = duplicate.references.prop.sha256
  assert.throws(() => buildBenchmarkPlan(duplicate), /distinct/)
  const bad = manifest()
  delete bad.references.furniture
  assert.throws(() => buildBenchmarkPlan(bad), /three matched/)
  assert.throws(() => buildBenchmarkPlan({ ...manifest(), workflow: {} }), /fields/)
  assert.throws(() => buildBenchmarkPlan({ ...manifest(), suiteId: '../private' }), /suite ID/)
})

test('returns exactly one next request and never invents measurements', () => {
  const m = manifest()
  const plan = buildBenchmarkPlan(m)
  const initial = reconcileBenchmark(m, [])
  assert.deepEqual(initial.nextSubmission, plan.runs[0].submission)
  assert.equal(initial.observed, 0)
  const after = reconcileBenchmark(m, [entry(plan.runs[0])])
  assert.deepEqual(after.nextSubmission, plan.runs[1].submission)
  assert.equal(after.successful, 1)
  assert.equal(after.complete, false)
  assert.deepEqual(after.rows[0].missingMeasurements,
    ['loadMs', 'textureMs', 'peakVramMiB', 'peakRamMiB'])
})

test('does not advance after an unreconciled GPU outcome', () => {
  const m = manifest()
  const plan = buildBenchmarkPlan(m)
  const report = reconcileBenchmark(m, [entry(plan.runs[0], 1, {
    status: 'failed', recovered: false, failure: 'synthetic lost response',
  })])
  assert.equal(report.failed, 1)
  assert.equal(report.recoveryRequired, plan.runs[0].submission.requestKey)
  assert.equal(report.nextSubmission, null)
  assert.equal(report.complete, false)
})

test('rejects mismatched source digest, seed, profile and missing output evidence', () => {
  const m = manifest()
  const [run] = buildBenchmarkPlan(m).runs
  for (const mutate of [
    r => { r.inputSha256 = 'f'.repeat(64) },
    r => { r.settings.seed = 9 },
    r => { r.settings.profile = 'v2.1' },
    r => { r.output = {} },
  ]) {
    const e = entry(run)
    mutate(e.receipt)
    assert.throws(() => reconcileBenchmark(m, [e]), /match planned run|output digest/)
  }
})

test('rejects skipped runs, duplicate job IDs and unknown keys', () => {
  const m = manifest()
  const [first, second] = buildBenchmarkPlan(m).runs
  assert.throws(() => reconcileBenchmark(m, [entry(second)]), /completed prefix/)
  assert.throws(() => reconcileBenchmark(m, [entry(first), entry(second)]), /repeated ArtJob/)
  assert.throws(() => reconcileBenchmark(m, [entry(first), entry(first, 2)]), /repeated request/)
  assert.throws(() => reconcileBenchmark(m, [{ ...entry(first), requestKey: 'unknown' }]), /Unknown/)
})

test('reports a complete measured matrix without implying all runs succeeded', () => {
  const m = manifest()
  const plan = buildBenchmarkPlan(m)
  const entries = plan.runs.map((run, index) => entry(run, index + 1,
    index === 0 ? { status: 'failed', failure: 'synthetic OOM' } : {}))
  const report = reconcileBenchmark(m, entries)
  assert.equal(report.complete, true)
  assert.equal(report.observed, 18)
  assert.equal(report.successful, 17)
  assert.equal(report.failed, 1)
  assert.equal(report.nextSubmission, null)
})
