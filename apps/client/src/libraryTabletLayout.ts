// The Library page on the tablet: the whole face is the gallery, under one
// slim bar. Texture pixels of the 768 x 512 screen; pure, so the hit areas are
// tested without a headset.
import type { Rect, SurfaceStyle } from './librarySurface.ts'

export const LIBRARY_VIEW: Rect = { x: 0, y: 264, width: 768, height: 248 }
export const LIBRARY_STYLE: SurfaceStyle = { aim: { poster: 130, square: 130, wide: 240, home: 240 }, gap: 12, pad: 12, track: 54, tallest: 206, strip: 40, slack: 16 }
/** Texture widths a picture is decoded at: a poster or square, and a wide or front-page tile. */
export const LIBRARY_PICTURE = { small: 256, large: 420 } as const

export type LibraryBarAction = 'back' | 'menu' | 'screen' | 'return'
/** The bar's buttons. With a model or film open, the way back to Holodeck takes the big screen's place. */
export function libraryBar(returning: boolean, up: boolean): { action: LibraryBarAction; rect: Rect }[] {
  const rows: { action: LibraryBarAction; rect: Rect }[] = returning
    ? [{ action: 'menu', rect: { x: 306, y: 208, width: 150, height: 50 } }, { action: 'return', rect: { x: 464, y: 208, width: 292, height: 50 } }]
    : [{ action: 'screen', rect: { x: 440, y: 208, width: 154, height: 50 } }, { action: 'menu', rect: { x: 602, y: 208, width: 154, height: 50 } }]
  return [{ action: up ? 'back' : 'menu', rect: { x: 12, y: 208, width: 92, height: 50 } }, ...rows.filter(row => up || row.action !== 'menu')]
}
const inside = (rect: Rect, x: number, y: number) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
export function libraryBarAt(x: number, y: number, returning: boolean, up: boolean) {
  return libraryBar(returning, up).find(row => inside(row.rect, x, y))?.action ?? null
}

/** The corner of a Recent tile that takes it off the list. */
export function removeCorner(tile: Rect): Rect { return { x: tile.x + tile.width - 50, y: tile.y, width: 50, height: 50 } }
export function onRemoveCorner(tile: Rect, x: number, y: number) { return inside(removeCorner(tile), x, y) }

/** Beside it on a track's row: into the music queue. */
export function queueCorner(tile: Rect, grid = false): Rect { if (grid) return { x: tile.x + tile.width - 50, y: tile.y + 50, width: 50, height: 50 }; return { x: tile.x + tile.width - 98, y: tile.y, width: 48, height: Math.min(50, tile.height) } }
export function onQueueCorner(tile: Rect, x: number, y: number, grid = false) { return inside(queueCorner(tile, grid), x, y) }
/** The other corner, for the Plex Watchlist. */
export function listCorner(tile: Rect): Rect { return { x: tile.x, y: tile.y, width: 50, height: 50 } }
export function onListCorner(tile: Rect, x: number, y: number) { return inside(listCorner(tile), x, y) }

/** The open audiobook: its cover, what is being read, a line to scrub along, and large buttons under it. */
const BOOK_BUTTON = (index: number): Rect => ({ x: 14 + index * 150, y: 449, width: 140, height: 51 })
const BOOK_SMALL = (x: number, width: number): Rect => ({ x, y: 355, width, height: 40 })
export const LIBRARY_BOOK = { picture: { x: 14, y: 273, width: 118, height: 118 }, text: { x: 151, y: 274, width: 600 },
  line: { x: 14, y: 401, width: 740, height: 28 }, times: 434,
  buttons: [['lib-book-chapter-previous', BOOK_BUTTON(0)], ['lib-previous', BOOK_BUTTON(1)], ['lib-toggle', BOOK_BUTTON(2)], ['lib-next', BOOK_BUTTON(3)], ['lib-book-chapter-next', BOOK_BUTTON(4)],
    ['lib-book-chapters', BOOK_SMALL(150, 140)], ['lib-book-speed', BOOK_SMALL(304, 190)], ['lib-stop', BOOK_SMALL(634, 120)]] } as const
export type LibraryBookPress = typeof LIBRARY_BOOK.buttons[number][0]
/** The button at a point, or how far along the book it is. */
export function libraryBookAt(x: number, y: number): LibraryBookPress | number | null {
  const button = LIBRARY_BOOK.buttons.find(([, rect]) => inside(rect, x, y))
  if (button) return button[0]
  return inside(LIBRARY_BOOK.line, x, y) ? (x - LIBRARY_BOOK.line.x) / LIBRARY_BOOK.line.width : null
}

/** A chosen 3D model: its picture as large as the page allows, what it is, and where to put it. */
export const LIBRARY_MODEL = { picture: { x: 14, y: 276, width: 226, height: 226 }, text: { x: 258, y: 282, width: 496 },
  place: { x: 258, y: 422, width: 238, height: 68 }, remove: { x: 506, y: 422, width: 248, height: 68 },
  /** Over the foot of the picture, only for an animal or character with more than one animation. */
  clip: { x: 14, y: 432, width: 226, height: 68 },
  studio: { x: 561, y: 422, width: 193, height: 68 }, studioPlace: { x: 258, y: 422, width: 184, height: 68 },
  studioRemove: { x: 450, y: 422, width: 103, height: 68 },
  dance: { x: 506, y: 356, width: 248, height: 58 } } as const
export function libraryModelAt(x: number, y: number, clips = false, dance = false, studio = false) {
  if (dance && inside(LIBRARY_MODEL.dance, x, y)) return 'lib-model-dance' as const
  if (clips && inside(LIBRARY_MODEL.clip, x, y)) return 'lib-model-clip' as const
  if (studio && inside(LIBRARY_MODEL.studio, x, y)) return 'lib-model-studio' as const
  return inside(studio ? LIBRARY_MODEL.studioPlace : LIBRARY_MODEL.place, x, y) ? 'lib-model-place' as const
    : inside(studio ? LIBRARY_MODEL.studioRemove : LIBRARY_MODEL.remove, x, y) ? 'lib-model-remove' as const : null
}
