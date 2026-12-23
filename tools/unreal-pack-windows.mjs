// Bounded archive-first pack orchestration. No catalog approval. Scratch is removed
// only on request, through the archive tool's verified reclaim of its own completed batch.
import { createHash } from 'node:crypto'
import { copyFileSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareBatch } from './unreal-export-batch.mjs'
import { runArchiveFirst } from './unreal-batch-reuse.mjs'
import { archiveBatch } from './unreal-batch-archive.mjs'
import { deliverBatch } from './unreal-batch-delivery.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
function check(ok, message) { if (!ok) throw Error(message) }

// A finished window with some unusable models: deliver the usable ones and keep
// the per-model errors under vault-skipped/. There is no whole-batch archive,
// because the batch is not whole. Only that one tool-made folder is removed.
export function deliverPartial(source, workspace, folder, ledger, privateRoot, { reclaim = false } = {},
  deliver = deliverBatch) {
  const work = realpathSync(resolve(workspace)), stat = lstatSync(folder)
  check(dirname(folder) === work && /^unreal-inventory-[A-Za-z0-9]+$/.test(basename(folder)) &&
    stat.isDirectory() && !stat.isSymbolicLink() && realpathSync(folder) === folder,
  'Expected exact direct child batch workspace')
  const delivered = deliver(source, folder, ledger, privateRoot).delivered.length
  const evidence = join(work, 'vault-skipped')
  mkdirSync(evidence, { recursive: true })
  const result = join(folder, 'batch-result.json'), kept = join(evidence, basename(folder) + '-batch-result.json')
  copyFileSync(result, kept)
  check(readFileSync(kept).equals(readFileSync(result)), 'Skipped-model evidence not saved')
  if (reclaim) rmSync(folder, { recursive: true, force: false })
  return { delivered, evidence: kept }
}

export function runPackWindows(source, workspace, editor, inventory, ledger, privateRoot,
  { offset = 0, limit = 25, maxWindows = 4, reclaim = false, kind = 'static' } = {},
  { run = runArchiveFirst, archive = archiveBatch, partial = deliverPartial } = {}) {
  check(Number.isSafeInteger(offset) && offset >= 0 &&
    Number.isSafeInteger(limit) && limit >= 1 && limit <= 25 &&
    Number.isSafeInteger(maxWindows) && maxWindows >= 1 && maxWindows <= 8,
  'Expected nonnegative offset, limit 1–25 and maxWindows 1–8')
  const readInputs = () => [readFileSync(inventory), readFileSync(ledger)]
  const [originalInventory, originalLedger] = readInputs()
  const identity = [hash(originalInventory), hash(originalLedger)]
  const windows = []
  let nextOffset = offset, status = 'window-limit'
  const verifyInputs = () => check(same(readInputs().map(hash), identity),
    'Inventory or entitlement ledger changed during orchestration')
  for (let step = 0; step < maxWindows && nextOffset !== null; step++) {
    const currentOffset = nextOffset
    try {
      verifyInputs()
      const plan = prepareBatch(originalInventory, JSON.parse(originalLedger), source,
        { offset: currentOffset, limit, ...(kind === 'static' ? {} : { kind }) })
      if (!plan.requests.length) {
        windows.push({ offset: currentOffset, status: 'held-only', held: plan.held })
        nextOffset = plan.nextOffset
        continue
      }
      const result = run(source, workspace, editor, inventory, ledger, privateRoot,
        { offset: currentOffset, limit, ...(kind === 'static' ? {} : { kind }) })
      verifyInputs()
      check(result.inventorySha256 === plan.inventorySha256 &&
        result.nextOffset === plan.nextOffset && result.totalCandidates === plan.totalCandidates &&
        same(result.held, plan.held), 'Window does not match current plan')
      check(['batch-finished', 'archived-batch-reused'].includes(result.status) &&
        Array.isArray(result.results) && result.results.length === plan.requests.length &&
        result.results.every((row, i) => same(row.request, plan.requests[i])),
      'Incomplete window; retain receipts and retry this offset')
      const skipped = result.results
        .filter(row => row.status !== 'exported-pending-validation' || row.catalogApproved !== false)
        .map(row => ({ objectPath: row.request.objectPath, status: row.status, error: String(row.error ?? '').slice(0, 300) }))
      const clips = kind === 'characters' ? { clips: result.results.reduce((n, row) => n + (row.metrics?.animations ?? 0), 0) } : {}
      if (skipped.length) {
        // Nothing usable points at the engine or the pack, not at one model.
        check(result.status === 'batch-finished' && skipped.length < plan.requests.length &&
          skipped.every(row => ['failed', 'inspection-failed'].includes(row.status)),
        'Incomplete window; retain receipts and retry this offset: ' + skipped[0].status + ' ' + skipped[0].error)
        const receipt = partial(source, workspace, result.folder, ledger, privateRoot, { reclaim: reclaim === true })
        verifyInputs()
        check(receipt.delivered === plan.requests.length - skipped.length, 'Partial delivery incomplete')
        windows.push({ offset: currentOffset, status: 'private-candidates-partial', evidence: receipt.evidence,
          delivered: receipt.delivered, ...clips, skipped, held: plan.held, reused: false })
        nextOffset = plan.nextOffset
        continue
      }
      const receipt = result.status === 'archived-batch-reused'
        ? { archive: result.archive, delivered: result.results.length }
        : archive(source, workspace, result.folder, editor, ledger, privateRoot, { reclaim: reclaim === true })
      verifyInputs()
      check(typeof receipt.archive === 'string' && receipt.delivered === plan.requests.length,
        'Archive receipt incomplete')
      windows.push({ offset: currentOffset, status: 'private-candidates-archived',
        archive: receipt.archive, delivered: receipt.delivered, ...clips, held: plan.held,
        reused: result.status === 'archived-batch-reused' })
      nextOffset = plan.nextOffset
    } catch (error) {
      windows.push({ offset: currentOffset, status: 'stopped', reason: String(error.message).slice(0, 500) })
      status = 'stopped'
      break
    }
  }
  if (nextOffset === null) status = 'end-of-pack'
  return { schemaVersion: 1, status, nextOffset, inventorySha256: identity[0],
    windows, held: windows.reduce((n, row) => n + (row.held?.length ?? 0), 0),
    catalogApproved: false, reclaimed: reclaim === true && windows.some(w => /^private-candidates-(archived|partial)$/.test(w.status) && !w.reused) }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2)
    check(args.length === 6 || args.length === 9,
      'Usage: node tools/unreal-pack-windows.mjs SOURCE WORKSPACE EDITOR INVENTORY LEDGER PRIVATE_ROOT [OFFSET LIMIT MAX_WINDOWS]')
    const result = runPackWindows(...args.slice(0, 6), args.length === 9
      ? { offset: Number(args[6]), limit: Number(args[7]), maxWindows: Number(args[8]) } : {})
    console.log(JSON.stringify(result, null, 2))
    if (result.status === 'stopped' || result.held || result.windows.some(w => w.skipped)) process.exitCode = 1
  } catch (error) {
    console.error('Pack rejected:', error.message)
    process.exitCode = 1
  }
}
