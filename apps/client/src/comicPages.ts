// The pages around the one being read, loaded before they are turned to, so
// the next and the previous are already there when a hand lifts the paper.
// A few come at once and well ahead, as files, which are small; only the
// nearest are unpacked into pictures, which are large. All of it is in memory
// alone, and only while the pages are near.

/** A page as a picture, decoded; `id` is the page's own opaque ID. */
export type ComicPicture = { id: string; source: CanvasImageSource & { close?(): void }; width: number; height: number; blob?: Blob }
/** Fetches a page's file. An error with `refused` is a no, not a hiccup. */
export type PageLoader = (library: string, id: string, signal: AbortSignal) => Promise<Blob>
export type PageDecoder = (id: string, file: Blob) => Promise<ComicPicture>

/** Which pages to have ready, the most urgent first: this one and its neighbours, then further on, then further back. The next issue's first page follows the last. */
export function pagesAround(pages: readonly string[], index: number, after?: string) {
  const near = [index, index + 1, index - 1, index + 2, index + 3, index + 4, index - 2, index + 5].map(at => at === pages.length ? after : pages[at])
  return [...new Set(near.filter((id): id is string => !!id))]
}

/** How many files come at once, how many pages are held as pictures, and how long to wait before asking for one again. */
const LANES = 3, PICTURES = 4, WAIT = 500, LONGEST = 8000
/** After this many tries the reader is told that the page is late. It is still asked for. */
const LATE = 3
type Trouble = { tries: number; until: number }

export class ComicPages {
  #files = new Map<string, Blob>()
  #held = new Map<string, ComicPicture>()
  #trouble = new Map<string, Trouble>()
  #wanted: string[] = []
  #library = ''
  #loading = new Map<string, AbortController>()
  #decoding = new Set<string>()
  #leaving?: ReturnType<typeof setTimeout>
  #retry?: ReturnType<typeof setTimeout>
  readonly #load: PageLoader
  readonly #decode: PageDecoder
  readonly #arrived: (picture: ComicPicture) => void
  readonly #late: (id: string, refused: boolean) => void
  /** `late` is told only about the page being read: that it is taking long, or that it was refused. */
  constructor(load: PageLoader, decode: PageDecoder, arrived: (picture: ComicPicture) => void, late: (id: string, refused: boolean) => void) {
    this.#load = load; this.#decode = decode; this.#arrived = arrived; this.#late = late
  }

  get(id: string | undefined) { return id === undefined ? undefined : this.#held.get(id) }

  /** Keep these pages and no others, loading what is missing in this order. */
  want(library: string, ids: readonly string[]) {
    clearTimeout(this.#leaving); this.#leaving = undefined
    if (library !== this.#library) { this.clear(); this.#library = library }
    // A page that failed while it was only near is tried afresh once it is the one being read.
    if (ids[0] !== undefined && ids[0] !== this.#wanted[0]) this.#trouble.delete(ids[0])
    this.#wanted = [...ids]
    const pictures = ids.slice(0, PICTURES)
    for (const [id, picture] of this.#held) if (!pictures.includes(id)) { this.#held.delete(id); picture.source.close?.() }
    for (const map of [this.#files, this.#trouble]) for (const id of map.keys()) if (!ids.includes(id)) map.delete(id)
    for (const [id, controller] of this.#loading) if (!ids.includes(id)) { this.#loading.delete(id); controller.abort() }
    this.#next()
  }
  /** The comic closed. What is held goes in a moment, unless its next issue opens right away. */
  leave() { this.#leaving ??= setTimeout(() => this.clear(), 0) }
  clear() {
    clearTimeout(this.#leaving); clearTimeout(this.#retry); this.#leaving = this.#retry = undefined
    for (const controller of this.#loading.values()) controller.abort()
    for (const picture of this.#held.values()) picture.source.close?.()
    this.#loading.clear(); this.#held.clear(); this.#files.clear(); this.#trouble.clear(); this.#wanted = []; this.#library = ''
  }

  #next() {
    const now = performance.now(), waits: number[] = []
    for (const [at, id] of this.#wanted.entries()) {
      if (this.#held.has(id) || this.#decoding.has(id)) continue
      const wait = (this.#trouble.get(id)?.until ?? 0) - now
      if (wait > 0) { waits.push(wait); continue }
      if (this.#files.has(id)) { if (at < PICTURES) void this.#unpack(id); continue }
      // The page being read never waits for the ones ahead of it.
      if (!this.#loading.has(id) && (this.#loading.size < LANES || at === 0)) void this.#fetch(id)
    }
    clearTimeout(this.#retry)
    if (waits.length) this.#retry = setTimeout(() => this.#next(), Math.min(...waits) + 1)
  }
  async #fetch(id: string) {
    const controller = new AbortController(), library = this.#library
    this.#loading.set(id, controller)
    const mine = () => this.#loading.get(id) === controller
    try {
      const file = await this.#load(library, id, controller.signal)
      if (!mine()) return
      this.#loading.delete(id); this.#files.set(id, file)
    } catch (error) {
      if (!mine()) return
      this.#loading.delete(id); this.#failed(id, (error as { refused?: boolean })?.refused === true)
    }
    this.#next()
  }
  async #unpack(id: string) {
    const file = this.#files.get(id)!, library = this.#library
    this.#decoding.add(id)
    let picture: ComicPicture | undefined
    try { picture = await this.#decode(id, file) } catch { /* fetched again below */ }
    this.#decoding.delete(id)
    const near = library === this.#library && this.#wanted.slice(0, PICTURES).includes(id)
    if (!picture) { if (near) { this.#files.delete(id); this.#failed(id, false) } }
    else if (!near || this.#held.has(id)) picture.source.close?.()
    else { this.#trouble.delete(id); this.#held.set(id, picture); this.#arrived(picture) }
    this.#next()
  }
  #failed(id: string, refused: boolean) {
    const tries = (this.#trouble.get(id)?.tries ?? 0) + 1
    this.#trouble.set(id, { tries, until: performance.now() + Math.min(LONGEST, WAIT * 2 ** (tries - 1)) })
    if (id === this.#wanted[0] && (refused ? tries >= LATE : tries === LATE)) this.#late(id, refused)
  }
}
