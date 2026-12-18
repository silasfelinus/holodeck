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
  { id: 'movies', label: 'Movies', folder: ['movies'], kinds: ['video'] },
  { id: 'tv', label: 'Television', folder: ['tv'], kinds: ['video'] },
  { id: 'musicvideos', label: 'Music videos', folder: ['musicvideos'], kinds: ['video'] },
  { id: 'pictures', label: 'Photos', folder: ['pictures'], kinds: ['image'] },
  { id: 'artwork', label: 'Kind Robots art', folder: ['kindrobots', 'images'], kinds: ['image'] },
  { id: 'music', label: 'Music', folder: ['music'], kinds: ['audio'] },
]

export function parseArgs(argv) {
  const options = { share: '\\\\192.168.7.172\\pc', only: undefined, out: undefined, users: undefined, check: true }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i], value = argv[i + 1]
    if (flag === '--no-check') { options.check = false; continue }
    if (!['--out', '--users', '--share', '--only'].includes(flag) || value === undefined) throw new Error('Unknown or incomplete option: ' + flag)
    options[flag.slice(2)] = value; i++
  }
  if (!options.out || !isAbsolute(options.out)) throw new Error('--out must be an absolute directory outside every media folder')
  const users = String(options.users ?? '').split(',').map(x => x.trim()).filter(Boolean).map(Number)
  if (!users.length || users.some(id => !Number.isSafeInteger(id) || id < 1)) throw new Error('--users must list Kind Robots user IDs, e.g. 1,2')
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
  }
  return { config: { schemaVersion: 1, roots, maxEntries: 250000, maxCachedEntries: 500000 }, skipped }
}

async function writeExclusive(path, data) {
  const handle = await open(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL, 0o600)
  try { await handle.writeFile(data); await handle.sync() } finally { await handle.close() }
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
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
  console.log('Room service startup check passed for ' + config.roots.length + ' libraries.')
  if (options.check) for (const root of config.roots) {
    const started = Date.now()
    try {
      const counts = await Promise.all(root.kinds.map(async kind => [kind, (await catalog.browse('operator-check', root.id, { kind, limit: 1 })).total]))
      console.log('  ' + root.label.padEnd(16) + counts.map(([kind, n]) => n + ' ' + kind).join(', ') + ' · indexed in ' + ((Date.now() - started) / 1000).toFixed(1) + 's')
    } catch (error) { console.log('  ' + root.label.padEnd(16) + 'could not be indexed: ' + (error instanceof Error ? error.message : 'unavailable')) }
  }
  console.log('Set on the room service, then restart it:')
  console.log('  HOLODECK_MEDIA_CONFIG=' + configPath)
  console.log('  HOLODECK_MEDIA_ID_KEY_FILE=' + keyPath)
}

if (import.meta.url === new URL(process.argv[1] ?? '', 'file:').href || process.argv[1]?.endsWith('media-provision.mjs')) {
  main().catch(error => { console.error('media-provision: ' + (error instanceof Error ? error.message : error)); process.exit(1) })
}
