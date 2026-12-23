// Exact-byte local cache identity for complete, retained export windows.
import { createHash } from 'node:crypto'
import { openSync, closeSync, readSync, fstatSync, lstatSync, readdirSync,
  readFileSync, realpathSync, existsSync } from 'node:fs'
import { join, resolve, relative, extname, sep, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'

const suffixes = new Set(['.uasset', '.umap', '.ubulk', '.uexp', '.uptnl'])
const hash = value => createHash('sha256').update(value).digest('hex')
function check(ok, message) { if (!ok) throw Error(message) }
function ordinary(path, directory = false) {
  const stat = lstatSync(path)
  check(!stat.isSymbolicLink() && (directory ? stat.isDirectory() : stat.isFile()) &&
    relative(path, realpathSync(path)) === '', 'Redirected or unexpected cache input')
  return stat
}
export function fileDigest(path) {
  ordinary(path)
  const fd = openSync(path, 'r')
  try {
    const before = fstatSync(fd)
    const digest = createHash('sha256'), buffer = Buffer.allocUnsafe(1024 * 1024)
    let bytes = 0, n
    while ((n = readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      digest.update(buffer.subarray(0, n)); bytes += n
    }
    const after = fstatSync(fd)
    check(bytes === before.size && before.size === after.size &&
      before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs,
    'File changed during fingerprint')
    return { bytes, sha256: digest.digest('hex') }
  } finally { closeSync(fd) }
}
export function packageFingerprint(content) {
  const root = resolve(content)
  ordinary(root, true)
  const rows = []
  function walk(folder) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name)
      const stat = lstatSync(path)
      check(!stat.isSymbolicLink() && relative(path, realpathSync(path)) === '', 'Redirected package input')
      if (stat.isDirectory()) {
        if (entry.name.toLowerCase() !== 'python') walk(path)
      } else if (stat.isFile() && suffixes.has(extname(entry.name).toLowerCase())) {
        rows.push({ path: relative(root, path).split(sep).join('/'), ...fileDigest(path) })
      }
    }
  }
  walk(root)
  check(rows.length > 0, 'No source package bytes')
  rows.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
  return { files: rows.length, bytes: rows.reduce((n, x) => n + x.bytes, 0),
    sha256: hash(JSON.stringify(rows)) }
}
export function cacheIdentity(source, editor, batch) {
  const root = resolve(source)
  ordinary(root, true)
  // Exact executable + exporter helper bytes; not a digest of the entire
  // Unreal installation or its driver/runtime dependencies.
  const scripts = ['unreal-export-batch.mjs', 'unreal-export-batch.py',
    'unreal-export-pilot.py', 'unreal-glb-repair.py', 'unreal-character-export.py', 'glb-merge-clips.py', 'unreal-inventory.mjs', 'unreal-inventory.py',
    'unreal-batch-resume.mjs', 'inspect-glb.mjs', 'fab-pack-policy.mjs',
    'unreal-export-plan.mjs'].map(name => ({
      name, ...fileDigest(fileURLToPath(new URL('./' + name, import.meta.url))),
    }))
  return { schemaVersion: 1, source: root, sourceFingerprint: packageFingerprint(join(root, 'Content')),
    editor: fileDigest(editor), scripts, batchSha256: hash(JSON.stringify(batch)) }
}
function readJson(path) {
  const stat = ordinary(path)
  check(stat.size <= 8 * 1024 ** 2, 'Oversized cache marker')
  return JSON.parse(readFileSync(path, 'utf8'))
}
export function findCompletedBatch(workspace, identity, batch, collect) {
  const root = resolve(workspace)
  ordinary(root, true)
  const rel = relative(identity.source, root), reverse = relative(root, identity.source)
  const contained = x => x === '' || (!isAbsolute(x) && x !== '..' && !x.startsWith('..' + sep))
  check(!contained(rel) && !contained(reverse), 'Workspace must be disjoint from source')
  for (const entry of readdirSync(root, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
    if (!entry.name.startsWith('unreal-inventory-') || !entry.isDirectory()) continue
    const folder = join(root, entry.name)
    try {
      ordinary(folder, true)
      if (!existsSync(join(folder, 'batch-cache-identity.json'))) continue
      if (JSON.stringify(readJson(join(folder, 'batch-cache-identity.json'))) !== JSON.stringify(identity)) continue
      if (JSON.stringify(readJson(join(folder, 'batch-request.json'))) !== JSON.stringify(batch)) continue
      const saved = readJson(join(folder, 'batch-result.json'))
      if (saved.status !== 'batch-finished' || !Array.isArray(saved.results)) continue
      const engine = readJson(join(folder, 'batch-engine-result.json'))
      if (engine.schemaVersion !== 1 || !Array.isArray(engine.results) ||
          engine.results.length !== batch.requests.length ||
          engine.results.some((r,i) => r.status !== 'exported' ||
            r.objectPath !== batch.requests[i].objectPath || r.filename !== batch.requests[i].filename)) continue
      const actual = collect(folder, batch, { engineSucceeded: true })
      if (actual.results.length !== batch.requests.length ||
          actual.results.some(r => r.status !== 'exported-pending-validation') ||
          JSON.stringify(actual) !== JSON.stringify(saved)) continue
      return actual
    } catch {
      // A corrupt or incomplete window is not a cache hit. Leave diagnostics.
    }
  }
  return null
}
