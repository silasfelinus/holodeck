import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { inspectFile } from './inspect-glb.mjs'

const categories = new Set(['prop', 'furniture', 'character'])
function requireThat(condition, message) {
  if (!condition) throw new Error(message)
}
function nonempty(value, name) {
  requireThat(typeof value === 'string' && value.trim().length > 0, 'Missing ' + name)
  return value.trim()
}
function finite(value, name) {
  requireThat(Number.isFinite(value) && value >= 0, 'Invalid ' + name)
  return value
}

export async function hashInput(path) {
  const digest = createHash('sha256')
  for await (const chunk of createReadStream(path)) digest.update(chunk)
  return digest.digest('hex')
}

// Measurements are supplied by the actual leased host run, never estimated.
export function makeReceipt(run, inputSha256, output) {
  requireThat(run && typeof run === 'object', 'Missing run')
  requireThat(categories.has(run.category), 'Unknown reference category')
  requireThat(['cold', 'warm-1', 'warm-2'].includes(run.attempt), 'Unknown attempt')
  requireThat(typeof inputSha256 === 'string' && /^[a-f0-9]{64}$/.test(inputSha256),
    'Invalid input digest')
  requireThat(typeof run.startedAt === 'string' &&
    /^\d{4}-\d{2}-\d{2}T.*Z$/.test(run.startedAt) &&
    Number.isFinite(Date.parse(run.startedAt)), 'Expected UTC timestamp')
  requireThat(['success', 'failed'].includes(run.status), 'Invalid run status')
  requireThat(run.status === 'success' ? Boolean(output) : !output,
    'Output receipt must match run status')
  requireThat(run.settings && typeof run.settings === 'object' &&
    !Array.isArray(run.settings), 'Missing generation settings')
  const measurements = {}
  for (const key of ['queueMs', 'loadMs', 'inferenceMs', 'textureMs',
    'exportMs', 'peakVramMiB', 'peakRamMiB']) {
    const value = run.measurements?.[key]
    // Null means not measured or not applicable, not zero.
    requireThat(value === null || typeof value === 'number', 'Missing ' + key)
    measurements[key] = value === null ? null : finite(value, key)
  }
  requireThat(typeof run.checkpointSha256 === 'string' && /^[a-f0-9]{64}$/.test(run.checkpointSha256), 'Invalid checkpoint digest')
  requireThat(typeof run.recovered === 'boolean', 'Missing recovery observation')
  return {
    schemaVersion: 1,
    category: run.category,
    attempt: run.attempt,
    startedAt: run.startedAt,
    host: nonempty(run.host, 'host'),
    gpu: nonempty(run.gpu, 'GPU'),
    provider: nonempty(run.provider, 'provider'),
    modelRevision: nonempty(run.modelRevision, 'model revision'),
    checkpointSha256: run.checkpointSha256,
    license: nonempty(run.license, 'license reference'),
    inputSha256,
    settings: run.settings,
    measurements,
    status: run.status,
    recovered: run.recovered,
    failure: run.status === 'failed' ? nonempty(run.failure, 'failure observation') : null,
    output: output ?? null,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    requireThat(process.argv.length === 4 || process.argv.length === 5,
      'Usage: node tools/benchmark-receipt.mjs RUN.json INPUT [OUTPUT.glb]')
    const run = JSON.parse(await readFile(process.argv[2], 'utf8'))
    const inputSha256 = await hashInput(process.argv[3])
    const output = process.argv[4] ? inspectFile(process.argv[4]) : null
    console.log(JSON.stringify(makeReceipt(run, inputSha256, output), null, 2))
  } catch (error) {
    console.error('Benchmark receipt rejected:', error.message)
    process.exitCode = 1
  }
}
