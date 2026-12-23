// Flying like a hero: reach out a fist, squeeze, and go where it points. Pure
// numbers, for a headset, a thumbstick or a keyboard alike. Speed builds and
// fades quickly, there is no roll and no falling: letting go is hanging still.
import type { Vec3 } from './plan.ts'

/** Metres a second: one fist, both fists (or a held Shift), and how high a rise button lifts. */
export const FLY = { cruise: 13, boost: 26, rise: 7, gain: 0.32, brake: 0.2 }
/**
 * From the shoulder: nearer than `near` is a bent arm, `far` is a full stretch.
 * A squeeze starts a flight only from a hand held `out` this far from the body or
 * raised past the chin; closer in, the same squeeze still brings the tablet.
 */
export const REACH = { drop: 0.26, near: 0.3, far: 0.58, out: 0.4, raised: 0.12 }
export type Pull = { way: Vec3; throttle: number }

const length = (v: Vec3) => Math.hypot(v[0], v[1], v[2])
export function reachesOut(head: Vec3, hand: Vec3): boolean {
  return Math.hypot(hand[0] - head[0], hand[2] - head[2]) >= REACH.out || hand[1] > head[1] - REACH.raised
}
/** Where a hand reaches from the shoulders under this head, and how far; null for a hand held close. */
export function reachOf(head: Vec3, hand: Vec3): Pull | null {
  const way: Vec3 = [hand[0] - head[0], hand[1] - (head[1] - REACH.drop), hand[2] - head[2]], long = length(way)
  if (!Number.isFinite(long) || long < REACH.near) return null
  return { way: [way[0] / long, way[1] / long, way[2] / long], throttle: Math.min(1, 0.25 + 0.75 * (long - REACH.near) / (REACH.far - REACH.near)) }
}
/** One or two reaching fists as one wish: the way to go times the speed. Two pull twice as hard. */
export function fistWish(pulls: readonly Pull[], gentle = false): Vec3 {
  if (!pulls.length) return [0, 0, 0]
  const sum: Vec3 = [0, 0, 0]
  let throttle = 0
  for (const { way, throttle: t } of pulls) { for (let i = 0; i < 3; i++) sum[i]! += way[i]! * t; throttle = Math.max(throttle, t) }
  const long = length(sum)
  // Fists pulling opposite ways hold each other still.
  if (long < 0.2) return [0, 0, 0]
  const speed = (pulls.length > 1 ? FLY.boost : FLY.cruise) * throttle * Math.min(1, long / pulls.length * 1.2) * (gentle ? 0.5 : 1)
  return [sum[0] / long * speed, sum[1] / long * speed, sum[2] / long * speed]
}
/** A thumbstick or a set of keys: ahead goes where you look, up and down included; sideways stays level. */
export function stickWish(axes: { x: number; y: number }, look: Vec3, speed: number, rise = 0): Vec3 {
  const push = Math.min(1, Math.hypot(axes.x, axes.y)), long = length(look), level = Math.hypot(look[0], look[2])
  const wish: Vec3 = [0, rise * FLY.rise, 0]
  if (push < 0.15 || long < 1e-6) return wish
  const k = speed * (push - 0.15) / 0.85 / Math.hypot(axes.x, axes.y), ahead = -axes.y * k / long, side = level > 1e-6 ? axes.x * k / level : 0
  return [look[0] * ahead + look[2] * side, wish[1] + look[1] * ahead, look[2] * ahead - look[0] * side]
}
/** The speed a moment later. */
export function glide(speed: Vec3, wish: Vec3, seconds: number): Vec3 {
  const dt = Math.min(0.1, Math.max(0, seconds)), k = 1 - Math.exp(-dt / (length(wish) > length(speed) * 0.6 ? FLY.gain : FLY.brake))
  const next = speed.map((v, i) => v + (wish[i]! - v) * k) as Vec3
  return length(next) < 0.03 && !length(wish) ? [0, 0, 0] : next
}
/** How much of the corners to close while moving, 0 to 1: still air is clear, a full boost is a wide porthole. */
export function tunnel(speed: Vec3): number { return Math.min(1, Math.max(0, (length(speed) - 2) / (FLY.boost - 6))) }
