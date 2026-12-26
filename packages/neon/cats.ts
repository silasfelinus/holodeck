// The cats of Neon Neko Underground (Conductor resonance-worlds t-022), all of them light: a
// small one that comes to whoever is quiet and hunts the dot of a pointed finger, the heads
// that float over the floor, nine that run along the roofs, and the one that looks over them.
// Every figure faces +z with its feet at 0. `own` is which part a point belongs to and how far
// along that part it is; the shaders move the parts (apps/client/src/neonShaders.ts).
import { Maker, faced } from '../abyssal/shapes.ts'
import type { Shape } from '../abyssal/shapes.ts'
import { smooth } from '../space-couch/sculpt.ts'
import { cast, join } from './blob.ts'
import type { Blob, Vec3 } from './blob.ts'

const TAU = Math.PI * 2, BOTH = [-1, 1] as const
const unit = (x: number) => Math.max(0, Math.min(1, x))
type Four = readonly [number, number, number, number]
/** Colour of a hologram's point: how light it is, how much of a stripe, how much of what is pink on a cat, and its own light. */
const skin = (light: number, stripe = 0, pink = 0, glow = 0): Four => [light, stripe, pink, glow]

// ---- The small one
export const CAT = { body: 0, head: 1, legs: [2, 3, 4, 5], tail: 6, /** Where parts turn, in its own metres. */ hip: [0, 0.29, -0.17] as Vec3, shoulder: [0, 0.29, 0.15] as Vec3, neck: [0, 0.37, 0.21] as Vec3, rump: [0, 0.33, -0.24] as Vec3 } as const
/** One part along its length: 0 where it hangs, 1 at its tip. */
const TAIL: readonly Vec3[] = [[0, 0.32, -0.23], [0, 0.35, -0.33], [0, 0.43, -0.41], [0, 0.54, -0.44], [0, 0.63, -0.41], [0, 0.68, -0.35]]
const small: Blob[] = [
  { a: [0, 0.3, -0.16], b: [0, 0.31, 0.13], ra: 0.092, rb: 0.086 }, { a: [0, 0.285, 0.16], ra: 0.082 }, { a: [0, 0.32, 0.17], b: [0, 0.4, 0.24], ra: 0.06, rb: 0.052 },
  { a: [0, 0.445, 0.265], ra: 0.09, flat: [1.1, 0.92, 0.98], part: 1 }, { a: [0, 0.418, 0.338], ra: 0.034, flat: [1.35, 0.85, 1], part: 1 },
  ...BOTH.flatMap((s): Blob[] => [
    { a: [s * 0.054, 0.505, 0.255], b: [s * 0.062, 0.53, 0.252], ra: 0.036, rb: 0.028, flat: [1, 1, 0.55], part: 1, melt: 0.03 },
    { a: [s * 0.052, 0.27, 0.15], b: [s * 0.05, 0.05, 0.155], ra: 0.041, rb: 0.022, part: s < 0 ? 2 : 3 }, { a: [s * 0.05, 0.026, 0.172], ra: 0.029, flat: [1, 0.8, 1.2], part: s < 0 ? 2 : 3 },
    { a: [s * 0.052, 0.28, -0.17], b: [s * 0.06, 0.16, -0.14], ra: 0.066, rb: 0.036, part: s < 0 ? 4 : 5 }, { a: [s * 0.06, 0.16, -0.14], b: [s * 0.058, 0.05, -0.2], ra: 0.03, rb: 0.021, part: s < 0 ? 4 : 5 }, { a: [s * 0.058, 0.026, -0.182], ra: 0.029, flat: [1, 0.8, 1.2], part: s < 0 ? 4 : 5 },
  ]),
]
/** How far along its part a point of the small one is. */
function along([, y, z]: Vec3, part: number): number {
  if (part === CAT.body) return unit((z + 0.26) / 0.52)
  if (part === CAT.head) return unit((y - 0.38) / 0.22)
  if (part < CAT.tail) return unit((0.28 - y) / 0.28)
  let best = Infinity, at = 0
  TAIL.forEach((p, i) => { const d = Math.hypot(y - p[1], z - p[2]); if (d < best) { best = d; at = i / (TAIL.length - 1) } })
  return at
}
export function kitten(cell = 0.031): Shape {
  const s = cast({ blobs: small, melt: 0.055, cell }, (p, n, part) => {
    const [x, y, z] = p, stripe = part === CAT.head ? smooth(0.2, 0.7, Math.sin(x * 150)) * smooth(0.46, 0.5, y) * smooth(-0.2, 0.3, n[1]) : part === CAT.tail ? smooth(0.1, 0.6, Math.sin(along(p, part) * 26)) : part === CAT.body ? smooth(0.1, 0.6, Math.sin(z * 62 + Math.abs(x) * 14)) * smooth(-0.35, 0.25, n[1]) : smooth(0.2, 0.7, Math.sin(y * 70)) * smooth(0.3, 0.12, along(p, part) - 0.4)
    return skin(0.55 + 0.35 * unit(n[1] * 0.5 + 0.5) + (part === CAT.head && z > 0.33 ? 0.2 : 0), stripe, 0, 0)
  }, (p, _n, part) => [part, along(p, part)])
  const m = new Maker(); m.at(); ears(m, [0, 0.448, 0.262], 0.1, CAT.head)
  // A tail in a piece of its own, thinner than the mould is fine; eyes, a nose, whiskers.
  const line = Array.from({ length: 15 }, (_, i): Vec3 => { const u = i / 14 * (TAIL.length - 1), k = Math.min(TAIL.length - 2, Math.floor(u)), f = smooth(0, 1, u - k) * 0.4 + (u - k) * 0.6; return [0, 1, 2].map(c => TAIL[k]![c]! + (TAIL[k + 1]![c]! - TAIL[k]![c]!) * f) as Vec3 })
  m.tube(line, t => 0.027 - 0.012 * t, 8, t => skin(0.7, smooth(0.1, 0.6, Math.sin(t * 26)), 0, 0), t => [CAT.tail, t])
  for (const e of BOTH) {
    m.ball([e * 0.042, 0.456, 0.343], [0.024, 0.0265, 0.013], 10, 6, () => skin(1, 0, 0, 1), () => [CAT.head, 0.5])
    m.ball([e * 0.041, 0.456, 0.3545], [0.0065, 0.0195, 0.0045], 6, 4, () => skin(0.02), () => [CAT.head, 0.5])
    for (const up of [-1, 0, 1]) m.tube([[e * 0.03, 0.417 + up * 0.007, 0.352], [e * 0.085, 0.42 + up * 0.018, 0.345], [e * 0.125, 0.414 + up * 0.028, 0.325]], () => 0.0013, 3, () => skin(1, 0, 0, 0.7), () => [CAT.head, 0.5], false)
  }
  m.ball([0, 0.43, 0.372], [0.0095, 0.007, 0.006], 6, 4, () => skin(0.9, 0, 1, 0.4), () => [CAT.head, 0.5])
  return faced(join(s, m.s))
}

// ---- The head: large, for the ones that float and for the one over the roofs. One unit is half its width.
/** Where its eyes are drawn, by the shader, on the front of it. */
export const EYES = { x: 0.43, y: 0.1, wide: 0.27, high: 0.2 } as const
const headBlobs = (at: Vec3, r: number, part: number): Blob[] => {
  const p = (x: number, y: number, z: number): Vec3 => [at[0] + x * r, at[1] + y * r, at[2] + z * r]
  return [
    { a: p(0, 0, 0), ra: 0.96 * r, flat: [1.1, 0.9, 0.92], part }, { a: p(0, 0.02, 0.62), b: p(0, -0.2, 0.84), ra: 0.24 * r, rb: 0.16 * r, part },
    ...BOTH.flatMap((s): Blob[] => [{ a: p(s * 0.6, -0.28, 0.34), ra: 0.45 * r, part }, { a: p(s * 0.17, -0.37, 0.82), ra: 0.25 * r, flat: [1.1, 0.82, 0.9], part }, { a: p(s * 0.64, 0.66, 0), b: p(s * 0.72, 0.86, -0.02), ra: 0.36 * r, rb: 0.24 * r, flat: [1, 1, 0.5], part, melt: 0.26 * r }]), { a: p(0, 0.42, -0.04), ra: 0.6 * r, flat: [1.2, 0.86, 0.95], part },
    { a: p(0, -0.62, 0.66), ra: 0.2 * r, part },
  ]
}
/** What is drawn on a head: a tabby's M on the brow, stripes on the cheeks, pink in the ears. In units of the head, from its middle. */
function headPaint([x, y, z]: Vec3, n: Vec3): Four {
  const ax = Math.abs(x), brow = smooth(0.42, 0.52, y) * smooth(0.98, 0.86, y) * smooth(0.05, 0.4, z), m = brow * smooth(0.35, 0.8, Math.sin(ax * 17 + 1.2)) * smooth(0.62, 0.5, ax)
  const cheek = smooth(0.62, 0.78, ax) * smooth(0.25, 0.1, y) * smooth(-0.62, -0.45, y) * smooth(0.2, 0.7, Math.sin((y + ax * 0.35) * 21)) * smooth(-0.3, 0.1, z)
  const nose = smooth(0.13, 0.08, Math.hypot(x * 0.8, (y + 0.17) * 1.25)) * smooth(0.6, 0.8, z)
  return skin(0.5 + 0.32 * unit(n[1] * 0.5 + 0.5) + 0.2 * smooth(0.6, 0.95, z), Math.max(m, cheek), nose, 0)
}
/** Ears that end in a point, which a mould this coarse cannot give them. */
export function ears(m: Maker, at: Vec3, r: number, part: number) {
  const rows = 7, sides = 12
  for (const s of BOTH) {
    const first = m.s.positions.length / 3
    for (let i = 0; i <= rows; i++) for (let k = 0; k <= sides; k++) {
      const t = i / rows, a = k / sides * TAU, wide = 0.40 * (1 - t) ** 0.8 * (1 + 0.25 * t), deep = 0.17 * (1 - t) ** 0.7, c = Math.cos(a), x = Math.sin(a), hollow = c > 0 ? 0.75 * smooth(0.05, 0.4, t) * (1 - x * x) : 0
      const p: Vec3 = [at[0] + (s * (0.60 + 0.34 * t) + x * wide) * r, at[1] + (0.62 + 0.92 * t) * r, at[2] + (-0.02 - 0.06 * t + c * deep * (1 - 1.5 * hollow)) * r]
      m.point(p, [x * 0.9, 0.25, c * 0.9], skin(0.5 + 0.35 * t, 0, c > 0.2 ? smooth(0.12, 0.3, t) * smooth(0.95, 0.8, t) * smooth(0.95, 0.6, Math.abs(x)) : 0, 0), [part, part ? 1 : 0])
    }
    const w = sides + 1; for (let i = 0; i < rows; i++) for (let k = 0; k < sides; k++) { const a = first + i * w + k; m.face(a, a + 1, a + w + 1, a + w) }
  }
}
export function whiskers(m: Maker, at: Vec3, r: number, thick: number, part: number) {
  for (const s of BOTH) for (const up of [-1, 0, 1]) m.tube([0, 0.45, 1].map(t => [at[0] + s * (0.42 + 1.05 * t) * r, at[1] + (-0.38 + up * (0.05 + 0.24 * t) - 0.1 * t * t) * r, at[2] + (0.92 - 0.42 * t * t) * r] as Vec3), t => thick * (1 - 0.7 * t), 4, () => skin(1, 0, 0, 0.8), () => [part, 0], false)
}
export function catHead(cell = 0.115): Shape {
  const m = new Maker(); m.at(); whiskers(m, [0, 0, 0], 1, 0.014, 1); ears(m, [0, 0, 0], 1, 1)
  return faced(join(cast({ blobs: headBlobs([0, 0, 0], 1, 1), melt: 0.2, cell }, (p, n) => headPaint(p, n), () => [1, 0]), m.s))
}

// ---- The Neon Cat God
/** In its own metres, looking along +z over the roofs: its head, what its head turns on, the elbow of the paw that beckons, and the light round its head. */
export const GOD = { head: [0, 16.6, 3.4] as Vec3, half: 5.1, neck: [0, 11.6, 0.6] as Vec3, elbow: [7.3, 9.4, 4.2] as Vec3, halo: { at: [0, 17.4, -1.4] as Vec3, radius: 10.4 }, bell: [0, 9.7, 5] as Vec3, parts: { body: 0, head: 1, paw: 2, tail: 3, halo: 4, bell: 5 }, tall: 28 } as const
const TAILS = BOTH.map(s => [[s * 1.6, 1, -4], [s * 5.5, 3, -6.5], [s * 10.2, 8, -7], [s * 12, 14, -6.6], [s * 10.8, 19.5, -6.2], [s * 12.6, 24, -6], [s * 15, 25.6, -5.8]] as Vec3[])
export function catGod(cell = 0.8): Shape {
  const { head, half, bell, halo, parts } = GOD
  const blobs: Blob[] = [
    ...headBlobs(head, half, parts.head),
    { a: [0, 12.4, 1.6], b: [0, 8.4, 0], ra: 3.3, rb: 4.3 }, { a: [0, 6, -0.6], b: [0, 1, -1.6], ra: 4.9, rb: 5.2, flat: [1.08, 1, 0.85] }, { a: [0, 8.6, 2.6], ra: 2.5 },
    // One paw on the roofs, the other raised.
    { a: [-4.4, 8, 0.6], b: [-5.4, 8.3, 7.6], ra: 2.4, rb: 1.5 }, { a: [-5.4, 8.1, 9.6], ra: 1.75, flat: [1.05, 0.8, 1.3] },
    { a: [4.4, 8.4, 0.6], b: [7.3, 9.2, 4.2], ra: 2.4, rb: 1.65 },
    { a: [7.3, 9.4, 4.2], b: [7.7, 14.2, 5.4], ra: 1.6, rb: 1.35, part: parts.paw, melt: 0.7 }, { a: [7.75, 15.9, 5.9], ra: 1.85, flat: [1.08, 1.12, 0.85], part: parts.paw, melt: 0.7 },
    ...TAILS.flatMap(line => line.slice(1).map((b, i): Blob => ({ a: line[i]!, b, ra: 1.3 - i * 0.12, rb: 1.18 - i * 0.12, part: parts.tail, melt: 0.6 }))),
  ]
  const alongTail = (p: Vec3) => { const line = TAILS[p[0] < 0 ? 0 : 1]!; let best = Infinity, at = 0; for (let i = 0; i < 40; i++) { const t = i / 39 * (line.length - 1), k = Math.min(line.length - 2, Math.floor(t)), q = [0, 1, 2].map(c => line[k]![c]! + (line[k + 1]![c]! - line[k]![c]!) * (t - k)), d = Math.hypot(p[0] - q[0]!, p[1] - q[1]!, p[2] - q[2]!); if (d < best) { best = d; at = i / 39 } } return at }
  const s = cast({ blobs, melt: 1.5, cell }, (p, n, part) => {
    if (part === parts.head) return headPaint(p.map((v, i) => (v - head[i]!) / half) as Vec3, n)
    const [x, y, z] = p, light = 0.45 + 0.35 * unit(n[1] * 0.5 + 0.5)
    if (part === parts.tail) return skin(light, smooth(0.1, 0.6, Math.sin(alongTail(p) * 34)), 0, 0)
    // The pads of the paw that is held up to whoever is there.
    if (part === parts.paw) { const pad = n[2] > 0.1 ? Math.max(smooth(0.72, 0.6, Math.hypot(x - 7.75, (y - 15.3) * 1.15)), ...[-0.95, -0.33, 0.33, 0.95].map(o => smooth(0.36, 0.27, Math.hypot(x - 7.75 - o, y - 16.65 + o * o * 0.42)))) : 0; return skin(light, smooth(0.2, 0.7, Math.sin(y * 2.6)) * smooth(14, 13, y), pad, 0) }
    return skin(light, Math.max(smooth(0.25, 0.75, Math.sin(y * 2.3 + Math.abs(x) * 0.8)) * smooth(2.2, 3.4, Math.abs(x)), z > 5.5 ? smooth(0.2, 0.7, Math.sin(z * 2.6)) * smooth(8.4, 7.6, z) : 0), 0, 0)
  }, (p, _n, part) => [part, part === parts.tail ? alongTail(p) : part === parts.head ? 1 : smooth(10.4, 13.2, p[1]) * (part ? 0 : 1)])
  const m = new Maker(); m.at(); whiskers(m, head, half, 0.075, parts.head); ears(m, head, half, parts.head)
  // A collar with a bell, and round its head a ring in twelve pieces, one for each note, C at the top.
  m.at([0, 10.9, 0.95], 0, 0).lathe([[3.95, -0.45], [4.15, -0.3], [4.15, 0.3], [3.95, 0.45]], 34, () => skin(0.85, 0, 0.9, 0.5), () => [parts.body, 0.2])
  m.at(bell).lathe([[0.001, -1.05], [0.62, -0.95], [1.02, -0.4], [1.08, 0.05], [1.08, 0.2], [0.98, 0.5], [0.55, 0.95], [0.001, 1.05]], 20, r => skin(1, r === 3 || r === 4 ? 1 : 0, 0, 0.55), () => [parts.bell, 0])
  for (let note = 0; note < 12; note++) {
    const from = note / 12 * TAU + 0.05, to = (note + 1) / 12 * TAU - 0.05
    const arc = (r: number) => Array.from({ length: 8 }, (_, i): Vec3 => { const a = from + (to - from) * i / 7; return [halo.at[0] + Math.sin(a) * r, halo.at[1] + Math.cos(a) * r, halo.at[2]] })
    m.at().tube(arc(halo.radius), () => 0.2, 6, () => skin(1, 0, 0, 1), () => [parts.halo, note]).tube(arc(halo.radius + 0.85), () => 0.07, 4, () => skin(1, 0, 0, 0.7), () => [parts.halo, note], false)
    const a = (from + to) / 2; m.ball([halo.at[0] + Math.sin(a) * (halo.radius + 1.9), halo.at[1] + Math.cos(a) * (halo.radius + 1.9), halo.at[2]], [0.34, 0.34, 0.34], 8, 6, () => skin(1, 0, 0, 1), () => [parts.halo, note])
  }
  return faced(join(s, m.s))
}
