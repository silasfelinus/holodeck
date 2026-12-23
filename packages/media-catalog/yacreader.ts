// A YACReaderLibrary server as the keeper of where someone is in each comic:
// the page, what is being read and what has been read. It has one reader, not
// accounts, so it is kept in step with the one person named in its setting.
// Nothing else in it is changed: no comic, cover, list or rating.
import { arrUrl } from './arr.ts'

type Fetch = typeof fetch
type Row = Record<string, any>
export type YacLink = { url: string; userId: number }
/** One comic in YACReader. */
export type YacRef = { library: number; comic: string }
/** `page` counts from 0. `at` is when it was last opened there, in milliseconds, or 0. */
export type YacPlace = { page: number; count: number; read: boolean; opened: boolean; at: number }
/** A comic's file as Holodeck knows it. */
export type YacFile = { name: string; bytes: number }

const COMICS = 250_000
/** How old the list of every comic may be before a new one is asked for behind the answer. */
const INDEX_MS = 3 * 60_000
const READING_MS = 5_000
/** YACReader's own ID of a library's top folder. */
const TOP = 1
const LINE = /^\/v2\/library\/(\d{1,9})\/comic\/(\d{1,18}):(.{1,1000}):(\d{1,15}):([01]):[0-9a-f]*\r?$/
const int = (value: unknown, max = Number.MAX_SAFE_INTEGER) => { const n = typeof value === 'string' && /^\d{1,16}$/.test(value) ? Number(value) : value; return Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= max ? n as number : undefined }
const named = (file: YacFile) => file.name.normalize('NFC').toLowerCase()
const exact = (file: YacFile) => file.bytes + ':' + named(file)

async function get(link: Pick<YacLink, 'url'>, path: string, request: Fetch, init: RequestInit = {}, wait = 8_000) {
  let res: Response
  try { res = await request(arrUrl(link.url) + '/v2' + path, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(wait), ...init }) }
  catch { throw new Error('YACReader did not answer') }
  if (!res.ok) throw new Error('YACReader could not be read (' + res.status + ')')
  return res
}
const json = async (link: Pick<YacLink, 'url'>, path: string, request: Fetch): Promise<unknown> =>
  (await get(link, path, request)).json().catch(() => { throw new Error('Unexpected YACReader answer') })

export async function yacLibraries(link: Pick<YacLink, 'url'>, request: Fetch): Promise<{ id: number; name: string }[]> {
  const rows = await json(link, '/libraries', request)
  if (!Array.isArray(rows)) throw new Error('Unexpected YACReader answer')
  return rows.map((row: Row) => ({ id: int(row?.id, 999_999_999), name: String(row?.name ?? '').slice(0, 120) })).filter((row): row is { id: number; name: string } => row.id !== undefined)
}

function placeOf(row: Row): YacPlace | undefined {
  const page = int(row?.current_page, 100_000), count = int(row?.num_pages, 100_000)
  if (page === undefined || count === undefined) return undefined
  // Older servers do not say whether it was opened; past the first page it was.
  const opened = typeof row.has_been_opened === 'boolean' ? row.has_been_opened : page > 1
  return { page: Math.max(0, page - 1), count, read: row.read === true, opened, at: (int(row.last_time_opened, 100_000_000_000) ?? 0) * 1000 }
}

type Index = { exact: Map<string, YacRef | null>; names: Map<string, YacRef | null>; read: Set<string> }
const refKey = (ref: YacRef) => ref.library + '/' + ref.comic
/** Keeps a comic that is the only one of its kind; two alike could be either. */
const only = (map: Map<string, YacRef | null>, key: string, ref: YacRef) => map.set(key, map.has(key) ? null : ref)

export class YacReader {
  #index?: { at: number; work: Promise<Index> }
  #newer?: Promise<unknown>
  #reading?: { at: number; work: Promise<Map<string, YacPlace>> }
  readonly #link: YacLink
  readonly #fetch: Fetch
  readonly #now: () => number
  constructor(link: YacLink, request: Fetch, now: () => number = Date.now) { this.#link = link; this.#fetch = request; this.#now = now }

  /** Every comic it has, by file name and size, and which are read. One plain list for each library. */
  #comics(): Promise<Index> {
    const held = this.#index
    if (!held) {
      const first = this.#index = { at: this.#now(), work: this.#list() }
      first.work.catch(() => { if (this.#index === first) this.#index = undefined })
      return first.work
    }
    if (this.#now() - held.at >= INDEX_MS) this.#newer ??= this.#list().then(index => { this.#index = { at: this.#now(), work: Promise.resolve(index) } },
      () => { held.at = this.#now() }).finally(() => { this.#newer = undefined })
    return held.work
  }
  /** Has the list ready before anyone opens a comic. */
  warm() { void this.#comics().catch(() => {}) }

  async #list(): Promise<Index> {
    const index: Index = { exact: new Map(), names: new Map(), read: new Set() }
    let seen = 0
    for (const library of await yacLibraries(this.#link, this.#fetch)) {
      const list = await (await get(this.#link, '/library/' + library.id + '/folder/' + TOP + '/info', this.#fetch, {}, 120_000)).text()
      for (const line of list.split('\n')) {
        const found = LINE.exec(line)
        if (!found || Number(found[1]) !== library.id) continue
        if (++seen > COMICS) throw new Error('YACReader lists too many comics')
        const ref = { library: library.id, comic: found[2]! }, file = { name: found[3]!, bytes: Number(found[4]) }
        only(index.exact, exact(file), ref); only(index.names, named(file), ref)
        if (found[5] === '1') index.read.add(refKey(ref))
      }
    }
    return index
  }

  /** The comic with this file: same name and size, or the only one of that name when the file was edited since. */
  async find(file: YacFile): Promise<YacRef | undefined> {
    const index = await this.#comics(), same = index.exact.get(exact(file))
    return (same === undefined ? index.names.get(named(file)) : same) ?? undefined
  }

  async place(ref: YacRef): Promise<YacPlace> {
    const row = await json(this.#link, '/library/' + ref.library + '/comic/' + ref.comic + '/fullinfo', this.#fetch) as Row, place = placeOf(row)
    if (!place || String(row.id) !== ref.comic) throw new Error('Unexpected YACReader answer')
    return place
  }

  /** What is being read, by `library/comic`. */
  #inProgress(): Promise<Map<string, YacPlace>> {
    if (this.#reading && this.#now() - this.#reading.at < READING_MS) return this.#reading.work
    const work = (async () => {
      const found = new Map<string, YacPlace>()
      for (const library of await yacLibraries(this.#link, this.#fetch)) {
        const rows = await json(this.#link, '/library/' + library.id + '/reading', this.#fetch)
        if (!Array.isArray(rows)) throw new Error('Unexpected YACReader answer')
        for (const row of rows.slice(0, 5000)) {
          const comic = String(row?.id ?? ''), place = placeOf(row)
          if (/^\d{1,18}$/.test(comic) && place) found.set(refKey({ library: library.id, comic }), place)
        }
      }
      return found
    })()
    const held = this.#reading = { at: this.#now(), work }
    work.catch(() => { if (this.#reading === held) this.#reading = undefined })
    return work
  }

  /** What it knows about these files: in progress with its page, or read. Files it says nothing about are left out. */
  async known<T extends YacFile>(files: readonly T[]): Promise<Map<T, { ref: YacRef; reading?: YacPlace; read: boolean }>> {
    const [index, reading] = await Promise.all([this.#comics(), this.#inProgress()]), found = new Map<T, { ref: YacRef; reading?: YacPlace; read: boolean }>()
    for (const file of files) {
      const same = index.exact.get(exact(file)), ref = same === undefined ? index.names.get(named(file)) : same
      if (!ref) continue
      const place = reading.get(refKey(ref)), read = !place && index.read.has(refKey(ref))
      if (place || read) found.set(file, { ref, reading: place, read })
    }
    return found
  }

  /** Turns to a page, as YACReader's own apps do: the last page marks the comic as read, and it stays read. */
  async save(ref: YacRef, page: number, count: number): Promise<void> {
    const { count: own } = await this.place(ref), last = page >= count - 1
    // Its count of pages can differ by one or two, so the end is its own last page and nothing else is.
    const turned = last ? own || count : own > 1 ? Math.min(page + 1, own - 1) : page + 1
    const answer = await (await get(this.#link, '/library/' + ref.library + '/comic/' + ref.comic + '/update', this.#fetch,
      { method: 'POST', headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body: 'currentPage:' + turned })).text()
    if (answer.trim() !== 'OK') throw new Error('YACReader did not take the page')
    this.#reading = undefined
    const index = await this.#index?.work.catch(() => undefined)
    if (last) index?.read.add(refKey(ref))
  }
}
