// Holodeck Media: the authorized catalog as pictures (owner direction
// 2026-12-21). It opens on categories, then shows large tiles in a long
// scrolling gallery that fetches only what is near the view. The page, the
// tablet and the poster wall are three views of this one browser. Opening an
// item hands it to SharedMediaPanel's private viewing, which owns playback
// grants, renewal, cleanup and the in-room cinema screen. No second pipeline.
import type { SharedMediaPanel } from './sharedMediaPanel'
import { ComicProgress } from './comicProgress'
import { audioTitle, comicFault, comicTitle, displayTitle, posterHue, progressFraction, RecentMedia, resumePage, resumePoint, trackOf, videoTitle } from './mediaLibrary'
import type { RecentEntry, Video } from './mediaLibrary'
import { MAX_MODEL_BYTES, modelExtension } from './modelFormat'
import { modelPicture } from './modelPicture'
import { timeLabel } from './mediaTransport'
import type { TransportState } from './mediaTransport'
import type { ComicAction } from './comicLayout'
import { BookPlayer, SKIP, bookDetail, bookFault, cleanBook, cleanPlace } from './bookPlayer'
import type { BookPlace } from './bookPlayer'
import type { BookMetadata } from '../../../packages/media-catalog/books'
import type { ComicView } from './comicStand'
import { MusicDesk } from './musicDesk'
import type { Together } from './together'
import { MatureMedia, PIN_KEYS, PIN_MIN, type MaturePinKey } from './matureMedia'
import type { ModelViewer } from './modelViewer'
import type { Vector3 } from '@babylonjs/core'
import type { LibraryModelDetail, LibraryRow, LibraryTabletAction, LibraryTabletState } from './toolkitState'
import { TileArt } from './libraryTileArt'
import { LibraryFeed } from './libraryFeed'
import type { FeedPage } from './libraryFeed'
import { LibraryArt, artRef, categoryRef, plexRef, trackArt } from './libraryArt'
import type { ArtRef } from './libraryArt'
import { LibraryPage, node } from './libraryPage'
import type { TileShape } from './libraryGrid'
import { categoriesOf } from './libraryCategories'
import type { CategoryShelf } from './libraryCategories'
import type { ComicMetadata, GalleryArt, GalleryTile } from '../../../packages/media-catalog/gallery'
import { readComicName } from '../../../packages/media-catalog/gallery'
import { libraryCategory } from '../../../packages/media-catalog/category'
import type { CategoryId } from '../../../packages/media-catalog/category'
import { MEDIA_SHELVES } from './mediaTablet'
import type { MediaShelves } from './mediaTablet'
import { MusicShelves, readTrack, SHELF_NAMES } from './musicShelves'
import type { MusicView } from './musicShelves'
import type { MusicPlayer } from './musicPlayer'
import { trackDetail, trackKey } from './musicQueue'
import type { Track } from './musicQueue'
import { cleanMark, laterPlace, PlexLibrary, PLEX_SHELVES, progressOf } from './plexLibrary'
import type { PlexMark, PlexShelfId } from './plexLibrary'

export type Kind = 'image' | 'video' | 'audio' | 'model' | 'comic' | 'book'
// Radarr-backed libraries are 'films' (genre shelves of single-film folders),
// Sonarr-backed ones 'series'; both carry real titles and server posters.
export type Library = { id: string; label: string; kinds: Kind[]; layout: 'files' | 'films' | 'series'; posters: boolean; category: CategoryId }
const GENERAL_MUSIC = 'music'
const MATURE_MUSIC = 'literotica'
/** Longer than this, a track is a mix or a story, and goes on where it was left. */
const LONG_TRACK = 15 * 60
/** What this client can open; books and other documents are for Serendipity's reader. */
const SHOW = 'image,video,audio,model,comic'

type Music = { title?: string; artist?: string; album?: string }
const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0) + ' MB'

// `picture`: the picture saved beside an item (see attachModelPictures in the catalog).
type Item = { id: string; kind: Kind; name: string; folder: string; bytes: number; video?: Video; comic?: ComicMetadata; book?: BookMetadata; metadata?: Music; picture?: string }
type Crumb = { id: string; name: string }
type Issue = { id: string; name: string }
type RawTile = { type: 'folder'; id: string; name: string; count: number; art?: GalleryArt } | { type: 'item'; item: Item; title?: string; art?: GalleryArt }
/** One picture tile, the same object on every surface that shows it. */
export type SurfaceRow = LibraryRow & { key: string; hue: number; open: () => void; art?: ArtRef
  /** The tablet and wall show a model's details first; the page opens it straight away. */
  select?: () => void; remove?: () => void; removeLabel?: string; favorite?: { saved: boolean; busy: boolean; toggle: () => void }; progress?: number; resume?: boolean; category?: CategoryId; number?: number
  /** A comic read to its end. */
  read?: boolean
  /** Seen to the end, as Plex counts it. */
  watched?: boolean
  /** On the viewer's Plex Watchlist or not; absent for what cannot be. */
  listed?: { saved: boolean; busy: boolean; toggle: () => void }
  /** Put a track at the end of the music queue. */
  queue?: () => void
  /** Where folders are chosen to play (folderPicker.ts): how many are further in, and whether this one is chosen, on its own or with one around it. */
  inside?: number; pick?: { state: 'in' | 'around' | 'out'; toggle: () => void } }
/** What a surface lays out: how many tiles, how they are shaped, and each one once it is known. */
export type TileSource = { key: string; total: number; shape: TileShape; layout: 'home' | 'grid' | 'tracks'
  /** The full-page picture behind the tiles: the category that is open. */
  scene?: SurfaceRow
  letters: { label: string; at: number }[]; at(index: number): SurfaceRow | undefined; want(first: number, last: number): void }
type LibraryView = { at: 'library'; library: Library; trail: Crumb[]; query: string; shape?: TileShape; feed: LibraryFeed<RawTile>; rows: Map<number, SurfaceRow> }
type FavoritesView = { at: 'favorites'; kind?: Kind }
/** One of the shelves the viewer's own Plex fills, or one collection or genre in it. */
type PlexView = { at: 'plex-shelf'; shelf: PlexShelfId; group?: Crumb; feed: LibraryFeed<PlexTile>; rows: Map<number, SurfaceRow> }
type PlexTile = { type: 'item'; library: string; tile: Extract<RawTile, { type: 'item' }>; picture?: string }
  | { type: 'folder'; library: string; id: string; name: string; count: number; art?: ArtRef }
  | { type: 'group'; shelf: PlexShelfId; id: string; name: string; count: number; art?: ArtRef }
  | { type: 'wish'; id: string; name: string; year?: number; art?: ArtRef; mark: PlexMark }
/** The chapters of the open book, over the shelf it was opened from. */
type ChaptersView = { at: 'chapters'; back: View }
type View = { at: 'home' } | { at: 'plex' } | PlexView | { at: 'recent' } | { at: 'reading'; off?: boolean } | FavoritesView | { at: 'category'; id: CategoryId } | LibraryView | ChaptersView | MusicView

type FavoriteRow = { libraryId: string; tile: Extract<RawTile, { type: 'item' }> }
const FAVORITE_TYPES: Readonly<Record<Kind, string>> = { image: 'Pictures', video: 'Videos', audio: 'Audio', model: '3D models', comic: 'Comics', book: 'Audiobooks' }
const FAVORITE_ORDER = Object.keys(FAVORITE_TYPES) as Kind[]
const favoriteKey = (library: string, item: string) => library + ':' + item

const NOTHING: TileSource = { key: 'none', total: 0, shape: 'wide', layout: 'home', letters: [], at: () => undefined, want: () => {} }
const slug = /^[a-z][a-z0-9-]{0,63}$/
const opaque = /^[0-9a-f]{64}$/

function text(value: unknown, max = 200) { return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined }
function whole(value: unknown, max: number) { return Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= max ? value as number : undefined }

function cleanMusic(raw: unknown): Music | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const music: Music = { title: text(row.title), artist: text(row.artist), album: text(row.album) }
  return Object.values(music).some(value => value !== undefined) ? music : undefined
}

const FORMS = ['volume', 'Collection', 'One-shot', 'Hardcover', 'Omnibus'] as const
function cleanComic(raw: unknown): ComicMetadata | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>, series = text(row.series)
  return series ? { series, issue: text(row.issue, 50), title: text(row.title), year: whole(row.year, 3000), form: FORMS.find(form => form === row.form) } : undefined
}

/** Keep only the metadata fields the browser shows, type-checked. */
function cleanVideo(raw: unknown): Video | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const video: Video = { title: text(row.title), year: whole(row.year, 3000), show: text(row.show),
    season: whole(row.season, 999), episode: whole(row.episode, 9999), runtimeMinutes: whole(row.runtimeMinutes, 6000) }
  return Object.values(video).some(value => value !== undefined) ? video : undefined
}


export class MediaBrowser {
  private panel: SharedMediaPanel
  private root = document.getElementById('media-browser') as HTMLElement
  private launcher = document.getElementById('media-browser-open') as HTMLButtonElement
  private rail = document.getElementById('media-browser-rail') as HTMLElement
  private crumbs = document.getElementById('media-browser-crumbs') as HTMLElement
  private status = document.getElementById('media-browser-status') as HTMLElement
  private search = document.getElementById('media-browser-search') as HTMLInputElement
  private now = document.getElementById('media-browser-now') as HTMLElement
  private nowTitle = document.getElementById('media-browser-now-title') as HTMLElement
  private nowDetail = document.getElementById('media-browser-now-detail') as HTMLElement
  private prev = document.getElementById('media-browser-prev') as HTMLButtonElement
  private next = document.getElementById('media-browser-next') as HTMLButtonElement
  private nowArt = document.getElementById('media-browser-now-art') as HTMLImageElement
  private nowPicture = ''
  private toggle = document.getElementById('media-browser-toggle') as HTMLButtonElement
  private interval = document.getElementById('media-browser-interval') as HTMLButtonElement
  private captions = document.getElementById('media-browser-captions') as HTMLButtonElement
  private scrub = document.getElementById('media-browser-scrub') as HTMLInputElement
  private shuffle = document.getElementById('media-browser-shuffle') as HTMLButtonElement
  private shuffleSource = document.getElementById('media-browser-shuffle-source') as HTMLButtonElement
  private shuffleContinue = document.getElementById('media-browser-shuffle-continue') as HTMLButtonElement
  private shuffling = false
  private matureShuffle = false
  private playEpoch = 0
  private stop = document.getElementById('media-browser-stop') as HTMLButtonElement
  private depthButton = document.querySelector<HTMLButtonElement>('#media-browser-live-depth')!
  private depthStatus = document.querySelector<HTMLElement>('#media-browser-live-depth-status')!
  private catalog: Library[] = []
  private get libraries() { return this.catalog.filter(row => this.maturity.allows(row.id)) }
  private get categories() { return categoriesOf(this.libraries) }
  private get pickCategories() { return categoriesOf(this.libraries.filter(row => row.kinds.includes('video'))) }
  private recentRows() { return this.recent.list().filter(row => this.maturity.allows(row.libraryId)) }
  private get hasMatureMedia() { return this.catalog.some(row => this.maturity.isMature(row.id) && this.maturity.hasLibrary(row.id)) }
  private matureButton = document.querySelector<HTMLButtonElement>('#media-mature-toggle')!
  private pinButton = document.querySelector<HTMLButtonElement>('#media-mature-pin')!
  private pinDialog = document.querySelector<HTMLDialogElement>('#media-pin-dialog')!
  private wasMature = false
  private catalogVersion = -1
  private pendingLibrary?: string
  private view?: View
  private epoch = 0
  private queuedVideo?: Track
  private recent: RecentMedia = new RecentMedia(undefined, 'none')
  private favoriteActor?: number
  private favorites = new Map<string, FavoriteRow>()
  private favoriteState: 'idle' | 'loading' | 'ready' | 'error' = 'idle'
  private favoriteMutation?: string
  private favoriteRequest?: AbortController
  private favoriteMessage = ''
  private names = new Map<string, string>()
  private videos = new Map<string, Video>()
  private comics = new Map<string, ComicMetadata>()
  private music = new Map<string, Music>()
  private covers = new Map<string, { art?: ArtRef; count?: number } | 'asked'>()
  // Each category's own picture, once it is known whether there is one.
  private scenes = new Map<CategoryId, 'asked' | 'none' | 'there'>()
  // The comic that is open, and the ones after it in the folder it was opened from.
  private comic?: { library: string; item: string; title: string; later: Issue[] }
  private nextIssue?: { item: string; pages: Promise<string[]> }
  private reading = new ComicProgress((path, json) => this.get(path, undefined, undefined, json), () => {
    if (this.view?.at === 'library') this.view.rows.clear()
    if (this.view) { this.version++; this.render() }
  })
  // The open audiobook, and this person's place in every one they have begun.
  private book: BookPlayer
  private bookTile?: SurfaceRow
  private bookPage = false
  private bookDrawn = -1
  private places = new Map<string, { libraryId: string; item: Item; place: BookPlace }>()
  private chapterButton = document.getElementById('media-browser-chapters') as HTMLButtonElement
  private speedButton = document.getElementById('media-browser-speed') as HTMLButtonElement
  private clipButton = document.getElementById('media-browser-clip') as HTMLButtonElement
  private danceButton = document.createElement('button')
  private ticker?: number
  private models?: ModelViewer
  private loading?: Promise<void>
  private tabletTried = false
  private sourceCache?: { view: View; version: number; source: TileSource }
  private version = 0
  readonly art: LibraryArt
  /** The same pictures, decoded for the tablet and the wall. */
  readonly pictures = new TileArt((row, wanted) => row.art ? this.art.load(row.art, wanted) : Promise.resolve(undefined))
  private page: LibraryPage
  /** Albums, artists, playlists and the queue. */
  private shelves: MusicShelves
  private musicDrawn = ''
  /** The face of the music players that stand in the worlds (worldPlayer.ts): the same shelves, with a place of their own in them. */
  readonly desk: MusicDesk
  /** The viewer's own Plex, when they linked one. */
  private plex = new PlexLibrary((path, options = {}) => this.get(path, undefined, options.patience, options.json), () => this.plexChanged())
  // The 3D model chosen on the tablet.
  pocketSelection?: { choosing(): boolean; pick(library: string, item: string, title: string): void }
  private chosen?: { library: string; item: Item; label: string; folder: string; status: string; art?: ArtRef; tile: SurfaceRow; studio?: { hash: string; bearer: string; until: number }; studioPending?: boolean }
  private modelSpot?: () => Vector3 | undefined

  constructor(panel: SharedMediaPanel, private maturity: MatureMedia, private player: MusicPlayer) {
    this.panel = panel
    this.depthButton.addEventListener('click', () => { void this.panel.toggleDepthPhoto().then(() => this.renderNow()); this.renderNow() })
    let store: Storage | undefined
    try { store = window.localStorage } catch { /* storage blocked */ }
    this.book = new BookPlayer({ panel, store, get: (path, body, patience) => this.get(path, undefined, patience, body, true),
      placed: (library, item, place) => {
        const held = this.places.get(favoriteKey(library, item)), about = this.book.current?.about
        if (held) held.place = place
        else if (about) this.places.set(favoriteKey(library, item), { libraryId: library, place, item: { id: item, kind: 'book', name: about.title, folder: '', bytes: 0, book: about } })
        if (this.view?.at === 'library') this.view.rows.clear()
        this.version++
        if (this.view && !this.book.view()?.running) this.render()
      } })
    this.chapterButton.addEventListener('click', () => this.openChapters())
    this.danceButton.id = 'media-browser-dance'
    this.danceButton.type = 'button'
    this.danceButton.className = this.clipButton.className
    this.danceButton.hidden = true
    this.clipButton.after(this.danceButton)
    this.danceButton.addEventListener('click', () => { this.models?.toggleDance(); this.renderNow() })
    this.clipButton.addEventListener('click', () => { this.models?.nextClip(); this.renderNow() })
    this.speedButton.addEventListener('click', () => { this.book.nextSpeed(); this.renderNow() })
    window.addEventListener('pagehide', () => this.book.close())
    this.art = new LibraryArt(() => panel.catalogAccess(), ref => 'category' in ref ? ref.category !== 'mature' || maturity.enabled : 'plex' in ref ? this.plex.linked : maturity.allows(ref.library), (access, ref) =>
      ref.art.source === 'model' ? modelPicture(access, { library: ref.library, item: ref.art.id, name: ref.art.name, bytes: ref.art.bytes }) : Promise.resolve(undefined))
    this.page = new LibraryPage(document.getElementById('media-browser-grid') as HTMLElement, this.art)
    this.shelves = new MusicShelves({ player, get: (path, signal) => this.get(path, signal), say: message => this.say(message), allows: library => this.maturity.allows(library),
      show: view => { this.epoch++; this.search.value = ''; if (view.shelf === 'favorites' && this.favoriteState !== 'ready') void this.refreshFavorites(); this.show(view) },
      changed: view => { if (view ? this.view === view : this.view?.at === 'music') { this.version++; this.render() } },
      favorite: track => this.favoriteAction(track.library, track.id), favorites: () => this.favoriteActor ? this.favoriteTracks() : undefined,
      begin: (track, tracks, at) => void this.playMusic(track, () => Promise.resolve({ tracks, at })),
      folders: id => { const library = this.libraries.find(row => row.id === id); if (library) this.openLibrary(library) },
      shuffle: id => { this.matureShuffle = id === MATURE_MUSIC; void this.shufflePlay() } })
    const allowed = (library: string) => this.maturity.allows(library)
    this.desk = new MusicDesk({ player, allows: allowed, tile: track => musicTile(track), detail: track => this.musicWords(track),
      now: () => {
        const available = !this.launcher.disabled
        if (available && !this.catalog.length && !this.view && !this.tabletTried) { this.tabletTried = true; void this.loadLibraries() }
        const library = available ? this.musicLibrary() : undefined
        return { available, library: library && { id: library.id, label: library.label }, shuffle: available && this.canShuffle(), unavailable: available ? undefined : this.roomNotice() }
      },
      heart: track => this.heart(track), favorites: () => !!this.favoriteActor,
      shuffleAll: () => void this.shufflePlay(),
      library: () => { const library = this.musicLibrary(); if (library) this.enterLibrary(library) },
      shelves: ({ show, changed, say, shuffle, folders }) => {
        const shelves = new MusicShelves({ player, get: (path, signal) => this.get(path, signal), say, allows: allowed, changed, shuffle, folders,
        show: view => { if (view.shelf === 'favorites' && this.favoriteState !== 'ready') void this.refreshFavorites(); show(view) },
        favorite: track => this.favoriteAction(track.library, track.id), favorites: () => this.favoriteActor ? this.favoriteTracks() : undefined,
        begin: (track, tracks, at) => void this.playMusic(track, () => Promise.resolve({ tracks, at })) })
        return { open: (...what) => shelves.open(...what), tiles: view => shelves.tiles(view), empty: view => view.shelf === 'favorites' && (this.favoriteState === 'loading' || this.favoriteState === 'idle') ? 'Loading favorites…' : shelves.empty(view) }
      } })
    player.video = {
      open: async track => {
        if (!this.maturity.allows(track.library) || !this.panel.catalogAccess()) return
        this.queuedVideo = track
        await this.play(track.library, 'video', track.id, track.title, [track.id], false, true, track)
      },
      close: () => {
        const track = this.queuedVideo
        if (!track) return
        this.queuedVideo = undefined
        this.playEpoch++
        const now = this.panel.privateNow()
        if (now?.library === track.library && now?.item === track.id) this.panel.closePrivate()
      },
      status: track => {
        const now = this.panel.privateNow()
        if (this.queuedVideo && now?.library === track.library && now?.item === track.id) return now.running ? 'playing' : 'paused'
      },
      toggle: () => {
        const track = this.queuedVideo, now = this.panel.privateNow()
        if (!track || !now || now.library !== track.library || now.item !== track.id) return false
        this.panel.activate(now.running ? 'pause' : 'play')
        this.renderNow()
        return true
      },
    }
    player.subscribe(() => this.musicChanged())
    player.onProgress((track, seconds, duration) => this.recent.progress(track.library, track.id, seconds, duration))
    this.matureButton.addEventListener('click', () => maturity.toggle('flat'))
    this.pinButton.addEventListener('click', () => maturity.manage('flat'))
    this.pinDialog.addEventListener('cancel', event => { event.preventDefault(); maturity.cancel() })
    this.pinDialog.addEventListener('keydown', event => {
      const key = /^[0-9]$/.test(event.key) ? event.key : event.key === 'Backspace' ? 'clear' : null
      if (key) { event.preventDefault(); void maturity.key('flat', key as MaturePinKey) }
    })
    for (const key of [...PIN_KEYS, 'cancel'] as const) {
      const button = node('button', '', key === 'clear' ? '⌫' : key === 'submit' ? 'Confirm' : key === 'cancel' ? 'Cancel' : key)
      button.type = 'button'; button.dataset.pinKey = key
      if (key === 'clear') button.setAttribute('aria-label', 'Delete last digit')
      button.addEventListener('click', () => void maturity.key('flat', key))
      this.pinDialog.querySelector('.media-pin-keys')!.append(button)
    }
    maturity.subscribe(() => this.renderMaturity())
    this.plex.onTrouble = message => this.say(message)
    panel.onPrivateProgress((library, item, seconds, duration, state) => {
      this.recent.progress(library, item, seconds, duration)
      void this.plex.progress(library, item, seconds, duration, state)
    })
    panel.onPrivatePage((page, count) => { if (this.comic) { this.recent.progress(this.comic.library, this.comic.item, page, count - 1); this.reading.turned(this.comic.library, this.comic.item, page, count); if (page >= count - 3) this.readyNextIssue() } this.renderNow() })
    this.launcher.addEventListener('click', () => { if (this.root.hidden) void this.open(); else this.close() })
    document.getElementById('media-browser-close')!.addEventListener('click', () => this.close())
    this.root.addEventListener('keydown', event => { if (event.key === 'Escape') this.close() })
    this.search.addEventListener('keydown', event => { if (event.key === 'Enter') void this.runSearch() })
    this.prev.addEventListener('click', () => this.transport('previous'))
    this.next.addEventListener('click', () => this.transport('next'))
    this.toggle.addEventListener('click', () => this.transport('toggle'))
    this.interval.addEventListener('click', () => this.panel.activate('slide-interval'))
    this.captions.addEventListener('click', () => { this.panel.activate('subtitles'); this.renderNow() })
    this.stop.addEventListener('click', () => {
      if (this.stop.hasAttribute('data-return')) { this.closeModel(); document.getElementById('world')?.focus({ preventScroll: true }) }
      else this.stopPlaying()
    })
    this.scrub.addEventListener('change', () => this.seekFraction(this.scrub.valueAsNumber / 1000))
    this.shuffle.addEventListener('click', () => { void this.shufflePlay() })
    this.shuffleSource.addEventListener('click', () => this.toggleShuffleSource())
    this.shuffleContinue.addEventListener('click', () => this.toggleShuffleContinue())
    panel.onPrivateFilmEnd((library, item, seconds) => {
      if (this.queuedVideo?.library === library && this.queuedVideo.id === item && this.player.videoEnded(library, item)) return true
      if (!this.followsFilm(seconds)) return false
      void this.playAfter(library, item)
      return true
    })
    panel.onPrivateAudioEnd(() => this.book.ended())
    this.setAvailable(false)
  }

  /** The local 3D viewer that opens model items; without one they are listed but cannot open. */
  setModelViewer(viewer: ModelViewer) { this.models = viewer }
  /** Where "Place in front of me" puts a model: on the floor ahead of the viewer, or undefined for the viewer's own spot. */
  setModelSpot(spot: () => Vector3 | undefined) { this.modelSpot = spot }
  get modelOpen() { return !!this.models?.shown }
  closeModel() { this.models?.close(); this.renderNow() }

  roomNotice: () => string = () => 'Join a private room to play music'

  /** Enabled once a private room connection grants catalog access. */
  setAvailable(available: boolean) {
    this.launcher.disabled = !available
    this.launcher.title = available ? 'Browse movies, television, photos and 3D models' : 'Join a private room to browse media'
    window.clearInterval(this.ticker)
    if (available) this.ticker = window.setInterval(() => this.renderNow(), 500)
    if (!available) { this.places.clear(); this.reading.reset(); this.bookPage = false; this.favoriteActor = undefined; this.resetFavorites(); this.chosen = undefined; this.matureShuffle = false; this.playEpoch++; this.epoch++; this.tabletTried = false; this.models?.close(); this.renderNow(); this.close(); this.catalog = []; this.loading = undefined; this.show(undefined); this.maturity.bind(); this.recent = new RecentMedia(undefined, 'none'); this.plex.reset(); this.forgetPictures() }
  }

  get visible() { return !this.root.hidden }

  async open() {
    if (this.launcher.disabled) return
    this.root.hidden = false
    this.launcher.setAttribute('aria-expanded', 'true')
    this.renderNow()
    if (!this.catalog.length) await this.loadLibraries()
    else {
      // Resume points may have moved since these tiles were made.
      if (this.view && 'rows' in this.view) this.view.rows.clear()
      this.version++
      this.render()
      this.refreshReading()
      if (this.plex.linked) void this.plex.refresh()
    }
    this.search.focus({ preventScroll: true })
  }

  close() {
    this.root.hidden = true
    this.launcher.setAttribute('aria-expanded', 'false')
    this.page.clear()
  }

  private async get(path: string, signal?: AbortSignal, patience = 20_000, json?: unknown, keepalive = false) {
    const access = this.panel.catalogAccess()
    if (!access) throw Error('No session')
    const res = await fetch(access.origin + path, { method: json === undefined ? 'GET' : 'POST', headers: { Authorization: 'Bearer ' + access.bearer, ...(json === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: json === undefined ? undefined : JSON.stringify(json),
      credentials: 'omit', cache: 'no-store', redirect: 'error', keepalive: keepalive && json !== undefined,
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(patience)]) : AbortSignal.timeout(patience) })
    if (res.status === 409) throw Object.assign(Error('changed'), { changed: true })
    if (res.status === 503 && (await res.json().catch(() => ({}))).error === 'indexing') throw Object.assign(Error('indexing'), { indexing: true })
    if (res.status === 403) throw Object.assign(Error('Media unavailable'), { reason: (await res.json().catch(() => ({}))).reason })
    if (!res.ok) throw Error('Media unavailable')
    return res.json()
  }

  private loadLibraries() {
    if (!this.loading) {
      const request = this.fetchLibraries().finally(() => { if (this.loading === request) this.loading = undefined })
      this.loading = request
    }
    return this.loading
  }

  private async fetchLibraries() {
    const epoch = ++this.epoch
    this.say('Opening your libraries…')
    try {
      const data = await this.get('/media/libraries')
      if (epoch !== this.epoch) return
      this.favoriteActor = Number.isSafeInteger(data.actorId) && data.actorId > 0 ? data.actorId : undefined
      if (Number.isSafeInteger(data.actorId)) this.recent = new RecentMedia(window.localStorage, String(data.actorId))
      this.reading.reset()
      this.catalog = cleanLibraries(data.libraries)
      this.maturity.learn(this.panel.catalogAccess()?.origin, data.actorId, data.libraries)
      this.renderNow()
      this.show({ at: 'home' })
      if (this.favoriteState === 'idle') void this.refreshFavorites()
      this.plex.reset(); void this.plex.refresh()
      void this.refreshPlaces()
    } catch { if (epoch === this.epoch) { this.say('Media libraries are unavailable. Check the room service media setup.'); this.render() } }
  }

  /** Ask where this person is in their audiobooks: they may have listened on somewhere else. */
  private async refreshPlaces() {
    const access = this.panel.catalogAccess()
    if (!access || !this.libraries.some(row => row.category === 'audiobooks')) return
    try {
      const data = await this.get('/media/books' + (this.maturity.enabled ? '?mature=1' : ''))
      if (this.panel.catalogAccess()?.bearer !== access.bearer || !Array.isArray(data.places)) return
      const next: typeof this.places = new Map()
      for (const row of data.places) {
        const place = cleanPlace(row?.place)
        if (!place || typeof row.libraryId !== 'string' || !this.maturity.allows(row.libraryId)) continue
        try { const tile = this.accept({ type: 'item', item: row.item }); if (tile.type === 'item' && tile.item.kind === 'book') next.set(favoriteKey(row.libraryId, tile.item.id), { libraryId: row.libraryId, item: tile.item, place }) } catch { /* not shown */ }
      }
      this.places = next
      if (this.view?.at === 'library') this.view.rows.clear()
      this.version++
      if (this.view) this.render()
    } catch { /* the shelf still opens, without places */ }
  }

  private resetFavorites() {
    this.favoriteRequest?.abort()
    this.favoriteRequest = undefined
    this.favorites.clear()
    this.favoriteState = 'idle'
    this.favoriteMutation = undefined
    this.favoriteMessage = ''
    if (this.view && 'rows' in this.view) this.view.rows.clear()
    this.version++
  }

  private async refreshFavorites(change?: { libraryId: string; itemId: string; favorite: boolean }) {
    const access = this.panel.catalogAccess(), actor = this.favoriteActor
    if (!access || !actor || this.launcher.disabled || this.favoriteRequest) return
    const request = new AbortController()
    this.favoriteRequest = request
    const mature = this.maturity.enabled
    if (change) this.favoriteMutation = favoriteKey(change.libraryId, change.itemId)
    else this.favoriteState = 'loading'
    this.favoriteMessage = ''
    if (this.view && 'rows' in this.view) this.view.rows.clear()
    this.version++; this.render()
    const current = () => {
      const now = this.panel.catalogAccess()
      return !request.signal.aborted && this.favoriteRequest === request && this.favoriteActor === actor &&
        this.maturity.enabled === mature && now?.origin === access.origin && now.bearer === access.bearer
    }
    try {
      const data = await this.get('/media/favorites' + (mature ? '?mature=1' : ''), request.signal, 20_000, change)
      if (!current()) return
      if (data.actorId !== actor || !Array.isArray(data.items)) throw Error('Invalid favorites')
      const next = new Map<string, FavoriteRow>()
      for (const row of data.items) {
        if (!row || typeof row.libraryId !== 'string' || !this.maturity.allows(row.libraryId)) continue
        try {
          const item = row.item
          const art = item?.kind === 'image' || item?.kind === 'document' || item?.kind === 'comic' ? { source: 'card', id: item.id }
            : (item?.kind === 'video' || item?.book) && this.catalog.some(lib => lib.id === row.libraryId && lib.posters) ? { source: 'poster', of: 'items', id: item.id }
            : undefined
          const tile = this.accept({ type: 'item', item, art })
          if (tile.type === 'item') next.set(favoriteKey(row.libraryId, tile.item.id), { libraryId: row.libraryId, tile })
        } catch { /* An invalid or retired item is never shown. */ }
      }
      this.favorites = next
      this.favoriteState = 'ready'
    } catch {
      if (!current()) return
      if (change) this.favoriteMessage = 'Could not change that favorite. Try again.'
      else { this.favoriteState = 'error'; this.favorites.clear() }
    } finally {
      if (this.favoriteRequest === request) {
        this.favoriteRequest = undefined
        this.favoriteMutation = undefined
        if (this.view && 'rows' in this.view) this.view.rows.clear()
        this.version++; this.render()
      }
    }
  }

  private favoriteAction(libraryId: string, itemId: string): SurfaceRow['favorite'] {
    if (!this.favoriteActor || this.favoriteState !== 'ready' || !this.maturity.allows(libraryId)) return
    const saved = this.favorites.has(favoriteKey(libraryId, itemId))
    const actor = this.favoriteActor, access = this.panel.catalogAccess()
    return { saved, busy: !!this.favoriteMutation, toggle: () => {
      const current = this.panel.catalogAccess()
      if (!access || actor !== this.favoriteActor || current?.origin !== access.origin || current.bearer !== access.bearer || !this.maturity.allows(libraryId)) return
      void this.refreshFavorites({ libraryId, itemId, favorite: !this.favorites.has(favoriteKey(libraryId, itemId)) })
    } }
  }

  private openFavorites(kind?: Kind) {
    if (!this.favoriteActor) return
    // Re-opening the shelf should reflect saves from other devices and fresh
    // catalog grants. Type filters inside an open shelf use the same snapshot.
    if (this.view?.at !== 'favorites' && !this.favoriteRequest) this.resetFavorites()
    this.epoch++
    this.search.value = ''
    this.show({ at: 'favorites', kind })
    if (this.favoriteState !== 'ready') void this.refreshFavorites()
  }

  /** Put a view up on every surface. */
  private show(view: View | undefined) {
    if (this.view && 'feed' in this.view && this.view !== view) this.view.feed?.close()
    this.view = view
    this.version++
    this.render()
    if (view) this.refreshReading()
  }

  /** Marks, shelves or the Watchlist moved: the tiles that show them are made again. */
  private plexChanged() {
    if (!this.view) return
    if ('rows' in this.view) this.view.rows.clear()
    this.version++
    this.render()
  }

  private openPlex() { this.epoch++; this.search.value = ''; this.show({ at: 'plex' }); void this.plex.refresh() }

  private openPlexShelf(shelf: PlexShelfId, group?: Crumb) {
    this.epoch++
    this.search.value = ''
    let view: PlexView
    const feed = new LibraryFeed<PlexTile>(async (offset, limit, revision, signal) => {
      const params = new URLSearchParams({ offset: String(offset), limit: String(limit) })
      if (revision) params.set('revision', revision)
      const data = await this.get('/media/plex/shelves/' + shelf + (group ? '/' + group.id : '') + '?' + params, signal, 60_000)
      if (!opaque.test(data.revision) || !Number.isSafeInteger(data.total) || !Array.isArray(data.tiles)) throw Error('Invalid shelf')
      return { revision: data.revision, total: data.total, tiles: data.tiles.map((tile: unknown) => this.acceptPlex(tile)) }
    }, () => { if (this.view === view) { this.version++; this.render() } })
    view = { at: 'plex-shelf', shelf, group, feed, rows: new Map() }
    this.show(view)
    void feed.start()
  }

  /** Check a tile of a Plex shelf, and keep what it says about the title. */
  private acceptPlex(raw: unknown): PlexTile {
    const row = raw as Record<string, unknown>
    const library = typeof row?.libraryId === 'string' && slug.test(row.libraryId) ? row.libraryId : ''
    const picture = typeof row?.picture === 'string' && /^[0-9a-f]{32}$/.test(row.picture) ? row.picture : undefined
    const art = (library ? artRef(library, cleanArt(row.art)) : undefined) ?? (picture ? plexRef(picture) : undefined)
    const mark = cleanMark(row?.mark), name = text(row?.name, 300), count = whole(row?.count, 1e6) ?? 0
    if (row?.type === 'item' && library) {
      const tile = this.accept(row)
      if (tile.type === 'item') { this.plex.learn(library, tile.item.id, mark); return { type: 'item', library, tile, picture } }
    }
    if (row?.type === 'folder' && library && typeof row.id === 'string' && opaque.test(row.id) && name) { this.plex.learn(library, row.id, mark); return { type: 'folder', library, id: row.id, name, count, art } }
    if (row?.type === 'group' && (row.shelf === 'collections' || row.shelf === 'genres') && typeof row.id === 'string' && /^[cg][0-9a-f]{1,16}$/.test(row.id) && name) return { type: 'group', shelf: row.shelf, id: row.id, name, count, art }
    if (row?.type === 'wish' && mark?.watchId && name) return { type: 'wish', id: mark.watchId, name, year: whole(row.year, 3000), art, mark }
    throw Error('Invalid shelf')
  }

  private plexRow(view: PlexView, tile: PlexTile): SurfaceRow | undefined {
    if (tile.type === 'wish') return { key: 'wish:' + tile.id, label: tile.name, detail: [tile.year, 'Not in your library'].filter(Boolean).join(' · '), kind: 'folder', hue: posterHue(tile.id), art: tile.art,
      listed: this.plex.bookmark(tile.mark, () => this.reopenWatchlist(view)), open: () => this.say(tile.name + ' is on your Watchlist, and not in your library yet.') }
    if (tile.type === 'group') return { key: 'plex:' + tile.id, label: tile.name, detail: tile.count + (tile.count === 1 ? ' title' : ' titles'), kind: 'folder', hue: posterHue(tile.id), art: tile.art,
      open: () => this.openPlexShelf(tile.shelf, { id: tile.id, name: tile.name }) }
    const library = this.libraries.find(row => row.id === tile.library)
    if (!library) return undefined
    const row = tile.type === 'item' ? this.itemRow(library, tile.tile)
      : this.folderRow(library, { type: 'folder', id: tile.id, name: tile.name, count: tile.count }, tile.name, '', [{ id: '', name: library.label }])
    return { ...row, art: row.art ?? (tile.type === 'folder' ? tile.art : tile.picture ? plexRef(tile.picture) : undefined),
      listed: this.plex.bookmark(this.plex.mark(library.id, tile.type === 'item' ? tile.tile.item.id : tile.id), () => this.reopenWatchlist(view)) }
  }
  private reopenWatchlist(view: PlexView) { if (this.view === view && view.shelf === 'watchlist') this.openPlexShelf('watchlist') }

  private plexShelves(): SurfaceRow[] {
    return this.plex.shelves.filter(shelf => shelf.count > 0 || shelf.id === 'watchlist').map(shelf => {
      let art: ArtRef | undefined
      if (shelf.tile) try { const tile = this.acceptPlex(shelf.tile); art = tile.type === 'item' ? artRef(tile.library, tile.tile.art) ?? (tile.picture ? plexRef(tile.picture) : undefined) : tile.art } catch { /* no picture */ }
      const words = shelf.id === 'collections' ? 'collection' : shelf.id === 'genres' ? 'genre' : 'title'
      return { key: 'plex-shelf:' + shelf.id, label: PLEX_SHELVES[shelf.id], detail: shelf.count.toLocaleString('en-US') + ' ' + words + (shelf.count === 1 ? '' : 's'), kind: 'folder', hue: posterHue('plex ' + shelf.id), art,
        open: () => this.openPlexShelf(shelf.id) }
    })
  }

  /** What the tablet's Media tab can start. */
  mediaShelves(): MediaShelves {
    if (this.launcher.disabled) return { shelves: [], shuffle: false }
    const here = this.categories
    return { shelves: MEDIA_SHELVES.flatMap(id => { const shelf = here.find(row => row.id === id); return shelf ? [{ id, label: shelf.label }] : [] }), shuffle: this.canShuffle() }
  }
  shuffleAll() { void this.shufflePlay() }
  /** The music that plays while pictures or a comic are looked at. */
  private beside() {
    const { track, running } = this.player.view(), { settings } = this.player
    return track && this.panel.privateNow()?.kind === 'image' ? { title: track.title, running, volume: settings.muted ? 0 : settings.volume } : undefined
  }

  openLibraryHome() { this.chosen = undefined; this.bookPage = false; this.epoch++; this.search.value = ''; this.show({ at: 'home' }) }

  openCategory(id: CategoryId) {
    this.epoch++
    const shelf = (this.pocketSelection?.choosing() ? this.pickCategories : this.categories).find(row => row.id === id)
    if (!shelf) return
    this.chosen = undefined; this.bookPage = false
    this.search.value = ''
    if (shelf.libraries.length === 1) this.enterLibrary(shelf.libraries[0]!)
    else this.show({ at: 'category', id })
  }

  /** A music library opens on its shelves, any other on its folders. */
  private enterLibrary(library: Library) { if (isMusic(library)) this.shelves.open(library.id, library.label); else this.openLibrary(library) }

  private openLibrary(library: Library, folder?: Crumb, trail: Crumb[] = [], query = '') {
    if (!this.maturity.allows(library.id)) return
    const epoch = ++this.epoch
    if (!query) this.search.value = ''
    if (library.category === 'audiobooks' && !query) void this.refreshPlaces()
    let view: LibraryView
    const feed = new LibraryFeed<RawTile>(async (offset, limit, revision, signal) => {
      const params = new URLSearchParams({ offset: String(offset), limit: String(limit), show: SHOW })
      if (folder) params.set('folderId', folder.id)
      if (query) params.set('query', query)
      if (revision) params.set('revision', revision)
      const data = await this.get('/media/libraries/' + library.id + '/gallery?' + params, signal)
      if (!opaque.test(data.revision) || !Number.isSafeInteger(data.total) || !Array.isArray(data.tiles)) throw Error('Invalid catalog')
      if (offset === 0 && Array.isArray(data.trail)) view.trail = cleanTrail(data.trail)
      if (offset === 0) view.shape = data.shape === 'poster' ? 'poster' : undefined
      return { revision: data.revision, total: data.total, letters: cleanLetters(data.letters),
        tiles: data.tiles.map((tile: unknown) => this.accept(tile)) } as FeedPage<RawTile>
    }, () => {
      if (this.view !== view) return
      this.version++
      this.render()
    })
    view = { at: 'library', library, trail: folder ? [...trail, folder] : [{ id: '', name: library.label }], query, feed, rows: new Map() }
    this.show(view)
    void feed.start().then(() => { if (epoch !== this.epoch && this.view !== view) feed.close() })
  }

  private runSearch() {
    const query = this.search.value.trim().slice(0, 120)
    const view = this.view
    const within = view?.at === 'library' ? view.library : view?.at === 'music' ? this.libraries.find(row => row.id === view.library)
      : view?.at === 'category' ? this.categories.find(row => row.id === view.id)?.libraries[0] : this.libraries[0]
    if (!within) return
    this.openLibrary(within, undefined, [], query)
    this.search.value = query
  }

  /** Check a tile from the room service and remember the names behind its IDs. */
  private accept(raw: unknown): RawTile {
    const tile = raw as GalleryTile
    const art = cleanArt(tile?.art)
    if (tile?.type === 'folder' && opaque.test(tile.id) && typeof tile.name === 'string')
      return { type: 'folder', id: tile.id, name: tile.name, count: whole(tile.count, 1e6) ?? 0, art }
    const row = tile?.type === 'item' ? tile.item : undefined
    const book = row?.kind === 'audio' ? cleanBook(row.book) : undefined
    const kind = row?.kind === 'document' ? 'comic' : book ? 'book' : row?.kind
    if (!row || !opaque.test(row.id) || typeof row.name !== 'string' || !isKind(kind)) throw Error('Invalid catalog')
    const item: Item = { id: row.id, kind, name: row.name, folder: row.folder, bytes: whole(row.bytes, Number.MAX_SAFE_INTEGER) ?? 0,
      video: row.kind === 'video' ? cleanVideo(row.video) : undefined, comic: kind === 'comic' ? cleanComic(row.comic) : undefined, book, metadata: row.kind === 'audio' ? cleanMusic(row.metadata) : undefined,
      picture: typeof row.picture === 'string' && opaque.test(row.picture) ? row.picture : undefined }
    this.names.set(item.id, item.name)
    if (item.metadata) this.music.set(item.id, item.metadata)
    if (item.video) this.videos.set(item.id, item.video)
    if (item.comic) this.comics.set(item.id, item.comic)
    return { type: 'item', item, title: text((tile as { title?: unknown }).title), art }
  }

  private say(text: string) { this.status.textContent = text }

  /** The tiles of the view that is up, built once per change and shared by every surface. */
  tiles(): TileSource {
    const view = this.view
    if (!view) return NOTHING
    if (this.sourceCache?.view === view && this.sourceCache.version === this.version) return this.sourceCache.source
    const source = view.at === 'library' ? this.librarySource(view) : view.at === 'plex-shelf' ? this.plexSource(view) : view.at === 'music' ? this.shelves.tiles(view) : this.listSource(view)
    this.sourceCache = { view, version: this.version, source }
    return source
  }

  private plexSource(view: PlexView): TileSource {
    const { feed } = view
    return { key: 'plex:' + view.shelf + ':' + (view.group?.id ?? ''), total: feed.state === 'ready' ? feed.total : feed.state === 'loading' ? 24 : 0,
      shape: 'poster', layout: 'grid', letters: [], want: (from, to) => feed.want(from, to),
      at: index => {
        const held = view.rows.get(index), tile = held ? undefined : feed.at(index)
        if (!tile) return held
        const row = this.plexRow(view, tile)
        if (row) view.rows.set(index, row)
        return row
      } }
  }

  private listSource(view: Exclude<View, LibraryView | PlexView | MusicView>): TileSource {
    if (view.at === 'chapters') {
      const chapters = this.chapterRows(view)
      return { key: 'chapters:' + this.book.current?.item, total: chapters.length, layout: 'tracks', shape: 'square', letters: [], at: index => chapters[index], want: () => {} }
    }
    const rows = view.at === 'home' ? this.homeRows() : view.at === 'plex' ? this.plexShelves() : view.at === 'recent' ? this.recentTiles() : view.at === 'reading' ? (view.off ? this.hiddenTiles() : this.readingTiles()) : view.at === 'favorites' ? this.favoriteTiles(view)
      : (this.categories.find(row => row.id === view.id)?.libraries ?? []).map(library => this.libraryRow(library))
    const small = view.at === 'recent' || view.at === 'reading' || view.at === 'favorites'
    return { key: view.at + (view.at === 'category' ? ':' + view.id : view.at === 'favorites' ? ':' + (view.kind ?? 'all') : view.at === 'reading' && view.off ? ':off' : ''), total: rows.length, layout: small ? 'grid' : 'home',
      shape: view.at === 'reading' ? 'poster' : small ? 'square' : 'wide', scene: view.at === 'category' ? this.sceneOf(view.id) : undefined, letters: [], at: index => rows[index], want: () => {} }
  }

  private chapterRows(view: ChaptersView): SurfaceRow[] {
    const open = this.book.current, now = this.book.chapter
    return (open?.chapters ?? []).map((chapter, at) => ({ key: 'chapter:' + at + (at === now ? ':now' : ''), label: chapter.title, detail: [at === now ? 'Reading now' : '', this.book.chapterTime(at)].filter(Boolean).join(' · '), kind: 'audio', number: at + 1, hue: posterHue(open!.item),
      open: () => { this.bookPage = true; void this.book.openChapter(at).then(() => this.renderNow()); this.show(view.back) } }))
  }
  private openChapters() {
    if (!this.book.current?.chapters.length) return
    if (this.root.hidden) void this.open()
    if (this.view && this.view.at !== 'chapters') this.show({ at: 'chapters', back: this.view })
    this.bookPage = false
  }

  /** Open a book where it was left. The one already open is only shown again, or goes on. */
  private async openBook(library: string, item: Item, tile?: SurfaceRow) {
    if (!this.maturity.allows(library)) return
    this.bookPage = true
    if (this.book.is(library, item.id)) { if (!this.book.view()?.running) await this.book.toggle(); this.renderNow(); return }
    const play = ++this.playEpoch, title = item.book?.title ?? item.name
    if (!this.panel.canBrowse() && !this.panel.privateNow()) { this.say('Leave the shared room session first, then choose again.'); return }
    this.say('Opening ' + title + '…')
    this.pendingLibrary = library
    try {
      const opened = await this.book.open(library, item.id)
      if (play !== this.playEpoch) return
      if (!opened) throw Error('Not opened')
      this.bookTile = tile
      this.say(this.emptyMessage() ?? this.summary())
      this.renderNow()
    } catch (error) { if (play === this.playEpoch) { this.bookPage = false; this.say(bookFault(title, error)) } }
    finally { if (play === this.playEpoch) this.pendingLibrary = undefined }
  }

  private bookRow(library: Library, item: Item, art: ArtRef | undefined, favorite?: SurfaceRow['favorite']): SurfaceRow {
    const held = this.places.get(favoriteKey(library.id, item.id))?.place, under = !!held && !held.finished && held.fraction > 0
    const row: SurfaceRow = { key: item.id, label: item.book!.title, detail: bookDetail(item.book!, held), kind: 'book', hue: posterHue(item.id), art, favorite,
      progress: under ? Math.max(.01, held.fraction) : 0, resume: under, open: () => void this.openBook(library.id, item, row) }
    return row
  }

  private homeRows(): SurfaceRow[] {
    if (this.pocketSelection?.choosing()) return this.pickCategories.map(shelf => this.categoryRow(shelf))
    const rows: SurfaceRow[] = this.categories.map(shelf => this.categoryRow(shelf))
    if (this.plex.linked) rows.push({ key: 'plex', label: 'Plex', detail: 'Continue watching, Watchlist, collections and genres', kind: 'folder', hue: posterHue('plex'), art: this.plexShelves().find(row => row.art)?.art,
      open: () => this.openPlex() })
    if (this.favoriteActor) rows.push({ key: 'favorites', label: 'Favorites', detail: 'Your saved media, sorted by type', kind: 'folder', hue: posterHue('favorites'),
      open: () => this.openFavorites() })
    const reading = this.readingNow(), latest = reading[0] ?? this.takenOff()[0]
    if (latest) rows.push({ key: 'reading', label: 'Reading now', detail: reading.length === 1 ? comicTitle(latest.item.name, latest.item.comic).title : !reading.length ? 'Series you took off' : reading.length + ' series you are reading', kind: 'folder', hue: posterHue('reading'),
      art: artRef(latest.libraryId, { source: 'card', id: latest.item.id }), open: () => this.openReading() })
    if (this.player.visibleQueue.length) rows.push({ key: 'media-queue', label: 'Queue', detail: 'Music and videos', kind: 'folder', hue: posterHue('media queue'), open: () => this.openQueue() })
    const recent = this.recentTiles().length
    if (recent) rows.push({ key: 'recent', label: 'Recent', detail: recent === 1 ? 'the last thing you opened' : 'the last ' + recent + ' you opened', kind: 'folder', hue: posterHue('recent'),
      open: () => { this.epoch++; this.show({ at: 'recent' }); void this.refreshPlaces() } })
    return rows
  }

  private categoryRow(shelf: CategoryShelf<Library>): SurfaceRow {
    const only = shelf.libraries.length === 1
    const covers = shelf.libraries.map(library => this.cover(library))
    const count = covers.reduce((sum, cover) => sum + (cover?.count ?? 0), 0)
    return { key: 'category:' + shelf.id, category: shelf.id, label: shelf.label, kind: 'folder', hue: posterHue(shelf.id),
      detail: only ? (count ? countWords(count, shelf.libraries[0]!) : '') : shelf.libraries.length + ' libraries',
      art: this.scene(shelf.id) ?? covers.find(cover => cover?.art)?.art, open: () => this.openCategory(shelf.id) }
  }

  /** A category's full-page picture; until there is one, its tile shows a cover from inside. */
  private scene(id: CategoryId): ArtRef | undefined {
    const known = this.scenes.get(id)
    if (known) return known === 'there' ? categoryRef(id) : undefined
    this.scenes.set(id, 'asked')
    void this.art.load(categoryRef(id)).then(url => {
      if (this.scenes.get(id) !== 'asked') return
      this.scenes.set(id, url ? 'there' : 'none')
      if (url && this.view) { this.version++; this.render() }
    })
    return undefined
  }
  /** The picture behind the tiles of a view: its category's. */
  private sceneOf(id: CategoryId): SurfaceRow | undefined {
    const art = this.scene(id)
    return art && { key: 'scene:' + id, label: '', detail: '', kind: 'folder', hue: posterHue(id), art, open: () => {} }
  }

  private libraryRow(library: Library): SurfaceRow {
    const cover = this.cover(library)
    return { key: 'library:' + library.id, label: shortLabel(library), detail: cover?.count ? countWords(cover.count, library) : '', kind: 'folder',
      hue: posterHue(library.id), art: cover?.art, open: () => this.enterLibrary(library) }
  }

  /** A library's own first picture and size, asked for once. */
  private cover(library: Library) {
    const known = this.covers.get(library.id)
    if (known) return known === 'asked' ? undefined : known
    this.covers.set(library.id, 'asked')
    void this.get('/media/libraries/' + library.id + '/cover?show=' + SHOW).then(data => {
      this.covers.set(library.id, { art: artRef(library.id, cleanArt(data.art)), count: whole(data.count, 1e6) })
      if (this.view && this.view.at !== 'library') { this.version++; this.render() }
    }, () => { window.setTimeout(() => { if (this.covers.get(library.id) === 'asked') this.covers.delete(library.id) }, 30_000) })
    return undefined
  }

  private refreshReading(force = false) { if (this.libraries.some(row => row.kinds.includes('comic'))) void this.reading.refresh(this.maturity.enabled, performance.now(), force) }
  private seen<T extends { libraryId: string }>(rows: T[]) { return rows.filter(row => this.maturity.allows(row.libraryId) && this.libraries.some(library => library.id === row.libraryId)) }
  private readingNow() { return this.seen(this.reading.reading) }
  private takenOff() { return this.seen(this.reading.hidden) }
  /** One comic for each series being read, the latest first, wherever it was started: the one in hand, or the next issue. */
  private readingTiles(): SurfaceRow[] {
    const rows = this.readingNow().map(({ libraryId, item, place, next, fresh, volume, later }): SurfaceRow => {
      const title = comicTitle(item.name, item.comic)
      for (const issue of [item, ...later]) if (issue.comic) this.comics.set(issue.id, issue.comic)
      return { key: 'reading:' + libraryId + ':' + item.id, label: title.title, detail: place ? 'Page ' + (place.page + 1) + ' of ' + place.count : fresh ? 'New issue' : next ? 'Next issue' : title.detail, kind: 'comic', hue: posterHue(item.id),
        art: artRef(libraryId, { source: 'card', id: item.id }), ...this.comicMarks(item.id), open: () => void this.openComic(libraryId, item, later),
        ...(volume && { remove: () => void this.shelveSeries(volume, false), removeLabel: 'Take ' + seriesName(item) + ' off Reading now' }) }
    })
    const off = this.takenOff()
    if (off.length) rows.push({ key: 'reading-off', label: 'Taken off', detail: off.length === 1 ? seriesName(off[0]!.item) : off.length + ' series you can put back', kind: 'folder', hue: posterHue('reading-off'),
      open: () => { this.epoch++; this.show({ at: 'reading', off: true }) } })
    return rows
  }
  private openReading() { this.epoch++; this.search.value = ''; this.show({ at: 'reading' }) }
  private hiddenTiles(): SurfaceRow[] {
    return this.takenOff().map(({ volume, libraryId, item }) => ({ key: 'reading-off:' + volume, label: seriesName(item), detail: 'Put back', kind: 'comic', hue: posterHue(item.id),
      art: artRef(libraryId, { source: 'card', id: item.id }), open: () => void this.shelveSeries(volume, true) }))
  }
  private async shelveSeries(volume: string, shown: boolean) {
    if (!await this.reading.show(volume, shown)) { this.say('That did not go through. Try again in a moment.'); return }
    if (shown && this.view?.at === 'reading' && !this.takenOff().length) this.show({ at: 'reading' })
    this.refreshReading(true)
  }
  /** A bar for how far a comic was read, or a mark once it is finished. */
  private comicMarks(id: string, entry?: RecentEntry): Pick<SurfaceRow, 'progress' | 'resume' | 'read'> {
    const place = this.reading.of(id)
    if (place) { const progress = this.reading.fraction(id); return place.read ? { read: true } : { progress, resume: progress > 0 } }
    if (entry && entry.duration > 0 && entry.seconds >= entry.duration) return { read: true }
    return { progress: progressFraction(entry), resume: resumePage(entry) > 0 }
  }

  private recentTiles(): SurfaceRow[] {
    // Books under way come from the room service, wherever they were last listened to.
    const books = [...this.places.values()].filter(({ libraryId, place }) => !place.finished && this.maturity.allows(libraryId)).flatMap(({ libraryId, item, place }) => {
      const library = this.libraries.find(row => row.id === libraryId)
      return library ? [{ at: place.at, row: { ...this.bookRow(library, item, library.posters ? artRef(libraryId, { source: 'poster', of: 'items', id: item.id }) : undefined), key: 'recent:' + libraryId + ':' + item.id } }] : []
    })
    return [...this.recentFiles(), ...books].sort((a, b) => b.at - a.at).map(({ row }) => row)
  }
  private recentFiles(): { at: number; row: SurfaceRow }[] {
    return this.recentRows().map(row => {
      const title = row.kind === 'comic' ? comicTitle(row.name, this.comics.get(row.itemId)) : row.kind === 'audio' ? audioTitle(row.name, row.song ?? this.music.get(row.itemId)) : row.kind === 'video' ? videoTitle(row.name, this.videos.get(row.itemId)) : displayTitle(row.name, 'image')
      const library = this.libraries.find(library => library.id === row.libraryId)
      const art: GalleryArt | undefined = row.kind === 'image' || row.kind === 'comic' ? { source: 'card', id: row.itemId }
        : row.kind === 'video' && library ? { source: 'poster', of: 'items', id: row.itemId } : undefined
      return { at: row.at, row: { key: 'recent:' + row.libraryId + ':' + row.itemId, label: title.title, detail: title.detail || KIND_WORD[row.kind], kind: row.kind, hue: posterHue(row.itemId),
        art: row.kind === 'audio' ? trackArt({ library: row.libraryId, id: row.itemId }) : artRef(row.libraryId, art), ...(row.kind === 'video' ? progressOf(row, this.plex.mark(row.libraryId, row.itemId)) : row.kind === 'comic' ? this.comicMarks(row.itemId, row) : row.kind === 'audio' ? longTrack(row) : { progress: progressFraction(row), resume: resumePoint(row) > 0 }),
        open: () => void (row.kind === 'comic' ? this.openComic(row.libraryId, { id: row.itemId, name: row.name }, []) : row.kind === 'audio' ? this.playMusic(trackOf(row.libraryId, row.itemId, row.name, row.song ?? this.music.get(row.itemId))) : this.play(row.libraryId, row.kind, row.itemId, row.name, [row.itemId])), remove: () => this.forget(row) } }
    })
  }

  private favoriteTiles(view: FavoritesView): SurfaceRow[] {
    if (this.favoriteState === 'error') return [{ key: 'favorites-retry', label: 'Try again', detail: 'Favorites could not load', kind: 'folder', hue: posterHue('favorites'), open: () => void this.refreshFavorites() }]
    const entries = [...this.favorites.values()].filter(row => this.maturity.allows(row.libraryId))
    const scope = view.kind
    const jump = (label: string, kind?: Kind): SurfaceRow => ({ key: 'favorite-filter:' + (kind ?? 'all'), label, detail: '', kind: 'folder', hue: posterHue(kind ?? 'favorites'),
      open: () => this.openFavorites(kind) })
    const filters = scope ? [jump('All favorites')] : entries.length ? FAVORITE_ORDER.filter(kind => entries.some(row => row.tile.item.kind === kind)).map(kind => jump(FAVORITE_TYPES[kind], kind)) : []
    const rows = entries.filter(row => !scope || row.tile.item.kind === scope).map(({ libraryId, tile }) => {
      const library = this.libraries.find(row => row.id === libraryId)
      const row = library && this.itemRow(library, tile)
      // A favorite track plays on into the others.
      if (row?.kind !== 'audio') return row
      const track = trackOf(library!.id, tile.item.id, tile.item.name, tile.item.metadata)
      return { ...row, art: row.art ?? trackArt(track), open: () => { const tracks = this.favoriteTracks(); void this.playMusic(track, () => Promise.resolve({ tracks, at: tracks.findIndex(other => trackKey(other) === trackKey(track)) })) } }
    }).filter((row): row is SurfaceRow => !!row).sort((a, b) => FAVORITE_ORDER.indexOf(a.kind as Kind) - FAVORITE_ORDER.indexOf(b.kind as Kind) ||
      a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }) || a.key.localeCompare(b.key))
    return [...filters, ...rows]
  }

  /** The starred tracks that may be heard now, in the order the shelf shows them. */
  private favoriteTracks(): Track[] {
    return [...this.favorites.values()].filter(({ libraryId, tile }) => tile.item.kind === 'audio' && this.maturity.allows(libraryId)).map(({ libraryId, tile: { item } }) => trackOf(libraryId, item.id, item.name, item.metadata))
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' }))
  }

  private librarySource(view: LibraryView): TileSource {
    const { library, feed } = view
    const first = feed.at(0)
    // An album or a story in parts reads as a numbered list; everything else is pictures.
    const tracks = !view.query && first?.type === 'item' && first.item.kind === 'audio'
    return { key: 'library:' + library.id + ':' + (view.trail.at(-1)?.id ?? '') + ':' + view.query, total: feed.state === 'ready' ? feed.total : feed.state === 'loading' ? 24 : 0,
      shape: view.shape ?? shapeOf(library), layout: tracks ? 'tracks' : 'grid', scene: this.sceneOf(library.category), letters: feed.letters,
      want: (from, to) => feed.want(from, to),
      at: index => {
        const held = view.rows.get(index)
        if (held) return held
        const tile = feed.at(index)
        if (!tile) return undefined
        const row = this.tileRow(view, tile, index)
        view.rows.set(index, row)
        return row
      } }
  }

  private tileRow(view: LibraryView, tile: RawTile, index: number): SurfaceRow {
    const { library } = view
    const art = artRef(library.id, tile.art)
    if (tile.type === 'folder') {
      const title = displayTitle(tile.name, 'video')
      return { ...this.folderRow(library, tile, title.title, title.detail, view.trail), art }
    }
    return this.itemRow(library, tile, view, index)
  }

  private folderRow(library: Library, tile: Extract<RawTile, { type: 'folder' }>, name: string, detail: string, trail: Crumb[]): SurfaceRow {
    const mark = library.layout === 'series' ? this.plex.mark(library.id, tile.id) : undefined
    return { key: tile.id, label: name, detail: [detail, countWords(tile.count, library), mark?.left && mark.left < tile.count ? mark.left.toLocaleString('en-US') + ' left' : ''].filter(Boolean).join(' · '),
      kind: 'folder', hue: posterHue(tile.id), watched: !!mark?.watched, listed: this.plex.bookmark(mark), open: () => this.openLibrary(library, { id: tile.id, name }, trail) }
  }

  private itemRow(library: Library, tile: Extract<RawTile, { type: 'item' }>, view?: LibraryView, index = 0): SurfaceRow {
    const { item } = tile
    const art = artRef(library.id, tile.art)
    const favorite = this.favoriteAction(library.id, item.id)
    if (item.kind === 'model') {
      const ext = modelExtension(item.name)
      const label = tile.title ?? ((ext ? item.name.slice(0, -ext.length) : item.name).replace(/[._-]+/g, ' ').trim() || item.name)
      const own: SurfaceRow = { key: item.id, label, detail: (ext ?? '').slice(1).toUpperCase() + ' · ' + megabytes(item.bytes), kind: 'model', hue: posterHue(item.id), art, favorite,
        open: () => void this.showModel(library.id, item, label),
        select: () => { this.chosen = { library: library.id, item, label, art, tile: own, folder: view?.trail.slice(1).map(crumb => crumb.name).join(' / ') ?? '', status: '' } } }
      return own
    }
    if (item.kind === 'book') return this.bookRow(library, item, art, favorite)
    const entry = this.recent.get(library.id, item.id)
    if (item.kind === 'comic') {
      const title = comicTitle(item.name, item.comic)
      return { key: item.id, label: tile.title ?? title.title, detail: title.detail, kind: 'comic', hue: posterHue(item.id), art, favorite,
        ...this.comicMarks(item.id, entry), open: () => void this.openComic(library.id, item, view ? this.issuesAfter(view, index) : []) }
    }
    const kind = item.kind
    if (kind === 'audio') {
      const track = trackOf(library.id, item.id, item.name, item.metadata)
      return { key: item.id, label: tile.title ?? track.title, detail: trackDetail(track), kind, hue: posterHue(item.id), art: art ?? (view?.query ? trackArt(track) : undefined), favorite, number: index + 1, ...longTrack(entry),
        queue: () => { this.player.add(track); this.say(this.player.message) }, open: () => void this.playMusic(track, view && (() => this.album(view, item))) }
    }
    const title = kind === 'video' ? videoTitle(item.name, item.video) : displayTitle(item.name, 'image')
    return { key: item.id, label: tile.title ?? title.title, detail: title.detail, kind, hue: posterHue(item.id), art, favorite, number: index + 1,
      ...this.playedRow(library.id, kind, item.id, entry),
      ...(kind === 'video' && { queue: () => { this.player.add({ library: library.id, id: item.id, title: tile.title ?? title.title, kind: 'video' }); this.say(this.player.message) } }),
      open: () => {
        if (this.pocketSelection?.choosing()) {
          if (kind === 'video') this.pocketSelection.pick(library.id, item.id, item.name)
          else this.say('Choose a video for the Pocket screen')
          return
        }
        void this.play(library.id, kind, item.id, item.name, kind === 'video' || !view ? [item.id] : () => this.neighbours(view, item))
      } }
  }

  /** How far in, watched, and on the Watchlist: Plex's word for a film it knows, this device's own otherwise. */
  private playedRow(library: string, kind: 'image' | 'video', item: string, entry: RecentEntry | undefined): Partial<SurfaceRow> {
    if (kind !== 'video') return { progress: progressFraction(entry) }
    const mark = this.plex.mark(library, item)
    return { ...progressOf(entry, mark), listed: this.plex.bookmark(mark) }
  }

  /** The comics after this one, as far as the shelf on screen has loaded. */
  private issuesAfter(view: LibraryView, index: number): Issue[] {
    const later: Issue[] = []
    if (!view.query) for (let at = index + 1; at < Math.min(view.feed.total, index + 200); at++) {
      const tile = view.feed.at(at)
      if (tile?.type === 'item' && tile.item.kind === 'comic') later.push({ id: tile.item.id, name: tile.item.name })
    }
    return later
  }

  /** Open a comic where it was left: its pages stand in front of the reader. */
  private async openComic(library: string, issue: Issue, later: Issue[], page?: number) {
    if (!this.maturity.allows(library)) return
    const play = ++this.playEpoch
    if (!this.panel.canBrowse() && !this.panel.privateNow()) { this.say('Leave the shared room session first, then choose again.'); return }
    const { title } = comicTitle(issue.name, this.comics.get(issue.id))
    this.say('Opening ' + title + '…')
    this.pendingLibrary = library
    try {
      const [pages, left] = await Promise.all([this.nextIssue?.item === issue.id ? this.nextIssue.pages : this.comicPages(library, issue.id),
        page ?? this.reading.resume(library, issue.id)])
      this.nextIssue = undefined
      if (play !== this.playEpoch || !this.maturity.allows(library)) return
      if (!pages.length) throw Error('No pages')
      if (this.panel.privateNow()) this.panel.closePrivate()
      const at = Math.min(left ?? resumePage(this.recent.get(library, issue.id)), pages.length - 1)
      this.recent.touch({ libraryId: library, itemId: issue.id, kind: 'comic', name: issue.name })
      this.comic = { library, item: issue.id, title, later }
      const opened = await this.panel.openFromBrowser(library, 'image', pages[at]!, pages, 0, issue.name, true)
      if (play !== this.playEpoch) return
      if (!opened) throw Error('Not opened')
      this.renderNow()
      this.close()
    } catch (error) { if (play === this.playEpoch) this.say(comicFault(title, error)) }
    finally { if (play === this.playEpoch) this.pendingLibrary = undefined }
  }

  /** A comic's pages in order. A CBR is unpacked the first time it is opened, which can take a while for a big one. */
  private async comicPages(library: string, item: string): Promise<string[]> {
    const data = await this.get('/media/libraries/' + library + '/items/' + item + '/pages', undefined, 180_000)
    return (Array.isArray(data.pages) ? data.pages : []).filter((id: unknown): id is string => typeof id === 'string' && opaque.test(id))
  }
  /** Near the end of an issue: the next one's pages, and its first page's picture, so it follows without a wait. */
  private readyNextIssue() {
    const { comic } = this, next = comic?.later[0]
    if (!comic || !next || this.nextIssue?.item === next.id) return
    const pages = this.comicPages(comic.library, next.id), ready = this.nextIssue = { item: next.id, pages }
    pages.then(ids => { if (this.nextIssue === ready && this.comic === comic) this.panel.comicFollowedBy(ids[0]) },
      () => { if (this.nextIssue === ready) this.nextIssue = undefined })
  }

  /** What stands in front of the reader while a comic is open. */
  comicView(): ComicView | undefined {
    const now = this.panel.privateNow(), page = now?.comic ? this.panel.comicPage() : undefined
    if (!now || !page || !this.comic) return undefined
    return { key: this.comic.library + ':' + this.comic.item, title: this.comic.title, page: now.index + 1, count: now.count,
      previous: now.index > 0, next: now.index < now.count - 1 || this.comic.later.length > 0, picture: page.picture, before: page.before, after: page.after }
  }
  comicActivate(action: ComicAction) { if (action === 'close') this.stopPlaying(); else this.transport(action) }

  /** The tracks around this one in the folder on screen, and its place among them. */
  private async album(view: LibraryView, item: Item): Promise<{ tracks: Track[]; at: number }> {
    const { library } = view, tracks: Track[] = []
    for (let at = 0; at < Math.min(view.feed.total, 500); at++) { const tile = view.feed.at(at); if (tile?.type === 'item' && tile.item.kind === 'audio') tracks.push(trackOf(library.id, tile.item.id, tile.item.name, tile.item.metadata)) }
    const placed = (rows: Track[]) => ({ tracks: rows, at: rows.findIndex(row => row.id === item.id) })
    if (view.query || view.feed.loaded >= view.feed.total) return placed(tracks)
    try {
      const folder = view.trail.at(-1)?.id
      const data = await this.get('/media/libraries/' + library.id + '/items/' + item.id + '/neighbours?show=' + SHOW + (folder ? '&folderId=' + folder : ''), AbortSignal.timeout(3000))
      const all = placed((Array.isArray(data.tracks) ? data.tracks : []).flatMap((row: unknown) => readTrack(library.id, row) ?? []))
      return all.at >= 0 ? all : placed(tracks)
    } catch { return placed(tracks) }
  }

  /** The rest of a slideshow, in tile order, from the folder on screen. */
  private async neighbours(view: LibraryView, item: Item): Promise<string[]> {
    const loaded: string[] = []
    for (let at = 0; at < Math.min(view.feed.total, 2000); at++) { const tile = view.feed.at(at); if (tile?.type === 'item' && tile.item.kind === item.kind) loaded.push(tile.item.id) }
    if (view.query || view.feed.loaded >= view.feed.total) return loaded
    try {
      const folder = view.trail.at(-1)?.id
      const data = await this.get('/media/libraries/' + view.library.id + '/items/' + item.id + '/neighbours?show=' + SHOW + (folder ? '&folderId=' + folder : ''), AbortSignal.timeout(3000))
      const ids = Array.isArray(data.ids) ? data.ids.filter((id: unknown): id is string => typeof id === 'string' && opaque.test(id)) : []
      return ids.includes(item.id) ? ids : loaded
    } catch { return loaded }
  }

  private render() {
    this.renderRail(); this.renderCrumbs()
    const view = this.view
    const message = this.emptyMessage()
    if (this.root.hidden) { if (view) this.say(message ?? this.summary()); return }
    if (!view) { this.page.clear(this.status.textContent ?? ''); return }
    this.page.show(this.tiles(), message)
    this.say(message ?? this.summary())
  }

  private emptyMessage() {
    const view = this.view
    if (!view) return undefined
    if (view.at === 'favorites') {
      if (this.favoriteState === 'loading' || this.favoriteState === 'idle') return 'Loading favorites…'
      if (this.favoriteState === 'ready' && !view.kind && !this.favorites.size) return 'No visible favorites yet. Tap a star on any media item to save it.'
      return undefined
    }
    if (view.at === 'reading') return (view.off ? this.takenOff().length : this.readingNow().length || this.takenOff().length) ? undefined : view.off ? 'Nothing is taken off.' : 'No comic is open at a page right now. Pick one to start.'
    if (view.at === 'chapters') return undefined
    if (view.at === 'recent') return this.recentTiles().length ? undefined : 'Nothing played yet. Pick a film or a photo album to begin.'
    if (view.at === 'plex' || view.at === 'plex-shelf') {
      if (this.plex.trouble === 'sign-in') return 'Plex does not accept its sign-in any more. Run the Plex setup again on the PC.'
      if (view.at === 'plex') return this.plex.ready ? undefined : this.plex.trouble ? 'Plex is not answering right now.' : 'Reading your Plex libraries. The first time takes a few minutes.'
      const { state, total } = view.feed
      return state === 'indexing' ? 'Reading your Plex libraries. The first time takes a few minutes.' : state === 'changed' ? 'This shelf changed while loading. Choose it again.' : state === 'failed' ? (view.shelf === 'watchlist' ? 'Your Watchlist did not answer. Try again in a moment.' : 'Plex is not answering right now.')
        : state === 'ready' && !total ? (view.shelf === 'watchlist' ? 'Your Watchlist is empty. Tap the bookmark on a film or show to add it.' : 'Nothing here yet.') : undefined
    }
    if (view.at === 'music') return view.shelf === 'favorites' && (this.favoriteState === 'loading' || this.favoriteState === 'idle') ? 'Loading favorites…' : this.shelves.empty(view)
    if (view.at !== 'library') return this.libraries.length ? undefined : 'No media libraries are shared with this account. Ask a Holodeck admin to share a general library.'
    const { state, total } = view.feed
    return state === 'indexing' ? 'This library is still being indexed. A big one takes a while the first time; try again in a few minutes.'
      : state === 'changed' ? 'The library changed while loading. Choose it again.'
      : state === 'failed' ? 'That shelf is unavailable right now.'
      : state === 'ready' && !total ? (view.query ? 'No matches for “' + view.query + '”.' : 'This folder is empty.') : undefined
  }

  private summary() {
    const view = this.view!
    if (view.at === 'home') return 'Choose what to open'
    if (view.at === 'favorites') return this.favoriteMessage || (this.favoriteState === 'error' ? 'Favorites could not load' : view.kind ? FAVORITE_TYPES[view.kind] : 'All favorites · sorted by type')
    if (this.favoriteMessage) return this.favoriteMessage
    if (view.at === 'reading') return view.off ? 'Pick a series to put it back on Reading now' : 'The series you are reading'
    if (view.at === 'chapters') return (this.book.current?.chapters.length ?? 0) + ' chapters · choose where to listen from'
    if (view.at === 'recent') return this.recentTiles().length + ' recently opened'
    if (view.at === 'plex') return this.plex.trouble ? 'Plex is not answering right now; this is what it last said' : 'From your own Plex'
    if (view.at === 'plex-shelf') return view.feed.state === 'ready' ? view.feed.total.toLocaleString('en-US') + (view.feed.total === 1 ? ' title' : view.group || view.shelf === 'continue' || view.shelf === 'watchlist' ? ' titles' : ' ' + view.shelf) : 'Loading ' + (view.group?.name ?? PLEX_SHELVES[view.shelf]) + '…'
    if (view.at === 'category') return this.tiles().total + ' libraries'
    if (view.at === 'music') {
      if (view.shelf === 'home') return view.label
      if (view.feed && view.feed.state !== 'ready') return 'Loading ' + (view.open?.name ?? SHELF_NAMES[view.shelf]) + '…'
      const total = this.tiles().total, one = view.open || view.shelf === 'queue' || view.shelf === 'favorites' ? 'track' : view.shelf === 'playlists' ? 'playlist' : view.shelf
      return total.toLocaleString('en-US') + ' ' + one + (total === 1 ? '' : 's')
    }
    if (view.feed.state !== 'ready') return 'Loading ' + (view.trail.at(-1)?.name ?? view.library.label) + '…'
    const { total } = view.feed
    return total.toLocaleString('en-US') + (view.query ? (total === 1 ? ' match' : ' matches') : total === 1 ? ' item' : ' items') + (view.library.kinds.includes('image') && view.feed.at(0)?.type === 'item' && !view.query && shapeOf(view.library) === 'square' && view.library.category !== 'models' ? ' · choose a photo to start a slideshow' : '')
  }

  /** The step back up from here, or undefined at the front page. */
  private up(): (() => void) | undefined {
    const view = this.view
    if (!view || view.at === 'home') return undefined
    if (view.at === 'chapters') return () => { this.bookPage = true; this.show(view.back) }
    const home = () => { this.epoch++; this.search.value = ''; this.show({ at: 'home' }) }
    if (view.at === 'favorites' && view.kind) return () => this.openFavorites()
    if (view.at === 'reading' && view.off) return () => this.openReading()
    if (view.at === 'plex-shelf') return () => view.group ? this.openPlexShelf(view.shelf) : this.openPlex()
    const music = (library: string, shelf?: MusicView['shelf']) => () => { const found = this.libraries.find(row => row.id === library); if (found) this.shelves.open(found.id, found.label, shelf); else home() }
    if (view.at === 'music' && view.shelf !== 'home') return music(view.library, view.open ? view.shelf : 'home')
    if (view.at === 'music') { const shelf = this.categories.find(row => row.libraries.some(library => library.id === view.library)); return shelf && shelf.libraries.length > 1 ? () => this.openCategory(shelf.id) : home }
    if (view.at !== 'library') return home
    if (view.query && !isMusic(view.library)) return () => this.openLibrary(view.library)
    if (view.trail.length > 2) return () => this.openLibrary(view.library, view.trail.at(-2), view.trail.slice(0, -2))
    if (view.trail.length === 2 && !view.query) return () => this.openLibrary(view.library)
    if (isMusic(view.library)) return music(view.library.id)
    const shelf = this.categories.find(row => row.id === view.library.category)
    return shelf && shelf.libraries.length > 1 ? () => this.openCategory(shelf.id) : home
  }

  // The tablet and the wall show this same browser in VR.
  tabletSnapshot(): LibraryTabletState {
    if (this.chosen && !this.maturity.allows(this.chosen.library)) this.chosen = undefined
    const book = this.bookPage ? this.book.view() : undefined
    return { ...this.wallSnapshot(), model: this.modelDetail(), book: book && { ...book, tile: this.bookTile }, pin: this.maturity.view('tablet') }
  }

  /** The tablet's details page for the chosen model: its picture, facts and whether it stands in the room now. */
  private modelDetail(): LibraryModelDetail | undefined {
    const chosen = this.chosen
    if (!chosen) return undefined
    const { item, art, tile } = chosen
    const ext = modelExtension(item.name)
    const open = this.models?.shown
    const shown = open && open.source.item === item.id ? open : undefined
    const lines = [(ext ?? '').slice(1).toUpperCase() + ' · ' + megabytes(item.bytes)]
    if (chosen.folder) lines.push('In ' + chosen.folder)
    if (shown) lines.push(shown.triangles.toLocaleString('en-US') + ' triangles · ' + shown.size.map(n => n.toFixed(n < 10 ? 2 : 1)).join(' × ') + ' m' +
      (shown.scale !== 1 ? ' (shown at ' + Math.round(shown.scale * 100) + '%)' : ''))
    else if (item.bytes > MAX_MODEL_BYTES) lines.push('Too large to open here')
    const studio = chosen.library === 'unreal-vault' && ext === '.glb'
      ? { ready: this.studioReady(chosen), pending: !!chosen.studioPending } : undefined
    return { label: chosen.label, lines, tile, studio, drawing: !!art && !this.art.missing(art), shown: !!shown, status: chosen.status,
      clip: shown?.clip && shown.clip.count > 1 ? shown.clip.name : undefined, dance: shown?.dance }
  }

  private studioReady(chosen: NonNullable<MediaBrowser['chosen']>) {
    const access = this.panel.catalogAccess()
    return !!chosen.studio && chosen.studio.until > Date.now() && chosen.studio.bearer === access?.bearer
  }

  private async openChosenStudio() {
    const chosen = this.chosen, access = this.panel.catalogAccess()
    if (!chosen || chosen.library !== 'unreal-vault' || modelExtension(chosen.item.name) !== '.glb' ||
        !access || !this.maturity.allows(chosen.library) || chosen.studioPending || !opaque.test(chosen.item.id)) return
    if (this.studioReady(chosen) && chosen.studio) {
      window.open('https://kindrobots.org/admin/animator-studio#unreal-import=' + chosen.studio.hash, '_blank', 'noopener,noreferrer')
      chosen.status = 'Confirm the private add in Animator Studio.'
      this.renderNow()
      return
    }
    chosen.studio = undefined
    chosen.studioPending = true
    chosen.status = 'Checking this Vault model…'
    this.renderNow()
    try {
      const data = await this.get('/media/libraries/unreal-vault/items/' + chosen.item.id + '/studio-source')
      if (this.chosen !== chosen || this.panel.catalogAccess()?.bearer !== access.bearer) return
      if (typeof data.sourceSha256 !== 'string' || !opaque.test(data.sourceSha256)) throw new Error('Unavailable')
      chosen.studio = { hash: data.sourceSha256, bearer: access.bearer, until: Date.now() + 60_000 }
      chosen.status = 'Ready to review privately in Studio.'
    } catch {
      if (this.chosen === chosen) chosen.status = 'No verified Studio-ready copy is available.'
    } finally {
      chosen.studioPending = false
      if (this.chosen === chosen) this.renderNow()
    }
  }

  /** Put the chosen model on the floor in front of the viewer (or move it there again). */
  private async placeChosen() {
    const chosen = this.chosen
    if (!chosen || !this.maturity.allows(chosen.library)) return
    const access = this.panel.catalogAccess()
    if (!this.models || !access) { chosen.status = 'Join a private room to place models.'; return }
    if (chosen.item.bytes > MAX_MODEL_BYTES) { chosen.status = 'This model is too large to open here.'; return }
    chosen.status = 'Loading…'
    const shown = await this.models.open(access, { library: chosen.library, item: chosen.item.id, name: chosen.item.name, bytes: chosen.item.bytes }, fetch, this.modelSpot?.())
    if (this.chosen !== chosen) return
    chosen.status = shown ? 'In front of you. Only you can see it.' : 'Could not open this model here. It may need converting, or your access changed.'
    this.renderNow()
  }

  tabletActivate(action: LibraryTabletAction) {
    if (action === 'lib-live-depth') { void this.panel.toggleDepthPhoto().then(() => this.renderNow()); this.renderNow(); return }
    if (action === 'lib-book-back') { this.bookPage = false; return }
    if (action === 'lib-book-chapters') { this.openChapters(); return }
    if (action === 'lib-book-speed') { this.book.nextSpeed(); this.renderNow(); return }
    if (action === 'lib-book-chapter-previous' || action === 'lib-book-chapter-next') { void this.book.stepChapter(action === 'lib-book-chapter-next' ? 1 : -1).then(() => this.renderNow()); return }
    if (action === 'lib-model-studio') { void this.openChosenStudio(); return }
    if (action === 'lib-model-back') { this.chosen = undefined; return }
    if (action === 'lib-model-dance') {
      const chosen = this.chosen, open = this.models?.shown?.source
      if (chosen && open?.item === chosen.item.id && open.library === chosen.library && this.maturity.allows(chosen.library)) this.models?.toggleDance()
      this.renderNow()
      return
    }
    if (action === 'lib-model-clip') { this.models?.nextClip(); this.renderNow(); return }
    if (action === 'lib-model-place') { void this.placeChosen(); return }
    if (action === 'lib-model-remove') {
      const models = this.models, chosen = this.chosen
      if (models && chosen && models.shown?.source.item === chosen.item.id) { models.close(); chosen.status = 'Removed.'; this.renderNow() }
      return
    }
    this.wallActivate(action)
  }

  /** The names a surface shows above the tiles: where you are, and the way there. */
  private heading() {
    const view = this.view
    if (!view || view.at === 'home') return { title: 'Library', path: '' }
    if (view.at === 'chapters') return { title: this.book.current?.about.title ?? 'Chapters', path: 'Chapters' }
    if (view.at === 'recent') return { title: 'Recent', path: '' }
    if (view.at === 'reading') return view.off ? { title: 'Taken off', path: 'Reading now' } : { title: 'Reading now', path: '' }
    if (view.at === 'plex') return { title: 'Plex', path: '' }
    if (view.at === 'plex-shelf') return { title: view.group?.name ?? PLEX_SHELVES[view.shelf], path: 'Plex' + (view.group ? ' / ' + PLEX_SHELVES[view.shelf] : '') }
    if (view.at === 'favorites') return { title: 'Favorites', path: view.kind ? FAVORITE_TYPES[view.kind] : 'All favorites' }
    if (view.at === 'category') return { title: this.categories.find(row => row.id === view.id)?.label ?? '', path: '' }
    if (view.at === 'music') return view.shelf === 'home' ? { title: view.label, path: '' } : { title: view.open?.name ?? SHELF_NAMES[view.shelf], path: view.label + (view.open ? ' / ' + SHELF_NAMES[view.shelf] : '') }
    return { title: view.library.label, path: view.query ? '“' + view.query + '”' : view.trail.slice(1).map(crumb => crumb.name).join(' / ') }
  }

  /** What is around the tiles on a surface: where you are, and what plays. */
  wallSnapshot(): LibraryTabletState {
    const available = !this.launcher.disabled
    if (available && !this.catalog.length && !this.view && !this.tabletTried) { this.tabletTried = true; void this.loadLibraries() }
    const { title, path } = this.heading()
    const model = this.models?.shown
    const playing = !this.now.hidden ? [this.nowTitle.textContent, this.nowDetail.textContent].filter(Boolean).join(' · ') : ''
    const status = this.status.textContent ?? ''
    return {
      available, library: available ? title : 'Join a private room', path, status,
      // Something went wrong or is on its way: worth more than where you are.
      notice: this.view && status !== (this.emptyMessage() ?? this.summary()) ? status : '',
      up: available && !!this.up(), libraries: this.libraries.length,
      playing: playing || (model ? '3D · ' + model.source.name : ''), title: playing ? this.nowTitle.textContent ?? '' : undefined, detail: playing ? this.nowDetail.textContent ?? '' : undefined,
      queueCount: this.player.visibleQueue.length, transport: this.transportState(), beside: this.beside(), depth: this.panel.depthView(),
      matureAvailable: this.hasMatureMedia && this.maturity.ready, matureEnabled: this.maturity.enabled,
      pinLocked: this.maturity.locked,
    }
  }

  /** The front page's stops in order, for the tabs. */
  private stops(): { id: string; label: string; open: () => void }[] {
    const home = { id: 'home', label: 'Library', open: () => { this.epoch++; this.search.value = ''; this.show({ at: 'home' }) } }
    if (this.pocketSelection?.choosing()) return [home, ...this.pickCategories.map(shelf =>
      ({ id: shelf.id, label: shelf.label, open: () => this.openCategory(shelf.id) }))]
    return [home,
      ...(this.plex.linked ? [{ id: 'plex', label: 'Plex', open: () => this.openPlex() }] : []),
      ...(this.favoriteActor ? [{ id: 'favorites', label: 'Favorites', open: () => this.openFavorites() }] : []),
      ...(this.readingNow().length || this.takenOff().length ? [{ id: 'reading', label: 'Reading', open: () => this.openReading() }] : []),
      { id: 'recent', label: 'Recent', open: () => { this.epoch++; this.search.value = ''; this.show({ at: 'recent' }); void this.refreshPlaces() } },
      ...this.categories.map(shelf => ({ id: shelf.id as string, label: shelf.label, open: () => this.openCategory(shelf.id) }))]
  }
  private stopNow() { const view = this.view; return !view ? '' : view.at === 'music' ? this.libraries.find(row => row.id === view.library)?.category ?? '' : view.at === 'library' ? view.library.category : view.at === 'category' ? view.id : view.at === 'plex-shelf' ? 'plex' : view.at }

  wallActivate(action: LibraryTabletAction) {
    if (this.launcher.disabled) return
    if (action.startsWith('lib-pin-key-')) { void this.maturity.key('tablet', action.slice(12) as MaturePinKey); return }
    if (action === 'lib-mature') { if (this.hasMatureMedia) this.maturity.toggle('tablet') }
    else if (action === 'lib-pin') { if (this.hasMatureMedia) this.maturity.manage('tablet') }
    else if (action === 'lib-up') this.up()?.()
    else if (action === 'lib-stop') this.stopPlaying()
    else if (action === 'lib-previous') this.transport('previous')
    else if (action === 'lib-toggle') this.transport('toggle')
    else if (action === 'lib-next') this.transport('next')
    else if (action === 'lib-shuffle') this.player.set({ shuffle: !this.player.settings.shuffle })
    else if (action === 'lib-repeat') this.player.cycleRepeat()
    else if (action === 'lib-quieter' || action === 'lib-louder') this.player.set({ volume: Math.round(10 * Math.max(0, Math.min(1, this.player.settings.volume + (action === 'lib-louder' ? .1 : -.1)))) / 10, muted: false })
    else if (action === 'lib-beside-toggle') this.player.toggle()
    else if (action === 'lib-beside-next') void this.player.next()
    else if (action === 'lib-favorite') { const { track } = this.player.view(); if (track) this.heart(track)?.toggle() }
    else if (action === 'lib-queue') this.openQueue()
  }

  /** What plays for the whole room can be had from the desk in the worlds and from the front of the music shelves. */
  set together(together: Pick<Together, 'view' | 'press'>) { this.desk.together = this.shelves.together = together }
  musicChanged() {
    const drawn = this.shelves.drawn()
    if (drawn !== this.musicDrawn) { this.musicDrawn = drawn; if (this.view?.at === 'music' && (this.view.shelf === 'home' || this.view.shelf === 'queue')) { this.version++; this.render() } }
    this.renderNow()
  }

  /** The desk in the worlds, for the browser smoke and for support. */
  deskSnapshot() {
    const { available, music, playing, running, shuffle, title, detail } = this.desk.now(), { track, position, duration } = this.player.view()
    return { available, music, playing, running, shuffle, title, detail: track ? [timeLabel(position) + ' / ' + timeLabel(duration || NaN), detail].filter(Boolean).join(' · ') : '',
      page: this.desk.view?.shelf ?? 'now', tiles: this.desk.tiles().map(({ row }) => row?.label ?? '') }
  }

  /** Controller shortcuts for whatever is playing privately (X: play/pause, twice for next). */
  quickAction(action: 'toggle' | 'next') {
    if (!this.panel.privateNow() && !this.player.view().track) return false
    this.transport(action)
    return true
  }

  private renderRail() {
    const active = this.stopNow()
    const stops = this.catalog.length ? this.stops() : [], drawn = JSON.stringify([active, stops.map(stop => [stop.id, stop.label])])
    if (this.rail.dataset.drawn === drawn) return
    this.rail.dataset.drawn = drawn
    this.rail.replaceChildren(...stops.map(stop => {
      const button = node('button', 'media-browser__tab' + (stop.id === active ? ' is-active' : ''), stop.label)
      button.type = 'button'
      button.setAttribute('aria-pressed', String(stop.id === active))
      button.addEventListener('click', stop.open)
      return button
    }))
  }

  private renderCrumbs() {
    const view = this.view
    const home = this.stops()[0]!
    const steps: { name: string; open?: () => void }[] = [{ name: 'Library', open: view?.at === 'home' ? undefined : home.open }]
    if (view?.at === 'favorites') {
      steps.push({ name: 'Favorites', open: view.kind ? () => this.openFavorites() : undefined })
      if (view.kind) steps.push({ name: FAVORITE_TYPES[view.kind] })
    }
    if (view?.at === 'recent') steps.push({ name: 'Recently opened' })
    if (view?.at === 'reading') { steps.push({ name: 'Reading now', open: view.off ? () => this.openReading() : undefined }); if (view.off) steps.push({ name: 'Taken off' }) }
    if (view?.at === 'plex' || view?.at === 'plex-shelf') steps.push({ name: 'Plex', open: view.at === 'plex' ? undefined : () => this.openPlex() })
    if (view?.at === 'plex-shelf') {
      steps.push({ name: PLEX_SHELVES[view.shelf], open: view.group ? () => this.openPlexShelf(view.shelf) : undefined })
      if (view.group) steps.push({ name: view.group.name })
    }
    if (view?.at === 'chapters') steps.push({ name: this.heading().title, open: this.up() }, { name: 'Chapters' })
    if (view?.at === 'category') steps.push({ name: this.heading().title })
    if (view?.at === 'music') {
      const shelf = this.categories.find(row => row.libraries.some(library => library.id === view.library))
      if (shelf && shelf.libraries.length > 1) steps.push({ name: shelf.label, open: () => this.openCategory(shelf.id) })
      steps.push({ name: view.label, open: view.shelf === 'home' ? undefined : () => this.shelves.open(view.library, view.label) })
      if (view.shelf !== 'home') steps.push({ name: SHELF_NAMES[view.shelf], open: view.open ? () => this.shelves.open(view.library, view.label, view.shelf) : undefined })
      if (view.open) steps.push({ name: view.open.name })
    }
    if (view?.at === 'library') {
      const shelf = this.categories.find(row => row.id === view.library.category)
      if (shelf && shelf.libraries.length > 1) steps.push({ name: shelf.label, open: () => this.openCategory(shelf.id) })
      view.trail.forEach((crumb, index) => steps.push({ name: crumb.name,
        open: !index && isMusic(view.library) ? () => this.enterLibrary(view.library) : index === view.trail.length - 1 && !view.query ? undefined : () => this.openLibrary(view.library, index ? crumb : undefined, view.trail.slice(0, index)) }))
      if (view.query) steps.push({ name: '“' + view.query + '”' })
    }
    const drawn = JSON.stringify([view?.at, steps.map(step => [step.name, !!step.open])])
    if (this.crumbs.dataset.drawn === drawn) return
    this.crumbs.dataset.drawn = drawn
    this.crumbs.replaceChildren(...steps.map(step => {
      if (!step.open) return node('span', 'media-browser__crumb is-current', step.name)
      const button = node('button', 'media-browser__crumb', step.name)
      button.type = 'button'
      button.addEventListener('click', step.open)
      return button
    }))
  }

  private async showModel(library: string, item: Item, title: string) {
    if (!this.maturity.allows(library)) return
    const access = this.panel.catalogAccess()
    if (!this.models || !access) { this.say('3D models open once you are in a private room.'); return }
    if (item.bytes > MAX_MODEL_BYTES) { this.say(title + ' is too large to open here.'); return }
    this.say('Loading ' + title + '…')
    const shown = await this.models.open(access, { library, item: item.id, name: item.name, bytes: item.bytes }, fetch, this.modelSpot?.())
    if (!shown) { this.say('Could not open ' + title + '. It may need conversion (a .gltf with separate files, for example) or your access changed.'); return }
    this.renderNow()
    this.close()
  }

  private forget(row: RecentEntry) {
    if (!this.recent.remove(row.libraryId, row.itemId)) return
    if (this.view && !('feed' in this.view)) { this.version++; this.render() }
  }

  // Use the provisioner's explicit library IDs, not the current folder,
  // user-editable labels, or an arbitrary catalog that happens to include audio.
  private hasMatureShuffle() { return this.libraries.some(row => row.id === MATURE_MUSIC && row.kinds.includes('audio')) }

  private audioLibrary() {
    const id = this.matureShuffle && this.hasMatureShuffle() ? MATURE_MUSIC : GENERAL_MUSIC
    return this.libraries.find(row => row.id === id && row.kinds.includes('audio'))
  }

  private toggleShuffleSource() {
    if (!this.hasMatureShuffle() || this.shuffling) return
    this.matureShuffle = !this.matureShuffle
    this.renderNow()
  }

  private toggleShuffleContinue() { this.player.keepGoing = !this.player.keepGoing; this.renderNow() }

  private canShuffle() { return !this.shuffling && !!this.audioLibrary() }

  /** One track after another from the whole library, for as long as it is left on. */
  private async shufflePlay() {
    const library = this.audioLibrary()
    if (!library || !this.canShuffle()) return
    const epoch = ++this.playEpoch
    let last = this.player.view().track?.id
    this.shuffling = true
    this.renderNow()
    try {
      this.player.prepare()
      let starting = true
      const accessAtStart = this.panel.catalogAccess()
      if (!accessAtStart) { this.say(this.roomNotice()); return }
      const found = await this.player.tune({ name: 'Shuffle', pick: async () => {
        const first = starting
        starting = false
        const track = await this.randomTrack(library, last)
        const accessNow = this.panel.catalogAccess()
        if (first && (epoch !== this.playEpoch || !accessNow ||
            accessNow.origin !== accessAtStart.origin || accessNow.bearer !== accessAtStart.bearer)) return undefined
        if (track) { last = track.id; if (first) this.makeWay() }
        return track
      } })
      if (epoch !== this.playEpoch) return
      if (!found) { this.say('No tracks to shuffle in this library.'); return }
    } catch {
      if (epoch === this.playEpoch) this.say('Could not shuffle these tracks. Try again.')
    } finally { this.shuffling = false; this.renderNow() }
  }

  /** Any track of a library but the one given, which only comes again when there is no other. */
  private async randomTrack(library: Library, except?: string): Promise<Track | undefined> {
    const path = '/media/libraries/' + library.id + '/items?', params = new URLSearchParams({ kind: 'audio', limit: '1' })
    const first = await this.get(path + params)
    if (!this.maturity.allows(library.id) || !Number.isSafeInteger(first.total) || first.total < 1 || !opaque.test(first.revision)) return undefined
    params.set('revision', first.revision)
    const at = async (offset: number) => {
      if (offset) params.set('offset', String(offset))
      const track = readTrack(library.id, offset ? (await this.get(path + params)).items?.[0] : first.items?.[0])
      return this.maturity.allows(library.id) ? track : undefined
    }
    const pick = Math.floor(Math.random() * first.total), track = await at(pick)
    if (track?.id !== except || first.total < 2) return track
    const other = Math.floor(Math.random() * (first.total - 1))
    return at(other < pick ? other : other + 1)
  }

  /** Music was chosen: a film or a book that is open is over. Photos and comics can go with it. */
  private makeWay() {
    if (this.book.current) this.book.close()
    else if (this.panel.privateNow()?.kind === 'video') this.panel.closePrivate()
    this.bookPage = false
  }

  /** Play a track, and what is around it after that. */
  private async playMusic(track: Track, around?: () => Promise<{ tracks: Track[]; at: number }>) {
    if (!this.maturity.allows(track.library)) return
    const play = ++this.playEpoch, entry = this.recent.get(track.library, track.id)
    this.say('Starting ' + track.title + '…')
    this.pendingLibrary = track.library
    this.player.prepare()
    const list = await around?.().catch(() => undefined)
    if (play !== this.playEpoch || !this.maturity.allows(track.library)) return
    this.pendingLibrary = undefined
    this.makeWay()
    this.recent.touch({ libraryId: track.library, itemId: track.id, kind: 'audio', name: track.title, song: { title: track.title, ...(track.artist && { artist: track.artist }), ...(track.album && { album: track.album }) }, ...(entry ? { seconds: Math.round(entry.seconds), duration: Math.round(entry.duration) } : {}) })
    const known = !!list && list.at >= 0
    await this.player.playAll(known ? list.tracks : [track], known ? list.at : 0, longTrack(entry).resume ? resumePoint(entry) : 0)
    if (play !== this.playEpoch) return
    this.say(this.player.message || (this.view ? this.emptyMessage() ?? this.summary() : ''))
    this.renderNow()
  }

  /** The queue, on every surface that shows the library. */
  openQueue() {
    const library = this.libraries.find(row => row.id === this.player.view().track?.library) ?? this.audioLibrary() ?? this.libraries.find(isMusic) ?? this.libraries.find(row => this.maturity.allows(row.id) && row.kinds.includes('video'))
    if (library) this.shelves.open(library.id, library.label, 'queue')
  }
  /** The star of a track, for the Music panel and the tablet; favorites are asked for the first time they are needed. */
  heart(track: Track) {
    if (this.launcher.disabled) return undefined
    if (!this.catalog.length && !this.view && !this.tabletTried) { this.tabletTried = true; void this.loadLibraries() }
    return this.favoriteAction(track.library, track.id)
  }
  async trackCover(track: Track) {
    // Just back in a room, the sign-in is a moment behind the music.
    for (let tries = 0; tries < 10 && !this.panel.catalogAccess(); tries++) await new Promise(done => setTimeout(done, 1000))
    return this.art.load(trackArt(track))
  }
  /** Time, artist, album and where in the queue, for the line under a title. */
  private musicDetail() {
    const now = this.player.view()
    return [timeLabel(now.position) + ' / ' + timeLabel(now.duration || NaN), now.track && this.musicWords(now.track)].filter(Boolean).join(' · ')
  }
  private musicWords(track: Track) {
    const now = this.player.view()
    return [now.with && 'With ' + now.with, trackDetail(track), now.station ?? (now.count > 1 ? 'track ' + (now.index + 1) + ' of ' + now.count : '')].filter(Boolean).join(' · ')
  }
  private musicLibrary() { return this.libraries.find(row => row.id === GENERAL_MUSIC && isMusic(row)) ?? this.libraries.find(isMusic) ?? this.libraries.find(row => row.kinds.includes('audio')) }

  private stopPlaying() {
    this.playEpoch++
    if (this.panel.privateNow()?.comic) void this.reading.flush()
    this.bookPage = false
    if (this.book.current) this.book.close()
    else if (this.panel.privateNow()) this.panel.closePrivate()
    else if (this.musicShown()) this.player.stop()
    else this.models?.close()
    this.renderNow()
  }

  /** Whether the strip, the tablet and the wall are about the music: something it shows goes first, a model that only stands there does not. */
  private musicShown() { const now = this.player.view(); return !this.book.current && !this.panel.privateNow() && !!now.track && (now.running || now.loading || !this.models?.shown) }

  seekFraction(fraction: number) {
    if (this.book.current) { void this.book.seekFraction(fraction).then(() => this.renderNow()); return }
    if (this.musicShown()) { this.player.seekFraction(fraction); this.renderNow(); return }
    const state = this.transportState()
    if (state?.duration && Number.isFinite(fraction) && fraction >= 0 && fraction <= 1)
      this.panel.seekPrivate(fraction * state.duration)
    this.renderNow()
  }

  private transportState(): TransportState | undefined {
    const now = this.panel.privateNow(), book = this.book.view()
    if (book) return { kind: 'audio', book: true, running: book.running, previous: true, next: true, toggle: true, position: book.position, duration: book.duration }
    if (this.musicShown()) {
      const music = this.player.view(), { settings } = this.player
      return { kind: 'audio', running: music.running, previous: !music.with, next: music.next, toggle: true, position: Math.floor(music.position), duration: music.duration,
        music: { title: music.track!.title, detail: [music.with && 'With ' + music.with, trackDetail(music.track!), music.station].filter(Boolean).join(' · '), shuffle: settings.shuffle, repeat: settings.repeat, volume: settings.volume, muted: settings.muted, saved: this.heart(music.track!)?.saved, queued: music.count,
          tile: musicTile(music.track!) } }
    }
    if (!now) return
    const position = this.panel.privatePosition()
    const timed = now.kind !== 'image' && Number.isFinite(position.duration) && position.duration > 0
    if (now.comic) return { kind: 'image', comic: true, running: false, previous: now.index > 0, next: now.index < now.count - 1 || !!this.comic?.later.length, toggle: false, position: 0, duration: 0 }
    return { kind: now.kind, running: now.running, queueClip: !!this.queuedVideo && now.kind === 'video',
      previous: now.kind === 'image' ? now.count > 1 : this.queuedVideo ? this.player.queue.previous() !== undefined : timed,
      next: now.kind === 'image' ? now.count > 1 : this.queuedVideo ? this.player.queue.next() !== undefined : timed,
      toggle: now.kind !== 'image' || now.count > 1,
      ...(now.kind === 'image' && now.count > 1 ? { slides: { at: now.index, count: now.count, seconds: now.seconds } } : {}),
      position: timed && Number.isFinite(position.seconds) ? Math.floor(position.seconds) : 0,
      duration: timed ? position.duration : 0 }
  }

  private async play(library: string, kind: 'image' | 'video', item: string, name: string, siblings: string[] | (() => Promise<string[]>), resume = true, follows = false, queued?: Track) {
    if (!this.maturity.allows(library)) return
    this.queuedVideo = queued
    const play = ++this.playEpoch
    if (!this.panel.canBrowse() && !this.panel.privateNow()) { this.say('Leave the shared room session first, then choose again.'); return }
    if (this.panel.privateNow()) this.panel.closePrivate()
    const entry = this.recent.get(library, item)
    this.say(kind === 'image' ? 'Opening photo…' : 'Starting ' + displayTitle(name, 'video').title + '…')
    // A film goes on from wherever it was last watched, here or on any Plex screen.
    this.pendingLibrary = library
    const mark = kind === 'video' ? await this.plex.place(library, item) : undefined
    if (play !== this.playEpoch || !this.maturity.allows(library)) return
    const place = kind === 'video' ? laterPlace(entry, mark) : entry
    if (!queued || !this.maturity.isMature(library)) this.recent.touch({ libraryId: library, itemId: item, kind, name, ...(place ? { seconds: Math.round(place.seconds), duration: Math.round(place.duration) } : {}) })
    const around = typeof siblings === 'function' ? await siblings() : siblings
    if (play !== this.playEpoch || !this.maturity.allows(library)) return
    const opened = await this.panel.openFromBrowser(library, kind, item, around, resume && kind !== 'image' ? resumePoint(place) : 0, name)
    if (play !== this.playEpoch) return
    this.pendingLibrary = undefined
    if (!opened) { this.say('Could not open that one. It may need conversion or your access changed.'); return }
    if (kind !== 'image') this.panel.activate('play')
    this.renderNow()
    // Somebody may be looking for the next one while this one starts by itself.
    if (!follows) this.close()
  }

  /** Whether something follows a film of so many seconds that has ended, and which of its folder's then: a theatre screen's own rule (theatre.ts). */
  followsFilm: (seconds: number) => boolean = () => false
  filmAfter: (library: string, ids: readonly string[], ended: string) => string | null = () => null
  private async playAfter(library: string, item: string) {
    const play = this.playEpoch
    try {
      const data = await this.get('/media/libraries/' + library + '/items/' + item + '/neighbours?show=video', AbortSignal.timeout(8000))
      const ids = Array.isArray(data.ids) ? data.ids.filter((id: unknown): id is string => typeof id === 'string' && opaque.test(id)) : [], next = this.filmAfter(library, ids, item)
      // Something else was chosen, or this one was closed, while the folder was read.
      if (!next || play !== this.playEpoch || this.panel.privateNow()?.item !== item) return
      const name = Array.isArray(data.names) ? data.names[data.ids.indexOf(next)] : undefined
      await this.play(library, 'video', next, typeof name === 'string' ? name.slice(0, 300) : 'Music video', [next], false, true)
    } catch { /* the last one stays on its last picture */ }
  }

  private transport(action: 'previous' | 'next' | 'toggle') {
    if (this.book.current) {
      void (action === 'toggle' ? this.book.toggle() : this.book.skip(action === 'next' ? SKIP : -SKIP)).then(() => this.renderNow())
      this.renderNow()
      return
    }
    if (this.musicShown()) {
      if (action === 'toggle') this.player.toggle()
      else void (action === 'next' ? this.player.next() : this.player.previous())
      this.renderNow()
      return
    }
    const now = this.panel.privateNow()
    if (!now) return
    if (now.comic) {
      const [next, ...later] = this.comic?.later ?? []
      if (action === 'previous') this.panel.activate('slide-previous')
      else if (action === 'next' && now.index < now.count - 1) this.panel.activate('slide-next')
      // Past the last page: the next issue on the shelf, from its first page.
      else if (action === 'next' && next) void this.openComic(now.library, next, later, 0)
    }
    else if (now.kind === 'image') this.panel.activate(action === 'previous' ? 'slide-previous' : action === 'next' ? 'slide-next' : 'slide-auto')
    else {
      const video = document.getElementById('shared-media-video') as HTMLVideoElement
      if (action === 'toggle') this.panel.activate(video.paused ? 'play' : 'pause')
      else if (this.queuedVideo) void (action === 'next' ? this.player.next() : this.player.previous())
      else this.panel.activate(action === 'previous' ? 'host-back' : 'host-forward')
    }
    this.renderNow()
  }

  private renderMaturity() {
    const pin = this.maturity.view('flat')
    if (pin) {
      this.pinDialog.querySelector('h2')!.textContent = pin.title
      this.pinDialog.querySelector('output')!.textContent = '●'.repeat(pin.digits) + '○'.repeat(Math.max(0, PIN_MIN - pin.digits))
      this.pinDialog.querySelector('[role="status"]')!.textContent = pin.message
      for (const button of this.pinDialog.querySelectorAll<HTMLButtonElement>('button:not([data-pin-key="cancel"])')) button.disabled = pin.busy
      if (!this.pinDialog.open) this.pinDialog.showModal()
    } else if (this.pinDialog.open) this.pinDialog.close()
    const enabled = this.maturity.enabled
    if (this.wasMature !== enabled || this.catalogVersion !== this.maturity.catalogVersion) {
      this.wasMature = enabled
      this.catalogVersion = this.maturity.catalogVersion
      this.version++
      this.refreshReading(true)
      if (!this.maturity.allows(MATURE_MUSIC)) this.matureShuffle = false
      const pending = this.pendingLibrary
      const now = this.panel.privateNow()?.library
      if ((pending && !this.maturity.allows(pending)) || (now && !this.maturity.allows(now))) {
        this.pendingLibrary = undefined
        this.playEpoch++
        this.panel.closePrivate()
      }
      if (this.models?.shown && !this.maturity.allows(this.models.shown.source.library)) this.models.close()
      this.forgetPictures()
      this.resetFavorites()
      const view = this.view
      if ((view?.at === 'library' && !this.maturity.allows(view.library.id)) || (view?.at === 'music' && !this.maturity.allows(view.library)) || (view?.at === 'category' && !this.categories.some(row => row.id === view.id))) {
        this.epoch++
        this.search.value = ''
        this.show({ at: 'home' })
      } else if (view) this.render()
      if (this.favoriteActor) void this.refreshFavorites()
    }
    this.renderNow()
  }

  private renderNow() {
    this.book.tick()
    const depth = this.panel.depthView()
    this.depthButton.hidden = !depth.available
    this.depthButton.textContent = depth.pending ? 'Cancel 3D' : depth.active ? 'Back to 2D' : 'Play in 3D'
    this.depthButton.setAttribute('aria-pressed', String(depth.active))
    this.depthStatus.hidden = !depth.available || !depth.note
    this.depthStatus.textContent = depth.note
    const book = this.book.view(), now = this.panel.privateNow()
    // The list of chapters follows the reading, and goes with the book.
    if (this.view?.at === 'chapters' && !book) this.show(this.view.back)
    else if (book && this.bookDrawn !== book.chapterIndex) { this.bookDrawn = book.chapterIndex; if (this.view?.at === 'chapters') { this.version++; this.render() } }
    this.chapterButton.hidden = !book?.chapters
    this.speedButton.hidden = !book
    const clip = this.models?.shown?.clip, dance = this.models?.shown?.dance
    this.danceButton.hidden = !dance
    this.danceButton.textContent = dance?.active ? 'Stop dancing' : 'Dance'
    this.danceButton.setAttribute('aria-pressed', String(!!dance?.active))
    this.clipButton.hidden = !clip || clip.count < 2
    if (clip) { this.clipButton.textContent = 'Next move'; this.clipButton.title = 'Now: ' + clip.name }
    const model = this.models?.shown
    const transport = this.transportState()
    this.matureButton.hidden = this.pinButton.hidden = !this.hasMatureMedia || !this.maturity.ready
    this.matureButton.textContent = this.maturity.enabled ? 'Mature: on' : 'Mature: off'
    this.matureButton.setAttribute('aria-pressed', String(this.maturity.enabled))
    this.pinButton.textContent = this.maturity.locked ? 'Remove PIN' : 'Set PIN'
    this.shuffle.disabled = !this.canShuffle()
    this.shuffleSource.hidden = !this.hasMatureShuffle()
    this.shuffleSource.disabled = this.shuffling
    this.shuffleSource.textContent = this.matureShuffle ? 'Mature audio' : 'Music only'
    this.shuffleSource.setAttribute('aria-pressed', String(this.matureShuffle))
    this.shuffleContinue.hidden = !this.audioLibrary()
    this.shuffleContinue.setAttribute('aria-pressed', String(this.player.keepGoing))
    this.shuffleContinue.textContent = this.player.keepGoing ? 'Auto-next on' : 'Auto-next off'
    this.scrub.hidden = !transport?.duration
    this.scrub.disabled = this.scrub.hidden
    if (transport?.duration && document.activeElement !== this.scrub)
      this.scrub.value = String(1000 * transport.position / transport.duration)
    this.scrub.setAttribute('aria-valuetext', transport?.duration ? timeLabel(transport.position) + ' of ' + timeLabel(transport.duration) : '')
    const music = this.musicShown() ? this.player.view() : undefined
    this.showNowArt(music?.track)
    this.now.hidden = !now && !model && !music
    this.stop.textContent = !now && !music && model ? '← Back to Holodeck' : 'Stop'
    this.stop.toggleAttribute('data-return', !now && !music && !!model)
    if (!now && !music && model) {
      const ext = modelExtension(model.source.name)
      this.nowTitle.textContent = (ext ? model.source.name.slice(0, -ext.length) : model.source.name).replace(/[._-]+/g, ' ').trim()
      this.nowDetail.textContent = '3D · ' + model.triangles.toLocaleString() + ' triangles · ' + (model.scale === 1 ? 'real size' : 'fitted to view')
      this.prev.hidden = this.next.hidden = this.toggle.hidden = this.interval.hidden = this.captions.hidden = true
      return
    }
    this.prev.hidden = this.next.hidden = this.toggle.hidden = false
    if (book) {
      this.now.hidden = false
      this.nowTitle.textContent = book.title
      this.nowDetail.textContent = [timeLabel(book.position) + ' / ' + timeLabel(book.duration || NaN), book.chapter || book.count].filter(Boolean).join(' · ')
      this.nowDetail.title = book.note
      this.toggle.textContent = book.running ? 'Pause' : 'Play'
      this.speedButton.textContent = book.speed
      this.interval.hidden = this.captions.hidden = true
      this.prev.textContent = '⟲ 30s'; this.next.textContent = '30s ⟳'
      this.prev.disabled = this.next.disabled = false
      return
    }
    this.nowDetail.title = ''
    if (music) {
      this.nowTitle.textContent = music.track!.title
      this.nowDetail.textContent = this.musicDetail()
      this.toggle.textContent = music.running ? 'Pause' : 'Play'
      this.interval.hidden = this.captions.hidden = true
      this.prev.textContent = '⏮ Prev'; this.next.textContent = 'Next ⏭'
      this.prev.disabled = false; this.next.disabled = !music.next
      return
    }
    if (!now) return
    const name = this.names.get(now.item) ?? this.recent.get(now.library, now.item)?.name ?? ''
    const title = name ? (now.kind === 'video' ? videoTitle(name, this.videos.get(now.item)) : displayTitle(name, 'image'))
      : { title: now.kind === 'image' ? 'Photo' : 'Video', detail: '' }
    this.nowTitle.textContent = now.comic && this.comic ? this.comic.title : title.title
    const video = document.getElementById('shared-media-video') as HTMLVideoElement
    const controls = this.panel.snapshot()
    this.captions.hidden = now.kind !== 'video' || !controls.subtitles
    this.captions.textContent = 'CC: ' + controls.subtitleLabel
    this.captions.setAttribute('aria-pressed', String(controls.subtitleLabel !== 'Off'))
    if (now.comic) {
      this.nowDetail.textContent = 'Page ' + (now.index + 1) + ' of ' + now.count
      this.toggle.hidden = this.interval.hidden = true
      this.prev.textContent = '◀ Back'; this.next.textContent = 'Next ▶'
      this.prev.disabled = !transport?.previous; this.next.disabled = !transport?.next
    } else if (now.kind === 'image') {
      this.nowDetail.textContent = (now.count > 1 ? 'Photo ' + (now.index + 1) + ' of ' + now.count + ' · ' : '') +
        (now.running ? 'slideshow every ' + now.seconds + 's' : 'paused')
      this.toggle.textContent = now.running ? 'Pause' : 'Play'
      this.interval.hidden = false
      this.prev.textContent = '◀ Prev'; this.next.textContent = 'Next ▶'
      this.prev.disabled = this.next.disabled = now.count < 2
    } else {
      const position = this.panel.privatePosition()
      this.nowDetail.textContent = timeLabel(position.seconds) + ' / ' + timeLabel(position.duration) + (title.detail ? ' · ' + title.detail : '') +
        (position.converted ? ' · converted' : '')
      this.toggle.textContent = video.paused ? 'Play' : 'Pause'
      this.interval.hidden = true
      this.prev.textContent = '⟲ 15s'; this.next.textContent = '15s ⟳'
      this.prev.disabled = this.next.disabled = false
    }
  }

  private showNowArt(track: Track | undefined) {
    const key = track ? trackKey(track) : ''
    if (key === this.nowPicture) return
    this.nowPicture = key
    this.nowArt.hidden = true; this.nowArt.removeAttribute('src')
    if (track) void this.trackCover(track).then(url => { if (url && this.nowPicture === key) { this.nowArt.src = url; this.nowArt.hidden = false } })
  }

  private forgetPictures() {
    this.nowPicture = ''
    this.art.clear(); this.pictures.clear(); this.covers.clear(); this.scenes.clear(); this.names.clear(); this.videos.clear(); this.comics.clear(); this.music.clear()
  }
}

/** Songs start over; a long mix or story shows how far it was heard. */
function longTrack(entry: RecentEntry | undefined) { const long = !!entry && entry.duration > LONG_TRACK && resumePoint(entry) > 0; return { progress: long ? progressFraction(entry) : 0, resume: long } }
/** A track as a tile, for its cover. */
const musicTile = (track: Track): SurfaceRow => ({ key: trackKey(track), label: track.title, detail: '', kind: 'audio', hue: posterHue(track.album ?? track.id), art: trackArt(track), open: () => {} })
const isMusic = (library: Library) => library.kinds.includes('audio') && library.category === 'music'
const seriesName = (item: { name: string; comic?: ComicMetadata }) => item.comic?.series ?? readComicName(item.name).series
const KIND_WORD = { comic: 'comic', image: 'photo', video: 'film', audio: 'track' } as const
const isKind = (kind: unknown): kind is Kind => kind === 'book' || kind === 'image' || kind === 'video' || kind === 'audio' || kind === 'model' || kind === 'comic'

/** The shape most of a library's pictures have. */
function shapeOf(library: Library): TileShape {
  return library.category === 'audiobooks' ? 'square' : library.posters || library.category === 'comics' ? 'poster' : library.kinds.every(kind => kind === 'video') ? 'wide' : 'square'
}
function countWords(count: number, library: Library) {
  const [one, many] = library.category === 'audiobooks' ? ['book', 'books'] : library.layout === 'films' ? ['film', 'films'] : library.layout === 'series' ? ['episode', 'episodes']
    : library.kinds.includes('model') && !library.kinds.includes('video') ? ['asset', 'assets'] : library.kinds.every(kind => kind === 'audio') ? ['track', 'tracks']
    : library.kinds.every(kind => kind === 'comic') ? ['comic', 'comics'] : library.kinds.every(kind => kind === 'video') ? ['video', 'videos'] : library.kinds.every(kind => kind === 'image') ? ['picture', 'pictures'] : ['item', 'items']
  return count.toLocaleString('en-US') + ' ' + (count === 1 ? one : many)
}
/** Inside its category, "Movies · Cinemax" and "Personal · Vids" are Cinemax and Vids. */
function shortLabel(library: Library) { return library.label.split(' · ').pop() || library.label }

function cleanLibraries(raw: unknown): Library[] {
  // Of the documents, a comic is what opens here.
  const opens = (kinds: unknown[]) => kinds.map(kind => kind === 'document' ? 'comic' : kind).filter(isKind)
  return (Array.isArray(raw) ? raw : []).filter((row: Library) => row && slug.test(row.id) && typeof row.label === 'string' && Array.isArray(row.kinds) && opens(row.kinds).length)
    .map((row: Library & { mature?: boolean }) => {
      const layout = row.layout === 'films' || row.layout === 'series' ? row.layout : 'files'
      return { id: row.id, label: row.label.slice(0, 80), kinds: opens(row.kinds), layout, posters: row.posters === true,
        category: libraryCategory({ id: row.id, label: row.label, kinds: row.kinds, layout, mature: row.mature === true, category: row.category }) }
    })
}
function cleanArt(raw: unknown): GalleryArt | undefined {
  const art = raw as GalleryArt | undefined
  if (!art || !opaque.test(art.id)) return undefined
  if (art.source === 'poster') return art.of === 'items' || art.of === 'folders' ? { source: 'poster', of: art.of, id: art.id } : undefined
  if (art.source === 'card') return { source: 'card', id: art.id }
  return art.source === 'model' && typeof art.name === 'string' && Number.isSafeInteger(art.bytes) ? { source: 'model', id: art.id, name: art.name, bytes: art.bytes } : undefined
}
function cleanTrail(raw: unknown[]): Crumb[] {
  return raw.filter((row): row is Crumb => !!row && opaque.test((row as Crumb).id) && typeof (row as Crumb).name === 'string')
    .map((row, index) => ({ id: row.id, name: index ? displayTitle(row.name, 'video').title : row.name })).slice(0, 48)
}
function cleanLetters(raw: unknown) {
  return (Array.isArray(raw) ? raw : []).filter((row): row is { label: string; at: number } => !!row && /^[A-Z#]$/.test(row.label) && Number.isSafeInteger(row.at) && row.at >= 0)
    .map(({ label, at }) => ({ label, at })).slice(0, 27)
}
