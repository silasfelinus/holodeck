// Holodeck Media: a visual library browser over the existing authorized
// catalog (/media/libraries, /folders, /items, /content). Opening an item
// hands it to SharedMediaPanel's private viewing, which owns playback grants,
// renewal, cleanup and the in-room cinema screen. No second pipeline.
import type { SharedMediaPanel } from './sharedMediaPanel'
import { displayTitle, posterHue, progressFraction, RecentMedia, resumePoint } from './mediaLibrary'
import type { RecentEntry } from './mediaLibrary'

type Kind = 'image' | 'video' | 'audio'
type Library = { id: string; label: string; kinds: Kind[] }
type Folder = { id: string; name: string; parentId: string | null }
type Item = { id: string; kind: Kind; name: string; folder: string; bytes: number }
type Crumb = { id: string; name: string }
type View = { library: Library; trail: Crumb[]; folders: Folder[]; items: Item[]; query: string; revision?: string } | { recent: true }

const slug = /^[a-z][a-z0-9-]{0,63}$/
const opaque = /^[0-9a-f]{64}$/
const CHUNK = 4 * 1024 * 1024
const THUMB_MAX_BYTES = 16 * 1024 * 1024
const PAGE = 100
const MAX_ENTRIES = 600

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
  private stop = document.getElementById('media-browser-stop') as HTMLButtonElement
  private libraries: Library[] = []
  private view?: View
  private epoch = 0
  private recent: RecentMedia = new RecentMedia(undefined, 'none')
  private names = new Map<string, string>()
  private thumbs = new Map<string, string>()
  private thumbQueue: { library: string; item: Item; img: HTMLImageElement }[] = []
  private thumbActive = 0
  private observer?: IntersectionObserver
  private ticker?: number

  constructor(panel: SharedMediaPanel) {
    this.panel = panel
    panel.onPrivateProgress((library, item, seconds, duration) => this.recent.progress(library, item, seconds, duration))
    this.launcher.addEventListener('click', () => { if (this.root.hidden) void this.open(); else this.close() })
    document.getElementById('media-browser-close')!.addEventListener('click', () => this.close())
    this.root.addEventListener('keydown', event => { if (event.key === 'Escape') this.close() })
    this.search.addEventListener('keydown', event => { if (event.key === 'Enter') void this.runSearch() })
    this.prev.addEventListener('click', () => this.transport('previous'))
    this.next.addEventListener('click', () => this.transport('next'))
    this.toggle.addEventListener('click', () => this.transport('toggle'))
    this.interval.addEventListener('click', () => this.panel.activate('slide-interval'))
    this.stop.addEventListener('click', () => { this.panel.closePrivate(); this.renderNow() })
    if ('IntersectionObserver' in window) this.observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        const img = entry.target as HTMLImageElement
        this.observer?.unobserve(img)
        const job = (img as HTMLImageElement & { job?: MediaBrowser['thumbQueue'][number] }).job
        if (job) { this.thumbQueue.push(job); this.pump() }
      }
    }, { root: this.grid, rootMargin: '200px' })
    this.setAvailable(false)
  }

  /** Enabled once a private room connection grants catalog access. */
  setAvailable(available: boolean) {
    this.launcher.disabled = !available
    this.launcher.title = available ? 'Browse movies, television and photos' : 'Join a private room to browse media'
    window.clearInterval(this.ticker)
    if (available) this.ticker = window.setInterval(() => this.renderNow(), 500)
    if (!available) { this.renderNow(); this.close(); this.libraries = []; this.view = undefined; this.recent = new RecentMedia(undefined, 'none'); this.clearThumbs() }
  }

  get visible() { return !this.root.hidden }

  async open() {
    if (this.launcher.disabled) return
    this.root.hidden = false
    this.launcher.setAttribute('aria-expanded', 'true')
    this.renderNow()
    if (!this.libraries.length) await this.loadLibraries()
    else this.render()
    this.search.focus({ preventScroll: true })
  }

  close() {
    this.root.hidden = true
    this.launcher.setAttribute('aria-expanded', 'false')
  }

  private async get(path: string) {
    const access = this.panel.catalogAccess()
    if (!access) throw Error('No session')
    const res = await fetch(access.origin + path, { headers: { Authorization: 'Bearer ' + access.bearer },
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) })
    if (res.status === 409) throw Object.assign(Error('changed'), { changed: true })
    if (!res.ok) throw Error('Media unavailable')
    return res.json()
  }

  private async loadLibraries() {
    const epoch = ++this.epoch
    this.say('Opening your libraries…')
    try {
      const data = await this.get('/media/libraries')
      if (epoch !== this.epoch) return
      if (Number.isSafeInteger(data.actorId)) this.recent = new RecentMedia(window.localStorage, String(data.actorId))
      this.libraries = (Array.isArray(data.libraries) ? data.libraries : []).filter((row: Library) =>
        row && slug.test(row.id) && typeof row.label === 'string' && Array.isArray(row.kinds) &&
        row.kinds.some(kind => kind === 'image' || kind === 'video'))
      if (!this.libraries.length) { this.renderRail(); this.renderEmpty('No movie, television or photo libraries are shared with you yet.'); return }
      const recent = this.recent.list()
      if (recent.length) { this.view = { recent: true }; this.render() }
      else await this.openLibrary(this.libraries[0]!)
    } catch { if (epoch === this.epoch) this.renderEmpty('Media libraries are unavailable. Check the room service media setup.') }
  }

  private async openLibrary(library: Library) {
    const epoch = ++this.epoch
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

  private async openFolder(library: Library, trail: Crumb[], epoch = ++this.epoch) {
    const folder = trail[trail.length - 1]!
    this.say('Loading ' + folder.name + '…')
    try {
      const folders: Folder[] = [], items: Item[] = []
      let revision: string | undefined
      for (let offset: number | null = 0; offset !== null && folders.length < MAX_ENTRIES;) {
        const params = new URLSearchParams({ parentId: folder.id, offset: String(offset), limit: String(PAGE) })
        if (revision) params.set('revision', revision)
        const data = await this.get('/media/libraries/' + library.id + '/folders?' + params)
        if (epoch !== this.epoch) return
        if (!opaque.test(data.revision)) throw Error('Invalid catalog')
        revision = data.revision
        for (const row of Array.isArray(data.folders) ? data.folders : [])
          if (row && opaque.test(row.id) && typeof row.name === 'string') folders.push(row)
        offset = Number.isSafeInteger(data.nextOffset) && data.nextOffset > offset ? data.nextOffset : null
      }
      for (let offset: number | null = 0; offset !== null && items.length < MAX_ENTRIES;) {
        const params = new URLSearchParams({ folderId: folder.id, recursive: 'false', offset: String(offset), limit: String(PAGE) })
        if (revision) params.set('revision', revision)
        const data = await this.get('/media/libraries/' + library.id + '/items?' + params)
        if (epoch !== this.epoch) return
        revision = data.revision
        for (const row of Array.isArray(data.items) ? data.items : []) this.accept(row, items)
        offset = Number.isSafeInteger(data.nextOffset) && data.nextOffset > offset ? data.nextOffset : null
      }
      folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
      items.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
      this.view = { library, trail, folders, items, query: '', revision }
      this.render()
    } catch (error) { if (epoch === this.epoch) this.failed(error) }
  }

  private async runSearch() {
    const query = this.search.value.trim().slice(0, 120)
    const view = this.view
    const library = view && 'library' in view ? view.library : this.libraries[0]
    if (!library) return
    if (!query) { await this.openLibrary(library); return }
    const epoch = ++this.epoch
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
    if (row && opaque.test(row.id) && typeof row.name === 'string' && (row.kind === 'image' || row.kind === 'video')) {
      into.push(row); this.names.set(row.id, row.name)
    }
  }

  private failed(error: unknown) {
    this.renderEmpty((error as { changed?: boolean })?.changed ? 'The library changed while loading. Choose it again.' : 'That shelf is unavailable right now.')
  }

  private say(text: string) { this.status.textContent = text }

  private render() {
    this.renderRail(); this.renderCrumbs(); this.clearGrid()
    const view = this.view
    if (!view) return
    if ('recent' in view) {
      const rows = this.recent.list()
      if (!rows.length) { this.renderEmpty('Nothing played yet. Pick a film or a photo album to begin.'); return }
      this.say(rows.length + ' recently opened')
      for (const row of rows) this.grid.append(this.recentTile(row))
      return
    }
    const { library, folders, items } = view
    for (const folder of folders) this.grid.append(this.folderTile(library, view.trail, folder))
    const images = items.filter(item => item.kind === 'image').map(item => item.id)
    for (const item of items) this.grid.append(item.kind === 'video' ? this.videoTile(library.id, item) : this.imageTile(library.id, item, images))
    const parts = [folders.length && folders.length + (folders.length === 1 ? ' folder' : ' folders'),
      items.filter(i => i.kind === 'video').length && items.filter(i => i.kind === 'video').length + ' videos',
      images.length && images.length + ' photos'].filter(Boolean)
    if (!parts.length) this.renderEmpty(view.query ? 'No matches for “' + view.query + '”.' : 'This folder is empty.')
    else this.say(parts.join(' · ') + (images.length > 1 ? ' · choose a photo to start a slideshow' : ''))
  }

  private renderRail() {
    const active = this.view && 'library' in this.view ? this.view.library.id : this.view ? 'recent' : ''
    const tabs = [{ id: 'recent', label: 'Recent' }, ...this.libraries]
    this.rail.replaceChildren(...tabs.map(tab => {
      const button = node('button', 'media-browser__tab' + (tab.id === active ? ' is-active' : ''), tab.label)
      button.type = 'button'
      button.setAttribute('aria-pressed', String(tab.id === active))
      button.addEventListener('click', () => {
        if (tab.id === 'recent') { this.epoch++; this.view = { recent: true }; this.search.value = ''; this.render() }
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
    tile.append(node('span', 'media-tile__art'), node('span', 'media-tile__title', title.title))
    if (title.detail) tile.append(node('span', 'media-tile__detail', title.detail))
    tile.addEventListener('click', () => void this.openFolder(library, [...trail, { id: folder.id, name: folder.name }]))
    return tile
  }

  private videoTile(library: string, item: Pick<Item, 'id' | 'name'>, entry = this.recent.get(library, item.id)) {
    const tile = node('button', 'media-tile media-tile--video')
    tile.type = 'button'
    const title = displayTitle(item.name, 'video')
    tile.style.setProperty('--hue', String(posterHue(item.id)))
    const art = node('span', 'media-tile__art')
    art.append(node('span', 'media-tile__marquee', title.title))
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
      (img as HTMLImageElement & { job?: unknown }).job = { library, item: item as Item, img }
      this.observer?.observe(img)
    }
    art.append(img)
    tile.append(art, node('span', 'media-tile__title', displayTitle(item.name, 'image').title))
    tile.addEventListener('click', () => void this.play(library, 'image', item.id, item.name, siblings))
    return tile
  }

  private recentTile(row: RecentEntry) {
    if (row.kind === 'video') return this.videoTile(row.libraryId, { id: row.itemId, name: row.name }, row)
    return this.imageTile(row.libraryId, { id: row.itemId, name: row.name, bytes: 0 }, [row.itemId])
  }

  private async play(library: string, kind: 'image' | 'video', item: string, name: string, siblings: string[]) {
    if (!this.panel.canBrowse()) { this.say('Leave the shared room session first, then choose again.'); return }
    const entry = this.recent.get(library, item)
    this.say(kind === 'video' ? 'Starting ' + displayTitle(name, 'video').title + '…' : 'Opening photo…')
    this.recent.touch({ libraryId: library, itemId: item, kind, name })
    const opened = await this.panel.openFromBrowser(library, kind, item, siblings, kind === 'video' ? resumePoint(entry) : 0)
    if (!opened) { this.say('Could not open that one. It may need conversion or your access changed.'); return }
    if (kind === 'video') this.panel.activate('play')
    this.renderNow()
    this.close()
  }

  private transport(action: 'previous' | 'next' | 'toggle') {
    const now = this.panel.privateNow()
    if (!now) return
    if (now.kind === 'image') this.panel.activate(action === 'previous' ? 'slide-previous' : action === 'next' ? 'slide-next' : 'slide-auto')
    else {
      const video = document.getElementById('shared-media-video') as HTMLVideoElement
      if (action === 'toggle') this.panel.activate(video.paused ? 'play' : 'pause')
      else this.panel.activate(action === 'previous' ? 'host-back' : 'host-forward')
    }
    this.renderNow()
  }

  private renderNow() {
    const now = this.panel.privateNow()
    this.now.hidden = !now
    if (!now) return
    const name = this.names.get(now.item) ?? this.recent.get(now.library, now.item)?.name ?? ''
    const title = name ? displayTitle(name, now.kind) : { title: now.kind === 'image' ? 'Photo' : 'Video', detail: '' }
    this.nowTitle.textContent = title.title
    const video = document.getElementById('shared-media-video') as HTMLVideoElement
    if (now.kind === 'image') {
      this.nowDetail.textContent = (now.count > 1 ? 'Photo ' + (now.index + 1) + ' of ' + now.count + ' · ' : '') +
        (now.running ? 'slideshow every ' + now.seconds + 's' : 'paused')
      this.toggle.textContent = now.running ? 'Pause' : 'Play'
      this.interval.hidden = false
      this.prev.textContent = '◀ Prev'; this.next.textContent = 'Next ▶'
      this.prev.disabled = this.next.disabled = now.count < 2
    } else {
      const clock = (s: number) => !Number.isFinite(s) ? '--:--' : Math.floor(s / 3600) > 0
        ? Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0')
        : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
      this.nowDetail.textContent = clock(video.currentTime) + ' / ' + clock(video.duration) + (title.detail ? ' · ' + title.detail : '')
      this.toggle.textContent = video.paused ? 'Play' : 'Pause'
      this.interval.hidden = true
      this.prev.textContent = '⟲ 15s'; this.next.textContent = '15s ⟳'
      this.prev.disabled = this.next.disabled = false
    }
  }

  // Photo thumbnails: bounded authorized range reads, decoded and downscaled
  // in the browser, kept as in-memory object URLs for this session only.
  private pump() {
    while (this.thumbActive < 2 && this.thumbQueue.length) {
      const job = this.thumbQueue.shift()!
      if (!job.img.isConnected || this.thumbs.has(job.item.id)) { if (this.thumbs.has(job.item.id)) job.img.src = this.thumbs.get(job.item.id)!; continue }
      this.thumbActive++
      void this.thumbnail(job.library, job.item).then(url => { if (url && job.img.isConnected) job.img.src = url })
        .finally(() => { this.thumbActive--; this.pump() })
    }
  }

  private async thumbnail(library: string, item: Item) {
    const access = this.panel.catalogAccess()
    if (!access) return
    try {
      const parts: Blob[] = []
      for (let start = 0; start < item.bytes; start += CHUNK) {
        const end = Math.min(item.bytes, start + CHUNK) - 1
        const res = await fetch(access.origin + '/media/libraries/' + library + '/items/' + item.id + '/content', {
          headers: { Authorization: 'Bearer ' + access.bearer, Range: 'bytes=' + start + '-' + end },
          credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) })
        if (res.status !== 206 && res.status !== 200) return
        const type = res.headers.get('Content-Type') ?? ''
        if (!type.startsWith('image/')) return
        parts.push(await res.blob())
        if (res.status === 200) break
      }
      const bitmap = await createImageBitmap(new Blob(parts), { resizeWidth: 360, resizeQuality: 'medium' })
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width; canvas.height = bitmap.height
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
      bitmap.close()
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82))
      if (!blob) return
      if (this.thumbs.size >= 400) {
        const [oldest, url] = this.thumbs.entries().next().value as [string, string]
        URL.revokeObjectURL(url); this.thumbs.delete(oldest)
      }
      const url = URL.createObjectURL(blob)
      this.thumbs.set(item.id, url)
      return url
    } catch { return undefined }
  }

  private clearThumbs() {
    for (const url of this.thumbs.values()) URL.revokeObjectURL(url)
    this.thumbs.clear(); this.names.clear()
  }
}
