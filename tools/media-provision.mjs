#!/usr/bin/env node
// Operator tool: provision the room service's private media libraries from
// the Alexandria share in one command. Writes a version-1 media config and,
// only if absent, a 32-byte opaque-ID key; then loads the catalog exactly as
// the room service will and reports what each library holds. Never prints
// file paths beyond the library roots, never changes the share.
//
//   node tools/media-provision.mjs --out D:\holodeck-media --users 1,2
//   node tools/media-provision.mjs --out D:\holodeck-media --users 1,2 --share \\192.168.7.172\pc --only movies,tv,pictures
import { randomBytes } from 'node:crypto'
import { constants } from 'node:fs'
import { mkdir, open, realpath, stat, writeFile, rename } from 'node:fs/promises'
import { isAbsolute, join, relative, sep } from 'node:path'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { loadMediaCatalog } from '../apps/room-service/media-config.ts'

// Owner direction 2026-12-16: selective general roots under Alexandria pc,
// not broad pc/personal access. Kind Robots art is its own library.
export const ALEXANDRIA_LIBRARIES = [
  // Mature genre folders sit inside movies/. They are configured as disabled,
  // restricted nested roots so the general Movies library can never list or
  // stream them, until a verified maturity access contract exists.
  { id: 'movies', label: 'Movies', folder: ['movies'], kinds: ['video'],
    restricted: [['sensual'], ['animation_mature'], ['cinemax']] },
  { id: 'tv', label: 'Television', folder: ['tv'], kinds: ['video'] },
  { id: 'musicvideos', label: 'Music videos', folder: ['musicvideos'], kinds: ['video'] },
  { id: 'pictures', label: 'Photos', folder: ['pictures'], kinds: ['image'] },
  { id: 'artwork', label: 'Kind Robots art', folder: ['kindrobots', 'images'], kinds: ['image'] },
  { id: 'music', label: 'Music', folder: ['music'], kinds: ['audio'] },
]

export function parseArgs(argv) {
  const options = { share: '\\\\192.168.7.172\\pc', only: undefined, out: undefined, users: undefined, check: true, 'kr-origin': 'https://kindrobots.org' }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i], value = argv[i + 1]
    if (flag === '--no-check') { options.check = false; continue }
    if (!['--out', '--users', '--share', '--only', '--kr-origin'].includes(flag) || value === undefined) throw new Error('Unknown or incomplete option: ' + flag)
    options[flag.slice(2)] = value; i++
  }
  if (!options.out || !isAbsolute(options.out)) throw new Error('--out must be an absolute directory outside every media folder')
  const users = String(options.users ?? '').split(',').map(x => x.trim()).filter(Boolean)
  if (!users.length || users.some(u => !/^\d+$/.test(u) && !/^[A-Za-z0-9_.-]{1,64}$/.test(u))) throw new Error('--users must list Kind Robots user IDs or usernames, e.g. 1,superkate')
  options.users = [...new Set(users)]
  const known = ALEXANDRIA_LIBRARIES.map(l => l.id)
  options.only = options.only ? String(options.only).split(',').map(x => x.trim()).filter(Boolean) : known
  if (options.only.some(id => !known.includes(id))) throw new Error('--only accepts ' + known.join(', '))
  return options
}

function inside(parent, child) {
  const path = relative(parent, child)
  return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep))
}

export async function buildConfig(options, exists = async path => (await stat(path).catch(() => null))?.isDirectory() ?? false) {
  const roots = [], skipped = []
  for (const library of ALEXANDRIA_LIBRARIES.filter(l => options.only.includes(l.id))) {
    const root = join(options.share, ...library.folder)
    if (!(await exists(root))) { skipped.push(library.label); continue }
    roots.push({ id: library.id, label: library.label, root, enabled: true, allowedUserIds: options.users,
      classification: 'reviewed-general', kinds: library.kinds })
    for (const folder of library.restricted ?? []) {
      const nested = join(root, ...folder)
      if (!(await exists(nested))) continue
      roots.push({ id: library.id + '-' + folder.join('-').replace(/_/g, '-'), label: library.label + ' · ' + folder.join('/') + ' (restricted)',
        root: nested, enabled: false, allowedUserIds: [], classification: 'restricted', kinds: library.kinds })
    }
  }
  return { config: { schemaVersion: 1, roots, maxEntries: 250000, maxCachedEntries: 500000 }, skipped }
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
  const limits = { video: 32 * 1024 ** 3, image: 64 * 1024 ** 2, audio: 512 * 1024 ** 2 }
  const formats = { '.mp4': 'video', '.webm': 'video', '.mkv': 'video', '.mov': 'video', '.jpg': 'image', '.jpeg': 'image', '.png': 'image',
    '.webp': 'image', '.avif': 'image', '.gif': 'image', '.mp3': 'audio', '.m4a': 'audio', '.aac': 'audio', '.flac': 'audio', '.ogg': 'audio', '.opus': 'audio', '.wav': 'audio' }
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
  await mkdir(options.out, { recursive: true })
  const out = await realpath(options.out)
  const { config, skipped } = await buildConfig(options)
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
  const actor = options.users[0]
  const identity = { identify: async bearer => bearer === 'operator-check' ? { id: actor, admin: true } : null, authorize: async () => false }
  const room = join(out, '.room-check')
  const catalog = await loadMediaCatalog({ configPath, keyPath, roomRoot: room, tlsEnabled: true, identity })
  if (!(catalog instanceof PrivateMediaCatalog)) throw new Error('Room service would not load this configuration')
  console.log('Room service startup check passed for ' + config.roots.filter(root => root.enabled).length + ' libraries.')
  const fenced = config.roots.filter(root => !root.enabled)
  if (fenced.length) console.log('Fenced off as restricted (never listed or streamed): ' + fenced.map(root => root.label).join(', '))
  if (options.check) for (const root of config.roots.filter(root => root.enabled)) {
    const started = Date.now()
    console.log('  ' + root.label.padEnd(16) + 'indexing… (large libraries over Tailscale can take minutes)')
    try {
      const counts = await Promise.all(root.kinds.map(async kind => [kind, (await catalog.browse('operator-check', root.id, { kind, limit: 1 })).total]))
      console.log('  ' + root.label.padEnd(16) + counts.map(([kind, n]) => n + ' ' + kind).join(', ') + ' · indexed in ' + ((Date.now() - started) / 1000).toFixed(1) + 's')
    } catch (error) {
      const detail = error instanceof Error ? [error.name, error.code, error.message].filter(Boolean).join(' ') : String(error)
      console.log('  ' + root.label.padEnd(16) + 'could not be indexed after ' + ((Date.now() - started) / 1000).toFixed(1) + 's: ' + (detail || 'no detail') +
        '\n' + ' '.repeat(18) + 'run: node tools/media-provision.mjs --diagnose ' + root.root)
    }
  }
  console.log('Set on the room service, then restart it:')
  console.log('  HOLODECK_MEDIA_CONFIG=' + configPath)
  console.log('  HOLODECK_MEDIA_ID_KEY_FILE=' + keyPath)
}

if (import.meta.url === new URL(process.argv[1] ?? '', 'file:').href || process.argv[1]?.endsWith('media-provision.mjs')) {
  main().catch(error => { console.error('media-provision: ' + (error instanceof Error ? error.message : error)); process.exit(1) })
}
