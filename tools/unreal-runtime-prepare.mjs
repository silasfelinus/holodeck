// Prepare delivered Unreal props with the existing Kind Robots Blender runtime
// tool. This is private technical validation, never catalog or visual approval.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { classifyPackLicense } from './fab-pack-policy.mjs'
import { inspectFile } from './inspect-glb.mjs'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const MAX_RUNTIME_BYTES = 16 * 1024 * 1024
function check(ok, message) { if (!ok) throw Error(message) }
function ordinary(path, directory = false) {
  path = resolve(path)
  const stat = lstatSync(path)
  check(!stat.isSymbolicLink() && (directory ? stat.isDirectory() : stat.isFile()) &&
    relative(path, realpathSync(path)) === '', 'Redirected candidate path')
  return path
}
function readJson(path) {
  const file = ordinary(path)
  check(lstatSync(file).size <= 4 * 1024 * 1024, 'Oversized receipt or ledger')
  const bytes = readFileSync(file)
  return { row: JSON.parse(bytes.toString('utf8')), sha256: hash(bytes) }
}
function samePath(a, b) {
  return typeof a === 'string' && typeof b === 'string' && relative(resolve(a), resolve(b)) === ''
}
/** What a delivery receipt says, when it is whole and belongs to these measurements; else null. */
export function receiptSource(name, row, metrics) {
  const req = row?.provenance?.request, source = row?.provenance?.source
  if (!(row?.schemaVersion === 1 && row.status === 'private-candidate-delivered' &&
    row.artifact === 'model.glb' && row.catalogApproved === false && row.validationApproved === false &&
    hash(JSON.stringify(row.provenance)) === name.slice(7, -5) &&
    JSON.stringify(row.metrics) === JSON.stringify(metrics) && typeof source === 'string' &&
    req?.approvalMode === 'pack-ledger-private-candidate' && req.generativeAI === 'not-authorized' &&
    digest(req.inventorySha256) && typeof req.entitlement?.mount === 'string' &&
    typeof req.objectPath === 'string' && req.objectPath.startsWith('/Game/' + req.entitlement.mount + '/'))) return null
  return { source, objectPath: req.objectPath, license: req.entitlement.license, mount: req.entitlement.mount,
    kind: req.entitlement.kind, reference: req.entitlement.reference }
}
/** Whether today's licence ledger still allows what the receipt was delivered under. */
export function sourceAllowed(said, ledger) {
  const matches = ledger.packs.filter(entry => samePath(entry.sourcePath, said.source))
  const entry = matches.length === 1 ? matches[0] : null
  return classifyPackLicense(entry) === 'eligible-private-candidate' && entry.registryPilot === true &&
    said.license === entry.license && said.mount === entry.mount &&
    said.kind === entry.entitlement.kind && said.reference === entry.entitlement.reference
}
export function authorizedSources(folder, metrics, ledger) {
  const result = []
  for (const name of readdirSync(folder).filter(name => /^source-[a-f0-9]{64}\.json$/.test(name)).sort()) {
    try {
      const { row, sha256 } = readJson(join(folder, name))
      const said = receiptSource(name, row, metrics)
      check(said && sourceAllowed(said, ledger), 'Candidate provenance or entitlement no longer matches')
      result.push({ receipt: name, receiptSha256: sha256, objectPath: said.objectPath, source: said.source })
    } catch { /* Another independently entitled provenance may still be valid. */ }
  }
  return result
}
export function validateRuntime(folder, sourceSha256) {
  const { row, sha256 } = readJson(join(folder, 'receipt.json'))
  const stats = row.metrics, artifact = row.artifact
  check(row.schemaVersion === 1 && row.status === 'runtime-candidate' &&
    row.approval === 'not-reviewed' && row.sourceSha256 === sourceSha256 &&
    row.triangleBudget === 10000 && stats?.schemaVersion === 1 &&
    Number.isSafeInteger(stats.triangles) && stats.triangles > 0 && stats.triangles <= 10000 &&
    Number.isSafeInteger(stats.sourceTriangles) && stats.sourceTriangles >= stats.triangles &&
    stats.sourceTriangles <= 2000000 && Number.isSafeInteger(stats.meshObjects) &&
    stats.meshObjects > 0 && stats.meshObjects <= 128 &&
    typeof stats.blenderVersion === 'string' && /^[0-9.]{1,30}$/.test(stats.blenderVersion) &&
    (stats.optimization === 'none' ? stats.sourceTriangles === stats.triangles && artifact?.sha256 === sourceSha256
      : stats.optimization === 'blender-decimate-collapse' && stats.sourceTriangles > 10000 && artifact?.sha256 !== sourceSha256) &&
    artifact?.filename === 'model.glb' && digest(artifact.sha256) &&
    Number.isSafeInteger(artifact.bytes) && artifact.bytes > 0 && artifact.bytes <= MAX_RUNTIME_BYTES,
  'Runtime receipt outside headset budget')
  const actual = inspectFile(ordinary(join(folder, 'model.glb')))
  check(actual.sha256 === artifact.sha256 && actual.bytes === artifact.bytes &&
    actual.estimatedDefinitionTriangles <= 10000 && actual.animations === 0 && actual.skins === 0,
  'Runtime bytes or static geometry mismatch')
  return { receiptSha256: sha256, artifact, triangles: stats.triangles }
}
function runSharedTool({ python, tool, blender, source, sha256, output }) {
  const result = spawnSync(python, [tool, '--source', source, '--sha256', sha256, '--blender', blender, '--output', output],
    { shell: false, windowsHide: true, encoding: 'utf8', timeout: 180000, maxBuffer: 1024 * 1024 })
  check(!result.error && result.status === 0, 'Shared runtime preparation rejected candidate')
}

export function prepareDeliveredRuntime(privateRoot, ledgerPath, config, { limit = 20, prepare = runSharedTool } = {}) {
  check(Number.isSafeInteger(limit) && limit > 0 && limit <= 500, 'Invalid candidate limit')
  const parent = ordinary(join(ordinary(privateRoot, true), 'unreal-candidates'), true)
  const ledger = () => {
    const { row } = readJson(ledgerPath)
    check(row.schemaVersion === 1 && Array.isArray(row.packs) && row.packs.length <= 10000, 'Invalid entitlement ledger')
    return row
  }
  const results = []
  let attempted = 0
  for (const id of readdirSync(parent).filter(digest).sort()) {
    try {
      const folder = ordinary(join(parent, id), true)
      const source = ordinary(join(folder, 'model.glb'))
      const metrics = inspectFile(source, { sourceBundle: true })
      check(metrics.sha256 === id, 'Original candidate digest mismatch')
      const sources = authorizedSources(folder, metrics, ledger())
      check(sources.length > 0, 'Current private entitlement missing')
      const dest = join(folder, 'runtime-v1')
      if (existsSync(dest)) {
        ordinary(dest, true)
        const runtime = validateRuntime(dest, id)
        const { row } = readJson(join(dest, 'import-review.json'))
        check(row.schemaVersion === 1 && row.catalogApproved === false && row.sourceSha256 === id &&
          row.runtimeReceiptSha256 === runtime.receiptSha256 &&
          sources.some(source => source.receiptSha256 === row.sourceReceiptSha256),
        'Runtime candidate provenance no longer valid')
        results.push({ id, status: 'ready-for-review', reused: true, ...runtime })
        continue
      }
      if (attempted >= limit) { results.push({ id, status: 'pending' }); continue }
      attempted++
      const scratch = mkdtempSync(join(folder, '.runtime-prep-'))
      try {
        const output = join(scratch, 'runtime-v1')
        prepare({ ...config, source, sha256: id, output })
        ordinary(output, true)
        const runtime = validateRuntime(output, id)
        check(inspectFile(source, { sourceBundle: true }).sha256 === id &&
          authorizedSources(folder, metrics, ledger()).some(item => item.receiptSha256 === sources[0].receiptSha256),
        'Source or entitlement changed during preparation')
        writeFileSync(join(output, 'import-review.json'), JSON.stringify({
          schemaVersion: 1, sourceSha256: id, sourceReceiptSha256: sources[0].receiptSha256,
          objectPath: sources[0].objectPath, runtimeReceiptSha256: runtime.receiptSha256,
          status: 'ready-for-visual-review', catalogApproved: false, publicDistribution: false,
        }, null, 2) + '\n', { flag: 'wx' })
        renameSync(output, dest)
        results.push({ id, status: 'ready-for-review', reused: false, ...runtime })
      } finally { rmSync(scratch, { recursive: true, force: true }) }
    } catch (error) { results.push({ id, status: 'held', reason: String(error.message).slice(0, 300) }) }
  }
  return { schemaVersion: 1, attempted, catalogApproved: false, results }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [root, ledger, python, tool, blender, limit = '20'] = process.argv.slice(2)
    check(process.argv.length === 7 || process.argv.length === 8,
      'Usage: node tools/unreal-runtime-prepare.mjs PRIVATE_ROOT LEDGER PYTHON CONDUCTOR_PREPARE_RUNTIME_MESH BLENDER [LIMIT]')
    const config = { python: ordinary(python), tool: ordinary(tool), blender: ordinary(blender) }
    check(basename(config.tool) === 'prepare_runtime_mesh.py', 'Expected existing Conductor runtime preparation tool')
    console.log(JSON.stringify(prepareDeliveredRuntime(root, ledger, config, { limit: Number(limit) }), null, 2))
  } catch (error) { console.error('Runtime preparation rejected:', error.message); process.exitCode = 1 }
}
