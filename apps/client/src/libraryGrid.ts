// Where every tile of a long picture grid goes, and how it scrolls. Pure, and
// shared by the page, the tablet and the wall, so thousands of tiles cost only
// the ones in view.
export type TileShape = 'poster' | 'square' | 'wide'
/** Picture height over width. */
export const SHAPE_RATIO: Record<TileShape, number> = { poster: 1.5, square: 1, wide: 9 / 16 }
export type Grid = { columns: number; rows: number; total: number; tile: number; art: number; row: number; gap: number; pad: number; height: number }

/** `aim` is the tile width to aim for; tiles stretch so a row always fills the width. */
export function gridFor(total: number, width: number, options: { aim: number; shape: TileShape; caption: number; gap: number; pad: number; least?: number }): Grid {
  const inner = Math.max(1, width - options.pad * 2)
  const columns = Math.max(options.least ?? 1, Math.round((inner + options.gap) / (options.aim + options.gap)), 1)
  const tile = (inner - options.gap * (columns - 1)) / columns
  const art = tile * SHAPE_RATIO[options.shape]
  const row = art + options.caption + options.gap
  const rows = Math.ceil(total / columns)
  return { columns, rows, total, tile, art, row, gap: options.gap, pad: options.pad, height: rows ? rows * row - options.gap + options.pad * 2 : 0 }
}
/** A front page with room to spare gives it to its pictures. */
export function tallGrid(grid: Grid, view: number): Grid {
  if (!grid.rows || grid.height >= view) return grid
  const more = Math.max(0, Math.min((view - grid.height) / grid.rows, grid.tile * .85 - grid.art))
  return { ...grid, art: grid.art + more, row: grid.row + more, height: grid.height + more * grid.rows }
}
/** A short shelf fills the view with larger tiles instead of leaving it empty. */
export function fillGrid(total: number, width: number, view: number, tallest: number, options: Parameters<typeof gridFor>[2]): Grid {
  let best = gridFor(total, width, options)
  for (let columns = best.columns - 1; columns >= 1; columns--) {
    const inner = width - options.pad * 2
    const larger = gridFor(total, width, { ...options, aim: (inner - options.gap * (columns - 1)) / columns, least: 1 })
    if (larger.height > view || larger.art > tallest) break
    best = larger
  }
  return best
}
export function tileAt(grid: Grid, index: number) {
  return { x: grid.pad + index % grid.columns * (grid.tile + grid.gap), y: grid.pad + Math.floor(index / grid.columns) * grid.row }
}
/** First and last tile (inclusive) near a view `height` tall at `scroll`; last < first when there are none. */
export function tilesNear(grid: Grid, scroll: number, height: number, spare = 1) {
  const top = Math.max(0, Math.floor((scroll - grid.pad) / grid.row) - spare)
  const bottom = Math.floor((scroll + height - grid.pad) / grid.row) + spare
  return { first: Math.min(top * grid.columns, grid.total), last: Math.min(grid.total, (bottom + 1) * grid.columns) - 1 }
}
/** The tile under a point of the whole list, or -1 in a gap. */
export function tileUnder(grid: Grid, x: number, y: number) {
  const column = Math.floor((x - grid.pad) / (grid.tile + grid.gap)), row = Math.floor((y - grid.pad) / grid.row)
  if (column < 0 || column >= grid.columns || row < 0) return -1
  if (x - grid.pad - column * (grid.tile + grid.gap) >= grid.tile || y - grid.pad - row * grid.row >= grid.row - grid.gap) return -1
  const index = row * grid.columns + column
  return index < grid.total ? index : -1
}

/** A scroll position with weight: it follows a push, glides after a flick and stops at the ends. */
export class Scroll {
  at = 0
  speed = 0
  limit = 0
  #target?: number
  /** Keep the end in range when the list or the view changes size. */
  fit(content: number, view: number) { this.limit = Math.max(0, content - view); this.at = Math.min(this.at, this.limit) }
  /** Move with the hand: `distance` in list units. */
  drag(distance: number) { this.#target = undefined; this.at = Math.min(this.limit, Math.max(0, this.at + distance)) }
  /** Let go at this speed (units per second). */
  flick(speed: number) { this.#target = undefined; this.speed = Math.max(-12_000, Math.min(12_000, speed)) }
  jump(to: number) { this.speed = 0; this.#target = Math.min(this.limit, Math.max(0, to)) }
  reset() { this.at = 0; this.speed = 0; this.#target = undefined }
  /** Advance by `seconds`; true while still moving. */
  step(seconds: number) {
    const dt = Math.min(0.1, Math.max(0, seconds))
    if (this.#target !== undefined) {
      const left = this.#target - this.at
      if (Math.abs(left) < 1) { this.at = this.#target; this.#target = undefined; return true }
      this.at += left * (1 - Math.exp(-14 * dt))
      return true
    }
    if (Math.abs(this.speed) < 8) { this.speed = 0; return false }
    const next = this.at + this.speed * dt
    this.at = Math.min(this.limit, Math.max(0, next))
    this.speed = this.at === next ? this.speed * Math.exp(-3.2 * dt) : 0
    return true
  }
}
