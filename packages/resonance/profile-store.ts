// Effect profiles kept per Kind Robots account on the room service host
// (Conductor resonance-worlds t-004), the way the Infinite Gallery keeps its
// setups: one small JSON file per account in the service's private storage,
// written atomically, with a revision so that a headset and a desk never
// overwrite each other unseen. Settings and names only.
import { lstat, mkdir, open, rename, unlink } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from '../media-catalog/delivery.ts'
import { parseProfileUpdate, parseShelf } from './profiles.ts'
import type { ProfileShelf, ProfileUpdate } from './profiles.ts'

export class ProfileConflict extends Error {}
const MAX_FILE_BYTES = 64 * 1024
const code = (error: unknown) => (error as NodeJS.ErrnoException)?.code

export class EffectProfileStore {
  readonly #root: string
  readonly #pending = new Map<number, Promise<unknown>>()
  constructor(root: string) {
    if (!root.trim()) throw Error('Private storage required')
    this.#root = join(resolve(root), '.effect-profiles')
  }
  #file(actorId: number) {
    if (!Number.isSafeInteger(actorId) || actorId <= 0) throw new MediaAccessError()
    return join(this.#root, String(actorId) + '.json')
  }
  async load(actorId: number): Promise<ProfileShelf> {
    const path = this.#file(actorId)
    try {
      const root = await lstat(this.#root)
      if (!root.isDirectory() || root.isSymbolicLink()) throw Error('Invalid profile storage')
      const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        const stat = await handle.stat()
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_FILE_BYTES) throw Error('Invalid profile storage')
        const bytes = Buffer.alloc(stat.size + 1)
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)
        if (bytesRead !== stat.size) throw Error('Invalid profile storage')
        return parseShelf(JSON.parse(bytes.subarray(0, bytesRead).toString('utf8')))
      } finally { await handle.close() }
    } catch (error) {
      if (code(error) === 'ENOENT') return { version: 1, revision: 0, current: {}, saved: [] }
      throw error
    }
  }
  async #write(actorId: number, shelf: ProfileShelf) {
    const bytes = Buffer.from(JSON.stringify(shelf) + '\n')
    if (bytes.length > MAX_FILE_BYTES) throw Error('Profiles exceed budget')
    await mkdir(this.#root, { recursive: true, mode: 0o700 })
    const stat = await lstat(this.#root)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Invalid profile storage')
    const temp = join(this.#root, '.pending-' + randomUUID())
    const handle = await open(temp, 'wx', 0o600)
    try {
      try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
      await rename(temp, this.#file(actorId))
    } finally { await unlink(temp).catch(() => {}) }
  }
  /** Replaces the account's shelf, if nothing else has since the revision it was read at. */
  async save(actorId: number, input: ProfileUpdate): Promise<ProfileShelf> {
    this.#file(actorId)
    const { baseRevision, current, saved } = parseProfileUpdate(input)
    const previous = this.#pending.get(actorId) ?? Promise.resolve()
    const work = previous.catch(() => {}).then(async () => {
      const now = await this.load(actorId)
      if (now.revision !== baseRevision) throw new ProfileConflict()
      const shelf = parseShelf({ version: 1, revision: now.revision + 1, current, saved })
      await this.#write(actorId, shelf)
      return shelf
    })
    this.#pending.set(actorId, work)
    try { return await work } finally { if (this.#pending.get(actorId) === work) this.#pending.delete(actorId) }
  }
}
