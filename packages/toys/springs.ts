// The trampoline: thrown down it opens, and whoever comes down on it goes up again,
// higher every time, until the roofs are the easy part. It is not particular about who:
// balls, cats and whoever wants a refund go up as well. Pure numbers.
import type { Struck, Vec3, World } from './world.ts'

export const SPRING = { wide: 0.95, high: 0.4, first: 5.4, more: 1.13, plus: 1.5, most: 22, mega: 27, weight: 9 }
/** Where one stands open: the middle of its foot. `press` is how far down it is just now, 0 to 1. */
export type Pad = { id: number; at: Vec3; press: number; mega: boolean }
export const overPad = (pad: Pad, x: number, z: number, more = 0) => Math.hypot(x - pad.at[0], z - pad.at[2]) < SPRING.wide + more

/** How fast somebody leaves who came down this fast. */
export function spring(fell: number, mega = false): number {
  if (mega) return SPRING.mega
  return Math.min(SPRING.most, Math.max(SPRING.first, fell * SPRING.more + SPRING.plus))
}
/** How fast aside, to come down in the middle of it from here. */
export function steady(pad: Pad, feet: Vec3, up: number) { const air = 2 * up / SPRING.weight; return { x: (pad.at[0] - feet[0]) / air, z: (pad.at[2] - feet[2]) / air } }
/** Metres up from the canvas, at this speed. */
export const height = (speed: number) => speed * speed / (2 * SPRING.weight)

/** Feet on their way down that meet the canvas, or that walk onto it: which one. */
export function lands(pads: readonly Pad[], feet: Vec3, was: Vec3, down: number): Pad | null {
  if (down < -0.4) return null
  for (const pad of pads) {
    const top = pad.at[1] + SPRING.high
    // Low enough to be on it, and not under a floor that it stands on.
    if (overPad(pad, feet[0], feet[2]) && feet[1] <= top + 0.02 && Math.max(was[1], feet[1]) >= pad.at[1] - 0.15 && feet[1] > pad.at[1] - 0.6) return pad
  }
  return null
}
/** The same world with trampolines in it: what comes down on one is told apart by `struck`. */
export function sprung(world: World, pads: () => readonly Pad[], struck: (pad: Pad) => void): World {
  return {
    trace(from, to, radius) {
      const wall = world.trace(from, to, radius)
      if (to[1] >= from[1]) return wall
      let best: Struck | null = wall, on: Pad | null = null
      for (const pad of pads()) {
        const top = pad.at[1] + SPRING.high + radius, at = (from[1] - top) / (from[1] - to[1])
        if (at < 0 || at > 1 || (best && at >= best.at)) continue
        const point: Vec3 = [from[0] + (to[0] - from[0]) * at, top, from[2] + (to[2] - from[2]) * at]
        if (overPad(pad, point[0], point[2])) { best = { at, point, normal: [0, 1, 0] }; on = pad }
      }
      if (on) struck(on)
      return best
    },
    under: (x, z, y) => world.under(x, z, y),
    get changes() { return world.changes },
  }
}
