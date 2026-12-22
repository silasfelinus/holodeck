// One long picture gallery on a flat surface in the room: where it is
// scrolled to, what is under a pointer, and how it follows a hand. Pure, and
// shared by the tablet and the wall; each draws it in its own way. All
// lengths are the surface's own texture pixels.
import { gridFor, Scroll, tileAt, tilesNear, tileUnder } from './libraryGrid.ts'
import type { Grid, TileShape } from './libraryGrid.ts'
import type { TileSource } from './mediaBrowser.ts'

export type Rect = { x: number; y: number; width: number; height: number }
export type SurfaceStyle = {
  /** The width of a tile to aim for, for each shape and for the front page. */
  aim: Record<TileShape | 'home', number>
  gap: number; pad: number; track: number
  /** The tallest a tile may be. */
  tallest: number
  /** The strip on the right for jumping through a long list. */
  strip: number
  /** How far a point may wander while pressing and still be a press, not a pull. */
  slack: number
}
export type Press = { tile: number; x: number; y: number } | null
const inside = (rect: Rect, x: number, y: number) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
const EMPTY: TileSource = { key: '', total: 0, shape: 'square', layout: 'grid', letters: [], at: () => undefined, want: () => {} }

export class LibrarySurface {
  source: TileSource = EMPTY
  grid: Grid = gridFor(0, 1, { aim: 1, shape: 'square', caption: 0, gap: 0, pad: 0 })
  view: Rect
  readonly scroll = new Scroll()
  readonly style: SurfaceStyle
  #places = new Map<string, number>()
  #wish?: number
  #held?: { x: number; y: number; lastY: number; at: number; speed: number; pulling: boolean; strip: boolean }

  constructor(view: Rect, style: SurfaceStyle) { this.view = view; this.style = style }

  /** Take the browser's present list; true when it is not the one from before. */
  sync(source: TileSource, view = this.view) {
    if (source === this.source && view.y === this.view.y && view.height === this.view.height) return false
    const moved = source.key !== this.source.key
    if (moved) {
      if (this.source.key) {
        this.#places.delete(this.source.key); this.#places.set(this.source.key, this.scroll.at)
        if (this.#places.size > 60) this.#places.delete(this.#places.keys().next().value!)
      }
      this.#held = undefined
      this.scroll.reset()
      // Coming back up lands where you left; the place is kept until the list's length is known.
      this.#wish = this.#places.get(source.key)
    }
    this.source = source; this.view = view
    this.grid = this.#layout()
    this.scroll.fit(this.grid.height, view.height)
    if (this.#wish !== undefined) {
      this.scroll.at = Math.min(this.#wish, this.scroll.limit)
      if (this.scroll.at === this.#wish) this.#wish = undefined
    }
    return true
  }

  #layout(): Grid {
    const { source, style, view } = this
    const width = view.width - style.strip
    if (source.layout === 'tracks') return { columns: 1, rows: source.total, total: source.total, tile: width - style.pad * 2, art: style.track, row: style.track + style.gap, gap: style.gap, pad: style.pad,
      height: source.total ? source.total * (style.track + style.gap) - style.gap + style.pad * 2 : 0 }
    const grid = gridFor(source.total, width, { aim: style.aim[source.layout === 'home' ? 'home' : source.shape], shape: source.shape, caption: 0, gap: style.gap, pad: style.pad, least: 2 })
    // A front page with room to spare gives it to its pictures.
    if (source.layout === 'home' && grid.rows && grid.height < view.height) {
      const more = Math.min((view.height - grid.height) / grid.rows, grid.tile * .85 - grid.art)
      return { ...grid, art: grid.art + more, row: grid.row + more, height: grid.height + more * grid.rows }
    }
    // A short shelf fills the view with larger tiles instead of leaving it empty.
    let best = grid
    for (let columns = grid.columns - 1; columns >= 1 && source.layout === 'grid'; columns--) {
      const inner = width - style.pad * 2
      const larger = gridFor(source.total, width, { aim: (inner - style.gap * (columns - 1)) / columns, shape: source.shape, caption: 0, gap: style.gap, pad: style.pad })
      if (larger.height > view.height || larger.art > style.tallest) break
      best = larger
    }
    return best
  }

  /** Move by `seconds` of glide; true while the picture is changing. */
  step(seconds: number) { return this.#held?.pulling ? false : this.scroll.step(seconds) }

  /** The tiles to draw, first and last; also asks for them and a little further. */
  near(spare = 0) {
    const { first, last } = tilesNear(this.grid, this.scroll.at, this.view.height, spare)
    if (last >= first) this.source.want(first, Math.min(this.grid.total - 1, last + this.grid.columns * 2))
    return { first, last }
  }
  /** A tile's place on the surface now. */
  rect(index: number): Rect {
    const { x, y } = tileAt(this.grid, index)
    return { x: this.view.x + x, y: this.view.y + y - this.scroll.at, width: this.grid.tile, height: this.grid.art }
  }
  hit(x: number, y: number) {
    return inside(this.view, x, y) ? tileUnder(this.grid, x - this.view.x, y - this.view.y + this.scroll.at) : -1
  }

  get strip(): Rect | undefined {
    const { view, style } = this
    return this.scroll.limit > 0 ? { x: view.x + view.width - style.strip, y: view.y, width: style.strip, height: view.height } : undefined
  }
  /** The marker on the strip. */
  get thumb(): Rect | undefined {
    const strip = this.strip
    if (!strip) return undefined
    const height = Math.max(strip.width, strip.height * strip.height / this.grid.height)
    return { ...strip, y: strip.y + (strip.height - height) * this.scroll.at / this.scroll.limit, height }
  }
  /** The letters of a sorted list beside the strip, thinned so they never touch. */
  letters(least: number) {
    const strip = this.strip
    if (!strip) return []
    const shown: { label: string; y: number }[] = []
    for (const { label, at } of this.source.letters) {
      const y = strip.y + least / 2 + (strip.height - least) * Math.min(1, tileAt(this.grid, at).y / this.scroll.limit)
      if (!shown.length || y - shown.at(-1)!.y >= least) shown.push({ label, y })
    }
    return shown
  }
  /** Which letter the top of the view is at. */
  get letter() {
    const top = Math.max(0, Math.round((this.scroll.at) / this.grid.row)) * this.grid.columns
    return this.source.letters.filter(row => row.at <= top).at(-1)?.label ?? ''
  }

  get held() { return !!this.#held }
  get pulling() { return !!this.#held?.pulling }
  /** On the strip now, so a big letter helps. */
  get jumping() { return !!this.#held?.strip }

  press(x: number, y: number, now: number) {
    const strip = this.strip
    const onStrip = !!strip && inside(strip, x, y)
    this.#wish = undefined
    // A press on a gliding list only stops it, as on a phone.
    const gliding = Math.abs(this.scroll.speed) > 60
    this.scroll.flick(0)
    this.#held = { x, y, lastY: y, at: now, speed: 0, pulling: onStrip || gliding, strip: onStrip }
    if (onStrip) this.#jump(y)
  }
  /** Follow the pointer while it is down; true when the list moved. */
  move(x: number, y: number, now: number) {
    const held = this.#held
    if (!held) return false
    if (held.strip) { this.#jump(y); return true }
    if (!held.pulling) {
      if (Math.abs(y - held.y) < this.style.slack) return false
      held.pulling = true
      // Start from here, so the list does not leap by the slack.
      held.lastY = y; held.at = now
      return true
    }
    const distance = held.lastY - y, seconds = Math.max(0.001, (now - held.at) / 1000)
    held.speed += (distance / seconds - held.speed) * Math.min(1, seconds * 18)
    held.lastY = y; held.at = now
    if (distance) this.scroll.drag(distance)
    return distance !== 0
  }
  /** Let go: the tile that was pressed, or null after a pull. */
  release(now: number): Press {
    const held = this.#held
    this.#held = undefined
    if (!held) return null
    if (held.pulling) {
      if (!held.strip && now - held.at < 120) this.scroll.flick(held.speed)
      return null
    }
    const tile = this.hit(held.x, held.y)
    return tile < 0 ? null : { tile, x: held.x, y: held.y }
  }
  cancel() { this.#held = undefined }

  /** A thumbstick held at `tilt` (-1 up, 1 down). True when it scrolled. */
  stick(tilt: number, seconds: number) {
    if (Math.abs(tilt) < 0.2 || !this.scroll.limit) return false
    const push = (Math.abs(tilt) - 0.2) / 0.8
    this.#wish = undefined
    this.scroll.flick(0)
    this.scroll.drag(Math.sign(tilt) * (0.35 + push * push * 2.4) * this.view.height * Math.min(0.1, seconds))
    return true
  }
  /** One notch of a mouse wheel or trackpad. */
  wheel(distance: number) { this.#wish = undefined; this.scroll.flick(0); this.scroll.drag(distance) }

  #jump(y: number) {
    const strip = this.strip
    if (!strip) return
    this.scroll.drag(this.scroll.limit * Math.min(1, Math.max(0, (y - strip.y) / strip.height)) - this.scroll.at)
  }
}
