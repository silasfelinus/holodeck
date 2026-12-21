// Named Infinite Gallery configurations (t-032): account-private, revisioned,
// stored atomically beside the existing gallery foldersets. A configuration
// holds layout, environment, screen counts and sizes, groups, programs,
// timing and audio, with opaque folder and item IDs only. Every load and save
// asks the catalog again; a configuration that refers to anything the viewer
// can no longer reach is hidden whole (name included) and kept on later saves.
import { mkdir, open, rename, unlink, lstat } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from '../media-catalog/delivery.ts'
import { configFolders, configItems, exact, galleryName, parseGalleryConfig } from './screens.ts'
import type { GalleryConfig, GalleryItemRef } from './screens.ts'
import type { GalleryFolder } from './catalog.ts'

export type SavedGallery = { id: string; name: string; config: GalleryConfig }
export type GallerySnapshot = { version: 1; revision: number; galleries: SavedGallery[] }
export type GalleryUpdate = { baseRevision: number; galleries: SavedGallery[] }
export type GalleryAuthorize = (folders: readonly GalleryFolder[], items: readonly GalleryItemRef[]) => Promise<boolean>
export const MAX_SAVED_GALLERIES = 12
const MAX_BYTES = 192 * 1024
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const code = (error: unknown) => (error as NodeJS.ErrnoException)?.code

function revision(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value >= Number.MAX_SAFE_INTEGER) throw Error('Invalid gallery revision')
  return value
}
function galleries(value: unknown): SavedGallery[] {
  if (!Array.isArray(value) || value.length > MAX_SAVED_GALLERIES) throw Error('Too many saved galleries')
  const ids = new Set<string>()
  return value.map(raw => {
    const row = exact(raw, ['id', 'name', 'config'], 'saved gallery')
    if (typeof row.id !== 'string' || !uuid.test(row.id) || ids.has(row.id)) throw Error('Invalid saved gallery id')
    ids.add(row.id)
    return { id: row.id, name: galleryName(row.name), config: parseGalleryConfig(row.config) }
  })
}
export function parseGalleryUpdate(value: unknown): GalleryUpdate {
  const row = exact(value, ['baseRevision', 'galleries'], 'gallery update')
  return { baseRevision: revision(row.baseRevision), galleries: galleries(row.galleries) }
}
export function parseGallerySnapshot(value: unknown): GallerySnapshot {
  const row = exact(value, ['version', 'revision', 'galleries'], 'gallery snapshot')
  if (row.version !== 1) throw Error('Unsupported saved gallery version')
  return { version: 1, revision: revision(row.revision), galleries: galleries(row.galleries) }
}
export class GalleryConflict extends Error {}

export class GalleryConfigStore {
  readonly #root: string
  readonly #pending = new Map<number, Promise<unknown>>()
  constructor(root: string) {
    if (!root.trim()) throw Error('Private storage required')
    this.#root = join(resolve(root), '.gallery-configs')
  }
  #file(actorId: number) {
    if (!Number.isSafeInteger(actorId) || actorId <= 0) throw new MediaAccessError()
    return join(this.#root, String(actorId) + '.json')
  }
  async #read(actorId: number): Promise<GallerySnapshot> {
    const path = this.#file(actorId)
    try {
      const root = await lstat(this.#root)
      if (!root.isDirectory() || root.isSymbolicLink()) throw Error('Invalid gallery storage')
      const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        const stat = await handle.stat()
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_BYTES) throw Error('Invalid gallery storage')
        const bytes = Buffer.alloc(stat.size + 1)
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)
        if (bytesRead !== stat.size) throw Error('Invalid gallery storage')
        return parseGallerySnapshot(JSON.parse(bytes.subarray(0, bytesRead).toString('utf8')))
      } finally { await handle.close() }
    } catch (error) {
      if (code(error) === 'ENOENT') return { version: 1, revision: 0, galleries: [] }
      throw error
    }
  }
  async #write(actorId: number, snapshot: GallerySnapshot) {
    const bytes = Buffer.from(JSON.stringify(snapshot) + '\n')
    if (bytes.length > MAX_BYTES) throw Error('Saved galleries exceed budget')
    await mkdir(this.#root, { recursive: true, mode: 0o700 })
    const stat = await lstat(this.#root)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Invalid gallery storage')
    const temp = join(this.#root, '.pending-' + randomUUID())
    const handle = await open(temp, 'wx', 0o600)
    try {
      try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
      await rename(temp, this.#file(actorId))
    } finally { await unlink(temp).catch(() => {}) }
  }
  async #allowed(gallery: SavedGallery, authorize: GalleryAuthorize) {
    return authorize(configFolders(gallery.config), configItems(gallery.config))
  }
  async #partition(snapshot: GallerySnapshot, authorize: GalleryAuthorize) {
    const visible: SavedGallery[] = [], hidden: SavedGallery[] = []
    for (const gallery of snapshot.galleries) (await this.#allowed(gallery, authorize) ? visible : hidden).push(gallery)
    return { visible, hidden }
  }
  async load(actorId: number, authorize: GalleryAuthorize) {
    const snapshot = await this.#read(actorId)
    const { visible, hidden } = await this.#partition(snapshot, authorize)
    return { ...snapshot, galleries: visible, hasHiddenGalleries: hidden.length > 0 }
  }
  /** Replace the visible list (create, rename, overwrite and delete are all one revisioned save). */
  async save(actorId: number, input: GalleryUpdate, authorize: GalleryAuthorize) {
    this.#file(actorId)
    const update = parseGalleryUpdate(input)
    const previous = this.#pending.get(actorId) ?? Promise.resolve()
    const work = previous.catch(() => {}).then(async () => {
      const current = await this.#read(actorId)
      if (current.revision !== update.baseRevision) throw new GalleryConflict()
      const { hidden } = await this.#partition(current, authorize)
      const hiddenIds = new Set(hidden.map(g => g.id))
      for (const gallery of update.galleries) if (hiddenIds.has(gallery.id) || !await this.#allowed(gallery, authorize)) throw new MediaAccessError()
      if (update.galleries.length + hidden.length > MAX_SAVED_GALLERIES) throw Error('Too many saved galleries')
      const snapshot = parseGallerySnapshot({ version: 1, revision: current.revision + 1, galleries: [...update.galleries, ...hidden] })
      await this.#write(actorId, snapshot)
      return { ...snapshot, galleries: update.galleries, hasHiddenGalleries: hidden.length > 0 }
    })
    this.#pending.set(actorId, work)
    try { return await work } finally { if (this.#pending.get(actorId) === work) this.#pending.delete(actorId) }
  }
}
