// Band Stage songs kept per Kind Robots account on the room service host
// (owner direction 2026-12-21: "Should have save load songs"). One small JSON
// file per account in the service's private storage, written atomically, with
// a revision so two headsets never overwrite each other unseen. Songs hold
// settings and played notes only: no audio, names, tokens or paths.
import { lstat, mkdir, open, rename, unlink } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from '../media-catalog/delivery.ts'
import { MAX_SONGS, parseSongShelf, parseSongUpdate } from './shelf.ts'
import type { SongShelf, SongUpdate } from './shelf.ts'

export { MAX_SONGS, parseSongShelf, parseSongUpdate }
export type { SavedSong, SongShelf, SongUpdate } from './shelf.ts'
export class SongConflict extends Error {}
export class SongShelfFull extends Error {}
const MAX_FILE_BYTES = 1024 * 1024
const code = (error: unknown) => (error as NodeJS.ErrnoException)?.code

export class BandSongStore {
  readonly #root: string
  readonly #pending = new Map<number, Promise<unknown>>()
  readonly #now: () => Date
  readonly #newId: () => string
  constructor(root: string, now = () => new Date(), newId = () => 'song-' + randomUUID().replace(/-/g, '').slice(0, 8)) {
    if (!root.trim()) throw Error('Private storage required')
    this.#root = join(resolve(root), '.band-songs')
    this.#now = now
    this.#newId = newId
  }
  #file(actorId: number) {
    if (!Number.isSafeInteger(actorId) || actorId <= 0) throw new MediaAccessError()
    return join(this.#root, String(actorId) + '.json')
  }
  async #read(actorId: number): Promise<SongShelf> {
    const path = this.#file(actorId)
    try {
      const root = await lstat(this.#root)
      if (!root.isDirectory() || root.isSymbolicLink()) throw Error('Invalid song storage')
      const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        const stat = await handle.stat()
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_FILE_BYTES) throw Error('Invalid song storage')
        const bytes = Buffer.alloc(stat.size + 1)
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)
        if (bytesRead !== stat.size) throw Error('Invalid song storage')
        return parseSongShelf(JSON.parse(bytes.subarray(0, bytesRead).toString('utf8')))
      } finally { await handle.close() }
    } catch (error) {
      if (code(error) === 'ENOENT') return { version: 1, revision: 0, songs: [] }
      throw error
    }
  }
  async #write(actorId: number, shelf: SongShelf) {
    const bytes = Buffer.from(JSON.stringify(shelf) + '\n')
    if (bytes.length > MAX_FILE_BYTES) throw new SongShelfFull()
    await mkdir(this.#root, { recursive: true, mode: 0o700 })
    const stat = await lstat(this.#root)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Invalid song storage')
    const temp = join(this.#root, '.pending-' + randomUUID())
    const handle = await open(temp, 'wx', 0o600)
    try {
      try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
      await rename(temp, this.#file(actorId))
    } finally { await unlink(temp).catch(() => {}) }
  }
  async load(actorId: number) { return this.#read(actorId) }
  /** Saves (a new song when id is null) or deletes; answers the new shelf and the id that was saved. */
  async change(actorId: number, input: SongUpdate): Promise<SongShelf & { saved: string | null }> {
    this.#file(actorId)
    const update = parseSongUpdate(input)
    const previous = this.#pending.get(actorId) ?? Promise.resolve()
    const work = previous.catch(() => {}).then(async () => {
      const current = await this.#read(actorId)
      if (current.revision !== update.baseRevision) throw new SongConflict()
      let songs = current.songs
      let saved: string | null = null
      if (update.action === 'delete') songs = songs.filter(s => s.id !== update.id)
      else {
        const savedAt = this.#now().toISOString()
        if (update.id && songs.some(s => s.id === update.id)) {
          saved = update.id
          songs = songs.map(s => s.id === update.id ? { id: s.id, savedAt, song: update.song } : s)
        } else {
          if (songs.length >= MAX_SONGS) throw new SongShelfFull()
          let id = this.#newId()
          while (songs.some(s => s.id === id)) id = this.#newId()
          saved = id
          songs = [...songs, { id, savedAt, song: update.song }]
        }
      }
      const shelf = parseSongShelf({ version: 1, revision: current.revision + 1, songs })
      await this.#write(actorId, shelf)
      return { ...shelf, saved }
    })
    this.#pending.set(actorId, work)
    try { return await work } finally { if (this.#pending.get(actorId) === work) this.#pending.delete(actorId) }
  }
}
