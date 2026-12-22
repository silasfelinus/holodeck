import { mkdir, open, rename, unlink, lstat } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from './delivery.ts'

export type FavoriteRef = { libraryId: string; itemId: string }
export type FavoriteChange = FavoriteRef & { favorite: boolean }
export const FAVORITE_LIMIT = 400
const MAX_BYTES = 64 * 1024
const code = (error: unknown) => (error as NodeJS.ErrnoException)?.code
const key = (ref: FavoriteRef) => ref.libraryId + ':' + ref.itemId

function exact(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(name => !Object.hasOwn(value, name)))
    throw Error('Invalid favorite fields')
  return value as Record<string, unknown>
}

function parseRef(row: Record<string, unknown>): FavoriteRef {
  if (typeof row.libraryId !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(row.libraryId) ||
      typeof row.itemId !== 'string' || !/^[0-9a-f]{64}$/.test(row.itemId)) throw Error('Invalid favorite reference')
  return { libraryId: row.libraryId, itemId: row.itemId }
}

export function parseFavoriteChange(value: unknown): FavoriteChange {
  const row = exact(value, ['libraryId', 'itemId', 'favorite'])
  if (typeof row.favorite !== 'boolean') throw Error('Invalid favorite action')
  return { ...parseRef(row), favorite: row.favorite }
}

function parseSnapshot(value: unknown): FavoriteRef[] {
  const row = exact(value, ['version', 'refs'])
  if (row.version !== 1 || !Array.isArray(row.refs) || row.refs.length > FAVORITE_LIMIT)
    throw Error('Invalid favorites snapshot')
  const refs = row.refs.map(ref => parseRef(exact(ref, ['libraryId', 'itemId'])))
  if (new Set(refs.map(key)).size !== refs.length) throw Error('Duplicate favorite reference')
  return refs
}

export class FavoritesFull extends Error {}

/** Durable private account preferences, not room state. Never store titles, URLs, or catalog metadata. */
export class MediaFavoriteStore {
  readonly #root: string
  readonly #pending = new Map<number, Promise<FavoriteRef[]>>()

  constructor(root: string) {
    if (!root.trim()) throw Error('Private storage required')
    this.#root = join(resolve(root), '.media-favorites')
  }

  #file(actorId: number) {
    if (!Number.isSafeInteger(actorId) || actorId <= 0) throw new MediaAccessError()
    return join(this.#root, String(actorId) + '.json')
  }

  async load(actorId: number): Promise<FavoriteRef[]> {
    const path = this.#file(actorId)
    try {
      const root = await lstat(this.#root)
      if (!root.isDirectory() || root.isSymbolicLink()) throw Error('Invalid favorites storage')
      const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        const file = await handle.stat()
        if (!file.isFile() || file.nlink !== 1 || file.size > MAX_BYTES) throw Error('Invalid favorites storage')
        const bytes = Buffer.alloc(file.size + 1)
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)
        if (bytesRead !== file.size) throw Error('Invalid favorites storage')
        return parseSnapshot(JSON.parse(bytes.subarray(0, bytesRead).toString('utf8')))
      } finally { await handle.close() }
    } catch (error) {
      if (code(error) === 'ENOENT') return []
      throw error
    }
  }

  async #write(actorId: number, refs: FavoriteRef[]) {
    const bytes = Buffer.from(JSON.stringify({ version: 1, refs }) + '\n')
    if (bytes.length > MAX_BYTES) throw Error('Favorites storage exceeds budget')
    await mkdir(this.#root, { recursive: true, mode: 0o700 })
    const directory = await lstat(this.#root)
    if (!directory.isDirectory() || directory.isSymbolicLink()) throw Error('Invalid favorites storage')
    const temp = join(this.#root, '.pending-' + randomUUID())
    const handle = await open(temp, 'wx', 0o600)
    try {
      try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
      await rename(temp, this.#file(actorId))
    } finally { await unlink(temp).catch(() => {}) }
  }

  async change(actorId: number, input: FavoriteChange, authorize: (ref: FavoriteRef) => Promise<boolean>) {
    this.#file(actorId)
    const { favorite, ...ref } = parseFavoriteChange(input)
    const previous = this.#pending.get(actorId) ?? Promise.resolve([])
    const work = previous.catch(() => {}).then(async () => {
      const refs = await this.load(actorId)
      if (!await authorize(ref)) throw new MediaAccessError()
      const found = refs.findIndex(item => key(item) === key(ref))
      if (favorite ? found >= 0 : found < 0) return refs
      if (favorite) {
        if (refs.length >= FAVORITE_LIMIT) throw new FavoritesFull()
        refs.push(ref)
      } else refs.splice(found, 1)
      await this.#write(actorId, refs)
      return refs
    })
    this.#pending.set(actorId, work)
    try { return await work } finally { if (this.#pending.get(actorId) === work) this.#pending.delete(actorId) }
  }
}
