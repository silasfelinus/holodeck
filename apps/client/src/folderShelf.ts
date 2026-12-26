// The gallery tablet's wall of posters: folderPicker.ts drawn and pulled like
// the Library beside it, between the page's heading and its buttons. A press
// on a poster opens it, or chooses it when there is nothing further in; its
// corner always chooses it.
import type { FolderPicker } from './folderPicker.ts'
import { LibrarySurface } from './librarySurface.ts'
import type { Rect, SurfaceStyle } from './librarySurface.ts'
import type { SurfaceRow } from './mediaBrowser.ts'
import { drawStrip, drawTile, roundBox, wrapText } from './libraryTileDraw.ts'
import type { Spot } from './tabletInput.ts'

type Ctx = CanvasRenderingContext2D
export type PosterPictures = { readonly arrived: number; get(row: SurfaceRow, width: number, wanted?: () => boolean): ImageBitmap | undefined }
export const FOLDER_VIEW: Rect = { x: 0, y: 82, width: 768, height: 360 }
const STYLE: SurfaceStyle = { aim: { poster: 130, square: 130, wide: 230, home: 230 }, gap: 10, pad: 10, track: 54, tallest: 252, strip: 38, slack: 16 }
/** A front page of one or two categories gives them its room. */
const FEW = { ...STYLE.aim, home: 340 }
const TEXT = 17
const FACE = 'system-ui, sans-serif'
/** The corner of a poster that chooses it. */
export const pickCorner = (tile: Rect): Rect => ({ x: tile.x + tile.width - 56, y: tile.y, width: 56, height: 56 })
const inside = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height

export class FolderShelf {
  readonly surface = new LibrarySurface(FOLDER_VIEW, { ...STYLE })
  readonly #picker: FolderPicker
  readonly #pictures?: PosterPictures
  #lit = -1
  #dirty = true
  #stepped = 0
  #checked = -Infinity
  #arrived = -1
  #drawnAt = -Infinity
  constructor(picker: FolderPicker, pictures?: PosterPictures) { this.#picker = picker; this.#pictures = pictures }

  /** Each frame: glide, and say when the page needs drawing. */
  update(now: number) {
    const seconds = (now - this.#stepped) / 1000
    this.#stepped = now
    if (this.#sync()) this.#dirty = true
    if (this.surface.step(seconds)) this.#dirty = true
    // Pictures that arrived, a few times a second and all together.
    if (now - this.#checked > 200) { this.#checked = now; if (this.#arrived !== this.#pictures?.arrived) this.#dirty = true }
    // Half the headset's rate at most, as the Library: the gallery keeps the rest of its frame time.
    return this.#dirty && now - this.#drawnAt > 24
  }
  #sync() { const source = this.#picker.tiles(); this.surface.style.aim = source.total < 3 ? FEW : STYLE.aim; return this.surface.sync(source) }
  point(x?: number, y?: number) {
    const lit = x === undefined || y === undefined || this.surface.pulling ? -1 : this.surface.hit(x, y)
    if (lit !== this.#lit) { this.#lit = lit; this.#dirty = true }
  }
  press(x: number, y: number, now: number) { this.#sync(); if (inside(FOLDER_VIEW, x, y) && this.surface.grid.total) { this.surface.press(x, y, now); this.#dirty = true } }
  move(x: number, y: number, now: number) { if (this.surface.move(x, y, now)) { this.#lit = -1; this.#dirty = true } }
  wheel(distance: number) { this.surface.wheel(distance); this.#dirty = true }
  stick(tilt: number, seconds: number) { if (this.surface.stick(tilt, seconds)) this.#dirty = true }
  release(_x: number, _y: number, now: number): 'pressed' | null {
    this.#dirty = true
    const pressed = this.surface.release(now), row = pressed && this.surface.source.at(pressed.tile)
    if (!row) return null
    if (row.pick && inside(pickCorner(this.surface.rect(pressed.tile)), pressed.x, pressed.y)) row.pick.toggle(); else row.open()
    return 'pressed'
  }
  cancel() { this.surface.cancel(); this.point() }
  /** What can be pressed here, for a highlight a thumbstick moves: every poster and its corner, a row past what shows. */
  spots(): Spot[] {
    const out: Spot[] = []
    if (!this.surface.grid.total) return out
    const { first, last } = this.surface.near(1)
    for (let index = first; index <= last; index++) out.push({ ...this.surface.rect(index), key: 'tile-' + index })
    return out
  }
  /** What the page shows, for the browser tests: every poster in view, where it is and whether it is chosen. */
  said() {
    const { surface } = this, { first, last } = surface.near()
    return { path: this.#picker.path, message: this.#picker.message?.text ?? '', total: surface.grid.total, tiles: Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => { const row = surface.source.at(first + i), { x, y, width, height } = surface.rect(first + i); return { label: row?.label ?? '', state: row?.pick?.state ?? '', at: [x, y, width, height].map(Math.round) } }) }
  }
  /** Scrolls just far enough that a tile shows whole. */
  reveal({ y, height }: { y: number; height: number }) {
    const above = y - FOLDER_VIEW.y - STYLE.pad, below = y + height + STYLE.pad - FOLDER_VIEW.y - FOLDER_VIEW.height
    if (above < 0 || below > 0) this.wheel(above < 0 ? above : Math.min(above, below))
  }

  draw(ctx: Ctx, live: boolean, now: number) {
    const { surface } = this, pictures = this.#pictures
    this.#dirty = false; this.#drawnAt = now; this.#arrived = pictures?.arrived ?? -1
    this.#sync()
    ctx.save()
    ctx.beginPath(); ctx.rect(FOLDER_VIEW.x, FOLDER_VIEW.y, FOLDER_VIEW.width, FOLDER_VIEW.height); ctx.clip()
    ctx.fillStyle = '#0c1b2a'; ctx.fillRect(FOLDER_VIEW.x, FOLDER_VIEW.y, FOLDER_VIEW.width, FOLDER_VIEW.height)
    const { message } = this.#picker
    if (message) {
      ctx.fillStyle = '#b9d3e2'; ctx.font = '600 25px ' + FACE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      wrapText(ctx, message.text, 620, 3).forEach((line, i) => ctx.fillText(line, 384, FOLDER_VIEW.y + 130 + i * 34))
    } else if (surface.grid.total) {
      const { first, last } = surface.near(), width = surface.grid.tile > 256 ? 420 : 256
      for (let index = first; index <= last; index++) {
        const row = surface.source.at(index), rect = surface.rect(index)
        const picture = row && pictures?.get(row, width, () => { const seen = surface.near(); return index >= seen.first && index <= seen.last && surface.source.at(index)?.key === row.key })
        drawTile(ctx, row, picture, rect, { text: TEXT, radius: 10, lit: index === this.#lit })
        if (row) this.#marks(ctx, row, rect)
      }
      drawStrip(ctx, surface, 15)
      if (surface.jumping && surface.letter) {
        roundBox(ctx, { x: 324, y: 202, width: 120, height: 120 }, 24); ctx.fillStyle = '#0c1b2ae0'; ctx.fill()
        ctx.fillStyle = '#ffd98a'; ctx.font = '800 76px ' + FACE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(surface.letter, 384, 266)
      }
    }
    if (live) {
      roundBox(ctx, { x: 12, y: FOLDER_VIEW.y + FOLDER_VIEW.height - 40, width: 112, height: 30 }, 15); ctx.fillStyle = '#5b1d18e6'; ctx.fill()
      ctx.fillStyle = '#ffb1a8'; ctx.font = '700 18px ' + FACE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('● Mic live', 68, FOLDER_VIEW.y + FOLDER_VIEW.height - 24)
    }
    ctx.restore()
  }
  #marks(ctx: Ctx, row: SurfaceRow, rect: Rect) {
    ctx.textBaseline = 'middle'
    if (row.inside) {
      // There is more further in: a press opens it.
      const words = '▸ ' + row.inside
      ctx.font = '700 15px ' + FACE
      const badge = { x: rect.x + 7, y: rect.y + 10, width: ctx.measureText(words).width + 16, height: 24 }
      roundBox(ctx, badge, 12); ctx.fillStyle = '#0c1b2ad8'; ctx.fill()
      ctx.fillStyle = '#d3ecfe'; ctx.textAlign = 'center'; ctx.fillText(words, badge.x + badge.width / 2, badge.y + 13)
    }
    if (!row.pick) return
    const { state } = row.pick, x = rect.x + rect.width - 24, y = rect.y + 24
    if (state !== 'out') { roundBox(ctx, { x: rect.x + 2, y: rect.y + 2, width: rect.width - 4, height: rect.height - 4 }, 10); ctx.lineWidth = 4; ctx.strokeStyle = state === 'in' ? '#65e6cf' : '#65e6cf80'; ctx.stroke() }
    ctx.beginPath(); ctx.arc(x, y, 18, 0, Math.PI * 2); ctx.fillStyle = state === 'in' ? '#65e6cf' : '#0c1b2ae0'; ctx.fill()
    ctx.lineWidth = 2; ctx.strokeStyle = state === 'out' ? '#ffffffb0' : '#65e6cf'; ctx.stroke()
    ctx.fillStyle = state === 'in' ? '#0c1b2a' : state === 'around' ? '#65e6cf' : '#ffffff'; ctx.font = '700 24px ' + FACE; ctx.textAlign = 'center'
    ctx.fillText(state === 'out' ? '+' : '✓', x, y + 1)
  }
}
