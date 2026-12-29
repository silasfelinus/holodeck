// The music shelves of the library: albums, artists, playlists, favorites and
// the queue, as the same tiles the page, the tablet and the wall draw. They
// only find tracks and hand them to the one music player (musicPlayer.ts).
import { LibraryFeed } from './libraryFeed'
import { trackArt } from './libraryArt'
import type { ArtRef } from './libraryArt'
import { posterHue, trackOf } from './mediaLibrary'
import { MAX_QUEUE, trackDetail, trackKey } from './musicQueue'
import type { Together } from './together.ts'
import type { Track } from './musicQueue'
import type { MusicPlayer } from './musicPlayer'
import type { SurfaceRow, TileSource } from './mediaBrowser'

export type MusicShelf = 'home' | 'album' | 'artist' | 'playlists' | 'favorites' | 'queue'
type Group = { id: string; name: string; detail: string; count: number; track?: string }
/** One stop in the music: a shelf, or an album, artist or playlist in it. */
export type MusicView = { at: 'music'; shelf: MusicShelf; library: string; label: string; open?: { id: string; name: string; cover?: ArtRef }; feed?: LibraryFeed<Track | Group>; rows: Map<number, SurfaceRow> }

export type MusicHost = {
  player: MusicPlayer
  get(path: string, signal?: AbortSignal): Promise<any>
  /** A shelf changed: draw it again if it is the one that is up. */
  changed(view?: MusicView): void
  show(view: MusicView): void
  say(message: string): void
  allows(library: string): boolean
  /** The star of a track, when favorites are known. */
  favorite(track: Track): SurfaceRow['favorite']
  /** The favorite tracks, or undefined for an account without favorites. */
  favorites(): Track[] | undefined
  begin(track: Track, tracks: Track[], at: number): void
  folders(library: string): void
  shuffle(library: string): void
}

const PAGE = 100
const opaque = /^[0-9a-f]{64}$/, slug = /^[a-z][a-z0-9-]{0,63}$/, list = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const words = (value: unknown, max = 200) => typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined
const many = (count: number, one: string) => count.toLocaleString('en-US') + ' ' + one + (count === 1 ? '' : 's')
export const SHELF_NAMES: Record<Exclude<MusicShelf, 'home'>, string> = { album: 'Albums', artist: 'Artists', playlists: 'Playlists', favorites: 'Favorites', queue: 'Queue' }

/** A track from the room service, checked. */
export function readTrack(library: string, row: any): Track | undefined {
  if (!row || typeof row.id !== 'string' || !opaque.test(row.id) || typeof row.name !== 'string') return undefined
  const { title, artist, album } = row.metadata && typeof row.metadata === 'object' ? row.metadata : {} as any
  return trackOf(library, row.id, row.name, { title: words(title), artist: words(artist), album: words(album) })
}

export class MusicShelves {
  #playlists: { id: string; name: string; tracks: Track[] }[] = []
  readonly #host: MusicHost
  /** What plays for the whole room (together.ts). */
  together?: Pick<Together, 'view' | 'press'>
  constructor(host: MusicHost) { this.#host = host }

  open(library: string, label: string, shelf: MusicShelf = 'home', open?: MusicView['open']) {
    const { get, changed, show, allows } = this.#host
    if (!allows(library)) return
    const view: MusicView = { at: 'music', shelf, library, label, open, rows: new Map() }
    if (shelf === 'album' || shelf === 'artist') {
      view.feed = new LibraryFeed<Track | Group>(async (offset, limit, revision, signal) => {
        const params = new URLSearchParams({ offset: String(offset), limit: String(limit), ...(open ? { kind: 'audio', groupBy: shelf, groupId: open.id } : { by: shelf }) })
        // A group is only good for the list it came from.
        if (open && !revision) revision = (await get('/media/libraries/' + library + '/groups?by=' + shelf + '&limit=1', signal)).revision
        if (revision) params.set('revision', revision)
        const data = await get('/media/libraries/' + library + (open ? '/items?' : '/groups?') + params, signal)
        const rows = open ? data.items : data.groups
        if (!opaque.test(data.revision) || !Number.isSafeInteger(data.total) || !Array.isArray(rows)) throw Error('Invalid music shelf')
        return { revision: data.revision, total: data.total, letters: letters(data.letters), tiles: rows.map((row: unknown) => {
          const tile = open ? readTrack(library, row) : group(row)
          if (!tile) throw Error('Invalid music shelf')
          return tile
        }) }
      }, () => changed(view))
    }
    show(view)
    void view.feed?.start()
    if (shelf === 'playlists' && !open) void this.#readPlaylists(view)
  }

  async #readPlaylists(view: MusicView) {
    try {
      const data = await this.#host.get('/media/playlists')
      const known = new Map<string, Track>()
      for (const row of Array.isArray(data.labels) ? data.labels : []) {
        const track = typeof row?.libraryId === 'string' && slug.test(row.libraryId) ? readTrack(row.libraryId, { ...row, id: row.itemId }) : undefined
        if (track) known.set(trackKey(track), track)
      }
      this.#playlists = (Array.isArray(data.playlists) ? data.playlists : []).flatMap((row: any) => {
        const name = words(row?.name, 80)
        if (!name || typeof row.id !== 'string' || !list.test(row.id) || !Array.isArray(row.tracks)) return []
        const tracks = row.tracks.flatMap((ref: any) => known.get(ref?.libraryId + ':' + ref?.itemId) ?? [])
        return [{ id: row.id, name, tracks }]
      })
    } catch { this.#host.say('Your playlists did not answer. Try again in a moment.') }
    this.#host.changed(view)
  }

  tiles(view: MusicView): TileSource {
    const { feed, shelf, open } = view
    const key = ['music', view.library, shelf, open?.id ?? ''].join(':')
    const inside = !!open || shelf === 'queue' || shelf === 'favorites'
    if (feed) return { key, total: feed.state === 'ready' ? feed.total : feed.state === 'loading' ? 24 : 0, shape: 'square', layout: inside ? 'tracks' : 'grid', letters: inside ? [] : feed.letters,
      want: (from, to) => feed.want(from, to),
      at: index => {
        const held = view.rows.get(index), tile = held ? undefined : feed.at(index)
        if (!tile) return held
        const row = 'count' in tile ? this.#group(view, tile) : this.#track(view, tile, index, () => this.#all(view))
        view.rows.set(index, row)
        return row
      } }
    const rows = shelf === 'home' ? this.#home(view) : shelf === 'queue' ? this.#queue()
      : inside ? this.#list(view).map((track, index, tracks) => this.#track(view, track, index, () => Promise.resolve(tracks))) : this.#lists(view)
    return { key, total: rows.length, shape: 'square', layout: inside ? 'tracks' : shelf === 'home' ? 'home' : 'grid', letters: [], at: index => rows[index], want: () => {} }
  }

  /** What to say in place of an empty shelf. */
  empty(view: MusicView) {
    const state = view.feed?.state
    if (state === 'indexing') return 'This library is still being indexed. A big one takes a while the first time; try again in a few minutes.'
    if (state === 'changed') return 'The library changed while loading. Choose it again.'
    if (state === 'failed') return 'That shelf is unavailable right now.'
    if (this.tiles(view).total) return undefined
    return view.shelf === 'queue' ? 'The queue is empty. Press + on a song or video to add it.' : view.shelf === 'playlists' ? 'No playlists yet. Save a queue as one in the Music panel on the page.'
      : view.shelf === 'favorites' ? 'No favorite tracks yet. Press the star on one to keep it here.' : view.open ? 'Nothing here to play.' : 'No track in this library names its ' + view.shelf + '. Folders still has everything.'
  }

  #list(view: MusicView) {
    const tracks = view.shelf === 'favorites' ? this.#host.favorites() ?? [] : this.#playlists.find(row => row.id === view.open?.id)?.tracks ?? []
    return tracks.filter(track => this.#host.allows(track.library))
  }
  /** Every track of an album or artist, however much of it is on screen. */
  async #all(view: MusicView): Promise<Track[]> {
    const { feed, open, shelf, library } = view, tracks: Track[] = []
    if (!feed || !open) return tracks
    for (let at = 0; at < feed.total; at++) { const tile = feed.at(at); if (!tile || 'count' in tile) break; tracks.push(tile) }
    if (tracks.length >= Math.min(feed.total, MAX_QUEUE)) return tracks
    const { revision } = await this.#host.get('/media/libraries/' + library + '/groups?by=' + shelf + '&limit=1')
    tracks.length = 0
    while (tracks.length < Math.min(feed.total, MAX_QUEUE)) {
      const data = await this.#host.get('/media/libraries/' + library + '/items?' + new URLSearchParams({ kind: 'audio', groupBy: shelf, groupId: open.id, revision, limit: String(PAGE), offset: String(tracks.length) }))
      const more = (Array.isArray(data.items) ? data.items : []).flatMap((row: unknown) => readTrack(library, row) ?? [])
      if (!more.length) break
      tracks.push(...more)
    }
    return tracks
  }

  /** A track in a list: pressing it plays the list from there. */
  #track(view: MusicView, track: Track, index: number, around: () => Promise<Track[]>): SurfaceRow {
    const { player, begin, favorite, say } = this.#host
    return { key: trackKey(track), label: track.title, detail: view.shelf === 'album' && view.open ? track.artist ?? '' : trackDetail(track), kind: 'audio', hue: posterHue(track.album ?? track.id), number: index + 1,
      // One record, one cover: its tracks do not each ask for theirs.
      art: view.open?.cover ?? trackArt(track), favorite: favorite(track), queue: () => { player.add(track); say(player.message) },
      open: () => { void around().then(tracks => { const at = tracks.findIndex(row => trackKey(row) === trackKey(track)); begin(track, at < 0 ? [track] : tracks, Math.max(0, at)) },
        () => begin(track, [track], 0)) } }
  }

  #group(view: MusicView, { id, name, detail, count, track }: Group): SurfaceRow {
    const art = track ? trackArt({ library: view.library, id: track }) : undefined
    return { key: view.shelf + ':' + id, label: name, detail: [detail, many(count, 'track')].filter(Boolean).join(' · '), kind: 'folder', hue: posterHue(id), art,
      open: () => this.open(view.library, view.label, view.shelf, { id, name, ...(view.shelf === 'album' && { cover: art }) }) }
  }

  #lists(view: MusicView): SurfaceRow[] {
    return this.#playlists.map(({ id, name, tracks }) => ({ key: 'playlist:' + id, label: name, detail: many(tracks.length, 'track'), kind: 'folder', hue: posterHue(id), art: tracks[0] && trackArt(tracks[0]),
      open: () => this.open(view.library, view.label, 'playlists', { id, name }) }))
  }

  #queue(): SurfaceRow[] {
    const { player, favorite } = this.#host, now = player.view()
    return player.visibleQueue.map(({ track, index }, place) => {
      const on = index === player.queue.at
      const status = on ? track.kind === 'video' ? player.video?.status?.(track) : now.running ? 'playing' : 'paused' : undefined
      return { key: 'queue:' + index + ':' + track.id + (status ? ':' + status : ''), label: track.title, detail: [status === 'playing' ? 'Playing now' : status === 'paused' ? 'Paused' : '', (track.kind === 'video' ? 'Video' : 'Music'), trackDetail(track)].filter(Boolean).join(' · '), kind: track.kind ?? 'audio', hue: posterHue(track.album ?? track.id), number: place + 1,
        art: track.kind === 'video' ? undefined : trackArt(track), favorite: undefined, open: () => { if (on) player.toggle(); else void player.goTo(index) }, remove: () => player.remove(index), removeLabel: 'Take ' + track.title + ' out of the queue' }
    })
  }

  #home(view: MusicView): SurfaceRow[] {
    const { player, favorites, folders, shuffle } = this.#host, { library, label } = view
    const now = player.view(), rows: SurfaceRow[] = []
    const tile = (key: string, name: string, detail: string, open: () => void, art?: ArtRef) => rows.push({ key: 'music-' + key, label: name, detail, kind: 'folder', hue: posterHue('music ' + key), art, open })
    const room = this.together?.view()
    if (room?.action) tile('room', room.label, room.line || 'Whoever is in the room can listen along, each with their own copy', () => { this.together!.press() })
    if (now.track) tile('now', now.track.title, now.running ? 'Playing now · press to pause' : 'Paused · press to play', () => player.toggle(), trackArt(now.track))
    tile('album', 'Albums', 'Every record, with its cover', () => this.open(library, label, 'album'))
    tile('artist', 'Artists', 'Everything by one name', () => this.open(library, label, 'artist'))
    tile('shuffle', 'Shuffle everything', 'One track after another, from anywhere', () => shuffle(library))
    if (favorites()) tile('favorites', 'Favorites', 'The tracks you starred', () => this.open(library, label, 'favorites'))
    tile('playlists', 'Playlists', 'The queues you saved', () => this.open(library, label, 'playlists'))
    if (now.count) tile('queue', 'Queue', many(now.count, 'track') + (now.index >= 0 ? ', on number ' + (now.index + 1) : ''), () => this.open(library, label, 'queue'))
    tile('folders', 'Folders', 'The library as it is on the disk', () => folders(library))
    return rows
  }
  /** Goes up when what the front shelf or the queue shows has changed. */
  drawn() { const { player } = this.#host, now = player.view(), room = this.together?.view(); return [room?.label, room?.line, now.track && trackKey(now.track), now.running, now.index, now.count, player.queue.current && player.video?.status?.(player.queue.current), player.visibleQueue.map(({track}) => trackKey(track)).join()].join('|') }
}

function group(raw: any): Group | undefined {
  const name = words(raw?.name, 323), artist = words(raw?.artist)
  if (!name || typeof raw.id !== 'string' || !opaque.test(raw.id) || !Number.isSafeInteger(raw.count) || raw.count < 1) return undefined
  const tail = artist ? ' · ' + artist : ''
  return { id: raw.id, name: tail && name.endsWith(tail) ? name.slice(0, -tail.length) : name, detail: artist ?? '', count: raw.count, track: typeof raw.track === 'string' && opaque.test(raw.track) ? raw.track : undefined }
}
const letters = (raw: unknown) => (Array.isArray(raw) ? raw : []).filter((row): row is { label: string; at: number } => !!row && /^[A-Z#]$/.test(row.label) && Number.isSafeInteger(row.at) && row.at >= 0)
  .map(({ label, at }) => ({ label, at })).slice(0, 27)
