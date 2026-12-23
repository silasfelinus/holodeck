// Jellyfin as a second pair of eyes on libraries the catalog already walks:
// its titles and its artwork, matched to files that are on the share. Owner
// direction 2026-12-21: "We also have Jellyfin if it offers api, that would
// allow us to access an index of all mature content".
//
// Read only: it lists items and reads their primary picture, nothing else. It
// never adds a file, never decides who may see one, and when it is not set up
// or does not answer every library looks as it did without it. The API key
// stays on the room service; pictures are proxied, never linked.

export type JellyfinSource = { url: string; key: string }
export type JellyfinEntry = { id: string; path: string[]; title?: string; year?: number; runtimeMinutes?: number
  show?: string; season?: number; episode?: number
  /** Whether it has a primary picture, and that picture's width over its height. */
  picture: boolean; aspect?: number }
type Fetch = typeof fetch

const PAGE = 500
const LIMIT = 100_000
const text = (value: unknown, max = 200) => typeof value === 'string' && value.trim() && value.length <= max && !/[\x00-\x1f\x7f]/.test(value) ? value.trim() : undefined
const int = (value: unknown, min: number, max: number) => Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max ? value as number : undefined
const itemId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-?(?:[0-9a-f]{4}-?){3}[0-9a-f]{12}$/i.test(value)
export const validJellyfinKey = (key: unknown): key is string => typeof key === 'string' && /^[A-Za-z0-9]{16,128}$/.test(key)

export function jellyfinUrl(url: string) {
  const parsed = new URL(url)
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error('Invalid Jellyfin URL')
  return parsed.origin + parsed.pathname.replace(/\/+$/, '')
}
function ask(source: JellyfinSource, path: string, request: Fetch, timeout: number) {
  // Jellyfin's own scheme; the X-Emby-Token header goes away in Jellyfin 12.
  return request(jellyfinUrl(source.url) + path, { headers: { Authorization: 'MediaBrowser Token="' + source.key + '"' }, redirect: 'error', signal: AbortSignal.timeout(timeout) })
}
const parts = (path: string) => path.normalize('NFC').toLowerCase().split(/[\\/]+/).filter(Boolean)
const stem = (name: string) => name.replace(/\.[^.]+$/, '')

/** Everything Jellyfin has a video file for, in pages. */
export async function listJellyfin(source: JellyfinSource, request: Fetch = fetch): Promise<JellyfinEntry[]> {
  const entries: JellyfinEntry[] = []
  for (let start = 0; start < LIMIT; start += PAGE) {
    const params = new URLSearchParams({ Recursive: 'true', MediaTypes: 'Video', IncludeItemTypes: 'Movie,Episode,Video,MusicVideo', Fields: 'Path,PrimaryImageAspectRatio',
      EnableUserData: 'false', EnableImageTypes: 'Primary', SortBy: 'SortName', StartIndex: String(start), Limit: String(PAGE) })
    const res = await ask(source, '/Items?' + params, request, 60_000)
    if (!res.ok) throw new Error('Jellyfin listing unavailable (' + res.status + ')')
    const body = await res.json() as { Items?: unknown }
    if (!Array.isArray(body?.Items)) throw new Error('Unexpected Jellyfin listing')
    for (const row of body.Items as Record<string, unknown>[]) {
      if (!row || !itemId(row.Id) || typeof row.Path !== 'string' || row.Path.length > 4096) continue
      const path = parts(row.Path)
      if (!path.length) continue
      const title = text(row.Name), aspect = typeof row.PrimaryImageAspectRatio === 'number' && row.PrimaryImageAspectRatio > .1 && row.PrimaryImageAspectRatio < 10 ? row.PrimaryImageAspectRatio : undefined
      const ticks = typeof row.RunTimeTicks === 'number' ? Math.round(row.RunTimeTicks / 600_000_000) : 0
      const episode = row.Type === 'Episode'
      entries.push({ id: row.Id.replace(/-/g, '').toLowerCase(), path, aspect,
        // A home video is named after its file: the catalog's own clean-up of that name reads better.
        title: title && title.toLowerCase() !== stem(path.at(-1)!) ? title : undefined,
        year: int(row.ProductionYear, 1870, 3000), runtimeMinutes: int(ticks, 1, 6000),
        ...(episode ? { show: text(row.SeriesName), season: int(row.ParentIndexNumber, 0, 999), episode: int(row.IndexNumber, 0, 9999) } : {}),
        picture: !!row.ImageTags && typeof row.ImageTags === 'object' && !!(row.ImageTags as Record<string, unknown>).Primary })
    }
    if (body.Items.length < PAGE) break
  }
  return entries
}

/**
 * Which entry is which file. Jellyfin sees the share under a path of its own,
 * so a file matches on its name and the folders just above it, the library's
 * own folder included; a name found once on both sides is enough. Plex sees
 * the share the same way and is matched here too (plex-sync.ts). Two entries
 * that fit equally well match neither.
 */
export function matchJellyfin<E extends { path: string[] } = JellyfinEntry>(folder: string, files: readonly { id: string; path: string }[], entries: readonly E[]): Map<string, E> {
  const byName = new Map<string, E[]>()
  for (const entry of entries) { const name = entry.path.at(-1)!, list = byName.get(name); if (list) list.push(entry); else byName.set(name, [entry]) }
  const mine = files.map(file => ({ id: file.id, path: [folder.normalize('NFC').toLowerCase(), ...parts(file.path)] }))
  const count = new Map<string, number>()
  for (const { path } of mine) count.set(path.at(-1)!, (count.get(path.at(-1)!) ?? 0) + 1)
  const found = new Map<string, E>()
  for (const { id, path } of mine) {
    const same = byName.get(path.at(-1)!)
    if (!same) continue
    let best = 0, choice: E | undefined, tied = false
    for (const entry of same) {
      let run = 1
      while (run < path.length && run < entry.path.length && path.at(-1 - run) === entry.path.at(-1 - run)) run++
      if (run > best) { best = run; choice = entry; tied = false } else if (run === best) tied = true
    }
    if (choice && !tied && (best > 1 || (same.length === 1 && count.get(path.at(-1)!) === 1))) found.set(id, choice)
  }
  return found
}

/** An item's primary picture, no larger than a tile needs. */
export async function jellyfinPicture(source: JellyfinSource, id: string, request: Fetch = fetch) {
  if (!/^[0-9a-f]{32}$/.test(id)) throw new Error('Invalid item')
  const res = await ask(source, '/Items/' + id + '/Images/Primary?maxWidth=560&quality=85', request, 20_000)
  if (!res.ok || Number(res.headers.get('content-length') ?? 0) > 2 * 1024 * 1024) return undefined
  const data = Buffer.from(await res.arrayBuffer())
  if (!data.length || data.length > 2 * 1024 * 1024) return undefined
  const mime = data.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'image/jpeg'
    : data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'image/png'
    : data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : undefined
  return mime ? { data, mime } : undefined
}

/** The listing, kept for half an hour and refreshed behind whoever is browsing. */
export class JellyfinIndex {
  readonly source: JellyfinSource
  #entries?: JellyfinEntry[]
  #stamp = 0
  #until = 0
  #loading?: Promise<void>
  readonly #request: Fetch
  readonly #now: () => number
  constructor(source: JellyfinSource, request: Fetch, now: () => number) { this.source = source; this.#request = request; this.#now = now }

  /** What is known now; never waits and never throws. `stamp` changes only when the content does. */
  get(): { entries: JellyfinEntry[]; stamp: number } | undefined {
    if (!this.#loading && this.#now() >= this.#until) this.#loading = this.#load().finally(() => { this.#loading = undefined })
    return this.#entries && { entries: this.#entries, stamp: this.#stamp }
  }
  /** Wait for a listing under way; for start-up and tests. */
  async settle() { this.get(); await this.#loading }
  async #load() {
    try {
      const entries = await listJellyfin(this.source, this.#request)
      if (JSON.stringify(entries) !== JSON.stringify(this.#entries)) { this.#entries = entries; this.#stamp++ }
      this.#until = this.#now() + 30 * 60_000
    } catch { this.#until = this.#now() + 2 * 60_000 }
  }
}
