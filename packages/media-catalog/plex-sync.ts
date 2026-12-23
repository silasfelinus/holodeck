// Holodeck's films and episodes kept in step with one person's Plex: the
// saved place and the watched mark both ways, their Watchlist, and Plex's own
// collections and genres as shelves. The catalog stays the list: a title is
// shown, reported or named here only when its file is in a library this person
// may open now, except on their own Watchlist, which may hold films that are
// not here yet. Mature libraries take no part at all.
import { createHash, randomBytes } from 'node:crypto'
import { MediaAccessError } from './delivery.ts'
import { MediaIndexingError, MediaRevisionError } from './snapshot.ts'
import { matchJellyfin } from './jellyfin.ts'
import type { Item, PrivateMediaCatalog, VideoShelf } from './index.ts'
import type { GalleryArt } from './gallery.ts'
import { isWatchId, PlexClient, PlexSignIn } from './plex.ts'
import type { PlexAccount, PlexGroup, PlexSection, PlexShow, PlexSource, PlexState, PlexTitle, PlexWish } from './plex.ts'

const LISTING_MS = 30 * 60_000, GROUPS_MS = 6 * 3_600_000, FRESH_MS = 60_000, RETRY_MS = 2 * 60_000
const DAY = 86_400
/** A place this near the end is the end; Plex's own setting is usually 90%. */
const FINISHED = .95

export type PlexRef = { libraryId: string; id: string }
/** What a tile shows. `left`: episodes of a show not watched yet. */
export type PlexMark = { seconds: number; duration: number; watched: boolean; at: number; watchId?: string; listed?: boolean; left?: number }
export type PlexShelfId = 'continue' | 'watchlist' | 'collections' | 'genres'
export const PLEX_SHELVES: readonly PlexShelfId[] = ['continue', 'watchlist', 'collections', 'genres']
export type PlexTile =
  | { type: 'item'; libraryId: string; item: Item; title?: string; art?: GalleryArt; picture?: string; mark: PlexMark }
  | { type: 'folder'; libraryId: string; id: string; name: string; count: number; art?: GalleryArt; picture?: string; mark: PlexMark }
  | { type: 'group'; shelf: 'collections' | 'genres'; id: string; name: string; count: number; libraryId?: string; art?: GalleryArt; picture?: string }
  /** On the Watchlist, and not in a library that is open here. */
  | { type: 'wish'; watchId: string; name: string; year?: number; picture?: string; mark: PlexMark }
export type PlexTrouble = 'away' | 'sign-in'

type Found = { libraryId: string; id: string; item: Item; title: PlexTitle; posters: boolean }
type FoundShow = { libraryId: string; folderId: string; show: PlexShow; posters: boolean; episodes: Found[] }
type Located = { stamp: number; lists: readonly unknown[]; items: Map<string, Found>; titles: Map<string, Found>; folders: Map<string, FoundShow>; shows: Map<string, FoundShow>; watch: Map<string, Found | FoundShow> }
type Report = { seconds: number; duration: number; state: PlexState; at: number }
type Shared<T> = { value?: T; until: number; loading?: Promise<T> }

const refKey = (libraryId: string, id: string) => libraryId + ':' + id
const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
const bare = (title: string) => title.replace(/^(?:the|a|an)\s+/i, '')
const SEASON = /^(?:season|series|staffel|saison|temporada|specials?|s)[ ._-]*\d*$/i

/** Everything held for one linked account. */
class Shelf {
  readonly client: PlexClient
  readonly session = 'holodeck-' + randomBytes(8).toString('hex')
  sections: PlexSection[] = []
  titles = new Map<string, PlexTitle>()
  shows = new Map<string, PlexShow>()
  stamp = 0
  trouble?: PlexTrouble
  listing: Shared<true> = { until: 0 }
  groups: Shared<PlexGroup[]> = { until: 0 }
  recent: Shared<true> = { until: 0 }
  continuing: Shared<string[]> = { until: 0 }
  wishes: Shared<PlexWish[]> = { until: 0 }
  located?: Located
  // Places Plex has not been told yet, by its own title key.
  unsent = new Map<string, Report>()
  // What is playing: how often Plex had counted it as watched when it began.
  playing = new Map<string, { views: number; done: boolean }>()
  order = new Map<string, Promise<void>>()
  // Changes made to the Watchlist from here.
  changes = 0
  thumbs = new Map<string, string>()
  pictures = new Map<string, { data: Buffer; mime: string }>()
  constructor(client: PlexClient) { this.client = client }
}

export class PlexSync {
  readonly #catalog: Pick<PrivateMediaCatalog, 'videoShelves'>
  readonly #shelves = new Map<number, Shelf>()
  readonly #now: () => number
  #retry?: ReturnType<typeof setInterval>

  constructor(catalog: Pick<PrivateMediaCatalog, 'videoShelves'>, source: PlexSource, options: { fetch?: typeof fetch; now?: () => number } = {}) {
    this.#catalog = catalog
    this.#now = options.now ?? Date.now
    for (const account of source.accounts as PlexAccount[]) this.#shelves.set(account.user, new Shelf(new PlexClient(source, account, options.fetch ?? fetch)))
  }

  /** Read every linked account's Plex in the background, so the first browse finds it. */
  async prewarm() {
    this.#retry ??= setInterval(() => { for (const shelf of this.#shelves.values()) void this.#flush(shelf) }, 30_000)
    this.#retry.unref?.()
    for (const shelf of this.#shelves.values()) try { await this.#listing(shelf); await this.#groups(shelf) } catch { /* asked again on the next browse */ }
  }
  close() { clearInterval(this.#retry); this.#retry = undefined }

  // One read at a time of each kind; what was known stays while Plex is away.
  // `server`: asked of the house's Plex server, not of Plex's own service.
  async #share<T>(shelf: Shelf, held: Shared<T>, fresh: number, read: () => Promise<T>, server = true): Promise<T> {
    if (!held.loading && this.#now() >= held.until) {
      held.loading = read().then(value => { held.value = value; held.until = this.#now() + fresh; if (server) shelf.trouble = undefined; return value })
        .catch(error => { if (server) shelf.trouble = error instanceof PlexSignIn ? 'sign-in' : 'away'; held.until = this.#now() + Math.min(fresh, RETRY_MS); throw error })
        .finally(() => { held.loading = undefined })
      held.loading.catch(() => {})
    }
    if (held.value !== undefined) return held.value
    if (held.loading) return held.loading
    throw new Error('Plex is not answering')
  }

  #listing(shelf: Shelf) {
    return this.#share(shelf, shelf.listing, LISTING_MS, async () => {
      const sections = await shelf.client.sections()
      const titles = new Map<string, PlexTitle>(), shows = new Map<string, PlexShow>()
      for (const section of sections) {
        for (const title of await shelf.client.titles(section)) titles.set(title.key, title)
        for (const show of await shelf.client.shows(section)) shows.set(show.key, show)
      }
      for (const [key, report] of shelf.unsent) { const title = titles.get(key); if (title) this.#take(title, report) }
      shelf.sections = sections; shelf.titles = titles; shelf.shows = shows; shelf.stamp++
      return true as const
    })
  }
  #groups(shelf: Shelf) {
    return this.#share(shelf, shelf.groups, GROUPS_MS, async () => {
      const groups: PlexGroup[] = [], genres = new Map<string, PlexGroup>()
      for (const section of shelf.sections) {
        groups.push(...await shelf.client.collections(section))
        // Comedy films and comedy shows are one Comedy.
        for (const genre of await shelf.client.genres(section)) {
          const id = 'g' + createHash('sha256').update(genre.title.toLowerCase()).digest('hex').slice(0, 16), held = genres.get(id)
          if (held) held.members.push(...genre.members); else genres.set(id, { ...genre, id })
        }
      }
      return [...groups, ...genres.values()]
    })
  }
  /** Places and marks made on another screen in the last while. */
  #recent(shelf: Shelf) {
    return this.#share(shelf, shelf.recent, FRESH_MS, async () => {
      for (const section of shelf.sections) for (const seen of await shelf.client.recent(section)) this.#adopt(shelf, seen)
      return true as const
    })
  }
  #adopt(shelf: Shelf, seen: PlexTitle) {
    const title = shelf.titles.get(seen.key)
    if (!title || shelf.unsent.has(seen.key)) return title
    title.place = seen.place; title.views = seen.views; title.at = seen.at
    if (seen.duration) title.duration = seen.duration
    return title
  }
  #wishes(shelf: Shelf) {
    return this.#share(shelf, shelf.wishes, FRESH_MS, async () => {
      // A list asked for before a change made here is the old one: ask again.
      for (let tries = 0; ; tries++) {
        const changes = shelf.changes, list = await shelf.client.watchlist()
        if (changes === shelf.changes || tries >= 3) return list
      }
    }, false)
  }

  async #open(bearer: string) {
    const { actorId, shelves } = await this.#catalog.videoShelves(bearer)
    const shelf = this.#shelves.get(actorId)
    return { actorId, shelf, shelves }
  }
  /** Only with something known: a tile's mark never makes anyone wait for a whole library. */
  async #known(bearer: string) {
    const { shelf, shelves } = await this.#open(bearer)
    if (!shelf) throw new MediaAccessError()
    const loading = this.#listing(shelf)
    if (!shelf.stamp) await Promise.race([loading.catch(() => {}), new Promise(resolve => { setTimeout(resolve, 4_000).unref?.() })])
    loading.catch(() => {})
    return { shelf, located: this.#locate(shelf, shelves) }
  }

  // Which Plex title is which file here, worked out again only when either
  // list changed.
  #locate(shelf: Shelf, shelves: readonly VideoShelf[]): Located {
    const held = shelf.located
    if (held && held.stamp === shelf.stamp && held.lists.length === shelves.length && held.lists.every((list, at) => list === shelves[at]!.videos)) return held
    const located: Located = { stamp: shelf.stamp, lists: shelves.map(row => row.videos), items: new Map(), titles: new Map(), folders: new Map(), shows: new Map(), watch: new Map() }
    // The same file in two Plex libraries is one film; the first one speaks for it.
    const files = new Map<string, { path: string[]; title: PlexTitle }>()
    for (const title of shelf.titles.values()) for (const path of title.paths) { const at = path.join('/'); if (!files.has(at)) files.set(at, { path, title }) }
    const entries = [...files.values()]
    for (const library of shelves) {
      const byShow = new Map<string, { found: Found; path: string }[]>()
      const paths = new Map(library.videos.map(row => [row.id, row]))
      for (const [id, { title }] of matchJellyfin(library.folder, library.videos, entries)) {
        const video = paths.get(id)!
        const found: Found = { libraryId: library.id, id, item: video.item, title, posters: library.posters }
        located.items.set(refKey(library.id, id), found)
        if (!located.titles.has(title.key)) located.titles.set(title.key, found)
        if (title.watchId && !located.watch.has(title.watchId)) located.watch.set(title.watchId, found)
        if (title.show) { const list = byShow.get(title.show); if (list) list.push({ found, path: video.path }); else byShow.set(title.show, [{ found, path: video.path }]) }
      }
      for (const [key, rows] of byShow) {
        const show = shelf.shows.get(key), folderId = show && library.folderId(showFolder(rows.map(row => row.path)))
        if (!show || !folderId || located.folders.has(refKey(library.id, folderId))) continue
        const found: FoundShow = { libraryId: library.id, folderId, show, posters: library.posters, episodes: rows.map(row => row.found) }
        located.folders.set(refKey(library.id, folderId), found)
        if (!located.shows.has(key)) located.shows.set(key, found)
        if (show.watchId && !located.watch.has(show.watchId)) located.watch.set(show.watchId, found)
      }
    }
    shelf.located = located
    return located
  }

  #listed(shelf: Shelf, watchId: string | undefined) {
    if (!watchId) return {}
    const wishes = shelf.wishes.value
    return { watchId, ...(wishes ? { listed: wishes.some(wish => wish.watchId === watchId) } : {}) }
  }
  #mark(shelf: Shelf, title: PlexTitle): PlexMark {
    return { seconds: Math.round(title.place), duration: Math.round(title.duration), watched: title.views > 0 && !title.place, at: title.at, ...this.#listed(shelf, title.watchId) }
  }
  #showMark(shelf: Shelf, show: FoundShow): PlexMark {
    const left = new Set(show.episodes.filter(row => !row.title.views).map(row => row.title.key)).size
    return { seconds: 0, duration: 0, watched: left === 0, at: Math.max(0, ...show.episodes.map(row => row.title.at)), left, ...this.#listed(shelf, show.show.watchId) }
  }

  /** Whether this person's Plex is linked, and which shelves it fills. */
  async status(bearer: string): Promise<{ linked: boolean; ready: boolean; trouble?: PlexTrouble; shelves: { id: PlexShelfId; count: number; tile?: PlexTile }[] }> {
    const { shelf } = await this.#open(bearer)
    if (!shelf) return { linked: false, ready: false, shelves: [] }
    const { located } = await this.#known(bearer)
    if (!shelf.stamp) return { linked: true, ready: false, ...(shelf.trouble ? { trouble: shelf.trouble } : {}), shelves: [] }
    const lists = await Promise.all(PLEX_SHELVES.map(async id => {
      // Collections take a while to read the first time; the rest need not wait for them.
      const list = await Promise.race([this.#list(shelf, located, id).catch(() => undefined), new Promise<undefined>(resolve => { setTimeout(resolve, 5_000).unref?.() })])
      return { id, count: list?.length ?? 0, ...(list?.length ? { tile: list.find(tile => tile.art || tile.picture) ?? list[0]! } : {}) }
    }))
    return { linked: true, ready: true, ...(shelf.trouble ? { trouble: shelf.trouble } : {}), shelves: lists }
  }

  /** Marks for the tiles on screen; a tile Plex does not know gets none. */
  async marks(bearer: string, refs: readonly PlexRef[]): Promise<(PlexMark | null)[]> {
    const { shelf, located } = await this.#known(bearer)
    if (shelf.stamp) {
      const soon = Promise.allSettled([this.#recent(shelf), this.#wishes(shelf)])
      await Promise.race([soon, new Promise(resolve => { setTimeout(resolve, 2_500).unref?.() })])
    }
    return refs.map(ref => {
      const at = refKey(ref.libraryId, ref.id), item = located.items.get(at), show = located.folders.get(at)
      return item ? this.#mark(shelf, item.title) : show ? this.#showMark(shelf, show) : null
    })
  }

  /** Where this film was left, asked of Plex now. Null when Plex does not know the file. */
  async place(bearer: string, ref: PlexRef): Promise<PlexMark | null> {
    const { shelf, located } = await this.#known(bearer)
    const found = located.items.get(refKey(ref.libraryId, ref.id))
    if (!found) return null
    const { key } = found.title
    if (!shelf.unsent.has(key)) {
      const seen = await shelf.client.title(key)
      if (seen) this.#adopt(shelf, seen)
    }
    const title = shelf.titles.get(key) ?? found.title
    shelf.playing.set(key, { views: title.views, done: false })
    if (shelf.playing.size > 50) shelf.playing.delete(shelf.playing.keys().next().value!)
    return this.#mark(shelf, title)
  }

  /** This film is here now. Kept, and sent again later, when Plex does not answer. */
  async report(bearer: string, ref: PlexRef, seconds: number, duration: number, state: PlexState): Promise<PlexMark | null> {
    if (!Number.isFinite(seconds) || !Number.isFinite(duration) || seconds < 0 || duration <= 0 || duration > 5 * DAY || seconds > duration + 60) throw new MediaAccessError()
    const { shelf, located } = await this.#known(bearer)
    const found = located.items.get(refKey(ref.libraryId, ref.id))
    if (!found) return null
    const title = shelf.titles.get(found.title.key) ?? found.title
    const session = shelf.playing.get(title.key) ?? { views: title.views, done: false }
    shelf.playing.set(title.key, session)
    const over = seconds >= duration * FINISHED
    // Watched already: whatever the player still says from the credits changes nothing.
    if (session.done && over) return this.#mark(shelf, title)
    if (session.done) { session.done = false; session.views = title.views }
    // Opening a film and leaving again is not a place worth keeping.
    if (seconds < 60 && !over) return this.#mark(shelf, title)
    const report: Report = { seconds, duration, state, at: this.#now() }
    if (over && state === 'stopped') session.done = true
    this.#take(title, report)
    shelf.unsent.set(title.key, report)
    shelf.continuing.until = 0
    await this.#send(shelf, title.key, session.views)
    return this.#mark(shelf, title)
  }
  #take(title: PlexTitle, report: Report) {
    const finished = report.state === 'stopped' && report.seconds >= report.duration * FINISHED
    title.at = report.at
    if (finished) { title.place = 0; title.views = Math.max(1, title.views) } else title.place = report.seconds
  }
  /** One at a time for each film, always the newest place. */
  #send(shelf: Shelf, key: string, views: number) {
    const work = (shelf.order.get(key) ?? Promise.resolve()).then(async () => {
      const report = shelf.unsent.get(key)
      if (!report) return
      try {
        await shelf.client.timeline(key, report.state, report.seconds, report.duration, shelf.session)
        if (report.state === 'stopped' && report.seconds >= report.duration * FINISHED) {
          // The Plex server usually counts it by itself; it is marked here only when it did not.
          const seen = await shelf.client.title(key)
          if (seen && (seen.views <= views || seen.place > 0)) await shelf.client.markWatched(key)
        }
        if (shelf.unsent.get(key) === report) shelf.unsent.delete(key)
        shelf.trouble = undefined
      } catch (error) { shelf.trouble = error instanceof PlexSignIn ? 'sign-in' : 'away' }
    }).finally(() => { if (shelf.order.get(key) === work) shelf.order.delete(key) })
    shelf.order.set(key, work)
    return work
  }
  /** Places Plex missed, unless it has a newer one of its own by now. */
  async #flush(shelf: Shelf) {
    for (const [key, report] of [...shelf.unsent]) {
      if (this.#now() - report.at < 20_000) continue
      try {
        const seen = await shelf.client.title(key)
        if (shelf.unsent.get(key) !== report) continue
        if (!seen || seen.at > report.at) { shelf.unsent.delete(key); if (seen) this.#adopt(shelf, seen); continue }
        // Nobody is at the player any more, so the place is final.
        if (report.state !== 'stopped') report.state = 'stopped'
        await this.#send(shelf, key, seen.views)
      } catch (error) { shelf.trouble = error instanceof PlexSignIn ? 'sign-in' : 'away'; return }
    }
  }
  /** For tests, and for a tidy shutdown. */
  async flush() { for (const shelf of this.#shelves.values()) await this.#flush(shelf) }

  /** Put a film or show on this person's Watchlist, or take it off. */
  async setListed(bearer: string, watchId: string, listed: boolean) {
    if (!isWatchId(watchId)) throw new MediaAccessError()
    const { shelf, located } = await this.#known(bearer)
    // Only something they were shown: a title in their libraries, or already on the list.
    const wishes = await this.#wishes(shelf), wish = wishes.find(row => row.watchId === watchId), found = located.watch.get(watchId)
    if (!wish && !found) throw new MediaAccessError()
    if (!!wish !== listed) {
      await shelf.client.setListed(watchId, listed)
      const held = shelf.wishes.value ?? wishes
      const added: PlexWish[] = listed && found ? ['show' in found ? { watchId, type: 'show', title: found.show.title, year: found.show.year, thumb: found.show.thumb }
        : { watchId, type: 'movie', title: found.title.title, year: found.title.year, thumb: found.title.thumb }] : []
      shelf.changes++
      shelf.wishes.value = [...added, ...held.filter(row => row.watchId !== watchId)]
    }
    return { watchId, listed }
  }

  #picture(shelf: Shelf, thumb: string | undefined) {
    if (!thumb) return {}
    const id = createHash('sha256').update(thumb).digest('hex').slice(0, 32)
    if (!shelf.thumbs.has(id)) {
      if (shelf.thumbs.size >= 20_000) shelf.thumbs.delete(shelf.thumbs.keys().next().value!)
      shelf.thumbs.set(id, thumb)
    }
    return { picture: id }
  }
  #tile(shelf: Shelf, found: Found | FoundShow): PlexTile {
    if ('show' in found) return { type: 'folder', libraryId: found.libraryId, id: found.folderId, name: found.show.title, count: found.episodes.length, mark: this.#showMark(shelf, found),
      ...(found.posters ? { art: { source: 'poster', of: 'folders', id: found.folderId } } : this.#picture(shelf, found.show.thumb)) }
    return { type: 'item', libraryId: found.libraryId, item: found.item, title: found.title.title || undefined, mark: this.#mark(shelf, found.title),
      ...(found.posters ? { art: { source: 'poster', of: 'items', id: found.id } } : this.#picture(shelf, found.title.thumb)) }
  }
  #members(located: Located, group: PlexGroup) {
    const seen = new Set<Found | FoundShow>()
    for (const key of group.members) { const found = located.titles.get(key) ?? located.shows.get(key); if (found) seen.add(found) }
    return [...seen]
  }
  async #list(shelf: Shelf, located: Located, id: PlexShelfId, group?: string): Promise<PlexTile[]> {
    if (id === 'continue') {
      await this.#recent(shelf).catch(() => {})
      const keys = await this.#share(shelf, shelf.continuing, FRESH_MS, () => shelf.client.continuing())
      // Something watched here a moment ago, before Plex's own list has it.
      const here = [...shelf.unsent].filter(([key]) => shelf.titles.get(key)?.place).map(([key]) => key)
      return [...new Set([...here, ...keys])].flatMap(key => { const found = located.titles.get(key); return found && !(found.title.views && !found.title.place) ? [this.#tile(shelf, found)] : [] })
    }
    if (id === 'watchlist') {
      return (await this.#wishes(shelf)).map(wish => {
        const found = located.watch.get(wish.watchId)
        return found ? this.#tile(shelf, found) : { type: 'wish', watchId: wish.watchId, name: wish.title, year: wish.year, ...this.#picture(shelf, wish.thumb),
          mark: { seconds: 0, duration: 0, watched: false, at: 0, watchId: wish.watchId, listed: true } }
      })
    }
    const groups = (await this.#groups(shelf)).filter(row => row.kind === id)
    if (group === undefined) {
      // One with nothing in it that can be opened here is not named.
      return groups.flatMap((row): PlexTile[] => {
        const members = this.#members(located, row)
        if (!members.length) return []
        const own = this.#picture(shelf, row.thumb)
        const first = own.picture ? undefined : this.#tile(shelf, members[0]!)
        return [{ type: 'group', shelf: row.kind, id: row.id, name: row.title, count: members.length, ...own,
          ...(first && first.type !== 'wish' && first.type !== 'group' ? { ...(first.art ? { libraryId: first.libraryId, art: first.art } : {}), ...(first.picture ? { picture: first.picture } : {}) } : {}) }]
      }).sort((a, b) => natural.compare(name(a), name(b)))
    }
    const chosen = groups.find(row => row.id === group)
    const tiles = chosen ? this.#members(located, chosen).map(found => this.#tile(shelf, found)) : []
    if (!tiles.length) throw new MediaAccessError()
    // A collection keeps the order it has in Plex; a genre is an alphabetical shelf.
    return id === 'genres' ? tiles.sort((a, b) => natural.compare(name(a), name(b))) : tiles
  }

  async shelf(bearer: string, id: PlexShelfId, options: { group?: string; offset: number; limit: number; revision?: string }) {
    const { shelf, located } = await this.#known(bearer)
    if (!shelf.stamp) { if (shelf.trouble) throw new Error('Plex is not answering'); throw new MediaIndexingError() }
    if (id !== 'watchlist') void this.#wishes(shelf).catch(() => {})
    const tiles = await this.#list(shelf, located, id, options.group)
    const revision = createHash('sha256').update(JSON.stringify([id, options.group, tiles.map(tile => tile.type === 'item' ? tile.item.id : tile.type === 'wish' ? tile.watchId : tile.id)])).digest('hex')
    if (options.revision !== undefined && options.revision !== revision) throw new MediaRevisionError()
    const title = options.group === undefined ? undefined : shelf.groups.value?.find(row => row.id === options.group)?.title
    return { revision, total: tiles.length, tiles: tiles.slice(options.offset, options.offset + options.limit), ...(title ? { title } : {}) }
  }

  /** A picture one of this person's own tiles named. */
  async picture(bearer: string, id: string) {
    const { shelf } = await this.#open(bearer)
    const thumb = shelf?.thumbs.get(id)
    if (!shelf || !thumb) throw new MediaAccessError()
    let image = shelf.pictures.get(id)
    if (!image) {
      image = await shelf.client.picture(thumb)
      if (!image) throw new MediaAccessError()
      if (shelf.pictures.size >= 300) shelf.pictures.delete(shelf.pictures.keys().next().value!)
      shelf.pictures.set(id, image)
    }
    return image
  }
}

const name = (tile: PlexTile) => bare(tile.type === 'item' ? tile.title ?? tile.item.name : tile.name)

/** The folder all of a show's episodes share: the show's own, not one of its seasons. */
export function showFolder(paths: readonly string[]) {
  let shared: string[] | undefined
  for (const path of paths) {
    const folders = path.split('/').slice(0, -1)
    if (!shared) { shared = folders; continue }
    let same = 0
    while (same < shared.length && same < folders.length && shared[same] === folders[same]) same++
    shared = shared.slice(0, same)
  }
  while (shared && shared.length > 1 && SEASON.test(shared.at(-1)!)) shared.pop()
  return (shared ?? []).join('/')
}
