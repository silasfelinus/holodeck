// A bare hand as a controller: what the headset's hand tracking says, turned
// into the buttons and stick that everything here already listens to, so that
// no room needs to know which it is.
//   0  trigger  thumb and first finger together (the headset's own pinch)
//   1  grip     a fist
//   4  A or X   the thumb tapped on the side of the first finger
//   5  B or Y   the small tablet that floats by an upturned wrist, touched
//   stick       pinch the air and pull: the hand is the stick until it lets go.
//               A thumb swiped along the first finger turns, once each time.
// The palm turned up and pinched is the headset's own way home (on a left hand,
// out of VR), so nothing here asks for it. Pure, unit tested; bareHands.ts feeds it.
import { jointIndex } from './handSkeleton.ts'
import type { HandSide } from './handSkeleton.ts'

type Button = { pressed: boolean; touched: boolean; value: number }
export type Pad = { readonly mapping: string; readonly buttons: readonly (Readonly<Button> | null | undefined)[]; readonly axes: readonly number[] }
/** What the pinch of a hand may do where it is now. */
export type PinchUse = {
  /** It presses, as a trigger does. */
  press: boolean
  /** Nothing is under it: pinched and pulled, the hand is a stick. */
  pull: boolean
}
export type HandNow = {
  /** This frame's joints (handSkeleton.ts), or null while the hand is out of sight. */
  joints: ArrayLike<number> | null
  /** The headset's own gamepad for this hand: 0 the pinch, 5 and 6 the thumb swiped left and right, 9 its tap. */
  raw: Pad | null | undefined
  /** Where the hand is in the room the player really stands in, and which way they face there (radians). */
  at: { x: number; z: number } | null; facing: number
  /** Asked once, as the fingers meet. */
  use: () => PinchUse
  tablet: boolean; now: number
}

/** Metres a pinched hand moves before it is a pull and no longer a press, and to push the stick all the way. */
export const PULL = { least: 0.03, most: 0.11 }
/** Milliseconds a swiped thumb holds the stick to the side. */
export const SWIPE_MS = 120
const TIPS = ['middle-finger-tip', 'ring-finger-tip', 'pinky-finger-tip'].map(jointIndex)
const INDEX = jointIndex('index-finger-tip'), KNUCKLE = jointIndex('middle-finger-phalanx-proximal')
/** How far a fingertip is from the wrist, in palms: about 1.9 held out, 0.7 in a fist. */
const reach = (m: ArrayLike<number>, joint: number, palm: number) => Math.hypot(m[joint * 16 + 12]! - m[12]!, m[joint * 16 + 13]! - m[13]!, m[joint * 16 + 14]! - m[14]!) / palm

/** Whether the whole hand is shut. One already shut has to open wider to count as open, so a loose grip lets nothing fall. */
export function isFist(joints: ArrayLike<number>, was = false): boolean {
  const palm = reach(joints, KNUCKLE, 1)
  if (!(palm > 0.03)) return false
  const others = TIPS.reduce((sum, joint) => sum + reach(joints, joint, palm), 0) / 3
  // A finger pointed out of a shut hand points, it does not hold.
  return reach(joints, INDEX, palm) < (was ? 1.3 : 1) && others < (was ? 1.2 : 0.95)
}

export class HandPad implements Pad {
  readonly mapping = 'xr-standard'
  readonly buttons: readonly Button[] = Array.from({ length: 6 }, () => ({ pressed: false, touched: false, value: 0 }))
  readonly axes: number[] = [0, 0, 0, 0]
  /** The fingers are together, whatever that does here; the drawn fingertips light up. */
  pinch = 0
  private from: { x: number; z: number; facing: number } | null = null
  private use: PinchUse = { press: true, pull: false }
  private together = false
  private pulled = false
  private swiped = { left: false, right: false }
  private turning = { to: 0, until: 0 }

  /** This pinch pulled, or the hand is a fist: letting go of it is not a press on anything. */
  get spent() { return this.pulled || this.buttons[1]!.pressed }
  private set(button: number, on: boolean, value = on ? 1 : 0) { const b = this.buttons[button]!; b.pressed = b.touched = on; b.value = value }

  /** Everything let go, as when the hand is out of sight. A pinch that comes back still held counts for nothing. */
  rest() {
    for (let i = 0; i < 6; i++) this.set(i, false)
    this.axes.fill(0); this.pinch = 0; this.from = null; this.pulled = false; this.turning.until = 0
  }
  step({ joints, raw, at, facing, use, tablet, now }: HandNow) {
    const pinched = raw?.buttons[0]?.pressed === true
    if (!joints) { this.rest(); this.together = pinched; return }
    this.set(1, isFist(joints, this.buttons[1]!.pressed))
    if (pinched && !this.together) {
      this.use = use(); this.pulled = false
      this.from = this.use.pull && at ? { ...at, facing } : null
    } else if (!pinched) this.from = null
    // The press that a pull ended in is told in the same moment, so it is forgotten only with the next pinch.
    const fresh = pinched && (this.together ? this.buttons[0]!.pressed : this.use.press)
    this.together = pinched
    this.pinch = pinched ? 1 : Math.min(1, Math.max(0, raw?.buttons[0]?.value ?? 0))
    let x = 0, y = 0
    if (this.from && at) {
      // Seen from where they faced as they took hold, so that looking about does not turn the way they go.
      const dx = at.x - this.from.x, dz = at.z - this.from.z, s = Math.sin(this.from.facing), c = Math.cos(this.from.facing)
      const side = dx * c - dz * s, ahead = dx * s + dz * c, far = Math.hypot(side, ahead)
      if (far > PULL.least) { this.pulled = true; const push = Math.min(1, (far - PULL.least) / (PULL.most - PULL.least)); x = side / far * push; y = -ahead / far * push }
    }
    this.set(0, fresh && !this.pulled, this.pinch)
    for (const [way, button, to] of [['left', 5, -1], ['right', 6, 1]] as const) {
      const on = raw?.buttons[button]?.pressed === true
      if (on && !this.swiped[way] && !this.buttons[1]!.pressed) this.turning = { to, until: now + SWIPE_MS }
      this.swiped[way] = on
    }
    if (now < this.turning.until) { x = this.turning.to; y = 0 }
    this.axes[2] = x; this.axes[3] = y
    this.set(4, raw?.buttons[9]?.pressed === true && !this.buttons[1]!.pressed)
    this.set(5, tablet)
  }
}

const pads = new WeakMap<object, HandPad>()
/** The buttons and sticks of whatever is in this hand: a controller's own, or a bare hand's. */
export function padOf(source: { hand?: unknown; gamepad?: unknown } | undefined): Gamepad | undefined {
  if (!source) return undefined
  // Only the parts of a gamepad that are written above are ever read.
  return (source.hand ? handPad(source) : source.gamepad) as Gamepad | undefined
}
export function handPad(source: object): HandPad {
  let pad = pads.get(source)
  if (!pad) pads.set(source, pad = new HandPad())
  return pad
}

type P = readonly [number, number, number]
const PINKY = { left: -1, right: 1 } as const
/** Where the small tablet floats by this wrist: on the little finger's side and a little down the arm, clear of the tablet and of the fingers. */
export function wristButton(side: HandSide, m: ArrayLike<number>): P {
  const by = [0.055 * PINKY[side], -0.03, -0.045] as const
  return [0, 1, 2].map(r => m[12 + r]! + m[r]! * by[0] + m[4 + r]! * by[1] + m[8 + r]! * by[2]) as unknown as P
}
/** Whether somebody is looking at their own palm. */
export function palmShown(m: ArrayLike<number>, head: P, ahead: P, was = false): boolean {
  const to = [head[0] - m[12]!, head[1] - m[13]!, head[2] - m[14]!], far = Math.hypot(...to)
  if (!(far > 0.12 && far < 0.8)) return false
  const palm = -(m[4]! * to[0]! + m[5]! * to[1]! + m[6]! * to[2]!) / far, seen = -(ahead[0] * to[0]! + ahead[1] * to[1]! + ahead[2] * to[2]!) / far
  return palm > (was ? 0.4 : 0.62) && seen > (was ? 0.6 : 0.75)
}
export const TOUCH = { on: 0.024, off: 0.04 }
