#!/usr/bin/env node
// Operator tool: provision the room service's private media libraries from
// the Alexandria share in one command. Writes a version-1 media config and,
// only if absent, a 32-byte opaque-ID key; then loads the catalog exactly as
// the room service will and reports what each library holds. Never prints
// file paths beyond the library roots, never changes the share.
//
//   node tools/media-provision.mjs --out D:\holodeck-media --users 1,2
//   node tools/media-provision.mjs --out D:\holodeck-media --users 1,2 --share \\192.168.7.172\pc --only movies,tv,pictures   (home address instead of Tailscale)
//   node tools/media-provision.mjs --out D:\holodeck-media --users 1,2 --folder "Unreal exports=\\100.89.251.10\pc\unreal\exports"
import { randomBytes } from 'node:crypto'
import { constants } from 'node:fs'
import { mkdir, open, readdir, readFile, realpath, stat, writeFile, rename } from 'node:fs/promises'
import { isAbsolute, join, relative, sep } from 'node:path'
import { PrivateMediaCatalog, matureLibrary } from '../packages/media-catalog/index.ts'
import { loadMediaCatalog } from '../apps/room-service/media-config.ts'

// Owner direction 2026-12-16: selective general roots under Alexandria pc,
// not broad pc/personal access. Kind Robots art is its own library.
// Owner direction 2026-12-18: the mature genre folders inside movies/ are
// adult art films, not pornography. Each is its own library granted only to
// the listed adults, so a future child account added to Movies never sees
// them. Personal folders are separate opt-in libraries (--personal-users).
export const ALEXANDRIA_LIBRARIES = [
  { id: 'movies', label: 'Movies', folder: ['movies'], kinds: ['video'], arr: 'radarr',
    adult: [['sensual', 'Sensual'], ['animation_mature', 'Mature animation'], ['cinemax', 'Cinemax'], ['b-movie', 'B-movies']] },
  { id: 'tv', label: 'Television', folder: ['tv'], kinds: ['video'], arr: 'sonarr' },
  { id: 'musicvideos', label: 'Music videos', folder: ['musicvideos'], kinds: ['video'] },
  // Owner direction 2026-12-18: any common format in any folder. Phone photo
  // folders hold clips too, so walked photo and art folders list videos.
  { id: 'pictures', label: 'Photos', folder: ['pictures'], kinds: ['image', 'video', 'model'] },
  { id: 'artwork', label: 'Kind Robots art', folder: ['kindrobots', 'images'], kinds: ['image', 'video', 'model'] },
  // Owner direction 2026-12-18: 3D is the third private playback type, from
  // any folder. The house kit and other delivered assets live here.
  { id: 'models', label: '3D assets', folder: ['kindrobots', '3d-assets'], kinds: ['model', 'image'] },
  { id: 'music', label: 'Music', folder: ['music'], kinds: ['audio'] },
  // Owner direction 2026-12-22: "we use kapowarr for comics, and the folder is /pc/comics".
  { id: 'comics', label: 'Comics', folder: ['comics'], kinds: ['document'], arr: 'kapowarr' },
  // Owner direction 2026-12-23: audiobooks, "the folder is /pc/audiobooks" (tools/audiobookshelf-setup.mjs).
  { id: 'audiobooks', label: 'Audiobooks', folder: ['audiobooks'], kinds: ['audio'] },
]

// Owner direction 2026-12-18: mature audio stories in personal/silas/literotica
// are supported, but as their own library that exists only when the operator
// names who may hear it (--literotica-users).
// Owner direction 2026-12-18 (later the same day): the owner's own adult
// folders under personal/silas are supported too, each as its own library
// that exists only for the users named with --personal-users. Folder names are
// matched loosely (case, spaces, plurals) because they are typed by hand.
export const PERSONAL = [
  { id: 'personal-graphic-novels', label: 'Personal · Graphic novels', match: /^graphicnovels?$/, kinds: ['image'] },
  { id: 'personal-graphic-archive', label: 'Personal · Graphic archive', match: /^graphicarchives?$/, kinds: ['image'] },
  { id: 'personal-nhent', label: 'Personal · nhent', match: /^nhent(ai)?$/, kinds: ['image'], alsoAtShareRoot: true },
  { id: 'personal-3d', label: 'Personal · 3D video', match: /^(3d|vr)$/, kinds: ['video'], video: true },
  { id: 'personal-vids', label: 'Personal · Vids', match: /^vids?$/, kinds: ['video'], video: true },
  { id: 'personal-hentai', label: 'Personal · Hentai', match: /^hentai$/, kinds: ['video'], video: true },
  { id: 'personal-mega-hentai', label: 'Personal · Mega Hentai', match: /^megahentai$/, kinds: ['video'], video: true },
  { id: 'personal-arthouse', label: 'Personal · Arthouse', match: /^arthouse$/, kinds: ['video'], video: true },
  { id: 'personal-iphone', label: 'Personal · iPhone', match: /^iphone/, kinds: ['video'], video: true },
  { id: 'personal-parody', label: 'Personal · Parody', match: /^parod(y|ies)$/, kinds: ['video'], video: true },
]
const loose = name => name.toLowerCase().replace(/[^a-z0-9]/g, '')
const folders = async path => (await readdir(path, { withFileTypes: true }).catch(() => [])).filter(entry => entry.isDirectory()).map(entry => entry.name)

/** Resolve the PERSONAL list against what is really under <personal share>\silas. */
export async function personalLibraries(base, list = folders) {
  const silas = join(base, 'silas')
  const top = await list(silas), shareTop = await list(base)
  const videoName = top.find(name => /^videos?$/.test(loose(name)))
  const videoDir = videoName && join(silas, videoName)
  const inVideo = videoDir ? await list(videoDir) : []
  const found = [], missing = [], used = new Set()
  for (const library of PERSONAL) {
    const pick = (names, parent) => { const name = names.find(row => library.match.test(loose(row))); return name && join(parent, name) }
    const root = library.video ? (videoDir && pick(inVideo, videoDir)) : pick(top, silas) ?? (library.alsoAtShareRoot ? pick(shareTop, base) : undefined)
    if (root) { found.push({ ...library, root }); used.add(root) } else missing.push(library.label)
  }
  const other = inVideo.filter(name => !used.has(join(videoDir, name)))
  return { found, missing, other }
}

// Owner direction 2026-12-18: the media server plays any common format from
// any folder he grants. --folder adds one (for --users), --private-folder one
// for --personal-users only. Each holds every kind the catalog can play.
export const ALL_KINDS = ['image', 'video', 'audio', 'model', 'document']
const MAX_CUSTOM_FOLDERS = 16

/** "Label=path" or a bare path (labelled by its last folder). */
export function parseFolder(text, flag = '--folder') {
  const value = String(text ?? '').trim()
  const eq = value.indexOf('=')
  const path = (eq > 0 ? value.slice(eq + 1) : value).trim()
  let label = eq > 0 ? value.slice(0, eq).trim() : ''
  if (!path || !isAbsolute(path) && !/^\\\\[^\\]+\\[^\\]+/.test(path)) throw new Error(flag + ' needs an absolute folder, e.g. ' + flag + ' "Label=\\\\host\\share\\folder"')
  if (!label) label = path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? ''
  label = label.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 60).trim()
  if (!label) throw new Error(flag + ' needs a label: ' + flag + ' "Label=' + path + '"')
  return { label, path }
}

/** Stable catalog ID for a custom folder; the label may change without losing Recent. */
export function folderId(path, taken) {
  const slug = (path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'folder'
  let id = 'folder-' + slug, n = 2
  while (taken.has(id)) id = 'folder-' + slug + '-' + n++
  taken.add(id)
  return id
}

/** Custom folders an earlier run recorded, so a plain rerun keeps them. */
export function previousFolders(config) {
  const rows = []
  for (const root of Array.isArray(config?.roots) ? config.roots : [])
    if (typeof root?.id === 'string' && root.id.startsWith('folder-') && typeof root.root === 'string' && typeof root.label === 'string')
      rows.push({ label: root.label.replace(/^Private · /, ''), path: root.root, private: root.label.startsWith('Private · '), id: root.id,
        ...(root.mature === true ? { mature: true } : {}) })
  return rows
}

export const LITEROTICA = { id: 'literotica', label: 'Mature audio', folder: ['silas', 'literotica'], kinds: ['audio'] }

/** \\host\pc → \\host\personal (or //host/pc → //host/personal). */
export function personalShare(share) {
  const trimmed = share.replace(/[\\/]+$/, '')
  const cut = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'))
  return cut > 1 ? trimmed.slice(0, cut + 1) + 'personal' : undefined
}

export function parseArgs(argv) {
  // Owner direction 2026-12-21: reach Alexandria over Tailscale. The home
  // address stopped answering Ferngrotto, and every library went with it.
  const options = { share: '\\\\100.89.251.10\\pc', only: undefined, out: undefined, users: undefined, check: true, 'kr-origin': 'https://kindrobots.org' }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i], value = argv[i + 1]
    if (flag === '--no-check') { options.check = false; continue }
    if (flag === '--clear-folders') { options['clear-folders'] = true; continue }
    // --mature-folder is a private folder of adult material: the same people,
    // and hidden from directories until they turn mature on.
    if (flag === '--folder' || flag === '--private-folder' || flag === '--mature-folder') {
      if (value === undefined) throw new Error('Unknown or incomplete option: ' + flag)
      ;(options.folders ??= []).push({ ...parseFolder(value, flag), private: flag !== '--folder', ...(flag === '--mature-folder' ? { mature: true } : {}) }); i++; continue
    }
    if (!['--out', '--users', '--share', '--only', '--kr-origin', '--appdata', '--radarr', '--sonarr', '--radarr-key-file', '--sonarr-key-file', '--literotica-users', '--personal-users', '--personal-share'].includes(flag) || value === undefined) throw new Error('Unknown or incomplete option: ' + flag)
    options[flag.slice(2)] = value; i++
  }
  if (!options.out || !isAbsolute(options.out)) throw new Error('--out must be an absolute directory outside every media folder')
  const users = String(options.users ?? '').split(',').map(x => x.trim()).filter(Boolean)
  if (!users.length || users.some(u => !/^\d+$/.test(u) && !/^[A-Za-z0-9_.-]{1,64}$/.test(u))) throw new Error('--users must list Kind Robots user IDs or usernames, e.g. 1,superkate')
  options.users = [...new Set(users)]
  for (const flag of ['literotica-users', 'personal-users']) if (options[flag] !== undefined) {
    const listeners = String(options[flag]).split(',').map(x => x.trim()).filter(Boolean)
    if (!listeners.length || listeners.some(u => !/^\d+$/.test(u) && !/^[A-Za-z0-9_.-]{1,64}$/.test(u))) throw new Error('--' + flag + ' must list Kind Robots user IDs or usernames')
    options[flag] = [...new Set(listeners)]
  }
  if ((options.folders?.length ?? 0) > MAX_CUSTOM_FOLDERS) throw new Error('At most ' + MAX_CUSTOM_FOLDERS + ' custom folders')
  if (options.folders?.some(row => row.private) && !options['personal-users']) throw new Error('--private-folder and --mature-folder need --personal-users to say who may open them')
  const known = ALEXANDRIA_LIBRARIES.map(l => l.id)
  options.only = options.only ? String(options.only).split(',').map(x => x.trim()).filter(Boolean) : known
  if (options.only.some(id => !known.includes(id))) throw new Error('--only accepts ' + known.join(', '))
  return options
}

function inside(parent, child) {
  const path = relative(parent, child)
  return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep))
}

export async function buildConfig(options, exists = async path => (await stat(path).catch(() => null))?.isDirectory() ?? false, arr = {}, list = folders) {
  const roots = [], skipped = []
  for (const library of ALEXANDRIA_LIBRARIES.filter(l => options.only.includes(l.id))) {
    const root = join(options.share, ...library.folder)
    if (!(await exists(root))) { skipped.push(library.label); continue }
    const source = library.arr && arr[library.arr] ? { arr: { service: library.arr, url: arr[library.arr].url, keyFile: arr[library.arr].keyFile, base: root } } : {}
    roots.push({ id: library.id, label: library.label, root, enabled: true, allowedUserIds: options.users,
      classification: 'reviewed-general', kinds: library.kinds, ...source })
    for (const [folder, label] of library.adult ?? []) {
      const nested = join(root, folder)
      if (!(await exists(nested))) continue
      roots.push({ id: library.id + '-' + folder.replace(/_/g, '-'), label: library.label + ' · ' + label,
        root: nested, enabled: true, allowedUserIds: options.adults ?? options.users, classification: 'reviewed-general', kinds: library.kinds, mature: true, ...source })
    }
  }
  if (options['literotica-users']) {
    const base = options['personal-share'] ?? personalShare(options.share)
    const root = base && join(base, ...LITEROTICA.folder)
    if (root && await exists(root)) roots.push({ id: LITEROTICA.id, label: LITEROTICA.label, root, enabled: true,
      allowedUserIds: options['literotica-users'], classification: 'reviewed-general', kinds: LITEROTICA.kinds, mature: true })
    else skipped.push(LITEROTICA.label)
  }
  let personalOther = []
  if (options['personal-users']) {
    const base = options['personal-share'] ?? personalShare(options.share)
    const personal = base ? await personalLibraries(base, list) : { found: [], missing: PERSONAL.map(row => row.label), other: [] }
    for (const library of personal.found) roots.push({ id: library.id, label: library.label, root: library.root, enabled: true,
      allowedUserIds: options['personal-users'], classification: 'reviewed-general', kinds: library.kinds, mature: true })
    skipped.push(...personal.missing)
    personalOther = personal.other
  }
  const taken = new Set(roots.map(root => root.id))
  for (const folder of options.folders ?? []) {
    if (!(await exists(folder.path))) { skipped.push(folder.label + ' (' + folder.path + ')'); continue }
    if (roots.some(root => root.root.replace(/[\\/]+$/, '').toLowerCase() === folder.path.replace(/[\\/]+$/, '').toLowerCase()))
      throw new Error(folder.path + ' is already a library; pick a different folder')
    const id = folder.id && /^folder-[a-z0-9-]{1,56}$/.test(folder.id) && !taken.has(folder.id) ? (taken.add(folder.id), folder.id) : folderId(folder.path, taken)
    roots.push({ id, label: (folder.private ? 'Private · ' : '') + folder.label, root: folder.path, enabled: true,
      allowedUserIds: folder.private ? options['personal-users'] : options.users, classification: 'reviewed-general', kinds: [...ALL_KINDS],
      ...(folder.mature ? { mature: true } : {}) })
  }
  return { config: { schemaVersion: 1, roots, maxEntries: 250000, maxCachedEntries: 500000 }, skipped, personalOther }
}

/** Resolve usernames to Kind Robots user IDs via the public directory (exact match only). */
export async function resolveUsers(users, origin, request = fetch) {
  const ids = []
  for (const user of users) {
    if (/^\d+$/.test(user)) { const id = Number(user); if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid user ID ' + user); ids.push(id); continue }
    const res = await request(origin + '/api/users/directory?search=' + encodeURIComponent(user), { signal: AbortSignal.timeout(15000) })
    const body = res.ok ? await res.json() : {}
    const rows = Array.isArray(body.data) ? body.data : Array.isArray(body.users) ? body.users : []
    const match = rows.filter(row => typeof row?.username === 'string' && row.username.toLowerCase() === user.toLowerCase())
    if (match.length !== 1 || !Number.isSafeInteger(match[0].id)) throw new Error('Could not find Kind Robots user ' + user + '; pass the numeric ID instead')
    ids.push(match[0].id)
  }
  return [...new Set(ids)]
}

// Operator diagnosis: walk one folder with the catalog's own rules and say
// exactly which entry stops indexing, instead of an opaque failure.
export async function diagnose(folder, { maxDepth = 24, maxEntries = 250000, maxSeconds = 900, log = console.log } = {}) {
  const started = Date.now()
  const counts = { folders: 0, video: 0, image: 0, audio: 0, other: 0, hidden: 0, links: 0, hardLinked: 0, tooLarge: 0 }
  const problems = []
  const limits = { video: 32 * 1024 ** 3, image: 64 * 1024 ** 2, audio: 4 * 1024 ** 3 }
  const formats = { '.mp4': 'video', '.webm': 'video', '.mkv': 'video', '.mov': 'video', '.jpg': 'image', '.jpeg': 'image', '.png': 'image',
    '.webp': 'image', '.avif': 'image', '.gif': 'image', '.heic': 'image', '.heif': 'image', '.mp3': 'audio', '.m4a': 'audio', '.m4b': 'audio', '.aac': 'audio', '.flac': 'audio', '.ogg': 'audio', '.opus': 'audio', '.wav': 'audio' }
  const { lstat, opendir } = await import('node:fs/promises')
  const { extname } = await import('node:path')
  const root = await realpath(folder)
  let visited = 0, beat = Date.now(), stopped = ''
  const rel = path => relative(root, path) || '.'
  const note = (what, path, detail = '') => { if (problems.length < 25) problems.push(what + ': ' + rel(path) + (detail ? ' (' + detail + ')' : '')) }
  const walk = async (directory, depth) => {
    if (stopped) return
    try {
      const canonical = await realpath(directory)
      if (relative(directory, canonical) !== '') note('resolves elsewhere (junction, case or name mangling)', directory, 'reported as ' + JSON.stringify(rel(canonical)))
    } catch (error) { note('cannot resolve folder', directory, error.code ?? error.message); return }
    counts.folders++
    let listing
    try { listing = await opendir(directory) } catch (error) { note('cannot list folder', directory, error.code ?? error.message); return }
    for await (const entry of listing) {
      if (++visited > maxEntries) { stopped = 'more than ' + maxEntries + ' files and folders'; return }
      if ((Date.now() - started) / 1000 > maxSeconds) { stopped = 'time limit ' + maxSeconds + 's'; return }
      if (Date.now() - beat > 5000) { beat = Date.now(); log('  … ' + visited + ' entries, ' + counts.video + ' video, ' + counts.image + ' image after ' + Math.round((beat - started) / 1000) + 's') }
      if (entry.name.startsWith('.') || /[\x00-\x1f\x7f]/.test(entry.name)) { counts.hidden++; continue }
      const target = join(directory, entry.name)
      let info
      try { info = await lstat(target) } catch (error) { note('cannot read', target, error.code ?? error.message); continue }
      if (info.isSymbolicLink() || entry.isSymbolicLink()) { counts.links++; continue }
      if (info.isDirectory()) {
        if (depth >= maxDepth) { note('nested deeper than ' + maxDepth + ' folders (stops the whole library)', target); stopped = 'nesting limit'; return }
        await walk(target, depth + 1); continue
      }
      const kind = formats[extname(entry.name).toLowerCase()]
      if (!kind) { counts.other++; continue }
      if (info.nlink !== 1) { counts.hardLinked++; if (counts.hardLinked <= 3) note('skipped: hard-linked file (nlink ' + info.nlink + ')', target); continue }
      if (info.size > limits[kind]) { counts.tooLarge++; continue }
      try {
        const canonical = await realpath(target)
        if (relative(target, canonical) !== '') { note('file resolves elsewhere', target, 'reported as ' + JSON.stringify(rel(canonical))); continue }
      } catch (error) { note('cannot resolve file', target, error.code ?? error.message); continue }
      counts[kind]++
    }
  }
  await walk(root, 0)
  return { counts, problems, visited, seconds: (Date.now() - started) / 1000, stopped }
}

/** Read a Radarr/Sonarr config.xml (port, URL base, SSL, API key). */
export function parseArrConfig(xml) {
  const tag = name => new RegExp('<' + name + '>([^<]*)</' + name + '>', 'i').exec(xml)?.[1]?.trim()
  const key = tag('ApiKey'), port = Number(tag('Port')), ssl = /^true$/i.test(tag('EnableSsl') ?? ''), sslPort = Number(tag('SslPort'))
  const base = (tag('UrlBase') ?? '').replace(/^\/*/, '/').replace(/\/+$/, '')
  if (!key || !/^[A-Za-z0-9]{16,64}$/.test(key) || !Number.isSafeInteger(port) || port < 1) return undefined
  return { key, port: ssl && Number.isSafeInteger(sslPort) && sslPort > 0 ? sslPort : port, scheme: ssl ? 'https' : 'http', base: base === '/' ? '' : base }
}

/** Find Radarr/Sonarr on Alexandria: their own config.xml via the appdata share, then check the API. */
export async function detectArr(service, options, out, request = fetch, read = path => readFile(path, 'utf8')) {
  const host = /^\\\\([^\\]+)\\/.exec(options.share)?.[1] ?? /^\/\/([^/]+)\//.exec(options.share)?.[1]
  let url = options[service], key
  const keyFile = options[service + '-key-file']
  if (keyFile) key = (await read(keyFile)).trim()
  if (!key || !url) {
    const appdata = options.appdata ?? (host ? '\\\\' + host + '\\appdata' : undefined)
    for (const folder of appdata ? [service, 'binhex-' + service, service[0].toUpperCase() + service.slice(1)] : []) {
      const found = parseArrConfig(await read(join(appdata, folder, 'config.xml')).catch(() => ''))
      if (!found) continue
      key ??= found.key
      url ??= found.scheme + '://' + host + ':' + found.port + found.base
      break
    }
  }
  if (!key || !url) return { reason: 'no ' + service + ' config found (pass --' + service + ' URL and --' + service + '-key-file)' }
  try {
    const res = await request(url.replace(/\/+$/, '') + '/api/v3/system/status', { headers: { 'X-Api-Key': key }, signal: AbortSignal.timeout(15000) })
    if (!res.ok) return { reason: service + ' at ' + url + ' answered ' + res.status }
    const status = await res.json().catch(() => ({}))
    const file = join(out, service + '.key')
    const temp = file + '.tmp-' + process.pid
    await writeFile(temp, key, { flag: 'wx', mode: 0o600 })
    await rename(temp, file)
    return { url: url.replace(/\/+$/, ''), keyFile: file, version: typeof status.version === 'string' ? status.version : '' }
  } catch (error) { return { reason: service + ' at ' + url + ' unreachable (' + (error?.cause?.code ?? error?.name ?? 'error') + ')' } }
}

/** The Radarr/Sonarr URL and key file an earlier run of this tool recorded, if any. */
export function previousArr(config, service) {
  for (const root of Array.isArray(config?.roots) ? config.roots : []) {
    const arr = root?.arr
    if (arr?.service === service && typeof arr.url === 'string' && /^https?:\/\//.test(arr.url) && typeof arr.keyFile === 'string') return { url: arr.url, keyFile: arr.keyFile }
  }
  return undefined
}

async function writeExclusive(path, data) {
  const handle = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL, 0o600)
  try { await handle.writeFile(data); await handle.sync() } finally { await handle.close() }
}

async function main() {
  const argv = process.argv.slice(2)
  if (argv[0] === '--diagnose') {
    if (!argv[1] || !isAbsolute(argv[1])) throw new Error('Usage: --diagnose <absolute library folder>')
    console.log('Walking ' + argv[1] + ' with the catalog rules (read-only)…')
    const result = await diagnose(argv[1])
    console.log('Folders ' + result.counts.folders + ' · video ' + result.counts.video + ' · image ' + result.counts.image + ' · audio ' + result.counts.audio +
      ' · other ' + result.counts.other + ' · hidden ' + result.counts.hidden + ' · links ' + result.counts.links + ' · hard-linked ' + result.counts.hardLinked +
      ' · too large ' + result.counts.tooLarge + ' · ' + result.visited + ' entries in ' + result.seconds.toFixed(1) + 's')
    if (result.stopped) console.log('Stopped: ' + result.stopped)
    console.log(result.problems.length ? 'Problems:\n  ' + result.problems.join('\n  ') : 'No problems found.')
    return
  }
  const options = parseArgs(argv)
  options.users = await resolveUsers(options.users, options['kr-origin'])
  console.log('Access for Kind Robots user IDs ' + options.users.join(', '))
  if (options['literotica-users']) {
    options['literotica-users'] = await resolveUsers(options['literotica-users'], options['kr-origin'])
    console.log('Mature audio only for Kind Robots user IDs ' + options['literotica-users'].join(', '))
  }
  if (options['personal-users']) {
    options['personal-users'] = await resolveUsers(options['personal-users'], options['kr-origin'])
    console.log('Personal libraries only for Kind Robots user IDs ' + options['personal-users'].join(', '))
  }
  await mkdir(options.out, { recursive: true })
  const out = await realpath(options.out)
  const arr = {}
  // A rerun reuses the Radarr/Sonarr this tool found last time, so a later
  // run without --radarr/--sonarr flags never falls back to walking 13,000 films.
  let earlier = {}
  try { earlier = JSON.parse(await readFile(join(out, 'media-config.json'), 'utf8')) } catch {}
  for (const service of ['radarr', 'sonarr']) {
    let found = await detectArr(service, options, out)
    const prior = previousArr(earlier, service)
    if (!found.url && prior && !options[service] && !options[service + '-key-file']) {
      const reused = await detectArr(service, { ...options, [service]: prior.url, [service + '-key-file']: prior.keyFile }, out)
      if (reused.url) { found = reused; console.log('Reusing the ' + service + ' recorded by the last run') }
    }
    if (found.url) { arr[service] = found; console.log('Using ' + service + (found.version ? ' ' + found.version : '') + ' at ' + found.url + ' for the library index') }
    else console.log('Not using ' + service + ': ' + found.reason + '; that library falls back to walking the share (slow over Tailscale)')
  }
  // Kapowarr is connected by tools/kapowarr-setup.mjs, and stays connected here.
  const kapowarr = previousArr(earlier, 'kapowarr')
  if (kapowarr && await readFile(kapowarr.keyFile).then(() => true, () => false)) { arr.kapowarr = kapowarr; console.log('Keeping kapowarr at ' + kapowarr.url + ' for the comics index') }
  // Custom folders carry over from the last run unless this run names its own
  // (or --clear-folders), so a plain rerun never drops a granted folder.
  const allPrior = previousFolders(earlier)
  const priorFolders = allPrior.filter(row => !row.private || options['personal-users'])
  if (!options.folders && !options['clear-folders'] && priorFolders.length < allPrior.length)
    console.log('Not keeping private folders from the last run without --personal-users: ' + allPrior.filter(row => !priorFolders.includes(row)).map(row => row.label).join(', '))
  if (!options.folders && !options['clear-folders'] && priorFolders.length) {
    options.folders = priorFolders
    console.log('Keeping custom folders from the last run: ' + priorFolders.map(row => row.label).join(', ') + ' (--clear-folders drops them)')
  } else if (options.folders) {
    for (const row of options.folders) row.id = priorFolders.find(prior => prior.path.toLowerCase() === row.path.toLowerCase())?.id
  }
  const { config, skipped, personalOther } = await buildConfig(options, undefined, arr)
  // Preserve a deliberately configured owner. Never infer one from the ACL,
  // including when a provisioner command happens to name only one listener.
  if (Number.isSafeInteger(earlier.adultOwnerUserId) && earlier.adultOwnerUserId > 0)
    config.adultOwnerUserId = earlier.adultOwnerUserId
  const custom = config.roots.filter(root => root.id.startsWith('folder-'))
  if (custom.length) console.log('Custom folders (every image, video, audio and 3D format): ' + custom.map(root => root.label + ' (' + root.root + ')').join(', '))
  const personal = config.roots.filter(root => root.id.startsWith('personal-'))
  if (personal.length) console.log('Personal libraries: ' + personal.map(root => root.label.replace('Personal · ', '') + ' (' + root.root + ')').join(', '))
  if (personalOther.length) console.log('Other folders in the personal video folder, not configured: ' + personalOther.join(', '))
  // The admin-only Unreal vault library (tools/unreal-library.mjs) is not an
  // Alexandria folder; a rerun keeps it while its folder is reachable.
  const vaultLibrary = (Array.isArray(earlier?.roots) ? earlier.roots : []).find(root => root?.id === 'unreal-vault' && root.adminOnly === true && typeof root.root === 'string')
  if (vaultLibrary && (await stat(vaultLibrary.root).catch(() => null))?.isDirectory() && config.roots.length < 32) {
    config.roots.push(vaultLibrary)
    console.log('Keeping the ' + vaultLibrary.label + ' library from the last run (' + vaultLibrary.root + ')')
  }
  config.snapshotMs = 30 * 60 * 1000
  // Indexes are saved here so the room service starts with them and only
  // refreshes in the background (walked libraries daily, Radarr/Sonarr half-hourly).
  config.indexDir = join(out, 'index')
  config.walkSnapshotMs = 24 * 60 * 60 * 1000
  await mkdir(config.indexDir, { recursive: true })
  if (!config.roots.length) throw new Error('None of the Alexandria library folders are reachable under ' + options.share)
  for (const root of config.roots) if (inside(await realpath(root.root), out)) throw new Error('--out must not be inside ' + root.label)
  const configPath = join(out, 'media-config.json'), keyPath = join(out, 'media-id.key')
  // The key gives every film and photo its stable opaque ID (Recent and resume
  // depend on it). Create once; never rotate silently.
  const key = await stat(keyPath).catch(() => null)
  if (!key) await writeExclusive(keyPath, randomBytes(32))
  else if (!key.isFile() || key.size !== 32) throw new Error('Existing media-id.key is not a 32-byte key; move it aside first')
  const temp = configPath + '.tmp-' + process.pid
  await writeFile(temp, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  await rename(temp, configPath)
  console.log('Wrote ' + configPath + (key ? ' (kept existing key)' : ' and a new media-id.key'))
  if (skipped.length) console.log('Not found, skipped: ' + skipped.join(', '))
  // Validate with the room service's own startup loader, then count what each
  // library actually holds using an operator-local identity (no network).
  // Counts run as a user the library is actually granted to.
  const identity = { identify: async bearer => /^operator-check:\d+$/.test(bearer) ? { id: Number(bearer.slice(15)), admin: true } : null, authorize: async () => false, showsMature: async () => true }
  const room = join(out, '.room-check')
  const catalog = await loadMediaCatalog({ configPath, keyPath, roomRoot: room, tlsEnabled: true, identity })
  if (!(catalog instanceof PrivateMediaCatalog)) throw new Error('Room service would not load this configuration')
  console.log('Room service startup check passed for ' + config.roots.filter(root => root.enabled).length + ' libraries.')
  const adults = config.roots.filter(root => root.id.startsWith('movies-'))
  if (adults.length) console.log('Separate adult genre libraries: ' + adults.map(root => root.label).join(', '))
  if (options.check) for (const root of config.roots.filter(root => root.enabled)) {
    const adult = matureLibrary(root)
    const actor = adult ? config.adultOwnerUserId : root.allowedUserIds[0]
    if (adult && (actor === undefined || !root.allowedUserIds.includes(actor))) {
      console.log('  ' + root.label.padEnd(28) + 'not indexed: no configured adult owner on its allowlist')
      continue
    }
    const started = Date.now()
    console.log('  ' + root.label.padEnd(28) + 'indexing… (a saved index is reused; a first walk of a big library over Tailscale takes minutes)')
    try {
      await catalog.prewarm(root.id)
      const counts = await Promise.all(root.kinds.map(async kind => [kind, (await catalog.browse('operator-check:' + actor, root.id, { kind, limit: 1 })).total]))
      console.log('  ' + root.label.padEnd(28) + counts.map(([kind, n]) => n + ' ' + kind).join(', ') + ' · indexed in ' + ((Date.now() - started) / 1000).toFixed(1) + 's')
    } catch (error) {
      const detail = error instanceof Error ? [error.name, error.code, error.message].filter(Boolean).join(' ') : String(error)
      console.log('  ' + root.label.padEnd(28) + 'could not be indexed after ' + ((Date.now() - started) / 1000).toFixed(1) + 's: ' + (detail || 'no detail') +
        '\n' + ' '.repeat(18) + 'run: node tools/media-provision.mjs --diagnose ' + root.root)
    }
  }
  console.log('Indexes saved in ' + config.indexDir + '; the room service starts from them and refreshes in the background.')
  console.log('Set on the room service, then restart it:')
  console.log('  HOLODECK_MEDIA_CONFIG=' + configPath)
  console.log('  HOLODECK_MEDIA_ID_KEY_FILE=' + keyPath)
}

if (import.meta.url === new URL(process.argv[1] ?? '', 'file:').href || process.argv[1]?.endsWith('media-provision.mjs')) {
  main().catch(error => { console.error('media-provision: ' + (error instanceof Error ? error.message : error)); process.exitCode = 1 })
}
