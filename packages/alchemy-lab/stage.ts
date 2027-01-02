// What a laboratory needs to know about the room it stands in. The tower is one room (lab.ts),
// somebody's own room is another (home.ts); the globes, the cauldron, the book and everything
// hidden only ever ask here. Metres from the middle of the cauldron's foot, y up.
import type { Ground } from './globes.ts'
import type { Place, Vec3 } from './plan.ts'

/** The cauldron stands at the origin: its mouth, its outside, its rim's height and the brew's. */
export type Pot = { rim: number; inner: number; body: number; top: number; brew: number; /** How far what was made comes up out of it. */ rise: number }
/** The shelves of one collection. `at` is the foot of the wall behind them, `yaw` the way somebody looks who faces them. */
export type Rack = { alcove: number; at: Vec3; yaw: number; size: number }
/** The open page of the book: its middle, its own right and up, and how large it is beside the tower's. */
export type Page = { at: Vec3; right: Vec3; up: Vec3; yaw: number; lean: number; size: number }
export type Stage = {
  /** The three hundred by their permanent slots, then whatever lies at hand. */
  places: readonly Place[]
  /** How many of those at hand there is room for just now. */
  bench: number
  pot: Pot; racks: readonly Rack[]; page: Page; ground: Ground
  /** Whether there is a door to point at. */
  door: boolean
}
/** A point of a collection's shelves: metres out from the wall, to the right and up, as they are at full size. */
export function rackPoint({ at, yaw, size }: Rack, out: number, right: number, y: number): Vec3 { const s = Math.sin(yaw), c = Math.cos(yaw); return [at[0] + (c * right - s * out) * size, at[1] + y * size, at[2] - (s * right + c * out) * size] }
/** How far to each side of straight ahead a collection still counts as in sight. A headset sees about 50 degrees; the rest is for a quick turn of the head. */
export const SEEN = 82 * Math.PI / 180
/** Which collections somebody at `at` who looks `ahead` could have in view, one bit for each. The others are not drawn at all. */
export function racksInView(racks: readonly Rack[], at: Vec3, ahead: Vec3): number {
  const flat = Math.hypot(ahead[0], ahead[2]); let mask = 0
  for (const rack of racks) for (const right of [-0.8, 0, 0.8]) {
    const p = rackPoint(rack, 0.15, right, 0), x = p[0] - at[0], z = p[2] - at[2], l = Math.hypot(x, z)
    if (flat < 0.5 || l < 0.9 || (x * ahead[0] + z * ahead[2]) / l / flat > Math.cos(SEEN)) mask |= 1 << rack.alcove
  }
  return mask
}
