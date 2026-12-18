// Pack-level accounting for the private Fab/CinemAI vault (Conductor holodeck t-087).
// Derived only from an asset-intake inventory report: no file reads beyond that
// report, no engine, AI, network, rights inference or source modification.
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const hash = value => createHash('sha256').update(value).digest('hex')
const unreal = new Set(['unreal-package', 'unreal-level', 'unreal-sidecar'])
const portable = new Set(['portable-glb', 'portable-gltf'])

// Every pack ends in exactly one state. Rights are never decided here: "held"
// belongs to the entitlement ledger (t-088), so the accounting stays rights-neutral.
export const STATES = ['incomplete', 'duplicate', 'version-variant', 'portable-ready',
  'needs-unreal', 'needs-blender', 'archive-only', 'textures-only', 'empty']

// Split a scan row into pack folder, Unreal mount and mount-relative path.
// Fab: <pack>/Content/<mount>/...   CinemAI: Content/<mount>/...
function locate(row) {
  const parts = row.path.split('/')
  if (row.root === 'cinemai') {
    if (parts[0].toLowerCase() === 'content' && parts.length > 2)
      return { mount: parts[1], inner: parts.slice(2).join('/') }
    return { mount: null, inner: row.path }
  }
  const content = parts.findIndex((p, i) => i > 0 && p.toLowerCase() === 'content')
  if (content > 0 && parts.length > content + 2)
    return { mount: parts[content + 1], inner: parts.slice(content + 2).join('/') }
  return { mount: null, inner: parts.slice(1).join('/') }
}

function stem(path) { return path.replace(/\.[^./]+$/, '').toLowerCase() }

export function accountVault(report) {
  if (report?.schemaVersion !== 1 || !Array.isArray(report.files) || !Array.isArray(report.packs))
    throw Error('Expected an asset-intake inventory report (schemaVersion 1)')
  const packs = new Map()
  for (const group of report.packs) {
    const key = group.root + ':' + group.pack
    packs.set(key, { id: hash(key).slice(0, 16), root: group.root, pack: group.pack,
      mounts: new Set(), files: group.files, bytes: group.bytes, formats: { ...group.formats },
      rows: [], packages: new Set(), sidecars: [], zeroByte: 0, glbDuplicates: 0, uniqueGlbs: 0 })
  }
  for (const row of report.files) {
    const entry = packs.get(row.root + ':' + row.pack)
    if (!entry) throw Error('Inventory row without pack: ' + row.root + ':' + row.path)
    const { mount, inner } = locate(row)
    if (mount) entry.mounts.add(mount)
    entry.rows.push({ ...row, mount, inner })
    if (row.bytes === 0) entry.zeroByte++
    if (row.format === 'unreal-package' || row.format === 'unreal-level') entry.packages.add(stem(row.path))
    if (row.format === 'unreal-sidecar') entry.sidecars.push(row.path)
    if (row.format === 'portable-glb' && row.inspection?.status === 'inspected')
      row.duplicateOf ? entry.glbDuplicates++ : entry.uniqueGlbs++
  }
  // Content signature per mount, independent of which vault or folder holds it.
  const signatures = new Map()
  for (const entry of packs.values()) {
    const items = entry.rows.filter(r => r.mount).map(r => r.mount + '/' + r.inner + '\t' + r.bytes).sort()
    entry.signature = items.length ? hash(items.join('\n')) : null
    entry.orphanSidecars = entry.sidecars.filter(p => !entry.packages.has(stem(p))).length
  }
  // Canonical copy: Fab downloads first (they are the acquired source), then path order.
  const ordered = [...packs.values()].sort((a, b) =>
    (a.root === 'fab' ? 0 : 1) - (b.root === 'fab' ? 0 : 1) || a.pack.localeCompare(b.pack))
  // A shared mount folder name alone is not a relation: many Fab packs install
  // under the same generic folder (Content/Fab/...). Packs are related only when
  // at least half of the smaller pack's mount-relative files also exist in the other.
  for (const entry of ordered)
    entry.paths = new Set(entry.rows.filter(r => r.mount).map(r => (r.mount + '/' + r.inner).toLowerCase()))
  const byMount = new Map()
  for (const entry of ordered) {
    for (const mount of entry.mounts) {
      const earlier = byMount.get(mount.toLowerCase()) ?? []
      if (!entry.relatedTo) {
        for (const first of earlier) {
          let shared = 0
          for (const path of entry.paths) if (first.paths.has(path)) shared++
          if (shared * 2 < Math.min(entry.paths.size, first.paths.size)) continue
          entry.relatedTo = first.root + ':' + first.pack
          entry.sameContent = entry.signature !== null && entry.signature === first.signature
          break
        }
      }
      earlier.push(entry); byMount.set(mount.toLowerCase(), earlier)
    }
  }
  const result = ordered.map(entry => {
    const f = entry.formats
    const count = set => Object.entries(f).filter(([k]) => set.has(k)).reduce((n, [, v]) => n + v, 0)
    const reasons = []
    let state
    if (entry.orphanSidecars || entry.zeroByte) {
      state = 'incomplete'
      if (entry.orphanSidecars) reasons.push(entry.orphanSidecars + ' Unreal sidecar(s) without a package')
      if (entry.zeroByte) reasons.push(entry.zeroByte + ' zero-byte file(s)')
    } else if (entry.relatedTo && entry.sameContent) {
      state = 'duplicate'; reasons.push('same mount and bytes as ' + entry.relatedTo)
    } else if (entry.relatedTo) {
      state = 'version-variant'; reasons.push('same mount as ' + entry.relatedTo + ', different files')
    } else if (count(portable)) state = 'portable-ready'
    else if (count(unreal)) state = 'needs-unreal'
    else if (f['blender-candidate']) state = 'needs-blender'
    else if (f.archive) state = 'archive-only'
    else if (f.texture) state = 'textures-only'
    else state = 'empty'
    if (state === 'portable-ready' && count(unreal)) reasons.push('also has Unreal packages')
    if (entry.glbDuplicates) reasons.push(entry.glbDuplicates + ' GLB(s) identical to another file')
    if (f.archive && state !== 'archive-only') reasons.push(f.archive + ' archive(s) not extracted')
    return { id: entry.id, root: entry.root, pack: entry.pack, mounts: [...entry.mounts].sort(),
      state, reasons, files: entry.files, bytes: entry.bytes, formats: entry.formats,
      unrealPackages: entry.packages.size, portableModels: count(portable),
      uniqueInspectedGlbs: entry.uniqueGlbs, relatedTo: entry.relatedTo ?? null,
      contentSignature: entry.signature, license: 'unreviewed' }
  })
  const states = Object.fromEntries(STATES.map(s => [s, result.filter(p => p.state === s).length]))
  return { schemaVersion: 1, kind: 'vault-accounting', status: 'rights-neutral',
    inventory: { packs: report.packs.length, files: report.files.length,
      skipped: report.skipped?.length ?? 0, pendingGlbs: report.counts?.pendingGlbs ?? null },
    states, packs: result }
}

export function writeAccounting(report, workspace) {
  const accounting = accountVault(report)
  const output = join(workspace, 'vault-accounting-' + randomUUID() + '.json')
  writeFileSync(output, JSON.stringify(accounting, null, 2) + '\n', { flag: 'wx' })
  return { output, accounting }
}

export function printAccounting(accounting) {
  console.table(accounting.packs.map(p => ({ state: p.state, root: p.root, pack: p.pack,
    MiB: Math.round(p.bytes / 1024 ** 2), UE: p.unrealPackages, GLB: p.portableModels,
    note: p.reasons[0] ?? '' })))
  console.log(JSON.stringify(accounting.states, null, 2))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [inventory, workspace] = process.argv.slice(2)
    if (!inventory || !workspace || process.argv.length !== 4)
      throw Error('Usage: node tools/vault-accounting.mjs VAULT_INVENTORY_JSON WORKSPACE')
    const work = realpathSync(resolve(workspace))
    if (!lstatSync(work).isDirectory() || relative(work, resolve(workspace)) !== '') throw Error('Expected ordinary workspace directory')
    const { output, accounting } = writeAccounting(JSON.parse(readFileSync(inventory, 'utf8')), work)
    printAccounting(accounting)
    console.log('Private accounting:', output)
  } catch (error) { console.error('Vault accounting rejected:', error.message); process.exitCode = 1 }
}
