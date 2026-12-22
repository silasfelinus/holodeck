// Where an open comic stands and what its foot bar holds. Pure: no Babylon.

/** The page, in metres: tall enough to read lettering from where you stand, and a spread no wider than your view. */
export const COMIC = { distance: 1.75, tall: 1.75, wide: 2.7, foot: .15, gap: .03, clear: .12, leftBehind: 3.2 }
/** The largest picture kept for a page, in pixels: about what a Quest shows at that distance. */
export const PAGE_PIXELS = 2048
export const FOOT = { width: 1400, height: 128 }

export function pageMetres(width: number, height: number) {
  const scale = Math.min(COMIC.tall / height, COMIC.wide / width)
  return { width: width * scale, height: height * scale }
}
export function pagePixels(width: number, height: number) {
  const scale = Math.min(1, PAGE_PIXELS / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** Upright and straight ahead of the reader, its middle a little under their eyes, never into the floor. */
export function comicPose(head: readonly [number, number, number], ahead: readonly [number, number], floor: number) {
  const length = Math.hypot(ahead[0], ahead[1])
  const x = length > 1e-3 ? ahead[0] / length : 0, z = length > 1e-3 ? ahead[1] / length : 1
  const least = floor + COMIC.clear + COMIC.foot + COMIC.gap + COMIC.tall / 2
  return { position: [head[0] + x * COMIC.distance, Math.max(head[1] - .1, least), head[2] + z * COMIC.distance] as [number, number, number], yaw: Math.atan2(x, z) }
}

export type ComicAction = 'previous' | 'next' | 'close'
/** The right half of a page turns on, the left half turns back. */
export const pageSide = (u: number): ComicAction => u < .5 ? 'previous' : 'next'
export const FOOT_BUTTONS: Record<ComicAction, { x: number; width: number }> = { previous: { x: 12, width: 190 }, next: { x: 214, width: 190 }, close: { x: 1198, width: 190 } }
/** The foot bar's button under a point across it (0 left to 1 right), or none on its title. */
export function footAction(u: number): ComicAction | undefined {
  const x = u * FOOT.width
  return (Object.keys(FOOT_BUTTONS) as ComicAction[]).find(action => x >= FOOT_BUTTONS[action].x && x <= FOOT_BUTTONS[action].x + FOOT_BUTTONS[action].width)
}

/** One turn for each push of the thumbstick to a side; it has to come back before the next. */
export class PageStick {
  #held = false
  turn(x: number): -1 | 0 | 1 {
    if (Math.abs(x) < .35) this.#held = false
    if (this.#held || Math.abs(x) < .7) return 0
    this.#held = true
    return x < 0 ? -1 : 1
  }
}
