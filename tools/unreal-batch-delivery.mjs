// Private candidate delivery, not Blender validation or catalog admission.
import { createHash } from 'node:crypto'
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readFileSync, realpathSync, linkSync, openSync, closeSync, fsyncSync,
  rmSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve, isAbsolute, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareBatch, collectBatch } from './unreal-export-batch.mjs'
import { inspectFile } from './inspect-glb.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
function check(ok, message) { if (!ok) throw Error(message) }
function contains(parent, child) {
  const rel = relative(parent, child)
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep))
}
function directory(path) {
  const full = resolve(path), stat = lstatSync(full)
  check(stat.isDirectory() && !stat.isSymbolicLink() &&
    relative(full, realpathSync(full)) === '', 'Directory redirected')
  return full
}
function ordinary(path) {
  const stat = lstatSync(path)
  check(stat.isFile() && !stat.isSymbolicLink() &&
    relative(path, realpathSync(path)) === '', 'File redirected')
  return path
}
function json(path) {
  check(lstatSync(ordinary(path)).size <= 4 * 1024 ** 2, 'Oversized receipt')
  return JSON.parse(readFileSync(path, 'utf8'))
}
function sync(path) {
  const fd = openSync(path, 'r+')
  try { fsyncSync(fd) } finally { closeSync(fd) }
}
function publish(temp, dest) {
  sync(temp)
  try { linkSync(temp, dest) } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
}
function marker(folder, name, receipt) {
  const dest = join(folder, name)
  const scratch = mkdtempSync(join(folder, '.receipt-'))
  try {
    const temp = join(scratch, 'receipt.json')
    writeFileSync(temp, JSON.stringify(receipt, null, 2), { flag: 'wx' })
    publish(temp, dest)
    check(JSON.stringify(json(dest)) === JSON.stringify(receipt), 'Conflicting delivery receipt')
  } finally { rmSync(scratch, { recursive: true, force: true }) }
  return dest
}

export function deliverBatch(source, batchFolder, ledgerPath, deliveryRoot) {
  const vault = directory(source), folder = directory(batchFolder), root = directory(deliveryRoot)
  check(basename(folder).startsWith('unreal-inventory-'), 'Expected isolated batch workspace')
  for (const [a, b] of [[vault, root], [vault, folder], [folder, root]]) {
    check(!contains(a, b) && !contains(b, a), 'Source, workspace and delivery root must be disjoint')
  }
  const request = json(join(folder, 'batch-request.json'))
  const inventory = readFileSync(ordinary(join(folder, 'inventory.json')))
  // Re-evaluate current pack entitlement and full deterministic dependency plan.
  const expected = prepareBatch(inventory, json(resolve(ledgerPath)), vault,
    { offset: request.offset, limit: request.limit, kind: request.kind })
  check(JSON.stringify(request) === JSON.stringify(expected), 'Batch no longer matches current approved plan')
  const batch = collectBatch(folder, expected)
  const delivered = [], held = [...batch.held]
  for (const item of batch.results) {
    if (item.status !== 'exported-pending-validation') {
      held.push({ objectPath: item.request.objectPath, status: item.status })
      continue
    }
    const digest = item.metrics.sha256
    check(/^[a-f0-9]{64}$/.test(digest), 'Invalid artifact digest')
    const parent = join(root, 'unreal-candidates')
    mkdirSync(parent, { recursive: true })
    const target = join(directory(parent), digest)
    mkdirSync(target, { recursive: true })
    const dest = directory(target), model = join(dest, 'model.glb')
    const original = ordinary(join(folder, item.request.filename))
    if (!existsSync(model)) {
      const scratch = mkdtempSync(join(dest, '.copy-'))
      try {
        const temp = join(scratch, 'model.glb')
        copyFileSync(original, temp, constants.COPYFILE_EXCL)
        check(inspectFile(temp, { sourceBundle: true }).sha256 === digest, 'Copied artifact mismatch')
        publish(temp, model)
      } finally { rmSync(scratch, { recursive: true, force: true }) }
    }
    const actual = inspectFile(ordinary(model), { sourceBundle: true })
    check(JSON.stringify(actual) === JSON.stringify(item.metrics), 'Existing delivery bytes conflict')
    const provenance = { source: vault, request: item.request }
    const receipt = { schemaVersion: 1, status: 'private-candidate-delivered',
      artifact: 'model.glb', metrics: actual, provenance,
      exporterWarnings: item.warnings, warningsComplete: false,
      validationApproved: false, catalogApproved: false }
    const receiptPath = marker(dest, 'source-' + hash(JSON.stringify(provenance)) + '.json', receipt)
    delivered.push({ objectPath: item.request.objectPath, sha256: digest,
      receiptPath, modelPath: model })
  }
  // No source or workspace deletion. Persisted per-asset receipts make retry safe.
  return { schemaVersion: 1, status: 'private-candidate-delivery', delivered, held,
    nextOffset: batch.nextOffset, catalogApproved: false }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    check(process.argv.length === 6,
      'Usage: node tools/unreal-batch-delivery.mjs SOURCE BATCH_WORKSPACE LEDGER PRIVATE_DELIVERY_ROOT')
    console.log(JSON.stringify(deliverBatch(...process.argv.slice(2)), null, 2))
  } catch (error) {
    console.error('Delivery rejected:', error.message)
    process.exitCode = 1
  }
}
