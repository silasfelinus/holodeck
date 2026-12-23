// Where the reader is in each comic, as the room service keeps it for their
// account (and, for the owner, YACReader): what is being read, what has been
// read, and each page turned, sent on a moment later so a quick flick through
// an issue is one message.
import type { ComicMetadata } from '../../../packages/media-catalog/gallery.ts'

export type ComicPlace = { page: number; count: number; read: boolean }
export type ReadingComic = { libraryId: string; item: { id: string; name: string; comic?: ComicMetadata }; place: ComicPlace }
type Ask = (path: string, json?: unknown) => Promise<any>
const slug = /^[a-z][a-z0-9-]{0,63}$/, opaque = /^[0-9a-f]{64}$/
const whole = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= 100_000
/** How long a page has to stay before it is sent, and how old a list may be when it is looked at. */
const REST = 1500, FRESH = 20_000

function placeOf(value: any): ComicPlace | undefined {
  return value && whole(value.page) && whole(value.count) && typeof value.read === 'boolean' ? { page: value.page, count: value.count, read: value.read } : undefined
}
/** The page to open at: where it was left, or the start once its last page was reached. */
export const startPage = (place: ComicPlace) => place.count > 0 && place.page >= place.count - 1 ? 0 : place.page

export class ComicProgress {
  reading: ReadingComic[] = []
  #read = new Set<string>()
  #places = new Map<string, ComicPlace>()
  #turned?: { library: string; item: string; page: number; count: number }
  #timer?: ReturnType<typeof setTimeout>
  /** Opened without the room service saying where it was left: the page it opens at is no news. */
  #unsure = ''
  #sending: Promise<unknown> = Promise.resolve()
  #at = -Infinity
  #asked = 0
  #epoch = 0
  readonly #ask: Ask
  readonly #changed: () => void
  constructor(ask: Ask, changed: () => void) { this.#ask = ask; this.#changed = changed }

  of(item: string): ComicPlace | undefined { return this.#places.get(item) ?? (this.#read.has(item) ? { page: 0, count: 0, read: true } : undefined) }
  /** How far along it is, for a bar under its cover; none once it is read. */
  fraction(item: string) { const place = this.of(item); return place && !place.read && place.count > 1 ? Math.min(1, place.page / (place.count - 1)) : 0 }

  /** Another person, or none: nothing of the last one stays. */
  reset() {
    clearTimeout(this.#timer); this.#timer = undefined; this.#turned = undefined
    this.#epoch++; this.#at = -Infinity; this.reading = []; this.#read.clear(); this.#places.clear()
  }

  async refresh(mature: boolean, now = performance.now(), force = false) {
    if (!force && now - this.#at < FRESH) return
    this.#at = now
    const epoch = this.#epoch, asked = ++this.#asked
    await this.flush()
    const data = await this.#ask('/media/comics' + (mature ? '?mature=1' : '')).catch(() => undefined)
    if (epoch !== this.#epoch || asked !== this.#asked) return
    if (!data || !Array.isArray(data.reading) || !Array.isArray(data.read)) { this.#at = -Infinity; return }
    this.reading = data.reading.flatMap((row: any): ReadingComic[] => {
      const place = placeOf(row?.place), item = row?.item
      return place && typeof row.libraryId === 'string' && slug.test(row.libraryId) && typeof item?.id === 'string' && opaque.test(item.id) && typeof item.name === 'string' && item.name.length <= 300
        ? [{ libraryId: row.libraryId, item: { id: item.id, name: item.name, comic: item.comic }, place }] : []
    }).slice(0, 60)
    this.#read = new Set(data.read.filter((id: unknown) => typeof id === 'string' && opaque.test(id)))
    this.#places = new Map(this.reading.map(row => [row.item.id, row.place]))
    // A page turned while the list was on its way is newer than the list.
    if (this.#turned) this.#note(this.#turned)
    this.#changed()
  }

  /** The page to open a comic at, or undefined when nothing is known about it. */
  async resume(library: string, item: string): Promise<number | undefined> {
    await this.flush()
    const known = await this.#ask('/media/comics/' + library + '/' + item + '/place').catch(() => undefined), place = placeOf(known?.place)
    this.#unsure = known?.synced === true ? '' : item
    return place && startPage(place)
  }

  turned(library: string, item: string, page: number, count: number) {
    if (this.#turned && this.#turned.item !== item) void this.flush()
    if (this.#unsure) { const opening = this.#unsure === item; this.#unsure = ''; if (opening) return }
    this.#turned = { library, item, page, count }
    this.#note(this.#turned)
    clearTimeout(this.#timer)
    // The last page is what makes it read, so it goes at once: turning back straight away must not lose it.
    if (page >= count - 1) void this.flush()
    else this.#timer = setTimeout(() => void this.flush(), REST)
  }
  #note({ item, page, count }: { item: string; page: number; count: number }) {
    const read = !!this.of(item)?.read || page >= count - 1
    this.#places.set(item, { page, count, read })
    if (read) this.#read.add(item)
    this.reading = this.reading.flatMap(row => row.item.id !== item ? [row] : read ? [] : [{ ...row, place: { page, count, read } }])
  }
  /** Sends the page being read now, after any sent before it. */
  flush(): Promise<unknown> {
    clearTimeout(this.#timer); this.#timer = undefined
    const turned = this.#turned
    this.#turned = undefined
    if (turned) this.#sending = this.#sending.then(() => this.#ask('/media/comics/' + turned.library + '/' + turned.item + '/place', { page: turned.page, count: turned.count })).catch(() => {})
    return this.#sending
  }
}
