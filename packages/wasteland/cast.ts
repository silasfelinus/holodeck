// Turns the wasteland's parts into triangles that carry their own light, so a
// headset draws the whole place without one live lamp (docs/zuzu-wasteland.md).
// Pure numbers: the client copies them into meshes. tools/wasteland-set/ lights the
// very same parts in Blender; what is made here stands until that has come.
import { hex, packLight, turner } from '../superfamous/shape.ts'

export type Vec3 = [number, number, number]
/** What a surface is made of: a tile of the set's drawn sheet, in this order. */
export type Look = 'plain' | 'plank' | 'shingle' | 'adobe' | 'glow' | 'rock' | 'iron' | 'cloth'
export const LOOKS: readonly Look[] = ['plain', 'plank', 'shingle', 'adobe', 'glow', 'rock', 'iron', 'cloth']
/**
 * box: width, height, depth. tube: the same, `top` how wide its upper end is.
 * ball. wedge: a gable, its ridge along z. ring: `size` is across, thick. rock: a
 * lump or, tall and wide, a mesa, its sides cut flat. canvas: half a tube on
 * its side, open below, along z: a wagon's hood. `at` is the middle of the foot.
 */
export type Shape = 'box' | 'tube' | 'ball' | 'wedge' | 'ring' | 'rock' | 'canvas'
export type Part = { shape: Shape; at: Vec3; size: Vec3; color: string; look: Look; yaw?: number; tip?: number; roll?: number; top?: number; seed?: number }
export type Lamp = { at: Vec3; color: string; power: number }
/** Positions, paint, light (its root, as a share of LIGHT_MOST), and per point: metres along and up, look and seed; and how large the whole face is, for the ink round it. */
export type Cast = { name: string; positions: number[]; colors: number[]; lights: number[]; faces: number[]; rims: number[]; normals: number[]; indices: number[] }

export const lose = (n: number) => { const s = Math.sin(n * 127.1 + 3.1) * 43758.5453; return s - Math.floor(s) }
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v

/** The way to the moon: a little to the left of the end of the street, behind the tower. `MOON` in wasteShaders.ts is the same. */
export const SUN: Vec3 = (() => { const a = -0.08, up = 0.385, long = Math.hypot(1, up); return [Math.sin(a) / long, up / long, Math.cos(a) / long] as Vec3 })()
export const SUNLIGHT: Vec3 = [1.9, 2.1, 2.6], SKYLIGHT: Vec3 = [0.27, 0.25, 0.38], SANDLIGHT: Vec3 = [0.1, 0.085, 0.11]
/** The evening as a sum: a low sun, sky, sand and lamps, with no shadows. */
export class Evening {
  private readonly lamps: readonly Lamp[]
  constructor(lamps: readonly Lamp[]) { this.lamps = lamps }
  at(p: Vec3, n: Vec3): Vec3 {
    const up = n[1] * 0.5 + 0.5, sun = Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]), low = 0.7 + 0.3 * clamp(p[1] / 3)
    const light = [0, 1, 2].map(c => (SKYLIGHT[c]! * up + SANDLIGHT[c]! * (1 - up)) * low + SUNLIGHT[c]! * sun * 0.8) as Vec3
    for (const { at, color, power } of this.lamps) {
      const d: Vec3 = [at[0] - p[0], at[1] - p[1], at[2] - p[2]], far = Math.hypot(...d), reach = 3 + Math.sqrt(power) * 2.2
      if (far > reach) continue
      const toward = clamp((d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / (far + 1e-4) * 0.8 + 0.2), fall = (1 - far / reach) ** 2, k = power * 0.5 * toward * fall / (far * far * 0.5 + 1.6)
      hex(color).forEach((v, c) => { light[c]! += v * k })
    }
    return light
  }
}

/** The same light, as a mesh carries it. */
export function packedEvening(lamps: readonly Lamp[]) { const light = new Evening(lamps); return (p: Vec3, n: Vec3): [number, number, number, number] => { const l = light.at(p, n); return [packLight(l[0]), packLight(l[1]), packLight(l[2]), 1] } }

type Paint = Vec3
export class Pile {
  readonly cast: Cast
  private readonly light: { at(p: Vec3, n: Vec3): Vec3 } | null
  /** The longest a face goes without a point of its own, for light to change along it. */
  private readonly stretch: number
  constructor(name: string, light: { at(p: Vec3, n: Vec3): Vec3 } | null, stretch = 3) { this.cast = { name, positions: [], colors: [], lights: [], faces: [], rims: [], normals: [], indices: [] }; this.light = light; this.stretch = stretch }
  point(p: Vec3, n: Vec3, paint: Paint, look: Look, u: number, v: number, seed: number, rim: readonly [number, number] = [0, 0]) {
    const { positions, colors, lights, faces, rims, normals } = this.cast, l = this.light && look !== 'glow' ? this.light.at(p, n) : [1, 1, 1]
    positions.push(...p); colors.push(...paint, 1); normals.push(...n); lights.push(packLight(l[0]!), packLight(l[1]!), packLight(l[2]!), 1)
    faces.push(u, v, LOOKS.indexOf(look), seed); rims.push(...rim)
    return positions.length / 3 - 1
  }
  /** Points `across` by `up`, seen from the side where across runs to the right. */
  sheet(across: number, up: number, at: (a: number, b: number) => { p: Vec3; n: Vec3; u: number; v: number; paint?: Paint }, paint: Paint, look: Look, seed: number, rim?: readonly [number, number]) {
    const first = this.cast.positions.length / 3, wide = across + 1
    for (let k = 0; k <= up; k++) for (let i = 0; i <= across; i++) { const { p, n, u, v, paint: own } = at(i / across, k / up); this.point(p, n, own ?? paint, look, u, v, seed, rim) }
    for (let k = 0; k < up; k++) for (let i = 0; i < across; i++) { const a = first + k * wide + i; this.cast.indices.push(a, a + 1, a + wide + 1, a, a + wide + 1, a + wide) }
  }
  add(part: Part) {
    const { shape, at, size: [w, h, d], color, look, seed = 0 } = part, paint = hex(color), turn = turner(part), mid: Vec3 = [at[0], at[1] + h / 2, at[2]]
    const put = (x: number, y: number, z: number): Vec3 => { const t = turn(x, y, z); return [mid[0] + t[0], mid[1] + t[1], mid[2] + t[2]] }
    const cut = (long: number) => look === 'glow' ? 1 : clamp(Math.round(long / this.stretch), 1, 14)
    if (shape === 'box') {
      const sides: [Vec3, Vec3, Vec3, number, number, number][] = [
        [[0, 0, 1], [-1, 0, 0], [0, 1, 0], w, h, d], [[0, 0, -1], [1, 0, 0], [0, 1, 0], w, h, d],
        [[1, 0, 0], [0, 0, 1], [0, 1, 0], d, h, w], [[-1, 0, 0], [0, 0, -1], [0, 1, 0], d, h, w], [[0, 1, 0], [1, 0, 0], [0, 0, 1], w, d, h],
      ]
      // Undersides are drawn where somebody could look up at them.
      if (at[1] > 0.6 || part.tip || part.roll) sides.push([[0, -1, 0], [1, 0, 0], [0, 0, -1], w, d, h])
      sides.forEach(([n, r, u, across, up, deep], i) => this.sheet(cut(across), cut(up), (a, b) => {
        const s = (a - 0.5) * across, t = (b - 0.5) * up
        return { p: put(n[0] * deep / 2 + r[0] * s + u[0] * t, n[1] * deep / 2 + r[1] * s + u[1] * t, n[2] * deep / 2 + r[2] * s + u[2] * t), n: turn(...n), u: s + across / 2, v: t + up / 2 }
      }, paint, look, seed + i, [across, up]))
    } else if (shape === 'tube') {
      const top = part.top ?? 1, wide = Math.max(w, d), around = wide < 0.12 ? 5 : wide < 0.5 ? 8 : wide < 3 ? 12 : 18, slope = (1 - top) * wide / 2 / h
      const ring = (a: number, r: number): [number, number] => [Math.sin(-a * Math.PI * 2) * w / 2 * r, Math.cos(-a * Math.PI * 2) * d / 2 * r]
      this.sheet(around, cut(h), (a, b) => { const [x, z] = ring(a, 1 + (top - 1) * b), t = -a * Math.PI * 2, l = Math.hypot(1, slope); return { p: put(x, (b - 0.5) * h, z), n: turn(Math.sin(t) / l, slope / l, Math.cos(t) / l), u: a * Math.PI * wide, v: b * h } }, paint, look, seed)
      const lid = (y: number, r: number, up: 1 | -1) => {
        const c = this.point(put(0, y, 0), turn(0, up, 0), paint, look, 0, 0, seed)
        for (let i = 0; i <= around; i++) { const [x, z] = ring(i / around, r); this.point(put(x, y, z), turn(0, up, 0), paint, look, x, z, seed) }
        for (let i = 0; i < around; i++) this.cast.indices.push(c, c + 1 + (up > 0 ? i : i + 1), c + 1 + (up > 0 ? i + 1 : i))
      }
      if (top > 0.02 && wide > 0.05) lid(h / 2, top, 1)
      if ((at[1] > 0.6 || part.tip || part.roll) && wide > 0.1) lid(-h / 2, 1, -1)
    } else if (shape === 'ball') {
      const big = Math.max(w, h, d), around = big < 0.17 ? 5 : big < 0.2 ? 7 : big < 1.2 ? 11 : 18, up = Math.max(big < 0.17 ? 3 : 4, Math.round(around * 0.6))
      this.sheet(around, up, (a, b) => {
        const t = -a * Math.PI * 2, e = (b - 0.5) * Math.PI, x = Math.sin(t) * Math.cos(e), y = Math.sin(e), z = Math.cos(t) * Math.cos(e), l = Math.hypot(x / w, y / h, z / d) || 1
        return { p: put(x * w / 2, y * h / 2, z * d / 2), n: turn(x / w / l, y / h / l, z / d / l), u: a * big * 3, v: b * h }
      }, paint, look, seed)
    } else if (shape === 'wedge') {
      const l = Math.hypot(h, w / 2)
      for (const s of [-1, 1]) {
        this.sheet(cut(d), cut(l), (a, b) => ({ p: put(s * w / 2 * (1 - b), (b - 0.5) * h, s * (a - 0.5) * d), n: turn(s * h / l, w / 2 / l, 0), u: a * d, v: b * l }), paint, look, seed, [d, l])
        this.sheet(1, 1, (a, b) => ({ p: put(-s * (a - 0.5) * w * (1 - b), (b - 0.5) * h, s * d / 2), n: turn(0, 0, s), u: a * w, v: b * h }), paint, look === 'shingle' ? 'plank' : look, seed)
      }
    } else if (shape === 'ring') {
      const around = w > 1.5 ? 20 : w > 0.5 ? 14 : 9, tube = w > 0.5 ? 6 : 4
      this.sheet(around, tube, (a, b) => {
        const t = -a * Math.PI * 2, e = b * Math.PI * 2, r = w / 2 + Math.cos(e) * h / 2
        return { p: put(Math.sin(t) * r, Math.sin(e) * h / 2, Math.cos(t) * r), n: turn(Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e)), u: a * w * 3, v: b * h * 3 }
      }, paint, look, seed)
    } else if (shape === 'canvas') {
      const across = 8
      for (const s of [1, -1]) this.sheet(cut(d) * 2, across, (a, b) => {
        const e = (s > 0 ? b : 1 - b) * Math.PI, sag = 1 - 0.06 * Math.abs(Math.sin(a * Math.PI * 4)), x = Math.cos(e) * w / 2 * sag, y = Math.sin(e) * h * sag, n: Vec3 = [Math.cos(e) * s, Math.sin(e) * s, 0]
        return { p: put(x, y - h / 2, (a - 0.5) * d), n: turn(...n), u: a * d, v: b * (w + h) }
      }, s > 0 ? paint : paint.map(v => v * 0.6) as Paint, look, seed)
    } else {
      // Cut flat: every facet has its own points. A tall one stands in layers.
      const mesa = h > 6, around = mesa ? 13 : w > 2.5 ? 9 : 7, rows = mesa ? 7 : 3
      const reach = (i: number, k: number) => {
        const t = k / rows, own = 0.72 + 0.5 * lose((i % around) * 7.7 + k * (mesa ? 3.1 : 13.7) + seed)
        if (mesa) return own * (t < 0.34 ? 1.28 - t * 0.9 : 0.94 - 0.16 * (t - 0.34)) * (k % 2 ? 1 : 0.95)
        return own * Math.cos(Math.min(1, t * 1.02) * Math.PI / 2 * 0.86)
      }
      const corner = (i: number, k: number): Vec3 => { const a = -(i % around + 0.34 * (lose(i % around + seed) - 0.5)) / around * Math.PI * 2, r = reach(i, k); return put(Math.sin(a) * w / 2 * r, (k / rows - 0.5) * h * (mesa && k === rows ? 0.94 + 0.12 * lose(i + seed) : 1), Math.cos(a) * d / 2 * r) }
      const flat = (a: Vec3, b: Vec3, c: Vec3, tone: number) => {
        const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1
        n.forEach((_, i) => { n[i]! /= l })
        const own = paint.map(x => clamp(x * tone)) as Paint, side = Math.abs(n[1]) > 0.75, first = this.cast.positions.length / 3
        for (const p of [a, b, c]) this.point(p, n, own, look, side ? p[0] : (p[0] + p[2]), side ? p[2] : p[1], seed)
        this.cast.indices.push(first, first + 1, first + 2)
      }
      for (let k = 0; k < rows; k++) for (let i = 0; i < around; i++) {
        const a = corner(i, k), b = corner(i + 1, k), c = corner(i + 1, k + 1), e = corner(i, k + 1), tone = (mesa ? [0.82, 0.94, 1.08, 0.9, 1.14, 0.98, 1.1][k % 7]! : 0.94 + 0.12 * lose(i * 3 + k))
        flat(a, b, c, tone); flat(a, c, e, tone)
      }
      const crown = put(0, h * (mesa ? 0.5 : 0.54), 0)
      for (let i = 0; i < around; i++) flat(corner(i, rows), corner(i + 1, rows), crown, 1.1)
    }
  }
}

/** Parts by the piece of ground they stand on, so that what is behind you is not drawn. */
export const squareOf = ([x, , z]: Vec3): string => Math.max(Math.abs(x), Math.abs(z)) > 92 ? 'far' : `at-${Math.floor((x + 90) / 36)}-${Math.floor((z + 90) / 36)}`
function grouped(parts: readonly Part[]) {
  const groups = new Map<string, Part[]>()
  for (const part of parts) { const key = squareOf(part.at), list = groups.get(key); if (list) list.push(part); else groups.set(key, [part]) }
  return [...groups].sort(([a], [b]) => a < b ? -1 : 1)
}
/** Each step makes one mesh's worth, so that no frame waits for them all. */
export function* castParts(parts: readonly Part[], lamps: readonly Lamp[]): Generator<Cast> {
  const light = new Evening(lamps)
  for (const [name, list] of grouped(parts)) { const pile = new Pile(name, light); for (const part of list) pile.add(part); yield pile.cast }
}
/** The same as plain paint, for Blender to light. */
export function* rawParts(parts: readonly Part[], stretch: number): Generator<Cast> {
  for (const [name, list] of grouped(parts)) { const pile = new Pile(name, null, stretch); for (const part of list) pile.add(part); yield pile.cast }
}
/** Something that moves carries an even night with it: the moon from the end of the street, and a little of somebody's lamp. */
export function castThing(name: string, parts: readonly Part[]): Cast {
  const pile = new Pile(name, { at: (_, n) => { const moon = Math.max(0, n[0] * SUN[0] + n[2] * SUN[2]), lamp = Math.max(0, 0.25 - n[2] * 0.4 + n[0] * 0.3), k = 0.34 + 0.24 * n[1]; return [k * 0.9 + moon * 0.8 + lamp * 0.62, k * 0.85 + moon * 0.86 + lamp * 0.42, k * 1.1 + moon * 1.05 + lamp * 0.2] } })
  for (const part of parts) pile.add(part)
  return pile.cast
}
/** Sand: flat where anybody walks, and dunes beyond. */
export function dune(x: number, z: number): number {
  const out = Math.max(0, Math.max(Math.abs(x - 14) - 72, Math.abs(z) - 60)), k = Math.min(1, out / 34)
  return k * k * (1.6 + 2.6 * (0.5 + 0.5 * Math.sin(x * 0.045 + Math.sin(z * 0.031) * 2)) + 2.2 * (0.5 + 0.5 * Math.sin(z * 0.052 + x * 0.017)))
}
export function castGround(lamps: readonly Lamp[], size: number, cells: number): Cast {
  const pile = new Pile('ground', new Evening(lamps))
  pile.sheet(cells, cells, (a, b) => {
    // Points crowd toward the middle, where the light changes fastest.
    const fan = (t: number) => { const s = t * 2 - 1; return Math.sign(s) * (0.45 * Math.abs(s) + 0.55 * Math.abs(s) ** 2.4) * size / 2 }
    const x = fan(a), z = fan(b), e = 0.8, n: Vec3 = [dune(x - e, z) - dune(x + e, z), 2 * e, dune(x, z - e) - dune(x, z + e)], l = Math.hypot(...n)
    return { p: [x, dune(x, z), z], n: n.map(v => v / l) as Vec3, u: x, v: z }
  }, [1, 1, 1], 'plain', 0)
  return pile.cast
}
