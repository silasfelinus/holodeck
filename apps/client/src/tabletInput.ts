// What the hands do while the tablet is open (Conductor holodeck/t-154; the owner on
// 2026-12-24: "Let's change movement options if we have a tablet open. Then we should
// be able to navigate the tablet with the hand by using motion controls and buttons").
// The hand that holds it works it with its own stick and trigger, the other hand points
// at it or touches it, and pointed anywhere else that other hand moves you. Pure, so the
// rules are tested without a headset; creatorTablet.ts and main.ts carry them out.
import type { WalkStick } from './xrFit.ts'

export type Side = 'left' | 'right'
export const other = (side: Side): Side => side === 'left' ? 'right' : 'left'
export type Point = { x: number; y: number }
export type Rect = Point & { width: number; height: number }

/** Under this a stick is at rest. */
const REST = 0.2
/** Pushed past this it asks for a step, and below the second figure it may ask again. */
const PUSH = 0.6, EASED = 0.35

/** A hand holds the tablet, points at it (or has a finger at it), or neither. */
export type Reach = 'holds' | 'points' | 'away'
export type Controls = Point & { face: boolean; trigger: boolean }
const NOTHING: Controls = { x: 0, y: 0, face: false, trigger: false }

/**
 * Whose one hand's stick, A or X and trigger are: the tablet's or the room's. A push or a
 * press that began on one side of that line ends there, so a stick held over as the tablet
 * closes never becomes a step, and a walk is not cut short by the tablet passing the ray.
 */
export class HandShare {
  private stick = false
  private face = { down: false, tablet: false }
  private trigger = { down: false, tablet: false }
  /** What is left for the room this frame. */
  yours: Controls = NOTHING
  /** What the tablet gets, and what was pressed just now. */
  tablet: Point & { face: boolean; trigger: boolean } = NOTHING
  get hasStick() { return this.stick }
  step(pad: Controls, reach: Reach) {
    const rests = Math.hypot(pad.x, pad.y) < REST
    if (reach === 'holds') this.stick = true
    else if (rests) this.stick = reach === 'points'
    const button = (was: { down: boolean; tablet: boolean }, down: boolean) => {
      const fresh = down && !was.down
      if (reach === 'holds') was.tablet = true
      else if (fresh || !down) was.tablet = reach === 'points'
      was.down = down
      return fresh && was.tablet
    }
    const face = button(this.face, pad.face), trigger = button(this.trigger, pad.trigger)
    this.tablet = { x: this.stick ? pad.x : 0, y: this.stick ? pad.y : 0, face, trigger }
    this.yours = { x: this.stick ? 0 : pad.x, y: this.stick ? 0 : pad.y, face: pad.face && !this.face.tablet, trigger: pad.trigger && !this.trigger.tablet }
  }
}

/** Who walks and who teleports: as chosen on the Fit page, or, with the tablet in a hand, all with the other one. */
export type Movement = {
  /** The stick that walks. */
  walk: Side | null
  /** That stick also turns, sideways, in place of the hand that now holds the tablet. */
  turns: boolean
  teleport: Side | 'both' | null
}
export function movement(walk: WalkStick, holder: Side | null): Movement {
  if (!holder) return walk === 'off' ? { walk: null, turns: false, teleport: 'both' } : { walk, turns: false, teleport: other(walk) }
  return walk === 'off' ? { walk: null, turns: false, teleport: other(holder) } : { walk: other(holder), turns: true, teleport: null }
}

/** Snap turns from a stick pushed sideways: one for each push. */
export class SnapTurn {
  private turned = false
  /** 1 to the right, -1 to the left, 0 for none. */
  step({ x, y }: Point): -1 | 0 | 1 {
    if (Math.abs(x) < EASED) this.turned = false
    if (this.turned || Math.abs(x) < 0.7 || Math.abs(x) < Math.abs(y)) return 0
    this.turned = true
    return x > 0 ? 1 : -1
  }
}

export type Way = 'up' | 'down' | 'left' | 'right'
/** One step for a push of the stick, then more while it is kept there. */
export class Steps {
  private way: Way | null = null
  private next = 0
  step({ x, y }: Point, now: number): Way | null {
    const far = Math.max(Math.abs(x), Math.abs(y))
    if (far < EASED) { this.way = null; return null }
    // Held into a corner it keeps to the way it began, or a trembling stick would run off along both.
    const level = this.way === 'left' || this.way === 'right', lean = this.way ? 1.5 : 1
    const across = level ? Math.abs(x) * lean > Math.abs(y) : Math.abs(x) > Math.abs(y) * lean
    const way: Way = across ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up'
    if (far < PUSH || (this.way === way && now < this.next)) return null
    this.next = now + (this.way === way ? 130 : 400)
    this.way = way
    return way
  }
}

/** Something on the tablet that can be pressed. `key` finds it again after the page is drawn anew. */
export type Spot = Rect & { key: string }
export const spotAt = (spots: readonly Spot[], { x, y }: Point) =>
  spots.find(spot => x >= spot.x && x < spot.x + spot.width && y >= spot.y && y < spot.y + spot.height)
const middle = (rect: Rect) => ({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 })
/** The nearest thing that way: what lies straight ahead first, then what is a little to the side. */
export function nextSpot(spots: readonly Spot[], from: Rect, way: Way): Spot | undefined {
  const across = way === 'left' || way === 'right', sign = way === 'right' || way === 'down' ? 1 : -1, at = middle(from)
  let best: Spot | undefined, least = Infinity
  for (const spot of spots) {
    const to = middle(spot), ahead = (across ? to.x - at.x : to.y - at.y) * sign
    // Its middle has to be past this one's near edge that way, or it is the same thing or one beside it.
    if (ahead <= Math.min(across ? from.width : from.height, across ? spot.width : spot.height) * 0.3) continue
    const [a, b, c, d] = across ? [from.y, from.y + from.height, spot.y, spot.y + spot.height] : [from.x, from.x + from.width, spot.x, spot.x + spot.width]
    const aside = Math.max(0, c - b, a - d), off = Math.abs(across ? to.y - at.y : to.x - at.x)
    const gap = Math.max(0, ahead - ((across ? from.width : from.height) + (across ? spot.width : spot.height)) / 2)
    const far = gap + aside * 3 + (aside ? 40 : 0) + off * 0.25
    if (far < least) { least = far; best = spot }
  }
  return best
}
/** Where a highlight goes when what it was on is gone: whatever is nearest to there. */
export function nearestSpot(spots: readonly Spot[], to: Rect): Spot | undefined {
  const at = middle(to), far = (spot: Spot) => { const m = middle(spot); return Math.hypot(m.x - at.x, m.y - at.y) }
  return spots.reduce<Spot | undefined>((best, spot) => !best || far(spot) < far(best) ? spot : best, undefined)
}

/** A fingertip against the screen: pixels across it, and metres in front of it (behind it, below zero). */
export type Tip = Point & { front: number }
export const TOUCH = { near: 0.05, clear: 0.012, through: -0.05, slack: 48 } as const
/**
 * One fingertip as a phone would take it: down as it meets the screen from the front, a
 * press when it lifts, and nothing at all if it slid away, went right through on its way
 * to something else, or its hand closed to take the tablet.
 */
export class Touch {
  private readonly width: number
  private readonly height: number
  /** The screen's size in its own pixels: the tablet's, or another one that is touched the same way. */
  constructor(width = 768, height = 512) { this.width = width; this.height = height }
  private ready = false
  private down: Point | null = null
  /** It has slid since it came down: a pull, and on a page with nothing to pull not a press either. */
  slid = false
  step(tip: Tip | null, closed: boolean): { kind: 'down' | 'move' | 'up' | 'cancel'; at: Point } | null {
    const on = !!tip && tip.x >= 0 && tip.x < this.width && tip.y >= 0 && tip.y < this.height, from = this.down
    if (!tip || closed || tip.front < TOUCH.through) {
      this.ready = false; this.down = null
      return from ? { kind: 'cancel', at: from } : null
    }
    if (from) {
      if (tip.front > TOUCH.clear) { this.down = null; this.ready = true; return { kind: 'up', at: from } }
      if (on) { this.slid ||= Math.hypot(tip.x - from.x, tip.y - from.y) > TOUCH.slack; return { kind: 'move', at: { x: tip.x, y: tip.y } } }
      this.down = null; this.ready = false
      return { kind: 'cancel', at: from }
    }
    if (tip.front > TOUCH.clear) this.ready = true
    else if (tip.front <= 0) {
      if (this.ready && on) { this.ready = this.slid = false; this.down = { x: tip.x, y: tip.y }; return { kind: 'down', at: this.down } }
      this.ready = false
    }
    return null
  }
  /** Close enough in front of the screen that this hand is plainly at it. */
  static near(tip: Tip | null) { return !!tip && tip.front > TOUCH.through && tip.front < TOUCH.near && tip.x >= 0 && tip.x < 768 && tip.y >= 0 && tip.y < 512 }
}

/**
 * A closed grip that keeps what it took hold of: whatever its hand passes over since, it holds on until it
 * opens. Closed by a hand that is `full` it does nothing at all; closed while it `aims` at something that
 * answers a press, it takes hold as soon as it is past that.
 */
export class GripLatch {
  private down = false
  private held = false
  private refused = false
  step(pressed: boolean, full: boolean, aims: boolean) {
    if (!pressed) this.held = this.refused = false
    else if (!this.down) { this.refused = full; this.held = !full && !aims }
    else if (!this.held && !this.refused && !full) this.held = !aims
    this.down = pressed
    return this.held
  }
}
