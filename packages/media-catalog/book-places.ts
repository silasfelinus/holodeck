// Where each person is in each audiobook, kept per account on this host and,
// for a listener whose Audiobookshelf account is connected, kept in step with
// it both ways. Audiobookshelf's word is the last one: Holodeck's own copy is
// only shown while it does not answer, or while a place saved here has not
// reached it yet.
import { mkdir, open, rename, unlink, lstat, readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from './delivery.ts'
import { saveShelfPlace, shelfListener, shelfPlace } from './audiobookshelf.ts'
import type { ShelfPlace } from './audiobookshelf.ts'
import { placeAt } from './books.ts'
import type { CatalogBook, PrivateMediaCatalog } from './index.ts'

/** `part` and `seconds` into it; `fraction` of the whole book, for a progress bar. */
export type BookPlace = { part: number; seconds: number; fraction: number; finished: boolean; at: number }
export type PlaceChange = { part: number; seconds: number; length?: number }
/** `unsent`: saved here and not yet in Audiobookshelf. */
type Held = BookPlace & { unsent?: true }
export type BookView = { place?: BookPlace; sync: 'audiobookshelf' | 'holodeck'; synced: boolean }

const PLACE_LIMIT = 500
const SHOWN = 100
const MAX_BYTES = 256 * 1024
const RETRY_MS = 60_000
/** How close to the end counts as finished, as in Audiobookshelf's own default. */
const END = 10
const key = (book: CatalogBook) => book.libraryId + ':' + book.item.id
const number = (value: unknown, max: number): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max

export function parsePlaceChange(value: unknown): PlaceChange {
  const row = value as PlaceChange
  if (!row || typeof row !== 'object' || Object.keys(row).some(name => !['part', 'seconds', 'length'].includes(name)) ||
      !Number.isSafeInteger(row.part) || !number(row.part, 100_000) || !number(row.seconds, 1e7) || (row.length !== undefined && !number(row.length, 1e7))) throw Error('Invalid place')
  return { part: row.part, seconds: row.seconds, length: row.length }
}
function held(value: unknown): value is Held {
  const row = value as Held
  return !!row && typeof row === 'object' && Number.isSafeInteger(row.part) && row.part >= 0 && number(row.seconds, 1e7) && number(row.fraction, 1) &&
    typeof row.finished === 'boolean' && number(row.at, Number.MAX_SAFE_INTEGER) && (row.unsent === undefined || row.unsent === true)
}

/** Seconds from the start of the book, when the files before this one have known lengths. */
function whole(book: CatalogBook, part: number, seconds: number) {
  const start = book.parts[part]?.start
  return start === undefined ? undefined : start + seconds
}
function fromShelf(book: CatalogBook, found: ShelfPlace): BookPlace {
  const length = book.book.length || found.length
  return { ...placeAt(book.parts.map(row => row.start ?? 0), found.seconds), fraction: length ? Math.min(1, found.seconds / length) : 0, finished: found.finished, at: found.at }
}

export class BookPlaces {
  readonly #root: string
  readonly #catalog: PrivateMediaCatalog
  readonly #now: () => number
  readonly #work = new Map<number, Promise<unknown>>()
  // Places Audiobookshelf did not take, tried again behind the listener.
  readonly #late = new Map<string, { actor: number; book: CatalogBook }>()
  #timer?: ReturnType<typeof setTimeout>
  #closed = false

  constructor(root: string, catalog: PrivateMediaCatalog, now: () => number = Date.now) {
    if (!root.trim()) throw Error('Private storage required')
    this.#root = join(resolve(root), '.book-places')
    this.#catalog = catalog
    this.#now = now
  }
  close() { this.#closed = true; clearTimeout(this.#timer) }

  #shelf(actor: number) {
    const link = this.#catalog.audiobookshelf, listener = link?.listeners.find(row => row.userId === actor)
    return link && listener && { access: { url: link.url, key: listener.key }, fetch: link.fetch }
  }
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
    const rows = [...places].sort((a, b) => Number(!!b[1].unsent) - Number(!!a[1].unsent) || b[1].at - a[1].at).slice(0, PLACE_LIMIT)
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

  // What Audiobookshelf says against what is held here. A place that never got
  // there still counts when nothing newer has been listened to since.
  async #settle(actor: number, book: CatalogBook, places: Map<string, Held>, found: ShelfPlace | undefined): Promise<{ place?: BookPlace; synced: boolean; changed: boolean }> {
    const shelf = this.#shelf(actor)!, own = places.get(key(book))
    if (own?.unsent && (!found || own.at > found.at)) {
      const at = whole(book, own.part, own.seconds)
      const sent = at !== undefined && await saveShelfPlace(shelf.access, book.ref!, at, book.book.length ?? 0, shelf.fetch).then(() => true, () => false)
      if (sent) { const { unsent: _sent, ...rest } = own; places.set(key(book), rest); this.#late.delete(actor + ' ' + key(book)) }
      return { place: own, synced: sent, changed: sent }
    }
    this.#late.delete(actor + ' ' + key(book))
    if (!found) { const changed = places.delete(key(book)); return { synced: true, changed } }
    const place = fromShelf(book, found), changed = !own || !!own.unsent || own.at !== place.at || own.seconds !== place.seconds
    if (changed) places.set(key(book), place)
    return { place, synced: true, changed }
  }

  /** Where someone is in one book, wherever they last listened. */
  view(actor: number, book: CatalogBook): Promise<BookView> {
    return this.#turn(actor, async () => {
      const places = await this.#load(actor), shelf = book.ref ? this.#shelf(actor) : undefined
      if (!shelf) return { place: shown(places.get(key(book)), book), sync: 'holodeck', synced: true }
      try {
        const settled = await this.#settle(actor, book, places, await shelfPlace(shelf.access, book.ref!, shelf.fetch))
        if (settled.changed) await this.#store(actor, places)
        return { place: shown(settled.place, book), sync: 'audiobookshelf', synced: settled.synced }
      } catch { return { place: shown(places.get(key(book)), book), sync: 'audiobookshelf', synced: false } }
    })
  }

  save(actor: number, book: CatalogBook, change: PlaceChange): Promise<BookView> {
    const part = book.parts[change.part]
    if (!part) throw new MediaAccessError()
    return this.#turn(actor, async () => {
      const seconds = Math.min(change.seconds, part.length ?? change.length ?? Infinity), at = whole(book, change.part, seconds)
      const total = book.book.length, partLength = part.length ?? change.length
      const last = change.part === book.parts.length - 1
      const place: BookPlace = { part: change.part, seconds: Math.round(seconds * 10) / 10, at: this.#now(),
        fraction: Math.min(1, total && at !== undefined ? at / total : (change.part + (partLength ? seconds / partLength : 0)) / book.parts.length),
        finished: last && !!partLength && partLength - seconds < END }
      const shelf = book.ref && at !== undefined && total ? this.#shelf(actor) : undefined
      const synced = !shelf || await saveShelfPlace(shelf.access, book.ref!, at!, total!, shelf.fetch).then(() => true, () => false)
      const places = await this.#load(actor)
      places.set(key(book), synced ? place : { ...place, unsent: true })
      await this.#store(actor, places)
      if (shelf) { if (synced) this.#late.delete(actor + ' ' + key(book)); else this.#retry(actor, book) }
      return { place, sync: shelf ? 'audiobookshelf' : 'holodeck', synced }
    })
  }

  /** The books someone is in the middle of or has finished, the latest first. */
  list(actor: number, books: readonly CatalogBook[]): Promise<{ sync: BookView['sync']; synced: boolean; places: { book: CatalogBook; place: BookPlace }[] }> {
    return this.#turn(actor, async () => {
      const places = await this.#load(actor), shelf = this.#shelf(actor)
      let synced = true, changed = false
      let found: Map<string, ShelfPlace> | undefined
      if (shelf) try { found = new Map((await shelfListener(shelf.access, shelf.fetch)).places.map(row => [row.ref, row])) } catch { synced = false }
      const rows: { book: CatalogBook; place: BookPlace }[] = []
      for (const book of books) {
        let place: BookPlace | undefined = places.get(key(book))
        if (found && book.ref) {
          const own = found.get(book.ref)
          if (own || place) {
            const settled = await this.#settle(actor, book, places, own)
            place = settled.place; changed ||= settled.changed; synced &&= settled.synced
          }
          // Taken off Audiobookshelf's own Continue Listening shelf.
          if (own?.hidden && !own.finished) place = undefined
        }
        const own = shown(place, book)
        if (own && (own.finished || own.fraction > 0)) rows.push({ book, place: own })
      }
      if (changed) await this.#store(actor, places)
      return { sync: shelf ? 'audiobookshelf' : 'holodeck', synced, places: rows.sort((a, b) => b.place.at - a.place.at).slice(0, SHOWN) }
    })
  }

  #retry(actor: number, book: CatalogBook) {
    if (this.#late.size < 200) this.#late.set(actor + ' ' + key(book), { actor, book })
    if (this.#timer || this.#closed) return
    this.#timer = setTimeout(async () => {
      for (const { actor, book } of [...this.#late.values()]) if (!this.#closed) await this.view(actor, book).catch(() => {})
      this.#timer = undefined
      const [left] = this.#late.values()
      if (left) this.#retry(left.actor, left.book)
    }, RETRY_MS)
    this.#timer.unref?.()
  }
}

function shown(place: BookPlace | undefined, book: CatalogBook): BookPlace | undefined {
  if (!place || place.part >= book.parts.length) return undefined
  const { part, seconds, fraction, finished, at } = place
  return { part, seconds, fraction, finished, at }
}
