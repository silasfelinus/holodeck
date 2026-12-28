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
import { closeSync, constants, copyFileSync, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readSync,
  readdirSync, realpathSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { withRunLock } from './run-lock.mjs'
import { receiptSource, sourceAllowed, validateRuntime } from './unreal-runtime-prepare.mjs'

export const LIBRARY_ID = 'unreal-vault'
export const LIBRARY_LABEL = '3D assets · Unreal vault'
export const LIBRARY_FOLDER = 'unreal-library'
const MANIFEST = '.library.json'
const LOCKED = 'Library fill'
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
  writeFileSync(temp, JSON.stringify(manifest) + '\n', { flag: 'w' })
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

// The same file, judged by its size and three stretches of it: a whole model takes
// about a second to read over the network, and there are thousands.
function alike(a, b, bytes) {
  const size = 65536, spots = [0, 0.5, 1].map(part => Math.floor(Math.max(0, bytes - size) * part))
  const one = openSync(a, 'r')
  try {
    const two = openSync(b, 'r')
    try {
      const x = Buffer.alloc(size), y = Buffer.alloc(size)
      return fstatSync(one).size === bytes && fstatSync(two).size === bytes && spots.every(at => {
        const n = readSync(one, x, 0, size, at), m = readSync(two, y, 0, size, at)
        return n === m && x.subarray(0, n).equals(y.subarray(0, m))
      })
    } finally { closeSync(two) }
  } finally { closeSync(one) }
}
const plainFile = path => { const stat = lstatSync(path); check(stat.isFile(), 'Redirected file: ' + path); return stat }

// What was delivered under one digest: its measurements, and every pack that
// delivered it. The converter wrote both after checking the bytes, so the model
// itself is not read again here; a new copy is still checked by digest.
function readCandidate(dir, id, stamp) {
  const names = readdirSync(dir), model = plainFile(join(dir, 'model.glb')), sources = []
  let metrics
  for (const name of names.filter(name => /^source-[a-f0-9]{64}\.json$/.test(name)).sort()) {
    try {
      const file = join(dir, name)
      check(plainFile(file).size <= 4 * 1024 ** 2, 'Oversized receipt')
      const row = JSON.parse(readFileSync(file, 'utf8'))
      if (row.metrics?.sha256 !== id || row.metrics.bytes !== model.size) continue
      const said = receiptSource(name, row, metrics ?? row.metrics)
      if (said) { metrics ??= row.metrics; sources.push(said) }
    } catch { /* Another pack's receipt may still be whole. */ }
  }
  let runtime
  if (metrics && names.includes('runtime-v1')) {
    try {
      const { artifact, triangles } = validateRuntime(folderAt(join(dir, 'runtime-v1')), id)
      runtime = { sha256: artifact.sha256, bytes: artifact.bytes, triangles }
    } catch {}
  }
  return { stamp, madeAt: model.mtimeMs, ...(metrics ? { metrics } : {}), sources, ...(runtime ? { runtime } : {}) }
}

/**
 * Copy every still-entitled delivered model into <private>\unreal-library, one
 * file per Unreal object. Returns counts and the folder; never throws for one bad
 * candidate, and throws "already running" while another process on this PC does it.
 */
export function publishLibrary(privateRoot, ledgerPath, options = {}) {
  return withRunLock(dirname(resolve(ledgerPath)), 'unreal-library-run.lock', LOCKED, () => fillLibrary(privateRoot, ledgerPath, options))
}
function fillLibrary(privateRoot, ledgerPath, { maxBytes = DEFAULT_MAX_MB * 1024 ** 2, maxTriangles = DEFAULT_MAX_TRIANGLES,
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
  const before = manifest.entries, known = manifest.known ?? {}, entries = { ...before }
  const result = { folder, models: 0, packs: 0, copied: 0, unchanged: 0, heavy: 0, heavyModels: [], older: 0, doubles: 0, withdrawn: 0, unlicensed: 0, failed: [] }
  const fail = (id, error) => result.failed.push(id.slice(0, 12) + ': ' + String(error?.message ?? error).slice(0, 200))
  const ids = readdirSync(candidates).filter(digestName).sort()

  // The first fill of a big vault takes long, so what is known is saved along the
  // way: a run that is cut off carries on where it was.
  let saved = Date.now()
  const save = part => {
    manifest.entries = entries; manifest.known = known; manifest.updatedAt = new Date().toISOString()
    if (part) manifest.progress = part; else delete manifest.progress
    writeManifest(folder, manifest)
  }
  const step = (doing, checked, total) => {
    if (Date.now() - saved < everyMs) return
    const part = { doing, checked, total, copied: result.copied, doubles: result.doubles }
    try { save(part) } catch (error) { part.unsaved = String(error.message).slice(0, 200) }
    progress(part)
    saved = Date.now()
  }

  // 1. What each delivered model is. A folder that has not changed is not read again.
  const broken = new Set()
  ids.forEach((id, i) => {
    try {
      const dir = join(candidates, id), stat = lstatSync(dir)
      check(stat.isDirectory(), 'Redirected folder: ' + dir)
      if (known[id]?.stamp !== stat.mtimeMs) known[id] = readCandidate(dir, id, stat.mtimeMs)
    } catch (error) { delete known[id]; broken.add(id); fail(id, error) }
    step('looked up', i + 1, ids.length)
  })
  const there = new Set(ids)
  for (const id of Object.keys(known)) if (!there.has(id)) delete known[id]

  // 2. Which of them belong in the library, by today's licence record and limits.
  const allowed = new Map()
  const mayUse = said => {
    const key = JSON.stringify([said.source, said.license, said.mount, said.kind, said.reference])
    if (!allowed.has(key)) allowed.set(key, sourceAllowed(said, ledger))
    return allowed.get(key)
  }
  const wanted = new Map(), newest = new Map(), rest = []
  const objectKey = said => said.source.toLowerCase() + '\n' + said.objectPath
  for (const id of ids) {
    const row = known[id]
    if (!row) continue
    const sources = row.metrics ? row.sources.filter(mayUse) : []
    if (!sources.length) { result.unlicensed++; rest.push([id, row.sources]); continue }
    // The Quest-ready copy (tools/unreal-runtime-prepare.mjs) when there is a valid one.
    const { sha256: want, bytes, triangles } = row.runtime ?? { sha256: id, bytes: row.metrics.bytes, triangles: row.metrics.estimatedDefinitionTriangles }
    if (bytes > maxBytes || !(triangles <= maxTriangles)) {
      result.heavy++; result.heavyModels.push({ pack: packName(sources[0].source), name: assetName(sources[0].objectPath), bytes, triangles })
      rest.push([id, sources]); continue
    }
    wanted.set(id, { id, sources, want, bytes, triangles, madeAt: row.madeAt, metrics: row.metrics, from: row.runtime ? 'runtime-v1' : 'original' })
    for (const said of sources) {
      const first = newest.get(objectKey(said))
      if (!first || row.madeAt > first.madeAt) newest.set(objectKey(said), { id, madeAt: row.madeAt })
    }
  }
  // The same Unreal object converted again gives other bytes: only the newest stays.
  for (const [id, model] of wanted) {
    model.source = model.sources.find(said => newest.get(objectKey(said)).id === id)
    if (!model.source) { result.older++; wanted.delete(id); rest.push([id, model.sources]) }
  }

  // 3. Take out what no longer belongs, before anything needs its name.
  for (const [id, entry] of Object.entries(before)) {
    if (wanted.has(id) || broken.has(id)) continue
    if (withdraw(folder, entry)) { result.withdrawn++; delete entries[id] }
  }
  const taken = new Map() // "<pack>/<file lowercase>" -> digest
  for (const [id, entry] of Object.entries(entries)) taken.set((entry.pack + '/' + entry.file).toLowerCase(), id)
  const listed = new Map()
  const inPack = (pack, name) => {
    if (!listed.has(pack)) {
      let names = []
      try { names = readdirSync(folderAt(join(folder, pack))) } catch (error) { if (error.code !== 'ENOENT') throw error }
      // Half a copy from a run that was cut off.
      for (const name of names.filter(name => /^\..+\.glb\.part-\d+$/.test(name))) try { unlinkSync(join(folder, pack, name)) } catch {}
      listed.set(pack, new Set(names.map(name => name.toLowerCase())))
    }
    return listed.get(pack).has(name.toLowerCase())
  }
  const namesOf = (id, said) => { const base = assetName(said.objectPath); return [base + '.glb', base + '-' + id.slice(0, 8) + '.glb'] }
  const pathOf = (id, from) => join(candidates, id, ...(from === 'runtime-v1' ? ['runtime-v1'] : []), 'model.glb')
  const ours = (target, path, bytes) => {
    try { const stat = plainFile(target); return stat.nlink === 1 && stat.size === bytes && alike(path, target, bytes) } catch { return false }
  }
  // An unlisted copy of this model under a name this tool gives: left by a run that was cut off.
  const clear = (id, said, path, bytes, keep) => {
    const pack = packName(said.source)
    for (const name of namesOf(id, said)) {
      if (name === keep || taken.has((pack + '/' + name).toLowerCase()) || !inPack(pack, name)) continue
      const target = join(folder, pack, name)
      if (!ours(target, path, bytes)) continue
      unlinkSync(target); listed.get(pack).delete(name.toLowerCase()); result.doubles++
    }
  }
  rest.forEach(([id, sources], i) => {
    try {
      const row = known[id]
      for (const said of row.metrics ? sources : []) {
        clear(id, said, pathOf(id, 'original'), row.metrics.bytes)
        if (row.runtime) clear(id, said, pathOf(id, 'runtime-v1'), row.runtime.bytes)
      }
    } catch (error) { fail(id, error) }
    step('left out', i + 1, rest.length)
  })

  // 4. One current copy of each model that belongs.
  let done = 0
  for (const [id, model] of wanted) {
    try {
      const old = before[id], { source, want, bytes, from } = model, path = pathOf(id, from), pack = packName(source.source)
      // Keep the name it had; otherwise its own asset name, made unique in the pack.
      let file = old?.pack === pack ? old.file : undefined
      if (!file) {
        file = namesOf(id, source).find(name => {
          const key = (pack + '/' + name).toLowerCase()
          // Taken by another model, or a file this tool did not make.
          return taken.has(key) ? taken.get(key) === id : !inPack(pack, name) || ours(join(folder, pack, name), path, bytes)
        })
        check(file, 'No free file name in ' + pack)
      }
      taken.set((pack + '/' + file).toLowerCase(), id)
      const target = join(folder, pack, file)
      let stat = null
      if (inPack(pack, file)) {
        stat = plainFile(target)
        const seen = old?.cache?.target
        const recorded = old?.sha256 === want && old.pack === pack && old.file === file && stat.size === seen?.[0] && stat.mtimeMs === seen?.[1]
        if (!recorded && !(stat.nlink === 1 && stat.size === bytes && alike(path, target, bytes))) stat = null
      }
      if (stat) result.unchanged++
      else {
        mkdirSync(join(folder, pack), { recursive: true })
        folderAt(join(folder, pack))
        const temp = join(folder, pack, '.' + file + '.part-' + process.pid)
        copyFileSync(path, temp, constants.COPYFILE_EXCL)
        try {
          check(fileSha(temp) === want, 'Copy does not match its source')
          try { unlinkSync(target) } catch (error) { if (error.code !== 'ENOENT') throw error }
          renameSync(temp, target)
        } finally { try { unlinkSync(temp) } catch {} }
        listed.get(pack).add(file.toLowerCase())
        stat = plainFile(target)
        result.copied++
      }
      clear(id, source, path, bytes, file)
      // A model that moved pack or name leaves its old copy behind otherwise.
      if (old && (old.pack !== pack || old.file !== file)) withdraw(folder, old)
      entries[id] = { pack, file, sha256: want, bytes, from, objectPath: source.objectPath,
        cache: { metrics: model.metrics, target: [stat.size, stat.mtimeMs] } }
    } catch (error) { fail(id, error) } // what was there stays; the next run tries again
    step('done', ++done, wanted.size)
  }
  save()
  result.models = Object.keys(entries).length
  result.packs = new Set(Object.values(entries).map(entry => entry.pack)).size
  return result
}

/** How far the run that holds the lock says it is, or null. */
export function libraryProgress(privateRoot) {
  try { return JSON.parse(readFileSync(join(privateRoot, LIBRARY_FOLDER, MANIFEST), 'utf8')).progress ?? null } catch { return null }
}
const progressLine = row => '  ' + row.checked + ' of ' + row.total + ' models ' + row.doing + ', ' + row.copied + ' copied, ' +
  row.doubles + ' doubles removed' + (row.unsaved ? ' (could not save the list: ' + row.unsaved + ')' : '')
// Holodeck's own converter fills the library too, so wait for it rather than work against it.
async function publishInTurn(options, publish, { log, waitMs = 15_000, sleep = delay }) {
  for (let waited = 0; ; waited++) {
    try { return publishLibrary(options.private, options.ledger, publish) }
    catch (error) { if (error.message !== LOCKED + ' already running') throw error }
    if (!waited) log('Holodeck is filling the library itself right now. Waiting for it to finish…')
    else if (waited % 2 === 0) { const row = libraryProgress(options.private); if (row) log(progressLine(row)) }
    await sleep(waitMs)
  }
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

export async function run(options, { log = console.log, wait = {} } = {}) {
  const configPath = join(options.media, 'media-config.json')
  const raw = await readFile(configPath, 'utf8').catch(() => { throw new Error('No media-config.json in ' + options.media + '; run media-provision first') })
  const config = JSON.parse(raw)
  check(existsSync(join(options.private, 'unreal-candidates')), 'No converted models yet in ' + join(options.private, 'unreal-candidates') +
    ' (the holodeck-import converter writes them there after Import on the tablet)')
  const result = await publishInTurn(options, { maxBytes: options['max-mb'] * 1024 ** 2, maxTriangles: options['max-triangles'],
    progress: row => log(progressLine(row)) }, { log, ...wait })
  log('Unreal vault library: ' + result.folder)
  log(result.models + ' models in ' + result.packs + ' packs (' + result.copied + ' copied now, ' + result.unchanged + ' already there)')
  if (result.heavy) log(result.heavy + ' left out as too heavy for a Quest 2 (over ' + options['max-mb'] + ' MB or ' + options['max-triangles'].toLocaleString('en-US') + ' triangles)')
  if (result.unlicensed) log(result.unlicensed + ' left out: their licence record no longer allows them')
  if (result.doubles) log(result.doubles + ' double copies removed')
  if (result.older) log(result.older + ' older conversions of the same models left out, the newest is there')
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
