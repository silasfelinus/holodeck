// What stands on the face of a world's own music player (Conductor resonance-worlds
// t-005): the track that is on with everything that works it, and the shelves to choose
// from, a page at a time. It is one more way of working the one player (musicPlayer.ts),
// with a place of its own in the shelves, so browsing here never turns the page of the
// library somebody has open on the tablet or the wall.
//
// All worlds share one desk: what you were looking at is still there in the next one.
// Pure, so what each press does is tested without a scene; worldPlayer.ts stands it in
// the room and musicDeskDraw.ts draws it.
import type { MusicPlayer } from './musicPlayer.ts'
import type { MusicShelf, MusicShelves, MusicView } from './musicShelves.ts'
import type { SurfaceRow, TileSource } from './mediaBrowser.ts'
import { trackKey } from './musicQueue.ts'
import type { Track } from './musicQueue.ts'
import type { Together } from './together.ts'

export type Rect = { x: number; y: number; width: number; height: number }
/** The face, in its own pixels. A body says how wide it stands in the world. */
export const FACE = { width: 1024, height: 768 } as const
export const COVER: Rect = { x: 40, y: 36, width: 344, height: 344 }
export const WORDS: Rect = { x: 416, y: 36, width: 568, height: 226 }
export const TIMELINE: Rect = { x: 40, y: 404, width: 944, height: 56 }
/** The passing time, under the timeline; on its own small picture, so the face is not drawn again each second. */
export const TIMES: Rect = { x: 40, y: 462, width: 944, height: 36 }
export const SHELF_VIEW: Rect = { x: 40, y: 116, width: 944, height: 540 }
const GAP = 12

/** What a body's own knobs can do; the face can do all of it and more. */
export type DeskKnob = 'previous' | 'toggle' | 'next' | 'stop' | 'shuffle' | 'quieter' | 'louder' | 'album' | 'playlists' | 'queue'
export type DeskKey = DeskKnob | 'repeat' | 'favorite' | 'volume' | 'seek' | 'artist' | 'favorites' | 'library' | 'shuffle-all' | 'together'
  | 'back' | 'play-all' | 'page-back' | 'page-on' | 'page-bar' | `tile-${number}`
export type DeskSpot = Rect & { key: DeskKey; /** It does something now. */ on: boolean; /** It is switched on. */ lit?: boolean; label?: string }
/** Bars that follow a finger instead of waiting for it to lift. */
export const slides = (key: DeskKey) => key === 'volume' || key === 'seek' || key === 'page-bar'

export type DeskShelves = Pick<MusicShelves, 'open' | 'tiles' | 'empty'>
export type DeskHost = {
  player: Pick<MusicPlayer, 'view' | 'settings' | 'set' | 'cycleRepeat' | 'toggle' | 'next' | 'previous' | 'stop' | 'seekFraction' | 'message'>
  shelves(own: { show(view: MusicView): void; changed(view?: MusicView): void; say(message: string): void; shuffle(): void; folders(): void }): DeskShelves
  /** Whether somebody is in a room with a library, the music in it, and whether all of it can be shuffled. */
  now(): { available: boolean; library?: { id: string; label: string }; shuffle: boolean; unavailable?: string }
  allows(library: string): boolean
  heart(track: Track): { saved: boolean; busy: boolean; toggle(): void } | undefined
  /** The account keeps favorites. */
  favorites(): boolean
  shuffleAll(): void
  /** The whole library, on the wall or the tablet. */
  library(): void
  /** The line under a title: artist, album and where in the queue. */
  detail(track: Track): string
  /** The track as a tile, for its cover. */
  tile(track: Track): SurfaceRow
}

export const SHELVES = [['album', 'Albums'], ['playlists', 'Playlists'], ['artist', 'Artists'], ['favorites', 'Favorites'], ['queue', 'Queue']] as const satisfies readonly (readonly [MusicShelf, string])[]
const isShelf = (key: string): key is typeof SHELVES[number][0] => SHELVES.some(([shelf]) => shelf === key)

/** How a shelf is laid out, one page of it: covers four across and two down, or seven tracks. */
export function pageOf(layout: TileSource['layout'], total: number) {
  const { x, y, width, height } = SHELF_VIEW, columns = layout === 'tracks' ? 1 : 4, rows = layout === 'tracks' ? 7 : 2
  const each = columns * rows, wide = (width - GAP * (columns - 1)) / columns, high = (height - GAP * (rows - 1)) / rows
  return { each, pages: Math.max(1, Math.ceil(total / each)),
    rect: (place: number): Rect => ({ x: x + place % columns * (wide + GAP), y: y + Math.floor(place / columns) * (high + GAP), width: wide, height: high }) }
}
/** The page bar and the letters of a sorted shelf on it, thinned so that they never touch. */
export const PAGE_BAR: Rect = { x: 192, y: 672, width: 640, height: 72 }
export function lettersOn(source: Pick<TileSource, 'letters' | 'total' | 'layout'>, least = 34) {
  const { each, pages } = pageOf(source.layout, source.total), shown: { label: string; x: number; page: number }[] = []
  if (pages > 1) for (const { label, at } of source.letters) {
    const page = Math.floor(at / each), x = PAGE_BAR.x + (page + 0.5) / pages * PAGE_BAR.width
    if (!shown.length || x - shown.at(-1)!.x >= least) shown.push({ label, x, page })
  }
  return shown
}

const row = (y: number, height: number, widths: readonly number[], x = 40) => widths.map((width, i): Rect => ({ x: x + widths.slice(0, i).reduce((sum, w) => sum + w + GAP, 0), y, width, height }))
const [SHUFFLE, PREVIOUS, TOGGLE, NEXT, REPEAT, HEART, STOP] = row(508, 112, [112, 128, 168, 128, 112, 112, 112]) as [Rect, Rect, Rect, Rect, Rect, Rect, Rect]
const [QUIETER, VOLUME, LOUDER] = row(284, 96, [96, 352, 96], 416) as [Rect, Rect, Rect]
/** With somebody else in the room there is one more key, and the volume makes room for it. */
const [SOFTER, LEVEL, STRONGER, TOGETHER] = row(284, 96, [84, 184, 84, 180], 416) as [Rect, Rect, Rect, Rect]
const FOOT = row(640, 104, Array<number>(6).fill((944 - GAP * 5) / 6))
const ALL: Rect = { x: 416, y: 284, width: 568, height: 96 }
const [ALONG, OWN] = row(284, 96, [278, 278], 416) as [Rect, Rect]
const [BACK, , PLAY_ALL, SMALL_TOGGLE, SMALL_NEXT] = row(16, 84, [132, 444, 132, 94, 94]) as [Rect, Rect, Rect, Rect, Rect]
export const SHELF_TITLE: Rect = { x: 188, y: 16, width: 440, height: 84 }
const PAGE_BACK: Rect = { x: 40, y: 672, width: 140, height: 72 }, PAGE_ON: Rect = { x: 844, y: 672, width: 140, height: 72 }

export class MusicDesk {
  /** The shelf that is open, or nothing: then the face shows what is on. */
  view?: MusicView
  /** A word about the last thing that went wrong. */
  message = ''
  /** What plays for the whole room (together.ts). */
  together?: Pick<Together, 'view' | 'press'>
  #version = 0
  #pages = new Map<string, number>()
  #source?: { version: number; view: MusicView; source: TileSource }
  readonly #shelves: DeskShelves
  readonly #host: DeskHost
  constructor(host: DeskHost) {
    this.#host = host
    this.#shelves = host.shelves({ show: view => { this.view = view.shelf === 'home' ? undefined : view; this.message = ''; this.#version++ }, changed: view => { if (!view || view === this.view) this.#version++ },
      say: message => { this.message = message; this.#version++ }, shuffle: () => host.shuffleAll(), folders: () => host.library() })
  }

  /** What is on, and what can be done about it. */
  now() {
    const { player, now, detail } = this.#host, { available, library, shuffle, unavailable } = now(), view = player.view(), { track } = view, { settings } = player
    return { available, music: !!library, shuffle, unavailable, playing: !!track, running: view.running, loading: view.loading, title: track?.title ?? '', detail: track ? detail(track) : '',
      position: view.position, duration: view.duration, next: view.next, count: view.count, /** Whose music it is, when somebody else leads it. */ led: view.with, room: this.together?.view(),
      volume: settings.muted ? 0 : settings.volume, shuffled: settings.shuffle, repeat: settings.repeat, track }
  }
  /** Read the authorized, locally loaded track clock without exposing track metadata. */
  songClock() {
    const { player, now, allows } = this.#host, view = player.view(), track = view.track
    return now().available && track && allows(track.library) && view.duration > 0
      ? { key: trackKey(track), position: view.position, duration: view.duration, running: view.running && !view.loading }
      : null
  }

  /** Close what may not be looked at any more: out of the room, or mature media switched off. */
  check() {
    if (this.view && (!this.#host.now().available || !this.#host.allows(this.view.library))) { this.view = undefined; this.#version++ }
  }

  source(): TileSource | undefined {
    const { view } = this
    if (!view) return undefined
    // The queue and the stars change without the shelf saying so.
    if (this.#source?.version !== this.#version || this.#source.view !== view || !view.feed) this.#source = { version: this.#version, view, source: this.#shelves.tiles(view) }
    return this.#source.source
  }
  get page() {
    const source = this.source()
    return source ? Math.min(this.#pages.get(source.key) ?? 0, pageOf(source.layout, source.total).pages - 1) : 0
  }
  turn(to: number) {
    const source = this.source()
    if (!source) return false
    const { pages } = pageOf(source.layout, source.total), page = Math.max(0, Math.min(pages - 1, to)), was = this.page
    this.#pages.set(source.key, page)
    return page !== was
  }
  /** The tiles on the page that is up; a row that is still on its way is undefined. */
  tiles(): { index: number; rect: Rect; row: SurfaceRow | undefined }[] {
    const source = this.source()
    if (!source) return []
    const { each, rect } = pageOf(source.layout, source.total), first = this.page * each, last = Math.min(source.total, first + each) - 1
    if (last < first) return []
    // The next page too, so that turning it finds it there.
    source.want(first, Math.min(source.total - 1, last + each))
    return Array.from({ length: last - first + 1 }, (_, place) => ({ index: first + place, rect: rect(place), row: source.at(first + place) }))
  }
  heading() {
    const { view } = this
    return !view ? '' : view.open?.name ?? SHELVES.find(([shelf]) => shelf === view.shelf)?.[1] ?? view.label
  }
  /** In place of the tiles. */
  empty() { return this.view && (this.#shelves.empty(this.view) ?? (this.view.feed?.state === 'loading' && !this.tiles().length ? 'One moment…' : undefined)) }
  heart() { const { track } = this.#host.player.view(); return track && this.#host.heart(track) }
  cover() { const { track } = this.#host.player.view(); return track && this.#host.tile(track) }

  /** Everything that can be pressed on the face now. */
  spots(): DeskSpot[] {
    const now = this.now(), open = now.available && now.music, { playing } = now
    const spot = (key: DeskKey, rect: Rect | undefined, on: boolean, more: Partial<DeskSpot> = {}): DeskSpot => ({ key, ...rect!, on, ...more })
    const { view } = this
    if (!view) {
      const heart = playing ? this.heart() : undefined, { led, room } = now, own = playing && !led, key = room?.action ? { label: room.label, lit: room.on } : null
      return [
        ...(playing ? [spot('quieter', key ? SOFTER : QUIETER, now.volume > 0), spot('volume', key ? LEVEL : VOLUME, true), spot('louder', key ? STRONGER : LOUDER, now.volume < 1), ...(key ? [spot('together', TOGETHER, true, key)] : []), spot('seek', TIMELINE, !led && now.duration > 0)]
          : [...(key ? [spot('together', ALONG, true, key)] : []), spot('shuffle-all', key ? OWN : ALL, open && now.shuffle, { label: 'Shuffle everything' })]),
        spot('shuffle', SHUFFLE, open, { lit: now.shuffled }), spot('previous', PREVIOUS, own), spot('toggle', TOGGLE, playing || open), spot('next', NEXT, own && now.next),
        spot('repeat', REPEAT, open, { lit: now.repeat !== 'off' }), spot('favorite', HEART, !!heart && !heart.busy, { lit: heart?.saved }), spot('stop', STOP, playing),
        ...SHELVES.map(([shelf, label], i) => spot(shelf, FOOT[i], shelf === 'queue' ? now.available && now.count > 0 : open && (shelf !== 'favorites' || this.#host.favorites()), { label })),
        spot('library', FOOT[5], open, { label: 'Library' }),
      ]
    }
    const source = this.source()!, { pages } = pageOf(source.layout, source.total), { page } = this, tiles = this.tiles()
    return [spot('back', BACK, true), ...(view.open && source.layout === 'tracks' ? [spot('play-all', PLAY_ALL, !!tiles.length, { label: 'Play' })] : []),
      spot('toggle', SMALL_TOGGLE, playing), spot('next', SMALL_NEXT, playing && !now.led && now.next),
      ...tiles.map(({ index, rect, row }) => spot(`tile-${index}`, rect, !!row)),
      ...(pages > 1 ? [spot('page-back', PAGE_BACK, page > 0), spot('page-bar', PAGE_BAR, true), spot('page-on', PAGE_ON, page < pages - 1)] : [])]
  }
  spotAt(x: number, y: number) { return this.spots().find(spot => x >= spot.x && x < spot.x + spot.width && y >= spot.y && y < spot.y + spot.height) }

  /** Do what a key does; `along` is how far along a bar it was pressed. False when it does nothing now. */
  act(key: DeskKey, along = 0.5): boolean {
    const { player, now, shuffleAll } = this.#host, { available, library, shuffle } = now()
    if (!available) return false
    const { track } = player.view(), at = Math.max(0, Math.min(1, along)), { volume, muted } = player.settings
    this.message = ''; this.#version++
    if (key === 'toggle') {
      if (track) player.toggle()
      // Nothing to go on with: choose something.
      else if (library) this.#shelves.open(library.id, library.label, 'album')
      else return false
    } else if (key === 'shuffle') player.set({ shuffle: !player.settings.shuffle })
    else if (key === 'repeat') player.cycleRepeat()
    else if (key === 'together') return !!this.together?.press()
    else if (key === 'shuffle-all') { if (!shuffle) return false; shuffleAll() }
    else if (key === 'volume') player.set({ volume: Math.round(at * 20) / 20, muted: false })
    else if (key === 'quieter' || key === 'louder') player.set({ volume: Math.round(Math.max(0, Math.min(1, (muted ? 0 : volume) + (key === 'louder' ? 0.1 : -0.1))) * 20) / 20, muted: false })
    else if (key === 'library') { if (!library) return false; this.#host.library() }
    else if (key === 'back') { const { view } = this; if (!view) return false; if (view.open) this.#shelves.open(view.library, view.label, view.shelf); else this.view = undefined }
    else if (key === 'page-back' || key === 'page-on') return this.turn(this.page + (key === 'page-on' ? 1 : -1))
    else if (key === 'page-bar') { const source = this.source(); return !!source && this.turn(Math.floor(at * pageOf(source.layout, source.total).pages)) }
    else if (key === 'play-all' || key.startsWith('tile-')) return this.#choose(key === 'play-all' ? 0 : Number(key.slice(5)))
    else if (isShelf(key)) { const from = library ?? (track && { id: track.library, label: 'Music' }); if (!from) return false; this.#shelves.open(from.id, from.label, key) }
    else if (!track) return false
    else if (key === 'seek') player.seekFraction(at)
    else if (key === 'next') void player.next()
    else if (key === 'previous') void player.previous()
    else if (key === 'stop') player.stop()
    else if (key === 'favorite') this.heart()?.toggle()
    return true
  }
  #choose(index: number) {
    const tile = this.source()?.at(index), { view } = this
    if (!tile || !view) return false
    tile.open()
    // A track was chosen to be heard: show it. In the queue one looks on.
    if (tile.kind === 'audio' && view.shelf !== 'queue' && this.view === view) this.view = undefined
    return true
  }

  /** Everything the face shows, as one word: it is drawn again only when this changes. The time is not in it. */
  drawn() {
    const { position, track, ...now } = this.now(), { view } = this
    return JSON.stringify([now, Math.round(now.duration), this.message || this.#host.player.message, view ? [this.source()!.key, this.page, this.source()!.total, this.empty(), this.tiles().map(({ row }) => row && [row.key, row.label, row.detail, row.favorite?.saved])]
      : [this.#host.favorites(), this.heart()?.saved, this.heart()?.busy, track?.id]])
  }
  say() { return this.message || this.#host.player.message || this.together?.view().line || '' }
}
