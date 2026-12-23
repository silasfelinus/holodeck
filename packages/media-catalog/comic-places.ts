// Where each person is in each comic and which they have read, kept per
// account on this host so every device shows the same. For the person whose
// YACReader server is connected it is kept in step both ways, and YACReader's
// word is the last one: Holodeck's own copy is shown only while that server
// does not answer, or while a page turned here has not reached it yet.
import { mkdir, open, rename, unlink, lstat, readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from './delivery.ts'
import { YacReader } from './yacreader.ts'
import type { YacPlace } from './yacreader.ts'
import type { PrivateMediaCatalog } from './index.ts'

/** `page` counts from 0; `read` stays once the last page was reached. */
export type ComicPlace = { page: number; count: number; read: boolean; at: number }
export type PageChange = { page: number; count: number }
/** A comic someone may open, as the catalog lists it. */
export type PlacedComic = { libraryId: string; item: { id: string; name: string; bytes: number } }
export type ComicView = { place?: ComicPlace; sync: 'yacreader' | 'holodeck'; synced: boolean }
/** `unsent`: YACReader does not have it yet. */
type Held = ComicPlace & { unsent?: true }

const LIMIT = 5000
const MAX_BYTES = 2 * 1024 * 1024
const RETRY_MS = 60_000
/** How long someone waits for YACReader when opening a comic, turning a page and looking at a shelf. */
const PATIENCE = { view: 3000, save: 8000, list: 6000 }
/** At most this many are sent again in one go. */
const BATCH = 20
/** What a list answers at most: comics being read, and marks for the read ones. */
export const SHOWN = 60, MARKS = 10_000
const key = (comic: PlacedComic) => comic.libraryId + ':' + comic.item.id
const whole = (value: unknown, max: number) => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= max

export function parsePageChange(value: unknown): PageChange {
  const row = value as PageChange
  if (!row || typeof row !== 'object' || Object.keys(row).some(name => name !== 'page' && name !== 'count') ||
      !whole(row.page, 99_999) || !whole(row.count, 100_000) || row.page >= row.count) throw Error('Invalid page')
  return { page: row.page, count: row.count }
}
function held(value: unknown): value is Held {
  const row = value as Held
  return !!row && typeof row === 'object' && whole(row.page, 100_000) && whole(row.count, 100_000) && typeof row.read === 'boolean' && whole(row.at, Number.MAX_SAFE_INTEGER) &&
    (row.unsent === undefined || row.unsent === true)
}
const shown = ({ page, count, read, at }: ComicPlace): ComicPlace => ({ page, count, read, at })
const same = (a: ComicPlace | undefined, b: ComicPlace) => !!a && a.page === b.page && a.count === b.count && a.read === b.read && a.at === b.at

async function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try { return await Promise.race([work, new Promise<never>((_, stop) => { timer = setTimeout(() => stop(new Error('YACReader did not answer in time')), ms) })]) }
  finally { clearTimeout(timer) }
}

export class ComicPlaces {
  readonly #root: string
  readonly #now: () => number
  readonly #link?: { userId: number; reader: YacReader }
  readonly #work = new Map<number, Promise<unknown>>()
  readonly #late = new Map<string, PlacedComic>()
  #timer?: ReturnType<typeof setTimeout>
  #closed = false

  constructor(root: string, catalog: Pick<PrivateMediaCatalog, 'yacreader'>, now: () => number = Date.now) {
    if (!root.trim()) throw Error('Private storage required')
    this.#root = join(resolve(root), '.comic-places')
    this.#now = now
    const link = catalog.yacreader
    if (link) { this.#link = { userId: link.userId, reader: new YacReader(link, link.fetch, now) }; this.#link.reader.warm() }
  }
  close() { this.#closed = true; clearTimeout(this.#timer) }

  #reader(actor: number) { return this.#link?.userId === actor ? this.#link.reader : undefined }
  #file(actor: number) {
    if (!Number.isSafeInteger(actor) || actor <= 0) throw new MediaAccessError()
    return join(this.#root, actor + '.json')
  }
  async #load(actor: number): Promise<Map<string, Held>> {
    try {
      const file = this.#file(actor), info = await lstat(file)
      if (!info.isFile() || info.nlink !== 1 || info.size > MAX_BYTES) throw Error('Invalid places storage')
      const data = JSON.parse(await readFile(file, 'utf8'))
      if (data?.version !== 1 || !data.places || typeof data.places !== 'object') throw Error('Invalid places storage')
      return new Map(Object.entries(data.places).filter((row): row is [string, Held] => /^[a-z][a-z0-9-]{0,63}:[0-9a-f]{64}$/.test(row[0]) && held(row[1])))
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return new Map()
      throw error
    }
  }
  async #store(actor: number, places: Map<string, Held>) {
    const rows = [...places].sort((a, b) => b[1].at - a[1].at).slice(0, LIMIT)
    await mkdir(this.#root, { recursive: true, mode: 0o700 })
    const directory = await lstat(this.#root)
    if (!directory.isDirectory() || directory.isSymbolicLink()) throw Error('Invalid places storage')
    const temp = join(this.#root, '.pending-' + randomUUID()), handle = await open(temp, 'wx', 0o600)
    try {
      try { await handle.writeFile(JSON.stringify({ version: 1, places: Object.fromEntries(rows) }) + '\n'); await handle.sync() } finally { await handle.close() }
      await rename(temp, this.#file(actor))
    } finally { await unlink(temp).catch(() => {}) }
  }
  /** One change at a time for each person. */
  #turn<T>(actor: number, work: () => Promise<T>): Promise<T> {
    const next = (this.#work.get(actor) ?? Promise.resolve()).catch(() => {}).then(work)
    this.#work.set(actor, next)
    void next.catch(() => {}).finally(() => { if (this.#work.get(actor) === next) this.#work.delete(actor) })
    return next
  }

  /** What YACReader says as a place here, or nothing when it was never opened there. */
  #theirs(found: YacPlace): ComicPlace | undefined {
    return found.opened || found.read ? { page: found.count ? Math.min(found.page, found.count - 1) : found.page, count: found.count, read: found.read, at: found.at } : undefined
  }

  /** Where someone is in one comic, wherever they last read it. */
  view(actor: number, comic: PlacedComic): Promise<ComicView> {
    return this.#turn(actor, async () => {
      const places = await this.#load(actor), own = places.get(key(comic)), reader = this.#reader(actor)
      const kept = own && shown(own)
      if (!reader) return { place: kept, sync: 'holodeck', synced: true }
      try {
        const [ref, found] = await within(PATIENCE.view, reader.find(comic.item).then(async ref => [ref, ref && await reader.place(ref)] as const))
        // Not in YACReader's library: Holodeck keeps it.
        if (!ref || !found) return { place: kept, sync: 'holodeck', synced: true }
        if (own?.unsent && own.at > found.at) {
          await within(PATIENCE.save, reader.save(ref, own.page, own.count))
          places.set(key(comic), shown(own)); await this.#store(actor, places)
          return { place: kept, sync: 'yacreader', synced: true }
        }
        const place = this.#theirs(found)
        if (place ? !same(own, place) || own!.unsent : own) {
          if (place) places.set(key(comic), place); else places.delete(key(comic))
          await this.#store(actor, places)
        }
        return { place, sync: 'yacreader', synced: true }
      } catch { return { place: kept, sync: 'yacreader', synced: false } }
    })
  }

  save(actor: number, comic: PlacedComic, change: PageChange): Promise<ComicView> {
    return this.#turn(actor, async () => {
      const places = await this.#load(actor), before = places.get(key(comic)), reader = this.#reader(actor)
      const place: ComicPlace = { ...change, read: !!before?.read || change.page === change.count - 1, at: this.#now() }
      let sync: ComicView['sync'] = 'holodeck', sent = false
      if (reader) try {
        sent = await within(PATIENCE.save, reader.find(comic.item).then(async ref => { if (!ref) return false; await reader.save(ref, change.page, change.count); return true }))
        if (sent) sync = 'yacreader'
      } catch { sync = 'yacreader' }
      places.set(key(comic), sent ? place : { ...place, unsent: true })
      await this.#store(actor, places)
      if (sync === 'yacreader' && !sent) this.#retry(comic); else this.#late.delete(key(comic))
      return { place, sync, synced: sent || sync === 'holodeck' }
    })
  }

  /** The comics someone is in the middle of, the latest first, and the IDs of the ones they have read. */
  list<T extends PlacedComic>(actor: number, comics: readonly T[]): Promise<{ sync: ComicView['sync']; synced: boolean; reading: { comic: T; place: ComicPlace }[]; read: string[] }> {
    return this.#turn(actor, async () => {
      const places = await this.#load(actor), reader = this.#reader(actor)
      const byItem = new Map(comics.map(comic => [comic.item, comic])), known = reader && await within(PATIENCE.list, reader.known([...byItem.keys()])).catch(() => undefined)
      const reading: { comic: T; place: ComicPlace }[] = [], read: { id: string; at: number }[] = []
      for (const [item, comic] of byItem) {
        const own = places.get(key(comic)), theirs = known?.get(item)
        // A page turned here since then has not reached YACReader yet; it goes out behind this answer.
        const newer = own?.unsent && (!theirs?.reading || own.at > theirs.reading.at)
        if (newer && known && this.#late.size < BATCH) this.#late.set(key(comic), comic)
        const place = known && !newer ? theirs?.reading ? this.#theirs(theirs.reading) : theirs?.read ? { page: 0, count: 0, read: true, at: own?.at ?? 0 } : undefined : own
        if (!place) continue
        if (place.read) read.push({ id: item.id, at: place.at }); else reading.push({ comic, place: shown(place) })
      }
      if (this.#late.size) this.#later()
      return { sync: reader ? 'yacreader' : 'holodeck', synced: !reader || !!known,
        reading: reading.sort((a, b) => b.place.at - a.place.at).slice(0, SHOWN), read: read.sort((a, b) => b.at - a.at).slice(0, MARKS).map(row => row.id) }
    })
  }

  #retry(comic: PlacedComic) { if (this.#late.size < 200) this.#late.set(key(comic), { libraryId: comic.libraryId, item: comic.item }); this.#later() }
  #later() {
    if (this.#timer || this.#closed || !this.#link) return
    const actor = this.#link.userId
    this.#timer = setTimeout(async () => {
      for (const [id, comic] of [...this.#late].slice(0, BATCH)) {
        if (this.#closed) return
        const view = await this.view(actor, comic).catch(() => undefined)
        if (view?.synced) this.#late.delete(id)
      }
      this.#timer = undefined
      if (this.#late.size) this.#later()
    }, RETRY_MS)
    this.#timer.unref?.()
  }
}
