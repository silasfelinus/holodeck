import { open, lstat, realpath } from 'node:fs/promises'
import { constants } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { PrivateMediaCatalog } from '../../packages/media-catalog/index.ts'
import { shelfUrl, validShelfKey } from '../../packages/media-catalog/audiobookshelf.ts'
import type { AudiobookshelfLink } from '../../packages/media-catalog/audiobookshelf.ts'
import { jellyfinUrl, validJellyfinKey } from '../../packages/media-catalog/jellyfin.ts'
import type { JellyfinSource } from '../../packages/media-catalog/jellyfin.ts'
import { arrUrl } from '../../packages/media-catalog/arr.ts'
import type { YacLink } from '../../packages/media-catalog/yacreader.ts'
import { plexUrl, validPlexToken } from '../../packages/media-catalog/plex.ts'
import type { PlexSource } from '../../packages/media-catalog/plex.ts'
import type { IdentityAdapter } from '../../packages/kr-adapter/index.ts'

type CatalogOptions = Parameters<typeof PrivateMediaCatalog.create>[0]
type Root = CatalogOptions['roots'][number]
type Startup = {
  configPath?: string
  keyPath?: string
  roomRoot: string
  tlsEnabled: boolean
  identity: IdentityAdapter
  comicArchiver?: CatalogOptions['comicArchiver']
}
function invalid(): never { throw new Error('Invalid private media startup configuration') }
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid()
  return value as Record<string, unknown>
}
function keys(value: Record<string, unknown>, allowed: string[], required: string[]) {
  if (Object.keys(value).some(k => !allowed.includes(k)) ||
      required.some(k => !Object.hasOwn(value, k))) invalid()
}
function contains(parent: string, child: string) {
  const path = relative(parent, child)
  return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep))
}
async function boundedFile(path: string, maxBytes: number) {
  if (!isAbsolute(path)) invalid()
  const canonical = await realpath(path)
  const initial = await lstat(path)
  if (relative(path, canonical) !== '' || initial.isSymbolicLink() ||
      !initial.isFile() || initial.nlink !== 1 || initial.size < 1 || initial.size > maxBytes) invalid()
  const handle = await open(canonical, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
  try {
    const before = await handle.stat()
    if (before.dev !== initial.dev || before.ino !== initial.ino ||
        before.size !== initial.size || before.mtimeMs !== initial.mtimeMs) invalid()
    const data = Buffer.alloc(before.size)
    let offset = 0
    while (offset < data.length) {
      const { bytesRead } = await handle.read(data, offset, data.length - offset, offset)
      if (!bytesRead) invalid()
      offset += bytesRead
    }
    const after = await handle.stat()
    if (after.size !== before.size || after.mtimeMs !== before.mtimeMs ||
        relative(canonical, await realpath(path)) !== '') invalid()
    return { canonical, data }
  } finally { await handle.close() }
}

// Jellyfin is an extra (tools/jellyfin-setup.mjs writes this file beside the
// configuration). Without it, or with one that is not right, every library
// still opens; the room service never fails to start over it.
async function jellyfinSetting(configPath: string): Promise<JellyfinSource | undefined> {
  const path = join(dirname(configPath), 'jellyfin.json')
  if (!await lstat(path).catch(() => undefined)) return undefined
  try {
    const file = await boundedFile(path, 1024)
    try {
      const value = record(JSON.parse(file.data.toString('utf8')))
      keys(value, ['url', 'key'], ['url', 'key'])
      if (typeof value.url !== 'string' || !validJellyfinKey(value.key)) return invalid()
      return { url: jellyfinUrl(value.url), key: value.key }
    } finally { file.data.fill(0) }
  } catch { console.warn('Jellyfin is not used: its setting could not be read. Run tools/jellyfin-setup.mjs again.'); return undefined }
}

// YACReader is an extra in the same way (tools/yacreader-setup.mjs): without
// it Holodeck keeps everyone's place in their comics itself.
async function yacreaderSetting(configPath: string): Promise<YacLink | undefined> {
  const path = join(dirname(configPath), 'yacreader.json')
  if (!await lstat(path).catch(() => undefined)) return undefined
  try {
    const file = await boundedFile(path, 1024)
    const value = record(JSON.parse(file.data.toString('utf8')))
    keys(value, ['url', 'userId'], ['url', 'userId'])
    if (typeof value.url !== 'string' || !Number.isSafeInteger(value.userId) || (value.userId as number) < 1) return invalid()
    return { url: arrUrl(value.url), userId: value.userId as number }
  } catch { console.warn('YACReader is not used: its setting could not be read. Run tools/yacreader-setup.mjs again.'); return undefined }
}

// Audiobookshelf is an extra in the same way (tools/audiobookshelf-setup.mjs):
// without it the audiobook folder is read as it is and Holodeck keeps places.
async function audiobookshelfSetting(configPath: string): Promise<AudiobookshelfLink | undefined> {
  const path = join(dirname(configPath), 'audiobookshelf.json')
  if (!await lstat(path).catch(() => undefined)) return undefined
  try {
    const file = await boundedFile(path, 64 * 1024)
    try {
      const value = record(JSON.parse(file.data.toString('utf8')))
      keys(value, ['url', 'listeners'], ['url', 'listeners'])
      if (typeof value.url !== 'string' || !Array.isArray(value.listeners) || !value.listeners.length) return invalid()
      const listeners = value.listeners.map(raw => {
        const row = record(raw)
        keys(row, ['userId', 'key'], ['userId', 'key'])
        if (!Number.isSafeInteger(row.userId) || (row.userId as number) < 1 || !validShelfKey(row.key)) return invalid()
        return { userId: row.userId as number, key: row.key }
      })
      if (new Set(listeners.map(row => row.userId)).size !== listeners.length) return invalid()
      return { url: shelfUrl(value.url), listeners }
    } finally { file.data.fill(0) }
  } catch { console.warn('Audiobookshelf is not used: its setting could not be read. Run tools/audiobookshelf-setup.mjs again.'); return undefined }
}

// Plex is an extra too (tools/plex-setup.mjs): one sign-in for each Kind
// Robots account that linked its own, kept beside the configuration.
export async function plexSetting(configPath: string | undefined): Promise<PlexSource | undefined> {
  if (!configPath || !isAbsolute(configPath)) return undefined
  const path = join(dirname(configPath), 'plex.json')
  if (!await lstat(path).catch(() => undefined)) return undefined
  try {
    const file = await boundedFile(path, 64 * 1024)
    try {
      const value = record(JSON.parse(file.data.toString('utf8')))
      keys(value, ['url', 'client', 'accounts'], ['url', 'client', 'accounts'])
      if (typeof value.url !== 'string' || typeof value.client !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(value.client) || !Array.isArray(value.accounts) || value.accounts.length > 32) return invalid()
      const accounts = value.accounts.map(raw => {
        const row = record(raw)
        keys(row, ['user', 'account', 'server'], ['user', 'account', 'server'])
        if (!Number.isSafeInteger(row.user) || (row.user as number) <= 0 || !validPlexToken(row.account) || !validPlexToken(row.server)) return invalid()
        return { user: row.user as number, account: row.account, server: row.server }
      })
      if (new Set(accounts.map(row => row.user)).size !== accounts.length) return invalid()
      return { url: plexUrl(value.url), client: value.client, accounts }
    } finally { file.data.fill(0) }
  } catch { console.warn('Plex is not used: its setting could not be read. Run tools/plex-setup.mjs again.'); return undefined }
}

// Only trusted operator-supplied startup files are accepted. Neither browser
// nor room commands can modify roots or media classifications.
export async function loadMediaCatalog(options: Startup): Promise<PrivateMediaCatalog | undefined> {
  if (!options.configPath && !options.keyPath) return undefined
  let phase = 'startup-options'
  try {
    if (!options.configPath || !options.keyPath || !options.tlsEnabled) return invalid()
    phase = 'configuration-file'
    const configuration = await boundedFile(options.configPath, 64 * 1024)
    let key: Awaited<ReturnType<typeof boundedFile>> | undefined
    try {
      phase = 'identity-key-file'
      key = await boundedFile(options.keyPath, 32)
      if (key.data.length !== 32 || configuration.canonical === key.canonical) invalid()
      phase = 'configuration-schema'
      const value = record(JSON.parse(configuration.data.toString('utf8')))
      keys(value, ['schemaVersion', 'roots', 'adultOwnerUserId', 'maxEntries', 'maxDepth', 'snapshotMs', 'maxCachedEntries', 'indexDir', 'walkSnapshotMs'],
        ['schemaVersion', 'roots'])
      if (value.schemaVersion !== 1 || !Array.isArray(value.roots) || value.roots.length > 32) invalid()
      const keyFiles: string[] = []
      phase = 'root-schema-or-arr-key'
      const roots = await Promise.all(value.roots.map(async raw => {
        const row = record(raw)
        const fields = ['id', 'label', 'root', 'enabled', 'allowedUserIds', 'classification', 'kinds']
        keys(row, [...fields, 'arr', 'mature', 'adminOnly', 'category'], fields)
        if (row.arr === undefined) return row as unknown as Root
        // Radarr/Sonarr source: the API key lives in its own operator file,
        // never in the config, a browser, logs or room state.
        const arr = record(row.arr)
        keys(arr, ['service', 'url', 'keyFile', 'base'], ['service', 'url', 'keyFile', 'base'])
        if (typeof arr.keyFile !== 'string') invalid()
        const secret = await boundedFile(arr.keyFile, 128)
        try {
          keyFiles.push(secret.canonical)
          const apiKey = secret.data.toString('utf8').trim()
          return { ...row, arr: { service: arr.service, url: arr.url, base: arr.base, key: apiKey } } as unknown as Root
        } finally { secret.data.fill(0) }
      }))
      phase = 'room-root'
      const room = await realpath(options.roomRoot).catch(() => resolve(options.roomRoot))
      for (const root of roots) {
        phase = 'root-path'
        if (typeof root.root !== 'string' || !isAbsolute(root.root)) invalid()
        phase = 'root-unavailable'
        const canonical = await realpath(root.root)
        phase = 'privacy-boundary'
        if (keyFiles.some(file => contains(canonical, file)) ||
            contains(canonical, configuration.canonical) || contains(canonical, key.canonical) ||
            contains(canonical, room) || contains(room, canonical)) invalid()
      }
      phase = 'index-options'
      if (value.indexDir !== undefined && (typeof value.indexDir !== 'string' || !isAbsolute(value.indexDir))) invalid()
      const number = (name: string): number | undefined => {
        const n = value[name]
        if (n === undefined) return undefined
        if (typeof n !== 'number' || !Number.isSafeInteger(n)) return invalid()
        return n
      }
      const catalogOptions = { identity: options.identity, idKey: key.data, roots,
        adultOwnerUserId: number('adultOwnerUserId'),
        maxEntries: number('maxEntries'), maxDepth: number('maxDepth'),
        jellyfin: await jellyfinSetting(configuration.canonical), audiobookshelf: await audiobookshelfSetting(configuration.canonical), yacreader: await yacreaderSetting(configuration.canonical), comicArchiver: options.comicArchiver,
        snapshotMs: number('snapshotMs'), maxCachedEntries: number('maxCachedEntries'),
        indexDir: value.indexDir as string | undefined, walkSnapshotMs: number('walkSnapshotMs') }
      phase = 'catalog-initialization'
      return await PrivateMediaCatalog.create(catalogOptions)
    } finally { key?.data.fill(0); configuration.data.fill(0) }
  } catch {
    // Only fixed phase labels: never include caught errors, paths, keys or config values.
    throw new Error('Invalid private media startup configuration [' + phase + ']')
  }
}
