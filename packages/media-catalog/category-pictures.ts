// The full-page picture of each library category, drawn by Kind Robots and
// kept on its media host (generated pictures are not committed here). The room
// service fetches a picture once, checks that it is one, and hands it only to
// someone who has that category; the client shows a cover from inside the
// category until there is one.
import type { CategoryId } from './category.ts'

export const CATEGORY_PICTURES = 'https://media.acrocatranch.com/images/holodeck/library/'
const MAX_BYTES = 2 * 1024 * 1024
const KEEP = 6 * 60 * 60_000
const RETRY = 10 * 60_000
type Picture = { data: Buffer; mime: string }

export class CategoryPictures {
  #held = new Map<CategoryId, { picture?: Picture; until: number }>()
  #loading = new Map<CategoryId, Promise<Picture | undefined>>()
  readonly #request: typeof fetch
  readonly #now: () => number
  constructor(request: typeof fetch, now: () => number) { this.#request = request; this.#now = now }

  /** `id` is one of the fixed category names, so nothing a client sends shapes the address. */
  async get(id: CategoryId): Promise<Picture | undefined> {
    const held = this.#held.get(id)
    if (held && held.until > this.#now()) return held.picture
    let work = this.#loading.get(id)
    if (!work) {
      work = this.#load(id).catch(() => undefined).then(picture => {
        // A picture that was there stays while the host is away.
        const kept = picture ?? held?.picture
        this.#held.set(id, { picture: kept, until: this.#now() + (picture ? KEEP : RETRY) })
        return kept
      }).finally(() => { this.#loading.delete(id) })
      this.#loading.set(id, work)
    }
    return work
  }

  async #load(id: CategoryId): Promise<Picture | undefined> {
    const res = await this.#request(CATEGORY_PICTURES + id + '.webp', { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15_000) })
    if (!res.ok || Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) return undefined
    const data = Buffer.from(await res.arrayBuffer())
    if (data.length < 16 || data.length > MAX_BYTES) return undefined
    return data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP' ? { data, mime: 'image/webp' } : undefined
  }
}
