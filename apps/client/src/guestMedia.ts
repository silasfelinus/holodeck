import { nextClassic, parseGuestManifest, type GuestRow } from '../../../packages/media-catalog/guest-media'
import { LIBRARY_ROWS, type LibraryTabletAction, type LibraryTabletState } from './toolkitState'
import type { CinemaFrame } from './cinemaScreen'

const el = <T extends HTMLElement>(id: string) => document.querySelector<T>('#guest-media-' + id)!
const PAGE = 24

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
  private tabletPage = 0
  private tabletShelf = 0
  private loading?: Promise<void>
  private tried = false
  private message = ''
  private privateRoom = false

  constructor(signIn: () => void) {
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
    this.message = 'Opening the guest catalog…'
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
      } catch { this.message = 'The guest catalog is unavailable right now.' }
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
      detail.textContent = row.shelf + ' · ' + (row.play === 'art' ? 'Public art' : row.play === 'classic' ? 'Classic Shuffle' : 'Browse only')
      li.append(title, detail)
      if (row.play === 'art') {
        const open = document.createElement('button')
        open.type = 'button'; open.textContent = 'View art'; open.onclick = () => this.play(row)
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
        if (this.current === row) { this.message = row.title + ' · press Play to start'; this.render() }
      })
    } else { this.art.hidden = false; this.art.alt = row.title; this.art.src = url }
    this.render()
  }
  private stop() {
    this.current = undefined
    this.message = ''
    this.film.pause(); this.film.removeAttribute('src'); this.film.load(); this.film.hidden = true
    this.art.removeAttribute('src'); this.art.hidden = true
    this.rightDetails.hidden = true
    this.render()
  }
  cinemaFrame(): CinemaFrame | undefined {
    if (!this.current || this.privateRoom) return
    if (this.current.play === 'classic' && this.film.readyState >= 2)
      return { source: this.film, width: this.film.videoWidth, height: this.film.videoHeight, fit: 'contain', zoom: 1 }
    if (this.current.play === 'art' && this.art.complete && this.art.naturalWidth)
      return { source: this.art, width: this.art.naturalWidth, height: this.art.naturalHeight, fit: 'contain', zoom: 1 }
  }
  tabletSnapshot(): LibraryTabletState {
    if (!this.tried) void this.load()
    const shelves = this.shelfNames
    const shelf = this.tabletShelf > 0 ? shelves[this.tabletShelf - 1] : undefined
    const rows = this.list(shelf)
    const pages = Math.max(1, Math.ceil(rows.length / LIBRARY_ROWS))
    const movie = this.current?.play === 'classic'
    const duration = movie && Number.isFinite(this.film.duration) ? this.film.duration : 0
    const page = this.tabletPage = Math.min(this.tabletPage, pages - 1)
    return {
      available: true, library: shelf ?? 'Guest catalog', path: pages > 1 ? `Page ${page + 1} of ${pages}` : 'Public shelves',
      status: this.message || 'Browse only · public art and Classic Shuffle can play',
      rows: rows.slice(page * LIBRARY_ROWS, (page + 1) * LIBRARY_ROWS).map(row => ({
        label: row.title, kind: row.kind, detail: row.play === 'art' ? 'View art' : row.play === 'classic' ? 'Shuffle' : 'Browse only',
      })),
      page, pages, up: this.tabletShelf > 0, top: true, libraries: shelves.length, playing: this.current?.title ?? '',
      transport: movie ? { kind: 'video', running: !this.film.paused, previous: !!duration, next: !!duration, toggle: true,
        position: Math.floor(this.film.currentTime), duration } : undefined,
      shuffle: this.entries.some(row => row.play === 'classic'), shuffleLabel: 'Classic Shuffle',
    }
  }
  tabletActivate(action: LibraryTabletAction) {
    const shelves = this.shelfNames
    if (action === 'lib-library-prev' || action === 'lib-library-next') {
      this.tabletShelf = (this.tabletShelf + (action === 'lib-library-prev' ? shelves.length : 1)) % (shelves.length + 1); this.tabletPage = 0
    } else if (action === 'lib-up') { this.tabletShelf = this.tabletPage = 0 }
    else if (action === 'lib-page-prev') this.tabletPage = Math.max(0, this.tabletPage - 1)
    else if (action === 'lib-page-next') this.tabletPage++
    else if (action === 'lib-shuffle') this.shuffleClassic()
    else if (action === 'lib-stop') this.stop()
    else if (action === 'lib-toggle' && this.current?.play === 'classic') {
      if (this.film.paused) void this.film.play().catch(() => {})
      else this.film.pause()
    } else if (action === 'lib-previous' || action === 'lib-next') {
      if (this.current?.play === 'classic' && Number.isFinite(this.film.duration))
        this.film.currentTime = Math.max(0, Math.min(this.film.duration, this.film.currentTime + (action === 'lib-next' ? 15 : -15)))
    } else if (action.startsWith('lib-row-')) {
      const row = this.list(this.tabletShelf > 0 ? shelves[this.tabletShelf - 1] : undefined)[this.tabletPage * LIBRARY_ROWS + Number(action.slice(8))]
      if (row?.play === 'art') this.play(row)
    }
  }
  seekFraction(fraction: number) {
    if (this.current?.play === 'classic' && Number.isFinite(this.film.duration) && Number.isFinite(fraction))
      this.film.currentTime = this.film.duration * Math.max(0, Math.min(1, fraction))
  }
}
