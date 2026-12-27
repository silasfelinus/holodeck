#!/usr/bin/env node
// Operator tool: make the models the Unreal vault converter delivered open in
// Holodeck's 3D library, as a private library only Kind Robots admins see
// (owner direction 2026-12-21: "3D assets · Unreal vault").
//
//   node tools/unreal-library.mjs --media D:\holodeck-media --private \\100.89.251.10\pc\kindrobots\unreal-private --work D:\holodeck-work
//
// The converter (tools/unreal-vault.mjs) writes each model once, by content
// digest, to <private>\unreal-candidates\<sha256>\model.glb beside one receipt
// per pack that delivered it. That layout has no readable names, so this tool
// copies each still-entitled model to <private>\unreal-library\<Pack>\<Asset>.glb
// (the Quest-ready runtime-v1 copy when one was prepared), then records that
// folder in the media setup as an admin-only library. Rerunning copies only
// what is new or changed. A model whose licence record no longer allows it is
// taken back out of the library (only copies this tool made, and only while
// their bytes are unchanged). Nothing is published, uploaded or admitted to the
// Kind Robots catalogue; the source candidates are never touched.
import { createHash } from 'node:crypto'
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync,
  realpathSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inspectFile } from './inspect-glb.mjs'
import { authorizedSources, validateRuntime } from './unreal-runtime-prepare.mjs'

export const LIBRARY_ID = 'unreal-vault'
export const LIBRARY_LABEL = '3D assets · Unreal vault'
export const LIBRARY_FOLDER = 'unreal-library'
const MANIFEST = '.library.json'
// One model at a time in the viewer: generous, but a Quest 2 must still hold
// 72 FPS. Heavier originals stay out until a lighter runtime-v1 copy exists.
export const DEFAULT_MAX_MB = 32
export const DEFAULT_MAX_TRIANGLES = 250_000

const digestName = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
function check(ok, message) { if (!ok) throw Error(message) }
function folderAt(path) {
  const stat = lstatSync(path)
  check(stat.isDirectory() && !stat.isSymbolicLink() && relative(path, realpathSync(path)) === '', 'Redirected folder: ' + path)
  return path
}
function fileAt(path) {
  const stat = lstatSync(path)
  check(stat.isFile() && !stat.isSymbolicLink() && relative(path, realpathSync(path)) === '', 'Redirected file: ' + path)
  return stat
}

// The media catalogue hides these names (packages/media-catalog deniedName).
const hidden = /^(?:secrets?|credentials?|tokens?|keys?|config|configs|appdata|node_modules|system volume information|\$recycle\.bin)$/i
/** A name Windows, Samba and the media catalogue all accept, or the fallback. */
export function safeName(text, fallback) {
  let name = String(text ?? '').normalize('NFKC').replace(/[\x00-\x1f\x7f<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ').trim().replace(/^[.\s]+/, '').replace(/[.\s]+$/, '').slice(0, 80).trim()
  if (!name || /^(?:con|prn|aux|nul|com\d|lpt\d)$/i.test(name)) name = fallback
  return hidden.test(name) ? fallback + ' ' + name : name
}
/** The Fab pack folder a receipt names: E:\Fab\Forest Pack -> Forest Pack. */
export function packName(source) {
  return safeName(String(source ?? '').split(/[\\/]+/).filter(Boolean).pop(), 'Unreal pack')
}
/** /Game/Forest/Meshes/SM_Fern.SM_Fern -> SM_Fern */
export function assetName(objectPath) {
  const last = String(objectPath ?? '').split('/').pop() ?? ''
  return safeName(last.split('.')[0], 'Model')
}

function readManifest(folder) {
  const path = join(folder, MANIFEST)
  if (!existsSync(path)) return { schemaVersion: 1, kind: 'unreal-library', entries: {} }
  fileAt(path)
  const value = JSON.parse(readFileSync(path, 'utf8'))
  check(value?.schemaVersion === 1 && value.kind === 'unreal-library' && value.entries && typeof value.entries === 'object',
    'Invalid library manifest ' + path)
  return value
}
function writeManifest(folder, manifest) {
  const path = join(folder, MANIFEST), temp = path + '.tmp-' + process.pid
  writeFileSync(temp, JSON.stringify(manifest, null, 2) + '\n', { flag: 'w' })
  renameSync(temp, path)
}
const fileSha = path => sha256(readFileSync(path))
// Remove a copy this tool made, only while its bytes are what it wrote.
function withdraw(folder, entry) {
  const target = join(folder, entry.pack, entry.file)
  try {
    const stat = fileAt(target)
    if (stat.size !== entry.bytes || fileSha(target) !== entry.sha256) return false
    unlinkSync(target)
  } catch (error) { if (error.code !== 'ENOENT') return false }
  try { rmdirSync(join(folder, entry.pack)) } catch {}
  return true
}

/**
 * Copy every still-entitled delivered model into <private>\unreal-library.
 * Returns counts and the folder; never throws for one bad candidate.
 */
export function publishLibrary(privateRoot, ledgerPath, { maxBytes = DEFAULT_MAX_MB * 1024 ** 2, maxTriangles = DEFAULT_MAX_TRIANGLES,
  progress = () => {}, everyMs = 30_000 } = {}) {
  check(Number.isSafeInteger(maxBytes) && maxBytes >= 1 && maxBytes <= 256 * 1024 ** 2, 'Invalid model size limit')
  check(Number.isSafeInteger(maxTriangles) && maxTriangles >= 0 && maxTriangles <= 10_000_000, 'Invalid triangle limit')
  const root = folderAt(resolve(privateRoot))
  const candidates = folderAt(join(root, 'unreal-candidates'))
  const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8'))
  check(ledger?.schemaVersion === 1 && Array.isArray(ledger.packs), 'Invalid entitlement ledger')
  const folder = join(root, LIBRARY_FOLDER)
  mkdirSync(folder, { recursive: true })
  folderAt(folder)
  const manifest = readManifest(folder)
  const before = manifest.entries
  const entries = {}
  const taken = new Map() // "<pack>/<file lowercase>" -> digest
  for (const [id, entry] of Object.entries(before)) taken.set((entry.pack + '/' + entry.file).toLowerCase(), id)
  const result = { folder, models: 0, packs: 0, copied: 0, unchanged: 0, heavy: 0, heavyModels: [], withdrawn: 0, unlicensed: 0, failed: [] }

  // Reading every model over the network on every run would take hours for a
  // big vault, so a file whose size and time are what the last run recorded
  // reuses that run's measurements. The licence record is checked every run.
  const same = (stat, seen) => Array.isArray(seen) && stat.size === seen[0] && stat.mtimeMs === seen[1]
  const ids = readdirSync(candidates).filter(digestName).sort()
  // The first fill of a big vault takes long, so the list is saved along the way:
  // a run that is cut off carries on where it was.
  let checked = 0, saved = Date.now()
  const step = () => {
    checked++
    if (Date.now() - saved < everyMs) return
    manifest.entries = { ...before, ...entries }
    try { writeManifest(folder, manifest) } catch {} // the final save at the end still reports a real problem
    progress({ checked, total: ids.length, copied: result.copied })
    saved = Date.now()
  }
  // The very same bytes under a name this run would give: a copy from a run that was cut off.
  const ours = (path, bytes, want) => {
    try { const stat = fileAt(path); return stat.size === bytes && stat.nlink === 1 && fileSha(path) === want } catch { return false }
  }
  for (const id of ids) {
    try {
      const old = before[id], cache = old?.cache ?? {}
      const dir = folderAt(join(candidates, id))
      const original = join(dir, 'model.glb')
      const originalStat = fileAt(original)
      let metrics = same(originalStat, cache.original) && cache.metrics?.sha256 === id ? cache.metrics : undefined
      if (!metrics) {
        metrics = inspectFile(original, { sourceBundle: true })
        check(metrics.sha256 === id, 'Candidate digest mismatch')
      }
      const sources = authorizedSources(dir, metrics, ledger)
      if (!sources.length) { result.unlicensed++; continue }
      // The Quest-ready copy (tools/unreal-runtime-prepare.mjs) when it is valid.
      let from = 'original', path = original, bytes = metrics.bytes, triangles = metrics.estimatedDefinitionTriangles, want = id, runtimeSeen
      if (existsSync(join(dir, 'runtime-v1'))) {
        try {
          const runtimeStat = fileAt(join(dir, 'runtime-v1', 'model.glb'))
          let runtime = old?.from === 'runtime-v1' && same(runtimeStat, cache.runtime) ? { sha256: old.sha256, bytes: old.bytes, triangles: cache.triangles } : undefined
          if (!runtime) {
            const checked = validateRuntime(folderAt(join(dir, 'runtime-v1')), id)
            runtime = { sha256: checked.artifact.sha256, bytes: checked.artifact.bytes, triangles: checked.triangles }
          }
          from = 'runtime-v1'; path = join(dir, 'runtime-v1', 'model.glb')
          bytes = runtime.bytes; triangles = runtime.triangles; want = runtime.sha256; runtimeSeen = [runtimeStat.size, runtimeStat.mtimeMs]
        } catch {}
      }
      const source = sources[0]
      const pack = packName(source.source)
      if (bytes > maxBytes || !(triangles <= maxTriangles)) {
        result.heavy++; result.heavyModels.push({ pack, name: assetName(source.objectPath), bytes, triangles }); continue
      }
      // Keep the name it had; otherwise its own asset name, made unique in the pack.
      let file = old?.pack === pack ? old.file : undefined
      if (!file) {
        const base = assetName(source.objectPath)
        for (const name of [base + '.glb', base + '-' + id.slice(0, 8) + '.glb']) {
          const key = (pack + '/' + name).toLowerCase()
          const there = join(folder, pack, name)
          // Taken by another model, or a file this tool did not make.
          if (taken.has(key) ? taken.get(key) !== id : existsSync(there) && !ours(there, bytes, want)) continue
          file = name; break
        }
        check(file, 'No free file name in ' + pack)
        // Cut-off runs of an older version left the same model under its second name too.
        const spare = base + '-' + id.slice(0, 8) + '.glb'
        if (file !== spare && !taken.has((pack + '/' + spare).toLowerCase()) && ours(join(folder, pack, spare), bytes, want))
          unlinkSync(join(folder, pack, spare))
      }
      const target = join(folder, pack, file)
      mkdirSync(join(folder, pack), { recursive: true })
      folderAt(join(folder, pack))
      let current = false
      try {
        const stat = fileAt(target)
        current = stat.size === bytes && stat.nlink === 1 &&
          (old?.sha256 === want && old.pack === pack && old.file === file && same(stat, cache.target) || fileSha(target) === want)
      } catch (error) { if (error.code !== 'ENOENT') throw error }
      if (current) result.unchanged++
      else {
        const temp = join(folder, pack, '.' + file + '.part-' + process.pid)
        copyFileSync(path, temp, constants.COPYFILE_EXCL)
        try {
          check(fileSha(temp) === want, 'Copy does not match its source')
          try { unlinkSync(target) } catch (error) { if (error.code !== 'ENOENT') throw error }
          renameSync(temp, target)
        } finally { try { unlinkSync(temp) } catch {} }
        result.copied++
      }
      // A model that moved pack or name leaves its old copy behind otherwise.
      if (old && (old.pack !== pack || old.file !== file)) withdraw(folder, old)
      const targetStat = fileAt(target)
      entries[id] = { pack, file, sha256: want, bytes, from, objectPath: source.objectPath,
        cache: { original: [originalStat.size, originalStat.mtimeMs], metrics, target: [targetStat.size, targetStat.mtimeMs],
          ...(runtimeSeen ? { runtime: runtimeSeen, triangles } : {}) } }
      taken.set((pack + '/' + file).toLowerCase(), id)
    } catch (error) {
      result.failed.push(id.slice(0, 12) + ': ' + String(error?.message ?? error).slice(0, 200))
      if (before[id]) entries[id] = before[id] // keep what is there; retry next run
    } finally { step() }
  }
  for (const [id, entry] of Object.entries(before)) {
    if (entries[id]) continue
    if (withdraw(folder, entry)) result.withdrawn++
    else entries[id] = entry
  }
  manifest.entries = entries
  manifest.updatedAt = new Date().toISOString()
  writeManifest(folder, manifest)
  result.models = Object.keys(entries).length
  result.packs = new Set(Object.values(entries).map(entry => entry.pack)).size
  return result
}

/** The admin-only media library entry, granted to the people who have the 3D assets library. */
export function libraryEntry(config, folder) {
  const roots = Array.isArray(config?.roots) ? config.roots : []
  const grant = ['models', 'artwork', 'pictures', 'movies'].map(id => roots.find(root => root?.id === id))
    .find(root => Array.isArray(root?.allowedUserIds) && root.allowedUserIds.length)
  check(grant, 'The media setup has no 3D assets, photos or movies library to take the allowed people from; run media-provision first')
  return { id: LIBRARY_ID, label: LIBRARY_LABEL, root: folder, enabled: true, allowedUserIds: [...grant.allowedUserIds],
    classification: 'reviewed-general', kinds: ['model'], adminOnly: true }
}

export function parseArgs(argv) {
  const options = { media: undefined, private: undefined, work: undefined, ledger: undefined, 'max-mb': DEFAULT_MAX_MB, 'max-triangles': DEFAULT_MAX_TRIANGLES }
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i], value = argv[i + 1]
    if (!['--media', '--private', '--work', '--ledger', '--max-mb', '--max-triangles'].includes(flag) || value === undefined) throw new Error('Unknown or incomplete option: ' + flag)
    options[flag.slice(2)] = value
  }
  const absolute = path => typeof path === 'string' && (isAbsolute(path) || /^([A-Za-z]:\\|\\\\)/.test(path))
  if (!absolute(options.media)) throw new Error('Give --media <the folder media-provision wrote, e.g. D:\\holodeck-media>')
  if (!absolute(options.private)) throw new Error('Give --private <the converter\'s private folder, e.g. \\\\100.89.251.10\\pc\\kindrobots\\unreal-private>')
  if (!options.ledger) {
    if (!absolute(options.work)) throw new Error('Give --work <the vault workspace, e.g. D:\\holodeck-work> (or --ledger <fab-entitlements.json>)')
    options.ledger = join(options.work, 'fab-entitlements.json')
  }
  for (const [flag, min, max] of [['max-mb', 1, 256], ['max-triangles', 1000, 10_000_000]]) {
    const n = Number(options[flag])
    if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error('--' + flag + ' must be ' + min + '-' + max)
    options[flag] = n
  }
  return options
}

export async function run(options, { log = console.log } = {}) {
  const configPath = join(options.media, 'media-config.json')
  const raw = await readFile(configPath, 'utf8').catch(() => { throw new Error('No media-config.json in ' + options.media + '; run media-provision first') })
  const config = JSON.parse(raw)
  check(existsSync(join(options.private, 'unreal-candidates')), 'No converted models yet in ' + join(options.private, 'unreal-candidates') +
    ' (the holodeck-import converter writes them there after Import on the tablet)')
  const result = publishLibrary(options.private, options.ledger, { maxBytes: options['max-mb'] * 1024 ** 2, maxTriangles: options['max-triangles'],
    progress: row => log('  ' + row.checked + ' of ' + row.total + ' models checked, ' + row.copied + ' copied') })
  log('Unreal vault library: ' + result.folder)
  log(result.models + ' models in ' + result.packs + ' packs (' + result.copied + ' copied now, ' + result.unchanged + ' already there)')
  if (result.heavy) log(result.heavy + ' left out as too heavy for a Quest 2 (over ' + options['max-mb'] + ' MB or ' + options['max-triangles'].toLocaleString('en-US') + ' triangles)')
  if (result.unlicensed) log(result.unlicensed + ' left out: their licence record no longer allows them')
  if (result.withdrawn) log(result.withdrawn + ' taken back out of the library')
  for (const line of result.failed) log('  could not add ' + line)
  const entry = libraryEntry(config, result.folder)
  const existing = config.roots.find(root => root?.id === LIBRARY_ID)
  const same = existing && JSON.stringify(existing) === JSON.stringify(entry)
  if (!same) {
    const { addLibrary } = await import('./open-assets.mjs')
    await addLibrary(options.media, config, raw, entry, 'models')
    log('Added the ' + LIBRARY_LABEL + ' library to ' + configPath + '. Restart Holodeck to load it, with your usual line:')
    log('  node tools/holodeck-up.mjs --media ' + options.media)
  }
  log('On the tablet: Library > All libraries > ' + LIBRARY_LABEL + ', one folder per pack (Kind Robots admins only).')
  return { ok: result.failed.length === 0, added: !same, ...result }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  Promise.resolve().then(() => run(parseArgs(process.argv.slice(2)))).then(result => { if (!result.ok) process.exitCode = 1 })
    .catch(error => { console.error('unreal-library: ' + (error instanceof Error ? error.message : error)); process.exitCode = 1 })
}
