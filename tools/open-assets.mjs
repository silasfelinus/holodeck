#!/usr/bin/env node
// Operator tool: fetch the openly licensed 3D models Holodeck has reviewed
// into the private "3D assets" media library, one named folder per source, so
// the tablet Library lists them (Library > All libraries > 3D assets).
//
//   node tools/open-assets.mjs --media D:\holodeck-media
//   node tools/open-assets.mjs --media D:\holodeck-media --only poly-haven
//   node tools/open-assets.mjs --to "\\100.89.251.10\pc\kindrobots\3d-assets"
//   node tools/open-assets.mjs --list
//
// Sources are fixed here, never taken from the command line:
//   Eidoverse   the CC0 models bundled with anima-research/eidoverse-video,
//               from docs/eidoverse-source-inventory.json, each checked
//               against its recorded size and Git blob hash;
//   Poly Haven  four CC0 props (the fern among them), packed into single GLBs
//               after each source file matches Poly Haven's own size and MD5.
// Nothing is committed to Git, published, or admitted to the Kind Robots mesh
// catalogue: these are private playback items, the same as any model file in
// a library folder. A rerun fetches only what is missing or damaged.
import { createHash } from 'node:crypto'
import { mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inspectFile, inspectGlb } from './inspect-glb.mjs'
import { ALEXANDRIA_LIBRARIES } from './media-provision.mjs'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const USER_AGENT = 'HolodeckOpenAssets/1.0'
const MODELS = ALEXANDRIA_LIBRARIES.find(library => library.id === 'models')
const MAX_MODEL_BYTES = 256 * 1024 ** 2 // the media catalogue's own ceiling for a model
const POLY_HAVEN_LIMIT = 20 * 1024 ** 2
const PREVIEW_BYTES = 2 * 1024 ** 2

export const SETS = {
  eidoverse: { label: 'Eidoverse', license: 'CC0-1.0' },
  'poly-haven': { label: 'Poly Haven', license: 'CC0-1.0', licenseEvidence: 'https://polyhaven.com/license' },
}
export const POLY_HAVEN_ASSETS = {
  fern_02: 'Fern',
  potted_plant_02: 'Potted plant',
  painted_wooden_bench: 'Painted wooden bench',
  planter_pot_clay: 'Clay planter pot',
}

export function parseArgs(argv) {
  const options = { media: undefined, to: undefined, only: Object.keys(SETS), list: false, 'max-mb': undefined }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i], value = argv[i + 1]
    if (flag === '--list') { options.list = true; continue }
    if (!['--media', '--to', '--only', '--max-mb'].includes(flag) || value === undefined) throw new Error('Unknown or incomplete option: ' + flag)
    options[flag.slice(2)] = value; i++
  }
  if (typeof options.only === 'string') options.only = [...new Set(options.only.split(',').map(x => x.trim()).filter(Boolean))]
  if (!options.only.length || options.only.some(id => !Object.hasOwn(SETS, id))) throw new Error('--only accepts ' + Object.keys(SETS).join(', '))
  if (options['max-mb'] !== undefined) {
    const mb = Number(options['max-mb'])
    if (!Number.isSafeInteger(mb) || mb < 1 || mb > 256) throw new Error('--max-mb must be 1-256')
    options['max-mb'] = mb
  }
  if (options.list) return options
  if (options.media && options.to) throw new Error('Give --media or --to, not both')
  const target = options.media ?? options.to
  if (!target || !isAbsolute(target) && !/^\\\\[^\\]+\\[^\\]+/.test(target))
    throw new Error('Give --media <the folder media-provision wrote, e.g. D:\\holodeck-media> or --to <the 3D assets folder>')
  return options
}

/** The models from the recorded Eidoverse inventory: name, size and Git blob hash. */
export function eidoverseModels(inventory) {
  if (!inventory || typeof inventory.repository !== 'string' || !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(inventory.repository) ||
      typeof inventory.treeSha !== 'string' || !/^[a-f0-9]{40}$/.test(inventory.treeSha) || !Array.isArray(inventory.entries)) throw new Error('Invalid Eidoverse inventory')
  const files = []
  for (const entry of inventory.entries) {
    if (entry?.kind !== 'glb' || entry.status !== 'curation-candidate') continue
    const name = typeof entry.path === 'string' ? entry.path.split('/').pop() : ''
    if (!/^eidoverse\/assets\/models\/[A-Za-z0-9_.-]+\.glb$/.test(entry.path) || name.startsWith('.') ||
        !Number.isSafeInteger(entry.bytes) || entry.bytes < 20 || entry.bytes > MAX_MODEL_BYTES ||
        typeof entry.sourceBlobSha !== 'string' || !/^[a-f0-9]{40}$/.test(entry.sourceBlobSha) || files.some(file => file.name === name)) throw new Error('Invalid Eidoverse inventory entry')
    files.push({ name, path: entry.path, bytes: entry.bytes, blob: entry.sourceBlobSha })
  }
  if (!files.length) throw new Error('Eidoverse inventory lists no models')
  // Upstream's own preview render of a model, saved beside it as <model>_preview.jpg:
  // the Library shows it as that model's picture (no download of a large model needed).
  for (const entry of inventory.entries) {
    if (entry?.kind !== 'preview' || entry.status !== 'curation-candidate') continue
    const name = typeof entry.path === 'string' ? entry.path.split('/').pop() : ''
    const model = files.find(file => file.name === name.replace(/_preview\.jpg$/, '.glb'))
    if (!/^eidoverse\/assets\/models\/[A-Za-z0-9_.-]+_preview\.jpg$/.test(entry.path) || !model || model.preview ||
        !Number.isSafeInteger(entry.bytes) || entry.bytes < 4 || entry.bytes > PREVIEW_BYTES ||
        typeof entry.sourceBlobSha !== 'string' || !/^[a-f0-9]{40}$/.test(entry.sourceBlobSha)) throw new Error('Invalid Eidoverse inventory entry')
    model.preview = { name, path: entry.path, bytes: entry.bytes, blob: entry.sourceBlobSha }
  }
  return { repository: inventory.repository, commit: inventory.treeSha, files }
}

/**
 * Where the 3D assets library lives. From the media setup when it has one;
 * otherwise beside another Alexandria library the setup already grants, in
 * which case `add` is the library entry to record.
 */
export function modelsTarget(config) {
  const roots = Array.isArray(config?.roots) ? config.roots : []
  const models = roots.find(root => root?.id === MODELS.id && typeof root.root === 'string')
  if (models) return { folder: models.root }
  for (const library of ALEXANDRIA_LIBRARIES) {
    const root = roots.find(row => row?.id === library.id && typeof row.root === 'string' && Array.isArray(row.allowedUserIds))
    if (!root) continue
    let share = root.root.replace(/[\\/]+$/, '')
    let matched = true
    for (const part of [...library.folder].reverse()) {
      if (basename(share).toLowerCase() !== part) { matched = false; break }
      share = dirname(share)
    }
    if (!matched) continue
    const folder = join(share, ...MODELS.folder)
    return { folder, add: { id: MODELS.id, label: MODELS.label, root: folder, enabled: true, allowedUserIds: [...root.allowedUserIds],
      classification: 'reviewed-general', kinds: [...MODELS.kinds] } }
  }
  return undefined
}

const gitBlob = bytes => createHash('sha1').update('blob ' + bytes + '\0')

async function existingMatches(path, file) {
  const info = await stat(path).catch(() => null)
  if (!info?.isFile() || info.size !== file.bytes) return undefined
  const handle = await open(path, 'r')
  try {
    const blob = gitBlob(file.bytes), sha256 = createHash('sha256')
    for await (const chunk of handle.createReadStream({ autoClose: false })) { blob.update(chunk); sha256.update(chunk) }
    return blob.digest('hex') === file.blob ? sha256.digest('hex') : undefined
  } finally { await handle.close() }
}

/** One bounded HTTPS read from a fixed host; redirects are refused. */
async function fetchBytes(url, host, limit, request) {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:' || parsed.host !== host) throw new Error('Unexpected source address')
  const res = await request(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'error', signal: AbortSignal.timeout(120_000) })
  if (!res.ok) throw new Error('Source answered ' + res.status)
  const data = Buffer.from(await res.arrayBuffer())
  if (data.length > limit) throw new Error('Source exceeds byte budget')
  return data
}

/** Stream one inventoried model to disk; keep it only if size and Git blob hash match. */
async function fetchModel(source, file, folder, request) {
  const target = join(folder, file.name)
  const temp = join(folder, '.' + file.name + '.part-' + process.pid)
  let failure
  // The pinned commit first; the same blob from the default branch if GitHub
  // no longer serves that commit. Either way the bytes must match the hash.
  for (const ref of [source.commit, 'main']) {
    const url = 'https://raw.githubusercontent.com/' + source.repository.slice('https://github.com/'.length) + '/' + ref + '/' + file.path
    try {
      const res = await request(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'error', signal: AbortSignal.timeout(30 * 60_000) })
      if (!res.ok || !res.body) throw new Error('Source answered ' + res.status)
      const blob = gitBlob(file.bytes), sha256 = createHash('sha256')
      let written = 0
      const handle = await open(temp, 'w', 0o644)
      try {
        for await (const chunk of res.body) {
          written += chunk.length
          if (written > file.bytes) throw new Error('Source is larger than recorded')
          blob.update(chunk); sha256.update(chunk)
          await handle.write(chunk)
        }
        await handle.sync()
      } finally { await handle.close() }
      if (written !== file.bytes || blob.digest('hex') !== file.blob) throw new Error('Size or hash does not match the inventory')
      await unlink(target).catch(() => {})
      await rename(temp, target)
      return sha256.digest('hex')
    } catch (error) {
      failure = error
      await unlink(temp).catch(() => {})
    }
  }
  throw failure
}

function triangles(path) {
  try { return inspectFile(path, { sourceBundle: true }).estimatedDefinitionTriangles } catch { return null }
}

async function writeReceipt(folder, receipt) {
  const path = join(folder, 'receipt.json'), temp = join(folder, '.receipt.json.part-' + process.pid)
  await writeFile(temp, JSON.stringify(receipt, null, 2) + '\n', { mode: 0o644 })
  await unlink(path).catch(() => {})
  await rename(temp, path)
}

export async function fetchEidoverse(folder, inventory, { request = fetch, log = console.log, maxBytes = MAX_MODEL_BYTES } = {}) {
  const source = eidoverseModels(inventory)
  await mkdir(folder, { recursive: true })
  const done = [], failed = [], skipped = []
  let fetched = 0
  for (const file of source.files) {
    if (file.bytes > maxBytes) { skipped.push(file.name); continue }
    try {
      let sha256 = await existingMatches(join(folder, file.name), file)
      if (!sha256) {
        log('  fetching ' + file.name + ' (' + (file.bytes / 1024 ** 2).toFixed(1) + ' MB)')
        sha256 = await fetchModel(source, file, folder, request)
        fetched++
      }
      let picture
      if (file.preview) {
        // A missing picture never holds back its model; the model still shows a drawn one when small enough.
        try {
          if (!await existingMatches(join(folder, file.preview.name), file.preview)) await fetchModel(source, file.preview, folder, request)
          picture = file.preview.name
        } catch (error) { log('  no picture for ' + file.name + ': ' + (error instanceof Error ? error.message : String(error))) }
      }
      done.push({ name: file.name, bytes: file.bytes, sha256, sourceBlobSha: file.blob, triangles: triangles(join(folder, file.name)), ...picture ? { picture } : {} })
    } catch (error) {
      failed.push(file.name + ': ' + (error instanceof Error ? error.message : String(error)))
    }
  }
  await writeReceipt(folder, { schemaVersion: 1, set: 'eidoverse', label: SETS.eidoverse.label, source: source.repository, commit: source.commit,
    license: SETS.eidoverse.license, licenseEvidence: source.repository + '/blob/' + source.commit + '/CREDITS.md',
    fetchedBy: 'tools/open-assets.mjs', kindRobotsCatalogApproved: false, files: done })
  return { total: source.files.length, present: done.length, fetched, failed, skipped }
}

const align = (data, pad = 0) => data.length % 4 ? Buffer.concat([data, Buffer.alloc(4 - data.length % 4, pad)]) : data

/**
 * Pack a Poly Haven glTF (one external geometry buffer plus external images)
 * into a single GLB. Any other layout is refused rather than guessed at.
 */
export function packGlb(model, files) {
  const doc = JSON.parse(model.toString('utf8'))
  const buffers = doc.buffers
  if (!Array.isArray(buffers) || buffers.length !== 1 || !Object.hasOwn(files, buffers[0].uri)) throw new Error('Expected one verified external geometry buffer')
  const geometry = files[buffers[0].uri]
  if (geometry.length !== buffers[0].byteLength) throw new Error('Geometry buffer length mismatch')
  const parts = [align(geometry)]
  let length = parts[0].length
  const views = doc.bufferViews ??= []
  for (const image of doc.images ?? []) {
    const data = Object.hasOwn(files, image.uri) ? files[image.uri] : undefined
    if (!data) throw new Error('Image is not a verified source file')
    const mime = data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'image/jpeg'
      : data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'image/png' : undefined
    if (!mime) throw new Error('Unsupported image bytes')
    delete image.uri
    image.bufferView = views.length
    image.mimeType = mime
    views.push({ buffer: 0, byteOffset: length, byteLength: data.length })
    const padded = align(data)
    parts.push(padded); length += padded.length
  }
  doc.buffers = [{ byteLength: length }]
  const json = align(Buffer.from(JSON.stringify(doc)), 0x20)
  const header = Buffer.alloc(12), jsonHeader = Buffer.alloc(8), binHeader = Buffer.alloc(8)
  header.write('glTF', 0, 'latin1'); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + json.length + length, 8)
  jsonHeader.writeUInt32LE(json.length, 0); jsonHeader.write('JSON', 4, 'latin1')
  binHeader.writeUInt32LE(length, 0); binHeader.write('BIN\0', 4, 'latin1')
  return Buffer.concat([header, jsonHeader, json, binHeader, ...parts])
}

async function polyHavenModel(asset, request) {
  const meta = JSON.parse((await fetchBytes('https://api.polyhaven.com/files/' + asset, 'api.polyhaven.com', POLY_HAVEN_LIMIT, request)).toString('utf8'))
  const model = meta?.gltf?.['1k']?.gltf
  const includes = model?.include
  if (!model || !includes || typeof includes !== 'object' || Object.keys(includes).length > 12) throw new Error('Unexpected Poly Haven listing')
  const rows = [model, ...Object.values(includes)]
  if (rows.some(row => typeof row?.url !== 'string' || !Number.isSafeInteger(row.size) || row.size < 1 || row.size > POLY_HAVEN_LIMIT ||
      typeof row.md5 !== 'string' || !/^[a-f0-9]{32}$/.test(row.md5)) || rows.reduce((sum, row) => sum + row.size, 0) > POLY_HAVEN_LIMIT)
    throw new Error('Asset exceeds acquisition budget')
  const verified = async row => {
    const data = await fetchBytes(row.url, 'dl.polyhaven.org', row.size, request)
    if (data.length !== row.size || createHash('md5').update(data).digest('hex') !== row.md5) throw new Error('Source size or digest mismatch')
    return data
  }
  const files = {}
  for (const [name, row] of Object.entries(includes)) files[name] = await verified(row)
  const glb = packGlb(await verified(model), files)
  // The count is for the receipt only; the inspector measures plain triangle lists and may decline other valid meshes.
  let count = null
  try { count = inspectGlb(glb).estimatedDefinitionTriangles } catch {}
  return { glb, triangles: count, sourceFiles: Object.fromEntries(rows.map(row => [row.url, row.md5])) }
}

export async function fetchPolyHaven(folder, { request = fetch, log = console.log, assets = POLY_HAVEN_ASSETS } = {}) {
  await mkdir(folder, { recursive: true })
  const done = [], failed = []
  let fetched = 0
  for (const [asset, title] of Object.entries(assets)) {
    try {
      const name = asset + '.glb', target = join(folder, name)
      const { glb, triangles: count, sourceFiles } = await polyHavenModel(asset, request)
      const sha256 = createHash('sha256').update(glb).digest('hex')
      const current = await readFile(target).catch(() => undefined)
      if (!current || createHash('sha256').update(current).digest('hex') !== sha256) {
        log('  writing ' + name + ' (' + (glb.length / 1024 ** 2).toFixed(1) + ' MB)')
        const temp = join(folder, '.' + name + '.part-' + process.pid)
        await writeFile(temp, glb, { mode: 0o644 })
        await unlink(target).catch(() => {})
        await rename(temp, target)
        fetched++
      }
      done.push({ name, title, bytes: glb.length, sha256, triangles: count, source: 'https://polyhaven.com/a/' + asset, resolution: '1k', sourceFiles })
    } catch (error) {
      failed.push(asset + ': ' + (error instanceof Error ? error.message : String(error)))
    }
  }
  await writeReceipt(folder, { schemaVersion: 1, set: 'poly-haven', label: SETS['poly-haven'].label, source: 'https://polyhaven.com',
    license: SETS['poly-haven'].license, licenseEvidence: SETS['poly-haven'].licenseEvidence,
    fetchedBy: 'tools/open-assets.mjs', kindRobotsCatalogApproved: false, files: done })
  return { total: Object.keys(assets).length, present: done.length, fetched, failed, skipped: [] }
}

/**
 * Record a library in the media setup (after `afterId` when present); put the
 * old file back if the room service would refuse the new one. An entry whose id
 * is already there replaces it in place.
 */
export async function addLibrary(media, config, raw, entry, afterId = 'artwork') {
  const roots = [...config.roots]
  const existing = roots.findIndex(root => root?.id === entry.id)
  if (existing >= 0) roots.splice(existing, 1, entry)
  else {
    if (config.roots.length >= 32) throw new Error('The media setup already has 32 libraries')
    const after = roots.findIndex(root => root?.id === afterId)
    roots.splice(after < 0 ? roots.length : after + 1, 0, entry)
  }
  const configPath = join(media, 'media-config.json'), temp = configPath + '.tmp-' + process.pid
  await writeFile(temp, JSON.stringify({ ...config, roots }, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  await rename(temp, configPath)
  try {
    const { loadMediaCatalog } = await import('../apps/room-service/media-config.ts')
    const identity = { identify: async () => null, authorize: async () => false }
    if (!await loadMediaCatalog({ configPath, keyPath: join(media, 'media-id.key'), roomRoot: join(media, '.room-check'), tlsEnabled: true, identity }))
      throw new Error('not loaded')
  } catch {
    await writeFile(temp, raw, { flag: 'wx', mode: 0o600 })
    await rename(temp, configPath)
    throw new Error('The room service would not load the media setup with the ' + entry.label + ' library added; the setup was left as it was. Rerun media-provision instead.')
  }
}

/** Whether a folder can be used, and if not, the system's own reason. */
async function reach(folder) {
  try {
    const info = await stat(folder)
    return info.isDirectory() ? { ok: true } : { ok: false, reason: 'it is a file, not a folder' }
  } catch (error) {
    const code = error?.code ?? 'error'
    return { ok: false, missing: code === 'ENOENT', code, reason: code + (error?.message ? ': ' + String(error.message).split('\n')[0].slice(0, 200) : '') }
  }
}

export function unreachable(folder, why, options = {}) {
  const network = /^\\\\[^\\]+\\/.test(folder) || /^\/\/[^/]+\//.test(folder)
  const lines = ['The 3D assets folder is not reachable: ' + folder + ' (' + why.reason + ')']
  if (network && why.code !== 'ENOENT')
    lines.push('Windows cannot open that network share from this session. Check it with: Test-Path ' + folder.replace(/[\\/][^\\/]*$/, '') + ' and net use.',
      'If Alexandria answers on its Tailscale address, name the folder there instead, for example: node tools/open-assets.mjs --to \\\\100.89.251.10\\pc\\kindrobots\\3d-assets')
  else if (options.media) lines.push('Give the 3D assets folder directly with --to <folder> if it lives somewhere else.')
  return lines.join('\n')
}

export async function run(options, { request = fetch, log = console.log, inventoryPath = join(repo, 'docs', 'eidoverse-source-inventory.json') } = {}) {
  const inventory = JSON.parse(await readFile(inventoryPath, 'utf8'))
  if (options.list) {
    const models = eidoverseModels(inventory).files
    log(SETS.eidoverse.label + ': ' + models.length + ' models, ' + (models.reduce((sum, file) => sum + file.bytes, 0) / 1024 ** 3).toFixed(2) + ' GB, ' + SETS.eidoverse.license)
    for (const file of models) log('  ' + file.name + '  ' + (file.bytes / 1024 ** 2).toFixed(1) + ' MB')
    log(SETS['poly-haven'].label + ': ' + Object.keys(POLY_HAVEN_ASSETS).length + ' models, ' + SETS['poly-haven'].license)
    for (const [asset, title] of Object.entries(POLY_HAVEN_ASSETS)) log('  ' + asset + '.glb  ' + title)
    return { ok: true }
  }
  let folder = options.to, pending, config, raw
  if (options.media) {
    raw = await readFile(join(options.media, 'media-config.json'), 'utf8').catch(() => { throw new Error('No media-config.json in ' + options.media + '; run media-provision first, or give --to <the 3D assets folder>') })
    config = JSON.parse(raw)
    const target = modelsTarget(config)
    if (!target) throw new Error('Could not tell where the 3D assets folder is from this media setup; give --to <the 3D assets folder>')
    folder = target.folder
    pending = target.add
  }
  // Create the 3D assets folder itself when it is missing, but only beside a
  // kindrobots folder that is already there, never a new tree.
  const here = await reach(folder)
  if (here.missing) {
    const parent = await reach(dirname(folder))
    if (!parent.ok) throw new Error(unreachable(dirname(folder), parent, options))
    await mkdir(folder)
  } else if (!here.ok) throw new Error(unreachable(folder, here, options))
  log('3D assets folder: ' + folder)
  const results = {}
  if (options.only.includes('eidoverse')) {
    log(SETS.eidoverse.label + ':')
    results.eidoverse = await fetchEidoverse(join(folder, SETS.eidoverse.label), inventory, { request, log,
      maxBytes: options['max-mb'] ? options['max-mb'] * 1024 ** 2 : MAX_MODEL_BYTES })
  }
  if (options.only.includes('poly-haven')) {
    log(SETS['poly-haven'].label + ':')
    results['poly-haven'] = await fetchPolyHaven(join(folder, SETS['poly-haven'].label), { request, log })
  }
  let ok = true
  for (const [id, result] of Object.entries(results)) {
    log(SETS[id].label.padEnd(12) + result.present + ' of ' + result.total + ' models in place (' + result.fetched + ' fetched now)' +
      (result.skipped.length ? ', ' + result.skipped.length + ' over --max-mb left out' : ''))
    for (const line of result.failed) { ok = false; log('  could not fetch ' + line) }
  }
  if (pending) {
    await addLibrary(options.media, config, raw, pending)
    log('Added the 3D assets library to ' + join(options.media, 'media-config.json') + '. Restart Holodeck to load it, with your usual line:')
    log('  node tools/holodeck-up.mjs --media ' + options.media)
  }
  log('On the tablet: Library > All libraries > 3D assets, then the ' + Object.keys(results).map(id => SETS[id].label).join(' or ') + ' folder.')
  if (!ok) log('Some models could not be fetched; run the same command again to retry only those.')
  return { ok, folder, results, added: Boolean(pending) }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  Promise.resolve().then(() => run(parseArgs(process.argv.slice(2)))).then(result => { if (!result.ok) process.exitCode = 1 })
    .catch(error => { console.error('open-assets: ' + (error instanceof Error ? error.message : error)); process.exitCode = 1 })
}
