// The signed-in person's own Plex, as the media browser uses it: marks for the
// tiles on screen, the place to start a film from, where it is while it plays,
// and their Watchlist. The room service does the talking (plex-sync.ts); with
// no Plex linked all of this stays empty and nothing is asked.
import { resumePoint } from './mediaLibrary.ts'
import type { RecentEntry } from './mediaLibrary.ts'

export type PlexMark = { seconds: number; duration: number; watched: boolean; at: number; watchId?: string; listed?: boolean; left?: number }
export type PlexPlayState = 'playing' | 'paused' | 'stopped'
export type PlexShelfId = 'continue' | 'watchlist' | 'collections' | 'genres'
export const PLEX_SHELVES: Readonly<Record<PlexShelfId, string>> = { continue: 'Continue watching', watchlist: 'Watchlist', collections: 'Collections', genres: 'Genres' }
export type PlexShelf = { id: PlexShelfId; count: number; tile?: unknown }
type Ask = (path: string, options?: { json?: unknown; patience?: number }) => Promise<any>
type Place = Pick<RecentEntry, 'seconds' | 'duration' | 'at'>

/** `sure`: Plex's own place in this film is known, so it may be told a new one. */
type Playing = { key: string; sure: boolean; asking: boolean; sent: number }

const EVERY = 10_000
const key = (library: string, id: string) => library + ':' + id
const whole = (value: unknown, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : undefined
export const isWatchId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{24}$/.test(value)

export function cleanMark(raw: unknown): PlexMark | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  return { seconds: whole(row.seconds, 1e7) ?? 0, duration: whole(row.duration, 1e7) ?? 0, watched: row.watched === true, at: whole(row.at, Number.MAX_SAFE_INTEGER) ?? 0,
    ...(isWatchId(row.watchId) && typeof row.listed === 'boolean' ? { watchId: row.watchId, listed: row.listed } : {}),
    ...(whole(row.left, 1e6) === undefined ? {} : { left: row.left as number }) }
}

/** The later of the place this device remembers and the one Plex has. */
export function laterPlace(entry: Place | undefined, mark: PlexMark | null | undefined): Place | undefined {
  if (!mark) return entry
  return entry && entry.seconds > 0 && entry.at > mark.at ? entry : mark
}

export class PlexLibrary {
  linked = false
  ready = false
  trouble?: 'away' | 'sign-in'
  shelves: PlexShelf[] = []
  /** The title whose Watchlist change is on its way. */
  changing?: string
  #marks = new Map<string, PlexMark | null>()
  #asked = new Set<string>()
  #queue = new Map<string, { libraryId: string; id: string }>()
  #timer?: ReturnType<typeof setTimeout>
  #epoch = 0
  #playing?: Playing
  readonly #ask: Ask
  readonly #changed: () => void
  readonly #now: () => number
  constructor(ask: Ask, changed: () => void, now: () => number = () => performance.now()) { this.#ask = ask; this.#changed = changed; this.#now = now }

  reset() {
    this.#epoch++
    clearTimeout(this.#timer); this.#timer = undefined
    this.linked = this.ready = false; this.trouble = undefined; this.shelves = []; this.changing = undefined; this.#playing = undefined
    this.#marks.clear(); this.#asked.clear(); this.#queue.clear()
  }

  /** Whether there is a Plex, and what its shelves hold. */
  async refresh() {
    const epoch = this.#epoch
    try {
      const data = await this.#ask('/media/plex', { patience: 30_000 })
      if (epoch !== this.#epoch) return
      this.linked = data?.linked === true; this.ready = data?.ready === true
      this.trouble = data?.trouble === 'away' || data?.trouble === 'sign-in' ? data.trouble : undefined
      this.shelves = (Array.isArray(data?.shelves) ? data.shelves : []).filter((row: PlexShelf) => row && Object.hasOwn(PLEX_SHELVES, row.id) && Number.isSafeInteger(row.count))
      // Whatever has been watched elsewhere since is asked again as tiles come into view.
      this.#asked.clear()
      this.#changed()
    } catch { if (epoch === this.#epoch && this.linked) { this.trouble = 'away'; this.#changed() } }
  }

  /** What Plex says about a tile, as far as is known; asks once, with the rest of the screen. */
  mark(library: string, id: string): PlexMark | null | undefined {
    if (!this.linked) return undefined
    const at = key(library, id)
    if (!this.#asked.has(at)) {
      this.#asked.add(at); this.#queue.set(at, { libraryId: library, id })
      this.#timer ??= setTimeout(() => { this.#timer = undefined; void this.#fetch() }, 60)
    }
    return this.#marks.get(at)
  }
  learn(library: string, id: string, mark: PlexMark | null) { this.#marks.set(key(library, id), mark); this.#asked.add(key(library, id)) }

  async #fetch() {
    const batch = [...this.#queue].slice(0, 200), epoch = this.#epoch
    if (!batch.length) return
    for (const [at] of batch) this.#queue.delete(at)
    try {
      const { marks } = await this.#ask('/media/plex/marks', { json: { refs: batch.map(([, ref]) => ref) } })
      if (epoch !== this.#epoch || !Array.isArray(marks)) return
      batch.forEach(([at], i) => this.#marks.set(at, cleanMark(marks[i])))
      this.#changed()
    } catch {
      // Asked again a little later, if the tile is still being looked at.
      if (epoch === this.#epoch) setTimeout(() => { for (const [at] of batch) this.#asked.delete(at) }, 15_000)
    }
    if (epoch === this.#epoch && this.#queue.size) void this.#fetch()
  }

  /** Where Plex says this film is, asked just before it opens; undefined without an answer in time. */
  async place(library: string, item: string): Promise<PlexMark | null | undefined> {
    if (!this.linked) { this.#playing = undefined; return undefined }
    const playing: Playing = { key: key(library, item), sure: false, asking: false, sent: -Infinity }
    this.#playing = playing
    const mark = await this.#placeOf(library, item)
    if (this.#playing === playing) { if (mark === null) this.#playing = undefined; else if (mark) playing.sure = true }
    return mark
  }
  async #placeOf(library: string, item: string) {
    const epoch = this.#epoch
    try {
      const mark = cleanMark((await this.#ask('/media/plex/place', { json: { libraryId: library, id: item }, patience: 4_000 })).mark)
      if (epoch !== this.#epoch) return undefined
      this.learn(library, item, mark)
      return mark
    } catch { return undefined }
  }

  /** Where the film is now. Plex hears every ten seconds, and at once on a pause or a stop. */
  async progress(library: string, item: string, seconds: number, duration: number, state: PlexPlayState) {
    const playing = this.#playing, now = this.#now()
    if (!playing || playing.key !== key(library, item) || !Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0) return
    if (state === 'playing' && now - playing.sent < EVERY - 500) return
    if (!playing.sure) {
      // It began without Plex's own place, so nothing is written over that
      // place until it is known and the film has passed it.
      if (playing.asking) return
      playing.asking = true; playing.sent = now
      const mark = await this.#placeOf(library, item)
      playing.asking = false
      if (mark === null && this.#playing === playing) this.#playing = undefined
      if (!mark || seconds < mark.seconds) return
      playing.sure = true
    }
    playing.sent = now
    const epoch = this.#epoch
    try {
      const mark = cleanMark((await this.#ask('/media/plex/progress', { json: { libraryId: library, id: item, seconds: Math.min(seconds, duration), duration, state }, patience: 15_000 })).mark)
      if (epoch !== this.#epoch || !mark) return
      this.learn(library, item, mark)
      if (state !== 'playing') this.#changed()
    } catch { /* this device remembers the place, and it counts next time */ }
  }

  /** On or off the Watchlist, for a tile that carries one of Plex's own title IDs. */
  bookmark(mark: PlexMark | null | undefined, done?: () => void) {
    const watchId = mark?.watchId
    if (!watchId || mark.listed === undefined) return undefined
    return { saved: mark.listed, busy: this.changing !== undefined, toggle: () => void this.#list(watchId, !mark.listed, done) }
  }
  async #list(watchId: string, listed: boolean, done?: () => void) {
    if (this.changing) return
    const epoch = this.#epoch
    this.changing = watchId; this.#changed()
    let failed = false
    try {
      await this.#ask('/media/plex/watchlist', { json: { watchId, listed } })
      if (epoch === this.#epoch) for (const mark of this.#marks.values()) if (mark?.watchId === watchId) mark.listed = listed
    } catch { failed = true }
    if (epoch !== this.#epoch) return
    this.changing = undefined
    this.#changed()
    if (failed) this.onTrouble?.('Your Plex Watchlist could not be changed. Try again.')
    else done?.()
  }
  onTrouble?: (message: string) => void
}

/** How a tile shows a film: how far in, or watched. */
export function progressOf(entry: Place | undefined, mark: PlexMark | null | undefined) {
  const place = laterPlace(entry, mark)
  const resume = resumePoint(place) > 0
  return { progress: place && place.duration > 0 ? Math.max(0, Math.min(1, place.seconds / place.duration)) : 0, resume, watched: !resume && !!mark?.watched }
}
