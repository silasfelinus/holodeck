// Vault-wide unattended Unreal conversion (Conductor holodeck t-089).
// One rerunnable command over every pack the vault accounting (t-087) says
// needs Unreal. Per pack: license gate from the local entitlement ledger,
// isolated registry inventory, then the merged archive-first pack windows
// until the end of the pack. Durable per-pack state; one failed pack never
// stops the others; the GPU is never taken from a busy ComfyUI/Ollama job.
// Scratch it made itself is reclaimed (inventory copies; verified archived batches).
// No rights inference, catalog approval or source changes.
import { createHash, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { accountVault } from './vault-accounting.mjs'
import { classifyPackLicense } from './fab-pack-policy.mjs'
import { runPackWindows } from './unreal-pack-windows.mjs'
import { clipsBySkeleton, prepareBatch } from './unreal-export-batch.mjs'
import { publishLibrary } from './unreal-library.mjs'
import { withRunLock } from './run-lock.mjs'
import { parseVaultBatchQueueRequest } from '../packages/scene-protocol/vault.ts'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
function check(ok, message) { if (!ok) throw Error(message) }
export const MAX_ATTEMPTS = 3
const STATE = 'unreal-vault-state.json'

function readState(workspace) {
  const path = join(workspace, STATE)
  if (!existsSync(path)) return { schemaVersion: 1, packs: {} }
  const state = JSON.parse(readFileSync(path, 'utf8'))
  check(state?.schemaVersion === 1 && state.packs && typeof state.packs === 'object', 'Invalid vault state file')
  return state
}
// Replace atomically so an interrupted run never leaves half a state file.
function writeState(workspace, state) {
  const path = join(workspace, STATE)
  const temp = join(workspace, '.' + STATE + '-' + randomUUID())
  writeFileSync(temp, JSON.stringify(state, null, 2) + '\n', { flag: 'wx' })
  renameSync(temp, path)
}

// The queue uses canonical inventory IDs, never client-supplied source paths.
const QUEUE = 'unreal-vault-queue'
function queueFolder(work) {
  const folder = join(work, QUEUE)
  mkdirSync(folder, { recursive: true })
  check(lstatSync(folder).isDirectory() && realpathSync(folder) === folder, 'Invalid vault queue folder')
  return folder
}
// "latest" stands for the newest vault-inventory-<id>.json the asset-intake
// scan wrote into the workspace, so commands and the tablet need no file name.
export function latestInventory(workspace) {
  const work = realpathSync(resolve(workspace))
  const found = readdirSync(work).filter(name => /^vault-inventory-[A-Za-z0-9-]+\.json$/.test(name))
    .map(name => ({ path: join(work, name), stat: lstatSync(join(work, name)) }))
    .filter(entry => entry.stat.isFile())
    .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs)
  check(found.length, 'No vault-inventory-*.json in ' + work + ' (run tools/asset-intake.mjs scan first)')
  return found[0].path
}
export function resolveInventory(inventory, workspace) {
  return inventory === 'latest' ? latestInventory(workspace) : inventory
}
function accountingFor(inventory) {
  return accountVault(JSON.parse(readFileSync(inventory, 'utf8')))
}
export function listVaultPacks(inventory, workspace) {
  inventory = resolveInventory(inventory, workspace)
  const work = realpathSync(resolve(workspace))
  const folder = queueFolder(work)
  const state = readState(work)
  const queued = new Set(readdirSync(folder).filter(name => /^[a-f0-9]{16}\.json$/.test(name)).map(name => name.slice(0, -5)))
  return accountingFor(inventory).packs.map(pack => {
    const record = state.packs[pack.id]
    return { id: pack.id, name: pack.pack, root: pack.root, accountingState: pack.state,
      queued: queued.has(pack.id), status: record?.status ?? 'pending',
      delivered: record?.delivered ?? 0, reason: record?.reason ?? null }
  })
}
// What the tablet and the "unimported" command call a pack that is not in
// Holodeck yet: anything the converter has not finished with delivered models.
export function unimportedPacks(packs, search = '') {
  const words = String(search).toLowerCase().split(/\s+/).filter(Boolean)
  return packs.filter(pack => pack.status !== 'done' &&
    words.every(word => pack.name.toLowerCase().includes(word)))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
}
// The same search over the file names inside each pack, from the scan report,
// so "sax" finds SM_Saxophone.uasset in a pack named "Musical Instruments".
// Returns pack key ("<root>:<pack>") -> first matching file name.
export function packsContaining(report, search = '') {
  const words = String(search).toLowerCase().split(/\s+/).filter(Boolean)
  const found = new Map()
  if (!words.length || !Array.isArray(report?.files)) return found
  for (const row of report.files) {
    const key = row.root + ':' + row.pack
    if (found.has(key) || typeof row.path !== 'string') continue
    const name = row.path.split(/[\\/]/).pop() ?? ''
    const lower = name.toLowerCase()
    if (words.every(word => lower.includes(word))) found.set(key, name)
  }
  return found
}
/** What the "unimported" command prints: every count, so an empty list is never ambiguous. */
export function searchVault(inventory, workspace, search = '') {
  inventory = resolveInventory(inventory, workspace)
  const report = JSON.parse(readFileSync(inventory, 'utf8'))
  const packs = listVaultPacks(inventory, workspace)
  const waiting = unimportedPacks(packs)
  const inside = packsContaining(report, search)
  const byName = new Set(unimportedPacks(packs, search).map(pack => pack.id))
  const rows = waiting.filter(pack => byName.has(pack.id) || inside.has(pack.root + ':' + pack.name))
    .map(pack => ({ ...pack, found: byName.has(pack.id) ? '' : inside.get(pack.root + ':' + pack.name) }))
  return { inventory, total: packs.length, files: Array.isArray(report.files) ? report.files.length : 0,
    imported: packs.length - waiting.length, unimported: waiting.length,
    convertible: waiting.filter(canQueuePack).length, rows }
}
export function canQueuePack(pack) {
  // Held (licence) and gave-up packs would only be skipped by the converter again.
  return pack.accountingState === 'needs-unreal' && pack.root === 'fab' && !pack.queued &&
    !['done', 'held', 'gave-up'].includes(pack.status)
}
export function packLabel(pack) {
  if (pack.status === 'done') return 'Imported: ' + pack.delivered + ' models'
  if (pack.queued && !['held', 'gave-up', 'blocked-dependencies', 'not-unreal'].includes(pack.status))
    return pack.delivered ? 'Importing: ' + pack.delivered + ' models so far' : 'Queued: imports when the PC is free'
  if (pack.status === 'held') return 'Held: ' + (pack.reason === 'held-license' ? 'no licence record in the ledger' : pack.reason ?? 'licence rule')
  if (pack.status === 'blocked-dependencies') return 'Blocked: needs Unreal engine pieces'
  if (pack.status === 'gave-up' || pack.status === 'failed') return 'Failed: ' + String(pack.reason ?? 'unknown').slice(0, 120)
  if (pack.accountingState === 'duplicate') return 'Duplicate of another pack'
  if (pack.accountingState === 'portable-ready') return 'Already portable (no Unreal step)'
  if (pack.accountingState !== 'needs-unreal') return 'Not convertible here (' + pack.accountingState + ')'
  if (pack.root !== 'fab' && !pack.delivered) return 'Held: CinemAI project content'
  return pack.delivered ? 'Partly imported: ' + pack.delivered + ' models' : 'Not imported yet'
}

// A durable, idempotent request; enqueue does not bypass license or GPU gates.
export function queueVaultPack(inventory, workspace, id, now = Date.now) {
  check(typeof id === 'string' && /^[a-f0-9]{16}$/.test(id), 'Invalid pack ID')
  inventory = resolveInventory(inventory, workspace)
  const pack = listVaultPacks(inventory, workspace).find(pack => pack.id === id)
  check(pack && pack.accountingState === 'needs-unreal' && pack.root === 'fab', 'Pack is not an eligible Unreal source')
  const folder = queueFolder(realpathSync(resolve(workspace)))
  try {
    writeFileSync(join(folder, id + '.json'), JSON.stringify({ schemaVersion: 1, id, requestedAt: new Date(now()).toISOString() }) + '\n', { flag: 'wx' })
  } catch (error) { if (error.code !== 'EEXIST') throw error }
  return { ...pack, queued: true }
}

// Snapshot eligibility before any new receipts. Already queued or finished packs
// are no-ops, including after a prior response was lost or a write failed partway.
export function queueVaultPacks(inventory, workspace, requested, now = Date.now) {
  const { packIds } = parseVaultBatchQueueRequest({ packIds: requested })
  const rows = new Map(listVaultPacks(inventory, workspace).map(pack => [pack.id, pack]))
  const packs = packIds.map(id => rows.get(id))
  if (packs.some(pack => !pack || pack.root !== 'fab' || pack.accountingState !== 'needs-unreal' ||
    (!pack.queued && pack.status !== 'done' && !canQueuePack(pack)))) return { accepted: false }

  const folder = queueFolder(realpathSync(resolve(workspace)))
  for (const pack of packs) {
    if (pack.queued || pack.status === 'done') continue
    // Never expose a partial JSON receipt or overwrite a racing request.
    // Temporary names are invisible to the converter even across a crash.
    const draft = join(folder, '.' + randomUUID() + '.tmp')
    try {
      writeFileSync(draft, JSON.stringify({ schemaVersion: 1, id: pack.id, requestedAt: new Date(now()).toISOString() }) + '\n', { flag: 'wx', flush: true })
      try { linkSync(draft, join(folder, pack.id + '.json')) }
      catch (error) { if (error.code !== 'EEXIST') throw error }
    } finally { rmSync(draft, { force: true }) }
  }
  return { accepted: true }
}

// The packs a typed name means: every word must be in the pack's name.
export function packsNamed(packs, name) {
  const words = String(name).toLowerCase().split(/\s+/).filter(Boolean)
  const named = packs.filter(pack => words.length && words.every(word => pack.pack.toLowerCase().includes(word)))
  check(named.length, 'No pack name contains "' + name + '"')
  check(named.length <= 10, named.length + ' pack names contain "' + name + '"; use a longer name')
  return named
}

// Engine-free look at a whole pack: how many static meshes the current policy
// would export and why the rest are held. Costs seconds, not an Unreal session.
export function planPack(inventoryPath, ledger, source, kind = 'static') {
  const bytes = readFileSync(inventoryPath)
  const reasons = new Map()
  let exportable = 0, held = 0, untextured = 0, offset = 0
  while (offset !== null) {
    let plan
    try { plan = prepareBatch(bytes, ledger, source, { offset, limit: 25, kind }) }
    catch (error) { reasons.set(error.message, (reasons.get(error.message) ?? 0) + 1); break }
    exportable += plan.requests.length; untextured += plan.requests.filter(row => row.missingTextures).length; held += plan.held.length
    for (const row of plan.held) for (const reason of row.reasons) reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
    offset = plan.nextOffset
  }
  const heldReasons = [...reasons].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 20)
    .map(([reason, objects]) => ({ reason: reason.slice(0, 300), objects }))
  if (kind !== 'characters') return { exportable, held, untextured, heldReasons }
  const { meshes, clips } = clipsBySkeleton(JSON.parse(bytes.toString('utf8')))
  return { exportable, held, untextured, heldReasons: meshes.size ? heldReasons : [], animals: meshes.size, clipsFound: clips }
}

// The inventory tool leaves a full package copy beside its report. Only the
// report is needed afterwards (each export window stages its own copy), so the
// report is kept under vault-inventories/ and that one tool-made folder is
// removed. Nothing else in the workspace is ever deleted here.
export function keepInventoryOnly(work, packId, inventoryPath) {
  const folder = dirname(inventoryPath)
  if (dirname(folder) !== work || !/^unreal-inventory-[A-Za-z0-9]+$/.test(basename(folder)) ||
      basename(inventoryPath) !== 'inventory.json') return inventoryPath
  const stat = lstatSync(folder)
  if (!stat.isDirectory() || stat.isSymbolicLink() || realpathSync(folder) !== folder) return inventoryPath
  const keep = join(work, 'vault-inventories')
  mkdirSync(keep, { recursive: true })
  const kept = join(keep, packId + '-inventory.json')
  if (!existsSync(kept)) copyFileSync(inventoryPath, kept)
  if (!readFileSync(kept).equals(readFileSync(inventoryPath))) return inventoryPath
  rmSync(folder, { recursive: true, force: false })
  return kept
}

// Default inventory step: the existing isolated commandlet scanner.
function defaultInventory(source, workspace, editor) {
  const script = fileURLToPath(new URL('./unreal-inventory.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [script, source, workspace, editor],
    { encoding: 'utf8', shell: false, timeout: 45 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 })
  const output = (result.stdout ?? '') + (result.stderr ?? '')
  const match = /^Metadata report: (.+)$/m.exec(result.stdout ?? '')
  check(result.status === 0 && match, 'Unreal inventory failed: ' + output.trim().split('\n').slice(-3).join(' | '))
  return match[1].trim()
}

const GPU_UNKNOWN = 'nvidia-smi unavailable'
const GPU_WAIT_MS = 2 * 60 * 1000
const pauseSync = ms => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) }

// Default GPU check: busy when another workload holds the card. A missing
// nvidia-smi means the check cannot run, which is reported, not ignored.
// One reading is not a job: the converter's own shader work, or a gap between
// two ComfyUI steps, can show a single high or low sample. The GPU counts as
// busy only when every sample across the window is at or above the threshold.
export function defaultGpuBusy(threshold = Number(process.env.HOLODECK_GPU_BUSY_PERCENT ?? 60),
  { samples = 7, pauseMs = 10000, read = readGpuPercent, pause = pauseSync } = {}) {
  let used = null
  for (let i = 0; i < samples; i++) {
    if (i) pause(pauseMs)
    used = read()
    if (used === null) return GPU_UNKNOWN
    if (used < threshold) return null
  }
  return 'GPU ' + used + '% busy for ' + Math.round((samples - 1) * pauseMs / 1000) + 's (threshold ' + threshold + '%)'
}
function readGpuPercent() {
  const result = spawnSync('nvidia-smi', ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits'],
    { encoding: 'utf8', shell: false, timeout: 15000 })
  if (result.status !== 0) return null
  const used = Math.max(...result.stdout.trim().split(/\s+/).map(Number))
  return Number.isFinite(used) ? used : null
}

// One converter per workspace, including manual and background runs.
export function withVaultRunLock(workspace, run, isAlive) {
  return withRunLock(workspace, 'unreal-vault-run.lock', 'Vault converter', run, isAlive)
}
export function runVault(vaultInventory, workspace, editor, ledgerPath, privateRoot, options = {}, steps = {}) {
  return withVaultRunLock(workspace, () => runVaultUnlocked(vaultInventory, workspace, editor, ledgerPath, privateRoot, options, steps))
}

function runVaultUnlocked(vaultInventory, workspace, editor, ledgerPath, privateRoot,
  { maxPacks = 50, maxHours = 8, now = Date.now, queuedOnly = false, waitForGpu = false, only = null, ids = null } = {},
  { inventory = defaultInventory, windows = runPackWindows, gpuBusy = defaultGpuBusy, plan = planPack,
    pause = pauseSync, progress = () => {} } = {}) {
  vaultInventory = resolveInventory(vaultInventory, workspace)
  check(Number.isSafeInteger(maxPacks) && maxPacks >= 1 && maxPacks <= 500 &&
    Number.isFinite(maxHours) && maxHours > 0 && maxHours <= 72, 'Expected maxPacks 1–500 and maxHours 0–72')
  const work = realpathSync(resolve(workspace))
  check(lstatSync(work).isDirectory(), 'Expected workspace directory')
  // The private root must be reachable before any pack is touched: an unreachable
  // share (for example an elevated shell without the SMB sign-in) is an
  // environment problem and must never use up a pack's attempts.
  const reachable = () => { try { return lstatSync(privateRoot).isDirectory() } catch { return false } }
  check(reachable(), 'Private delivery folder is not reachable from this shell: ' + privateRoot +
    ' (if this is an administrator window, use an ordinary one; network sign-ins are per window type)')
  const report = JSON.parse(readFileSync(vaultInventory, 'utf8'))
  const accounting = accountVault(report)
  let selected = queuedOnly ? new Set(listVaultPacks(vaultInventory, work).filter(pack => pack.queued).map(pack => pack.id)) : null
  if (only !== null) {
    selected = new Set(packsNamed(accounting.packs, only).map(pack => pack.id))
  }
  if (ids !== null) selected = new Set(ids)
  const roots = new Map(report.roots.map(r => [r.id, r.path]))
  const ledgerBytes = readFileSync(ledgerPath)
  const ledger = JSON.parse(ledgerBytes)
  check(ledger?.schemaVersion === 1 && Array.isArray(ledger.packs), 'Invalid entitlement ledger')
  const key = path => process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path)
  const ledgerRows = new Map(ledger.packs.map(row => [key(row.sourcePath), row]))
  // Where a pack is converted from. A folder of the CinemAI project is converted
  // only from the copy tools/vault-bring-in.mjs made of it, which its licence
  // record names; the project itself is never handed to the converter.
  const sourceOf = pack => {
    if (pack.root === 'fab') return join(roots.get('fab'), pack.pack)
    const row = ledger.packs.find(entry => entry.projectFolder && key(entry.projectFolder) === key(join(roots.get(pack.root), 'Content', pack.pack)))
    return row ? resolve(row.sourcePath) : null
  }
  // A project folder that is only partly in a Fab download still counts as its own pack.
  const convertible = pack => pack.state === 'needs-unreal' ||
    (pack.root !== 'fab' && pack.state !== 'duplicate' && sourceOf(pack) !== null)
  const deadline = now() + maxHours * 3600 * 1000
  const state = readState(work)
  state.ledgerSha256 = hash(ledgerBytes)
  let worked = 0, stop = null
  const save = () => { state.updatedAt = new Date(now()).toISOString(); writeState(work, state) }

  // A whole-vault run waits for another GPU job to finish, within its own time
  // budget, instead of ending the night on it. Queue runs return at once: the
  // watcher does their waiting. A missing nvidia-smi never clears by waiting.
  const gpuBlocked = () => {
    let busy = gpuBusy(), told = false
    while (busy && waitForGpu && busy !== GPU_UNKNOWN && now() < deadline) {
      if (!told) progress('Waiting for the GPU: ' + busy + '. Checking again every 2 minutes until the time limit.')
      told = true
      pause(Math.max(1, Math.min(GPU_WAIT_MS, deadline - now())))
      busy = gpuBusy()
    }
    if (told && !busy) progress('GPU is free; continuing.')
    return busy
  }

  // Whether this run may start more Unreal work. Sets the stop reason once.
  const mayWork = () => {
    if (stop) return false
    if (worked >= maxPacks) { stop = 'pack-limit'; return false }
    if (now() >= deadline) { stop = 'time-limit'; return false }
    const busy = gpuBlocked()
    if (busy) { stop = 'gpu-busy: ' + busy; return false }
    return true
  }
  // Convert until the pack ends or the run must stop. "job" is the pack's own
  // record, or the record of one extra pass over it.
  const convert = (pack, record, job, source, options) => {
    try {
      for (;;) {
        const result = windows(source, work, editor, record.inventory, ledgerPath, privateRoot,
          { offset: job.nextOffset, limit: 25, maxWindows: 8, reclaim: true, ...options })
        const delivered = result.windows.reduce((n, w) => n + (w.delivered ?? 0), 0)
        record.delivered = (record.delivered ?? 0) + delivered
        if (job !== record) job.delivered = (job.delivered ?? 0) + delivered
        const clips = result.windows.reduce((n, w) => n + (w.clips ?? 0), 0)
        if (clips) job.clips = (job.clips ?? 0) + clips
        const skipped = result.windows.flatMap(w => w.skipped ?? [])
        if (skipped.length) record.skipped = [...(record.skipped ?? []), ...skipped]
        // A stopped group may already have committed earlier windows. Persist
        // their cursor and evidence before reporting the failure.
        job.nextOffset = result.nextOffset
        save()
        if (result.status === 'stopped') throw Error(result.windows.at(-1)?.reason ?? 'pack window stopped')
        if (result.status === 'end-of-pack') break
        if (now() >= deadline) { stop = 'time-limit'; break }
        const again = gpuBlocked()
        if (again) { stop = 'gpu-busy: ' + again; break }
      }
      job.status = job.nextOffset === null ? 'done' : 'pending'
    } catch (error) { failed(job, error) }
  }
  const failed = (job, error) => {
    job.reason = String(error.message).slice(0, 500)
    // One pack too big for the limit must not keep the rest of the vault waiting.
    if (/Pack larger than scratch limit/.test(job.reason)) { job.attempts--; job.status = 'pending'; progress(job.reason); return }
    if (/scratch budget exceeded|Not enough space/i.test(job.reason)) { job.attempts--; job.status = 'pending'; stop = 'scratch-budget: ' + job.reason; return }
    if (!reachable()) { job.attempts--; job.status = 'pending'; stop = 'private-root-unreachable'; return }
    job.status = job.attempts >= MAX_ATTEMPTS ? 'gave-up' : 'failed'
  }
  // After a pack's unmoving models are settled: its animals and characters, and
  // models an earlier run held only because they use Epic's built-in textures.
  const extraPasses = (pack, record) => {
    if (!convertible(pack) || !sourceOf(pack) || !record.inventory || !existsSync(record.inventory)) return
    if (!['done', 'blocked-dependencies', 'gave-up'].includes(record.status)) return
    const source = sourceOf(pack)
    if (classifyPackLicense(ledgerRows.get(key(source))) !== 'eligible-private-candidate') return
    const revisit = record.status === 'done' && record.held > 0
    const kinds = ['characters', ...(revisit && !record.engineContentPolicy ? ['engine-textures'] : []),
      ...(revisit && !record.missingTexturePolicy ? ['missing-textures'] : [])]
    for (const kind of kinds) {
      const passes = record.passes ??= {}
      const pass = passes[kind] ??= { status: 'pending', attempts: 0, nextOffset: 0, delivered: 0 }
      if (['done', 'gave-up'].includes(pass.status)) continue
      Object.assign(pass, plan(record.inventory, ledger, source, kind))
      if (kind === 'characters' && pass.animals && record.exportable === 0 && !record.held)
        record.reason = 'animated only: ' + pass.animals + ' animals or characters, ' + pass.clipsFound + ' clips'
      if (pass.exportable === 0) { pass.status = pass.held ? 'held' : 'nothing-to-convert'; continue }
      if (pass.status !== 'failed') pass.status = 'pending'
      if (!mayWork()) continue
      worked++
      progress('Converting ' + pack.pack + (kind === 'characters' ? ': ' + pass.exportable + ' animals or characters'
        : ': ' + pass.exportable + (kind === 'missing-textures' ? ' models that lack a texture' : ' models that use built-in textures')))
      pass.status = 'running'; pass.attempts++; pass.reason = null; save()
      convert(pack, record, pass, source, { kind, ...(kind === 'characters' ? { limit: 5 } : {}) })
      progress(pack.pack + ': ' + pass.status + ', ' + pass.delivered + ' delivered' +
        (pass.clips ? ' with ' + pass.clips + ' clips' : '') + (pass.status === 'done' || !pass.reason ? '' : ' (' + pass.reason.slice(0, 200) + ')'))
      if (pass.status === 'done' && kind === 'characters' && pass.delivered && record.status === 'blocked-dependencies' &&
          record.exportable === 0 && !record.held) { record.status = 'done'; record.reason = null; record.engineContentPolicy = record.missingTexturePolicy = true }
      save()
    }
  }

  const staticPass = (pack, record) => {
    record.accountingState = pack.state
    if (record.status === 'done' && !record.delivered) record.status = 'pending'
    // Forgive attempts lost to an unreachable delivery folder in earlier runs.
    if (['failed', 'gave-up'].includes(record.status) && /^ENOENT\b.*lstat/.test(record.reason ?? '') &&
        String(record.reason).includes(privateRoot)) { record.status = 'pending'; record.attempts = 0 }
    if (['failed', 'gave-up'].includes(record.status) && /scratch budget exceeded/i.test(record.reason ?? '')) { record.status = 'pending'; record.attempts = 0 }
    // Once only: attempts spent before one bad model stopped blocking its batch.
    if (['failed', 'gave-up'].includes(record.status) && !record.partialRetry &&
        record.reason === 'Incomplete window; retain receipts and retry this offset') {
      record.status = 'pending'; record.attempts = 0; record.partialRetry = true
    }
    if (record.status === 'done' || record.status === 'gave-up') return
    // Only canonical packs that need Unreal are converted here. Duplicates and
    // version variants stay accounted for; portable packs go through asset intake.
    if (!convertible(pack)) { record.status = 'not-unreal'; record.reason = pack.state; return }
    if (!sourceOf(pack)) {
      record.status = 'held'; record.reason = 'CinemAI project content: copy it out first with tools/vault-bring-in.mjs --from-project ' + pack.pack
      return
    }
    const source = sourceOf(pack)
    const license = classifyPackLicense(ledgerRows.get(key(source)))
    if (license !== 'eligible-private-candidate') { record.status = 'held'; record.reason = license; return }
    // A pack already inventoried is re-planned without the engine, so a policy
    // change unblocks it on the next run and a still-blocked pack costs nothing.
    if (record.inventory && existsSync(record.inventory)) {
      record.inventory = keepInventoryOnly(work, pack.id, record.inventory)
      Object.assign(record, plan(record.inventory, ledger, source))
      if (record.exportable === 0) {
        record.status = 'blocked-dependencies'
        record.reason = record.heldReasons[0]?.reason ?? 'no static mesh candidates'
        return
      }
      if (record.status === 'blocked-dependencies') { record.status = 'pending'; record.nextOffset = 0; record.engineContentPolicy = record.missingTexturePolicy = true }
    }
    if (!mayWork()) return
    worked++
    progress('Converting ' + pack.pack + (record.exportable ? ' (' + record.exportable + ' models)' : ''))
    record.status = 'running'; record.attempts++; record.reason = null
    // From the start of the pack, so its built-in-texture models are included.
    if (record.nextOffset === 0 && !record.delivered) record.engineContentPolicy = record.missingTexturePolicy = true
    save()
    try {
      if (!record.inventory || !existsSync(record.inventory)) {
        record.inventory = keepInventoryOnly(work, pack.id, inventory(source, work, editor))
        Object.assign(record, plan(record.inventory, ledger, source))
        save()
        if (record.exportable === 0) {
          record.status = 'blocked-dependencies'
          record.reason = record.heldReasons[0]?.reason ?? 'no static mesh candidates'
          save(); return
        }
      }
    } catch (error) { failed(record, error); save(); return }
    convert(pack, record, record, source, {})
    if (['done', 'pending'].includes(record.status)) progress(pack.pack + ': ' + record.status + ', ' + (record.delivered ?? 0) + ' models delivered' +
      (record.skipped?.length ? ', ' + record.skipped.length + ' skipped' : ''))
    save()
  }

  for (const pack of accounting.packs) {
    if (selected && !selected.has(pack.id)) continue
    const record = state.packs[pack.id] ?? { pack: pack.pack, root: pack.root, status: 'pending', attempts: 0, nextOffset: 0 }
    state.packs[pack.id] = record
    staticPass(pack, record)
    extraPasses(pack, record)
  }
  save()
  const counts = {}
  for (const record of Object.values(state.packs)) counts[record.status] = (counts[record.status] ?? 0) + 1
  return { schemaVersion: 1, status: stop ?? 'all-eligible-packs-visited', worked, counts,
    statePath: join(work, STATE), catalogApproved: false }
}

// The local host process owns the configured paths. No new listener, queue,
// or per-pack shell invocation is needed. PM2 can supervise this single process.
// After a run that converted something (and once at start), the delivered
// models are copied into the admin-only 3D library (tools/unreal-library.mjs).
// That step never runs before the operator has delivered anything.
function defaultPublish(ledger, privateRoot) {
  if (!existsSync(join(privateRoot, 'unreal-candidates'))) return null
  const { models, packs, copied, heavy, withdrawn, doubles, failed } = publishLibrary(privateRoot, ledger)
  return { models, packs, copied, heavy, withdrawn, doubles, failed: failed.length }
}
export async function watchVault(args, options = {},
  { run = runVault, sleep = delay, report = console.log, signal, publish = defaultPublish } = {}) {
  const { pollMs = 60_000, maxPacks = 1, maxHours = 2 } = options
  check(Number.isSafeInteger(pollMs) && pollMs >= 1000 && pollMs <= 60 * 60 * 1000, 'Invalid queue poll interval')
  let prior = '', first = true
  while (!signal?.aborted) {
    let result
    try {
      const work = realpathSync(resolve(args[1]))
      const state = readState(work)
      const queued = readdirSync(queueFolder(work)).filter(name => /^[a-f0-9]{16}\.json$/.test(name))
      const pending = queued.some(name => {
        const record = state.packs[name.slice(0, -5)]
        return !['done', 'gave-up', 'not-unreal'].includes(record?.status) ||
          ['pending', 'running', 'failed'].includes(record.passes?.characters?.status)
      })
      result = pending ? run(...args, { maxPacks, maxHours, queuedOnly: true }) : { status: 'idle', worked: 0 }
    } catch (error) {
      // SMB unavailable, GPU busy and other transient prerequisites wait rather
      // than turning a host outage into a restart loop or per-pack failure.
      result = { status: 'waiting', reason: String(error.message).slice(0, 500), worked: 0 }
    }
    if (first || result.worked) {
      try { const library = publish(args[3], args[4]); if (library) result.library = library }
      catch (error) { result.library = { error: String(error.message).slice(0, 300) } }
    }
    first = false
    const summary = JSON.stringify({ status: result.status, reason: result.reason, counts: result.counts })
    if (summary !== prior || result.worked) report(JSON.stringify(result))
    prior = summary
    if (!signal?.aborted) {
      try { await sleep(pollMs, undefined, { signal }) }
      catch (error) { if (!signal?.aborted) throw error }
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2)
    if (args[0] === 'list' && args.length === 3) {
      console.log(JSON.stringify(listVaultPacks(args[1], args[2]), null, 2))
      process.exit(0)
    }
    // Packs on this PC that are not in Holodeck yet, optionally matching a search.
    if (args[0] === 'unimported' && (args.length === 2 || args.length === 3)) {
      const found = searchVault('latest', args[1], args[2])
      console.log('Inventory: ' + found.inventory)
      console.log(found.total + ' packs and ' + found.files + ' files in this scan: ' + found.imported + ' imported, ' +
        found.unimported + ' not imported (' + found.convertible + ' can be queued for import)')
      if (!found.total) console.log('The scan found no packs. Rerun tools/asset-intake.mjs scan with your Fab folder (see docs/unreal-import.md).')
      if (found.rows.length) console.table(found.rows.map(row => ({ pack: row.name.slice(0, 50), ...(args[2] ? { 'found inside': (row.found ?? '').slice(0, 40) } : {}),
        state: packLabel(row).slice(0, 50), id: row.id })))
      if (args[2]) console.log(found.rows.length + ' not imported matching "' + args[2] + '" in a pack name or a file name inside a pack' +
        (found.rows.length ? '.' : '. Run it without a word to see all ' + found.unimported + '.'))
      if (found.rows.length) console.log('Queue one with: node tools/unreal-vault.mjs queue latest ' + args[1] + ' PACK_ID')
      process.exit(0)
    }
    if (args[0] === 'queue' && args.length === 4) {
      console.log(JSON.stringify(queueVaultPack(args[1], args[2], args[3]), null, 2))
      process.exit(0)
    }
    if (args[0] === 'queue-batch' && args.length >= 4) {
      console.log(JSON.stringify(queueVaultPacks(args[1], args[2], args.slice(3))))
      process.exit(0)
    }
    if (args[0] === 'watch') process.env.HOLODECK_SCRATCH_MAX_GIB ??= '40'
    if (args[0] === 'watch' && (args.length === 6 || args.length === 8)) {
      const controller = new AbortController()
      process.once('SIGINT', () => controller.abort())
      process.once('SIGTERM', () => controller.abort())
      await watchVault(args.slice(1, 6), args.length === 8
        ? { maxPacks: Number(args[6]), maxHours: Number(args[7]) } : {}, { signal: controller.signal })
      process.exit(0)
    }
    // "pack NAME ..." converts only packs whose name contains NAME.
    let only = null
    if (args[0] === 'pack') { check(args.length >= 2 && args[1].trim(), 'Expected a pack name'); only = args[1]; args.splice(0, 2) }
    const queuedOnly = args[0] === 'queued'
    if (queuedOnly) args.shift()
    if (args[0] === 'report' && args.length === 2) {
      const packs = Object.values(readState(realpathSync(resolve(args[1]))).packs)
      const counts = {}, reasons = new Map()
      for (const record of packs) {
        counts[record.status] = (counts[record.status] ?? 0) + 1
        for (const row of [...record.heldReasons ?? [], ...record.passes?.characters?.heldReasons ?? []]) {
          const entry = reasons.get(row.reason) ?? { objects: 0, packs: 0 }
          entry.objects += row.objects; entry.packs++; reasons.set(row.reason, entry)
        }
      }
      console.log(JSON.stringify(counts, null, 2))
      console.table(packs.filter(r => r.inventory).map(r => ({ status: r.status, pack: r.pack.slice(0, 50),
        exportable: r.exportable ?? '', held: r.held ?? '', delivered: r.delivered ?? 0, skipped: r.skipped?.length ?? 0,
        'lacks texture': (r.untextured ?? 0) + Object.values(r.passes ?? {}).reduce((n, p) => n + (p.untextured ?? 0), 0) || '',
        animals: r.passes?.characters?.exportable || '', 'animals in': r.passes?.characters?.delivered || '', clips: r.passes?.characters?.clips || '',
        reason: r.status === 'failed' || r.status === 'gave-up' || /^animated only/.test(r.reason ?? '') ? String(r.reason ?? '').slice(0, 160) : '' })))
      const waiting = packs.flatMap(r => Object.entries(r.passes ?? {}).filter(([, p]) => !['done', 'nothing-to-convert'].includes(p.status))
        .map(([kind, p]) => ({ pack: r.pack.slice(0, 40), pass: kind, status: p.status, models: p.exportable, held: p.held,
          reason: String(p.reason ?? p.heldReasons?.[0]?.reason ?? '').slice(0, 120) })))
      if (waiting.length) console.table(waiting)
      const skipped = packs.flatMap(r => (r.skipped ?? []).map(s => ({ pack: r.pack.slice(0, 40),
        model: s.objectPath.split('.').pop().slice(0, 50), error: s.error.slice(0, 100) })))
      if (skipped.length) console.table(skipped.slice(0, 60))
      console.table([...reasons].sort((a, b) => b[1].objects - a[1].objects).slice(0, 40)
        .map(([reason, n]) => ({ objects: n.objects, packs: n.packs, reason })))
      process.exit(0)
    }
    check(args.length === 5 || args.length === 7,
      'Usage: node tools/unreal-vault.mjs [queued|watch|pack NAME] VAULT_INVENTORY WORKSPACE EDITOR LEDGER PRIVATE_ROOT [MAX_PACKS MAX_HOURS] | list VAULT_INVENTORY WORKSPACE | unimported WORKSPACE [SEARCH] | queue VAULT_INVENTORY WORKSPACE PACK_ID | report WORKSPACE  (VAULT_INVENTORY may be "latest")')
    // Same limit as tools/vault-bring-in.mjs; 30 GiB always stays free on the drive.
    process.env.HOLODECK_SCRATCH_MAX_GIB ??= '40'
    const result = runVault(...args.slice(0, 5), args.length === 7
      ? { maxPacks: Number(args[5]), maxHours: Number(args[6]), queuedOnly, only, waitForGpu: !queuedOnly } : { queuedOnly, only, waitForGpu: !queuedOnly },
    { progress: line => console.error(new Date().toLocaleTimeString() + '  ' + line) })
    console.log(JSON.stringify(result, null, 2))
  } catch (error) { console.error('Vault run rejected:', error.message); process.exitCode = 1 }
}


