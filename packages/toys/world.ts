// What an item can touch, wherever somebody is: the same few questions for the
// city's streets, a room of the hall or a test. Pure numbers; metres, y up.
import type { Solids } from '../superfamous/solids.ts'

export type Vec3 = [number, number, number]
export type Struck = { /** How far along the way, 0 to 1. */ at: number; point: Vec3; normal: Vec3; /** Part of somebody's own room: a bubble bursts on it. */ real?: true }
export type World = {
  /** The first thing in the way of a ball this big. */
  trace(from: Vec3, to: Vec3, radius: number): Struck | null
  /** The highest thing to stand on here that is not above `y`. */
  under(x: number, z: number, y: number): number
  /** Another number whenever something to lie on has come or gone at once: what lies still then looks again. */
  readonly changes?: number
}
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const long = (a: Vec3) => Math.hypot(a[0], a[1], a[2])
export const unit = (a: Vec3): Vec3 => { const l = long(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/** Off a wall that faces this way, keeping this share of what went into it. */
export const reflect = (v: Vec3, n: Vec3, keeps = 1): Vec3 => { const into = dot(v, n); return into >= 0 ? v : add(v, n, -(1 + keeps) * into) }

/** The city's boxes, which stand somewhere else on the Holodeck's map. */
export function boxWorld(solids: Pick<Solids, 'trace' | 'under'>, [ox, oy, oz]: Vec3 = [0, 0, 0]): World {
  return {
    trace(from, to, radius) {
      const hit = solids.trace([from[0] - ox, from[1] - oy, from[2] - oz], [to[0] - ox, to[1] - oy, to[2] - oz], radius)
      return hit && { at: hit.at, point: [hit.point[0] + ox, hit.point[1] + oy, hit.point[2] + oz], normal: hit.normal }
    },
    under: (x, z, y) => solids.under(x - ox, z - oz, y - oy, 0.05, 0.02) + oy,
  }
}
/** A stream of chances that a test can repeat. */
export function chances(seed: number): () => number {
  let n = seed >>> 0 || 1
  return () => { n = (n + 0x6d2b79f5) >>> 0; let t = n; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}
