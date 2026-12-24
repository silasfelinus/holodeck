// The bath round the ducks, as lists of simple solids like everything else in Finders
// Keepers. The player stands on a sponge in the middle of it; all of this is beyond
// their own floor. Nothing in it is dangerous. Some of it is patient.
import type { Shape, Vec3 } from '../../../packages/finders-keepers/contract.ts'
import { DUCK, UNDER } from '../../../packages/finders-keepers/rooms/ducks.ts'
import { INK, PAINT } from '../../../packages/finders-keepers/shape.ts'
import type { Geometry } from '../../../packages/finders-keepers/shape.ts'
import { looks } from './huntFarm.ts'

type More = Partial<Shape>
const box = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'box', at, size, color, ...more })
const ball = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'ball', at, size, color, ...more })
const tube = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'tube', at, size, color, ...more })
const ring = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'ring', at, size, color, ...more })
const CREAM = '#fff1cf', RED = '#e0453a', GOLD = '#f2bd2e', AVOCADO = '#9dab45', CHROME = '#c9d3e6', SHADE = '#8f9cb8', FOAM = '#fff7f0', PINK = '#ff9fc0', TEAL = '#2f9f98', ORANGE = '#f08a3c'
export const wander = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
const RAD = Math.PI / 180
const at = (bearing: number, far: number, y = 0): Vec3 => [Math.sin(bearing * RAD) * far, y, Math.cos(bearing * RAD) * far]
/** A few solids, made about a spot of their own that looks along z, set down at a bearing and looking back at the player or so far away from them. */
const stand = (shapes: readonly Shape[], bearing: number, far: number, y = 0, off = 0, size = 1): Shape[] => {
  const yaw = bearing + 180 + off, c = Math.cos(yaw * RAD), s = Math.sin(yaw * RAD), [x0, , z0] = at(bearing, far)
  return shapes.map(shape => { const [x, y_, z] = shape.at; return { ...shape, size: shape.size.map((v, i) => shape.form === 'ring' && i === 2 ? v : v * size) as Vec3, at: [x0 + (x * c + z * s) * size, y + y_ * size, z0 + (z * c - x * s) * size], turn: [shape.turn?.[0] ?? 0, (shape.turn?.[1] ?? 0) + yaw, shape.turn?.[2] ?? 0] } })
}

/** How far the water is below the sponge, and the tub across and along. */
export const BATH = { water: -0.17, wide: 34, long: 46, rim: 9.6 }
/** Where the side of the tub is in this direction. */
export const side = (bearing: number) => 1 / Math.hypot(Math.sin(bearing * RAD) / BATH.wide, Math.cos(bearing * RAD) / BATH.long)
/** The tub itself, from the water up and over its edge. */
export function tub(): Geometry {
  const g: Geometry = { positions: [], normals: [], colors: [], indices: [] }, rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), around = 56
  const rows: readonly (readonly [number, number, string])[] = [[0.93, -1, AVOCADO], [0.975, 3.4, AVOCADO], [1, 8.1, AVOCADO], [1.002, 8.15, INK], [1.004, 8.4, INK], [1.006, 8.45, '#b9c65c'], [1.02, 9.3, '#b9c65c'], [1.06, 9.6, '#c8d46c'], [1.12, 9.4, '#b9c65c'], [1.15, 8.6, INK], [1.152, 8.2, INK]]
  rows.forEach(([out, y, color], r) => {
    const [a, b] = [rows[Math.max(0, r - 1)]!, rows[Math.min(rows.length - 1, r + 1)]!], up = b[1] - a[1], away = (b[0] - a[0]) * 40, long = Math.hypot(up, away) || 1
    for (let i = 0; i < around; i++) { const t = i / around * Math.PI * 2, s = Math.sin(t), c = Math.cos(t); g.positions.push(s * BATH.wide * out, y, c * BATH.long * out); g.normals.push(-s * up / long, away / long, -c * up / long); g.colors.push(...rgb(color), PAINT.plain) }
  })
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < around; i++) { const a = r * around + i, b = r * around + (i + 1) % around, c = a + around, d = b + around; g.indices.push(a, c, b, b, c, d) }
  return g
}
/** The water, in rings that get wider as they get farther off. */
export function water(): Geometry {
  const g: Geometry = { positions: [], normals: [], colors: [], indices: [] }, around = 40, far = [1.6, 4, 9, 18, 30, 50]
  for (const r of far) for (let i = 0; i < around; i++) { const t = i / around * Math.PI * 2; g.positions.push(Math.sin(t) * r, BATH.water, Math.cos(t) * r); g.normals.push(0, 1, 0); g.colors.push(1, 1, 1, PAINT.plain) }
  for (let r = 0; r < far.length - 1; r++) for (let i = 0; i < around; i++) { const a = r * around + i, b = r * around + (i + 1) % around, c = a + around, d = b + around; g.indices.push(a, b, c, b, d, c) }
  return g
}

/** One tap for two temperatures, neither of them right. It has seen a great many baths. */
const TAP: Shape[] = [
  box([0, 0.35, 0], [9, 0.7, 3], CHROME), tube([0, 2.4, 0], [2.6, 4, 2.2], CHROME, { sides: 12 }), ball([0, 4.7, 0.2], [3.1, 2.7, 3.1], CHROME, { sides: 12 }), tube([0, 4.9, 3.4], [1.9, 6, 1.7], CHROME, { turn: [96, 0, 0], sides: 11 }), ball([0, 4.6, 6.3], [2, 2, 2], CHROME, { sides: 11 }), tube([0, 3.4, 6.4], [1.7, 2, 1.75], CHROME, { sides: 11 }), ring([0, 2.45, 6.4], [1.95, 0.3, 1], SHADE, { sides: 12 }),
  ...looks([0, 6.1, 1.1], 0.78, 1.5, [0.1, -0.9], '#aab6cf'),
  ...[-1, 1].flatMap(k => [tube([k * 3.5, 1.5, 0], [1.1, 1.8, 0.9], CHROME, { sides: 9 }), ...[0, 90].map(a => tube([k * 3.5, 2.7, 0], [0.55, 3, 0.55], SHADE, { turn: [90, a + 20 * k, 0], sides: 7 })), ball([k * 3.5, 3, 0], [1.3, 0.7, 1.3], k < 0 ? RED : '#3f8fe0', { sides: 10 }), ...[-1, 1].map(j => ball([k * 3.5 + j * 1.4, 2.7, j * k * 0.5], [0.7, 0.7, 0.7], CREAM, { sides: 7 }))]),
]
/** Where its drop comes from, and where that lands. */
export const TAP_AT = { bearing: -37, far: side(-37) + 1.2, drop: at(-37, side(-37) + 1.2 - 6.4, 11.2) }
const bottle = (color: string, cap: string, label: string, high: number, wide: number, look: [number, number]): Shape[] => [
  tube([0, high * 0.4, 0], [wide, high * 0.8, wide * 0.9], color, { sides: 12 }), tube([0, high * 0.85, 0], [wide * 0.9, high * 0.1, wide * 0.4], color, { sides: 12 }), tube([0, high * 0.98, 0], [wide * 0.46, high * 0.16, wide * 0.4], cap, { sides: 10 }),
  tube([0, high * 0.4, 0], [wide * 1.02, high * 0.4, wide * 0.98], label, { sides: 12, bare: true }), ...looks([0, high * 0.47, wide * 0.44], wide * 0.17, wide * 0.24, look, color), box([0, high * 0.31, wide * 0.49], [wide * 0.4, high * 0.02, 0.1], INK, { bare: true }),
]
const BOAT: Shape[] = [
  ball([0, 0.35, 0], [2, 1.5, 4.4], RED, { sides: 12 }), box([0, 0.78, 0], [1.8, 0.24, 3.8], CREAM), box([0, 1.4, -0.3], [1.2, 1.1, 1.6], TEAL), box([0, 2, -0.3], [1.5, 0.16, 1.9], CREAM), tube([0, 2.7, -0.5], [0.62, 1.3, 0.7], ORANGE, { sides: 9 }), tube([0, 2.95, -0.5], [0.69, 0.24, 0.7], INK, { sides: 9 }),
  ...looks([0, 0.5, 2.02], 0.42, 0.62, [0.4, 0.2]), ball([0.1, 3.8, -0.7], [0.8, 0.7, 0.8], FOAM, { sides: 8 }), ball([0.4, 4.6, -1], [1.1, 1, 1.1], FOAM, { sides: 8 }), ball([0.2, 5.6, -1.4], [1.5, 1.3, 1.5], FOAM, { sides: 9 }),
]
const SOAP: Shape[] = [box([0, 0.4, 0], [5, 1.2, 3], PINK), ball([-2.4, 0.4, 0], [1.6, 1.2, 3], PINK, { sides: 10 }), ball([2.4, 0.4, 0], [1.6, 1.2, 3], PINK, { sides: 10 }), box([0, 1.02, 0], [3.6, 0.06, 1.8], '#ffc4d8', { bare: true }), ...[-0.9, 0, 0.9].map(x => box([x, 1.07, 0], [0.24, 0.06, 1.1], '#e87aa4', { bare: true })), ...[[-1.8, 1.1, 1.2, 1.1], [1.6, 1.1, -1.1, 1.4], [2.9, 0.4, 1.6, 1.8], [-3.2, 0.2, -0.8, 1.6]].map(([x, y, z, s]) => ball([x!, y!, z!], [s!, s! * 0.7, s!], FOAM, { sides: 8 }))]
const BRUSH: Shape[] = [box([0, 0.2, 0], [0.9, 0.4, 11], TEAL), box([0, 0.75, 4.2], [0.8, 0.9, 2.4], CREAM), ...[0, 1, 2, 3, 4].map(i => box([0, 1.2, 3.2 + i * 0.5], [0.82, 0.7, 0.3], i % 2 ? '#8fdcf5' : FOAM))]

/** The bath, and what somebody left in it. */
export function bath(): Shape[] {
  const out: Shape[] = []
  // What the player stands on: a sponge, and the foam that has gathered round it.
  out.push(tube([0, -0.13, 0], [4.7, 0.23, 4.86], '#ffb545', { sides: 26 }))
  for (let i = 0; i < 54; i++) { const [x, , z] = at(i * 137.5, 0.6 + 1.72 * Math.sqrt((i + 0.5) / 54)); out.push(tube([x, -0.014, z], [0.09 + wander(i) * 0.13, 0.012, 0.08 + wander(i + 9) * 0.1], i % 3 ? '#e8932e' : '#d97b22', { sides: 7, bare: true, turn: [0, i * 40, 0] })) }
  for (let i = 0; i < 40; i++) { const [x, , z] = at(i * 9 + wander(i) * 5, 2.62 + wander(i + 3) * 0.5), s = 0.24 + wander(i + 6) * 0.4; out.push(ball([x, -0.13, z], [s * 1.3, s * 0.62, s], i % 5 ? FOAM : '#fbe3e8', { sides: 7, turn: [0, i * 71, 0], bare: i % 2 === 1 })) }
  // Drifts of it farther out, like a sea with snow on.
  for (let i = 0; i < 34; i++) { const b = i * 47.3 + wander(i + 20) * 20, d = 6 + wander(i + 60) * 22, [x, , z] = at(b, d), s = 0.8 + d * 0.09 * (0.6 + wander(i + 80)); for (let k = 0; k < 3; k++) out.push(ball([x + (k - 1) * s * 0.7, -0.1, z + (wander(i + k) - 0.5) * s], [s * (1.2 - k * 0.2), s * (0.5 + 0.22 * (k % 2)), s], k === 1 ? FOAM : '#fdeef0', { sides: 8, bare: d > 20 })) }
  out.push(...stand(TAP, TAP_AT.bearing, TAP_AT.far, BATH.rim - 0.4))
  // The chain, from the plug that nobody has pulled so far.
  { const from = side(-62) - 0.2; for (let i = 0; i < 26; i++) { const k = i / 25, [x, , z] = at(-62 + k * 3, from - 5.5 * k ** 1.7); out.push(ring([x, BATH.rim * (1 - k) - 0.1, z], [0.62, 0.15, 1], CHROME, { turn: [i % 2 ? 90 : 20, i * 40, 0], sides: 7 })) } out.push(ball([...at(-62, side(-62) + 0.8, BATH.rim + 0.3)], [1.2, 0.9, 1.2], SHADE, { sides: 9 })) }
  for (const [b, color, cap, label, high, wide, look, off] of [[21, ORANGE, CREAM, '#ffd98a', 13, 5.2, [-0.5, -0.7], 6], [33, '#7a4aa8', GOLD, '#e6c7f2', 9.5, 4.6, [0.7, -0.5], -8], [152, TEAL, RED, '#c8efe6', 14, 5, [0.3, -0.8], 5], [166, '#d8577e', CREAM, '#ffd3dd', 8.5, 5.6, [0.8, -0.2], -6], [207, GOLD, '#7a3b2a', '#fff1cf', 12, 4.6, [-0.6, -0.6], 8], [288, '#5f9e3f', ORANGE, '#e4f0b0', 11, 4.8, [0.2, -0.8], 0]] as const) out.push(...stand(bottle(color, cap, label, high, wide, [...look]), b, side(b) + 3, BATH.rim - 0.5, off))
  out.push(...stand(BOAT, 78, 13.5, BATH.water, 62), ...stand(SOAP, 118, 17, BATH.water, 24), ...stand(BRUSH, 250, 15, BATH.water, 70), ...stand(BOAT, 312, 24, BATH.water, -70, 1.4))
  // Somebody's swimming ring, and somebody's flannel island.
  { const [x, , z] = at(-78, 12.5); for (let i = 0; i < 12; i++) { const a = i * 30 * RAD, r = 1.9; out.push(ball([x + Math.sin(a) * r, 0.1, z + Math.cos(a) * r], [1.35, 1.05, 1.35], i % 3 ? CREAM : RED, { sides: 8, turn: [0, i * 30, 0] })) } }
  return out
}
/** Sticks for the notices, whose middles are at these bearings. */
export const NOTICES = [72, 121, 128, 238, -71] as const
export const sticks = (): Shape[] => NOTICES.flatMap((b, i) => { const [x, , z] = at(b, 3.06); return [tube([x, 0.34, z], [0.07, 1.1, 0.06], i % 2 ? RED : TEAL, { sides: 6 }), ball([x, -0.12, z], [0.62, 0.34, 0.62], i % 2 ? CREAM : ORANGE, { sides: 9 }), ring([x, -0.05, z], [0.62, 0.09, 1], INK, { sides: 9, bare: true })] })

const inked = (shapes: readonly Shape[]) => shapes.map(s => ({ ...s, bare: false }))
/** For ducks that are only there to be looked at: near by with a pen line, far off without. */
export const NEAR_DUCK = inked(UNDER), FAR_DUCK = UNDER
/** The big one. The same duck as all the others, seen from too close; it comes nearer when nobody looks. In a duck's own metres. */
export const BIG_ONE: Shape[] = [...DUCK.map(({ skin: _, ...s }) => ({ ...s, color: s.color === 'tint' ? '#ffd42e' : s.color, sides: Math.max(s.sides ?? 10, 14) })), ...looks([0, 0.046, 0.057], 0.02, 0.026, [0, 0], '#e8b520'), ...[-1, 1].map(k => ball([k * 0.05, -0.02, -0.02], [0.02, 0.046, 0.09], '#f2c024', { sides: 9, turn: [0, k * 7, 0] }))]
/** A submarine, going by the part of it that can be seen. */
export const PERISCOPE: Shape[] = [tube([0, 0.42, 0], [0.16, 1.3, 0.14], GOLD, { sides: 9 }), ball([0, 1.1, 0.02], [0.24, 0.24, 0.24], GOLD, { sides: 9 }), tube([0, 1.11, 0.18], [0.2, 0.22, 0.26], GOLD, { sides: 10, turn: [90, 0, 0] }), tube([0, 1.11, 0.295], [0.21, 0.02, 0.21], INK, { sides: 10, turn: [90, 0, 0] }), ball([0, 1.11, 0.28], [0.19, 0.19, 0.12], '#fff8e6', { sides: 10 }), ball([0.01, 1.11, 0.335], [0.08, 0.1, 0.05], INK, { sides: 8, bare: true }), ball([0, 1.17, 0.285], [0.2, 0.12, 0.13], '#d99a1f', { sides: 10 })]
export const DROP: Shape[] = [ball([0, 0, 0], [0.5, 0.62, 0.5], '#8fdcf5', { sides: 9 }), tube([0, 0.38, 0], [0.34, 0.5, 0.004], '#8fdcf5', { sides: 8 })]
export const RIPPLE: Shape[] = [ring([0, 0, 0], [1, 0.05, 1], '#f2fff8', { sides: 20, bare: true })]
export const BUBBLE: Shape[] = [ball([0, 0, 0], [1, 1, 1], 'tint', { sides: 9 }), ball([-0.2, 0.24, 0.3], [0.24, 0.3, 0.14], '#ffffff', { sides: 6, bare: true })]
/** A slab of soap to lay a thing on, where a location wants one. */
export const slab = (width: number, deep: number, high: number): Shape[] => [box([0, -0.05, 0], [width, 0.1, deep], PINK), tube([0, -high / 2 - 0.05, 0], [0.3, high - 0.1, 0.2], CREAM, { sides: 9 })]
