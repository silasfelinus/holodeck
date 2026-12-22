// Fixed pictures drawn by Kind Robots and kept on its hosts (generated pictures
// are not committed here). The room service fetches a picture once, checks that
// it is one, and keeps it for a while; who may see it is the catalog's to say.
const MAX_BYTES = 2 * 1024 * 1024
const KEEP = 6 * 60 * 60_000
const RETRY = 10 * 60_000
type Picture = { data: Buffer; mime: string }

export class HostPictures<Id extends string> {
  #held = new Map<Id, { picture?: Picture; until: number }>()
  #loading = new Map<Id, Promise<Picture | undefined>>()
  readonly #base: string
  readonly #request: typeof fetch
  readonly #now: () => number
  constructor(base: string, request: typeof fetch, now: () => number) { this.#base = base; this.#request = request; this.#now = now }

  /** `id` is one of a fixed set of names, so nothing a client sends shapes the address. */
  async get(id: Id): Promise<Picture | undefined> {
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

  async #load(id: Id): Promise<Picture | undefined> {
    const res = await this.#request(this.#base + id + '.webp', { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15_000) })
    if (!res.ok || Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) return undefined
    const data = Buffer.from(await res.arrayBuffer())
    if (data.length < 16 || data.length > MAX_BYTES) return undefined
    return data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP' ? { data, mime: 'image/webp' } : undefined
  }
}
