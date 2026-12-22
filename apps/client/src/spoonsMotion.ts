// Reads a hand playing the spoons. Real spoons sound both ways: down on the
// knee, up into the palm, and sideways across the fingers, and a fast player
// barely moves them. So this follows the direction of the swing and not only
// where the tip is: a swing sounds when it meets the knee or the palm, or when
// it turns back just short of them, once per swing. A sideways sweep sounds
// each finger it crosses. Spoons-local metres; one per hand. Pure, unit tested.
import { SPOON_FINGERS, SPOON_KNEE, SPOON_PALM } from './heroStageLayout.ts'

type Vec3 = [number, number, number]
export type SpoonHit = {
  /** 0 the knee, 1 a finger, 2 the palm. */
  lane: 0 | 1 | 2
  /** How fast the spoons were going, in metres a second. */
  speed: number
}

/** The surfaces the bowls meet, with the bowls' own thickness. */
export const KNEE_TOP = SPOON_KNEE.at[1] + SPOON_KNEE.radius + 0.015
export const PALM_UNDER = SPOON_PALM.at[1] - SPOON_PALM.thick / 2 - 0.015
/** How far to the side, or ahead, a swing may stray and still be this knee and palm. */
const ASTRAY = 0.17
/** A swing that turns back this close to a surface has met it. */
export const SHORT = 0.04
/** The least swing that counts, and its least top speed: a resting hand is silent. */
const SWING = 0.025, BRISK = 0.3
/** The tip must come back this far before the swing has turned. */
const TURN = 0.004
const SIDEWAYS = 1.25, SWEEP = 0.4
const FINGER_ZONE = { low: KNEE_TOP + 0.02, high: SPOON_PALM.at[1] + 0.12, near: -0.12, far: 0.3 }

export class SpoonsMotion {
  private last: Vec3 | null = null
  private at = 0
  /** Which way the swing goes, where it began, its furthest point and its top speed. */
  private going: -1 | 1 = -1
  private from = 0
  private furthest = 0
  private fastest = 0
  private sounded = true

  reset() { this.last = null }

  /** The tip's new place, `now` in seconds: what it struck on the way, in order. */
  move(to: Vec3, now: number): SpoonHit[] {
    const last = this.last, seconds = now - this.at
    this.last = [...to]
    this.at = now
    if (!last || seconds > 0.12 || seconds <= 0) { this.begin(to[1], this.going); return [] }
    const dx = to[0] - last[0], dy = to[1] - last[1], dz = to[2] - last[2]
    // Two metres in one frame is lost tracking, not a swing.
    if (Math.hypot(dx, dy, dz) > 0.6) { this.begin(to[1], this.going); return [] }
    const speed = Math.hypot(dx, dy, dz) / seconds
    if (Math.abs(dx) > Math.abs(dy) * SIDEWAYS && Math.abs(dx) / seconds > SWEEP) {
      // Coming off the fingers on the way down to the knee is a sweep and a swing in one.
      return [...this.fingers(last, to, speed), ...this.bounce(last, to, Math.abs(dy) / seconds, speed)]
    }
    return this.bounce(last, to, Math.abs(dy) / seconds, speed)
  }

  private begin(y: number, going: -1 | 1) {
    this.going = going
    this.from = this.furthest = y
    this.fastest = 0
    this.sounded = false
  }

  private bounce(last: Vec3, to: Vec3, vertical: number, speed: number): SpoonHit[] {
    const hits: SpoonHit[] = []
    const y = to[1]
    if ((y - this.furthest) * this.going < -TURN) {
      // The swing has turned. It counts if it came near enough and meant it.
      const swing = Math.abs(this.furthest - this.from)
      const short = this.going < 0 ? this.furthest - KNEE_TOP : PALM_UNDER - this.furthest
      if (!this.sounded && short <= SHORT && swing >= SWING && this.fastest >= BRISK && this.over(last)) hits.push(this.hit(this.fastest))
      this.begin(this.furthest, this.going < 0 ? 1 : -1)
    }
    if ((y - this.furthest) * this.going > 0) this.furthest = y
    this.fastest = Math.max(this.fastest, vertical)
    const met = this.going < 0 ? y <= KNEE_TOP : y >= PALM_UNDER
    // A swing that starts beyond the surface, coming in from outside, is not a strike on it.
    const inside = this.going < 0 ? this.from > KNEE_TOP : this.from < PALM_UNDER
    if (met && inside && !this.sounded && this.fastest >= BRISK && this.over(to)) {
      this.sounded = true
      hits.push(this.hit(speed))
    }
    return hits
  }
  private hit(speed: number): SpoonHit { return { lane: this.going < 0 ? 0 : 2, speed } }
  private over([x, , z]: Vec3) {
    const { at } = this.going < 0 ? SPOON_KNEE : SPOON_PALM
    return Math.hypot(x - at[0], z - at[2]) <= ASTRAY
  }

  private fingers(last: Vec3, to: Vec3, speed: number): SpoonHit[] {
    const hits: SpoonHit[] = []
    for (const [, tip] of SPOON_FINGERS) {
      const x = tip[0]
      if ((last[0] - x) * (to[0] - x) > 0 || last[0] === x) continue
      const t = (x - last[0]) / (to[0] - last[0])
      const y = last[1] + (to[1] - last[1]) * t, z = last[2] + (to[2] - last[2]) * t
      if (y > FINGER_ZONE.low && y < FINGER_ZONE.high && z > FINGER_ZONE.near && z < FINGER_ZONE.far) hits.push({ lane: 1, speed })
    }
    return hits
  }
}
