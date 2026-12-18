// Vault-wide unattended Unreal conversion (Conductor holodeck t-089).
// One rerunnable command over every pack the vault accounting (t-087) says
// needs Unreal. Per pack: license gate from the local entitlement ledger,
// isolated registry inventory, then the merged archive-first pack windows
// until the end of the pack. Durable per-pack state; one failed pack never
// stops the others; the GPU is never taken from a busy ComfyUI/Ollama job.
// No rights inference, catalog approval, scratch deletion or source changes.
import { createHash, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { accountVault } from './vault-accounting.mjs'
import { classifyPackLicense } from './fab-pack-policy.mjs'
import { runPackWindows } from './unreal-pack-windows.mjs'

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

// Default GPU check: busy when another workload holds the card. A missing
// nvidia-smi means the check cannot run, which is reported, not ignored.
export function defaultGpuBusy(threshold = Number(process.env.HOLODECK_GPU_BUSY_PERCENT ?? 60)) {
  const result = spawnSync('nvidia-smi', ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits'],
    { encoding: 'utf8', shell: false, timeout: 15000 })
  if (result.status !== 0) return 'nvidia-smi unavailable'
  const used = Math.max(...result.stdout.trim().split(/\s+/).map(Number))
  return Number.isFinite(used) && used >= threshold ? 'GPU ' + used + '% busy (threshold ' + threshold + '%)' : null
}

export function runVault(vaultInventory, workspace, editor, ledgerPath, privateRoot,
  { maxPacks = 50, maxHours = 8, now = Date.now } = {},
  { inventory = defaultInventory, windows = runPackWindows, gpuBusy = defaultGpuBusy } = {}) {
  check(Number.isSafeInteger(maxPacks) && maxPacks >= 1 && maxPacks <= 500 &&
    Number.isFinite(maxHours) && maxHours > 0 && maxHours <= 72, 'Expected maxPacks 1–500 and maxHours 0–72')
  const work = realpathSync(resolve(workspace))
  check(lstatSync(work).isDirectory(), 'Expected workspace directory')
  const report = JSON.parse(readFileSync(vaultInventory, 'utf8'))
  const accounting = accountVault(report)
  const roots = new Map(report.roots.map(r => [r.id, r.path]))
  const ledgerBytes = readFileSync(ledgerPath)
  const ledger = JSON.parse(ledgerBytes)
  check(ledger?.schemaVersion === 1 && Array.isArray(ledger.packs), 'Invalid entitlement ledger')
  const key = path => process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path)
  const ledgerRows = new Map(ledger.packs.map(row => [key(row.sourcePath), row]))
  const deadline = now() + maxHours * 3600 * 1000
  const state = readState(work)
  state.ledgerSha256 = hash(ledgerBytes)
  let worked = 0, stop = null
  const save = () => { state.updatedAt = new Date(now()).toISOString(); writeState(work, state) }

  for (const pack of accounting.packs) {
    const record = state.packs[pack.id] ?? { pack: pack.pack, root: pack.root, status: 'pending', attempts: 0, nextOffset: 0 }
    state.packs[pack.id] = record
    record.accountingState = pack.state
    if (record.status === 'done' || record.status === 'gave-up') continue
    // Only canonical Fab packs that need Unreal are converted here. Duplicates and
    // version variants stay accounted for; portable packs go through asset intake.
    if (pack.state !== 'needs-unreal') { record.status = 'not-unreal'; record.reason = pack.state; continue }
    if (pack.root !== 'fab') {
      record.status = 'held'; record.reason = 'CinemAI project mount: needs a per-mount source before ledger-gated export'
      continue
    }
    const source = join(roots.get('fab'), pack.pack)
    const license = classifyPackLicense(ledgerRows.get(key(source)))
    if (license !== 'eligible-private-candidate') { record.status = 'held'; record.reason = license; continue }
    if (stop) continue
    if (worked >= maxPacks) { stop = 'pack-limit'; continue }
    if (now() >= deadline) { stop = 'time-limit'; continue }
    const busy = gpuBusy()
    if (busy) { stop = 'gpu-busy: ' + busy; continue }
    worked++
    record.status = 'running'; record.attempts++; record.reason = null; save()
    try {
      if (!record.inventory || !existsSync(record.inventory)) record.inventory = inventory(source, work, editor)
      save()
      for (;;) {
        const result = windows(source, work, editor, record.inventory, ledgerPath, privateRoot,
          { offset: record.nextOffset, limit: 25, maxWindows: 8 })
        record.delivered = (record.delivered ?? 0) + result.windows.reduce((n, w) => n + (w.delivered ?? 0), 0)
        record.held = (record.held ?? 0) + result.held
        if (result.status === 'stopped') throw Error(result.windows.at(-1)?.reason ?? 'pack window stopped')
        record.nextOffset = result.nextOffset
        save()
        if (result.status === 'end-of-pack') break
        if (now() >= deadline) { stop = 'time-limit'; break }
        const again = gpuBusy()
        if (again) { stop = 'gpu-busy: ' + again; break }
      }
      record.status = record.nextOffset === null ? 'done' : 'pending'
    } catch (error) {
      record.reason = String(error.message).slice(0, 500)
      record.status = record.attempts >= MAX_ATTEMPTS ? 'gave-up' : 'failed'
    }
    save()
  }
  save()
  const counts = {}
  for (const record of Object.values(state.packs)) counts[record.status] = (counts[record.status] ?? 0) + 1
  return { schemaVersion: 1, status: stop ?? 'all-eligible-packs-visited', worked, counts,
    statePath: join(work, STATE), catalogApproved: false, reclaimed: false }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2)
    check(args.length === 5 || args.length === 7,
      'Usage: node tools/unreal-vault.mjs VAULT_INVENTORY WORKSPACE EDITOR LEDGER PRIVATE_ROOT [MAX_PACKS MAX_HOURS]')
    const result = runVault(...args.slice(0, 5), args.length === 7
      ? { maxPacks: Number(args[5]), maxHours: Number(args[6]) } : {})
    console.log(JSON.stringify(result, null, 2))
  } catch (error) { console.error('Vault run rejected:', error.message); process.exitCode = 1 }
}
