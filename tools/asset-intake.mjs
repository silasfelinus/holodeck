// Private asset-vault inventory and resumable GLB intake. No engine or AI execution.
import { createHash, randomUUID } from 'node:crypto'
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync, linkSync, mkdtempSync, rmSync } from 'node:fs'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inspectFile } from './inspect-glb.mjs'
import { printAccounting, writeAccounting } from './vault-accounting.mjs'

const formats = new Map(Object.entries({
  '.glb': 'portable-glb', '.gltf': 'portable-gltf', '.fbx': 'blender-candidate',
  '.obj': 'blender-candidate', '.blend': 'blender-candidate', '.usd': 'blender-candidate',
  '.usdz': 'blender-candidate', '.dae': 'blender-candidate',
  '.uasset': 'unreal-package', '.umap': 'unreal-level', '.ubulk': 'unreal-sidecar',
  '.uexp': 'unreal-sidecar', '.uptnl': 'unreal-sidecar', '.uproject': 'unreal-project',
  '.zip': 'archive', '.7z': 'archive', '.rar': 'archive',
  '.png': 'texture', '.jpg': 'texture', '.jpeg': 'texture', '.tga': 'texture',
  '.exr': 'texture', '.dds': 'texture', '.webp': 'texture', '.tif': 'texture',
}))
const excluded = new Set(['binaries', 'intermediate', 'saved', 'deriveddatacache', '.git', 'node_modules'])
const hash = value => createHash('sha256').update(value).digest('hex')
function check(ok, message) { if (!ok) throw Error(message) }
function inside(a, b) {
  const rel = relative(a, b)
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep))
}
function samePath(a, b) { return relative(a, b) === '' }
function directory(path) {
  const abs = resolve(path)
  const stat = lstatSync(abs)
  check(stat.isDirectory() && !stat.isSymbolicLink() && samePath(realpathSync(abs), abs),
    'Expected ordinary directory: ' + abs)
  return realpathSync(abs)
}
function atomicNew(path, value) {
  const scratch = mkdtempSync(join(dirname(path), '.intake-'))
  const temp = join(scratch, 'receipt.json')
  try {
    writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' })
    try { linkSync(temp, path) } catch (error) { if (error.code !== 'EEXIST') throw error }
  } finally { rmSync(scratch, { recursive: true, force: true }) }
  return readMarker(path)
}
function readMarker(path) {
  const stat = lstatSync(path)
  check(stat.isFile() && !stat.isSymbolicLink() && stat.size <= 128 * 1024 &&
    samePath(realpathSync(path), path), 'Invalid local intake receipt')
  return JSON.parse(readFileSync(path, 'utf8'))
}
function statKey(file, stat) {
  return hash(JSON.stringify([file, stat.size, stat.mtimeMs, stat.ctimeMs]))
}

export function scanVault(fab, project, workspace, { limit = 25 } = {}) {
  check(Number.isInteger(limit) && limit >= 0 && limit <= 250, 'Inspection limit must be 0–250')
  const roots = [{ id: 'fab', path: directory(fab) }, { id: 'cinemai', path: directory(project) }]
  const work = directory(workspace)
  check(!inside(roots[0].path, roots[1].path) && !inside(roots[1].path, roots[0].path),
    'Vault roots must be disjoint')
  for (const root of roots) check(!inside(root.path, work) && !inside(work, root.path),
    'Workspace must be separate from both vaults')
  const receiptsPath = join(work, 'intake-receipts')
  mkdirSync(receiptsPath, { recursive: true })
  const receipts = directory(receiptsPath)
  const rows = [], skipped = [], packs = new Map(), seen = new Map()
  let inspected = 0
  function walk(root, folder) {
    for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(folder, entry.name)
      const stat = lstatSync(path)
      const rel = relative(root.path, path).split(sep).join('/')
      if (stat.isSymbolicLink() || !samePath(realpathSync(path), path)) {
        skipped.push({ root: root.id, path: rel, reason: 'link-or-redirect' }); continue
      }
      if (stat.isDirectory()) {
        if (!excluded.has(entry.name.toLowerCase())) walk(root, path)
        continue
      }
      if (!stat.isFile()) continue
      const format = formats.get(extname(entry.name).toLowerCase())
      if (!format) continue
      const parts = rel.split('/')
      const pack = root.id === 'cinemai' && parts[0].toLowerCase() === 'content'
        ? parts[1] ?? '(root)' : parts.length > 1 ? parts[0] : '(root)'
      const key = root.id + ':' + pack
      const group = packs.get(key) ?? { root: root.id, pack, files: 0, bytes: 0, formats: {} }
      group.files++; group.bytes += stat.size
      group.formats[format] = (group.formats[format] ?? 0) + 1
      packs.set(key, group)
      const row = { root: root.id, path: rel, pack, format, bytes: stat.size,
        license: 'unreviewed', catalogApproved: false }
      if (format === 'portable-glb') {
        const marker = join(receipts, statKey(path, stat) + '.json')
        let receipt
        if (existsSync(marker)) {
          receipt = readMarker(marker)
          check(receipt.schemaVersion === 1 && receipt.key === statKey(path, stat), 'Invalid cached inspection')
        } else if (inspected < limit) {
          inspected++
          try {
            const metrics = inspectFile(path, { sourceBundle: true })
            const after = lstatSync(path)
            check(statKey(path, after) === statKey(path, stat), 'Source changed during inspection')
            receipt = { schemaVersion: 1, key: statKey(path, stat), status: 'inspected', metrics }
          } catch (error) {
            receipt = { schemaVersion: 1, key: statKey(path, stat), status: 'rejected', reason: String(error.message).slice(0, 500) }
          }
          receipt = atomicNew(marker, receipt)
        }
        row.inspection = receipt ?? { status: 'pending' }
        if (receipt?.status === 'inspected') {
          const digest = receipt.metrics.sha256
          row.duplicateOf = seen.get(digest) ?? null
          if (!row.duplicateOf) seen.set(digest, root.id + ':' + rel)
        }
      }
      rows.push(row)
    }
  }
  for (const root of roots) walk(root, root.path)
  const report = { schemaVersion: 1, status: 'inventory-only', roots, packs: [...packs.values()],
    files: rows, skipped, counts: { files: rows.length, packs: packs.size,
      newGlbInspections: inspected, uniqueInspectedGlbs: seen.size,
      pendingGlbs: rows.filter(r => r.inspection?.status === 'pending').length,
      rejectedGlbs: rows.filter(r => r.inspection?.status === 'rejected').length } }
  const output = join(work, 'vault-inventory-' + randomUUID() + '.json')
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
  return { output, report }
}

// Explicit per-file local rights review, bound to inspected digest. Never grants
// rights, optimizes, publishes or registers a runtime asset. Copy to quarantine.
export function stageReviewedGlb(inventoryPath, reviewPath, workspace) {
  const report = JSON.parse(readFileSync(inventoryPath, 'utf8'))
  const review = JSON.parse(readFileSync(reviewPath, 'utf8'))
  return stageReviewedGlbReport(report, review, workspace)
}

// Same bounded intake for trusted in-process producers; no automatic rights inference.
export function stageReviewedGlbReport(report, review, workspace) {
  const work = directory(workspace)
  check(report.schemaVersion === 1 && Array.isArray(report.roots) && Array.isArray(report.files) &&
    review.schemaVersion === 1 && Array.isArray(review.assets) && review.assets.length > 0 &&
    review.assets.length <= 25, 'Expected inventory and 1–25 reviewed assets')
  const roots = new Map(report.roots.map(r => [r.id, directory(r.path)]))
  for (const root of roots.values()) check(!inside(root, work) && !inside(work, root), 'Workspace overlaps vault')
  const prepared = [], seen = new Set()
  for (const item of review.assets) {
    check(typeof item.sha256 === 'string' && /^[a-f0-9]{64}$/.test(item.sha256) &&
      typeof item.evidence === 'string' && item.evidence.trim() && item.evidence.length <= 1000 &&
      item.conversion === 'allowed' && item.privateBrowserDelivery === 'allowed',
      'Explicit acquired rights review required')
    const row = report.files.find(r => r.root === item.root && r.path === item.path)
    check(row?.format === 'portable-glb' && row.inspection?.status === 'inspected' &&
      row.inspection.metrics.sha256 === item.sha256, 'Review must match inspected source')
    const root = roots.get(item.root)
    check(root && typeof item.path === 'string' && !isAbsolute(item.path), 'Invalid source locator')
    const source = resolve(root, item.path)
    check(inside(root, source) && samePath(realpathSync(source), source) &&
      lstatSync(source).isFile() && !lstatSync(source).isSymbolicLink(), 'Source redirected')
    const metrics = inspectFile(source, { sourceBundle: true })
    check(metrics.sha256 === item.sha256, 'Reviewed source bytes changed')
    check(!seen.has(item.sha256), 'Duplicate reviewed content in batch')
    seen.add(item.sha256)
    prepared.push({ item, source, metrics })
  }
  const quarantinePath = join(work, 'portable-candidates')
  mkdirSync(quarantinePath, { recursive: true })
  const quarantine = directory(quarantinePath)
  const results = []
  for (const { item, source, metrics } of prepared) {
    const targetPath = join(quarantine, item.sha256)
    mkdirSync(targetPath, { recursive: true })
    const target = directory(targetPath)
    const model = join(target, 'model.glb')
    if (!existsSync(model)) {
      const scratch = mkdtempSync(join(target, '.copy-'))
      const temp = join(scratch, 'model.glb')
      try {
        copyFileSync(source, temp, constants.COPYFILE_EXCL)
        check(inspectFile(temp, { sourceBundle: true }).sha256 === item.sha256, 'Copy digest mismatch')
        try { linkSync(temp, model) } catch (error) { if (error.code !== 'EEXIST') throw error }
      } finally { rmSync(scratch, { recursive: true, force: true }) }
    }
    check(lstatSync(model).isFile() && !lstatSync(model).isSymbolicLink() &&
      samePath(realpathSync(model), model) && inspectFile(model, { sourceBundle: true }).sha256 === item.sha256,
      'Existing candidate bytes conflict')
    const provenance = { root: item.root, path: item.path, evidence: item.evidence,
      conversion: item.conversion, privateBrowserDelivery: item.privateBrowserDelivery }
    const receiptPath = join(target, 'source-' + hash(JSON.stringify(provenance)) + '.json')
    const receipt = { schemaVersion: 1, status: 'staged-pending-validation',
      artifact: 'model.glb', metrics, provenance, catalogApproved: false }
    const recorded = atomicNew(receiptPath, receipt)
    check(JSON.stringify(recorded) === JSON.stringify(receipt), 'Conflicting candidate receipt')
    results.push({ folder: target, receipt: recorded })
  }
  return results
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [mode, a, b, c, d] = process.argv.slice(2)
    if (mode === 'scan' && a && b && c && process.argv.length <= 7) {
      const { output, report } = scanVault(a, b, c, { limit: d === undefined ? 25 : Number(d) })
      console.log(JSON.stringify(report.counts, null, 2))
      console.log('Private inventory:', output)
      const accounting = writeAccounting(report, dirname(output))
      printAccounting(accounting.accounting)
      console.log('Private accounting:', accounting.output)
    } else if (mode === 'stage-glb' && a && b && c && process.argv.length === 6) {
      console.log(JSON.stringify(stageReviewedGlb(a, b, c), null, 2))
    } else throw Error('Usage: node tools/asset-intake.mjs scan FAB CINEMAI WORKSPACE [GLB_LIMIT] | stage-glb INVENTORY REVIEW WORKSPACE')
  } catch (error) { console.error('Asset intake rejected:', error.message); process.exitCode = 1 }
}
