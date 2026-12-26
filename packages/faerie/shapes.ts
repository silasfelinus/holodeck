// The glen's shapes, made in code with the modeller the ocean was made with. A vertex has a
// colour, whose fourth number is how much it glows, and two numbers of its own for the shaders:
// for what stands still, whose light it is (LIT) and how far along that light it lies; for what
// grows, how far it sways and how far up it is.
import { Maker, faced, shape } from '../abyssal/shapes.ts'
import type { Shape } from '../abyssal/shapes.ts'
import { cross, seeded, smooth, unit } from '../space-couch/sculpt.ts'
import { ARCH, CAPS, GLEN, LANTERNS, OAK, POOL, PUFFS, SEATS, STONES, ground, noise } from './plan.ts'
import type { Vec3 } from './plan.ts'

export { triangles } from '../abyssal/shapes.ts'
export type { Shape } from '../abyssal/shapes.ts'
/** Whose light a glowing vertex has: 0 to 11 a note's, 12 to 23 a mushroom's of the trail, and these. */
export const LIT = { none: -1, cap: 12, vein: 30, stone: 31, always: 32 } as const
type Paint = readonly [number, number, number, number]
type Own = readonly [number, number]
const TAU = Math.PI * 2, none: Own = [LIT.none, 0]
const BARK: Vec3 = [0.42, 0.33, 0.29], MOSS: Vec3 = [0.30, 0.50, 0.24], WOOD: Vec3 = [0.62, 0.44, 0.29], RING: Vec3 = [0.80, 0.62, 0.40], STONE: Vec3 = [0.50, 0.55, 0.56], CREAM: Vec3 = [0.96, 0.90, 0.78], AMBER: Vec3 = [1, 0.74, 0.36], JADE: Vec3 = [0.52, 0.98, 0.72], ROSE: Vec3 = [1, 0.68, 0.80]
const paint = (c: Vec3, glow = 0, k = 1): Paint => [c[0] * k, c[1] * k, c[2] * k, glow]
const blend = (a: Vec3, b: Vec3, t: number): Vec3 => [0, 1, 2].map(i => a[i]! + (b[i]! - a[i]!) * t) as Vec3

/** The ground: moss in the clearing, leaf mould under the trees, and nothing under the pool's water but the hollow. */
export function floor(sides = 96): Shape {
  const s = shape(), rings = [0]
  for (let r = 1.2; r < 66; r += Math.max(0.95, r * 0.062)) rings.push(r)
  rings.forEach((r, i) => {
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r, y = ground(x, z), e = 0.35, n = unit([ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)])
      const lush = smooth(0.25, 0.7, noise(x * 0.23 + 3, z * 0.23)), mould = smooth(14, 27, r + 6 * noise(x * 0.3, z * 0.3 + 40)), path = Math.min(...STONES.map(p => Math.hypot(p.at[0] - x, p.at[2] - z))), worn = smooth(1.05, 0.35, path) * 0.6, wet = smooth(POOL.wide + 0.7, POOL.wide - 0.1, Math.hypot(x - POOL.at[0], z - POOL.at[2]))
      let c = blend([0.21, 0.37, 0.19], [0.33, 0.50, 0.22], lush); c = blend(c, [0.17, 0.25, 0.17], mould); c = blend(c, [0.40, 0.35, 0.24], worn); c = blend(c, [0.12, 0.20, 0.20], wet)
      s.positions.push(x, y - 0.004, z); s.normals.push(...n); s.colors.push(...c, 0); s.own.push(...none)
    }
    if (i) for (let k = 0; k < sides; k++) { const w = sides + 1, a = (i - 1) * w + k; if (i > 1) s.indices.push(a, a + w, a + 1); s.indices.push(a + 1, a + w, a + w + 1) }
  })
  return faced(s)
}

/** Bark that is furrowed upward, with moss on whatever looks at the sky. */
const bark = (k: number, moss = 0): Paint => paint(blend(BARK, MOSS, moss), 0, k)
/** A line of light that climbs a trunk: `along` 0 at the root to 1 at the top. */
function vein(m: Maker, path: readonly Vec3[], thick: number) { m.at().tube(path, t => thick * (1 - 0.6 * t), 3, () => paint(AMBER, 1), t => [LIT.vein, t], false) }

/** A great tree; the coarse one is for those that are only seen between the others. */
export function tree(coarse = false): Shape {
  const m = new Maker(), any = seeded(coarse ? 5 : 9), tall = coarse ? 13 : 14.6, sides = coarse ? 8 : 13
  const rings = coarse ? [[1.5, -0.6], [0.95, 1.4], [0.75, 6], [0.58, 10], [0.12, tall]] as const : [[2.05, -0.6], [1.5, 0.25], [1.12, 1.1], [0.94, 2.6], [0.84, 5], [0.8, 8], [0.66, 10.5], [0.40, 12.8], [0.06, tall]] as const
  const swell = (t: number, row: number) => 1 + (row < 3 ? 0.24 * (3 - row) / 3 : 0.05) * Math.sin(t * 5 + 0.8) + 0.06 * Math.sin(t * 11 + row)
  m.at().lathe(rings, sides, (row, t) => bark(0.86 + 0.16 * Math.sin(t * 9), row < 3 ? 0.55 * Math.max(0, Math.sin(t + 2)) : 0.25 * Math.max(0, Math.sin(t + 2) - 0.3)), () => none, { bump: swell })
  if (coarse) return faced(m.s)
  // Roots that let one another through, and three boughs that leave below the crown.
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + any(), long = 2.2 + any() * 1.3, bow = (any() - 0.5) * 1.2, p = (t: number): Vec3 => { const r = 0.9 + long * t; return [Math.sin(a + bow * t * 0.5) * r, 0.62 * (1 - t) ** 1.5 + 0.10 * Math.sin(t * 7 + i) - 0.12 * t, Math.cos(a + bow * t * 0.5) * r] }; m.tube([0, 0.3, 0.6, 1].map(p), t => 0.36 * (1 - 0.8 * t), 6, t => bark(0.94, 0.5 * (1 - t)), () => none) }
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 1 + any(), y = 8.6 + any() * 2, long = 3 + any() * 1.6; m.tube([0, 0.35, 0.7, 1].map((t): Vec3 => [Math.sin(a + t * 0.4) * (0.5 + long * t), y + 1.7 * t ** 1.4, Math.cos(a + t * 0.4) * (0.5 + long * t)]), t => 0.27 * (1 - 0.72 * t), 5, () => bark(0.9, 0.2), () => none) }
  // Four veins that wind up it, dark until the music climbs.
  for (let i = 0; i < 4; i++) { const a0 = i / 4 * TAU + 0.4; vein(m, Array.from({ length: 13 }, (_, k): Vec3 => { const t = k / 12, y = 0.3 + t * 9.6, a = a0 + 0.55 * Math.sin(t * 4 + i * 2) + t * 0.5; let r = 0.8; for (let q = 1; q < rings.length; q++) if (y <= rings[q]![1]) { const [r0, y0] = rings[q - 1]!, [r1, y1] = rings[q]!; r = r0 + (r1 - r0) * (y - y0) / (y1 - y0); r *= swell(a, q - 1) + (swell(a, q) - swell(a, q - 1)) * (y - y0) / (y1 - y0); break } return [Math.sin(a) * (r + 0.012), y, Math.cos(a) * (r + 0.012)] }), 0.085) }
  // Brackets of fungus, each a note.
  for (let i = 0; i < 4; i++) { const a = 0.9 + i * 0.32, y = 1.5 + i * 0.55; m.at([Math.sin(a) * 0.93, y, Math.cos(a) * 0.93], a).lathe([[0.3 - i * 0.03, 0], [0.33 - i * 0.03, 0.04], [0.2, 0.09], [0.01, 0.11]], 7, r => r < 2 ? paint(CREAM, 0.85) : paint([0.80, 0.52, 0.34]), r => r < 2 ? [(i * 4) % 12, 1] : none, { from: -Math.PI / 2, to: Math.PI / 2 }) }
  return faced(m.s)
}

/** The Ancient Oak, with the face it has had for longer than anybody has been coming here. */
export function oak(): Shape {
  const m = new Maker(), any = seeded(41), R = OAK.radius, at: Vec3 = [OAK.at[0], 0, OAK.at[2]]
  const rings = [[R * 1.75, -0.8], [R * 1.36, 0.3], [R * 1.12, 1.3], [R, 2.6], [R * 0.97, 3.6], [R * 0.99, 4.6], [R * 0.92, 5.8], [R * 0.86, 7.4], [R * 0.84, 9.4], [R * 0.95, 11.6], [R * 0.7, 14], [R * 0.3, OAK.tall]] as const
  // Its front is at t = PI. The brow stands out, the eyes lie back under it, and the cheeks are round.
  const face = (t: number, y: number) => { const f = t - Math.PI, side = Math.abs(f); return 0.115 * Math.exp(-(((y - 5.75) / 0.5) ** 2)) * Math.exp(-((side / 0.62) ** 4)) - 0.075 * Math.exp(-(((y - 4.6) / 0.6) ** 2)) * Math.exp(-(((side - 0.37) / 0.2) ** 2)) + 0.12 * Math.exp(-(((y - 3.4) / 0.7) ** 2)) * Math.exp(-(((side - 0.42) / 0.24) ** 2)) + 0.2 * Math.exp(-(((y - 3.75) / 0.75) ** 2)) * Math.exp(-((f / 0.12) ** 2)) }
  const bump = (t: number, y: number) => 1 + (y < 1.6 ? 0.2 * (1.6 - y) / 2 * Math.sin(t * 7 + 0.4) : 0) + 0.028 * Math.sin(t * 17 + y * 0.6) + 0.022 * Math.sin(t * 29 - y) + face(t, y)
  const rows: [number, number][] = []; for (let q = 1; q < rings.length; q++) { const [r0, y0] = rings[q - 1]!, [r1, y1] = rings[q]!, n = y0 > 2.4 && y1 < 6.5 ? 4 : 2; for (let k = 0; k < n; k++) rows.push([r0 + (r1 - r0) * k / n, y0 + (y1 - y0) * k / n]) } rows.push([...rings.at(-1)!])
  m.at(at).lathe(rows, 60, (row, t) => { const y = rows[row]![1], cut = bump(t, y), deep = smooth(0.95, 1.05, cut); return bark((0.62 + 0.5 * deep) * (y > 9 ? 0.85 : 1), 0.5 * smooth(0.35, 0.75, noise(t * 2.2, y * 0.35)) * (y < 3 ? 1 : 0.55)) }, () => none, { bump: (t, row) => bump(t, rows[row]![1]) })
  const skin = (t: number, y: number, out = 0.02): Vec3 => { let r = R; for (let q = 1; q < rings.length; q++) if (y <= rings[q]![1]) { const [r0, y0] = rings[q - 1]!, [r1, y1] = rings[q]!; r = r0 + (r1 - r0) * (y - y0) / (y1 - y0); break } r = r * bump(t, y) + out; return [at[0] + Math.sin(t) * r, y, at[2] + Math.cos(t) * r] }
  // A mouth like a crack that has healed, and a beard of moss under it.
  m.at().tube(Array.from({ length: 13 }, (_, i) => { const u = i / 12 * 2 - 1; return skin(Math.PI + u * 0.42, 2.62 + 0.2 * u * u, 0.0) }), t => 0.075 * Math.sin(Math.PI * (0.1 + 0.8 * t)), 6, () => paint([0.13, 0.09, 0.08]), () => none, false)
  for (let i = 0; i < 30; i++) { const u = (i % 10) / 9 * 2 - 1, row = Math.floor(i / 10), a = skin(Math.PI + u * (0.46 - row * 0.05), 2.42 - row * 0.3, 0.05), long = (0.95 - 0.55 * u * u) * (1 - row * 0.12); m.tube([a, [a[0] * 1.01, a[1] - long * 0.5, a[2] - 0.14], [a[0] * 0.99, a[1] - long, a[2] - 0.06]], t => 0.09 * (1 - 0.85 * t), 4, t => paint(blend(MOSS, [0.50, 0.66, 0.34], t), 0, 0.8 + 0.25 * any()), () => none, false) }
  // Two brows of older bark over the eyes.
  for (const s of [-1, 1]) m.tube([0, 0.25, 0.5, 0.75, 1].map(u => skin(Math.PI + s * (0.13 + 0.5 * u), 5.42 + 0.34 * Math.sin(u * 2.4) - 0.22 * u, 0.02)), t => 0.24 * Math.sin(Math.PI * (0.14 + 0.72 * t)), 7, () => bark(1.02, 0.35), () => none)
  // Roots one could sit between.
  for (let i = 0; i < 9; i++) { const a = Math.PI + (i - 4) * 0.62 + (i === 4 ? 0.33 : 0), long = 2.6 + any() * 2.4, bow = (any() - 0.5) * 0.7, thick = 0.62 + any() * 0.22; m.tube([0, 0.25, 0.5, 0.75, 1].map((t): Vec3 => { const r = R * 1.05 + long * t, b = a + bow * t * 0.5; return [at[0] + Math.sin(b) * r, 1.1 * (1 - t) ** 1.7 + 0.12 * Math.sin(t * 6 + i) - 0.2 * t, at[2] + Math.cos(b) * r] }), t => thick * (1 - 0.82 * t), 8, t => bark(0.95, 0.55 * (1 - 0.6 * t)), () => none) }
  // Boughs over the glen.
  for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.5, long = 7 + 3 * any(), y = 9.4 + any() * 1.6; m.tube([0, 0.2, 0.4, 0.6, 0.8, 1].map((t): Vec3 => [at[0] + Math.sin(a + 0.3 * Math.sin(t * 3 + i)) * (R * 0.7 + long * t), y + 3.4 * t ** 0.8 - 0.9 * t * t, at[2] + Math.cos(a + 0.3 * Math.sin(t * 3 + i)) * (R * 0.7 + long * t)]), t => 0.8 * (1 - 0.82 * t), 7, () => bark(0.86, 0.3), () => none) }
  // Its veins: round the face and up into every bough.
  for (let i = 0; i < 11; i++) { const a0 = Math.PI + (i - 5) * 0.4 + (Math.abs(i - 5) < 2 ? Math.sign(i - 5) * 0.34 : 0); if (i === 5) continue; vein(m, Array.from({ length: 17 }, (_, k) => { const t = k / 16, y = 0.35 + t * 11; return skin(a0 + 0.13 * Math.sin(t * 9 + i * 2), y, 0.0) }), 0.085) }
  vein(m, Array.from({ length: 10 }, (_, k) => { const t = k / 9; return skin(Math.PI + 0.05 * Math.sin(t * 8), 6.1 + t * 5.2, 0) }), 0.09)
  return faced(m.s)
}
/** One eye, as a plate over the bark; its lids, and where it looks, are drawn (faerieShaders.ts). Its own two numbers are across and up, -1 to 1. */
export function eye(): Shape {
  const m = new Maker(), n = 6, ids: number[][] = []
  m.at()
  for (let j = 0; j <= n; j++) ids.push(Array.from({ length: n + 1 }, (_, i) => { const u = i / n * 2 - 1, v = j / n * 2 - 1, out = 0.24 * Math.sqrt(Math.max(0, 1 - 0.62 * u * u - 0.38 * v * v)); return m.point([u * 0.62, v * 0.5, -out], [u * 0.5, v * 0.5, -1], paint(CREAM, 1), [u, v]) }))
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) m.face(ids[j]![i]!, ids[j]![i + 1]!, ids[j + 1]![i + 1]!, ids[j + 1]![i]!)
  return faced(m.s)
}

/** A clump of leaves: a ball with a surface like a cloud, and loose leaves that stand off it. */
export function clump(leaves = 62, seed = 3): Shape {
  const m = new Maker(), any = seeded(seed), lumps: Vec3[] = Array.from({ length: 9 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 9, r = Math.sqrt(1 - y * y); return [Math.sin(i * 2.4) * r, y, Math.cos(i * 2.4) * r] }), puff = (d: Vec3) => 0.74 + 0.26 * Math.max(...lumps.map(l => smooth(0.55, 1, d[0] * l[0] + d[1] * l[1] + d[2] * l[2])))
  m.at().ball([0, 0, 0], [0.94, 0.74, 0.94], 10, 6, up => paint([1, 1, 1], 0, 0.62 + 0.38 * smooth(-0.8, 0.8, up)), up => [0.05, 0.5 + up * 0.5], puff)
  for (let i = 0; i < leaves; i++) {
    const y = 1 - 1.7 * any(), r = Math.sqrt(Math.max(0, 1 - y * y)), a = any() * TAU, d: Vec3 = [Math.sin(a) * r, y, Math.cos(a) * r], out = puff(d) * (0.96 + any() * 0.16), at: Vec3 = [d[0] * 0.94 * out, d[1] * 0.74 * out, d[2] * 0.94 * out], side = unit(cross(d, [any() - 0.5, 0.4, any() - 0.5])), up = unit(cross(side, d)), size = 0.075 + any() * 0.075, k = 0.72 + 0.46 * smooth(-0.6, 0.9, y) + any() * 0.14
    const p = (u: number, v: number): Vec3 => [at[0] + side[0] * u * size + (up[0] + d[0] * 0.5) * v * size * 1.7, at[1] + side[1] * u * size + (up[1] + d[1] * 0.5) * v * size * 1.7, at[2] + side[2] * u * size + (up[2] + d[2] * 0.5) * v * size * 1.7], own: Own = [0.09, y]
    m.face(m.point(p(0, 0), d, paint([1, 1, 1], 0, k * 0.86), own), m.point(p(0.55, 0.45), d, paint([1, 1, 1], 0, k), own), m.point(p(0, 1), d, paint([1, 1, 1], 0.12, k * 1.1), own), m.point(p(-0.55, 0.45), d, paint([1, 1, 1], 0, k), own))
  }
  return m.s
}

/** A crown that is only seen from far off: the same leaves with less in them. */
export function crown(): Shape {
  const m = new Maker(), any = seeded(17), puff = (d: Vec3) => 0.86 + 0.14 * Math.sin(d[0] * 4 + 1) * Math.cos(d[2] * 3 + d[1] * 4)
  m.at().ball([0, 0, 0], [0.98, 0.70, 0.98], 9, 5, up => paint([1, 1, 1], 0, 0.60 + 0.40 * smooth(-0.8, 0.8, up)), up => [0.03, 0.5 + up * 0.5], puff)
  for (let i = 0; i < 12; i++) { const y = 0.9 - 1.3 * any(), r = Math.sqrt(1 - y * y), a = any() * TAU, d: Vec3 = [Math.sin(a) * r, y, Math.cos(a) * r], c = Math.cos(a), s = Math.sin(a), k = 0.13 + 0.08 * any(), at: Vec3 = [d[0] * 0.95, d[1] * 0.70, d[2] * 0.95]; m.face(m.point(at, d, paint([1, 1, 1], 0, 0.8), [0.05, y]), m.point([at[0] + c * k * 0.6 + d[0] * k, at[1] + k * 0.5, at[2] - s * k * 0.6 + d[2] * k], d, paint([1, 1, 1], 0.12, 1.05), [0.05, y]), m.point([at[0] - c * k * 0.6 + d[0] * k, at[1] + k * 0.7, at[2] + s * k * 0.6 + d[2] * k], d, paint([1, 1, 1], 0.12, 1.1), [0.05, y])) }
  return m.s
}
/** A tuft of grass; one in seven has a small star of a flower in it, which is lit by a note. */
export function tuft(): Shape {
  const m = new Maker(), any = seeded(8); m.at()
  for (let i = 0; i < 9; i++) {
    // Three long blades that bend, and six short ones about them that are one triangle each.
    const a = i * 2.4, long = i % 3 === 0, r = 0.03 + any() * (long ? 0.06 : 0.17), tall = long ? 0.24 + any() * 0.14 : 0.13 + any() * 0.13, lean = 0.05 + any() * 0.11, x = Math.sin(a) * r, z = Math.cos(a) * r, sx = Math.cos(a * 1.7) * 0.011, sz = Math.sin(a * 1.7) * 0.011, n: Vec3 = [Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4]
    const mid: Vec3 = [x + Math.sin(a) * lean * 0.35, tall * 0.55, z + Math.cos(a) * lean * 0.35], low = [m.point([x - sx, -0.02, z - sz], n, paint([1, 1, 1], 0, 0.5), [0, 0]), m.point([x + sx, -0.02, z + sz], n, paint([1, 1, 1], 0, 0.5), [0, 0])], up = [m.point([mid[0] - sx * 0.8, mid[1], mid[2] - sz * 0.8], n, paint([1, 1, 1], 0, 0.86), [0.05, 0.5]), m.point([mid[0] + sx * 0.8, mid[1], mid[2] + sz * 0.8], n, paint([1, 1, 1], 0, 0.86), [0.05, 0.5])], tip = m.point([x + Math.sin(a) * lean, tall, z + Math.cos(a) * lean], n, paint([1.12, 1.1, 0.9], 0, 1.1), [0.13, 1])
    if (long) { m.face(low[0]!, low[1]!, up[1]!, up[0]!); m.face(up[0]!, up[1]!, tip) } else m.face(low[0]!, low[1]!, tip)
  }
  return m.s
}
/** A fern: seven fronds that lie rolled up until the music opens them. */
export function fern(): Shape {
  const m = new Maker(); m.at()
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU + 0.3 * Math.sin(i * 3), long = 0.95 + 0.25 * Math.sin(i * 1.7), across: Vec3 = [Math.cos(a), 0, -Math.sin(a)], rows: number[][] = []
    for (let k = 0; k <= 5; k++) { const t = k / 5, r = long * (0.12 * t + 0.88 * t ** 1.25), y = 0.95 * Math.sin(Math.min(1, t * 1.12) * 1.95) * 0.72, wide = 0.19 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) * (k % 2 ? 1 : 0.58), at: Vec3 = [Math.sin(a) * r, y, Math.cos(a) * r], n: Vec3 = [Math.sin(a) * -0.3, 1, Math.cos(a) * -0.3], c = paint([1, 1, 1], 0.05 * t, 0.6 + 0.5 * t), own: Own = [0.12 * t * t, t]; rows.push([-1, 0, 1].map(s => m.point([at[0] + across[0] * wide * s, at[1] + (s ? -0.05 : 0.02), at[2] + across[2] * wide * s], n, c, own))) }
    for (let k = 0; k < 5; k++) for (const s of [0, 1]) m.face(rows[k]![s]!, rows[k]![s + 1]!, rows[k + 1]![s + 1]!, rows[k + 1]![s]!)
  }
  return m.s
}
/** A bellflower, shut, with where each point goes as it opens (`opened`), a stem, two leaves and a heart that glows. */
export function bellflower(): Shape & { opened: number[] } {
  const m = new Maker(), opened: number[] = [], H = 0.44, shut = [[0.016, 0], [0.050, 0.05], [0.050, 0.12], [0.008, 0.2]] as const, wide = [[0.018, 0], [0.078, 0.058], [0.152, 0.082], [0.215, 0.03]] as const
  const put = (p: Vec3, q: Vec3, n: Vec3, c: Paint, own: Own) => { opened.push(...q); return m.point(p, n, c, own) }
  m.at()
  const still = (p: Vec3, n: Vec3, c: Paint, own: Own) => put(p, p, n, c, own)
  // The stem bows a little; whatever is on it goes with it.
  const bow = (y: number): Vec3 => [0.05 * Math.sin(y / H * 1.6), y, 0]
  for (const turn of [0, Math.PI / 2]) { const rows = [0, 0.5, 1].map(t => [-1, 1].map(s => { const b = bow(H * t); return still([b[0] + Math.cos(turn) * 0.007 * s, b[1], b[2] + Math.sin(turn) * 0.007 * s], [0.3, 1, 0.3], paint([0.34, 0.58, 0.32], 0, 0.6 + 0.4 * t), [0.1 * t * t, -1]) })); for (let k = 0; k < 2; k++) m.face(rows[k]![0]!, rows[k]![1]!, rows[k + 1]![1]!, rows[k + 1]![0]!) }
  for (const s of [-1, 1]) { const y = 0.1 + 0.05 * s; m.face(still([0, y, 0], [0, 1, 0], paint([0.32, 0.56, 0.30], 0, 0.7), [0.02, -1]), still([0.09 * s, y + 0.1, 0.032], [0, 1, 0], paint([0.36, 0.62, 0.32]), [0.05, -1]), still([0.17 * s, y + 0.09, 0], [0, 1, 0], paint([0.42, 0.70, 0.34]), [0.08, -1]), still([0.09 * s, y + 0.1, -0.032], [0, 1, 0], paint([0.36, 0.62, 0.32]), [0.05, -1])) }
  const top = bow(H)
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, rows = shut.map(([r, y], k) => [-1, 0, 1].map(s => {
      const [R, Y] = wide[k]!, spread = [0.30, 0.52, 0.40, 0.0][k]! * s, less = [0.52, 0.56, 0.5, 0.0][k]! * s, crease = s ? 0 : -0.006
      const p: Vec3 = [top[0] + Math.sin(a + less) * (r + crease), top[1] + y, Math.cos(a + less) * (r + crease)], q: Vec3 = [top[0] + Math.sin(a + spread) * (R + crease * 2), top[1] + Y - (s ? 0 : 0.012) - (k === 3 ? 0.02 : 0), Math.cos(a + spread) * (R + crease * 2)]
      return put(p, q, [Math.sin(a), 0.7, Math.cos(a)], paint([1, 1, 1], 0.12 + 0.30 * (1 - k / 3), (s ? 0.94 : 0.80) + 0.06 * k), [0.1, 0.2 + k * 0.26])
    }))
    for (let k = 0; k < 3; k++) for (const s of [0, 1]) m.face(rows[k]![s]!, rows[k]![s + 1]!, rows[k + 1]![s + 1]!, rows[k + 1]![s]!)
  }
  const heart: Vec3 = [top[0], top[1] + 0.045, 0], ring = [0, 1, 2, 3, 4].map(k => { const a = k / 5 * TAU; return still([heart[0] + Math.sin(a) * 0.022, heart[1], Math.cos(a) * 0.022], [Math.sin(a), 0.5, Math.cos(a)], paint([1, 0.93, 0.66], 1), [0.1, 0]) }), tip = put([heart[0], heart[1] + 0.03, 0], [heart[0], heart[1] + 0.085, 0], [0, 1, 0], paint([1, 0.96, 0.8], 1), [0.1, 0])
  for (let k = 0; k < 5; k++) m.face(ring[k]!, ring[(k + 1) % 5]!, tip)
  return { ...m.s, opened }
}

/** One toadstool of the size of one, to be made as high and as wide as somebody wants. */
export function toadstool(): Shape { const m = new Maker(); mushroom(m, [0, 0, 0], 1, 1, [0.92, 0.46, 0.42], [0, 1], 20, 0, 0.28); return faced(m.s) }
/** A mushroom with gills that shine down: at a place, with a cap so wide and so high. */
function mushroom(m: Maker, [x, y, z]: Vec3, high: number, wide: number, cap: Vec3, own: Own, sides = 14, lean = 0, dome = wide * 0.62) {
  const yaw = x * 3 + z, low = high * 0.86
  m.at([x, y, z], yaw, lean).lathe([[wide * 0.30, 0], [wide * 0.2, high * 0.2], [wide * 0.17, high * 0.6], [wide * 0.22, low]], 8, r => paint(CREAM, 0, 0.7 + 0.1 * r), () => none)
  m.lathe([[wide * 0.2, low + dome * 0.12], [wide * 0.6, low + 0.004], [wide * 0.96, low - dome * 0.10]], sides, r => paint(blend(CREAM, cap, 0.25 * r), 0.95), () => own, { inward: true, bump: (t, r) => r ? 1 + 0.012 * Math.cos(t * sides) : 1 })
  m.lathe([[wide * 0.96, low - dome * 0.1], [wide, low], [wide * 0.86, low + dome * 0.42], [wide * 0.52, low + dome * 0.82], [0.01, low + dome]], sides, r => paint(cap, r < 2 ? 0.7 : 0.05, 0.86 + 0.05 * r), r => r < 2 ? own : none)
  for (let i = 0; i < 6; i++) { const a = i * 2.4, k = 0.28 + 0.5 * ((i * 0.618) % 1), r = wide * k, up = low + dome * Math.sqrt(1 - (k * 0.94) ** 2); m.ball([Math.sin(a) * r, up, Math.cos(a) * r], [wide * 0.1, wide * 0.05, wide * 0.1], 6, 3, () => paint(CREAM, 0.42), () => own) }
}
/** The twelve of the trail, in the colours of their notes when lit. */
export function trail(): Shape {
  const m = new Maker()
  for (const { note, at, high, wide } of CAPS) mushroom(m, at, high, wide, note % 2 ? [0.62, 0.40, 0.72] : [0.86, 0.42, 0.40], [LIT.cap + note, 1], 14, 0.08 * Math.sin(note * 2.1))
  return faced(m.s)
}

/** Runes: strokes on a plate one wide and one high. */
const RUNES: readonly (readonly (readonly [number, number])[])[] = [[[-0.3, 0], [-0.3, 1], [0.35, 0.68], [-0.3, 0.42]], [[0, 0], [0, 1], [0.4, 0.6]], [[-0.35, 0], [0, 0.5], [-0.35, 1]], [[-0.3, 0], [0.3, 0.5], [-0.3, 1], [-0.3, 0]], [[0, 0], [0, 0.45], [-0.36, 1]], [[-0.36, 0.2], [0, 0.8], [0.36, 0.2]], [[-0.3, 1], [0.3, 0.72], [-0.3, 0.3], [0.3, 0]], [[0, 0], [0, 1]], [[-0.34, 0], [-0.34, 1], [0.34, 0], [0.34, 1]], [[0, 1], [0.34, 0.5], [0, 0], [-0.34, 0.5], [0, 1]], [[-0.34, 0], [0, 1], [0.34, 0]], [[-0.3, 0.8], [0.3, 0.8], [0, 0], [-0.3, 0.8]]]
/** Everything that stands still and is one of its kind: the altar, the arch, the stones, the pool's rim, the lanterns on their vines, seats and toadstools. */
export function things(): Shape {
  const m = new Maker(), any = seeded(12)
  // ---- The altar: what is left of a tree, still growing. Bark outside, a face of rings on top.
  const [ax, , az] = GLEN.altar, high = 0.98
  const gnarl = (t: number, r: number) => 1 + 0.045 * Math.sin(t * 7 + r) + (r < 2 ? 0.1 * Math.sin(t * 5 + 0.5) : 0)
  m.at([ax, 0, az]).lathe([[1.02, -0.05], [0.78, 0.12], [0.66, 0.34], [0.64, 0.62], [0.72, 0.86], [0.76, high - 0.03], [0.73, high]], 30, (r, t) => bark(1.02 + 0.12 * Math.sin(t * 15), r < 3 ? 0.4 : 0.12), () => none, { bump: gnarl })
  for (let i = 0; i < 6; i++) { const r0 = 0.73 * (1 - i / 6), r1 = 0.73 * (1 - (i + 1) / 6) + 0.004; m.lathe([[r0, high + i * 0.0015], [r1, high + i * 0.0015 + 0.001]], 30, () => paint(i % 2 ? RING : WOOD, 0, 0.92), () => none, { bump: (t, r) => i + r < 1 ? gnarl(t, 6) : 1 + 0.02 * Math.sin(t * 3 + i) }) }
  // Twelve runes round it, cut deep enough for light to stand in them: one for each note.
  for (let note = 0; note < 12; note++) { const a = Math.PI + (note - 5.5) / 12 * TAU, wide = 0.14, r = 0.665; for (let i = 0; i < RUNES[note]!.length - 1; i++) { const [p, q] = [RUNES[note]![i]!, RUNES[note]![i + 1]!].map(([u, v]): Vec3 => { const y = 0.42 + v * 0.27, t = a - u * wide / r, R = (0.648 + 0.06 * smooth(0.55, 0.8, y)) * gnarl(t, 3) + 0.012; return [ax + Math.sin(t) * R, y, az + Math.cos(t) * R] }) as [Vec3, Vec3]; m.at().tube([p, q], () => 0.0105, 4, () => paint(JADE, 1), () => [note, 1]) } }
  // Roots that hold it, and a sapling that has decided to try again.
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.4, long = 0.75 + any() * 0.6; m.at().tube([0, 0.4, 0.75, 1].map((t): Vec3 => [ax + Math.sin(a + 0.3 * t) * (0.72 + long * t), 0.2 * (1 - t) ** 1.4 - 0.03 * t, az + Math.cos(a + 0.3 * t) * (0.72 + long * t)]), t => 0.15 * (1 - 0.8 * t), 6, () => bark(1, 0.4), () => none) }
  m.tube([[ax + 0.6, 0.95, az + 0.34], [ax + 0.7, 1.35, az + 0.42], [ax + 0.62, 1.75, az + 0.44], [ax + 0.72, 2.08, az + 0.4]], t => 0.035 * (1 - 0.7 * t), 5, () => bark(1.1, 0.3), () => none)
  for (let i = 0; i < 9; i++) { const t = 0.35 + i / 13, a = i * 2.4, p: Vec3 = [ax + 0.64 + 0.06 * Math.sin(t * 6), 0.95 + 1.13 * t, az + 0.36 + 0.06 * t]; m.at(p, a, 0).tube([[0, 0, 0], [0, 0.05, 0.07], [0, 0.06, 0.15]], u => 0.026 * Math.sin(Math.PI * (0.15 + 0.7 * u)), 4, () => paint([0.50, 0.78, 0.36]), () => none) }
  // Three crystals that work the music, and more that only grow.
  const crystal = (at: Vec3, tall: number, wide: number, tone: Vec3, own: Own, lean = 0, yaw = 0) => m.at(at, yaw, lean).lathe([[wide * 0.6, -0.02], [wide, tall * 0.3], [wide * 0.86, tall * 0.7], [0.004, tall]], 6, r => paint(tone, 0.55 + 0.12 * r, 0.8 + 0.1 * r), () => own)
  for (const [i, x] of [-0.32, 0, 0.32].entries()) { const tone = ([JADE, AMBER, [0.80, 0.62, 1]] as Vec3[])[i]!; crystal([ax + x, high, az - 0.38], 0.17 + (i === 1 ? 0.03 : 0), 0.045, tone, [LIT.always, 0.5]); for (let k = 0; k < 3; k++) crystal([ax + x + Math.sin(k * 2.1 + i) * 0.055, high, az - 0.36 + Math.cos(k * 2.1 + i) * 0.05], 0.06 + 0.03 * any(), 0.02, tone, [LIT.always, 0.2], 0.25, k * 2 + i) }
  for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.95 + 0.4 * any(); crystal([ax + Math.sin(a) * r, 0, az + Math.cos(a) * r], 0.14 + 0.24 * any(), 0.04 + 0.03 * any(), [JADE, [0.62, 0.86, 1], ROSE][i % 3] as Vec3, [i * 5 % 12, 1], 0.3 * (any() - 0.5), a) }
  // ---- The arch: two young trees wound round one another, in blossom.
  const [, , gz] = ARCH.at
  for (const s of [0, 1]) { const path = Array.from({ length: 27 }, (_, i): Vec3 => { const t = i / 26, a = Math.PI * t, w = t * 17 + s * Math.PI; return [ARCH.at[0] + Math.cos(a) * (ARCH.half + 0.1) + Math.cos(w) * 0.13, -0.15 + Math.sin(a) ** 0.7 * (ARCH.high + 0.15) + Math.sin(w) * 0.06, gz + Math.sin(w) * 0.13] }); m.at().tube(path, t => 0.115 - 0.05 * Math.sin(Math.PI * t), 6, () => bark(1.12, 0.25), () => none, false) }
  for (let i = 0; i < 46; i++) { const t = 0.06 + 0.88 * ((i * 0.618) % 1), a = Math.PI * t, b = i * 2.4, p: Vec3 = [ARCH.at[0] + Math.cos(a) * (ARCH.half + 0.1) + Math.cos(b) * 0.22, -0.15 + Math.sin(a) ** 0.7 * (ARCH.high + 0.15) + Math.sin(b) * 0.2, gz + Math.sin(b * 1.7) * 0.24], size = 0.06 + 0.05 * any(); for (let k = 0; k < 5; k++) { const c = k / 5 * TAU, u = Math.cos(c), v = Math.sin(c), z = gz > p[2] ? -1 : 1; m.at().face(m.point(p, [0, 0.3, z], paint([1, 0.94, 0.72], 0.8), [i % 12, 1]), m.point([p[0] + Math.cos(c - 0.5) * size, p[1] + Math.sin(c - 0.5) * size, p[2] + z * 0.025], [u * 0.5, v * 0.5, z], paint(ROSE, 0.45), [i % 12, 1]), m.point([p[0] + u * size * 1.35, p[1] + v * size * 1.35, p[2] + z * 0.045], [u * 0.5, v * 0.5, z], paint([1, 0.86, 0.90], 0.45), [i % 12, 1]), m.point([p[0] + Math.cos(c + 0.5) * size, p[1] + Math.sin(c + 0.5) * size, p[2] + z * 0.025], [u * 0.5, v * 0.5, z], paint(ROSE, 0.45), [i % 12, 1])) } }
  // ---- Stepping stones, each with a ring let into it.
  for (const { at, size, yaw, along } of STONES) { const worn = (t: number) => 1 + 0.09 * Math.sin(t * 3 + yaw) + 0.05 * Math.sin(t * 5); m.at([at[0], 0, at[2]], yaw).lathe([[size, -0.03], [size * 0.97, 0.03], [size * 0.86, 0.045], [0.01, 0.05]], 13, r => paint(blend(STONE, MOSS, r < 2 ? 0.45 : 0.1), 0, 0.9 + 0.05 * r), () => none, { bump: worn }); m.lathe([[size * 0.66, 0.0485], [size * 0.56, 0.0495]], 13, () => paint(JADE, 1), () => [LIT.stone, along], { bump: worn }) }
  // ---- The pool's rim, lily pads, and reeds.
  for (let i = 0; i < 34; i++) { const a = i / 34 * TAU, r = POOL.wide + 0.12 + 0.14 * any(), size = 0.2 + 0.2 * any(), x = POOL.at[0] + Math.sin(a) * r, z = POOL.at[2] + Math.cos(a) * r; m.at([x, -0.05, z], a * 3).ball([0, 0.05, 0], [size, size * 0.52, size * 0.8], 7, 4, up => paint(blend(STONE, MOSS, Math.max(0, up) * 0.7), 0, 0.82 + 0.2 * up), () => none, d => 1 + 0.12 * Math.sin(d[0] * 5 + i)) }
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.6, r = 1 + 2.2 * ((i * 0.618) % 1), x = POOL.at[0] + Math.sin(a) * r, z = POOL.at[2] + Math.cos(a) * r, wide = 0.2 + 0.16 * any(); m.at([x, 0.012, z], a).lathe([[wide, 0.012], [wide * 0.9, 0], [0.01, 0.004]], 12, r => paint([0.36, 0.62, 0.38], 0, 0.8 + 0.12 * r), () => none, { from: 0.24, to: TAU - 0.24 }); if (i % 3 === 0) for (let k = 0; k < 8; k++) { const b = k / 8 * TAU; m.tube([[0, 0.02, 0], [Math.sin(b) * 0.05, 0.07, Math.cos(b) * 0.05], [Math.sin(b) * 0.1, 0.1, Math.cos(b) * 0.1]], t => 0.026 * Math.sin(Math.PI * (0.2 + 0.75 * t)), 4, t => paint(blend([1, 0.95, 0.78], ROSE, t), 0.6), () => [(i * 4 + 2) % 12, 1]) } }
  for (let i = 0; i < 26; i++) { const a = 3.6 + (i % 13) * 0.11 + any() * 0.1, r = POOL.wide - 0.1 + any() * 0.7, x = POOL.at[0] + Math.sin(a) * r, z = POOL.at[2] + Math.cos(a) * r, tall = 0.8 + any() * 0.8, bx = (any() - 0.5) * 0.3; m.at().tube([[x, -0.1, z], [x + bx * 0.3, tall * 0.6, z], [x + bx, tall, z + 0.05]], t => 0.012 * (1 - 0.6 * t), 3, () => paint([0.40, 0.60, 0.34]), () => none, false); if (i % 3 === 0) m.tube([[x + bx, tall - 0.02, z + 0.05], [x + bx * 1.1, tall + 0.18, z + 0.06]], () => 0.026, 5, () => paint([0.52, 0.34, 0.24]), () => none) }
  // ---- Lanterns that somebody has grown on vines, a note in each.
  for (const { note, at } of LANTERNS) { const up = 9.5 + any() * 2; m.at().tube([0, 0.33, 0.66, 1].map((t): Vec3 => [at[0] + 0.2 * Math.sin(t * 6 + note), at[1] + 0.22 + (up - at[1]) * t, at[2] + 0.2 * Math.cos(t * 5 + note) - 0.2]), () => 0.014, 3, () => paint([0.36, 0.50, 0.30]), () => none, false); m.at([at[0], at[1], at[2]], note).lathe([[0.03, -0.24], [0.12, -0.2], [0.19, -0.02], [0.16, 0.12], [0.05, 0.22]], 10, r => paint(blend([1, 0.95, 0.8], [0.98, 0.72, 0.5], r / 5), 0.92), () => [note, 1], { bump: t => 1 + 0.06 * Math.cos(t * 5) }); for (let k = 0; k < 5; k++) { const b = k / 5 * TAU; m.tube([[Math.sin(b) * 0.03, 0.24, Math.cos(b) * 0.03], [Math.sin(b) * 0.15, 0.17, Math.cos(b) * 0.15], [Math.sin(b) * 0.22, 0.02, Math.cos(b) * 0.22]], t => 0.03 * (1 - 0.7 * t), 4, () => paint([0.44, 0.66, 0.34]), () => none) } }
  // ---- Puffballs, toadstools as tall as houses, a log and two cushions of moss.
  for (const [i, p] of PUFFS.entries()) for (let k = 0; k < 4; k++) { const a = k * 2.2 + i, r = k ? 0.2 + 0.06 * k : 0, size = k ? 0.09 : 0.17; m.at([p[0] + Math.sin(a) * r, 0, p[2] + Math.cos(a) * r]).ball([0, size * 0.7, 0], [size, size * 0.92, size], 10, 7, up => paint(blend(CREAM, [0.90, 0.76, 0.62], Math.max(0, -up)), up > 0.72 ? 0.8 : 0.08), () => [(i * 5) % 12, 1]) }
  const [log, pool, roots] = SEATS as [typeof SEATS[number], typeof SEATS[number], typeof SEATS[number]]
  m.at([log.at[0], 0.2, log.at[2]], 0.35).tube([[-1.05, 0, 0], [-0.4, 0.02, 0.03], [0.4, 0, 0], [1.05, 0.02, -0.03]], () => 0.24, 10, () => bark(1.05, 0.55), () => none, false); for (const s of [-1, 1]) { const c = m.point([s * 1.06, 0, 0], [s, 0, 0], paint(RING), none), ids = Array.from({ length: 10 }, (_, k) => m.point([s * 1.05, Math.cos(k / 10 * TAU) * 0.235, Math.sin(k / 10 * TAU) * 0.235], [s, 0, 0], paint(WOOD), none)); ids.forEach((id, k) => m.face(c, id, ids[(k + 1) % 10]!)) }
  for (const seat of [pool, roots]) m.at([seat.at[0], 0, seat.at[2]]).ball([0, 0.12, 0], [0.5, 0.24, 0.42], 14, 7, up => paint(blend(MOSS, [0.50, 0.70, 0.34], 0.5 + 0.5 * up), 0, 0.9), () => none, d => 1 + 0.05 * Math.sin(d[0] * 9) * Math.sin(d[2] * 8))
  return faced(m.s)
}
/** The pool's water: a round sheet, fine enough only for its edge. */
export function water(): Shape { const m = new Maker(), sides = 40; m.at(POOL.at); const c = m.point([0, 0.006, 0], [0, 1, 0], paint([1, 1, 1]), [0, 0]), ids = Array.from({ length: sides }, (_, k) => { const a = k / sides * TAU; return m.point([Math.sin(a) * (POOL.wide + 0.16), 0.006, Math.cos(a) * (POOL.wide + 0.16)], [0, 1, 0], paint([1, 1, 1]), [1, 0]) }); ids.forEach((id, k) => m.face(c, id, ids[(k + 1) % sides]!)); return faced(m.s) }

/**
 * Whoever lives here and flies. A wing's own two numbers are how far out it is and which one: 1 the upper pair, 2 the lower.
 * A fairy is a hand high, a moth has long tails to its wings.
 */
export function flyer(kind: 'fairy' | 'moth'): Shape {
  const m = new Maker(), wing = (points: readonly (readonly [number, number])[], which: number, c: (k: number) => Paint, z: number) => { for (const s of [-1, 1]) { const ids = points.map(([x, y], k) => m.point([s * x, y, z], [0, 0.2, 1], c(k), [x, which])); for (let k = 1; k < ids.length - 1; k++) m.face(ids[0]!, ids[k]!, ids[k + 1]!) } }
  m.at()
  if (kind === 'moth') {
    wing([[0.008, 0.01], [0.05, 0.075], [0.125, 0.085], [0.11, 0.03], [0.05, -0.012]], 1, k => paint(k === 2 ? [0.96, 0.98, 0.86] : [0.74, 0.96, 0.82], k ? 0.55 : 0.8), 0)
    wing([[0.006, -0.005], [0.07, -0.004], [0.066, -0.05], [0.036, -0.15], [0.022, -0.055]], 2, k => paint(k === 3 ? [1, 0.82, 0.9] : [0.66, 0.92, 0.80], 0.5), 0.002)
    // An eye on each wing, and two feathers to smell the night with.
    for (const s of [-1, 1]) { const ring = (r: number, c: Paint, z: number) => { const mid = m.point([s * 0.072, 0.048, z], [0, 0.2, 1], c, [s * 0.072, 1]), ids = Array.from({ length: 7 }, (_, k) => m.point([s * 0.072 + Math.sin(k / 6 * TAU) * r, 0.048 + Math.cos(k / 6 * TAU) * r, z], [0, 0.2, 1], c, [s * 0.072, 1])); for (let k = 0; k < 6; k++) m.face(mid, ids[k]!, ids[k + 1]!) }; for (const z of [-0.002, 0.002]) { ring(0.015, paint([1, 0.70, 0.62], 0.7), z); ring(0.007, paint([0.30, 0.34, 0.52], 0.4), z * 2) } }
    for (const s of [-1, 1]) m.tube([[s * 0.004, 0.045, 0], [s * 0.016, 0.066, 0], [s * 0.034, 0.078, 0]], t => 0.0045 * Math.sin(Math.PI * (0.2 + 0.75 * t)), 3, () => paint([1, 0.90, 0.62], 0.7), () => [0, 0])
    m.tube([[0, 0.045, 0], [0, 0, 0.004], [0, -0.045, 0]], t => 0.009 + 0.006 * Math.sin(Math.PI * t), 5, () => paint([1, 0.96, 0.88], 0.5), () => [0, 0])
    return m.s
  }
  // Head, a body like a bud, a skirt of petals, legs together, and arms held out as she turns.
  const skin: Vec3 = [1, 0.90, 0.78]
  m.ball([0, 0.118, 0], [0.021, 0.024, 0.021], 8, 6, () => paint(skin, 0.75), () => [0, 0])
  m.ball([0, 0.127, 0.006], [0.025, 0.024, 0.024], 7, 4, () => paint([1, 0.72, 0.56], 0.55), () => [0, 0]); m.ball([0, 0.158, 0.008], [0.011, 0.012, 0.011], 5, 4, () => paint([1, 0.72, 0.56], 0.55), () => [0, 0])
  m.lathe([[0.004, 0.03], [0.014, 0.055], [0.017, 0.08], [0.008, 0.098]], 7, () => paint([0.92, 1, 0.86], 0.7), () => [0, 0])
  m.lathe([[0.046, 0.012], [0.03, 0.035], [0.014, 0.057]], 10, r => paint([1, 0.76, 0.90], 0.8 - 0.1 * r), () => [0, 0], { bump: (t, r) => r ? 1 : 0.8 + 0.28 * Math.cos(t * 5) })
  m.tube([[0.004, 0.03, 0], [0.004, -0.01, 0.006], [0, -0.055, 0.02]], t => 0.008 * (1 - 0.6 * t), 4, () => paint(skin, 0.7), () => [0, 0])
  for (const s of [-1, 1]) m.tube([[s * 0.012, 0.086, 0], [s * 0.042, 0.09 + s * 0.012, -0.012], [s * 0.066, 0.104 + s * 0.02, -0.006]], t => 0.005 * (1 - 0.5 * t), 3, () => paint(skin, 0.7), () => [0, 0])
  wing([[0.006, 0.075], [0.052, 0.155], [0.105, 0.172], [0.112, 0.13], [0.06, 0.082]], 1, k => paint(k === 0 ? [1, 1, 1] : [0.80, 0.98, 1], k === 2 || k === 3 ? 1 : 0.75), 0.014)
  wing([[0.006, 0.07], [0.066, 0.068], [0.074, 0.03], [0.04, 0.004], [0.018, 0.03]], 2, k => paint([0.96, 0.86, 1], k === 2 ? 1 : 0.7), 0.017)
  return m.s
}
/** One of the acorn folk: knee-high, all hat, with a lantern on a stick. Its own first number is 1 for the feet, which take turns. */
export function acornFolk(): Shape {
  const m = new Maker(), body: Vec3 = [0.93, 0.80, 0.56], hat: Vec3 = [0.56, 0.38, 0.25], z0 = -0.001; m.at()
  m.ball([0, 0.185, 0], [0.098, 0.118, 0.092], 12, 8, up => paint(blend(body, [0.86, 0.62, 0.38], Math.max(0, -up) * 0.7)), () => [0, 0])
  m.lathe([[0.112, 0.225], [0.128, 0.232], [0.122, 0.27], [0.085, 0.325], [0.03, 0.352], [0.014, 0.36], [0.012, 0.41], [0.002, 0.414]], 12, r => paint(hat, 0, r < 2 ? 0.72 : 0.9 + 0.08 * (r % 2)), () => [0, 0], { bump: (t, r) => r > 0 && r < 5 ? 1 + 0.03 * Math.cos(t * 12 + r * 3) : 1 })
  // Eyes that have never been told anything bad, and two round cheeks.
  for (const s of [-1, 1]) { m.ball([s * 0.036, 0.202, -0.085 + z0], [0.0125, 0.017, 0.007], 7, 5, () => paint([0.14, 0.09, 0.10]), () => [0, 0]); m.ball([s * 0.033, 0.208, -0.092], [0.004, 0.005, 0.003], 4, 3, () => paint([1, 1, 1], 1), () => [0, 0]); m.ball([s * 0.062, 0.178, -0.068], [0.016, 0.010, 0.008], 6, 4, () => paint([1, 0.58, 0.48]), () => [0, 0]); m.ball([s * 0.045, 0.03, -0.02], [0.03, 0.03, 0.044], 7, 5, () => paint(hat, 0, 0.85), () => [1, s]) }
  m.tube([[0.09, 0.17, -0.02], [0.14, 0.2, -0.07], [0.15, 0.24, -0.09]], () => 0.014, 5, () => paint(body), () => [0, 0]); m.tube([[-0.09, 0.17, 0], [-0.135, 0.14, -0.01], [-0.15, 0.1, -0.02]], () => 0.014, 5, () => paint(body), () => [0, 0])
  m.tube([[0.15, 0.1, -0.08], [0.152, 0.34, -0.1], [0.15, 0.5, -0.12], [0.146, 0.53, -0.18], [0.145, 0.5, -0.21]], () => 0.007, 4, () => paint([0.46, 0.34, 0.24]), () => [0, 0])
  m.at([0.145, 0.42, -0.21]).lathe([[0.02, -0.055], [0.044, -0.03], [0.046, 0.02], [0.02, 0.05], [0.006, 0.07]], 8, r => paint([1, 0.86, 0.56], r < 4 ? 1 : 0.2), () => [2, 0])
  return faced(m.s)
}
