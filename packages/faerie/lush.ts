// What came to the glen after its owner's first visit (Conductor resonance-worlds t-030: "Every
// room need more interactibles ... and generally things can be more lush"): foxgloves, hanging
// blossom and bushes that fill it, and the harp, the frogs and the doors that are there to be
// played with. Made in code like everything else here (shapes.ts).
import { Maker, faced } from '../abyssal/shapes.ts'
import type { Shape } from '../abyssal/shapes.ts'
import { seeded } from '../space-couch/sculpt.ts'
import { harpString, HARP } from './plan.ts'
import type { Vec3 } from './plan.ts'
import { LIT } from './shapes.ts'

type Paint = readonly [number, number, number, number]
const TAU = Math.PI * 2, none = [LIT.none, 0] as const
const BARK: Vec3 = [0.46, 0.36, 0.30], MOSS: Vec3 = [0.34, 0.54, 0.26], LEAF: Vec3 = [0.40, 0.66, 0.34], CREAM: Vec3 = [0.96, 0.90, 0.78], AMBER: Vec3 = [1, 0.78, 0.42]
const paint = (c: readonly number[], glow = 0, k = 1): Paint => [c[0]! * k, c[1]! * k, c[2]! * k, glow]

/** A foxglove a little over a metre tall. Its own numbers: how far it sways, and how far up it is, so that light can climb it. Petals take the copy's colour; what is green says so with a glow of nothing. */
export function spire(): Shape {
  const m = new Maker(), tall = 1.22, bow = (y: number): Vec3 => [0.05 * Math.sin(y * 1.7), y, 0.03 * Math.sin(y * 2.3)], sway = (y: number) => 0.13 * (y / tall) ** 2
  m.at().tube([0, 0.5, 1].map(t => bow(t * tall)), t => 0.016 * (1 - 0.7 * t), 3, t => paint(LEAF, 0, 0.7 + 0.3 * t), t => [sway(t * tall), -1], false)
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3, s = Math.sin(a), c = Math.cos(a), at = (r: number, y: number, w: number): Vec3 => [s * r + c * w, y, c * r - s * w], n: Vec3 = [s * 0.3, 1, c * 0.3]; m.at(); m.face(m.point(at(0.02, 0.02, 0), n, paint(LEAF, 0, 0.6), [0, -1]), m.point(at(0.15, 0.13, 0.055), n, paint(LEAF, 0, 0.85), [0.02, -1]), m.point(at(0.34, 0.10, 0), n, paint(LEAF, 0, 1.05), [0.05, -1]), m.point(at(0.15, 0.13, -0.055), n, paint(LEAF, 0, 0.85), [0.02, -1])) }
  const bells = 11
  for (let i = 0; i < bells; i++) {
    const u = i / (bells - 1), y = 0.36 + 0.80 * u, a = i * 2.39996, k = 1.75 - 1.15 * u, [bx, , bz] = bow(y), s = Math.sin(a), c = Math.cos(a), own = [sway(y), y / tall] as const, first: number[] = [], last: number[] = []
    // Four sides are enough for a bell; it hangs out and down from the stem.
    m.at([bx, y, bz])
    for (let q = 0; q < 4; q++) { const b = q / 4 * TAU, up = Math.cos(b), side = Math.sin(b), put = (out: number, drop: number, wide: number, glow: number, shade: number) => m.point([s * (out + up * wide * 0.45) + c * side * wide, -drop + up * wide * 0.8, c * (out + up * wide * 0.45) - s * side * wide], [s * up + c * side, up, c * up - s * side], paint([1, 1, 1], glow, shade), own); first.push(put(0.015, 0, 0.014 * k, 0.35, 0.78)); last.push(put(0.075 * k, 0.07 * k, 0.046 * k, 0.9, 1.05)) }
    for (let q = 0; q < 4; q++) m.face(first[q]!, first[(q + 1) % 4]!, last[(q + 1) % 4]!, last[q]!)
  }
  return m.s
}

/** A strand of blossom one metre long, hanging from its top. Its own numbers: how far it sways, and how far down it is. */
export function vine(): Shape {
  const m = new Maker(), any = seeded(23); m.at()
  const line = (t: number): Vec3 => [0.03 * Math.sin(t * 5), -t, 0.03 * Math.cos(t * 4)], sway = (t: number) => 0.10 * t * t
  for (let k = 0; k < 2; k++) { const rows = [k / 2, (k + 1) / 2].map(t => [-1, 1].map(s => { const [x, y, z] = line(t); return m.point([x + 0.005 * s, y, z], [0, 0.4, -1], paint(LEAF, 0, 0.8), [sway(t), -1]) })); m.face(rows[0]![0]!, rows[0]![1]!, rows[1]![1]!, rows[1]![0]!) }
  // Fuller above, and a point at the end, as wisteria has it.
  for (let i = 0; i < 12; i++) {
    const t = 0.06 + 0.94 * (i + 0.5) / 12, [x, y, z] = line(t), a = i * 2.39996, wide = (0.150 - 0.100 * t) * (0.85 + 0.3 * any()), s = Math.sin(a), c = Math.cos(a), leafy = i < 3, own = [sway(t), leafy ? -1 : t] as const, tone = leafy ? LEAF : [1, 1, 1], n: Vec3 = [s, 0.5, c]
    m.face(m.point([x, y + 0.03, z], n, paint(tone, leafy ? 0 : 0.4, 0.82), own), m.point([x + s * wide + c * wide * 0.5, y - 0.01, z + c * wide - s * wide * 0.5], n, paint(tone, leafy ? 0 : 0.7), own), m.point([x + s * wide * 0.8, y - 0.10, z + c * wide * 0.8], n, paint(tone, leafy ? 0 : 0.9, 1.08), own), m.point([x + s * wide - c * wide * 0.5, y - 0.01, z + c * wide + s * wide * 0.5], n, paint(tone, leafy ? 0 : 0.7), own))
  }
  return m.s
}

/** A small flower of the meadow: a stem, and five petals that take the copy's colour and are lit by its note. */
export function daisy(): Shape {
  const m = new Maker(), high = 0.21, n: Vec3 = [0, 0.9, 0.44], green = paint([0.34, 0.56, 0.28], 0, 0.8); m.at()
  m.face(m.point([-0.006, -0.02, 0], [0, 1, 0], green, [0, -1]), m.point([0.006, -0.02, 0], [0, 1, 0], green, [0, -1]), m.point([0, high, 0], [0, 1, 0], green, [0.08, -1]))
  const at = (a: number, r: number): Vec3 => [Math.sin(a) * r, high + Math.cos(a) * r * 0.55 + r * 0.25, Math.cos(a) * r * -0.62], heart = m.point([0, high - 0.004, 0], n, paint([1, 0.86, 0.5], 0, 0.9), [0.08, 2.5])
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, [l, r] = [a - 0.52, a + 0.52].map(v => m.point(at(v, 0.062), n, paint([1, 1, 1], 0, 1.05), [0.09, 2.5])); m.face(heart, l!, r!) }
  return m.s
}
/** A low bush in blossom. The green takes the copy's colour; the blossom (its own second number above 1) is lit by the copy's note. */
export function shrub(): Shape {
  const m = new Maker(), any = seeded(67), lump = (d: Vec3) => 0.86 + 0.14 * Math.sin(d[0] * 5 + 1) * Math.cos(d[2] * 4 + d[1] * 3)
  m.at().ball([0, 0.32, 0], [0.86, 0.62, 0.86], 8, 4, up => paint([1, 1, 1], 0, 0.60 + 0.44 * Math.max(0, up)), up => [0.03, 0.5 + 0.5 * up], lump)
  for (let i = 0; i < 15; i++) {
    const y = 0.12 + 0.82 * any(), r = Math.sqrt(1 - y * y), a = i * 2.39996, d: Vec3 = [Math.sin(a) * r, y, Math.cos(a) * r], k = lump(d), size = 0.075 + 0.05 * any(), at: Vec3 = [d[0] * 0.90 * k, 0.32 + d[1] * 0.66 * k, d[2] * 0.90 * k], c = Math.cos(a), s = Math.sin(a)
    m.face(...[[-1, 0], [0, -1], [1, 0], [0, 1]].map(([u, v]) => m.point([at[0] + c * u! * size - s * y * v! * size, at[1] + r * v! * size, at[2] - s * u! * size - c * y * v! * size], d, paint(i % 3 ? [1, 0.90, 0.96] : [1, 0.96, 0.78], 0.8), [0.03, 2])))
  }
  return m.s
}

/** The young tree that has grown into a harp; its strings are light (faerieShaders.ts). */
export function harp(): Shape {
  const m = new Maker(), any = seeded(31), bark = (k = 1, moss = 0) => paint([0, 1, 2].map(i => BARK[i]! + (MOSS[i]! - BARK[i]!) * moss), 0, k)
  m.at([HARP.at[0], 0, HARP.at[2]], HARP.yaw)
  m.tube([[-0.95, -0.12, 0.05], [-0.80, 0.25, 0], [-0.74, 0.9, 0], [-0.80, 1.55, 0], [-0.66, 1.98, 0], [-0.34, 2.04, 0], [0.05, 1.90, 0], [0.40, 1.60, 0], [0.70, 1.26, 0], [0.90, 1.22, 0.02], [1.02, 1.36, 0.05]], t => 0.115 - 0.085 * t, 7, t => bark(1.05, 0.5 * (1 - t)), () => none)
  m.tube([[-0.80, 0.30, 0], [-0.45, 0.46, 0], [0.1, 0.52, 0], [0.55, 0.60, 0], [0.80, 0.86, 0], [0.74, 1.20, 0]], t => 0.085 - 0.045 * t, 6, () => bark(0.95, 0.3), () => none)
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.4; m.tube([[-0.86, 0.10, 0.02], [-0.86 + 0.26 * Math.sin(a), 0.05, 0.26 * Math.cos(a)], [-0.86 + 0.52 * Math.sin(a), -0.06, 0.52 * Math.cos(a)]], t => 0.07 * (1 - 0.7 * t), 5, () => bark(1, 0.6), () => none) }
  // Leaves along the top, and a small light at each end of every string.
  for (let i = 0; i < 26; i++) { const t = i / 25, x = -0.78 + 1.75 * t, y = 2.06 - 0.82 * Math.max(0, t - 0.22) ** 1.1 + 0.03 * Math.sin(i * 3), a = i * 2.4, long = 0.13 + 0.07 * any(), s = Math.sin(a), c = Math.cos(a), n: Vec3 = [s * 0.4, 1, c * 0.4]; m.face(m.point([x, y, 0], n, paint(LEAF, 0, 0.75), none), m.point([x + s * long * 0.5 + c * 0.04, y + 0.05, c * long * 0.5 - s * 0.04], n, paint(LEAF, 0, 1), none), m.point([x + s * long, y + 0.02, c * long], n, paint([0.56, 0.80, 0.40], 0.1, 1.05), none), m.point([x + s * long * 0.5 - c * 0.04, y + 0.05, c * long * 0.5 + s * 0.04], n, paint(LEAF, 0, 1), none)) }
  for (let i = 0; i < HARP.strings; i++) { const { foot, top } = harpString(i); for (const at of [foot, top]) m.at(at).ball([0, 0, 0], [0.019, 0.019, 0.019], 5, 3, () => paint(AMBER, 0.95), () => [LIT.always, i]) }
  return faced(m.s)
}

/** A frog, looking along +z, who has nothing else to do tonight. */
export function frog(): Shape {
  const m = new Maker(), skin = (k = 1) => paint([0.92, 1, 0.86], 0, k), belly = paint([1.25, 1.15, 0.95], 0.12); m.at()
  // The pad it sits on.
  m.lathe([[0.34, -0.012], [0.32, -0.020], [0.01, -0.014]], 13, r => paint([0.62, 0.86, 0.66], 0, 0.72 + 0.1 * r), () => none, { from: 0.3, to: TAU - 0.3 })
  m.ball([0, 0.085, -0.02], [0.105, 0.088, 0.125], 9, 6, up => up < -0.1 ? belly : skin(0.9 + 0.15 * up), () => none)
  m.ball([0, 0.135, 0.085], [0.088, 0.058, 0.075], 9, 5, up => up < -0.15 ? belly : skin(1), () => none)
  // The throat, which shines when it sings.
  m.ball([0, 0.088, 0.115], [0.060, 0.044, 0.045], 7, 4, () => paint([1.2, 1.12, 0.85], 0.7), () => [0, 1])
  for (const s of [-1, 1]) {
    m.ball([s * 0.052, 0.188, 0.082], [0.028, 0.030, 0.028], 7, 5, () => skin(1.05), () => none); m.ball([s * 0.062, 0.194, 0.100], [0.017, 0.019, 0.013], 6, 4, () => paint([1.1, 0.85, 0.35], 0.75), () => [LIT.always, 0]); m.ball([s * 0.066, 0.195, 0.110], [0.010, 0.008, 0.006], 5, 3, () => paint([0.08, 0.07, 0.08]), () => none)
    m.ball([s * 0.098, 0.050, -0.055], [0.042, 0.046, 0.082], 6, 4, () => skin(0.88), () => none); m.tube([[s * 0.082, 0.085, 0.065], [s * 0.112, 0.045, 0.100], [s * 0.104, 0.002, 0.130]], t => 0.020 * (1 - 0.3 * t), 4, () => skin(0.95), () => none); m.ball([s * 0.112, 0.004, -0.005], [0.030, 0.010, 0.055], 5, 3, () => skin(0.85), () => none)
  }
  return faced(m.s)
}

/** A round door in a tree, looking along +z: a frame, planks, a small window with a light behind it, a step, and a cap of its own against the rain. */
export function door(): Shape {
  const m = new Maker(), wood = (k = 1) => paint([0.62, 0.36, 0.26], 0, k), ring = (r: number, z: number) => Array.from({ length: 17 }, (_, i): Vec3 => [Math.sin(i / 16 * TAU) * r, Math.cos(i / 16 * TAU) * r, z]); m.at()
  m.tube(ring(0.275, 0.03), () => 0.042, 5, () => paint(BARK, 0, 1.25), () => none, false)
  const disc = (r: number, z: number, x: number, y: number, c: (k: number) => Paint, own: readonly [number, number], n = 16) => { const mid = m.point([x, y, z], [0, 0, 1], c(0), own), ids = Array.from({ length: n + 1 }, (_, k) => m.point([x + Math.sin(k / n * TAU) * r, y + Math.cos(k / n * TAU) * r, z], [0, 0, 1], c(k), own)); for (let k = 0; k < n; k++) m.face(mid, ids[k]!, ids[k + 1]!) }
  disc(0.265, 0.035, 0, 0, k => wood(0.75 + 0.35 * (k % 3) / 2), none); disc(0.082, 0.045, 0, 0.09, () => paint([1, 0.80, 0.42], 1), [LIT.always, 1], 10)
  for (const [w, h] of [[0.17, 0.014], [0.014, 0.17]] as const) m.block([w, h, 0.014], [0, 0.09, 0.052], () => wood(0.7), [...none])
  m.ball([0.16, -0.02, 0.06], [0.020, 0.020, 0.020], 6, 4, () => paint(AMBER, 0.6), () => [LIT.always, 2]); m.tube([[-0.25, 0.10, 0.045], [-0.10, 0.085, 0.052]], () => 0.012, 4, () => paint([0.30, 0.26, 0.26]), () => none); m.tube([[-0.25, -0.13, 0.045], [-0.10, -0.12, 0.052]], () => 0.012, 4, () => paint([0.30, 0.26, 0.26]), () => none)
  // The step, where whoever lives here comes out to see who it is.
  m.lathe([[0.02, -0.40], [0.22, -0.345], [0.34, -0.315], [0.33, -0.295], [0.01, -0.29]], 12, r => paint(r < 3 ? BARK : [0.72, 0.54, 0.36], 0, 0.9 + 0.08 * r), () => none, { from: -Math.PI / 2, to: Math.PI / 2 })
  m.lathe([[0.02, 0.36], [0.30, 0.335], [0.36, 0.335], [0.30, 0.43], [0.16, 0.50], [0.01, 0.52]], 12, r => r < 2 ? paint(CREAM, 0.4) : paint([0.84, 0.42, 0.38], 0.02), () => [LIT.always, 3], { from: -Math.PI / 2, to: Math.PI / 2 })
  m.tube([[0.31, 0.20, 0.06], [0.40, 0.22, 0.12], [0.40, 0.14, 0.13]], () => 0.010, 4, () => paint([0.30, 0.26, 0.26]), () => none); m.ball([0.40, 0.09, 0.13], [0.038, 0.050, 0.038], 7, 5, () => paint([1, 0.86, 0.56], 1), () => [LIT.always, 4])
  return faced(m.s)
}
