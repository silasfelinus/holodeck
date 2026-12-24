// The floor a hunt is played on. Someone who walks has a square of real floor: its
// middle stays clear for their feet, and everything they need stands in a ring round
// that, inside the square and within an arm's length of the clear part. Someone who
// stands or sits still has it all round their front, to be fetched with a ray.
// Metres; x to the right of somebody looking straight ahead, z ahead, y up.
import type { Vec3 } from './contract.ts'

export type Stance = 'walk' | 'stand' | 'sit'
export const STANCES = ['walk', 'stand', 'sit'] as const
/** Sides of the square, smallest first. Silas's two, and one between. */
export const SIZES = [2, 2.5, 3] as const
export type PlaySpace = {
  stance: Stance
  size: number
  /** How high the player's eyes are: shelves and slopes are as tall as they need. */
  eye: number
  /** Whether things may lie so low that a knee has to bend. */
  crouch: boolean
}
export const EYES = { least: 0.95, most: 1.95, standing: 1.6, seated: 1.15 } as const
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))

/** Anything saved, measured or typed becomes a space somebody can play in. */
export function playSpace(raw: Partial<Record<keyof PlaySpace, unknown>> = {}): PlaySpace {
  const stance = STANCES.find(s => s === raw.stance) ?? 'walk', size = Number(raw.size), eye = Number(raw.eye)
  return {
    stance,
    size: Number.isFinite(size) && size > 0 ? clamp(size, SIZES[0], SIZES[2]) : SIZES[0],
    eye: Number.isFinite(eye) && eye > 0 ? clamp(eye, EYES.least, EYES.most) : stance === 'sit' ? EYES.seated : EYES.standing,
    crouch: stance === 'walk' && raw.crouch !== false,
  }
}
/** Whether things can be fetched from where they are with a ray. */
export const fetches = (space: PlaySpace) => space.stance !== 'walk' || !space.crouch

/** One floor for everybody who plays on a real one: the smallest, for the lowest eyes, with nothing asked of anybody that one of them cannot do. */
export function together(spaces: readonly PlaySpace[]): PlaySpace {
  if (!spaces.length) return playSpace()
  const stance = (['sit', 'stand', 'walk'] as const).find(s => spaces.some(space => space.stance === s))!
  return playSpace({ stance, size: Math.min(...spaces.map(s => s.size)), eye: Math.min(...spaces.map(s => s.eye)), crouch: spaces.every(s => s.crouch) })
}
/** Whether somebody whose own floor this is can walk up to everything on that one, or needs a ray for it. */
export const walks = (own: PlaySpace, room: PlaySpace) => !fetches(own) && !fetches(room) && own.size >= room.size - 0.01

/** The ring somebody who stays put has round them: nearest and farthest. */
const STILL = { near: 0.62, far: 1.36 }
export const ringDepth = (space: PlaySpace) => space.stance === 'walk' ? clamp(space.size / 4, 0.5, 0.65) : STILL.far - STILL.near
/** Half the side of the clear floor in the middle. */
export const clearHalf = (space: PlaySpace) => space.size / 2 - ringDepth(space)
/** How far a point is from the clear floor: what an arm has to bridge. */
export function armsLength(space: PlaySpace, x: number, z: number) {
  const c = clearHalf(space)
  return Math.hypot(Math.max(0, Math.abs(x) - c), Math.max(0, Math.abs(z) - c))
}
/** The point on the ring at this bearing: `share` 0 at its inner edge, 1 at its outer. */
export function ringPoint(space: PlaySpace, bearing: number, share: number): [number, number] {
  const a = bearing * Math.PI / 180, x = Math.sin(a), z = Math.cos(a)
  if (space.stance !== 'walk') { const r = STILL.near + (STILL.far - STILL.near) * share; return [x * r, z * r] }
  // As far out as an arm reaches from the clear square: its corners are rounded.
  const c = clearHalf(space), start = c / Math.max(Math.abs(x), Math.abs(z)), arm = ringDepth(space) * share
  let low = start, high = space.size
  for (let i = 0; i < 24; i++) { const r = (low + high) / 2; if (armsLength(space, x * r, z * r) < arm) low = r; else high = r }
  const r = arm > 0 ? low : start
  return [x * r, z * r]
}
/** The lowest and highest a thing to be found may lie. */
export function band(space: PlaySpace): { low: number; high: number } {
  if (space.stance === 'sit') return { low: Math.max(0.36, space.eye - 0.7), high: space.eye + 0.2 }
  return { low: space.crouch ? 0.12 : clamp(space.eye * 0.31, 0.32, 0.5), high: Math.min(space.eye + 0.06, 1.8) }
}

/** Whether something to be found may be put here to begin with. */
export function comfortable(space: PlaySpace, [x, y, z]: Vec3): boolean {
  const { low, high } = band(space), slack = 0.03
  if (y < (space.crouch ? 0 : low - slack) || y > high + slack) return false
  if (space.stance !== 'walk') { const r = Math.hypot(x, z); return r > STILL.near - 0.12 && r < STILL.far + 0.12 }
  const half = space.size / 2
  return Math.abs(x) <= half && Math.abs(z) <= half && armsLength(space, x, z) <= ringDepth(space) + 0.01
}
/** Whether something that has come to rest here can still be picked up. */
export function reachable(space: PlaySpace, [x, y, z]: Vec3): boolean {
  if (y < -0.05 || y > band(space).high + 0.25) return false
  if (space.stance !== 'walk') return Math.hypot(x, z) < STILL.far + 0.5
  const half = space.size / 2
  return Math.abs(x) <= half && Math.abs(z) <= half && armsLength(space, x, z) <= ringDepth(space) + 0.04
}

export type Ground = readonly (readonly [number, number])[]
export type Square = { x: number; z: number; /** Radians, clockwise from z. */ yaw: number; size: number }
/** Metres to spare between the square and the headset's own wall. */
const SPARE = 0.05
function within(ground: Ground, x: number, z: number) {
  let odd = false
  for (let i = 0, j = ground.length - 1; i < ground.length; j = i++) {
    const [ax, az] = ground[i]!, [bx, bz] = ground[j]!
    if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) odd = !odd
  }
  return odd
}
/** Half the side of the largest square standing straight on this spot. */
function halfAt(ground: Ground, x: number, z: number) {
  if (!within(ground, x, z)) return 0
  let least = Infinity
  for (let i = 0, j = ground.length - 1; i < ground.length; j = i++) {
    const ax = ground[j]![0] - x, az = ground[j]![1] - z, dx = ground[i]![0] - x - ax, dz = ground[i]![1] - z - az
    // Where the larger of |x| and |z| is least along this side: at an end, on an axis or on a diagonal.
    for (const t of [0, 1, -ax / dx, -az / dz, (az - ax) / (dx - dz), -(az + ax) / (dx + dz)]) if (t >= 0 && t <= 1) least = Math.min(least, Math.max(Math.abs(ax + dx * t), Math.abs(az + dz * t)))
  }
  return least
}
/**
 * The largest square, up to `most` metres a side, that fits a headset's own play
 * boundary, preferring one that lies the way the boundary does and near its middle.
 * Null when there is no room for the smallest.
 */
export function squareIn(ground: Ground, most: number = SIZES[2]): Square | null {
  if (ground.length < 3 || ground.some(p => !p.every(Number.isFinite))) return null
  let best: Square | null = null, score = -Infinity
  for (let turn = 0; turn < 90; turn += 5) {
    const a = turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), turned = ground.map(([x, z]) => [x * c - z * s, x * s + z * c] as const)
    const xs = turned.map(p => p[0]), zs = turned.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2
    for (let i = 0; i <= 14; i++) for (let j = 0; j <= 14; j++) {
      const x = x0 + (x1 - x0) * i / 14, z = z0 + (z1 - z0) * j / 14, size = Math.min(most, 2 * (halfAt(turned, x, z) - SPARE))
      const now = size - 0.02 * Math.hypot(x - mx, z - mz) - Math.min(turn, 90 - turn) * 0.0004
      if (now > score) { score = now; best = { x: x * c + z * s, z: -x * s + z * c, yaw: a, size } }
    }
  }
  // Nudged about until it is as large as it will go.
  if (best) for (let step = 0.12; step > 0.004; step *= 0.6) for (const [dx, dz, da] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 0.3], [0, 0, -0.3]] as const) {
    const x: number = best.x + dx * step, z: number = best.z + dz * step, yaw: number = best.yaw + da * step, c = Math.cos(yaw), s = Math.sin(yaw)
    const size: number = Math.min(most, 2 * (halfAt(ground.map(([gx, gz]) => [gx * c - gz * s, gx * s + gz * c] as const), x * c - z * s, x * s + z * c) - SPARE))
    if (size > best.size + 1e-4) best = { x, z, yaw, size }
  }
  return best && best.size >= SIZES[0] - 0.001 ? best : null
}
/** The quarter turn of the square that faces most nearly where somebody is looking. */
export function facing(square: Square, look: number): number {
  const quarter = Math.PI / 2
  return square.yaw + Math.round((look - square.yaw) / quarter) * quarter
}
/** The largest of the offered sizes that still fits, or null. */
export const sizeWithin = (size: number) => [...SIZES].reverse().find(s => s <= size + 0.001) ?? null
