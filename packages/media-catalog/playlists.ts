import { mkdir, open, rename, unlink, lstat } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from './delivery.ts'

export type PlaylistTrack = { libraryId: string; itemId: string }
export type MusicPlaylist = { id: string; name: string; tracks: PlaylistTrack[] }
export type PlaylistSnapshot = { version: 1; revision: number; playlists: MusicPlaylist[] }
export type PlaylistUpdate = { baseRevision: number; playlists: MusicPlaylist[] }
type Authorize = (refs: readonly PlaylistTrack[]) => Promise<PlaylistTrack[]>
const MAX_BYTES = 96 * 1024
const MAX_REVISION = Number.MAX_SAFE_INTEGER
const code = (error: unknown) => (error as NodeJS.ErrnoException)?.code

function exact(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key)))
    throw Error('Invalid playlist fields')
  return value as Record<string, unknown>
}
function revision(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value >= MAX_REVISION)
    throw Error('Invalid playlist revision')
  return value
}
function lists(value: unknown): MusicPlaylist[] {
  if (!Array.isArray(value) || value.length > 20) throw Error('Too many playlists')
  let count = 0
  const ids = new Set<string>()
  return value.map(raw => {
    const row = exact(raw, ['id', 'name', 'tracks'])
    if (typeof row.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(row.id) ||
        ids.has(row.id) || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 80 ||
        /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(row.name) ||
        !Array.isArray(row.tracks) || row.tracks.length > 200) throw Error('Invalid playlist')
    ids.add(row.id)
    count += row.tracks.length
    if (count > 400) throw Error('Too many playlist tracks')
    const tracks = row.tracks.map(raw => {
      const ref = exact(raw, ['libraryId', 'itemId'])
      if (typeof ref.libraryId !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(ref.libraryId) ||
          typeof ref.itemId !== 'string' || !/^[0-9a-f]{64}$/.test(ref.itemId))
        throw Error('Invalid track reference')
      return { libraryId: ref.libraryId, itemId: ref.itemId }
    })
    return { id: row.id, name: row.name.trim(), tracks }
  })
}
export function parsePlaylistUpdate(value: unknown): PlaylistUpdate {
  const row = exact(value, ['baseRevision', 'playlists'])
  return { baseRevision: revision(row.baseRevision), playlists: lists(row.playlists) }
}
export function parsePlaylistSnapshot(value: unknown): PlaylistSnapshot {
  const row = exact(value, ['version', 'revision', 'playlists'])
  if (row.version !== 1) throw Error('Unsupported playlist version')
  return { version: 1, revision: revision(row.revision), playlists: lists(row.playlists) }
}
export class PlaylistConflict extends Error {}

export class PlaylistStore {
  readonly #root: string
  readonly #pending = new Map<number, Promise<unknown>>()
  constructor(root: string) {
    if (!root.trim()) throw Error('Private storage required')
    this.#root = join(resolve(root), '.music-playlists')
  }
  #file(actorId: number) {
    if (!Number.isSafeInteger(actorId) || actorId <= 0) throw new MediaAccessError()
    return join(this.#root, String(actorId) + '.json')
  }
  async #read(actorId: number): Promise<PlaylistSnapshot> {
    const path = this.#file(actorId)
    try {
      const root = await lstat(this.#root)
      if (!root.isDirectory() || root.isSymbolicLink()) throw Error('Invalid playlist storage')
      const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        const stat = await handle.stat()
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_BYTES) throw Error('Invalid playlist storage')
        const bytes = Buffer.alloc(stat.size + 1)
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)
        if (bytesRead !== stat.size) throw Error('Invalid playlist storage')
        return parsePlaylistSnapshot(JSON.parse(bytes.subarray(0, bytesRead).toString('utf8')))
      } finally { await handle.close() }
    } catch (error) {
      if (code(error) === 'ENOENT') return { version: 1, revision: 0, playlists: [] }
      throw error
    }
  }
  async #write(actorId: number, snapshot: PlaylistSnapshot) {
    const bytes = Buffer.from(JSON.stringify(snapshot) + '\n')
    if (bytes.length > MAX_BYTES) throw Error('Playlist storage exceeds budget')
    await mkdir(this.#root, { recursive: true, mode: 0o700 })
    const stat = await lstat(this.#root)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Invalid playlist storage')
    const temp = join(this.#root, '.pending-' + randomUUID())
    const handle = await open(temp, 'wx', 0o600)
    try {
      try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
      await rename(temp, this.#file(actorId))
    } finally { await unlink(temp).catch(() => {}) }
  }
  async load(actorId: number, authorize: Authorize): Promise<PlaylistSnapshot> {
    const snapshot = await this.#read(actorId)
    const refs = snapshot.playlists.flatMap(list => list.tracks)
    const allowed = new Set((await authorize(refs)).map(ref => ref.libraryId + ':' + ref.itemId))
    return { ...snapshot, playlists: snapshot.playlists.map(list => ({
      ...list, tracks: list.tracks.filter(ref => allowed.has(ref.libraryId + ':' + ref.itemId)),
    })) }
  }
  // Exactly one owning service process per root. Concurrent saves inside
  // that process compare the persisted revision before atomic replacement.
  async save(actorId: number, input: PlaylistUpdate, authorize: Authorize): Promise<PlaylistSnapshot> {
    this.#file(actorId)
    const update = parsePlaylistUpdate(input)
    const previous = this.#pending.get(actorId) ?? Promise.resolve()
    const work = previous.catch(() => {}).then(async () => {
      const current = await this.#read(actorId)
      if (current.revision !== update.baseRevision) throw new PlaylistConflict()
      const refs = update.playlists.flatMap(list => list.tracks)
      const allowed = new Set((await authorize(refs)).map(ref => ref.libraryId + ':' + ref.itemId))
      if (refs.some(ref => !allowed.has(ref.libraryId + ':' + ref.itemId))) throw new MediaAccessError()
      const snapshot = parsePlaylistSnapshot({ version: 1, revision: current.revision + 1, playlists: update.playlists })
      await this.#write(actorId, snapshot)
      return snapshot
    })
    this.#pending.set(actorId, work)
    try { return await work } finally { if (this.#pending.get(actorId) === work) this.#pending.delete(actorId) }
  }
}
