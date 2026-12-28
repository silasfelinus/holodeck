// Called only by the existing relay while it owns the GPU lease.
// No scheduling, automatic resubmission, catalog approval, or remote file access.
import { createHash } from 'node:crypto'
import { open, readFile, realpath, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { buildHunyuanPrompt, loadHunyuanSchema } from './hunyuan-workflow.mjs'
import { buildTrellisPrompt, loadTrellisSchema, TRELLIS_PROFILE } from './trellis-workflow.mjs'
import { inspectCandidate } from './mesh-candidate.mjs'

function requireThat(ok, message) {
  if (!ok) throw new Error(message)
}
const inColour = profile => profile === TRELLIS_PROFILE
const safeId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value)
const safePromptId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value)
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')

async function localDirectory(path) {
  requireThat(typeof path === 'string' && path.length > 0, 'Local directory required')
  const root = await realpath(path)
  requireThat(!root.startsWith('\\\\') && !root.startsWith('//') &&
    (await stat(root)).isDirectory(), 'Existing local directory required')
  return root
}

async function setup(request, config) {
  requireThat(request && safeId(request.jobId), 'Invalid unique mesh attempt ID')
  requireThat(['mv-turbo', 'v2.1', TRELLIS_PROFILE].includes(request.profile), 'Unknown mesh profile')
  requireThat(Number.isSafeInteger(request.seed) && request.seed >= 0, 'Invalid seed')
  requireThat(typeof request.reference === 'string' && request.reference.length <= 240 &&
    request.reference.split('/').every(part => /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(part)) &&
    /\.(png|jpe?g|webp)$/i.test(request.reference), 'Invalid staged reference')
  const endpoint = new URL(config.comfyUrl ?? 'http://127.0.0.1:8188')
  requireThat(endpoint.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(endpoint.hostname) &&
    !endpoint.username && !endpoint.password && endpoint.pathname === '/' &&
    !endpoint.search && !endpoint.hash, 'ComfyUI must be a loopback HTTP endpoint')
  const journalRoot = await localDirectory(config.journalRoot)
  const outputRoot = await localDirectory(config.outputRoot)
  const key = digest([request.jobId, request.profile, request.reference, request.seed])
  const marker = join(journalRoot, request.jobId + '.submitting.json')
  const receipt = join(journalRoot, request.jobId + '.prompt.json')
  const fetcher = config.fetchImpl ?? fetch
  async function api(path, body, timeout = 30_000) {
    const response = await fetcher(endpoint.origin + path, {
      method: body === undefined ? 'GET' : 'POST',
      ...(body === undefined ? {} : {
        body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
      }),
      redirect: 'error', signal: AbortSignal.timeout(timeout),
    })
    requireThat(response.ok, 'ComfyUI HTTP ' + response.status + ' on ' + path)
    return response.json()
  }
  // ComfyUI's LoadImage dropdown enumerates only top-level files. Resolve the
  // exact nested input through its local /view route and verify its bytes
  // against the relay's content-addressed filename before any prompt POST.
  async function verifyReference() {
    const parts = request.reference.split('/')
    if (parts.length !== 3 || parts[0] !== 'kr-mesh' || parts[1] !== request.jobId)
      return undefined
    const match = /^reference-([a-f0-9]{64})\.(png|jpg|webp)$/.exec(parts[2])
    if (!match) return undefined
    const query = new URLSearchParams({ filename: parts[2], subfolder: parts.slice(0, 2).join('/'), type: 'input' })
    let response
    try {
      response = await fetcher(endpoint.origin + '/view?' + query, {
        redirect: 'error', signal: AbortSignal.timeout(25_000),
      })
    } catch (error) {
      throw new Error('Staged reference request failed', { cause: error })
    }
    requireThat(response.ok && response.body, 'Staged reference unavailable in ComfyUI')
    const reader = response.body.getReader()
    const hash = createHash('sha256')
    let bytes = 0
    try {
      while (true) {
        let chunk
        try { chunk = await reader.read() }
        catch (error) { throw new Error('Staged reference request failed', { cause: error }) }
        const { done, value } = chunk
        if (done) break
        bytes += value.byteLength
        requireThat(bytes <= 32 * 1024 * 1024, 'Staged reference exceeds limit')
        hash.update(value)
      }
    } finally {
      try { await reader.cancel() } catch { /* Preserve the original read failure. */ }
      reader.releaseLock()
    }
    requireThat(bytes > 0 && hash.digest('hex') === match[1], 'Staged reference integrity mismatch')
    return request.reference
  }
  return { key, marker, receipt, outputRoot, api, verifyReference }
}

async function readOptional(file) {
  try { return JSON.parse(await readFile(file, 'utf8')) }
  catch (error) { if (error.code === 'ENOENT') return null; throw error }
}

async function createReceipt(file, value) {
  const handle = await open(file, 'wx', 0o600)
  try { await handle.writeFile(JSON.stringify(value)); await handle.sync() }
  finally { await handle.close() }
}

function assertReceipt(saved, key, request) {
  requireThat(saved && saved.schemaVersion === 1 && saved.key === key &&
    safePromptId(saved.promptId) && saved.plan?.jobId === request.jobId &&
    saved.plan?.reference === request.reference && saved.plan?.seed === request.seed &&
    saved.plan?.profile === request.profile && saved.plan?.outputNode === '11' &&
    saved.plan?.outputPrefix === 'holodeck/benchmark/' + request.jobId + '/mesh' &&
    saved.plan?.outputKind === (inColour(request.profile) ? 'textured' : 'geometry-only'), 'Invalid or mismatched mesh prompt receipt')
  return saved
}

// Submission is at-most-once per attempt ID. If the POST is accepted but its
// response is lost, the durable intent remains; an operator/lease reconciler
// must inspect Comfy queue/history rather than issue another prompt.
export async function submitMeshCandidate(request, config) {
  const ctx = await setup(request, config)
  const saved = await readOptional(ctx.receipt)
  if (saved) return assertReceipt(saved, ctx.key, request)
  requireThat(!(await readOptional(ctx.marker)), 'Mesh submission uncertain; reconcile before retry')
  // Share the pre-POST budget: a busy ComfyUI can take longer to serve the
  // reference without exceeding the relay's 90-second total child timeout.
  const started = performance.now()
  const verifiedReference = await ctx.verifyReference()
  const budget = Math.min(55_000, Math.floor(57_000 - (performance.now() - started)))
  const plan = inColour(request.profile)
    ? buildTrellisPrompt(request, await loadTrellisSchema(ctx.api, budget), { verifiedReference })
    : buildHunyuanPrompt(request, await loadHunyuanSchema(request.profile, ctx.api, budget), { verifiedReference })
  const outputDir = join(ctx.outputRoot, 'holodeck', 'benchmark', request.jobId)
  try {
    await stat(outputDir)
    throw new Error('Mesh attempt output already exists')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  // Exclusive creation serializes concurrent callers. Never delete intent on
  // network failure: that could allow duplicate inference after a lost reply.
  await createReceipt(ctx.marker, { schemaVersion: 1, key: ctx.key, jobId: request.jobId })
  const response = await ctx.api('/prompt', { prompt: plan.prompt, client_id: 'holodeck-' + request.jobId })
  requireThat(safePromptId(response?.prompt_id), 'Mesh submission uncertain; missing prompt ID')
  const { prompt, ...metadata } = plan
  const result = { schemaVersion: 1, key: ctx.key, promptId: response.prompt_id, plan: metadata }
  await createReceipt(ctx.receipt, result)
  return result
}

// One bounded history probe; caller retains/reconciles its lease while pending.
// Polling never submits a prompt or interrupts another Comfy job.
export async function pollMeshCandidate(request, config) {
  const ctx = await setup(request, config)
  const saved = assertReceipt(await readOptional(ctx.receipt), ctx.key, request)
  const history = await ctx.api('/history/' + saved.promptId)
  const entry = history?.[saved.promptId]
  if (!entry) return { status: 'pending', promptId: saved.promptId }
  const failed = entry.status?.status_str === 'error'
  if (!failed && (entry.status?.completed !== true || entry.status?.status_str !== 'success'))
    return { status: 'pending', promptId: saved.promptId }
  // Colouring comes last, so a run that fails there has already saved its plain shape.
  const kept = failed && saved.plan.shapeNode && entry.outputs?.[saved.plan.shapeNode]?.['3d']?.length === 1
  if (failed && !kept) throw new Error('ComfyUI mesh execution failed')
  const node = kept ? saved.plan.shapeNode : saved.plan.outputNode
  const plan = kept ? { ...saved.plan, outputKind: 'geometry-only',
    outputPrefix: 'holodeck/benchmark/' + request.jobId + '/shape' } : saved.plan
  const files = entry.outputs?.[node]?.['3d']
  requireThat(Array.isArray(files) && files.length === 1, 'Expected exactly one GLB from mesh output node')
  const file = files[0]
  const subfolder = typeof file?.subfolder === 'string' ? file.subfolder.replaceAll('\\', '/') : ''
  requireThat(file?.type === 'output' && subfolder === 'holodeck/benchmark/' + request.jobId &&
    typeof file.filename === 'string' && (kept ? /^shape_[0-9]+_?\.glb$/i : /^mesh_[0-9]+_?\.glb$/i).test(file.filename),
    'ComfyUI mesh output outside attempt scope')
  return inspectCandidate(plan, {
    promptId: saved.promptId, file: join(ctx.outputRoot, subfolder, file.filename),
  }, ctx.outputRoot)
}
