// The pages around the one being read, loaded before they are turned to, so
// the next and the previous are already there when a hand lifts the paper.
// Each is fetched through an ordinary short-lived private grant, one at a
// time, and only the few pages asked for are kept, in memory alone.

/** A page as a picture, decoded; `id` is the page's own opaque ID. */
export type ComicPicture = { id: string; source: CanvasImageSource & { close?(): void }; width: number; height: number; blob?: Blob }
export type PageLoader = (library: string, id: string, signal: AbortSignal) => Promise<ComicPicture>

/** Which pages to have ready, the most urgent first: this one, the next, the one before, the one after next, then the next issue's first. */
export function pagesAround(pages: readonly string[], index: number, after?: string) {
  const near = [index, index + 1, index - 1, index + 2].map(at => at === pages.length ? after : pages[at])
  return [...new Set(near.filter((id): id is string => !!id))]
}

const TRIES = 3, WAIT = 700

export class ComicPages {
  #held = new Map<string, ComicPicture>()
  #tries = new Map<string, number>()
  #wanted: string[] = []
  #library = ''
  #busy?: { id: string; controller: AbortController }
  #leaving?: ReturnType<typeof setTimeout>
  #retry?: ReturnType<typeof setTimeout>
  readonly #load: PageLoader
  readonly #arrived: (picture: ComicPicture) => void
  readonly #failed: (id: string) => void
  /** `failed` is told only about the page being read. */
  constructor(load: PageLoader, arrived: (picture: ComicPicture) => void, failed: (id: string) => void) {
    this.#load = load; this.#arrived = arrived; this.#failed = failed
  }

  get(id: string | undefined) { return id === undefined ? undefined : this.#held.get(id) }

  /** Keep these pages and no others, loading what is missing in this order. */
  want(library: string, ids: readonly string[]) {
    clearTimeout(this.#leaving); this.#leaving = undefined
    if (library !== this.#library) { this.clear(); this.#library = library }
    // A page that failed while it was only near is tried afresh once it is the one being read.
    if (ids[0] !== undefined && ids[0] !== this.#wanted[0]) this.#tries.delete(ids[0])
    this.#wanted = [...ids]
    for (const [id, picture] of this.#held) if (!ids.includes(id)) { this.#held.delete(id); picture.source.close?.() }
    for (const id of this.#tries.keys()) if (!ids.includes(id)) this.#tries.delete(id)
    // The page being read waits for no other; one that nobody wants any more stops.
    if (this.#busy && (!ids.includes(this.#busy.id) || (this.#busy.id !== ids[0] && !!ids[0] && !this.#held.has(ids[0])))) { this.#busy.controller.abort(); this.#busy = undefined }
    void this.#next()
  }
  /** The comic closed. What is held goes in a moment, unless its next issue opens right away. */
  leave() { this.#leaving ??= setTimeout(() => this.clear(), 0) }
  clear() {
    clearTimeout(this.#leaving); clearTimeout(this.#retry); this.#leaving = this.#retry = undefined
    this.#busy?.controller.abort(); this.#busy = undefined
    for (const picture of this.#held.values()) picture.source.close?.()
    this.#held.clear(); this.#tries.clear(); this.#wanted = []; this.#library = ''
  }

  async #next(): Promise<void> {
    if (this.#busy) return
    const tried = (id: string) => this.#tries.get(id) ?? 0
    const [now, ...near] = this.#wanted.filter(id => !this.#held.has(id) && tried(id) < TRIES)
    // One that would not load lets the others go first, unless it is the page being read.
    const id = now === this.#wanted[0] || !now ? now : [now, ...near].sort((a, b) => tried(a) - tried(b))[0]
    if (!id) return
    clearTimeout(this.#retry)
    const busy = this.#busy = { id, controller: new AbortController() }, library = this.#library
    let picture: ComicPicture | undefined
    try { picture = await this.#load(library, id, busy.controller.signal) } catch { /* tried again below */ }
    if (this.#busy !== busy) { picture?.source.close?.(); return }
    this.#busy = undefined
    if (picture) {
      this.#tries.delete(id)
      this.#held.set(id, picture)
      this.#arrived(picture)
      return this.#next()
    }
    const tries = (this.#tries.get(id) ?? 0) + 1
    this.#tries.set(id, tries)
    if (tries >= TRIES && id === this.#wanted[0]) { this.#failed(id); return }
    this.#retry = setTimeout(() => void this.#next(), WAIT)
  }
}
