// The library's pictures: asked for a screenful at a time, newest first,
// with the viewer's own sign-in, and kept as in-memory object URLs for this
// visit only.
import type { GalleryArt } from '../../../packages/media-catalog/gallery'
import type { CategoryId } from '../../../packages/media-catalog/category'

export type ArtAccess = { origin: string; bearer: string }
export type ArtRef = { key: string; library: string; art: GalleryArt; track?: true } | { key: string; category: CategoryId } | { key: string; plex: string }
/** A category's own full-page picture. */
export const categoryRef = (category: CategoryId): ArtRef => ({ key: 'category:' + category, category })
/** A poster from the viewer's own Plex, by the room service's name for it. */
export const plexRef = (picture: string): ArtRef => ({ key: 'plex:' + picture, plex: picture })
export const artRef = (library: string, art: GalleryArt | undefined): ArtRef | undefined =>
  art && { key: library + ':' + art.source + ':' + (art.source === 'poster' ? art.of + ':' : '') + art.id, library, art }

/** The cover of a music file: the picture beside it, or the one inside it. */
export const trackArt = (track: { library: string; id: string }): ArtRef => ({ key: track.library + ':track:' + track.id, library: track.library, art: { source: 'card', id: track.id }, track: true })

type Job = { ref: ArtRef; wanted: () => boolean; done: (url: string | undefined) => void }
const KEEP = 600
const FLIGHTS = 6
const MAX_BYTES = 2 * 1024 * 1024

export class LibraryArt {
  #urls = new Map<string, string>()
  #none = new Map<string, number>()
  #running = new Map<string, Promise<string | undefined>>()
  #queue: Job[] = []
  #active = 0
  #epoch = 0
  readonly #access: () => ArtAccess | undefined
  readonly #allows: (ref: ArtRef) => boolean
  readonly #draw: (access: ArtAccess, ref: Extract<ArtRef, { art: GalleryArt }>) => Promise<Blob | undefined>
  constructor(access: () => ArtAccess | undefined, allows: (ref: ArtRef) => boolean, draw: (access: ArtAccess, ref: Extract<ArtRef, { art: GalleryArt }>) => Promise<Blob | undefined>) {
    this.#access = access; this.#allows = allows; this.#draw = draw
  }

  peek(ref: ArtRef | undefined) {
    if (!ref) return undefined
    const url = this.#urls.get(ref.key)
    // Most recently shown last, so what is on screen is never the first dropped.
    if (url) { this.#urls.delete(ref.key); this.#urls.set(ref.key, url) }
    return url
  }
  /** Asked for before and there was none (or it failed a moment ago). */
  missing(ref: ArtRef) { return (this.#none.get(ref.key) ?? 0) > performance.now() }

  /** `wanted` is asked again when a turn comes: a tile that scrolled away costs nothing. */
  load(ref: ArtRef, wanted: () => boolean = () => true): Promise<string | undefined> {
    const kept = this.peek(ref)
    if (kept) return Promise.resolve(kept)
    if (this.missing(ref)) return Promise.resolve(undefined)
    // A moment later, so a tile made just now is on the page when it is asked whether it still wants this.
    return new Promise(done => { this.#queue.push({ ref, wanted, done }); queueMicrotask(() => this.#pump()) })
  }

  #pump() {
    while (this.#active < FLIGHTS && this.#queue.length) {
      const job = this.#queue.pop()!
      const kept = this.peek(job.ref)
      if (kept || !job.wanted()) { job.done(kept); continue }
      let work = this.#running.get(job.ref.key)
      if (!work) {
        this.#active++
        const epoch = this.#epoch
        work = this.#fetch(job.ref).catch(() => undefined).then(blob => {
          if (epoch !== this.#epoch) return undefined
          if (blob) return this.#keep(job.ref.key, blob)
          this.#none.set(job.ref.key, performance.now() + 60_000)
          return undefined
        }).finally(() => { this.#active--; this.#running.delete(job.ref.key); this.#pump() })
        this.#running.set(job.ref.key, work)
      }
      void work.then(job.done)
    }
  }

  #keep(key: string, blob: Blob) {
    while (this.#urls.size >= KEEP) {
      const [oldest, url] = this.#urls.entries().next().value as [string, string]
      URL.revokeObjectURL(url); this.#urls.delete(oldest)
    }
    const url = URL.createObjectURL(blob)
    this.#urls.set(key, url)
    return url
  }

  async #get(access: ArtAccess, path: string) {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(access.origin + '/media/' + path, { headers: { Authorization: 'Bearer ' + access.bearer },
        credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(30_000) })
      if (res.status === 503 && attempt < 2) { await new Promise(resolve => setTimeout(resolve, 900 * (attempt + 1))); continue }
      if (!res.ok || !/^image\/(?:jpeg|png|webp|gif|avif)$/.test(res.headers.get('Content-Type') ?? '')) return undefined
      const blob = await res.blob()
      return blob.size > 0 && blob.size <= MAX_BYTES ? blob : undefined
    }
  }

  async #fetch(ref: ArtRef) {
    const access = this.#access()
    if (!access || !this.#allows(ref)) return undefined
    const blob = 'category' in ref ? await this.#get(access, 'categories/' + ref.category + '/picture') : 'plex' in ref ? await this.#get(access, 'plex/pictures/' + ref.plex) : await this.#inside(access, ref)
    // The sign-in or the mature switch may have changed while it was on its way.
    return this.#access()?.bearer === access.bearer && this.#allows(ref) ? blob : undefined
  }

  async #inside(access: ArtAccess, ref: Extract<ArtRef, { art: GalleryArt }>) {
    const { art } = ref, library = 'libraries/' + ref.library
    return art.source === 'model' ? await this.#draw(access, ref)
      : art.source === 'poster' ? await this.#get(access, library + '/' + art.of + '/' + art.id + '/poster')
      // Without a picture converter on the room service, a small original still shows.
      : await this.#get(access, library + '/items/' + art.id + '/card') ?? (ref.track ? undefined : await this.#get(access, library + '/items/' + art.id + '/content'))
  }

  clear() {
    this.#epoch++
    for (const url of this.#urls.values()) URL.revokeObjectURL(url)
    this.#urls.clear(); this.#none.clear(); this.#running.clear()
    for (const job of this.#queue.splice(0)) job.done(undefined)
  }
}
