// The Leviathan (Conductor resonance-worlds t-012, owner design: "A gigantic luminous whale
// emerges during a sustained musical crescendo, swimming overhead and scattering glowing
// plankton"). Thirty-four metres of it, in one mesh; the way it comes, up from the deep past
// the arch, over whoever is there and away into the light behind them; and the line of its
// back at any second, which bends along that way and beats up and down to the tail. All plain
// sums of its age, so that everybody who knows when it began sees the same whale.
import { cross, smooth, unit } from '../space-couch/sculpt.ts'
import type { Shape } from './shapes.ts'
import { ARCH } from './plan.ts'
import type { Vec3 } from './plan.ts'

/** Metres from the nose to the notch of the tail, and at its thickest from side to side. */
export const LONG = 34, WIDE = 6.4
/** Points along its back that the shader is given. */
export const SPINE = 12
/** Places on its way where plankton falls from it. */
export const TRAIL = 12
const TAU = Math.PI * 2, STEP = 0.25
/** It starts this far out and is lost in the light this far behind, along the way to whoever it comes to. */
const FROM = 122, GONE = -98
/** It takes its time overhead. */
const speedAt = (d: number) => 3.1 + 3.6 * smooth(12, 62, Math.abs(d + 6))
/** Metres still to go for its nose, by age, a quarter of a second at a time. */
const AHEAD: number[] = [FROM]
while (AHEAD.at(-1)! > GONE - LONG) AHEAD.push(AHEAD.at(-1)! - speedAt(AHEAD.at(-1)!) * STEP)
/** Seconds from the first light in the deep until the tail has gone. */
export const CROSSING = (AHEAD.length - 1) * STEP
export function aheadAt(age: number): number { const i = Math.max(0, Math.min(AHEAD.length - 1.001, age / STEP)), k = Math.floor(i); return AHEAD[k]! + (AHEAD[k + 1]! - AHEAD[k]!) * (i - k) }
/** How old it is when its nose is there. */
export function ageAt(d: number): number { let k = 0; while (k < AHEAD.length - 2 && AHEAD[k + 1]! > d) k++; return (k + Math.max(0, Math.min(1, (AHEAD[k]! - d) / (AHEAD[k]! - AHEAD[k + 1]!)))) * STEP }
/** Over whom it swims: `to` is where its middle line passes over them. `side`: from the east (1) or the west (-1). */
export type Course = { to: Vec3; side: number }
/** How high over somebody's eyes, and how high and low at all: it never touches a pillar, and never leaves the water. */
const OVER = 11.5, LOWEST = 14.5, HIGHEST = 37
/** It comes to whoever is there, as far as the hall and the water before it go. */
export const courseTo = (eyes: Vec3, seed: number): Course => ({ to: [Math.max(-9, Math.min(9, eyes[0])), Math.max(LOWEST, Math.min(HIGHEST, eyes[1] + OVER)), Math.max(-12, Math.min(26, eyes[2]))], side: seed < 0.5 ? -1 : 1 })
/** For whoever asked for a calmer sea it goes by at a distance, on the side of the hall away from them and as high as the light: nothing that large passes overhead. */
export const besideTo = (eyes: Vec3, seed: number): Course => { const side = eyes[0] > 3 ? -1 : eyes[0] < -3 ? 1 : seed < 0.5 ? -1 : 1; return { to: [side * 34, 26, Math.max(-12, Math.min(26, eyes[2]))], side } }
/** Where its back is when so many metres are still to go. */
export function wayAt({ to, side }: Course, d: number): Vec3 {
  // Up out of the dark, over the arch, level over them, and on up over the southern ridge.
  const z = to[2] + d, deep = smooth(Math.max(24, ARCH.z + 6 - to[2]), 106, d) * (to[1] + 32), arch = 5.4 * Math.exp(-(((z - ARCH.z) / 9) ** 2)) * smooth(26, 16, to[1]), up = smooth(4, 74, -d) * (43 - to[1])
  return [to[0] * smooth(92, 34, Math.abs(d)) + side * 9 * Math.sin(d / 58), to[1] - deep + arch + up, z]
}
const less = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export type Back = { at: Vec3; side: Vec3; up: Vec3 }
/** Its back, nose first: where each point is, and which way is its left and up there. `stroke` counts beats of the tail. */
export function backAt(course: Course, age: number, stroke: number): Back[] {
  const each = LONG / (SPINE - 1), line: Vec3[] = []
  let d = aheadAt(age)
  for (let i = 0; i < SPINE; i++) { const p = wayAt(course, d); line.push(p); const q = wayAt(course, d + 0.5); d += each / (Math.hypot(...less(q, p)) / 0.5) }
  const near = smooth(34, 8, aheadAt(age)) * smooth(-34, -14, aheadAt(age))
  return line.map((p, i) => {
    const u = i / (SPINE - 1), ahead = unit(less(line[Math.max(0, i - 1)]!, line[Math.min(SPINE - 1, i + 1)]!)), flat = unit(cross([0, 1, 0], ahead)), top = cross(ahead, flat)
    // As it comes over them it leans, and one eye looks down.
    const lean = course.side * (0.34 * near + 0.05 * Math.sin(age * 0.31)) * (1 - 0.5 * u), c = Math.cos(lean), s = Math.sin(lean)
    const side: Vec3 = [flat[0] * c + top[0] * s, flat[1] * c + top[1] * s, flat[2] * c + top[2] * s], up: Vec3 = [top[0] * c - flat[0] * s, top[1] * c - flat[1] * s, top[2] * c - flat[2] * s]
    const beat = LONG * (0.006 + 0.062 * u * u) * Math.sin((stroke - u * 0.62) * TAU)
    return { at: [p[0] + top[0] * beat, p[1] + top[1] * beat, p[2] + top[2] * beat] as Vec3, side, up }
  })
}
/** Where plankton leaves it, and how many seconds ago its belly came by there; before that, less than nothing. */
export function trailAt(course: Course, age: number): [number, number, number, number][] {
  return Array.from({ length: TRAIL }, (_, i) => { const d = 30 - i * 5, [x, y, z] = wayAt(course, d); return [x, y - WIDE * 0.42, z, age - ageAt(d - LONG * 0.35)] })
}
/** How much of it can be seen: it comes out of the dark, and goes into the light. */
export const seenAt = (age: number) => smooth(0, 9, age) * smooth(CROSSING - 1, CROSSING - 13, age)
/** 0 to 1, how near it is to whoever it came to. */
export const nearAt = (age: number) => { const d = aheadAt(age); return smooth(30, 4, d) * smooth(-LONG - 14, -LONG + 6, d) }

// ---- What it looks like
/** Half as wide and as high as it is, from nose to tail stock. */
const HALF: readonly (readonly [number, number, number])[] = [[0, 0.08, 0.05], [0.012, 0.3, 0.16], [0.04, 0.5, 0.29], [0.1, 0.68, 0.48], [0.2, 0.86, 0.74], [0.29, 0.96, 0.92], [0.38, 1, 1], [0.48, 0.95, 0.97], [0.58, 0.79, 0.84], [0.68, 0.57, 0.66], [0.78, 0.35, 0.48], [0.87, 0.18, 0.33], [0.94, 0.1, 0.22], [1, 0.07, 0.1]]
export function girth(u: number): [number, number] {
  let k = 0; while (k < HALF.length - 2 && HALF[k + 1]![0] < u) k++
  const a = HALF[k]!, b = HALF[k + 1]!, t = smooth(0, 1, (u - a[0]) / (b[0] - a[0])) * 0.35 + 0.65 * Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0])))
  return [(a[1] + (b[1] - a[1]) * t) * WIDE / 2, (a[2] + (b[2] - a[2]) * t) * WIDE * 0.47]
}
/** What a vertex is part of: `own[0]`; `own[1]` is how far out along a fin it is. */
export const BODY = 0, FIN = 1, FLUKE = 2, EYE = 3
/**
 * The whole of it, looking along z with its nose at 0: x to its left, y up, z back along its length in shares of
 * LONG, which is where on its back a vertex hangs. A colour's fourth number is how much it glows by itself.
 */
export function leviathan(): Shape {
  const s: Shape = { positions: [], normals: [], colors: [], own: [], indices: [] }
  const point = (p: Vec3, n: Vec3, color: readonly [number, number, number, number], own: readonly [number, number]) => { s.positions.push(...p); s.normals.push(...unit(n)); s.colors.push(...color); s.own.push(...own); return s.positions.length / 3 - 1 }
  /** Seen from the side that its normals point to. */
  const face = (...ids: number[]) => { for (let k = 1; k < ids.length - 1; k++) { const [a, b, c] = [ids[0]!, ids[k]!, ids[k + 1]!], at = (i: number): Vec3 => [s.positions[i * 3]!, s.positions[i * 3 + 1]!, s.positions[i * 3 + 2]! * -LONG], n = (i: number): Vec3 => [s.normals[i * 3]!, s.normals[i * 3 + 1]!, s.normals[i * 3 + 2]!], way = cross(less(at(b), at(a)), less(at(c), at(a))); if (dot(way, n(a)) + dot(way, n(b)) + dot(way, n(c)) > 0) s.indices.push(a, c, b); else s.indices.push(a, b, c) } }
  const rows = 36, sides = 26
  for (let r = 0; r <= rows; r++) {
    // Closer together toward the nose, where it is round.
    const u = (r / rows) ** 1.25, [w, h] = girth(u), [w1, h1] = girth(Math.min(1, u + 0.01)), opens = Math.atan2((w1 + h1 - w - h) / 2, 0.01 * LONG)
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * TAU, sx = Math.sin(a), cy = Math.cos(a)
      // Flat over the jaws, a full throat under them, and a ridge toward the tail.
      const low = cy < 0 ? 1 + 0.24 * smooth(0.02, 0.2, u) * smooth(0.6, 0.3, u) : 1 - 0.2 * smooth(0.25, 0.04, u), ridge = cy > 0.9 ? 1 + 0.12 * smooth(0.62, 0.8, u) : 1
      const back = smooth(-0.35, 0.45, cy), tone = [0.5 - 0.4 * back, 0.62 - 0.44 * back, 0.7 - 0.38 * back] as const
      point([sx * w, cy * h * low * ridge, u], [sx / w, cy / (h * low), -0], [tone[0], tone[1], tone[2], 0], [BODY, 0])
      const at = s.normals.length - 3, k_ = Math.cos(opens); s.normals[at] = s.normals[at]! * k_; s.normals[at + 1] = s.normals[at + 1]! * k_; s.normals[at + 2] = Math.sin(opens)
    }
    if (r) for (let k = 0; k < sides; k++) { const w_ = sides + 1, a = (r - 1) * w_ + k; face(a, a + 1, a + w_ + 1, a + w_) }
  }
  /** Something flat, thick along its middle: `row(t)` is its front and back edge that far out. */
  const blade = (steps: number, across: number, own: number, row: (t: number) => { front: Vec3; back: Vec3; thick: number }, up: Vec3) => {
    for (const side of [1, -1]) {
      const first = s.positions.length / 3
      for (let i = 0; i <= steps; i++) { const t = i / steps, { front, back, thick } = row(t); for (let k = 0; k <= across; k++) { const v = k / across, full = Math.sin(Math.PI * v ** 0.7) * thick * side, p: Vec3 = [front[0] + (back[0] - front[0]) * v + up[0] * full, front[1] + (back[1] - front[1]) * v + up[1] * full, front[2] + (back[2] - front[2]) * v], edge = v < 0.02 || v > 0.98 ? 0.9 : 0.1; point(p, [up[0] * side, up[1] * side, (0.5 - v) * 0.8], side * up[1] > 0.3 ? [0.1, 0.18, 0.32, edge] : [0.46, 0.6, 0.68, edge], [own, t]) } }
      for (let i = 0; i < steps; i++) for (let k = 0; k < across; k++) { const w = across + 1, a = first + i * w + k; face(a, a + 1, a + w + 1, a + w) }
    }
  }
  // Long arms, scalloped along the front as a humpback's are.
  for (const e of [-1, 1]) {
    const [w, h] = girth(0.27)
    blade(9, 4, FIN, t => { const out = w * 0.86 + 8.6 * t, wide = (2.0 * (1 - t) ** 0.6 + 0.3) * (1 + 0.08 * Math.sin(t * 21)), z = 0.25 + 0.115 * t ** 1.4; return { front: [e * out, -h * 0.42 - 1.7 * t, z - wide / 2 / LONG], back: [e * (out - 0.2), -h * 0.42 - 1.8 * t, z + wide / 2 / LONG], thick: 0.26 * (1 - t) + 0.03 } }, [e * 0.2, 0.98, 0])
    blade(7, 4, FLUKE, t => ({ front: [e * 5.4 * t, 0, 0.955 + 0.05 * t ** 0.8 + 0.012 * t * t], back: [e * 5.4 * t, 0, 1.005 + 0.028 * Math.sin(t * Math.PI * 0.8) + 0.017 * t * t], thick: 0.24 * (1 - t) + 0.02 }), [0, 1, 0])
    // An eye, low behind the corner of the mouth.
    const [ew, eh] = girth(0.145), first = s.positions.length / 3
    for (let r = 0; r <= 5; r++) for (let k = 0; k <= 9; k++) { const b = Math.PI * (r / 5 - 0.5), a = k / 9 * TAU, n: Vec3 = [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)]; point([e * ew * 0.955 + n[0] * 0.2, -eh * 0.24 + n[1] * 0.24, 0.145 - n[2] * 0.3 / LONG], n, [0.02, 0.03, 0.06, 0], [EYE, 0]) }
    for (let r = 0; r < 5; r++) for (let k = 0; k < 9; k++) { const a = first + r * 10 + k; if (r) face(a, a + 1, a + 11); if (r < 4) face(a, a + 11, a + 10) }
  }
  // The little fin far back.
  blade(3, 2, FIN, t => ({ front: [0, girth(0.7)[1] * 0.9 + 1.3 * t, 0.685 + 0.03 * t], back: [0, girth(0.7)[1] * 0.86 + 1.15 * t, 0.735 + 0.006 * t], thick: 0.1 * (1 - t) + 0.01 }), [1, 0, 0])
  return s
}
