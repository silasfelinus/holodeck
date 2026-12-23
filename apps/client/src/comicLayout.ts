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

/** What a hand that closes on an open comic takes hold of: an outer edge turns the page, anywhere else carries the comic. */
export type ComicHold = 'previous' | 'next' | 'carry'
export const GRAB = {
  /** How much of the page's width, from each outer edge, is an edge to take hold of. */
  edge: .28,
  /** How near a hand has to be to the paper to take it directly, in metres; from further away it takes what it points at. */
  touch: .16, margin: .06,
  /** Pulled this far across the page (of its width), or let go in a quick pull, the page goes over. */
  over: .33, quick: .1, speed: .9,
  /** The nearest and furthest a carried comic goes, and how fast the thumbstick draws it in. */
  near: .5, far: 4, draw: 1.4,
}
export function comicHold(u: number, can: { previous: boolean; next: boolean }): ComicHold {
  if (u >= 1 - GRAB.edge && can.next) return 'next'
  if (u <= GRAB.edge && can.previous) return 'previous'
  return 'carry'
}

/** How round the paper rolls over, in metres. */
export const rollRadius = (width: number) => Math.min(.14, width * .12)
/**
 * Where a point of the page is once the paper has been rolled over from `fold`.
 * Everything is measured in metres from the spine; `lift` is towards the reader.
 */
export function rolled(at: number, fold: number, radius: number) {
  const past = at - fold
  if (past <= 0) return { across: at, lift: 0, facing: 1 }
  const round = Math.PI * radius
  if (past < round) return { across: fold + radius * Math.sin(past / radius), lift: radius * (1 - Math.cos(past / radius)), facing: Math.cos(past / radius) }
  return { across: fold - (past - round), lift: 2 * radius, facing: -1 }
}
/** A page that goes over by itself: how long it takes, and how far past the spine (of its width) it lies once it has faded. */
export const TURN = { seconds: .6, past: .4 }
/** Where its fold is by then: it starts slowly, as paper being picked up does, and gathers speed. */
export function turnFold(width: number, seconds: number) {
  const done = Math.min(1, Math.max(0, seconds / TURN.seconds))
  return done === 1 ? -width * TURN.past : width * (1 - (1 + TURN.past) * (1 - Math.cos(done * Math.PI / 2)))
}
/** The fold that brings the paper taken hold of at `held` under a hand now at `hand`. */
export function foldFor(held: number, hand: number, radius: number) {
  if (hand >= held) return held
  let low = 0, high = held
  for (let i = 0; i < 24; i++) { const middle = (low + high) / 2; if (rolled(held, middle, radius).across < hand) low = middle; else high = middle }
  return (low + high) / 2
}
/** Whether a page let go after a pull of `pulled` (of its width), at `speed` (widths a second), goes over or falls back. */
export const goesOver = (pulled: number, speed: number) => pulled >= GRAB.over && speed > -GRAB.speed || pulled >= GRAB.quick && speed >= GRAB.speed

/**
 * Where a comic stands while a hand carries it: the point taken hold of stays
 * in the hand, the page faces the reader, and it never sinks into the floor.
 * `held` is that point on the page, in metres right of and above its middle.
 */
export function carriedPose(hand: readonly [number, number, number], held: readonly [number, number], head: readonly [number, number, number], floor: number, yaw: number) {
  // Turned about the reader by where the hand is; the page's middle follows from that.
  const place = (turn: number) => [hand[0] - Math.cos(turn) * held[0], hand[2] + Math.sin(turn) * held[0]] as const
  let turn = yaw
  for (let i = 0; i < 4; i++) {
    const [x, z] = place(turn), dx = x - head[0], dz = z - head[2]
    if (Math.hypot(dx, dz) > .2) turn = Math.atan2(dx, dz)
  }
  let [x, z] = place(turn)
  const away = Math.hypot(x - head[0], z - head[2])
  if (away < GRAB.near) { x = head[0] + Math.sin(turn) * GRAB.near; z = head[2] + Math.cos(turn) * GRAB.near }
  const least = floor + COMIC.clear + COMIC.foot + COMIC.gap + COMIC.tall / 2
  return { position: [x, Math.max(hand[1] - held[1], least), z] as [number, number, number], yaw: turn }
}
