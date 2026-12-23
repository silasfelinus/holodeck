// The accident (owner direction 2026-12-23: "it's a lab accident that opens a portal
// to zuzu's wasteland"): a tear that stands in the city's laboratory and at the south
// end of Dustwater Crossing at once. Whoever steps into one side steps out of the
// other, still walking, with the world turned round them and not the other way about.
import type { Vec3 } from './cast.ts'
import { RIFT } from './plan.ts'

/** `yaw` is the way it looks: the side somebody walks into, and out of. */
export type Tear = { at: Vec3; yaw: number; half: readonly [number, number] }
/** In the city's own metres: in the hole that something left in the laboratory's back wall. */
export const LAB_RIFT: Tear = { at: [133.4, 1.85, -3.5], yaw: -Math.PI / 2, half: [1.7, 1.85] }
export const TOWN_RIFT: Tear = RIFT
/** Where a sign in the city puts down whoever wants to go: a few steps short of it, looking in. */
export const LAB_SPOT = { feet: [127.6, 0, -3.5] as Vec3, look: [133.4, 1.65, -3.5] as Vec3 }

export type Step = { to: Vec3; /** How far the world turns round them, from above, clockwise. */ turn: number }
/** Whether the way from `was` to `now`, both at eye height, went into `from`; and where in front of `to` it comes out. */
export function through(from: Tear, to: Tear, was: Vec3, now: Vec3): Step | null {
  const way = from.yaw + Math.PI, s = Math.sin(way), c = Math.cos(way)
  const deep = (p: Vec3) => (p[0] - from.at[0]) * s + (p[2] - from.at[2]) * c, side = (p: Vec3) => (p[0] - from.at[0]) * c - (p[2] - from.at[2]) * s
  const a = deep(was), b = deep(now)
  // Not somebody who was put down on the far side from somewhere else.
  if (!(a < 0 && b >= 0) || Math.hypot(now[0] - was[0], now[2] - was[2]) > 6) return null
  const t = a / (a - b), across = side(was) + (side(now) - side(was)) * t, high = was[1] + (now[1] - was[1]) * t - from.at[1]
  if (Math.abs(across) > from.half[0] * 0.92 || high > from.half[1] * 1.15) return null
  const on = Math.min(1.2, b) + 0.35, right = Math.max(-1.1, Math.min(1.1, across)), S = Math.sin(to.yaw), C = Math.cos(to.yaw)
  return { to: [to.at[0] + S * on + C * right, now[1], to.at[2] + C * on - S * right], turn: Math.atan2(Math.sin(to.yaw - way), Math.cos(to.yaw - way)) }
}
/** Metres from a tear's middle, on the ground. */
export const farFrom = (tear: Tear, at: Vec3) => Math.hypot(at[0] - tear.at[0], at[2] - tear.at[2])
