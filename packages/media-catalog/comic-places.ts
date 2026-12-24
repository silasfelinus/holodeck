// Where each person is in each comic and which they have read, kept per
// account on this host so every device shows the same. This is the record: the
// series someone is reading, the issue that comes next, also when it arrives
// later, and the series they took off their list. A YACReader server is an
// extra for one person: a page read there later is taken over, a page turned
// here is passed on, and nothing it says or fails to say loses a place.
import { mkdir, open, rename, unlink, lstat, readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from './delivery.ts'
import { comicOrder } from './gallery.ts'
import type { ComicMetadata } from './gallery.ts'
import { YacReader } from './yacreader.ts'
import type { YacPlace } from './yacreader.ts'
import type { PrivateMediaCatalog } from './index.ts'

/** `page` counts from 0; `read` stays once the last page was reached. */
export type ComicPlace = { page: number; count: number; read: boolean; at: number }
export type PageChange = { page: number; count: number }
/** A comic someone may open, as the catalog lists it. */
export type PlacedComic = { libraryId: string; item: { id: string; name: string; bytes: number; comic?: ComicMetadata }
  /** The series it belongs to, the same for all its issues. */
  volume?: string }
/** A series on someone's list: the issue they are in, or (`next`) the one after the last they finished. `fresh`: it came after they had caught up. */
export type ReadingRow<T> = { comic: T; volume?: string; place?: ComicPlace; next?: true; fresh?: true; later: T[] }
export type ComicView = { place?: ComicPlace; sync: 'yacreader' | 'holodeck'; synced: boolean }
/** `unsent`: YACReader does not have it yet. */
type Held = ComicPlace & { unsent?: true; volume?: string; order?: number }
/** `hidden`: series taken off the list, and when. `waiting`: series read as far as they go (0), or when their next issue then came. */
type Shelf = { places: Map<string, Held>; hidden: Map<string, number>; waiting: Map<string, number> }

const LIMIT = 5000
const MAX_BYTES = 2 * 1024 * 1024
const RETRY_MS = 60_000
/** How long someone waits for YACReader when opening a comic, turning a page and looking at a shelf. */
const PATIENCE = { view: 2500, save: 2500, list: 1500 }
/** YACReader stamps a page passed on from here with its own clock; only what is later than that was read there. */
const ECHO_MS = 90_000
/** At most this many are sent again in one go. */
const BATCH = 20
/** What a list answers at most: comics being read, and marks for the read ones. */
export const SHOWN = 60, MARKS = 10_000
/** Series taken off that are offered back, and issues to go on with that come with each series. */
const OFFERED = 200, LATER = 10
const VOLUME = /^[0-9a-f]{64}$/
const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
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
    (row.unsent === undefined || row.unsent === true) && (row.volume === undefined || VOLUME.test(row.volume)) && (row.order === undefined || Number.isFinite(row.order))
}
const shown = ({ page, count, read, at }: ComicPlace): ComicPlace => ({ page, count, read, at })
/** A place with what it is a place in, so it still counts when the file is renamed or replaced. */
function note(comic: PlacedComic, place: ComicPlace, unsent = false): Held {
  const order = comicOrder(comic.item as PlacedComic['item'] & { name: string })
  return { ...shown(place), ...(unsent && { unsent: true as const }), ...(comic.volume && { volume: comic.volume }), ...(order !== undefined && { order }) }
}
const issueKey = (volume: string | undefined, order: number | undefined) => volume !== undefined && order !== undefined ? volume + '#' + order : undefined
/** Someone's place in an issue: in this file, or in another file of the same issue. */
function placesBy(places: Map<string, Held>) {
  const issues = new Map<string, Held>()
  for (const row of places.values()) { const issue = issueKey(row.volume, row.order), last = issue && issues.get(issue); if (issue && (!last || row.at > last.at)) issues.set(issue, row) }
  return (comic: PlacedComic) => places.get(key(comic)) ?? issues.get(issueKey(comic.volume, comicOrder(comic.item)) ?? '')
}
const times = (value: unknown) => new Map(value && typeof value === 'object' ? Object.entries(value).filter((row): row is [string, number] => VOLUME.test(row[0]) && whole(row[1], Number.MAX_SAFE_INTEGER)) : [])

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
  async #load(actor: number): Promise<Shelf> {
    try {
      const file = this.#file(actor), info = await lstat(file)
      if (!info.isFile() || info.nlink !== 1 || info.size > MAX_BYTES) throw Error('Invalid places storage')
      const data = JSON.parse(await readFile(file, 'utf8'))
      if (data?.version !== 1 || !data.places || typeof data.places !== 'object') throw Error('Invalid places storage')
      return { places: new Map(Object.entries(data.places).filter((row): row is [string, Held] => /^[a-z][a-z0-9-]{0,63}:[0-9a-f]{64}$/.test(row[0]) && held(row[1]))), hidden: times(data.hidden), waiting: times(data.waiting) }
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return { places: new Map(), hidden: new Map(), waiting: new Map() }
      throw error
    }
  }
  async #store(actor: number, { places, hidden, waiting }: Shelf) {
    const rows = [...places].sort((a, b) => b[1].at - a[1].at).slice(0, LIMIT), latest = (map: Map<string, number>) => Object.fromEntries([...map].sort((a, b) => b[1] - a[1]).slice(0, LIMIT))
    await mkdir(this.#root, { recursive: true, mode: 0o700 })
    const directory = await lstat(this.#root)
    if (!directory.isDirectory() || directory.isSymbolicLink()) throw Error('Invalid places storage')
    const temp = join(this.#root, '.pending-' + randomUUID()), handle = await open(temp, 'wx', 0o600)
    try {
      try { await handle.writeFile(JSON.stringify({ version: 1, places: Object.fromEntries(rows), hidden: latest(hidden), waiting: latest(waiting) }) + '\n'); await handle.sync() } finally { await handle.close() }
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
      const shelf = await this.#load(actor), own = placesBy(shelf.places)(comic), reader = this.#reader(actor)
      const kept = own && shown(own)
      if (!reader) return { place: kept, sync: 'holodeck', synced: true }
      try {
        const [ref, found] = await within(PATIENCE.view, reader.find(comic.item).then(async ref => [ref, ref && await reader.place(ref)] as const))
        // Not in YACReader's library: it is Holodeck's alone.
        if (!ref || !found) return { place: kept, sync: 'holodeck', synced: true }
        const theirs = this.#theirs(found)
        if (own && (!theirs || theirs.at <= own.at + ECHO_MS)) {
          if (own.unsent) {
            await within(PATIENCE.save, reader.save(ref, own.page, own.count))
            shelf.places.set(key(comic), note(comic, own)); await this.#store(actor, shelf)
          }
          return { place: kept, sync: 'yacreader', synced: true }
        }
        if (!theirs) return { sync: 'yacreader', synced: true }
        const place = { ...theirs, read: theirs.read || !!own?.read }
        shelf.places.set(key(comic), note(comic, place)); await this.#store(actor, shelf)
        return { place, sync: 'yacreader', synced: true }
      } catch { return { place: kept, sync: 'yacreader', synced: false } }
    })
  }

  save(actor: number, comic: PlacedComic, change: PageChange): Promise<ComicView> {
    return this.#turn(actor, async () => {
      const shelf = await this.#load(actor), before = placesBy(shelf.places)(comic), reader = this.#reader(actor)
      const place: ComicPlace = { ...change, read: !!before?.read || change.page === change.count - 1, at: this.#now() }
      // Written down first: whatever YACReader does, the place is kept. Reading on also puts a series back on the list.
      shelf.places.set(key(comic), note(comic, place, !!reader))
      if (comic.volume) shelf.hidden.delete(comic.volume)
      await this.#store(actor, shelf)
      if (!reader) return { place, sync: 'holodeck', synced: true }
      try {
        const sent = await within(PATIENCE.save, reader.find(comic.item).then(async ref => { if (!ref) return false; await reader.save(ref, change.page, change.count); return true }))
        this.#late.delete(key(comic))
        if (!sent) return { place, sync: 'holodeck', synced: true }
        shelf.places.set(key(comic), note(comic, place)); await this.#store(actor, shelf)
        return { place, sync: 'yacreader', synced: true }
      } catch { this.#retry(comic); return { place, sync: 'yacreader', synced: false } }
    })
  }

  /** Takes a series off someone's list, or puts it back. Their places in it stay. */
  shelve(actor: number, volume: string, on: boolean): Promise<void> {
    return this.#turn(actor, async () => {
      if (!VOLUME.test(volume)) throw new MediaAccessError()
      const shelf = await this.#load(actor)
      if (on) shelf.hidden.delete(volume); else shelf.hidden.set(volume, this.#now())
      await this.#store(actor, shelf)
    })
  }

  /** The series someone is reading, the latest first, the ones they took off, and the IDs of the comics they have read. */
  list<T extends PlacedComic>(actor: number, comics: readonly T[]): Promise<{ sync: ComicView['sync']; synced: boolean; reading: ReadingRow<T>[]; hidden: { volume: string; comic: T }[]; read: string[] }> {
    return this.#turn(actor, async () => {
      const shelf = await this.#load(actor), ownOf = placesBy(shelf.places), reader = this.#reader(actor)
      const known = reader && await within(PATIENCE.list, reader.known(comics.map(comic => comic.item))).catch(() => undefined)
      const at = new Map<T, ComicPlace>(), read: { id: string; at: number }[] = [], here = new Set<string>()
      type Last = { place: ComicPlace; comic?: T; order?: number }
      const last = new Map<string, Last>(), volumeOf = (comic: T) => comic.volume ?? key(comic)
      const later = (a: Last, b: Last | undefined) => !b || a.place.at > b.place.at || a.place.at === b.place.at && (a.order ?? 0) > (b.order ?? 0)
      for (const comic of comics) {
        here.add(key(comic))
        const own = ownOf(comic), theirs = known?.get(comic.item), there = theirs?.reading && this.#theirs(theirs.reading)
        if (own?.unsent && known && this.#late.size < BATCH) this.#late.set(key(comic), comic)
        const place = there && (!own || there.at > own.at + ECHO_MS) ? { ...there, read: !!own?.read } : own ? shown(own) : theirs?.read ? { page: 0, count: 0, read: true, at: 0 } : undefined
        if (!place) continue
        at.set(comic, place)
        if (place.read) read.push({ id: comic.item.id, at: place.at })
        const row = { place, comic, order: comicOrder(comic.item) }
        // Only read in YACReader, some day: a mark, and no reason to bring the series up.
        if (place.at > 0 && later(row, last.get(volumeOf(comic)))) last.set(volumeOf(comic), row)
      }
      if (this.#late.size) this.#later()
      // An issue whose file is gone still says how far its series was read.
      for (const [id, own] of shelf.places) if (own.volume && !here.has(id)) { const row = { place: shown(own), order: own.order }; if (later(row, last.get(own.volume))) last.set(own.volume, row) }
      const issues = new Map<string, T[]>()
      for (const comic of comics) { const volume = volumeOf(comic); if (last.has(volume)) { const row = issues.get(volume); if (row) row.push(comic); else issues.set(volume, [comic]) } }

      const reading: { row: ReadingRow<T>; at: number }[] = [], hidden: { volume: string; comic: T; at: number }[] = []
      let changed = false
      const wait = (volume: string, value: number | undefined) => { if (value === undefined ? shelf.waiting.delete(volume) : shelf.waiting.get(volume) !== value && !!shelf.waiting.set(volume, value)) changed = true }
      for (const [volume, all] of issues) {
        const { place, comic, order } = last.get(volume)!, placed = new Map(all.map(comic => [comic, comicOrder(comic.item)]))
        all.sort((a, b) => (placed.get(a) ?? Infinity) - (placed.get(b) ?? Infinity) || natural.compare(a.item.name, b.item.name))
        const taken = shelf.hidden.get(volume)
        if (taken !== undefined && taken >= place.at) { hidden.push({ volume, comic: comic ?? all[0]!, at: taken }); continue }
        const on = comic ? all.indexOf(comic) : -1
        const after = comic ? all.slice(on + 1) : order === undefined ? [] : all.filter(row => (placed.get(row) ?? -Infinity) > order)
        const rest = (from: T) => after.slice(after.indexOf(from) + 1, after.indexOf(from) + 1 + LATER)
        if (!place.read && comic) { wait(volume, undefined); reading.push({ at: place.at, row: { comic, volume: comic.volume, place, later: after.slice(0, LATER) } }); continue }
        const next = after.find(row => !at.get(row)?.read)
        if (!next) { if (place.read) wait(volume, 0); continue }
        if (shelf.waiting.get(volume) === 0) wait(volume, this.#now())
        const came = shelf.waiting.get(volume), theirs = at.get(next)
        reading.push({ at: came ?? place.at, row: { comic: next, volume: next.volume, ...(theirs && { place: theirs }), next: true, ...(came && { fresh: true as const }), later: rest(next) } })
      }
      if (changed) await this.#store(actor, shelf)
      return { sync: reader ? 'yacreader' : 'holodeck', synced: !reader || !!known,
        reading: reading.sort((a, b) => b.at - a.at).slice(0, SHOWN).map(({ row }) => row), hidden: hidden.sort((a, b) => b.at - a.at).slice(0, OFFERED).map(({ volume, comic }) => ({ volume, comic })),
        read: read.sort((a, b) => b.at - a.at).slice(0, MARKS).map(row => row.id) }
    })
  }

  #retry(comic: PlacedComic) { if (this.#late.size < 200) this.#late.set(key(comic), { libraryId: comic.libraryId, volume: comic.volume, item: comic.item }); this.#later() }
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
