// Bounded, noninteractive pack export. No catalog, network delivery or cleanup.
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, realpathSync, writeFileSync, existsSync } from 'node:fs'
import { basename, join, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { engineContentNote, missingTextureNote, planPackCandidates } from './fab-pack-policy.mjs'
import { candidateManifest, stageProject } from './unreal-inventory.mjs'
import { inspectFile } from './inspect-glb.mjs'
import { runEngine } from './unreal-engine-run.mjs'
import { cacheIdentity, findCompletedBatch, packageFingerprint } from './unreal-batch-resume.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
function check(ok, message) { if (!ok) throw Error(message) }

// What one pass over a pack converts. "engine-textures" revisits a pack finished
// before Epic's built-in textures were allowed and converts only those models;
// "missing-textures" does the same for models that lack a picture.
export const KINDS = ['static', 'characters', 'engine-textures', 'missing-textures']
export const MAX_CLIPS = 32
const everyday = [/idle/i, /walk/i, /run/i, /sit/i, /sleep|lie|lay/i, /eat|drink/i, /jump/i]
const clipOrder = path => { const i = everyday.findIndex(word => word.test(path.split('.').pop())); return i < 0 ? everyday.length : i }

// Clips belong to a body when both refer to the same skeleton.
export function clipsBySkeleton(report) {
  const skeletons = new Set(report.assets.filter(row => row.className === 'Skeleton').map(row => row.packageName))
  const of = row => (row.dependencies ?? []).filter(path => skeletons.has(path))
  const clips = report.assets.filter(row => row.className === 'AnimSequence')
    .map(row => ({ objectPath: row.packageName + '.' + row.assetName, skeletons: of(row) }))
  const meshes = new Map(report.assets.filter(row => row.className === 'SkeletalMesh').map(row => {
    const own = new Set(of(row))
    return [row.packageName + '.' + row.assetName, clips.filter(clip => clip.skeletons.some(path => own.has(path)))
      .map(clip => clip.objectPath).sort((a, b) => clipOrder(a) - clipOrder(b) || (a < b ? -1 : 1))]
  }))
  return { meshes, clips: clips.length }
}

export function prepareBatch(inventory, ledger, source, { offset = 0, limit = 25, kind = 'static' } = {}) {
  check(Number.isSafeInteger(offset) && offset >= 0 && Number.isSafeInteger(limit) &&
    limit >= 1 && limit <= 25, 'Expected nonnegative offset and limit 1–25')
  check(KINDS.includes(kind), 'Unknown conversion kind')
  const characters = kind === 'characters'
  const report = JSON.parse(inventory.toString('utf8'))
  const candidates = candidateManifest(report).candidates
    .filter(row => row.className === (characters ? 'SkeletalMesh' : 'StaticMesh'))
    .map(row => row.objectPath).sort()
  const selected = candidates.slice(offset, offset + limit)
  check(selected.length > 0, characters ? 'No animals or characters in this window' : 'No static mesh candidates in this window')
  const decide = paths => {
    const decision = planPackCandidates(inventory, ledger, source, paths, { characters, allowMissingTextures: true })
    check(decision.status === 'eligible-private-candidate', 'Pack export held: ' + decision.status)
    check(decision.registryPilot, 'Pack-level registry pilot policy not enabled')
    return decision
  }
  const decision = decide(selected), requests = [], held = []
  const clips = characters ? clipsBySkeleton(report).meshes : null
  for (const entry of decision.plan.entries) {
    if (entry.status !== 'eligible-for-export-review') {
      held.push({ objectPath: entry.objectPath, reasons: entry.reasons })
      continue
    }
    if (kind === 'engine-textures' && (!entry.engineContent || entry.missingTextures)) continue
    if (kind === 'missing-textures' && !entry.missingTextures) continue
    const request = {
      schemaVersion: 1, inventorySha256: decision.plan.inventorySha256,
      objectPath: entry.objectPath, filename: entry.proposedFilename,
      approvalReference: 'Pack-level local registry pilot policy',
      approvalMode: 'pack-ledger-private-candidate', entitlement: decision.entitlement,
      dependencyAudit: 'registry-closure-only', engineReferences: entry.engineReferences,
      ...engineContentNote(entry), ...missingTextureNote(entry), generativeAI: 'not-authorized',
    }
    if (characters) {
      // A clip with an unapproved dependency is left out; the animal still converts.
      const all = clips.get(entry.objectPath)
      const allowed = all.length ? decide(all.slice(0, 100)).plan.entries
        .filter(clip => clip.status === 'eligible-for-export-review').map(clip => clip.objectPath) : []
      request.clips = allowed.slice(0, MAX_CLIPS)
      request.clipsLeftOut = all.length - request.clips.length
    }
    requests.push(request)
  }
  return { schemaVersion: 1, inventorySha256: decision.plan.inventorySha256,
    ...(kind === 'static' ? {} : { kind }), offset, limit, totalCandidates: candidates.length,
    nextOffset: offset + selected.length < candidates.length ? offset + selected.length : null,
    requests, held }
}

function ordinaryFile(path) {
  const stat = lstatSync(path)
  check(stat.isFile() && !stat.isSymbolicLink() && relative(path, realpathSync(path)) === '',
    'Expected ordinary file inside batch workspace')
  return path
}

export function collectBatch(folder, batch, { engineSucceeded = false } = {}) {
  const inventory = ordinaryFile(join(folder, 'inventory.json'))
  check(hash(readFileSync(inventory)) === batch.inventorySha256, 'Fresh registry differs from approved inventory')
  const results = batch.requests.map(request => {
    const marker = join(folder, request.filename + '.receipt.json')
    if (!existsSync(marker)) return { request, status: 'unconfirmed' }
    try {
      const receipt = JSON.parse(readFileSync(ordinaryFile(marker), 'utf8'))
      check(receipt.schemaVersion === 1 && receipt.objectPath === request.objectPath &&
        receipt.filename === request.filename, 'Invalid engine item receipt')
      if (receipt.status === 'failed') return { request, status: 'failed', error: String(receipt.error).slice(0, 500) }
      check(receipt.status === 'exported' && Array.isArray(receipt.warnings) &&
        receipt.warnings.every(w => typeof w === 'string'), 'Invalid export receipt')
      const metrics = inspectFile(ordinaryFile(join(folder, request.filename)), { sourceBundle: true })
      check(!request.clips || metrics.skins > 0, 'Animated model has no skeleton')
      return { request, status: 'exported-pending-validation', metrics, warnings: receipt.warnings,
        catalogApproved: false }
    } catch (error) {
      return { request, status: 'inspection-failed', error: String(error.message).slice(0, 500) }
    }
  })
  return { schemaVersion: 1, status: engineSucceeded ? 'batch-finished' : 'engine-interrupted',
    folder, inventorySha256: batch.inventorySha256, nextOffset: batch.nextOffset,
    totalCandidates: batch.totalCandidates, held: batch.held, results, catalogApproved: false }
}

export function runBatch(source, workspace, editorPath, inventoryPath, ledgerPath, options = {}, engine = runEngine) {
  const batch = prepareBatch(readFileSync(inventoryPath), JSON.parse(readFileSync(ledgerPath, 'utf8')), source, options)
  if (!batch.requests.length) return { ...batch, status: 'no-eligible-candidates', catalogApproved: false }
  const editor = realpathSync(resolve(editorPath))
  check(basename(editor).toLowerCase() === 'unrealeditor-cmd.exe' &&
    lstatSync(editor).isFile(), 'Expected installed UnrealEditor-Cmd.exe')
  const identity = cacheIdentity(source, editor, batch)
  const cached = findCompletedBatch(workspace, identity, batch, collectBatch)
  if (cached) return { ...cached, reused: true }
  const staged = stageProject(source, workspace)
  check(JSON.stringify(packageFingerprint(join(staged.folder, 'Content'))) === JSON.stringify(identity.sourceFingerprint) &&
    JSON.stringify(cacheIdentity(source, editor, batch)) === JSON.stringify(identity),
    'Source or exporter changed during staging; retain workspace')
  writeFileSync(join(staged.folder, 'batch-cache-identity.json'), JSON.stringify(identity, null, 2), { flag: 'wx' })
  const project = JSON.parse(readFileSync(staged.project, 'utf8'))
  project.Plugins.push({ Name: 'GLTFExporter', Enabled: true })
  writeFileSync(staged.project, JSON.stringify(project, null, 2))
  writeFileSync(join(staged.folder, 'batch-request.json'), JSON.stringify(batch, null, 2), { flag: 'wx' })
  const script = fileURLToPath(new URL('./unreal-export-batch.py', import.meta.url))
  console.log('Isolated batch workspace:', staged.folder, 'eligible:', batch.requests.length, 'held:', batch.held.length)
  const finished = join(staged.folder, 'batch-engine-result.json')
  const result = engine(editor, [staged.project, '-run=pythonscript', '-script=' + script,
    '-unattended', '-nop4', '-nosplash', '-nosound', '-AllowCommandletRendering'], {
    cwd: staged.folder, finished,
    env: { ...process.env, HOLODECK_UNREAL_INVENTORY_OUT: join(staged.folder, 'inventory.json') },
  })
  const final = collectBatch(staged.folder, batch, {
    engineSucceeded: !result.error && result.status === 0 &&
      existsSync(finished),
  })
  writeFileSync(join(staged.folder, 'batch-result.json'), JSON.stringify(final, null, 2), { flag: 'wx' })
  return final
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2)
    check(args.length === 5 || args.length === 7,
      'Usage: node tools/unreal-export-batch.mjs SOURCE WORKSPACE EDITOR inventory.json ledger.json [OFFSET LIMIT]')
    const result = runBatch(...args.slice(0, 5), args.length === 7 ? { offset: Number(args[5]), limit: Number(args[6]) } : {})
    console.log(JSON.stringify(result, null, 2))
    if (result.status !== 'batch-finished' || result.results.some(row => row.status !== 'exported-pending-validation')) process.exitCode = 1
  } catch (error) {
    console.error('Batch rejected:', error.message)
    process.exitCode = 1
  }
}
