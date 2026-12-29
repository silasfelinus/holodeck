// The library on the page: a long gallery of large pictures. Only the tiles
// near the view exist, each one a placeholder until its details and picture
// arrive, so a shelf of thirteen thousand films opens like a shelf of ten.
import { fillGrid, gridFor, tallGrid, tileAt, tilesNear } from './libraryGrid'
import type { Grid, TileShape } from './libraryGrid'
import type { LibraryArt } from './libraryArt'
import type { SurfaceRow, TileSource } from './mediaBrowser'

export function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  if (className) element.className = className
  if (text) element.textContent = text
  return element
}

const AIM: Record<TileShape, number> = { poster: 210, square: 250, wide: 330 }
const CAPTION = 48
const TRACK_ROW = 58
const GLYPH: Record<SurfaceRow['kind'], string> = { folder: '', image: '', video: '▶', audio: '♪', model: '◆', comic: '', book: '' }

type Cell = { element: HTMLElement; row?: SurfaceRow; index: number }

const same = (a: SurfaceRow | undefined, b: SurfaceRow | undefined) => a === b || (!!a && !!b && a.key === b.key && a.label === b.label &&
  a.detail === b.detail && a.art?.key === b.art?.key && a.picture === b.picture && a.progress === b.progress && !!a.read === !!b.read && !!a.favorite === !!b.favorite &&
  a.favorite?.saved === b.favorite?.saved && a.favorite?.busy === b.favorite?.busy && a.resume === b.resume && a.watched === b.watched &&
  a.listed?.saved === b.listed?.saved && a.listed?.busy === b.listed?.busy && a.inside === b.inside && a.pick?.state === b.pick?.state && !a.pick === !b.pick)

export class LibraryPage {
  #cells = new Map<number, Cell>()
  #source?: TileSource
  #grid?: Grid
  #canvas = node('div', 'media-gallery')
  #letters = node('nav', 'media-gallery__letters')
  #scene = node('div', 'media-gallery__scene')
  #pending = 0
  /** A tile under a finger or button is not swapped for its newer self until the press is over, or the press would be lost. */
  #pressed = false
  #scrolls = new Map<string, number>()

  readonly #scroller: HTMLElement
  readonly #art: LibraryArt
  readonly #aim?: { home: number; poster: number }
  /** `aim`: the tile widths to aim for in a narrow column of the page, in place of a whole page's. */
  constructor(scroller: HTMLElement, art: LibraryArt, aim?: { home: number; poster: number }) {
    this.#scroller = scroller; this.#art = art; this.#aim = aim
    this.#letters.setAttribute('aria-label', 'Jump to a letter')
    scroller.addEventListener('scroll', () => {
      if (this.#source) this.#scrolls.set(this.#source.key, scroller.scrollTop)
      this.#soon()
    }, { passive: true })
    scroller.addEventListener('pointerdown', () => { this.#pressed = true })
    for (const over of ['pointerup', 'pointercancel']) window.addEventListener(over, () => {
      if (this.#pressed) setTimeout(() => { this.#pressed = false; this.#soon() })
    }, true)
    // The press has landed: whatever it changes is drawn at once.
    window.addEventListener('click', () => { this.#pressed = false }, true)
    if ('ResizeObserver' in window) new ResizeObserver(() => { this.#grid = undefined; this.#soon() }).observe(scroller)
  }

  clear(message = '') {
    this.#source = undefined; this.#grid = undefined
    this.#drop()
    this.#letters.remove(); this.#scene.remove()
    this.#scroller.replaceChildren(...(message ? [node('p', 'media-browser__empty', message)] : []))
  }

  show(source: TileSource, message?: string) {
    if (message !== undefined) { this.clear(message); return }
    const moved = this.#source?.key !== source.key
    const fresh = moved || this.#source?.layout !== source.layout
    if (fresh) this.#drop()
    this.#source = source
    this.#grid = undefined
    if (this.#canvas.parentElement !== this.#scroller) this.#scroller.replaceChildren(this.#canvas)
    this.#canvas.dataset.layout = source.layout
    this.#draw()
    if (moved) { this.#scroller.scrollTop = this.#scrolls.get(source.key) ?? 0; this.#draw() }
    this.#drawLetters(source)
    this.#drawScene(source)
  }

  // The open category's picture fills the page behind its tiles.
  #drawScene(source: TileSource) {
    const ref = source.scene?.art, url = this.#art.peek(ref)
    if (!ref) { this.#scene.remove(); return }
    if (!url) { void this.#art.load(ref).then(found => { if (found && this.#source === source) this.#drawScene(source) }); return }
    if (this.#scene.dataset.for !== ref.key || !this.#scene.isConnected) {
      this.#scene.dataset.for = ref.key
      this.#scene.style.backgroundImage = 'url("' + url + '")'
      this.#scroller.before(this.#scene)
    }
  }

  #drop() { for (const cell of this.#cells.values()) cell.element.remove(); this.#cells.clear() }
  #soon() { if (!this.#pending) this.#pending = requestAnimationFrame(() => { this.#pending = 0; this.#draw() }) }

  #layout(source: TileSource): Grid {
    const width = this.#scroller.clientWidth, view = this.#scroller.clientHeight
    if (source.layout === 'tracks') return { columns: 1, rows: source.total, total: source.total, tile: width - 32, art: TRACK_ROW - 6, row: TRACK_ROW, gap: 6, pad: 16, height: source.total * TRACK_ROW + 26 }
    if (this.#aim) {
      const home = source.layout === 'home'
      return gridFor(source.total, width, { aim: home ? this.#aim.home : this.#aim.poster, shape: source.shape, caption: home ? 0 : 42, gap: 10, pad: 10, least: 2 })
    }
    // The front page fills the view with a few full-size pictures.
    if (source.layout === 'home') return tallGrid(gridFor(source.total, width, { aim: width < 700 ? 300 : 430, shape: 'wide', caption: 0, gap: 16, pad: 16 }), view)
    const small = width < 600
    // The strip of letters stands beside the tiles, not on them.
    const strip = source.letters.length > 3 ? 26 : 0
    return fillGrid(source.total, width - strip, view, 520, { aim: small ? AIM[source.shape] * .62 : AIM[source.shape], shape: source.shape, caption: CAPTION, gap: small ? 10 : 16, pad: small ? 10 : 16, least: 2 })
  }

  #draw() {
    const source = this.#source
    if (!source || !this.#scroller.clientWidth) return
    const grid = this.#grid ??= this.#layout(source)
    this.#canvas.style.height = grid.height + 'px'
    const { first, last } = tilesNear(grid, this.#scroller.scrollTop, this.#scroller.clientHeight, 2)
    if (last >= first) source.want(first, last)
    for (const [index, cell] of this.#cells) if (index < first || index > last) { cell.element.remove(); this.#cells.delete(index) }
    for (let index = first; index <= last; index++) {
      const row = source.at(index)
      let cell = this.#cells.get(index)
      // A replaced row (its cover or progress changed) is drawn again in place.
      if (!cell || (!this.#pressed && !same(cell.row, row))) {
        const element = row ? source.layout === 'tracks' ? this.#track(row, index) : row.pick || row.inside ? this.#pickCell(row, this.#tile(row, source.layout)) : this.#tile(row, source.layout) : this.#placeholder(source.layout)
        if (cell) {
          const focused = cell.element.contains(document.activeElement)
          const corner = document.activeElement?.classList.contains('media-pick') ? '.media-pick' : document.activeElement?.classList.contains('media-listed') ? '.media-listed' : document.activeElement?.classList.contains('media-favorite') ? '.media-favorite:not(.media-listed)' : ''
          cell.element.replaceWith(element)
          if (focused) (corner ? element.querySelector<HTMLButtonElement>(corner) :
            element.matches('button') ? element : element.querySelector('button'))?.focus({ preventScroll: true })
        } else {
          // Keep reading order the same as the order on screen.
          const after = [...this.#cells.values()].filter(other => other.index > index).sort((a, b) => a.index - b.index)[0]
          this.#canvas.insertBefore(element, after?.element ?? null)
        }
        cell = { element, row, index }
        this.#cells.set(index, cell)
      }
      const { x, y } = tileAt(grid, index)
      cell.element.style.transform = 'translate(' + x + 'px,' + y + 'px)'
      cell.element.style.width = grid.tile + 'px'
      cell.element.style.setProperty('--art', grid.art + 'px')
    }
  }

  #placeholder(layout: TileSource['layout']) {
    const cell = node('div', layout === 'tracks' ? 'media-track is-loading' : 'media-tile is-loading')
    cell.setAttribute('aria-hidden', 'true')
    if (layout !== 'tracks') cell.append(node('span', 'media-tile__art'), node('span', 'media-tile__title'), node('span', 'media-tile__detail'))
    return cell
  }

  #picture(row: SurfaceRow, holder: HTMLElement) {
    if (!row.art && !row.picture) return
    const img = node('img', 'media-tile__thumb')
    img.alt = ''; img.decoding = 'async'
    img.addEventListener('load', () => holder.classList.add('has-picture'))
    const fit = row.kind === 'model' || (row.kind === 'folder' && !!row.art && 'art' in row.art && row.art.art.source === 'model')
    if (fit) img.classList.add('is-whole')
    holder.append(img)
    const url = row.picture ?? this.#art.peek(row.art)
    if (url) { img.src = url; return }
    holder.classList.add('is-loading')
    void this.#art.load(row.art!, () => holder.isConnected).then(found => {
      holder.classList.remove('is-loading')
      if (found && holder.isConnected) img.src = found
    })
  }

  #tile(row: SurfaceRow, layout: TileSource['layout']) {
    const kind = row.category ? 'category' : row.kind === 'image' ? 'photo' : row.kind
    const tile = node('button', 'media-tile media-tile--' + kind + (layout === 'home' ? ' media-tile--large' : ''))
    tile.type = 'button'
    if (row.category) tile.dataset.category = row.category
    tile.style.setProperty('--hue', String(row.hue))
    const art = node('span', 'media-tile__art')
    if (row.kind !== 'image') art.append(node('span', 'media-tile__marquee', [GLYPH[row.kind], row.label].filter(Boolean).join(' ')))
    this.#picture(row, art)
    if (row.resume && row.progress) {
      const bar = node('span', 'media-tile__progress')
      bar.style.setProperty('--progress', String(row.progress))
      art.append(bar)
    }
    if (row.read) art.append(node('span', 'media-tile__read', '✓ Read'))
    if (row.watched) { const tick = node('span', 'media-tile__watched', '✓'); tick.setAttribute('aria-label', 'Watched'); art.append(tick) }
    const words = node('span', 'media-tile__words')
    words.append(node('span', 'media-tile__title', row.label))
    if (row.detail) words.append(node('span', 'media-tile__detail', row.detail))
    tile.append(art, words)
    tile.title = row.kind === 'model' ? 'Show ' + row.label + ' in the room' : row.kind === 'video' || row.kind === 'book' ? (row.resume ? 'Resume ' : 'Play ') + row.label : row.label
    tile.addEventListener('click', () => row.open())
    if (row.convert3d || row.favorite || row.listed || row.queue) return this.#favoriteCell(row, tile)
    if (!row.remove) return tile
    return this.#removable(row, tile)
  }

  /** A folder to play from: its corner chooses it, the rest of it opens it. */
  #pickCell({ label, inside, pick }: SurfaceRow, tile: HTMLElement) {
    const cell = node('div', 'media-recent' + (pick && pick.state !== 'out' ? ' is-picked' : ''))
    cell.append(tile)
    if (inside) { const more = node('span', 'media-inside', '▸ ' + inside); more.setAttribute('aria-hidden', 'true'); tile.querySelector('.media-tile__art')?.append(more) }
    tile.title = inside ? 'Open ' + label : pick?.state === 'in' ? 'Take ' + label + ' away' : 'Choose ' + label
    if (!pick) return cell
    const corner = node('button', 'media-favorite media-pick', pick.state === 'out' ? '+' : '✓')
    corner.type = 'button'
    corner.dataset.state = pick.state
    corner.setAttribute('aria-pressed', String(pick.state === 'in'))
    corner.title = pick.state === 'in' ? 'Take all of ' + label + ' away' : pick.state === 'around' ? label + ' plays with the folder around it' : 'Choose all of ' + label
    corner.setAttribute('aria-label', corner.title)
    corner.addEventListener('click', () => pick.toggle())
    cell.append(corner)
    return cell
  }

  #removable(row: SurfaceRow, tile: HTMLButtonElement) {
    const cell = node('div', 'media-recent' + (tile.matches('.media-track') ? ' media-favorite-track' : ''))
    const remove = node('button', 'media-recent__remove', '×')
    remove.type = 'button'
    remove.setAttribute('aria-label', row.removeLabel ?? 'Remove ' + row.label + ' from Recent')
    remove.addEventListener('click', () => row.remove?.())
    cell.append(tile, remove)
    return cell
  }

  #track(row: SurfaceRow, index: number) {
    const button = node('button', 'media-track')
    button.type = 'button'
    const art = node('span', 'media-track__art')
    this.#picture(row, art)
    button.append(node('span', 'media-track__number', String(row.number ?? index + 1)), art, node('span', 'media-track__title', row.label))
    if (row.detail) button.append(node('span', 'media-track__detail', row.detail))
    if (row.resume) button.append(node('span', 'media-track__resume', 'resume'))
    button.title = 'Play ' + row.label
    button.addEventListener('click', () => row.open())
    return row.favorite || row.queue ? this.#favoriteCell(row, button, true) : row.remove ? this.#removable(row, button) : button
  }

  #favoriteCell(row: SurfaceRow, open: HTMLButtonElement, track = false) {
    const { favorite, listed } = row
    const cell = node('div', 'media-recent' + (track ? ' media-favorite-track' : ''))
    cell.append(open)
    if (row.convert3d) {
      const convert = node('button', 'media-convert', 'Convert to 3D')
      convert.type = 'button'
      convert.setAttribute('aria-label', 'Convert to 3D: ' + row.label)
      convert.addEventListener('click', () => row.convert3d?.())
      cell.append(convert)
    }
    if (row.remove && !favorite) {
      const remove = node('button', 'media-recent__remove', '×')
      remove.type = 'button'; remove.setAttribute('aria-label', row.removeLabel ?? 'Remove ' + row.label + ' from Recent')
      remove.addEventListener('click', () => row.remove?.()); cell.append(remove)
    }
    if (listed) cell.append(this.#listedButton(row.label, listed))
    if (row.queue) {
      const queue = node('button', 'media-favorite media-queue', '+')
      queue.type = 'button'
      queue.title = 'Add ' + row.label + ' to the queue'
      queue.setAttribute('aria-label', queue.title)
      queue.addEventListener('click', () => row.queue?.())
      cell.append(queue)
    }
    if (!favorite) return cell
    const button = node('button', 'media-favorite', favorite.saved ? '★' : '☆')
    button.type = 'button'
    button.setAttribute('aria-pressed', String(favorite.saved))
    button.setAttribute('aria-disabled', String(favorite.busy))
    const label = favorite.saved ? 'Remove ' + row.label + ' from favorites' : 'Add ' + row.label + ' to favorites'
    button.title = label
    button.setAttribute('aria-label', label)
    button.addEventListener('click', () => { if (!favorite.busy) favorite.toggle() })
    cell.append(button)
    return cell
  }

  /** The bookmark in the other corner: on or off the viewer's Plex Watchlist. */
  #listedButton(title: string, listed: NonNullable<SurfaceRow['listed']>) {
    const button = node('button', 'media-favorite media-listed')
    button.type = 'button'
    button.innerHTML = '<svg viewBox="0 0 16 20" width="14" height="18" aria-hidden="true"><path d="M2 1.5h12v17l-6-5-6 5z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="' + (listed.saved ? 'currentColor' : 'none') + '"/></svg>'
    const label = listed.saved ? 'Remove ' + title + ' from your Plex Watchlist' : 'Add ' + title + ' to your Plex Watchlist'
    button.title = label
    button.setAttribute('aria-label', label)
    button.setAttribute('aria-pressed', String(listed.saved))
    button.setAttribute('aria-disabled', String(listed.busy))
    button.addEventListener('click', () => { if (!listed.busy) listed.toggle() })
    return button
  }

  #drawLetters(source: TileSource) {
    if (source.letters.length < 4 || source.layout !== 'grid' || this.#aim) { this.#letters.remove(); return }
    if (this.#letters.dataset.for !== source.key || !this.#letters.isConnected) {
      this.#letters.dataset.for = source.key
      this.#letters.replaceChildren(...source.letters.map(({ label, at }) => {
        const button = node('button', '', label)
        button.type = 'button'
        button.setAttribute('aria-label', label === '#' ? 'Jump to numbers' : 'Jump to ' + label)
        button.addEventListener('click', () => { const grid = this.#grid; if (grid) this.#scroller.scrollTo({ top: Math.max(0, tileAt(grid, at).y - grid.pad) }) })
        return button
      }))
      this.#scroller.after(this.#letters)
    }
  }
}
