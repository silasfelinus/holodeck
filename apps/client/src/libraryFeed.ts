// A long list that is only fetched where someone is looking. The first answer
// says how long the whole list is, so a screen can lay all of it out at once,
// show placeholders, and ask for the stretch near the view as it scrolls.
export type FeedPage<T> = { revision: string; total: number; tiles: T[]; letters?: { label: string; at: number }[] }
export type FeedState = 'loading' | 'ready' | 'indexing' | 'changed' | 'failed'
type Load<T> = (offset: number, limit: number, revision: string | undefined, signal: AbortSignal) => Promise<FeedPage<T>>

const PAGE = 60
const FLIGHTS = 2
const RETRY_MS = 3_000

export class LibraryFeed<T> {
  state: FeedState = 'loading'
  total = 0
  letters: { label: string; at: number }[] = []
  #tiles = new Map<number, T>()
  #revision?: string
  #flights = new Map<number, number>()
  #wanted: [number, number] = [0, 0]
  #restarts = 0
  #retryAt = 0
  #abort = new AbortController()
  readonly #load: Load<T>
  readonly #changed: () => void
  readonly #now: () => number

  constructor(load: Load<T>, changed: () => void, now: () => number = () => performance.now()) {
    this.#load = load; this.#changed = changed; this.#now = now
  }

  /** The first stretch; resolves once the length is known, or it failed. */
  async start() { await this.#fetch(0) }
  at(index: number): T | undefined { return this.#tiles.get(index) }
  get loaded() { return this.#tiles.size }
  close() { this.#abort.abort() }

  /** Tell the feed what is near the view (inclusive). Anything missing there is fetched, nearest first. */
  want(first: number, last: number) {
    this.#wanted = [Math.max(0, first), last]
    this.#fill()
  }

  #fill() {
    if (this.state !== 'ready' || this.#abort.signal.aborted || this.#now() < this.#retryAt) return
    const [first, last] = this.#wanted
    for (let at = first; at <= Math.min(last, this.total - 1) && this.#flights.size < FLIGHTS; at++) {
      if (this.#tiles.has(at)) continue
      const covered = [...this.#flights].find(([offset, limit]) => at >= offset && at < offset + limit)
      if (covered) { at = covered[0] + covered[1] - 1; continue }
      void this.#fetch(at)
      at += PAGE - 1
    }
  }

  async #fetch(offset: number) {
    this.#flights.set(offset, PAGE)
    const signal = this.#abort.signal
    const revision = this.#revision
    try {
      const page = await this.#load(offset, PAGE, revision, signal)
      if (signal.aborted) return
      // A stretch asked for before a restart belongs to the old list.
      if (this.#revision !== revision) return
      if (revision === undefined) { this.#revision = page.revision; this.total = page.total; this.letters = page.letters ?? [] }
      page.tiles.forEach((tile, i) => this.#tiles.set(offset + i, tile))
      this.state = 'ready'
      if (!page.tiles.length && offset < this.total) this.#retryAt = this.#now() + RETRY_MS
    } catch (error) {
      if (signal.aborted || this.#revision !== revision) return
      const reason = error as { changed?: boolean; indexing?: boolean }
      if (reason?.changed && this.#restarts < 3) {
        // The library was re-read while scrolling: start its list again where the view is.
        this.#restarts++
        this.#revision = undefined; this.#tiles.clear(); this.#flights.clear(); this.state = 'loading'
        this.#changed()
        await this.#fetch(0)
        return
      }
      if (this.#revision === undefined) this.state = reason?.indexing ? 'indexing' : reason?.changed ? 'changed' : 'failed'
      else this.#retryAt = this.#now() + RETRY_MS
    } finally { if (this.#revision === revision || revision === undefined) this.#flights.delete(offset) }
    if (signal.aborted) return
    this.#changed()
    this.#fill()
  }
}
