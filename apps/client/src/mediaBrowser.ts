// Holodeck Media: a visual library browser over the existing authorized
// catalog (/media/libraries, /folders, /items, /content). Opening an item
// hands it to SharedMediaPanel's private viewing, which owns playback grants,
// renewal, cleanup and the in-room cinema screen. No second pipeline.
import type { SharedMediaPanel } from './sharedMediaPanel'
import { audioTitle, displayTitle, posterHue, progressFraction, RecentMedia, resumePoint, videoTitle } from './mediaLibrary'
import type { RecentEntry, Video } from './mediaLibrary'
import { MAX_MODEL_BYTES, modelExtension } from './modelFormat'
import { modelPicture } from './modelPicture'
import { timeLabel } from './mediaTransport'
import type { TransportState } from './mediaTransport'
import type { JukeboxAction } from './jukeboxLayout'
import { MatureMedia, PIN_KEYS, PIN_MIN, type MaturePinKey } from './matureMedia'
import type { ModelViewer } from './modelViewer'
import type { Vector3 } from '@babylonjs/core'
import { LIBRARY_ROWS } from './toolkitState'
import type { LibraryModelDetail, LibraryRow, LibraryTabletAction, LibraryTabletState } from './toolkitState'

type Kind = 'image' | 'video' | 'audio' | 'model'
// Radarr-backed libraries are 'films' (genre shelves of single-film folders),
// Sonarr-backed ones 'series'; both carry real titles and server posters.
type Library = { id: string; label: string; kinds: Kind[]; layout?: 'files' | 'films' | 'series'; posters?: boolean }
type Folder = { id: string; name: string; parentId: string | null; poster?: boolean }
type FolderBatch = { revision: string; nextOffset?: number | null; folders?: Folder[]; items?: Item[] }
const GENERAL_MUSIC = 'music'
const MATURE_MUSIC = 'literotica'

type Music = { title?: string; artist?: string; album?: string }
const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0) + ' MB'

/** A model's picture saved beside it: a small image file, read whole through the same authorized content route. */
async function savedPicture(access: { origin: string; bearer: string }, library: string, item: string) {
  try {
    const res = await fetch(access.origin + '/media/libraries/' + library + '/items/' + item + '/content', {
      headers: { Authorization: 'Bearer ' + access.bearer }, credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) })
    if (!res.ok || !(res.headers.get('Content-Type') ?? '').startsWith('image/')) return undefined
    const blob = await res.blob()
    return blob.size > 0 && blob.size <= 2 * 1024 * 1024 ? blob : undefined
  } catch { return undefined }
}

// `picture`: a 3D model's own picture, an image item beside it (see attachModelPictures in the catalog).
type Item = { id: string; kind: Kind; name: string; folder: string; bytes: number; video?: Video; metadata?: Music; picture?: string }
type Job = { library: string; item: Pick<Item, 'id' | 'bytes'>; img: HTMLImageElement; poster?: 'items' | 'folders' }
type Crumb = { id: string; name: string }
// The tablet and the in-room poster wall each page through the same rows.
// `shelves`: this surface shows the list of libraries (the top level above each library's root).
type Pager = { page: number; view?: View; shelves?: boolean }
type PagerAction = Exclude<LibraryTabletAction, `lib-row-${number}`> | number
export type SurfaceRow = LibraryRow & { open: () => void; hue: number; art?: (() => Promise<string | undefined>) & { key?: string }
  /** The tablet shows a model's details first; other surfaces open it straight away. */
  select?: () => void }
export type WallState = Omit<LibraryTabletState, 'rows'> & { rows: SurfaceRow[] }
type View = { library: Library; trail: Crumb[]; folders: Folder[]; items: Item[]; query: string; revision?: string } | { recent: true }

const slug = /^[a-z][a-z0-9-]{0,63}$/
const opaque = /^[0-9a-f]{64}$/
const THUMB_MAX_BYTES = 64 * 1024 * 1024
const PAGE = 100
const MAX_ENTRIES = 600
// A genre shelf lists every film beneath it; Alexandria's largest is a few thousand.
const MAX_FILMS = 4000

function text(value: unknown, max = 200) { return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined }
function whole(value: unknown, max: number) { return Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= max ? value as number : undefined }

function cleanMusic(raw: unknown): Music | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const music: Music = { title: text(row.title), artist: text(row.artist), album: text(row.album) }
  return Object.values(music).some(value => value !== undefined) ? music : undefined
}

/** Keep only the metadata fields the browser shows, type-checked. */
function cleanVideo(raw: unknown): Video | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const video: Video = { title: text(row.title), year: whole(row.year, 3000), show: text(row.show),
    season: whole(row.season, 999), episode: whole(row.episode, 9999), runtimeMinutes: whole(row.runtimeMinutes, 6000) }
  return Object.values(video).some(value => value !== undefined) ? video : undefined
}


function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  if (className) element.className = className
  if (text) element.textContent = text
  return element
}

export class MediaBrowser {
  private panel: SharedMediaPanel
  private root = document.getElementById('media-browser') as HTMLElement
  private launcher = document.getElementById('media-browser-open') as HTMLButtonElement
  private rail = document.getElementById('media-browser-rail') as HTMLElement
  private crumbs = document.getElementById('media-browser-crumbs') as HTMLElement
  private grid = document.getElementById('media-browser-grid') as HTMLElement
  private status = document.getElementById('media-browser-status') as HTMLElement
  private search = document.getElementById('media-browser-search') as HTMLInputElement
  private now = document.getElementById('media-browser-now') as HTMLElement
  private nowTitle = document.getElementById('media-browser-now-title') as HTMLElement
  private nowDetail = document.getElementById('media-browser-now-detail') as HTMLElement
  private prev = document.getElementById('media-browser-prev') as HTMLButtonElement
  private next = document.getElementById('media-browser-next') as HTMLButtonElement
  private toggle = document.getElementById('media-browser-toggle') as HTMLButtonElement
  private interval = document.getElementById('media-browser-interval') as HTMLButtonElement
  private captions = document.getElementById('media-browser-captions') as HTMLButtonElement
  private scrub = document.getElementById('media-browser-scrub') as HTMLInputElement
  private shuffle = document.getElementById('media-browser-shuffle') as HTMLButtonElement
  private shuffleSource = document.getElementById('media-browser-shuffle-source') as HTMLButtonElement
  private shuffleContinue = document.getElementById('media-browser-shuffle-continue') as HTMLButtonElement
  private shuffling = false
  private matureShuffle = false
  private continuousShuffle = true
  private shuffledTrack?: { library: string; item: string }
  private shuffleHistory: string[] = []
  private playEpoch = 0
  private stop = document.getElementById('media-browser-stop') as HTMLButtonElement
  private catalog: Library[] = []
  private get libraries() { return this.catalog.filter(row => this.maturity.allows(row.id)) }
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
  private folderLoad?: AbortController
  private recent: RecentMedia = new RecentMedia(undefined, 'none')
  private names = new Map<string, string>()
  private videos = new Map<string, Video>()
  private music = new Map<string, Music>()
  private thumbs = new Map<string, string>()
  private thumbQueue: Job[] = []
  private thumbActive = 0
  private observer?: IntersectionObserver
  private ticker?: number
  private models?: ModelViewer
  private loading?: Promise<void>
  private tabletPager: Pager = { page: 0 }
  private wallPager: Pager = { page: 0 }
  private tabletTried = false
  private rowsCache?: { view: View; rows: SurfaceRow[] }
  // The 3D model chosen on the tablet, and pictures the tablet has asked for.
  private chosen?: { library: string; item: Item; label: string; folder: string; status: string }
  private asked = new Set<string>()
  private drawing = new Set<string>()
  private modelSpot?: () => Vector3 | undefined

  constructor(panel: SharedMediaPanel, private maturity: MatureMedia) {
    this.panel = panel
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
    panel.onPrivateProgress((library, item, seconds, duration) => this.recent.progress(library, item, seconds, duration))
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
    panel.onPrivateAudioEnd(() => {
      const now = panel.privateNow()
      if (!this.matchesShuffle(now) || now?.library !== this.audioLibrary()?.id || !this.continuousShuffle || !this.canShuffle()) return false
      void this.shufflePlay()
      return true
    })
    if ('IntersectionObserver' in window) this.observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        const img = entry.target as HTMLImageElement
        this.observer?.unobserve(img)
        const job = (img as HTMLImageElement & { job?: Job }).job
        if (job) { this.thumbQueue.push(job); this.pump() }
      }
    }, { root: this.grid, rootMargin: '200px' })
    this.setAvailable(false)
  }

  /** The local 3D viewer that opens model items; without one they are listed but cannot open. */
  setModelViewer(viewer: ModelViewer) { this.models = viewer }
  /** Where "Place in front of me" puts a model: on the floor ahead of the viewer, or undefined for the viewer's own spot. */
  setModelSpot(spot: () => Vector3 | undefined) { this.modelSpot = spot }
  get modelOpen() { return !!this.models?.shown }
  closeModel() { this.models?.close(); this.renderNow() }

  /** Enabled once a private room connection grants catalog access. */
  setAvailable(available: boolean) {
    this.launcher.disabled = !available
    this.launcher.title = available ? 'Browse movies, television, photos and 3D models' : 'Join a private room to browse media'
    window.clearInterval(this.ticker)
    if (available) this.ticker = window.setInterval(() => this.renderNow(), 500)
    if (!available) { this.chosen = undefined; this.resetShuffle(); this.matureShuffle = false; this.continuousShuffle = true; this.playEpoch++; this.advanceNavigation(); this.tabletTried = false; this.rowsCache = undefined; this.models?.close(); this.renderNow(); this.close(); this.catalog = []; this.loading = undefined; this.view = undefined; this.maturity.bind(); this.recent = new RecentMedia(undefined, 'none'); this.clearThumbs() }
  }

  get visible() { return !this.root.hidden }

  async open() {
    if (this.launcher.disabled) return
    this.root.hidden = false
    this.launcher.setAttribute('aria-expanded', 'true')
    this.renderNow()
    if (!this.catalog.length) await this.loadLibraries()
    else this.render()
    this.search.focus({ preventScroll: true })
  }

  close() {
    this.root.hidden = true
    this.launcher.setAttribute('aria-expanded', 'false')
  }

  private advanceNavigation() {
    this.folderLoad?.abort()
    return ++this.epoch
  }

  private async get(path: string, signal?: AbortSignal) {
    const access = this.panel.catalogAccess()
    if (!access) throw Error('No session')
    const res = await fetch(access.origin + path, { headers: { Authorization: 'Bearer ' + access.bearer },
      credentials: 'omit', cache: 'no-store', redirect: 'error',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000) })
    if (res.status === 409) throw Object.assign(Error('changed'), { changed: true })
    if (res.status === 503 && (await res.json().catch(() => ({}))).error === 'indexing') throw Object.assign(Error('indexing'), { indexing: true })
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
    const epoch = this.advanceNavigation()
    this.say('Opening your libraries…')
    try {
      const data = await this.get('/media/libraries')
      if (epoch !== this.epoch) return
      if (Number.isSafeInteger(data.actorId)) this.recent = new RecentMedia(window.localStorage, String(data.actorId))
      this.catalog = (Array.isArray(data.libraries) ? data.libraries : []).filter((row: Library) =>
        row && slug.test(row.id) && typeof row.label === 'string' && Array.isArray(row.kinds) &&
        row.kinds.some(kind => kind === 'image' || kind === 'video' || kind === 'audio' || kind === 'model'))
        .map((row: Library) => ({ id: row.id, label: row.label, kinds: row.kinds,
          layout: row.layout === 'films' || row.layout === 'series' ? row.layout : 'files', posters: row.posters === true }))
      this.maturity.learn(this.panel.catalogAccess()?.origin, data.actorId, data.libraries)
      this.renderNow()
      if (!this.libraries.length) { this.renderRail(); this.renderEmpty('No movie, television, music or photo libraries are shared with you yet.'); return }
      const recent = this.recentRows()
      if (recent.length) { this.view = { recent: true }; this.render() }
      else await this.openLibrary(this.libraries[0]!)
    } catch { if (epoch === this.epoch) this.renderEmpty('Media libraries are unavailable. Check the room service media setup.') }
  }

  private async openLibrary(library: Library) {
    if (!this.maturity.allows(library.id)) return
    const epoch = this.advanceNavigation()
    this.view = { library, trail: [], folders: [], items: [], query: '' }
    this.search.value = ''
    this.render(); this.say('Loading ' + library.label + '…')
    try {
      const data = await this.get('/media/libraries/' + library.id + '/folders?parentId=root&limit=1')
      if (epoch !== this.epoch) return
      const top = Array.isArray(data.folders) ? data.folders[0] : undefined
      if (!top || !opaque.test(top.id)) throw Error('Invalid catalog')
      await this.openFolder(library, [{ id: top.id, name: library.label }], epoch)
    } catch (error) { if (epoch === this.epoch) this.failed(error) }
  }

  private async openFolder(library: Library, trail: Crumb[], epoch = this.advanceNavigation()) {
    if (!this.maturity.allows(library.id)) return
    const folder = trail[trail.length - 1]!
    const controller = new AbortController()
    this.folderLoad?.abort()
    this.folderLoad = controller
    this.say('Loading ' + folder.name + '…')
    try {
      const folders: Folder[] = [], items: Item[] = []
      // Inside a film genre, show the films themselves rather than one folder per film.
      const flat = library.layout === 'films' && trail.length > 1
      const limit = flat ? MAX_FILMS : MAX_ENTRIES
      let revision: string | undefined
      let folderOffset: number | null = 0, itemOffset: number | null = 0
      let first = true
      const page = (kind: 'folders' | 'items', offset: number): Promise<FolderBatch> => {
        const params = new URLSearchParams({ offset: String(offset), limit: String(PAGE) })
        if (kind === 'folders') params.set('parentId', folder.id)
        else { params.set('folderId', folder.id); params.set('recursive', String(flat)) }
        if (revision) params.set('revision', revision)
        return this.get('/media/libraries/' + library.id + '/' + kind + '?' + params, controller.signal)
      }
      const next = (data: FolderBatch, offset: number) =>
        typeof data.nextOffset === 'number' && Number.isSafeInteger(data.nextOffset) && data.nextOffset > offset ? data.nextOffset : null
      while (folderOffset !== null || itemOffset !== null) {
        const [folderPage, itemPage]: [FolderBatch | undefined, FolderBatch | undefined] = await Promise.all([
          folderOffset === null ? undefined : page('folders', folderOffset),
          itemOffset === null ? undefined : page('items', itemOffset),
        ])
        if (epoch !== this.epoch || controller.signal.aborted) return
        for (const data of [folderPage, itemPage]) if (data) {
          if (!opaque.test(data.revision)) throw Error('Invalid catalog')
          if (revision && revision !== data.revision) throw Object.assign(Error('changed'), { changed: true })
          revision = data.revision
        }
        if (folderPage && folderOffset !== null) {
          for (const row of Array.isArray(folderPage.folders) ? folderPage.folders : [])
            if (row && opaque.test(row.id) && typeof row.name === 'string' && !(flat && row.poster === true))
              folders.push({ id: row.id, name: row.name, parentId: row.parentId ?? null, poster: row.poster === true })
          folderOffset = folders.length < MAX_ENTRIES ? next(folderPage, folderOffset) : null
        }
        if (itemPage && itemOffset !== null) {
          for (const row of Array.isArray(itemPage.items) ? itemPage.items : []) this.accept(row, items)
          itemOffset = items.length < limit ? next(itemPage, itemOffset) : null
        }
        // Display the first results immediately; batch the remaining bounded
        // pages into a final update, avoiding repeated texture/DOM churn.
        if (first || (folderOffset === null && itemOffset === null)) {
          const orderedFolders = [...folders].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
          const order = (item: Item) => item.kind === 'video' ? videoTitle(item.name, item.video).title.replace(/^(the|a|an)\s+/i, '') : item.name
          const orderedItems = [...items].sort((a, b) => order(a).localeCompare(order(b), undefined, { numeric: true, sensitivity: 'base' }) || a.name.localeCompare(b.name))
          const previous = this.view, scroll = this.grid.scrollTop
          this.view = { library, trail, folders: orderedFolders, items: orderedItems, query: '', revision }
          if (!first) for (const pager of [this.tabletPager, this.wallPager]) if (pager.view === previous) pager.view = this.view
          this.render()
          if (!first) this.grid.scrollTop = scroll
          if (folderOffset !== null || itemOffset !== null) this.say('Showing first results · loading more…')
          first = false
        }
      }
    } catch (error) {
      if (epoch === this.epoch && !controller.signal.aborted) this.failed(error)
    } finally {
      if (this.folderLoad === controller) this.folderLoad = undefined
      controller.abort()
    }
  }

  private async runSearch() {
    const query = this.search.value.trim().slice(0, 120)
    const view = this.view
    const library = view && 'library' in view ? view.library : this.libraries[0]
    if (!library) return
    if (!query) { await this.openLibrary(library); return }
    const epoch = this.advanceNavigation()
    this.say('Searching ' + library.label + '…')
    try {
      const items: Item[] = []
      for (let offset: number | null = 0; offset !== null && items.length < 300;) {
        const params = new URLSearchParams({ query, offset: String(offset), limit: String(PAGE) })
        const data = await this.get('/media/libraries/' + library.id + '/items?' + params)
        if (epoch !== this.epoch) return
        for (const row of Array.isArray(data.items) ? data.items : []) this.accept(row, items)
        offset = Number.isSafeInteger(data.nextOffset) && data.nextOffset > offset ? data.nextOffset : null
      }
      this.view = { library, trail: [{ id: '', name: library.label }, { id: '', name: '“' + query + '”' }], folders: [], items, query }
      this.render()
    } catch (error) { if (epoch === this.epoch) this.failed(error) }
  }

  private accept(row: Item, into: Item[]) {
    if (row && opaque.test(row.id) && typeof row.name === 'string' && (row.kind === 'image' || row.kind === 'video' || row.kind === 'audio' || row.kind === 'model')) {
      const item: Item = { id: row.id, kind: row.kind, name: row.name, folder: row.folder, bytes: row.bytes,
        video: row.kind === 'video' ? cleanVideo(row.video) : undefined, metadata: row.kind === 'audio' ? cleanMusic(row.metadata) : undefined }
      if (item.metadata) this.music.set(row.id, item.metadata)
      into.push(item); this.names.set(row.id, row.name)
      if (item.video) this.videos.set(row.id, item.video)
    }
  }

  private failed(error: unknown) {
    const reason = error as { changed?: boolean; indexing?: boolean }
    this.renderEmpty(reason?.indexing ? 'This library is still being indexed. A big one takes a while the first time; try again in a few minutes.'
      : reason?.changed ? 'The library changed while loading. Choose it again.' : 'That shelf is unavailable right now.')
  }

  private say(text: string) { this.status.textContent = text }

  private render() {
    this.renderRail(); this.renderCrumbs(); this.clearGrid()
    const view = this.view
    if (!view) return
    if ('recent' in view) {
      const rows = this.recentRows()
      if (!rows.length) { this.renderEmpty('Nothing played yet. Pick a film or a photo album to begin.'); return }
      this.say(rows.length + ' recently opened')
      for (const row of rows) this.grid.append(this.recentTile(row))
      return
    }
    const { library, folders, items } = view
    for (const folder of folders) this.grid.append(this.folderTile(library, view.trail, folder))
    const images = items.filter(item => item.kind === 'image').map(item => item.id)
    const tracks = items.filter(item => item.kind === 'audio')
    const models = items.filter(item => item.kind === 'model')
    for (const item of items) if (item.kind !== 'audio') this.grid.append(item.kind === 'video' ? this.videoTile(library.id, item)
      : item.kind === 'model' ? this.modelTile(library.id, item) : this.imageTile(library.id, item, images))
    if (tracks.length) this.grid.append(this.trackList(library.id, tracks))
    const parts = [folders.length && folders.length + (folders.length === 1 ? ' folder' : ' folders'),
      items.filter(i => i.kind === 'video').length && items.filter(i => i.kind === 'video').length + ' videos',
      tracks.length && tracks.length + (tracks.length === 1 ? ' track' : ' tracks'),
      images.length && images.length + ' photos',
      models.length && models.length + (models.length === 1 ? ' 3D model' : ' 3D models')].filter(Boolean)
    if (!parts.length) this.renderEmpty(view.query ? 'No matches for “' + view.query + '”.' : 'This folder is empty.')
    else this.say(parts.join(' · ') + (images.length > 1 ? ' · choose a photo to start a slideshow' : ''))
  }

  // The creator tablet drives this same browser in VR: one row per folder,
  // photo, film, track or 3D model, opened through the same paths as a tile.
  private tabletRows(): SurfaceRow[] {
    const view = this.view
    if (!view) return []
    if (this.rowsCache?.view === view) return this.rowsCache.rows
    const rows = this.buildTabletRows(view)
    this.rowsCache = { view, rows }
    return rows
  }

  private cachedArt(key: string, load: () => Promise<string | undefined>) {
    return Object.assign(async () => this.thumbs.get(key) ?? await load(), { key })
  }

  private buildTabletRows(view: View): SurfaceRow[] {
    const posters = (library: string) => !!this.libraries.find(row => row.id === library)?.posters
    if ('recent' in view) return this.recentRows().map(row => {
      const kind = row.kind as LibraryRow['kind']
      const title = kind === 'audio' ? audioTitle(row.name, this.music.get(row.itemId)) : kind === 'video' ? videoTitle(row.name, this.videos.get(row.itemId)) : displayTitle(row.name, 'image')
      return { label: title.title, detail: kind === 'video' ? 'film' : kind === 'audio' ? 'track' : 'photo', kind, hue: posterHue(row.itemId),
        art: kind === 'video' && posters(row.libraryId) ? this.cachedArt('poster:' + row.itemId, () => this.posterImage(row.libraryId, 'items', row.itemId)) : undefined,
        open: () => void this.play(row.libraryId, row.kind as 'image' | 'video' | 'audio', row.itemId, row.name, [row.itemId]) }
    })
    const { library, trail, folders, items } = view
    const images = items.filter(item => item.kind === 'image').map(item => item.id)
    const tracks = items.filter(item => item.kind === 'audio').map(item => item.id)
    const rows: SurfaceRow[] = folders.map(folder => ({
      label: displayTitle(folder.name, 'video').title, detail: 'folder', kind: 'folder' as const, hue: posterHue(folder.id),
      art: library.posters && folder.poster ? this.cachedArt('poster:' + folder.id, () => this.posterImage(library.id, 'folders', folder.id)) : undefined,
      open: () => void this.openFolder(library, [...trail, { id: folder.id, name: folder.name }]),
    }))
    for (const item of [...items.filter(i => i.kind !== 'audio'), ...items.filter(i => i.kind === 'audio')]) {
      if (item.kind === 'model') {
        const ext = modelExtension(item.name)
        const label = (ext ? item.name.slice(0, -ext.length) : item.name).replace(/[._-]+/g, ' ').trim() || item.name
        rows.push({ label, detail: '3D ' + (ext ?? '').slice(1).toUpperCase(), kind: 'model', hue: posterHue(item.id),
          art: this.cachedArt('model:' + item.id, () => this.modelArt(library.id, item)),
          open: () => void this.showModel(library.id, item, label),
          select: () => this.chooseModel(library.id, item, label, trail.slice(1).map(crumb => crumb.name).join(' / ')) })
      } else {
        const title = item.kind === 'video' ? videoTitle(item.name, item.video) : item.kind === 'audio' ? audioTitle(item.name, item.metadata) : displayTitle(item.name, 'image')
        const resume = item.kind !== 'image' && resumePoint(this.recent.get(library.id, item.id)) > 0
        rows.push({ label: title.title, detail: (item.kind === 'video' ? 'film' : item.kind === 'audio' ? 'track' : 'photo') + (resume ? ' · resume' : ''),
          kind: item.kind, hue: posterHue(item.id),
          art: item.kind === 'image' ? this.cachedArt(item.id, () => this.thumbnail(library.id, item))
            : item.kind === 'video' && library.posters ? this.cachedArt('poster:' + item.id, () => this.posterImage(library.id, 'items', item.id)) : undefined,
          open: () => void this.play(library.id, item.kind as 'image' | 'video' | 'audio', item.id, item.name, item.kind === 'image' ? images : item.kind === 'audio' ? tracks : [item.id]) })
      }
    }
    return rows
  }

  // The top level of a surface: Recent, then every library shared with you.
  private shelfRows(): SurfaceRow[] {
    const words: Record<string, string> = { video: 'video', audio: 'music', image: 'photos', model: '3D' }
    return [
      { label: 'Recent', detail: 'last opened', kind: 'folder', hue: posterHue('recent'),
        open: () => { this.advanceNavigation(); this.view = { recent: true }; this.render() } },
      ...this.libraries.map(library => ({
        label: library.label, detail: library.kinds.map(kind => words[kind]).filter(Boolean).join(' · '),
        kind: 'folder' as const, hue: posterHue(library.id), open: () => void this.openLibrary(library),
      })),
    ]
  }

  tabletSnapshot(): LibraryTabletState {
    const state = this.surfaceSnapshot(this.tabletPager, LIBRARY_ROWS)
    if (this.chosen && !this.maturity.allows(this.chosen.library)) this.chosen = undefined
    const rows = state.rows.map(({ label, detail, kind, art }) => {
      const key = art?.key
      // Ask for each shown row's picture once; models are drawn one at a time behind the scenes.
      if (art && key && !this.thumbs.has(key) && !this.asked.has(key)) {
        this.asked.add(key)
        void art().catch(() => undefined)
      }
      const picture = key ? this.thumbs.get(key) : undefined
      return picture ? { label, detail, kind, picture } : { label, detail, kind }
    })
    return { ...state, rows, model: this.modelDetail() }
  }

  /** The tablet's details page for the chosen model: its picture, facts and whether it stands in the room now. */
  private modelDetail(): LibraryModelDetail | undefined {
    const chosen = this.chosen
    if (!chosen) return undefined
    const { item } = chosen
    const ext = modelExtension(item.name)
    const open = this.models?.shown
    const shown = open && open.source.item === item.id ? open : undefined
    const key = 'model:' + item.id
    if (!this.thumbs.has(key) && !this.asked.has(key)) {
      this.asked.add(key)
      this.drawing.add(key)
      void this.modelArt(chosen.library, item).catch(() => undefined).finally(() => this.drawing.delete(key))
    }
    const lines = [(ext ?? '').slice(1).toUpperCase() + ' · ' + megabytes(item.bytes)]
    if (chosen.folder) lines.push('In ' + chosen.folder)
    if (shown) lines.push(shown.triangles.toLocaleString('en-US') + ' triangles · ' + shown.size.map(n => n.toFixed(n < 10 ? 2 : 1)).join(' × ') + ' m' +
      (shown.scale !== 1 ? ' (shown at ' + Math.round(shown.scale * 100) + '%)' : ''))
    else if (item.bytes > MAX_MODEL_BYTES) lines.push('Too large to open here')
    const picture = this.thumbs.get(key)
    return { label: chosen.label, lines, picture, drawing: !picture && this.drawing.has(key), shown: !!shown, status: chosen.status }
  }

  private chooseModel(library: string, item: Item, label: string, folder: string) {
    this.chosen = { library, item, label, folder, status: '' }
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
    if (action === 'lib-model-back') { this.chosen = undefined; return }
    if (action === 'lib-model-place') { void this.placeChosen(); return }
    if (action === 'lib-model-remove') {
      const models = this.models, chosen = this.chosen
      if (models && chosen && models.shown?.source.item === chosen.item.id) { models.close(); chosen.status = 'Removed.'; this.renderNow() }
      return
    }
    const remove = /^lib-remove-([0-4])$/.exec(action)
    if (remove) {
      const row = this.recentShown(this.tabletPager) ? this.recentRows()[this.tabletPager.page * LIBRARY_ROWS + Number(remove[1])] : undefined
      if (row) this.forget(row)
      return
    }
    this.surfaceActivate(this.tabletPager, LIBRARY_ROWS, action.startsWith('lib-row-') ? Number(action.slice(8)) : action as PagerAction)
  }

  /** The in-room poster wall: the same browser, `size` tiles a page, with poster art. */
  wallSnapshot(size: number): WallState { return this.surfaceSnapshot(this.wallPager, size) }
  wallActivate(action: PagerAction, size: number) { this.surfaceActivate(this.wallPager, size, action) }

  private surfaceSnapshot(pager: Pager, size: number): WallState {
    const available = !this.launcher.disabled
    if (available && !this.catalog.length && !this.view && !this.tabletTried) { this.tabletTried = true; void this.loadLibraries() }
    if (this.view !== pager.view) { pager.view = this.view; pager.page = 0; pager.shelves = false }
    const shelves = pager.shelves || !this.view
    const rows = !available ? [] : shelves ? this.shelfRows() : this.tabletRows()
    const pages = Math.max(1, Math.ceil(rows.length / size))
    pager.page = Math.min(pager.page, pages - 1)
    const view = this.view
    const trail = !shelves && view && 'library' in view ? view.trail : []
    const model = this.models?.shown
    const transport = this.transportState()
    const playing = !this.now.hidden ? [this.nowTitle.textContent, this.nowDetail.textContent].filter(Boolean).join(' · ') : ''
    return {
      available,
      library: !available ? 'Join a private room' : shelves || !view ? 'Libraries' : 'recent' in view ? 'Recent' : view.library.label,
      path: trail.slice(1).map(crumb => crumb.name).join(' / ') + (pages > 1 ? (trail.length > 1 ? ' · ' : '') + 'page ' + (pager.page + 1) + ' of ' + pages : ''),
      status: this.status.textContent ?? '',
      rows: rows.slice(pager.page * size, (pager.page + 1) * size),
      page: pager.page, pages, up: !shelves && !!view, top: !shelves && !!view && trail.length < 2, libraries: this.libraries.length,
      playing: playing || (model ? '3D · ' + model.source.name : ''),
      transport, shuffle: this.canShuffle(), shuffleMature: this.matureShuffle,
      shuffleMatureAvailable: this.hasMatureShuffle(), shuffleContinuous: this.continuousShuffle,
      removable: available && this.recentShown(pager),
      matureAvailable: this.hasMatureMedia && this.maturity.ready, matureEnabled: this.maturity.enabled,
      pinLocked: this.maturity.locked, pin: this.maturity.view('tablet'),
    }
  }

  private surfaceActivate(pager: Pager, size: number, action: PagerAction) {
    if (this.launcher.disabled) return
    if (typeof action === 'string' && action.startsWith('lib-pin-key-')) { void this.maturity.key('tablet', action.slice(12) as MaturePinKey); return }
    if (action === 'lib-mature') { if (this.hasMatureMedia) this.maturity.toggle('tablet'); return }
    if (action === 'lib-pin') { if (this.hasMatureMedia) this.maturity.manage('tablet'); return }
    const view = this.view
    const shelves = pager.shelves || !view
    if (action === 'lib-library-prev' || action === 'lib-library-next') {
      pager.shelves = false
      const tabs: (Library | 'recent')[] = ['recent', ...this.libraries]
      const at = !view ? 0 : 'recent' in view ? 0 : Math.max(0, tabs.findIndex(tab => tab !== 'recent' && tab.id === view.library.id))
      const next = tabs[(at + (action === 'lib-library-next' ? 1 : tabs.length - 1)) % tabs.length]
      if (next === 'recent') { this.advanceNavigation(); this.view = { recent: true }; this.render() }
      else if (next) void this.openLibrary(next)
    } else if (action === 'lib-up') {
      if (shelves || !view) return
      // Up from a library's top folder, or from Recent, shows the list of libraries.
      if (!('library' in view) || view.trail.length < 2) { pager.shelves = true; pager.page = 0; return }
      if (view.trail.some(crumb => !crumb.id)) void this.openLibrary(view.library)
      else void this.openFolder(view.library, view.trail.slice(0, -1))
    } else if (action === 'lib-page-prev') pager.page = Math.max(0, pager.page - 1)
    else if (action === 'lib-page-next') pager.page++
    else if (action === 'lib-stop') this.stopPlaying()
    else if (action === 'lib-previous') this.transport('previous')
    else if (action === 'lib-toggle') this.transport('toggle')
    else if (action === 'lib-next') this.transport('next')
    else if (action === 'lib-shuffle') void this.shufflePlay()
    else if (action === 'lib-shuffle-source') this.toggleShuffleSource()
    else if (action === 'lib-shuffle-continue') this.toggleShuffleContinue()
    else if (typeof action === 'number') {
      const row = (shelves ? this.shelfRows() : this.tabletRows())[pager.page * size + action]
      if (shelves) pager.shelves = false
      if (pager === this.tabletPager && row?.select) row.select()
      else row?.open()
    }
  }

  /** The in-room jukebox: what music is playing and its transport. */
  jukeboxSnapshot() {
    const available = !this.launcher.disabled
    if (available && !this.catalog.length && !this.view && !this.tabletTried) { this.tabletTried = true; void this.loadLibraries() }
    const now = this.panel.privateNow()
    const playing = now?.kind === 'audio'
    return { available, music: this.libraries.some(row => row.kinds.includes('audio')), playing, running: playing && now.running,
      shuffle: this.canShuffle(),
      title: playing ? this.nowTitle.textContent ?? '' : '', detail: playing ? this.nowDetail.textContent ?? '' : '' }
  }

  jukeboxActivate(action: JukeboxAction) {
    if (this.launcher.disabled) return
    if (action === 'shuffle') { void this.shufflePlay(); return }
    const playing = this.panel.privateNow()?.kind === 'audio'
    if (action === 'browse' || (action === 'toggle' && !playing)) {
      const music = this.libraries.find(row => row.kinds.includes('audio') && !row.kinds.includes('video')) ?? this.libraries.find(row => row.kinds.includes('audio'))
      if (music) void this.openLibrary(music)
    } else if (!playing) return
    else if (action === 'stop') this.stopPlaying()
    else this.transport(action)
  }

  /** Controller shortcuts for whatever is playing privately (X: play/pause, Y: next). */
  quickAction(action: 'toggle' | 'next') {
    if (!this.panel.privateNow()) return false
    this.transport(action)
    return true
  }

  private renderRail() {
    const active = this.view && 'library' in this.view ? this.view.library.id : this.view ? 'recent' : ''
    const tabs = [{ id: 'recent', label: 'Recent' }, ...this.libraries]
    this.rail.replaceChildren(...tabs.map(tab => {
      const button = node('button', 'media-browser__tab' + (tab.id === active ? ' is-active' : ''), tab.label)
      button.type = 'button'
      button.setAttribute('aria-pressed', String(tab.id === active))
      button.addEventListener('click', () => {
        if (tab.id === 'recent') { this.advanceNavigation(); this.view = { recent: true }; this.search.value = ''; this.render() }
        else void this.openLibrary(tab as Library)
      })
      return button
    }))
  }

  private renderCrumbs() {
    const view = this.view
    if (!view || 'recent' in view) { this.crumbs.replaceChildren(node('span', 'media-browser__crumb is-current', 'Recently opened')); return }
    this.crumbs.replaceChildren(...view.trail.map((crumb, index) => {
      const last = index === view.trail.length - 1
      if (last || !crumb.id) return node('span', 'media-browser__crumb' + (last ? ' is-current' : ''), crumb.name)
      const button = node('button', 'media-browser__crumb', crumb.name)
      button.type = 'button'
      button.addEventListener('click', () => void this.openFolder(view.library, view.trail.slice(0, index + 1)))
      return button
    }))
  }

  private renderEmpty(text: string) {
    this.clearGrid()
    this.grid.append(node('p', 'media-browser__empty', text))
    this.say(text)
  }

  private clearGrid() {
    this.observer?.disconnect()
    this.thumbQueue = []
    this.grid.replaceChildren()
    this.grid.scrollTop = 0
  }

  private folderTile(library: Library, trail: Crumb[], folder: Folder) {
    const tile = node('button', 'media-tile media-tile--folder')
    tile.type = 'button'
    const title = displayTitle(folder.name, 'video')
    tile.style.setProperty('--hue', String(posterHue(folder.id)))
    const art = node('span', 'media-tile__art')
    if (library.posters && folder.poster) { tile.classList.add('has-poster'); art.append(this.poster(library.id, 'folders', folder.id)) }
    tile.append(art, node('span', 'media-tile__title', title.title))
    if (title.detail) tile.append(node('span', 'media-tile__detail', title.detail))
    tile.addEventListener('click', () => void this.openFolder(library, [...trail, { id: folder.id, name: folder.name }]))
    return tile
  }

  private videoTile(library: string, item: Pick<Item, 'id' | 'name'> & Partial<Item>, entry = this.recent.get(library, item.id)) {
    const tile = node('button', 'media-tile media-tile--video')
    tile.type = 'button'
    const title = videoTitle(item.name, item.video)
    tile.style.setProperty('--hue', String(posterHue(item.id)))
    const art = node('span', 'media-tile__art')
    art.append(node('span', 'media-tile__marquee', title.title))
    if (this.libraries.find(row => row.id === library)?.posters) art.append(this.poster(library, 'items', item.id))
    tile.append(art, node('span', 'media-tile__title', title.title))
    if (title.detail) tile.append(node('span', 'media-tile__detail', title.detail))
    const progress = progressFraction(entry)
    if (progress > 0 && resumePoint(entry) > 0) {
      const bar = node('span', 'media-tile__progress')
      bar.style.setProperty('--progress', String(progress))
      tile.append(bar)
    }
    tile.title = resumePoint(entry) > 0 ? 'Resume ' + title.title : 'Play ' + title.title
    tile.addEventListener('click', () => void this.play(library, 'video', item.id, item.name, [item.id]))
    return tile
  }

  private imageTile(library: string, item: Pick<Item, 'id' | 'name' | 'bytes'> & Partial<Item>, siblings: string[]) {
    const tile = node('button', 'media-tile media-tile--photo')
    tile.type = 'button'
    const art = node('span', 'media-tile__art')
    const img = node('img', 'media-tile__thumb')
    img.alt = ''
    img.decoding = 'async'
    const cached = this.thumbs.get(item.id)
    if (cached) img.src = cached
    else if (item.bytes && item.bytes <= THUMB_MAX_BYTES && item.kind) {
      (img as HTMLImageElement & { job?: Job }).job = { library, item: { id: item.id, bytes: item.bytes }, img }
      this.observer?.observe(img)
    }
    art.append(img)
    tile.append(art, node('span', 'media-tile__title', displayTitle(item.name, 'image').title))
    tile.addEventListener('click', () => void this.play(library, 'image', item.id, item.name, siblings))
    return tile
  }

  private modelTile(library: string, item: Item) {
    const tile = node('button', 'media-tile media-tile--video')
    tile.type = 'button'
    tile.style.setProperty('--hue', String(posterHue(item.id)))
    const ext = modelExtension(item.name)
    const stem = ext ? item.name.slice(0, -ext.length) : item.name
    const title = stem.replace(/[._-]+/g, ' ').trim() || item.name
    const art = node('span', 'media-tile__art')
    art.append(node('span', 'media-tile__marquee', '3D · ' + title))
    this.watchModelPicture(art, library, item)
    tile.append(art, node('span', 'media-tile__title', title),
      node('span', 'media-tile__detail', (ext ?? '').slice(1).toUpperCase() + ' · ' + (item.bytes / 1024 / 1024).toFixed(item.bytes < 10 * 1024 * 1024 ? 1 : 0) + ' MB'))
    tile.title = 'Show ' + title + ' in the room'
    tile.addEventListener('click', () => void this.showModel(library, item, title))
    return tile
  }

  // A picture of the model on its tile, drawn from the file once it scrolls into view.
  private modelPictures?: IntersectionObserver
  private watchModelPicture(art: HTMLElement, library: string, item: Item) {
    const show = (url: string | undefined) => {
      if (!url || !art.isConnected) return
      const img = node('img', 'media-tile__thumb')
      img.alt = ''; img.decoding = 'async'; img.style.objectFit = 'contain'; img.src = url
      art.replaceChildren(img)
    }
    const kept = this.thumbs.get('model:' + item.id)
    if (kept) { show(kept); return }
    if (!('IntersectionObserver' in window)) return
    this.modelPictures ??= new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        this.modelPictures?.unobserve(entry.target)
        ;(entry.target as HTMLElement & { draw?: () => void }).draw?.()
      }
    }, { root: this.grid, rootMargin: '200px' })
    ;(art as HTMLElement & { draw?: () => void }).draw = () => void this.modelArt(library, item).then(show)
    this.modelPictures.observe(art)
  }

  private async modelArt(library: string, item: Item) {
    const access = this.panel.catalogAccess()
    if (!access || !this.maturity.allows(library)) return
    if (item.picture) {
      const saved = await savedPicture(access, library, item.picture)
      const current = this.panel.catalogAccess()
      if (saved && current?.bearer === access.bearer && this.maturity.allows(library)) return this.remember('model:' + item.id, saved)
    }
    const blob = await modelPicture(access, { library, item: item.id, name: item.name, bytes: item.bytes })
    return blob ? this.remember('model:' + item.id, blob) : undefined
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

  /** A lazily loaded Radarr/Sonarr poster, fetched through the room service with the bearer. */
  private poster(library: string, kind: 'items' | 'folders', id: string) {
    const img = node('img', 'media-tile__thumb media-tile__poster')
    img.alt = ''
    img.decoding = 'async'
    const cached = this.thumbs.get('poster:' + id)
    if (cached) img.src = cached
    else { (img as HTMLImageElement & { job?: Job }).job = { library, item: { id, bytes: 0 }, img, poster: kind }; this.observer?.observe(img) }
    return img
  }

  /** Album or story folder: one numbered row per track; a row plays from there through the rest. */
  private trackList(library: string, tracks: Item[]) {
    const list = node('ol', 'media-tracks')
    const ids = tracks.map(track => track.id)
    tracks.forEach((track, index) => {
      const row = node('li')
      const button = node('button', 'media-track')
      button.type = 'button'
      const title = audioTitle(track.name, track.metadata)
      button.append(node('span', 'media-track__number', String(index + 1)), node('span', 'media-track__title', title.title))
      if (title.detail) button.append(node('span', 'media-track__detail', title.detail))
      const entry = this.recent.get(library, track.id)
      if (resumePoint(entry) > 0) button.append(node('span', 'media-track__resume', 'resume'))
      button.title = 'Play ' + title.title
      button.addEventListener('click', () => void this.play(library, 'audio', track.id, track.name, ids))
      row.append(button)
      list.append(row)
    })
    return list
  }

  private recentShown(pager: Pager) {
    return !pager.shelves && !!this.view && 'recent' in this.view
  }

  private forget(row: RecentEntry) {
    if (!this.recent.remove(row.libraryId, row.itemId)) return
    this.rowsCache = undefined
    if (this.view && 'recent' in this.view) this.render()
  }

  private recentTile(row: RecentEntry) {
    const cell = node('div', 'media-recent')
    const tile = this.recentPlayTile(row)
    const remove = node('button', 'media-recent__remove', '×')
    remove.type = 'button'
    remove.setAttribute('aria-label', 'Remove ' + (tile.querySelector('.media-tile__title')?.textContent ?? 'this') + ' from Recent')
    remove.addEventListener('click', () => this.forget(row))
    cell.append(tile, remove)
    return cell
  }

  private recentPlayTile(row: RecentEntry) {
    if (row.kind === 'audio') {
      const tile = node('button', 'media-tile media-tile--audio')
      tile.type = 'button'
      tile.style.setProperty('--hue', String(posterHue(row.itemId)))
      const title = audioTitle(row.name, this.music.get(row.itemId))
      const art = node('span', 'media-tile__art')
      art.append(node('span', 'media-tile__marquee', '♪ ' + title.title))
      tile.append(art, node('span', 'media-tile__title', title.title))
      tile.addEventListener('click', () => void this.play(row.libraryId, 'audio', row.itemId, row.name, [row.itemId]))
      return tile
    }
    if (row.kind === 'video') return this.videoTile(row.libraryId, { id: row.itemId, name: row.name }, row)
    return this.imageTile(row.libraryId, { id: row.itemId, name: row.name, bytes: 0 }, [row.itemId])
  }

  // Use the provisioner's explicit library IDs, not the current folder,
  // user-editable labels, or an arbitrary catalog that happens to include audio.
  private hasMatureShuffle() { return this.libraries.some(row => row.id === MATURE_MUSIC && row.kinds.includes('audio')) }

  private audioLibrary() {
    const id = this.matureShuffle && this.hasMatureShuffle() ? MATURE_MUSIC : GENERAL_MUSIC
    return this.libraries.find(row => row.id === id && row.kinds.includes('audio'))
  }

  private resetShuffle() { this.shuffledTrack = undefined; this.shuffleHistory = [] }

  private toggleShuffleSource() {
    if (!this.hasMatureShuffle() || this.shuffling) return
    this.matureShuffle = !this.matureShuffle
    this.shuffleHistory = []
    this.renderNow()
  }

  private toggleShuffleContinue() { this.continuousShuffle = !this.continuousShuffle; this.renderNow() }

  private matchesShuffle(now: ReturnType<SharedMediaPanel['privateNow']>) {
    return now?.kind === 'audio' && now.library === this.shuffledTrack?.library && now.item === this.shuffledTrack.item
  }

  private canShuffle() { return !this.shuffling && this.panel.canBrowse() && !!this.audioLibrary() }

  private async shufflePlay() {
    const library = this.audioLibrary()
    if (!library || !this.canShuffle()) return
    const now = this.panel.privateNow()
    const exclude = now?.kind === 'audio' && now.library === library.id ? now.item : undefined
    const epoch = ++this.playEpoch
    this.shuffling = true
    this.renderNow()
    try {
      const path = '/media/libraries/' + library.id + '/items?'
      const params = new URLSearchParams({ kind: 'audio', limit: '1' })
      const first = await this.get(path + params)
      if (epoch !== this.playEpoch || !this.maturity.allows(library.id)) return
      if (!Number.isSafeInteger(first.total) || first.total < 1 || !opaque.test(first.revision))
        { this.say('No tracks to shuffle in this library.'); return }
      params.set('revision', first.revision)
      const at = async (offset: number) => {
        if (!offset) return first.items?.[0]
        params.set('offset', String(offset))
        return (await this.get(path + params)).items?.[0]
      }
      const pick = Math.floor(Math.random() * first.total)
      let raw = await at(pick)
      if (raw?.id === exclude && first.total > 1) {
        const alternate = Math.floor(Math.random() * (first.total - 1))
        raw = await at(alternate < pick ? alternate : alternate + 1)
      }
      if (epoch !== this.playEpoch || !this.panel.canBrowse() || !this.maturity.allows(library.id)) return
      if (raw?.id === exclude) { this.say('No other track in this library.'); return }
      const items: Item[] = []
      if (raw?.kind === 'audio') this.accept(raw, items)
      const chosen = items[0]
      if (!chosen) { this.say('No tracks to shuffle in this library.'); return }
      this.shuffleHistory = [...(this.matchesShuffle(now) && now?.library === library.id ? this.shuffleHistory : []),
        ...(exclude ? [exclude] : [])].slice(-30)
      this.shuffledTrack = { library: library.id, item: chosen.id }
      await this.play(library.id, 'audio', chosen.id, chosen.name, [chosen.id], false, true)
    } catch {
      if (epoch === this.playEpoch) this.say('Could not shuffle these tracks. Try again.')
    } finally { this.shuffling = false; this.renderNow() }
  }

  private stopPlaying() {
    this.resetShuffle()
    this.playEpoch++
    if (this.panel.privateNow()) this.panel.closePrivate()
    else this.models?.close()
    this.renderNow()
  }

  seekFraction(fraction: number) {
    const state = this.transportState()
    if (state?.duration && Number.isFinite(fraction) && fraction >= 0 && fraction <= 1)
      this.panel.seekPrivate(fraction * state.duration)
    this.renderNow()
  }

  private transportState(): TransportState | undefined {
    const now = this.panel.privateNow()
    if (!now) return
    const position = this.panel.privatePosition()
    const timed = now.kind !== 'image' && Number.isFinite(position.duration) && position.duration > 0
    return { kind: now.kind, running: now.running,
      previous: now.kind === 'image' ? now.count > 1 : now.kind === 'audio' ? (this.matchesShuffle(now) ? this.shuffleHistory.length > 0 || position.seconds > 3 : now.index > 0) : timed,
      next: now.kind === 'image' ? now.count > 1 : now.kind === 'audio' ? (this.matchesShuffle(now) ? this.canShuffle() : now.index < now.count - 1) : timed,
      toggle: now.kind !== 'image' || now.count > 1,
      position: timed && Number.isFinite(position.seconds) ? Math.floor(position.seconds) : 0,
      duration: timed ? position.duration : 0 }
  }

  private async play(library: string, kind: 'image' | 'video' | 'audio', item: string, name: string, siblings: string[], resume = true, shuffled = false) {
    if (!this.maturity.allows(library)) return
    if (!shuffled) this.resetShuffle()
    const play = ++this.playEpoch
    if (!this.panel.canBrowse() && !this.panel.privateNow()) { this.say('Leave the shared room session first, then choose again.'); return }
    if (this.panel.privateNow()) this.panel.closePrivate()
    const entry = this.recent.get(library, item)
    this.say(kind === 'image' ? 'Opening photo…' : 'Starting ' + (kind === 'audio' ? audioTitle(name, this.music.get(item)) : displayTitle(name, 'video')).title + '…')
    this.recent.touch({ libraryId: library, itemId: item, kind, name })
    this.pendingLibrary = library
    const opened = await this.panel.openFromBrowser(library, kind, item, siblings, resume && kind !== 'image' ? resumePoint(entry) : 0, name)
    if (play !== this.playEpoch) return
    this.pendingLibrary = undefined
    if (!opened) { this.say(kind === 'audio' ? 'Could not play that track here, or your access changed.' : 'Could not open that one. It may need conversion or your access changed.'); return }
    if (kind !== 'image') this.panel.activate('play')
    this.renderNow()
    // Music keeps the browser open so you can keep choosing; pictures go to the screen.
    if (kind !== 'audio') this.close()
  }

  private transport(action: 'previous' | 'next' | 'toggle') {
    const now = this.panel.privateNow()
    if (!now) return
    if (now.kind === 'image') this.panel.activate(action === 'previous' ? 'slide-previous' : action === 'next' ? 'slide-next' : 'slide-auto')
    else if (now.kind === 'audio' && action !== 'toggle') {
      if (!this.matchesShuffle(now)) void this.panel.stepTrack(action === 'previous' ? -1 : 1)
      else if (action === 'next') void this.shufflePlay()
      else if (!this.shuffling && this.panel.canBrowse()) {
        const previous = this.shuffleHistory.pop()
        if (this.panel.privatePosition().seconds > 3 || !previous) {
          if (previous) this.shuffleHistory.push(previous)
          this.panel.seekPrivate(0)
        } else {
          this.shuffledTrack = { library: now.library, item: previous }
          void this.play(now.library, 'audio', previous, this.names.get(previous) ?? '', [previous], false, true)
        }
      }
    }
    else {
      const video = document.getElementById('shared-media-video') as HTMLVideoElement
      if (action === 'toggle') this.panel.activate(video.paused ? 'play' : 'pause')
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
      this.rowsCache = undefined
      if (!this.maturity.allows(MATURE_MUSIC)) {
        this.matureShuffle = false
        this.resetShuffle()
      }
      const pending = this.pendingLibrary
      const now = this.panel.privateNow()?.library
      if ((pending && !this.maturity.allows(pending)) || (now && !this.maturity.allows(now))) {
        this.pendingLibrary = undefined
        this.playEpoch++
        this.panel.closePrivate()
      }
      if (this.models?.shown && !this.maturity.allows(this.models.shown.source.library)) this.models.close()
      if (this.view && 'library' in this.view && !this.maturity.allows(this.view.library.id)) {
        this.advanceNavigation()
        this.search.value = ''
        this.view = { recent: true }
      }
      this.clearThumbs()
      if (this.view) this.render()
    }
    this.renderNow()
  }

  private renderNow() {
    const now = this.panel.privateNow()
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
    this.shuffleContinue.setAttribute('aria-pressed', String(this.continuousShuffle))
    this.shuffleContinue.textContent = this.continuousShuffle ? 'Auto-next on' : 'Auto-next off'
    this.scrub.hidden = !transport?.duration
    this.scrub.disabled = this.scrub.hidden
    if (transport?.duration && document.activeElement !== this.scrub)
      this.scrub.value = String(1000 * transport.position / transport.duration)
    this.scrub.setAttribute('aria-valuetext', transport?.duration ? timeLabel(transport.position) + ' of ' + timeLabel(transport.duration) : '')
    this.now.hidden = !now && !model
    this.stop.textContent = !now && model ? '← Back to Holodeck' : 'Stop'
    this.stop.toggleAttribute('data-return', !now && !!model)
    if (!now && model) {
      const ext = modelExtension(model.source.name)
      this.nowTitle.textContent = (ext ? model.source.name.slice(0, -ext.length) : model.source.name).replace(/[._-]+/g, ' ').trim()
      this.nowDetail.textContent = '3D · ' + model.triangles.toLocaleString() + ' triangles · ' + (model.scale === 1 ? 'real size' : 'fitted to view')
      this.prev.hidden = this.next.hidden = this.toggle.hidden = this.interval.hidden = this.captions.hidden = true
      return
    }
    this.prev.hidden = this.next.hidden = this.toggle.hidden = false
    if (!now) return
    const name = this.names.get(now.item) ?? this.recent.get(now.library, now.item)?.name ?? ''
    const title = name ? (now.kind === 'video' ? videoTitle(name, this.videos.get(now.item)) : now.kind === 'audio' ? audioTitle(name, this.music.get(now.item)) : displayTitle(name, now.kind))
      : { title: now.kind === 'image' ? 'Photo' : now.kind === 'audio' ? 'Audio' : 'Video', detail: '' }
    this.nowTitle.textContent = title.title
    const video = document.getElementById('shared-media-video') as HTMLVideoElement
    const controls = this.panel.snapshot()
    this.captions.hidden = now.kind !== 'video' || !controls.subtitles
    this.captions.textContent = 'CC: ' + controls.subtitleLabel
    this.captions.setAttribute('aria-pressed', String(controls.subtitleLabel !== 'Off'))
    if (now.kind === 'image') {
      this.nowDetail.textContent = (now.count > 1 ? 'Photo ' + (now.index + 1) + ' of ' + now.count + ' · ' : '') +
        (now.running ? 'slideshow every ' + now.seconds + 's' : 'paused')
      this.toggle.textContent = now.running ? 'Pause' : 'Play'
      this.interval.hidden = false
      this.prev.textContent = '◀ Prev'; this.next.textContent = 'Next ▶'
      this.prev.disabled = this.next.disabled = now.count < 2
    } else {
      const position = this.panel.privatePosition()
      this.nowDetail.textContent = timeLabel(position.seconds) + ' / ' + timeLabel(position.duration) + (title.detail ? ' · ' + title.detail : '') +
        (position.converted ? ' · converted' : '') +
        (this.matchesShuffle(now) ? ' · Shuffle' : now.kind === 'audio' && now.count > 1 ? ' · track ' + (now.index + 1) + ' of ' + now.count : '')
      this.toggle.textContent = video.paused ? 'Play' : 'Pause'
      this.interval.hidden = true
      if (now.kind === 'audio') {
        this.prev.textContent = '⏮ Prev'; this.next.textContent = 'Next ⏭'
        this.prev.disabled = !transport?.previous; this.next.disabled = !transport?.next
      } else {
        this.prev.textContent = '⟲ 15s'; this.next.textContent = '15s ⟳'
        this.prev.disabled = this.next.disabled = false
      }
    }
  }

  // Photo thumbnails: small authorized server-generated JPEGs
  // in the browser, kept as in-memory object URLs for this session only.
  private pump() {
    while (this.thumbActive < 1 && this.thumbQueue.length) {
      const job = this.thumbQueue.shift()!
      const key = (job.poster ? 'poster:' : '') + job.item.id
      if (!job.img.isConnected || this.thumbs.has(key)) { if (this.thumbs.has(key)) job.img.src = this.thumbs.get(key)!; continue }
      this.thumbActive++
      void (job.poster ? this.posterImage(job.library, job.poster, job.item.id) : this.thumbnail(job.library, job.item))
        .then(url => { if (url && job.img.isConnected) job.img.src = url })
        .finally(() => { this.thumbActive--; this.pump() })
    }
  }

  private async posterImage(library: string, kind: 'items' | 'folders', id: string) {
    const access = this.panel.catalogAccess()
    if (!access || !this.maturity.allows(library)) return
    try {
      const res = await fetch(access.origin + '/media/libraries/' + library + '/' + kind + '/' + id + '/poster', {
        headers: { Authorization: 'Bearer ' + access.bearer }, credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000) })
      const type = res.headers.get('Content-Type') ?? ''
      if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return
      return this.remember('poster:' + id, await res.blob())
    } catch { return undefined }
  }

  private remember(key: string, blob: Blob) {
    if (this.thumbs.size >= 400) {
      const [oldest, url] = this.thumbs.entries().next().value as [string, string]
      URL.revokeObjectURL(url); this.thumbs.delete(oldest)
    }
    const url = URL.createObjectURL(blob)
    this.thumbs.set(key, url)
    return url
  }

  private async thumbnail(library: string, item: Pick<Item, 'id' | 'bytes'>) {
    const access = this.panel.catalogAccess()
    if (!access || !this.maturity.allows(library)) return
    try {
      const res = await fetch(access.origin + '/media/libraries/' + library + '/items/' + item.id + '/thumbnail', {
        headers: { Authorization: 'Bearer ' + access.bearer }, credentials: 'omit',
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) })
      if (!res.ok || res.headers.get('Content-Type') !== 'image/jpeg') return
      const blob = await res.blob()
      const current = this.panel.catalogAccess()
      if (!current || current.origin !== access.origin || current.bearer !== access.bearer ||
          !this.maturity.allows(library) || blob.size > 2 * 1024 * 1024) return
      return this.remember(item.id, blob)
    } catch { return undefined }
  }

  private clearThumbs() {
    for (const url of this.thumbs.values()) URL.revokeObjectURL(url)
    this.thumbs.clear(); this.names.clear(); this.videos.clear(); this.music.clear(); this.asked.clear()
  }
}
