// The way down to Slime City (owner direction 2026-12-22: "Why can't the entrance
// for slime city game be in the superfamous city"): an open manhole in an alley
// off the south avenue. The room itself stands beside the old hall, so the shaft
// stands in both places: halfway down, where only its walls are in sight, the
// visitor is carried from one to the other. Pure, and tested.
import type { Vec3 } from './plan.ts'
import { placeOf } from './town.ts'

export const MANHOLE = {
  /** Its middle in the city, x and z, and in the room's own metres. */
  city: placeOf('slime-city')!.at, room: [-4.1, 1.28] as [number, number],
  radius: 0.56,
  /** From the street to the room's floor. */
  drop: 7.6,
  /** Where the shaft comes through the room's vault: its lower rim. */
  mouth: 3.72,
  /** How far below the street their eyes are when they are carried across. */
  cross: 1.95,
  /** Which side its rungs are on: toward the room's side wall. */
  rungs: -Math.PI / 2,
} as const

// --- the hole ------------------------------------------------------------
export type Cut = { positions: ArrayLike<number>; indices: ArrayLike<number>; [kind: string]: ArrayLike<number> | undefined }
/**
 * Takes an upright eight-sided prism out of a mesh: whatever of it lies inside
 * and above `low` is gone, and triangles across its edge are cut there. Every
 * other list of numbers a point has is carried along. A mesh nothing is taken
 * from comes back as it was.
 */
export function cutShaft<T extends Cut>(mesh: T, [x, z]: readonly [number, number], radius: number, low = -Infinity): T {
  const { positions, indices } = mesh, count = positions.length / 3
  const kinds = Object.keys(mesh).filter(kind => kind !== 'indices' && typeof mesh[kind] === 'object' && mesh[kind]!.length && mesh[kind]!.length % count === 0)
  const sides = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4; return [Math.sin(a), Math.cos(a)] as const }), reach = radius * Math.cos(Math.PI / 8)
  const width = kinds.map(kind => mesh[kind]!.length / count), at = kinds.indexOf('positions')
  type Point = number[][]
  const point = (i: number): Point => kinds.map((kind, k) => Array.from({ length: width[k]! }, (_, n) => mesh[kind]![i * width[k]! + n]!))
  const between = (a: Point, b: Point, t: number): Point => a.map((list, k) => list.map((v, n) => v + (b[k]![n]! - v) * t))
  const out = (p: Point, side: readonly [number, number]) => (p[at]![0]! - x) * side[0] + (p[at]![2]! - z) * side[1] - reach
  /** The parts of a polygon beyond one side, and within it. */
  const split = (poly: Point[], side: readonly [number, number]) => {
    const far: Point[] = [], near: Point[] = []
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length]!, da = out(a, side), db = out(b, side)
      if (da >= 0) far.push(a); if (da <= 0) near.push(a)
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const p = between(a, b, da / (da - db)); far.push(p); near.push(p) }
    })
    return { far, near }
  }
  const kept: number[] = [], added: Point[] = [], fresh: number[] = []
  let cut = false
  for (let i = 0; i < indices.length; i += 3) {
    const three = [indices[i]!, indices[i + 1]!, indices[i + 2]!], xs = three.map(v => positions[v * 3]! - x), ys = three.map(v => positions[v * 3 + 1]!), zs = three.map(v => positions[v * 3 + 2]! - z)
    if (Math.max(...ys) < low || Math.min(...xs) > radius || Math.max(...xs) < -radius || Math.min(...zs) > radius || Math.max(...zs) < -radius) { kept.push(...three); continue }
    let poly = three.map(point)
    const pieces: Point[][] = []
    for (const side of sides) { if (poly.length < 3) break; const { far, near } = split(poly, side); if (far.length > 2) pieces.push(far); poly = near }
    if (poly.length < 3) { kept.push(...three); continue }
    cut = true
    for (const piece of pieces) { const base = added.length; added.push(...piece); for (let k = 1; k < piece.length - 1; k++) fresh.push(base, base + k, base + k + 1) }
  }
  if (!cut) return mesh
  const next = { ...mesh } as Record<string, ArrayLike<number> | undefined>
  kinds.forEach((kind, k) => {
    const before = mesh[kind]!, long = before.length + added.length * width[k]!, list = ArrayBuffer.isView(before) ? new (before.constructor as Float32ArrayConstructor)(long) : new Array<number>(long)
    for (let i = 0; i < before.length; i++) list[i] = before[i]!
    added.forEach((p, i) => p[k]!.forEach((v, n) => { list[before.length + i * width[k]! + n] = v }))
    next[kind] = list
  })
  const all = [...kept, ...fresh.map(i => i + count)]
  next.indices = ArrayBuffer.isView(indices) ? Uint32Array.from(all) : all
  return next as T
}

// --- the shaft -----------------------------------------------------------
export type Shape = { positions: number[]; colors: number[]; indices: number[] }
const LIME: Vec3 = [0.66, 0.9, 0.12], BRICK: Vec3 = [0.3, 0.15, 0.3], SOOT: Vec3 = [0.09, 0.05, 0.12], IRON: Vec3 = [0.62, 0.52, 0.66]
const lose = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
/**
 * The shaft with its rungs, its street end at height 0. In the city it ends in a
 * painted floor, in the room in a painted evening; `foot` carries the ladder on
 * down to the floor of the room.
 */
export function shaftShape(where: 'city' | 'room'): Shape {
  const shape: Shape = { positions: [], colors: [], indices: [] }, { radius: r, drop, mouth, rungs } = MANHOLE, bottom = mouth - drop, around = 16
  const put = (p: Vec3, tone: Vec3, k = 1) => { shape.positions.push(...p); shape.colors.push(...tone.map(v => Math.min(1, v * k)), 1); return shape.positions.length / 3 - 1 }
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, tone: (up: number) => Vec3, k = 1) => { const i = put(a, tone(0), k); put(b, tone(0), k); put(c, tone(1), k); put(d, tone(1), k); shape.indices.push(i, i + 1, i + 2, i, i + 2, i + 3) }
  const rows = 13, ring = (i: number, y: number, wide: number = r): Vec3 => { const a = i / around * Math.PI * 2; return [Math.sin(a) * wide, y, Math.cos(a) * wide] }
  for (let k = 0; k < rows; k++) for (let i = 0; i < around; i++) {
    // Courses of brick, darkest halfway, with slime running down some of them.
    const y0 = bottom * (k + 1) / rows, y1 = bottom * k / rows, deep = (k + 0.5) / rows, light = 0.45 + 0.9 * Math.abs(deep - 0.45), wet = lose(i * 3.7) > 0.66 && k > lose(i) * 9
    const tone: Vec3 = wet ? LIME.map(v => v * (0.5 + 0.4 * lose(i + k))) as Vec3 : BRICK.map((v, n) => v * (0.75 + 0.5 * lose(i * 17 + k * 31)) + LIME[n]! * 0.16 * deep) as Vec3
    // Seen from inside.
    quad(ring(i + 1, y0), ring(i, y0), ring(i, y1), ring(i + 1, y1), () => tone, light)
  }
  const disc = (y: number, up: boolean, middle: Vec3, edge: Vec3) => { const c = put([0, y, 0], middle); for (let i = 0; i <= around; i++) put(ring(i, y), edge); for (let i = 0; i < around; i++) shape.indices.push(c, c + 1 + (up ? i : i + 1), c + 1 + (up ? i + 1 : i)) }
  if (where === 'city') disc(bottom, true, [0.5, 0.62, 0.16], [0.2, 0.2, 0.1])
  else {
    disc(-0.01, false, [0.62, 0.4, 0.82], [0.85, 0.5, 0.6])
    // The end of the pipe, seen from the room.
    for (let i = 0; i < around; i++) {
      quad(ring(i, bottom, r + 0.09), ring(i + 1, bottom, r + 0.09), ring(i + 1, bottom + 0.75, r + 0.09), ring(i, bottom + 0.75, r + 0.09), up => (up ? SOOT : IRON), 0.7)
      quad(ring(i, bottom), ring(i + 1, bottom), ring(i + 1, bottom, r + 0.09), ring(i, bottom, r + 0.09), () => LIME, 0.8)
    }
  }
  // Rungs and rails: down the shaft, and in the room on to the floor.
  const s = Math.sin(rungs), c = Math.cos(rungs), low = where === 'city' ? bottom : 0.02 - drop, place = (a: number, y: number, out: number): Vec3 => [s * out + c * a, y, c * out - s * a]
  const box = (a: number, y: number, w: number, h: number, d: number, tone: Vec3) => {
    const o = r - 0.12, p = (sa: number, sy: number, so: number) => place(a + sa * w / 2, y + sy * h / 2, o + so * d / 2)
    // The way round of each side does not matter: the ladder is drawn from both.
    quad(p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1), () => tone); quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), () => tone, 0.6)
    quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), () => tone, 0.75); quad(p(1, -1, -1), p(1, -1, 1), p(1, 1, 1), p(1, 1, -1), () => tone, 0.75)
    quad(p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1), () => tone, 1.15)
  }
  for (const k of [-0.2, 0.2]) box(k, (low - 0.02) / 2, 0.05, -low - 0.02, 0.05, IRON)
  for (let y = -0.25; y > low + 0.1; y -= 0.31) box(0, y, 0.4, 0.045, 0.045, IRON)
  return shape
}

// --- the climb -----------------------------------------------------------
export type Side = 'city' | 'room'
/** How somebody goes down or up: at each moment, where their feet are and on which side. */
export class Climb {
  readonly way: 'down' | 'up'
  side: Side
  private time = 0
  private readonly from: Vec3
  private readonly tall: number
  /** `from` is where their feet are, from the shaft's own middle; `tall` how high their eyes are above them. */
  constructor(way: 'down' | 'up', from: Vec3, tall: number) { this.way = way; this.side = way === 'down' ? 'city' : 'room'; this.from = from; this.tall = Math.max(0.6, Math.min(2.2, tall)) }
  static readonly speed = 2.3
  /** Seconds to step onto the ladder, and off it at the top. */
  static readonly step = 0.6
  /** Where they are put down up in the street: out toward the avenue. */
  static readonly out: Vec3 = [-1.35, 0, 0]
  get over() { return this.time >= Climb.step + this.long + (this.way === 'up' ? Climb.step : 0) }
  private get long() { return MANHOLE.drop / Climb.speed + 0.35 }
  /** Feet, from the middle of the shaft: up from the street in the city, up from the floor in the room. */
  next(seconds: number): { side: Side; feet: Vec3; crossed: boolean } {
    this.time += Math.min(0.1, seconds)
    const { drop, cross } = MANHOLE, ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k) }
    const on = 1 - ease(this.time / Climb.step), off = this.way === 'up' ? ease((this.time - Climb.step - this.long) / Climb.step) : 0
    // An even pace, with a soft start and stop.
    const t = Math.max(0, Math.min(1, (this.time - Climb.step) / this.long)), soft = 0.12, k = t < soft ? t * t / (2 * soft) : t > 1 - soft ? 1 - soft - (1 - t) * (1 - t) / (2 * soft) : t - soft / 2, gone = drop * k / (1 - soft)
    const depth = this.way === 'down' ? gone : drop - gone, side: Side = depth - this.tall < cross ? 'city' : 'room', crossed = side !== this.side
    this.side = side
    return { side, crossed, feet: [this.from[0] * on + Climb.out[0] * off, side === 'city' ? -depth : drop - depth, this.from[2] * on + Climb.out[2] * off] }
  }
}
/** Steps on the ladder by walking to it, once they have been away from it. */
export class Rim {
  private armed = false
  private readonly at: readonly [number, number]
  private readonly near: number
  constructor(at: readonly [number, number], near: number) { this.at = at; this.near = near }
  leave() { this.armed = false }
  step(x: number, z: number): boolean {
    const far = Math.hypot(x - this.at[0], z - this.at[1])
    if (far > this.near + 0.55) this.armed = true
    if (!this.armed || far > this.near) return false
    this.armed = false
    return true
  }
}
