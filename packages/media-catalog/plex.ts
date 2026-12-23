// Talking to Plex for one person at a time: what its movie and television
// libraries hold, how far that person got, and their Watchlist. Owner request
// 2026-12-23: "can we actually get synced with plex playtimes? Watchlist?
// Categories?"
//
// Places, watched marks, collections and genres live on the Plex Media Server
// in the house. The Watchlist belongs to the Plex account and lives with Plex
// itself (discover.provider.plex.tv), which is the only outside address here.
// A sign-in is only ever sent in a header, never in an address, a log or an
// error.
import { arrUrl } from './arr.ts'

export const PLEX_DISCOVER = 'https://discover.provider.plex.tv'
const WATCHLIST = '/library/sections/watchlist/all'
const LIBRARY = 'com.plexapp.plugins.library'
const PAGE = 500
const LIMIT = 250_000
const GROUPS = 1_000

/** One Kind Robots account's own Plex sign-in: `account` for Plex itself, `server` for the house's Plex server. */
export type PlexAccount = { user: number; account: string; server: string }
export type PlexSource = { url: string; client: string; accounts: PlexAccount[] }
export type PlexSection = { key: string; type: 'movie' | 'show'; title: string }
export type PlexShow = { key: string; title: string; year?: number; watchId?: string; thumb?: string }
/** A film or an episode with a file of its own. Seconds throughout; `at` is when it was last watched, in milliseconds. */
export type PlexTitle = { key: string; type: 'movie' | 'episode'; paths: string[][]; title: string; year?: number; show?: string; thumb?: string
  /** What Plex's Watchlist calls this film. */
  watchId?: string
  duration: number; place: number; views: number; at: number }
export type PlexGroup = { id: string; kind: 'collections' | 'genres'; title: string; thumb?: string; members: string[] }
export type PlexWish = { watchId: string; type: 'movie' | 'show'; title: string; year?: number; thumb?: string }
export type PlexState = 'playing' | 'paused' | 'stopped'
type Fetch = typeof fetch
type Row = Record<string, any>

/** Plex answered that this sign-in no longer counts. */
export class PlexSignIn extends Error {}

const text = (value: unknown, max = 300) => typeof value === 'string' && value.trim() && value.length <= max && !/[\x00-\x1f\x7f]/.test(value) ? value.trim() : undefined
const int = (value: unknown, max = 1e12) => { const n = typeof value === 'string' && /^\d{1,15}$/.test(value) ? Number(value) : value; return Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= max ? n as number : undefined }
const ratingKey = (value: unknown) => { const key = typeof value === 'number' ? String(value) : value; return typeof key === 'string' && /^\d{1,12}$/.test(key) ? key : undefined }
export const isWatchId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{24}$/.test(value)
const watchIdOf = (guid: unknown) => /^plex:\/\/(?:movie|show)\/([0-9a-f]{24})$/.exec(typeof guid === 'string' ? guid : '')?.[1]
const thumbOf = (value: unknown) => typeof value === 'string' && value.length <= 1000 && /^(?:\/(?!\/)|https:\/\/)[^\s\x00-\x1f]+$/.test(value) ? value : undefined
const rows = (value: unknown): Row[] => (Array.isArray(value) ? value : []).filter(row => row && typeof row === 'object')
export const plexPath = (path: string) => path.normalize('NFC').toLowerCase().split(/[\\/]+/).filter(Boolean)
export const validPlexToken = (token: unknown): token is string => typeof token === 'string' && /^[A-Za-z0-9._-]{16,4000}$/.test(token)
export const plexUrl = arrUrl

/** What Plex shows for this device under Settings > Authorized Devices. */
export function plexHeaders(client: string, token?: string): Record<string, string> {
  return { Accept: 'application/json', 'X-Plex-Client-Identifier': client, 'X-Plex-Product': 'Holodeck', 'X-Plex-Version': '1.0',
    'X-Plex-Platform': 'Holodeck', 'X-Plex-Device': 'Holodeck', 'X-Plex-Device-Name': 'Holodeck', ...(token ? { 'X-Plex-Token': token } : {}) }
}

export class PlexClient {
  readonly #source: PlexSource
  readonly #account: PlexAccount
  readonly #request: Fetch
  constructor(source: PlexSource, account: PlexAccount, request: Fetch) { this.#source = source; this.#account = account; this.#request = request }

  async #ask(path: string, params: Record<string, string | number> = {}, options: { outside?: boolean; method?: string; headers?: Record<string, string>; timeout?: number } = {}) {
    const query = new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)])).toString()
    const res = await this.#request((options.outside ? PLEX_DISCOVER : plexUrl(this.#source.url)) + path + (query ? '?' + query : ''), {
      method: options.method ?? 'GET', redirect: 'error', signal: AbortSignal.timeout(options.timeout ?? 20_000),
      headers: { ...plexHeaders(this.#source.client, options.outside ? this.#account.account : this.#account.server), ...options.headers } })
    if (res.status === 401) throw new PlexSignIn('Plex does not accept this sign-in any more')
    if (!res.ok) throw new Error('Plex did not answer (' + res.status + ')')
    return res
  }
  async #container(path: string, params: Record<string, string | number> = {}, options: Parameters<PlexClient['#ask']>[2] = {}): Promise<Row> {
    const body = await (await this.#ask(path, params, options)).json() as Row
    if (!body?.MediaContainer || typeof body.MediaContainer !== 'object') throw new Error('Unexpected answer from Plex')
    return body.MediaContainer
  }
  /** Every row of a long list, a page at a time. */
  async #all(path: string, params: Record<string, string | number>, options: { outside?: boolean; page?: number; limit?: number } = {}) {
    const found: Row[] = [], page = options.page ?? PAGE, limit = options.limit ?? LIMIT
    while (found.length < limit) {
      const body = await this.#container(path, params, { outside: options.outside, timeout: 120_000,
        headers: { 'X-Plex-Container-Start': String(found.length), 'X-Plex-Container-Size': String(page) } })
      const got = rows(body.Metadata)
      found.push(...got)
      const total = int(body.totalSize)
      if (!got.length || (total === undefined ? got.length !== page : found.length >= total)) break
    }
    return found.slice(0, limit)
  }

  async sections(): Promise<PlexSection[]> {
    return rows((await this.#container('/library/sections')).Directory).flatMap(row => {
      const key = ratingKey(row.key), type = row.type === 'movie' || row.type === 'show' ? row.type as 'movie' | 'show' : undefined
      return key && type ? [{ key, type, title: text(row.title) ?? '' }] : []
    })
  }

  static #title(row: Row): PlexTitle | undefined {
    const key = ratingKey(row.ratingKey), type = row.type === 'movie' || row.type === 'episode' ? row.type as 'movie' | 'episode' : undefined
    if (!key || !type) return undefined
    // A film split over several files has no one place that fits any of them.
    const paths = rows(row.Media).map(media => rows(media.Part)).filter(parts => parts.length === 1)
      .map(parts => parts[0]!.file).filter((file): file is string => typeof file === 'string' && file.length <= 4096).map(plexPath).filter(path => path.length > 0)
    return { key, type, paths, title: text(row.title) ?? '', year: int(row.year, 3000), thumb: thumbOf(row.thumb),
      ...(type === 'episode' ? { show: ratingKey(row.grandparentRatingKey) } : { watchId: watchIdOf(row.guid) }),
      duration: (int(row.duration) ?? 0) / 1000, place: (int(row.viewOffset) ?? 0) / 1000, views: int(row.viewCount, 1e6) ?? 0, at: (int(row.lastViewedAt) ?? 0) * 1000 }
  }
  static readonly #lean = { excludeElements: 'Genre,Country,Guid,Rating,Collection,Director,Writer,Role,Producer,Similar,Style,Mood,Format', excludeFields: 'summary,tagline' }

  /** Films (or episodes) with their files and this person's places in them. */
  async titles(section: PlexSection): Promise<PlexTitle[]> {
    const found = await this.#all('/library/sections/' + section.key + '/all', { type: section.type === 'movie' ? 1 : 4, ...PlexClient.#lean })
    return found.map(PlexClient.#title).filter((row): row is PlexTitle => !!row)
  }
  async shows(section: PlexSection): Promise<PlexShow[]> {
    if (section.type !== 'show') return []
    return (await this.#all('/library/sections/' + section.key + '/all', { type: 2, ...PlexClient.#lean })).flatMap(row => {
      const key = ratingKey(row.ratingKey), title = text(row.title)
      return key && title ? [{ key, title, year: int(row.year, 3000), watchId: watchIdOf(row.guid), thumb: thumbOf(row.thumb) }] : []
    })
  }
  /** What was watched last, wherever it was watched. */
  async recent(section: PlexSection, count = 60): Promise<PlexTitle[]> {
    return (await this.#all('/library/sections/' + section.key + '/all', { type: section.type === 'movie' ? 1 : 4, sort: 'lastViewedAt:desc', ...PlexClient.#lean }, { page: count, limit: count }))
      .map(PlexClient.#title).filter((row): row is PlexTitle => !!row)
  }
  async title(key: string, timeout = 5_000): Promise<PlexTitle | undefined> {
    const row = rows((await this.#container('/library/metadata/' + key, {}, { timeout })).Metadata)[0]
    return row && PlexClient.#title(row)
  }
  /** Plex's own Continue Watching: films and episodes under way, and the next episode of a show. */
  async continuing(): Promise<string[]> {
    const body = await this.#container('/hubs/continueWatching/items', {}, { headers: { 'X-Plex-Container-Start': '0', 'X-Plex-Container-Size': '100' } })
      .catch(error => { if (error instanceof PlexSignIn) throw error; return this.#container('/library/onDeck', {}, { headers: { 'X-Plex-Container-Start': '0', 'X-Plex-Container-Size': '100' } }) })
    return rows(body.Metadata).map(row => ratingKey(row.ratingKey)).filter((key): key is string => !!key)
  }

  async #members(path: string, params: Record<string, string | number> = {}) {
    return (await this.#all(path, { ...params, excludeElements: 'Media,' + PlexClient.#lean.excludeElements, excludeFields: PlexClient.#lean.excludeFields }))
      .map(row => ratingKey(row.ratingKey)).filter((key): key is string => !!key)
  }
  async collections(section: PlexSection): Promise<PlexGroup[]> {
    const found = await this.#all('/library/sections/' + section.key + '/collections', {}, { limit: GROUPS })
    return this.#each(found, async row => {
      const key = ratingKey(row.ratingKey), title = text(row.title)
      return key && title ? { id: 'c' + key, kind: 'collections', title, thumb: thumbOf(row.thumb), members: await this.#members('/library/collections/' + key + '/children') } : undefined
    })
  }
  async genres(section: PlexSection): Promise<PlexGroup[]> {
    const found = rows((await this.#container('/library/sections/' + section.key + '/genre')).Directory).slice(0, GROUPS)
    return this.#each(found, async row => {
      const key = ratingKey(row.key), title = text(row.title, 80)
      return key && title ? { id: 'g' + key, kind: 'genres', title, members: await this.#members('/library/sections/' + section.key + '/all', { type: section.type === 'movie' ? 1 : 2, genre: key }) } : undefined
    })
  }
  /** A few at a time; one that fails is left out rather than taking the rest with it. */
  async #each(found: Row[], read: (row: Row) => Promise<PlexGroup | undefined>) {
    const groups: (PlexGroup | undefined)[] = []
    let next = 0
    const worker = async () => { while (next < found.length) { const at = next++; groups[at] = await read(found[at]!).catch(error => { if (error instanceof PlexSignIn) throw error; return undefined }) } }
    await Promise.all([worker(), worker(), worker(), worker()])
    return groups.filter((row): row is PlexGroup => !!row)
  }

  /** Tell the Plex server where this film is, as Plex's own players do. */
  async timeline(key: string, state: PlexState, seconds: number, duration: number, session: string) {
    const res = await this.#ask('/:/timeline', { ratingKey: key, key: '/library/metadata/' + key, identifier: LIBRARY, state,
      time: Math.round(seconds * 1000), duration: Math.round(duration * 1000) }, { headers: { 'X-Plex-Session-Identifier': session }, timeout: 8_000 })
    await res.body?.cancel().catch(() => {})
  }
  async markWatched(key: string) {
    const res = await this.#ask('/:/scrobble', { key, identifier: LIBRARY }, { timeout: 8_000 })
    await res.body?.cancel().catch(() => {})
  }

  async watchlist(): Promise<PlexWish[]> {
    return (await this.#all(WATCHLIST, { sort: 'watchlistedAt:desc' }, { outside: true, page: 100, limit: 2_000 })).flatMap(row => {
      const watchId = watchIdOf(row.guid) ?? (isWatchId(row.ratingKey) ? row.ratingKey : undefined), title = text(row.title)
      return watchId && title && (row.type === 'movie' || row.type === 'show') ? [{ watchId, type: row.type as 'movie' | 'show', title, year: int(row.year, 3000), thumb: thumbOf(row.thumb) }] : []
    })
  }
  async setListed(watchId: string, listed: boolean) {
    const res = await this.#ask('/actions/' + (listed ? 'addToWatchlist' : 'removeFromWatchlist'), { ratingKey: watchId }, { outside: true, method: 'PUT', timeout: 10_000 })
    await res.body?.cancel().catch(() => {})
  }

  /** A poster at tile size, made by the Plex server so nothing here fetches an address Plex names. */
  async picture(thumb: string): Promise<{ data: Buffer; mime: string } | undefined> {
    const res = await this.#ask('/photo/:/transcode', { width: 480, height: 720, minSize: 1, upscale: 0, url: thumb }, { headers: { Accept: 'image/*' } })
    if (Number(res.headers.get('content-length') ?? 0) > 2 * 1024 * 1024) return undefined
    const data = Buffer.from(await res.arrayBuffer())
    if (!data.length || data.length > 2 * 1024 * 1024) return undefined
    const mime = data.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'image/jpeg'
      : data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'image/png'
      : data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : undefined
    return mime ? { data, mime } : undefined
  }
}
