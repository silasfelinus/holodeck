import { nextClassic, parseGuestManifest, type GuestRow } from '../../../packages/media-catalog/guest-media'
import type { LibraryTabletAction, LibraryTabletState } from './toolkitState'
import type { MediaShelves } from './mediaTablet'
import type { SurfaceRow, TileSource } from './mediaBrowser'
import { TileArt } from './libraryTileArt'
import { posterHue } from './mediaLibrary'
import type { CinemaFrame } from './cinemaScreen'

const el = <T extends HTMLElement>(id: string) => document.querySelector<T>('#guest-media-' + id)!
const PAGE = 24
type ModelPreview = { open(id: string, title: string, sha256: string): Promise<boolean>; rotate(): void; close(): void }
const previewButton = (label: string, run: () => void) => {
  const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.onclick = run; return button
}

export class GuestMedia {
  private dialog = document.querySelector<HTMLDialogElement>('#guest-media')!
  private launcher = el<HTMLButtonElement>('open')
  private shelves = el<HTMLSelectElement>('shelves')
  private search = el<HTMLInputElement>('search')
  private grid = el<HTMLUListElement>('grid')
  private status = el('status')
  private film = el<HTMLVideoElement>('film')
  private art = el<HTMLImageElement>('art')
  private shuffle = el<HTMLButtonElement>('shuffle')
  private prev = el<HTMLButtonElement>('prev')
  private next = el<HTMLButtonElement>('next')
  private stopButton = el<HTMLButtonElement>('stop')
  private rightDetails = el<HTMLDetailsElement>('rights')
  private rights = el<HTMLAnchorElement>('source')
  private entries: GuestRow[] = []
  private current?: GuestRow
  private lastClassic?: string
  private page = 0
  private tabletShelf?: string
  private tabletTiles?: { entries: GuestRow[]; shelf?: string; source: TileSource }
  readonly pictures = new TileArt(() => Promise.resolve(undefined))
  private loading?: Promise<void>
  private tried = false
  private message = ''
  private privateRoom = false
  private accountLine = ''
  private preview?: ModelPreview
  private selectedModel?: GuestRow
  private shownModel?: GuestRow
  private modelLoading = false
  private modelEpoch = 0
  private modelPanel = document.createElement('aside')
  private modelTitle = document.createElement('span')
  private modelRights = document.createElement('a')

  constructor(signIn: () => void) {
    this.modelPanel.className = 'guest-local-model'
    this.modelPanel.hidden = true
    this.modelPanel.setAttribute('aria-label', 'Local public 3D preview')
    this.modelTitle.setAttribute('role', 'status')
    this.modelRights.textContent = 'Rights source'
    this.modelRights.target = '_blank'
    this.modelRights.rel = 'noopener noreferrer'
    this.modelPanel.append(this.modelTitle, previewButton('Rotate preview', () => this.preview?.rotate()),
      previewButton('Close preview', () => this.closeModel()), this.modelRights)
    document.body.append(this.modelPanel)
    this.launcher.onclick = () => this.open()
    this.launcher.disabled = false
    el('close').onclick = () => this.dialog.close()
    el('signin').onclick = () => { this.dialog.close(); signIn() }
    this.shelves.onchange = this.search.oninput = () => { this.page = 0; this.render() }
    this.prev.onclick = () => { this.page--; this.render() }
    this.next.onclick = () => { this.page++; this.render() }
    this.stopButton.onclick = () => this.stop()
    this.shuffle.onclick = () => this.shuffleClassic()
    this.film.onended = () => { this.message = 'Film finished. Choose Classic Shuffle for another.'; this.render() }
    this.film.onerror = this.art.onerror = () => {
      if (this.current) { this.stop(); this.message = 'That public edition is not available right now.'; this.render() }
    }
  }

  setModelPreview(preview: ModelPreview) { this.preview = preview }
  get modelOpen() { return !!this.shownModel }
  closeModel() {
    if (!this.selectedModel && !this.shownModel && !this.modelLoading) return
    this.modelEpoch++
    this.modelPanel.hidden = true
    this.modelRights.removeAttribute('href')
    this.preview?.close()
    this.selectedModel = this.shownModel = undefined
    this.modelLoading = false
  }

  private async openModel(row: GuestRow) {
    if (this.privateRoom || row.preview !== 'model' || !row.rights || !row.sha256 || !this.preview || this.modelLoading) return
    this.stop()
    this.selectedModel = row
    const epoch = ++this.modelEpoch
    this.modelLoading = true
    this.message = 'Opening public 3D preview.'
    this.render()
    const ok = await this.preview.open(row.id, row.title, row.sha256).catch(() => false)
    if (epoch !== this.modelEpoch) return
    this.modelLoading = false
    if (ok) {
      this.shownModel = row
      this.modelTitle.textContent = row.title + ' (only you can see it)'
      this.modelRights.href = row.rights
      this.modelPanel.hidden = false
      if (this.dialog.open) this.dialog.close()
      this.message = ''
    } else this.message = 'This public 3D preview is unavailable.'
    this.render()
  }

  setAccount(action: string, line: string) {
    this.accountLine = line
    el('signin').textContent = action
    const account = el('account')
    account.hidden = !line
    account.textContent = line
  }

  setPrivateRoom(joined: boolean) {
    if (this.privateRoom === joined) return
    this.privateRoom = joined
    this.launcher.hidden = joined
    if (joined) { this.stop(); if (this.dialog.open) this.dialog.close() }
  }

  open() {
    if (this.privateRoom) return
    if (!this.dialog.open) this.dialog.showModal()
    void this.load()
  }
  private load() {
    if (this.loading) return this.loading
    this.tried = true
    this.message = 'Opening the guest catalogÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦'
    this.render()
    this.loading = (async () => {
      try {
        const response = await fetch('/guest-media/catalog', { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000) })
        if (!response.ok) throw Error('Unavailable')
        this.entries = parseGuestManifest(await response.json()).entries
        const shelf = this.shelves.value
        this.shelves.replaceChildren(new Option('All shelves', ''), ...this.shelfNames.map(name => new Option(name, name)))
        if (this.shelfNames.includes(shelf)) this.shelves.value = shelf
        this.message = this.entries.length ? '' : 'No public titles have been added yet. Private titles remain available to eligible accounts.'
      } catch { this.entries = []; this.shelves.replaceChildren(new Option('All shelves', '')); this.message = 'The public catalog is unavailable right now.' }
      finally { this.loading = undefined; this.render() }
    })()
    return this.loading
  }
  private get shelfNames() { return [...new Set(this.entries.map(row => row.shelf))] }
  private list(shelf?: string, query = '') {
    return this.entries.filter(row => (!shelf || shelf === row.shelf) && (!query || row.title.toLowerCase().includes(query)))
  }
  private render() {
    const rows = this.list(this.shelves.value, this.search.value.trim().toLowerCase())
    this.page = Math.max(0, Math.min(this.page, Math.ceil(rows.length / PAGE) - 1))
    this.status.textContent = this.message || (rows.length ? rows.length + ' titles' : 'No matches')
    this.shuffle.disabled = !this.entries.some(row => row.play === 'classic')
    this.stopButton.hidden = !this.current
    this.prev.disabled = this.page === 0
    this.next.disabled = (this.page + 1) * PAGE >= rows.length
    this.grid.replaceChildren(...rows.slice(this.page * PAGE, (this.page + 1) * PAGE).map(row => {
      const li = document.createElement('li')
      const title = document.createElement('strong')
      title.textContent = row.title
      const detail = document.createElement('small')
      detail.textContent = row.shelf + ' Ãƒâ€šÃ‚Â· ' + (row.play === 'art' ? 'Public art' : row.play === 'classic' ? 'Classic Shuffle' : row.preview === 'model' ? 'Local 3D preview' : 'Browse only')
      li.append(title, detail)
      if (row.play === 'art') {
        const open = document.createElement('button')
        open.type = 'button'; open.textContent = 'View art'; open.onclick = () => this.play(row)
        li.append(open)
      } else if (row.preview === 'model') {
        const open = previewButton('Preview 3D model', () => void this.openModel(row))
        open.disabled = this.modelLoading
        li.append(open)
      }
      return li
    }))
  }
  private shuffleClassic() {
    const row = nextClassic(this.entries, this.lastClassic)
    if (row) { this.lastClassic = row.id; this.play(row) }
  }
  private play(row: GuestRow) {
    if (!row.play || this.privateRoom) return
    this.stop()
    this.current = row
    this.message = row.title
    const url = '/guest-media/files/' + row.id
    this.rights.href = row.rights!
    this.rightDetails.hidden = false
    if (row.play === 'classic') {
      this.film.hidden = false
      this.film.src = url
      void this.film.play().catch(() => {
        if (this.current === row) { this.message = row.title + ' Ãƒâ€šÃ‚Â· press Play to start'; this.render() }
      })
    } else { this.art.hidden = false; this.art.alt = row.title; this.art.src = url }
    this.render()
  }
  private stop() {
    this.closeModel()
    this.current = undefined
    this.message = ''
    this.film.pause(); this.film.removeAttribute('src'); this.film.load(); this.film.hidden = true
    this.art.removeAttribute('src'); this.art.hidden = true
    this.rightDetails.hidden = true
    this.render()
  }
  /** The selected public item, even while its next frame is not ready. */
  get cinemaShowing(): string | null { return this.current && !this.privateRoom ? 'guest:' + this.current.id : null }
  cinemaFrame(): CinemaFrame | undefined {
    if (!this.current || this.privateRoom) return
    if (this.current.play === 'classic' && this.film.readyState >= 2)
      return { source: this.film, width: this.film.videoWidth, height: this.film.videoHeight, fit: 'contain', zoom: 1 }
    if (this.current.play === 'art' && this.art.complete && this.art.naturalWidth)
      return { source: this.art, width: this.art.naturalWidth, height: this.art.naturalHeight, fit: 'contain', zoom: 1 }
  }
  tabletSnapshot(): LibraryTabletState {
    if (!this.tried) void this.load()
    const model = this.selectedModel
    const movie = this.current?.play === 'classic'
    const duration = movie && Number.isFinite(this.film.duration) ? this.film.duration : 0
    return {
      available: true, library: this.tabletShelf ?? 'Public catalog', path: this.message ? '' : 'Public shelves',
      status: this.message || 'Browse only Ãƒâ€šÃ‚Â· public art and Classic Shuffle can play', notice: this.accountLine || this.message,
      up: this.tabletShelf !== undefined, libraries: this.shelfNames.length, playing: this.current?.title ?? '',
      model: model ? { label: model.title, lines: ['Local preview Ãƒâ€šÃ‚Â· never shared'], drawing: this.modelLoading,
        shown: this.shownModel === model, status: this.message, localPreview: true } : undefined,
      transport: movie ? { kind: 'video', running: !this.film.paused, previous: !!duration, next: !!duration, toggle: true,
        position: Math.floor(this.film.currentTime), duration } : undefined,
    }
  }
  /** The shelves, then what stands on the one that is open. */
  tiles(): TileSource {
    const { entries, tabletShelf: shelf } = this
    if (this.tabletTiles?.entries === entries && this.tabletTiles.shelf === shelf) return this.tabletTiles.source
    const picture = (row: GuestRow | undefined) => row && '/guest-media/files/' + row.id
    const rows: SurfaceRow[] = shelf === undefined && this.shelfNames.length > 1
      ? this.shelfNames.map(name => {
        const own = this.list(name)
        return { key: 'shelf:' + name, label: name, detail: own.length + (own.length === 1 ? ' title' : ' titles'), kind: 'folder', hue: posterHue(name),
          picture: picture(own.find(row => row.play === 'art')), open: () => { this.tabletShelf = name } }
      })
      : this.list(shelf).map(row => ({ key: row.id, label: row.title, detail: row.play === 'art' ? 'View art' : row.play === 'classic' ? 'Classic Shuffle' : row.preview === 'model' ? 'Local 3D preview' : 'Browse only', kind: row.kind, hue: posterHue(row.id),
        picture: row.play === 'art' ? picture(row) : undefined, open: () => { if (row.play === 'art') this.play(row); else if (row.play === 'classic') this.shuffleClassic(); else if (row.preview === 'model') { this.selectedModel = row; this.message = '' } } }))
    const source: TileSource = { key: 'guest:' + (shelf ?? ''), total: rows.length, shape: shelf === undefined ? 'wide' : 'square', layout: shelf === undefined ? 'home' : 'grid',
      letters: [], at: index => rows[index], want: () => {} }
    this.tabletTiles = { entries, shelf, source }
    return source
  }
  tabletActivate(action: LibraryTabletAction) {
    if (action === 'lib-model-back' || action === 'lib-model-remove') this.closeModel()
    else if (action === 'lib-model-place' && this.selectedModel) {
      if (this.shownModel === this.selectedModel) this.preview?.rotate()
      else void this.openModel(this.selectedModel)
    }
    else if (action === 'lib-up') this.tabletShelf = undefined
    else if (action === 'lib-stop') this.stop()
    else if (action === 'lib-toggle' && this.current?.play === 'classic') {
      if (this.film.paused) void this.film.play().catch(() => {})
      else this.film.pause()
    } else if (action === 'lib-previous' || action === 'lib-next') {
      if (this.current?.play === 'classic' && Number.isFinite(this.film.duration))
        this.film.currentTime = Math.max(0, Math.min(this.film.duration, this.film.currentTime + (action === 'lib-next' ? 15 : -15)))
    }
  }
  /** A visitor's library has no shelves of its own kinds. */
  mediaShelves(): MediaShelves { return { shelves: [], shuffle: false } }
  seekFraction(fraction: number) {
    if (this.current?.play === 'classic' && Number.isFinite(this.film.duration) && Number.isFinite(fraction))
      this.film.currentTime = this.film.duration * Math.max(0, Math.min(1, fraction))
  }
}
