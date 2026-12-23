// The Library page on the tablet: the whole face is the gallery, under one
// slim bar. Texture pixels of the 768 x 512 screen; pure, so the hit areas are
// tested without a headset.
import type { Rect, SurfaceStyle } from './librarySurface.ts'

export const LIBRARY_VIEW: Rect = { x: 0, y: 66, width: 768, height: 446 }
export const LIBRARY_STYLE: SurfaceStyle = { aim: { poster: 176, square: 236, wide: 340, home: 340 }, gap: 12, pad: 12, track: 54, tallest: 422, strip: 40, slack: 16 }
/** Texture widths a picture is decoded at: a poster or square, and a wide or front-page tile. */
export const LIBRARY_PICTURE = { small: 256, large: 420 } as const

export type LibraryBarAction = 'back' | 'menu' | 'screen' | 'return'
/** The bar's buttons. With a model or film open, the way back to Holodeck takes the big screen's place. */
export function libraryBar(returning: boolean, up: boolean): { action: LibraryBarAction; rect: Rect }[] {
  const rows: { action: LibraryBarAction; rect: Rect }[] = returning
    ? [{ action: 'menu', rect: { x: 306, y: 9, width: 150, height: 50 } }, { action: 'return', rect: { x: 464, y: 9, width: 292, height: 50 } }]
    : [{ action: 'screen', rect: { x: 440, y: 9, width: 154, height: 50 } }, { action: 'menu', rect: { x: 602, y: 9, width: 154, height: 50 } }]
  return up ? [{ action: 'back', rect: { x: 12, y: 9, width: 92, height: 50 } }, ...rows] : rows
}
const inside = (rect: Rect, x: number, y: number) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
export function libraryBarAt(x: number, y: number, returning: boolean, up: boolean) {
  return libraryBar(returning, up).find(row => inside(row.rect, x, y))?.action ?? null
}

/** The corner of a Recent tile that takes it off the list. */
export function removeCorner(tile: Rect): Rect { return { x: tile.x + tile.width - 50, y: tile.y, width: 50, height: 50 } }
export function onRemoveCorner(tile: Rect, x: number, y: number) { return inside(removeCorner(tile), x, y) }

/** The other corner, for the Plex Watchlist. */
export function listCorner(tile: Rect): Rect { return { x: tile.x, y: tile.y, width: 50, height: 50 } }
export function onListCorner(tile: Rect, x: number, y: number) { return inside(listCorner(tile), x, y) }

/** A chosen 3D model: its picture as large as the page allows, what it is, and where to put it. */
export const LIBRARY_MODEL = { picture: { x: 14, y: 76, width: 424, height: 424 }, text: { x: 456, y: 84, width: 298 },
  place: { x: 456, y: 352, width: 298, height: 68 }, remove: { x: 456, y: 432, width: 298, height: 68 } } as const
export function libraryModelAt(x: number, y: number) {
  return inside(LIBRARY_MODEL.place, x, y) ? 'lib-model-place' as const : inside(LIBRARY_MODEL.remove, x, y) ? 'lib-model-remove' as const : null
}
