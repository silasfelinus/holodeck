import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeReceipt } from './benchmark-receipt.mjs'

export const CATEGORIES = Object.freeze(['prop', 'furniture', 'character'])
export const PROFILES = Object.freeze(['mv-turbo', 'v2.1'])
export const ATTEMPTS = Object.freeze(['cold', 'warm-1', 'warm-2'])
const metrics = Object.freeze(['queueMs', 'loadMs', 'inferenceMs', 'textureMs',
  'exportMs', 'peakVramMiB', 'peakRamMiB'])
const hexDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const positiveId = value => Number.isSafeInteger(value) && value > 0 && value <= 2147483647
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function requireThat(condition, message) {
  if (!condition) throw new Error(message)
}

function exactKeys(value, keys) {
  return object(value) && Object.keys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value, key))
}

// Data-only plan for the existing ArtJob admission path, not a second queue.
// Thermal labels specify target conditions; they are not observations.
export function buildBenchmarkPlan(manifest) {
  requireThat(exactKeys(manifest, ['schemaVersion', 'suiteId', 'seed', 'references']),
    'Invalid benchmark manifest fields')
  requireThat(manifest.schemaVersion === 1, 'Unsupported benchmark manifest version')
  requireThat(typeof manifest.suiteId === 'string' &&
    /^[a-z0-9][a-z0-9_-]{0,63}$/.test(manifest.suiteId), 'Invalid suite ID')
  requireThat(Number.isSafeInteger(manifest.seed) && manifest.seed >= 0, 'Invalid seed')
  requireThat(exactKeys(manifest.references, CATEGORIES), 'Expected three matched reference categories')
  const ids = new Set()
  const digests = new Set()
  for (const category of CATEGORIES) {
    const ref = manifest.references[category]
    requireThat(exactKeys(ref, ['artImageId', 'sha256', 'rightsCleared']) &&
      positiveId(ref.artImageId) && hexDigest(ref.sha256) && ref.rightsCleared === true,
    'Invalid or not declared rights-cleared reference: ' + category)
    requireThat(!ids.has(ref.artImageId) && !digests.has(ref.sha256),
      'Each category requires a distinct reference')
    ids.add(ref.artImageId)
    digests.add(ref.sha256)
  }

  const runs = []
  for (const category of CATEGORIES) {
    const ref = manifest.references[category]
    for (const profile of PROFILES) {
      for (const attempt of ATTEMPTS) {
        const requestKey = ['holodeck', 'benchmark', manifest.suiteId,
          category, profile, attempt].join(':')
        runs.push({
          category, profile, attempt, expectedInputSha256: ref.sha256,
          submission: {
            requestKey,
            priority: 0,
            payload: {
              media: 'mesh-3d',
              mesh3d: {
                schemaVersion: 1,
                profile,
                referenceArtImageId: ref.artImageId,
                seed: manifest.seed,
              },
            },
          },
        })
      }
    }
  }
  return { schemaVersion: 1, suiteId: manifest.suiteId, runs }
}

// Receipts are supplied from real leased runs. No timing, quality, licensing
// or cold/warm measurements are inferred by the plan.
export function reconcileBenchmark(manifest, entries) {
  const plan = buildBenchmarkPlan(manifest)
  requireThat(Array.isArray(entries), 'Expected receipt entries array')
  const expected = new Map(plan.runs.map(run => [run.submission.requestKey, run]))
  const observed = new Map()
  const jobIds = new Set()
  for (const entry of entries) {
    requireThat(exactKeys(entry, ['requestKey', 'jobId', 'receipt']),
      'Invalid receipt entry')
    const run = expected.get(entry.requestKey)
    requireThat(run && !observed.has(entry.requestKey), 'Unknown or repeated request key')
    requireThat(positiveId(entry.jobId) && !jobIds.has(entry.jobId),
      'Invalid or repeated ArtJob ID')
    const receipt = entry.receipt
    requireThat(object(receipt) && receipt.schemaVersion === 1 &&
      receipt.category === run.category && receipt.attempt === run.attempt &&
      receipt.inputSha256 === run.expectedInputSha256 &&
      receipt.settings?.profile === run.profile &&
      receipt.settings?.seed === manifest.seed, 'Receipt does not match planned run')
    if (receipt.status === 'success') {
      requireThat(object(receipt.output) && hexDigest(receipt.output.sha256) &&
        Number.isSafeInteger(receipt.output.bytes) && receipt.output.bytes > 0,
      'Missing validated output digest and size')
    }
    const checked = makeReceipt(receipt, receipt.inputSha256, receipt.output)
    observed.set(entry.requestKey, { jobId: entry.jobId, receipt: checked })
    jobIds.add(entry.jobId)
  }

  let missing = false
  for (const run of plan.runs) {
    const result = observed.get(run.submission.requestKey)
    if (!result) missing = true
    else requireThat(!missing, 'Receipts must form a completed prefix of the serial plan')
  }

  const rows = plan.runs.map(run => {
    const result = observed.get(run.submission.requestKey)
    return {
      requestKey: run.submission.requestKey,
      category: run.category,
      profile: run.profile,
      attempt: run.attempt,
      jobId: result?.jobId ?? null,
      status: result?.receipt.status ?? 'pending',
      recovered: result?.receipt.recovered ?? null,
      missingMeasurements: result ?
        metrics.filter(key => result.receipt.measurements[key] === null) : [],
    }
  })
  const unresolved = rows.find(row => row.recovered === false)
  const next = plan.runs.find(run => !observed.has(run.submission.requestKey))
  return {
    schemaVersion: 1,
    suiteId: plan.suiteId,
    planned: plan.runs.length,
    observed: observed.size,
    successful: rows.filter(row => row.status === 'success').length,
    failed: rows.filter(row => row.status === 'failed').length,
    rows,
    recoveryRequired: unresolved?.requestKey ?? null,
    nextSubmission: unresolved ? null : next?.submission ?? null,
    complete: !next && !unresolved,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    requireThat(process.argv.length === 3 || process.argv.length === 4,
      'Usage: node tools/benchmark-plan.mjs MANIFEST.json [RECEIPTS.json]')
    const manifest = JSON.parse(await readFile(process.argv[2], 'utf8'))
    const result = process.argv[3] ?
      reconcileBenchmark(manifest, JSON.parse(await readFile(process.argv[3], 'utf8'))) :
      buildBenchmarkPlan(manifest)
    console.log(JSON.stringify(result, null, 2))
  } catch (error) {
    console.error('Benchmark plan rejected:', error.message)
    process.exitCode = 1
  }
}
