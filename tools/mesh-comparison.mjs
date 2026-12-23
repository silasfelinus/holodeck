import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { inspectFile } from './inspect-glb.mjs'
import { PROFILES } from './benchmark-plan.mjs'

export const ASSETS = Object.freeze([
  ['slime-mutant', 'hero', 'Original Slime City mutant, squat translucent lime jelly body, three stout arms, playful mischievous face, chunky violet organic armor, grounded broad feet'],
  ['humanoid', 'hero', 'Original friendly adult humanoid explorer, relaxed A-pose with hands separated from body, short sculpted turquoise hair, orange utility jacket, chunky boots, clean facial features'],
  ['magic-blaster', 'prop', 'Fantasy toy spell blaster, oversized rounded lavender crystal, chunky brass and teal grip, whimsical glowing runes as sculpted shapes, no realistic firearm details'],
  ['curio-cabinet', 'prop', 'Freestanding Victorian curio cabinet, carved walnut wood, arched open shelving, brass trim, empty shelves with thick stable supports'],
  ['treasure-chest', 'prop', 'Closed fantasy treasure chest, rounded lid, deep blue painted wood, chunky gold corners, oversized friendly lock, readable silhouette'],
  ['rubber-duck', 'prop', 'Classic bright yellow rubber duck toy, orange beak, simple black eyes, rounded seamless body, physically plausible floating base'],
  ['arcade-cabinet', 'hero', 'Original retro-futuristic arcade cabinet, turquoise and magenta enamel, upright screen recess, joystick and large buttons, rounded black side panels, blank marquee'],
  ['fantasy-tree', 'hero', 'Whimsical fantasy tree, thick twisting trunk, lush broad mint-green canopy in large layered clusters, roots integrated into base, subtle mushroom details'],
  ['wearable-hat', 'prop', 'Whimsical explorer hat, soft sculpted purple felt, sweeping brim, teal ribbon and one gold star pin, clean hollow underside and wearable proportions'],
  ['robot-companion', 'hero', 'Original friendly Kind Robots companion, compact rounded cream ceramic body, teal joints, expressive dark glass face with two friendly eyes, symmetric sturdy limbs'],
].map(([id, budget, subject]) => Object.freeze({
  id, budget, prompt: subject + '. Single fully visible isolated 3D asset, three-quarter front view, centered, neutral gray seamless background, even diffuse light, no floor shadows, lettering, scene, extra objects or floating decoration. Game-ready cohesive stylized materials, substantial solid forms, readable in VR.',
})))

const PROVIDERS = ['meshy', 'fal']
const SCORES = ['silhouette', 'referenceFidelity', 'backPlausibility', 'surface', 'texture', 'gameReadiness']
const METRICS = ['queueMs', 'inferenceMs', 'textureMs', 'exportMs', 'peakVramMiB', 'peakRamMiB', 'cleanupMs', 'questFrameMs']
const digest = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
const id = v => Number.isSafeInteger(v) && v > 0 && v <= 2147483647
const cents = v => Number.isSafeInteger(v) && v >= 0 && v <= 1000000
const str = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 300
const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v)
function check(condition, message) { if (!condition) throw new Error(message) }
function keys(value, allowed) {
  return obj(value) && Object.keys(value).length === allowed.length && allowed.every(k => Object.hasOwn(value, k))
}

export function buildComparison(manifest) {
  check(keys(manifest, ['schemaVersion', 'suiteId', 'seed', 'references', 'cloud', 'budgetCents']) &&
    manifest.schemaVersion === 1 && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(manifest.suiteId) &&
    typeof manifest.suiteId === 'string' && Number.isSafeInteger(manifest.seed) && manifest.seed >= 0 &&
    cents(manifest.budgetCents), 'Invalid manifest')
  check(keys(manifest.references, ASSETS.map(a => a.id)), 'Exactly ten reference assets required')
  check(obj(manifest.cloud) && Object.keys(manifest.cloud).every(p => PROVIDERS.includes(p)), 'Unknown cloud provider')
  const ids = new Set(), hashes = new Set()
  for (const asset of ASSETS) {
    const ref = manifest.references[asset.id]
    check(keys(ref, ['artImageId', 'sha256', 'rightsCleared']) && id(ref.artImageId) &&
      digest(ref.sha256) && ref.rightsCleared === true, 'Invalid reference: ' + asset.id)
    check(!ids.has(ref.artImageId) && !hashes.has(ref.sha256), 'References must be distinct')
    ids.add(ref.artImageId); hashes.add(ref.sha256)
  }
  let quotedCents = 0
  for (const config of Object.values(manifest.cloud)) {
    check(keys(config, ['model', 'maxCentsPerRun', 'quoteReference']) && str(config.model) &&
      str(config.quoteReference) && cents(config.maxCentsPerRun), 'Cloud requires model and explicit quote')
    quotedCents += config.maxCentsPerRun * ASSETS.length
  }
  check(quotedCents <= manifest.budgetCents, 'Cloud quote exceeds suite cap')
  const runs = []
  for (const asset of ASSETS) {
    const ref = manifest.references[asset.id]
    for (const profile of PROFILES) {
      const requestKey = ['holodeck', 'comparison', manifest.suiteId, asset.id, profile].join(':')
      runs.push({ requestKey, asset: asset.id, provider: 'local', model: profile,
        expectedInputSha256: ref.sha256, maxCents: 0, budget: asset.budget,
        submission: { requestKey, priority: 0, payload: { media: 'mesh-3d',
          mesh3d: { schemaVersion: 1, profile, referenceArtImageId: ref.artImageId, seed: manifest.seed } } } })
    }
  }
  for (const provider of PROVIDERS) {
    const config = manifest.cloud[provider]
    if (!config) continue
    for (const asset of ASSETS) {
      runs.push({ requestKey: ['holodeck', 'comparison', manifest.suiteId, asset.id, provider].join(':'),
        asset: asset.id, provider, model: config.model, expectedInputSha256: manifest.references[asset.id].sha256,
        maxCents: config.maxCentsPerRun, budget: asset.budget, submission: null })
    }
  }
  return { suiteId: manifest.suiteId, quotedCents, budgetCents: manifest.budgetCents, runs,
    cloudExecution: 'disabled; comparison accepts offline exports only' }
}

export async function recordComparison(manifest, key, observation, inputPath, rawPath, runtimePath, masterPath) {
  const run = buildComparison(manifest).runs.find(row => row.requestKey === key)
  check(run, 'Unknown run')
  const inputInfo = await stat(inputPath)
  check(inputInfo.isFile() && inputInfo.size > 0 && inputInfo.size <= 32 * 1024 * 1024, 'Reference size outside limits')
  const input = await readFile(inputPath)
  check(input.length > 0 && input.length <= 32 * 1024 * 1024, 'Reference size outside limits')
  const inputSha256 = createHash('sha256').update(input).digest('hex')
  check(inputSha256 === run.expectedInputSha256, 'Reference bytes mismatch')
  const receipt = { ...observation, requestKey: key, inputSha256,
    raw: rawPath ? inspectFile(rawPath, { sourceBundle: true }) : null,
    runtime: runtimePath ? inspectFile(runtimePath) : null,
    master: masterPath ? inspectFile(masterPath) : null }
  validateReceipt(run, receipt, manifest)
  return receipt
}

function validateReceipt(run, r, manifest) {
  check(obj(r) && r.inputSha256 === run.expectedInputSha256 && r.provider === run.provider &&
    r.model === run.model && str(r.modelRevision) && str(r.license) && str(r.startedAt) &&
    r.startedAt.endsWith('Z') && Number.isFinite(Date.parse(r.startedAt)) &&
    obj(r.settings) && typeof r.recovered === 'boolean' && ['success', 'failed'].includes(r.status),
    'Receipt identity or provenance mismatch')
  check(run.provider === 'local' ? id(r.jobId) && r.settings.seed === manifest.seed &&
    digest(r.checkpointSha256) && digest(r.stagedInputSha256) && r.stagedInputSha256 === r.inputSha256 :
    str(r.providerTaskId) && r.jobId === null, 'Missing matched job evidence')
  check(keys(r.measurements, METRICS) && METRICS.every(k => r.measurements[k] === null ||
    (Number.isFinite(r.measurements[k]) && r.measurements[k] >= 0)), 'Invalid measurements; unknown is null')
  check(cents(r.chargedCents) && (run.provider !== 'local' || r.chargedCents === 0), 'Invalid provider charge')
  if (run.provider !== 'local') check(str(r.billingReference), 'Missing cloud billing evidence')
  if (r.status === 'failed') {
    check(str(r.failure) && r.raw === null && r.runtime === null && !r.master && r.scores === null &&
      r.catalog === null, 'Failed run must not claim a deliverable')
    return false
  }
  function inspection(v) {
    return obj(v) && digest(v.sha256) && id(v.bytes) && id(v.estimatedDefinitionTriangles) &&
      Number.isSafeInteger(v.embeddedImages) && v.embeddedImages >= 0
  }
  check(inspection(r.raw) && (r.runtime === null || inspection(r.runtime)) && (!r.master || inspection(r.master)), 'Missing inspected GLB')
  check(r.scores === null || (keys(r.scores, SCORES) && SCORES.every(k =>
    Number.isInteger(r.scores[k]) && r.scores[k] >= 1 && r.scores[k] <= 5)), 'Invalid visual scores')
  check(r.scores === null || str(r.reviewer), 'Reviewer required for scores')
  check(r.maxTexturePixels === null || id(r.maxTexturePixels), 'Texture dimensions must be measured or null')
  check(r.catalog === null || (run.provider === 'local' && r.catalog.jobId === r.jobId &&
    digest(r.catalog.deliveryReceiptSha256) && ['private-delivery', 'approved'].includes(r.catalog.state) &&
    (r.catalog.sha256 === r.raw.sha256 || r.catalog.sha256 === r.runtime?.sha256 || r.catalog.sha256 === r.master?.sha256)), 'Catalog evidence mismatch')
  const triangles = run.budget === 'prop' ? 10000 : 30000
  return Boolean(r.runtime && r.runtime.estimatedDefinitionTriangles <= triangles &&
    r.runtime.bytes <= 5 * 1024 * 1024 && r.runtime.embeddedImages > 0 &&
    r.maxTexturePixels !== null && r.maxTexturePixels <= 2048 &&
    r.scores && SCORES.every(k => r.scores[k] >= 3) && r.scores.gameReadiness >= 4)
}

export function reconcileComparison(manifest, receipts = []) {
  const plan = buildComparison(manifest)
  check(Array.isArray(receipts), 'Expected receipts array')
  const seen = new Set(), jobs = new Set(), taskIds = new Set()
  check(receipts.length <= plan.runs.length, 'Too many receipts')
  const results = receipts.map((r, i) => {
    const run = plan.runs[i]
    check(run.requestKey === r.requestKey && !seen.has(r.requestKey), 'Receipts must be a serial prefix')
    const usable = validateReceipt(run, r, manifest)
    check(run.provider === 'local' ? !jobs.has(r.jobId) : !taskIds.has(run.provider + ':' + r.providerTaskId),
      'Duplicate provider job')
    check(i === 0 || receipts[i - 1].recovered, 'Previous attempt unresolved')
    seen.add(r.requestKey); jobs.add(r.jobId); taskIds.add(run.provider + ':' + r.providerTaskId)
    return { ...r, usable }
  })
  const chargedCents = results.reduce((sum, r) => sum + r.chargedCents, 0)
  const budgetExceeded = chargedCents > plan.budgetCents || results.some((r, i) => r.chargedCents > plan.runs[i].maxCents)
  const byModel = Object.fromEntries([...new Set(plan.runs.map(r => r.provider + ':' + r.model))].map(key => {
    const rows = results.filter(r => r.provider + ':' + r.model === key)
    const usable = rows.filter(r => r.usable).length
    const cost = rows.reduce((sum, r) => sum + r.chargedCents, 0)
    return [key, { observed: rows.length, usable, failed: rows.filter(r => r.status === 'failed').length,
      chargedCents: cost, costPerUsableCents: usable ? cost / usable : null }]
  }))
  const next = budgetExceeded || results.at(-1)?.recovered === false ? null : plan.runs[results.length] ?? null
  return { suiteId: plan.suiteId, planned: plan.runs.length, observed: results.length, chargedCents,
    byModel, budgetExceeded, complete: !budgetExceeded && results.length === plan.runs.length && results.at(-1)?.recovered === true,
    recoveryRequired: results.at(-1)?.recovered === false, next, results }
}

// Explicit local-only API request; never call Comfy directly or a paid endpoint.
export async function submitNextLocal(manifest, receipts, token, fetcher = fetch) {
  const next = reconcileComparison(manifest, receipts).next
  check(next?.provider === 'local' && next.submission, 'No eligible local request')
  check(typeof token === 'string' && token.trim() && !/[\r\n]/.test(token), 'Missing machine token')
  const response = await fetcher('https://kindrobots.org/api/art/queue/mesh-enqueue', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(next.submission),
  })
  check(response.ok, 'Mesh admission did not confirm; reconcile same key')
  const result = await response.json()
  check(result.success === true && id(result.data?.jobId) && str(result.data.status) &&
    typeof result.data.deduplicated === 'boolean', 'Uncertain admission; reconcile same key')
  return { requestKey: next.requestKey, jobId: result.data.jobId, status: result.data.status,
    deduplicated: result.data.deduplicated }
}


// Inspect only an exact local ArtJob; no approval, mutation or raw payload output.
export async function inspectLocalJob(manifest, key, jobId, token, fetcher = fetch) {
  const run = buildComparison(manifest).runs.find(r => r.requestKey === key)
  check(run?.provider === 'local' && id(jobId), 'Unknown local run or job')
  check(typeof token === 'string' && token.trim() && !/[\r\n]/.test(token), 'Missing machine token')
  const response = await fetcher('https://kindrobots.org/api/art/queue/' + jobId, {
    redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { Authorization: 'Bearer ' + token, 'Cache-Control': 'no-store' },
  })
  check(response.ok, 'Mesh job inspection failed')
  const result = await response.json()
  const job = result.data?.job
  const payload = typeof job?.payload === 'string' ? JSON.parse(job.payload) : job?.payload
  const spec = run.submission.payload.mesh3d
  check(result.success === true && job?.id === jobId && job.engine === 'COMFY' &&
    job.projectSlug === 'holodeck' && payload?.meshRequestKey === key &&
    payload.media === 'mesh-3d' && Object.keys(spec).every(k => payload.mesh3d?.[k] === spec[k]),
    'Job does not match benchmark request')
  let catalog = null
  if (job.status === 'DONE') {
    const delivery = payload.meshDelivery
    const receipt = delivery?.receipt
    const artifact = receipt?.artifact
    check(receipt?.jobId === jobId && receipt.attempt === job.attempts &&
      receipt.referenceArtImageId === spec.referenceArtImageId && receipt.status === 'private-delivery' &&
      digest(artifact?.sha256) && digest(delivery.deliveryReceiptSha256), 'Missing matching private delivery')
    const accepted = payload.meshCatalog
    catalog = { jobId, sha256: artifact.sha256, deliveryReceiptSha256: delivery.deliveryReceiptSha256,
      state: accepted?.status === 'approved' && accepted.sha256 === artifact.sha256 ? 'approved' : 'private-delivery' }
  }
  return { requestKey: key, jobId, status: job.status, attempts: job.attempts, catalog }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [action, manifestPath, ...args] = process.argv.slice(2)
    const json = async path => JSON.parse(await readFile(path, 'utf8'))
    let result
    if (action === 'prompts') result = ASSETS
    else {
      const manifest = await json(manifestPath)
      if (action === 'plan') result = buildComparison(manifest)
      else if (action === 'report') result = reconcileComparison(manifest, await json(args[0]))
      else if (action === 'submit-next') result = await submitNextLocal(manifest, await json(args[0]), process.env.KR_API_TOKEN)
      else if (action === 'status') result = await inspectLocalJob(manifest, args[0], Number(args[1]), process.env.KR_API_TOKEN)
      else if (action === 'record') result = await recordComparison(manifest, args[0], await json(args[1]), ...args.slice(2))
      else throw new Error('Expected prompts, plan, report, submit-next, status or record')
    }
    console.log(JSON.stringify(result, null, 2))
  } catch (error) {
    console.error('Comparison rejected:', error.message)
    process.exitCode = 1
  }
}
