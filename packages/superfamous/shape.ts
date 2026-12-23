// Turns the city's parts into triangles with their light already on them, so
// the headset draws the whole place without one live lamp. Pure numbers: the
// client copies them into meshes. tools/superfamous-city/ makes a finer set in
// Blender from the same parts; this is what stands without it.
import { CITY, LOOKS } from './plan.ts'
import type { CityPlan, Lamp, Look, Part, Vec3 } from './plan.ts'

/**
 * Positions, paint (0 to 1), the light that falls there (`packLight`), and per
 * point: metres along and up its wall, its look and its seed; and how wide and high
 * that wall is in all, for the ink round its edges (0 where it has none).
 */
export type Cast = { name: string; positions: number[]; colors: number[]; lights: number[]; faces: number[]; rims: number[]; indices: number[]; normals?: number[] }
/** Light is kept as a share of this much, by its root, so that a byte is enough for the dark end. */
export const LIGHT_MOST = 6
export const packLight = (light: number) => Math.sqrt(clamp(light / LIGHT_MOST))

export function hex(color: string): Vec3 {
  const n = parseInt(color.slice(1), 16)
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]
}
const lose = (n: number) => { const s = Math.sin(n * 127.1 + 3.1) * 43758.5453; return s - Math.floor(s) }
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

/** Night in Slime City: magenta cloud above, slime shining up from the gutters, and gold spilling over the edge of the good life high up in the north. */
const SKY: Vec3 = [0.44, 0.27, 0.62], FLOOR: Vec3 = [0.3, 0.36, 0.16], GOLD: Vec3 = [0.62, 0.42, 0.16], TO_GOLD: Vec3 = [-0.06, 0.62, 0.78]
type Source = { at: Vec3; tone: Vec3; reach: number; face?: [number, number] }
export class Dusk {
  private readonly cells = new Map<number, Source[]>()
  constructor(plan: Pick<CityPlan, 'lamps' | 'screens'>) {
    const put = (source: Source) => {
      const r = source.reach
      for (let i = Math.floor((source.at[0] - r) / 16); i <= Math.floor((source.at[0] + r) / 16); i++) for (let k = Math.floor((source.at[2] - r) / 16); k <= Math.floor((source.at[2] + r) / 16); k++) {
        const key = i * 4096 + k, list = this.cells.get(key)
        if (list) list.push(source); else this.cells.set(key, [source])
      }
    }
    for (const { at, color, power } of plan.lamps as Lamp[]) { const [r, g, b] = hex(color), p = power * 0.62; put({ at, tone: [r * p, g * p, b * p], reach: 4 + Math.sqrt(power) * 2.4 }) }
    const tones: Vec3[] = [[1, 0.16, 0.6], [0.72, 1, 0.1], [0.2, 0.75, 1], [1, 0.5, 0.12], [0.7, 0.25, 1]]
    plan.screens.forEach((screen, i) => {
      const area = screen.width * screen.height, t = tones[i * 2 % tones.length]!, p = area * 0.42
      put({ at: screen.at, tone: [t[0] * p, t[1] * p, t[2] * p], reach: 8 + Math.sqrt(area) * 1.9, face: [Math.sin(screen.yaw), Math.cos(screen.yaw)] })
    })
  }
  /** Light arriving at a point that faces this way. */
  at(x: number, y: number, z: number, nx: number, ny: number, nz: number): Vec3 {
    const up = ny * 0.5 + 0.5, open = 0.62 + 0.38 * smooth(-4, 34, y), high = smooth(10, 60, y)
    const gold = Math.max(0, nx * TO_GOLD[0] + ny * TO_GOLD[1] + nz * TO_GOLD[2]) * high
    const light: Vec3 = [0, 1, 2].map(c => (FLOOR[c]! * (1 - up) + SKY[c]! * up) * open + GOLD[c]! * gold) as Vec3
    for (const s of this.cells.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)) ?? []) {
      const dx = s.at[0] - x, dy = s.at[1] - y, dz = s.at[2] - z, d2 = dx * dx + dy * dy + dz * dz
      if (d2 > s.reach * s.reach) continue
      const d = Math.sqrt(d2) + 1e-4, toward = (dx * nx + dy * ny + dz * nz) / d
      let k = clamp(toward * 0.8 + 0.2)
      if (s.face) k *= clamp(-(dx * s.face[0] + dz * s.face[1]) / d + 0.12)
      if (!k) continue
      const fall = 1 - d / s.reach
      k *= fall * fall / (d2 * 0.55 + 2.4)
      light[0] += s.tone[0] * k; light[1] += s.tone[1] * k; light[2] += s.tone[2] * k
    }
    return light
  }
}

type Turn = (x: number, y: number, z: number) => Vec3
/** Turns about a piece's own middle: roll, then tip, then yaw. */
export function turner(part: Pick<Part, 'yaw' | 'tip' | 'roll'>): Turn {
  const { yaw = 0, tip = 0, roll = 0 } = part, cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tip), st = Math.sin(tip), cr = Math.cos(roll), sr = Math.sin(roll)
  return (x, y, z) => {
    const ax = x * cr - y * sr, ay = x * sr + y * cr
    const by = ay * ct - z * st, bz = ay * st + z * ct
    return [ax * cy + bz * sy, by, -ax * sy + bz * cy]
  }
}

class Pile {
  readonly cast: Cast
  private readonly dusk: Dusk | null
  /** The longest a stretch of wall goes without a point of its own, for light to change along it. */
  private readonly stretch: number
  /** Without a dusk the colours are plain paint, and the way each point faces is kept: what the Blender set is lit from. */
  constructor(name: string, dusk: Dusk | null, stretch = 6.5) { this.cast = { name, positions: [], colors: [], lights: [], faces: [], rims: [], indices: [], ...(dusk ? {} : { normals: [] }) }; this.dusk = dusk; this.stretch = stretch }

  private point(p: Vec3, n: Vec3, paint: Vec3, look: Look, u: number, v: number, seed: number, rim: readonly [number, number] = [0, 0]) {
    const { positions, colors, lights, faces, rims } = this.cast
    positions.push(p[0], p[1], p[2]); colors.push(paint[0], paint[1], paint[2], 1)
    this.cast.normals?.push(n[0], n[1], n[2])
    const l = this.dusk && look !== 'glow' ? this.dusk.at(p[0], p[1], p[2], n[0], n[1], n[2]) : [1, 1, 1]
    lights.push(packLight(l[0]!), packLight(l[1]!), packLight(l[2]!), 1)
    faces.push(u, v, LOOKS.indexOf(look), seed); rims.push(rim[0], rim[1])
    return positions.length / 3 - 1
  }
  /** A sheet of points, `across` by `up`, seen from the side where across runs to the right. */
  sheet(across: number, up: number, at: (i: number, k: number) => { p: Vec3; n: Vec3; u: number; v: number }, paint: Vec3, look: Look, seed: number, rim?: readonly [number, number]) {
    const rows: number[][] = []
    for (let k = 0; k <= up; k++) { const row: number[] = []; for (let i = 0; i <= across; i++) { const { p, n, u, v } = at(i / across, k / up); row.push(this.point(p, n, paint, look, u, v, seed, rim)) } rows.push(row) }
    for (let k = 0; k < up; k++) for (let i = 0; i < across; i++) { const a = rows[k]![i]!, b = rows[k]![i + 1]!, c = rows[k + 1]![i + 1]!, d = rows[k + 1]![i]!
      // Nothing is drawn that is under the ground.
      if ([a, b, c, d].every(p => this.cast.positions[p * 3 + 1]! < -0.4)) continue
      this.cast.indices.push(a, b, c, a, c, d)
    }
  }
  add(part: Part) {
    const { shape, at, size: [w, h, d], color, look, seed = 0 } = part, paint = hex(color), turn = turner(part)
    const cx = at[0], cy = at[1] + h / 2, cz = at[2]
    const put = (x: number, y: number, z: number): Vec3 => { const t = turn(x, y, z); return [cx + t[0], cy + t[1], cz + t[2]] }
    const flat = part.yaw || part.tip || part.roll ? turn : (x: number, y: number, z: number): Vec3 => [x, y, z]
    if (shape === 'box') {
      // Each side: the way it faces, and which way is right for someone looking at it.
      const sides: [Vec3, Vec3, Vec3, number, number, number][] = [
        [[0, 0, 1], [-1, 0, 0], [0, 1, 0], w, h, d], [[0, 0, -1], [1, 0, 0], [0, 1, 0], w, h, d],
        [[1, 0, 0], [0, 0, 1], [0, 1, 0], d, h, w], [[-1, 0, 0], [0, 0, -1], [0, 1, 0], d, h, w],
        [[0, 1, 0], [1, 0, 0], [0, 0, 1], w, d, h],
      ]
      if (at[1] > 1.6 || part.tip || part.roll) sides.push([[0, -1, 0], [1, 0, 0], [0, 0, -1], w, d, h])
      sides.forEach(([n, r, u, across, up, deep], i) => {
        const tall = i < 4, cut = (long: number) => Math.min(Math.round(39 / this.stretch), Math.max(1, Math.round(long / this.stretch)))
        const normal = flat(...n), top = tall || look === 'glow' || look === 'goo' || look === 'flesh' ? look : 'plain'
        // Every wall starts its windows from its own middle, so corners match.
        this.sheet(look === 'glow' ? 1 : cut(across), look === 'glow' ? 1 : cut(up), (a, b) => {
          const s = (a - 0.5) * across, t = (b - 0.5) * up
          return { p: put(n[0] * deep / 2 + r[0] * s + u[0] * t, n[1] * deep / 2 + r[1] * s + u[1] * t, n[2] * deep / 2 + r[2] * s + u[2] * t), n: normal, u: s + across / 2, v: t + up / 2 }
        }, paint, top, seed + i, [across, up])
      })
    } else if (shape === 'tube' || shape === 'cone') {
      const top = part.top ?? 1, wide = Math.max(w, d), around = shape === 'cone' && w !== d ? 4 : wide < 0.6 ? 5 : wide < 3 ? 8 : wide < 8 ? 12 : 20, slope = (1 - top) * wide / 2 / h
      // A cone that is not round is a cat's ear: four flat sides.
      const start = around === 4 ? Math.PI / 4 : 0, stretch = around === 4 ? Math.SQRT2 : 1, rows = h > 9 && top > 0 ? 3 : 1
      const ring = (a: number, r: number): [number, number] => [Math.sin(start - a * Math.PI * 2) * w / 2 * r * stretch, Math.cos(start - a * Math.PI * 2) * d / 2 * r * stretch]
      const facing = (a: number): Vec3 => { const x = Math.sin(start - a * Math.PI * 2), z = Math.cos(start - a * Math.PI * 2), l = Math.hypot(1, slope); return flat(x / l, slope / l, z / l) }
      const wall = (from: number, to: number, cuts: number, tone = paint) => this.sheet(cuts, rows, (a, b) => {
        const t = from + (to - from) * a, [x, z] = ring(t, 1 + (top - 1) * b)
        return { p: put(x, (b - 0.5) * h, z), n: facing(cuts === 1 ? (from + to) / 2 : t), u: t * Math.PI * wide, v: b * h }
      }, tone, look, seed)
      if (around === 4) for (let i = 0; i < 4; i++) wall(i / 4, (i + 1) / 4, 1); else if (part.stripe) for (let i = 0; i < around; i++) wall(i / around, (i + 1) / around, 1, i % 2 ? hex(part.stripe) : paint); else wall(0, 1, around)
      const lid = (y: number, r: number, n: Vec3, turnBack: boolean) => {
        const normal = flat(...n), base = this.cast.positions.length / 3, plain = look === 'glow' ? 'glow' : 'plain'
        this.point(put(0, y, 0), normal, paint, plain, 0, 0, seed)
        for (let i = 0; i <= around; i++) { const [x, z] = ring(i / around, r); this.point(put(x, y, z), normal, paint, plain, 0, 0, seed) }
        for (let i = 0; i < around; i++) this.cast.indices.push(base, base + 1 + (turnBack ? i + 1 : i), base + 1 + (turnBack ? i : i + 1))
      }
      if (top > 0.02 && wide > 0.25) lid(h / 2, top, [0, 1, 0], false)
      if ((at[1] > 1.6 || part.tip || part.roll) && wide > 0.4) lid(-h / 2, 1, [0, -1, 0], true)
    } else if (shape === 'ball') {
      const big = Math.max(w, h, d), around = big < 1.2 ? 7 : big < 4 ? 9 : big < 30 ? 18 : 22, up = Math.max(4, Math.round(around * 0.55))
      this.sheet(around, up, (a, b) => {
        const t = -a * Math.PI * 2, e = (b - 0.5) * Math.PI, x = Math.sin(t) * Math.cos(e), y = Math.sin(e), z = Math.cos(t) * Math.cos(e)
        const l = Math.hypot(x / w, y / h, z / d) || 1
        return { p: put(x * w / 2, y * h / 2, z * d / 2), n: flat(x / w / l, y / h / l, z / d / l), u: a * big * 3, v: b * h }
      }, paint, look, seed)
    } else if (shape === 'turned') {
      // Whatever a potter could make: round one line, over the top and down the inside if the outline goes there.
      const line = part.outline ?? [[1, 0], [1, 1]], lumps = part.lumps ?? 0, big = Math.max(w, d), around = big < 0.8 ? 6 : big < 2 ? 8 : big < 6 ? 12 : big < 12 ? 16 : 22
      const lean = (i: number): [number, number] => { const [a, b] = [line[i]!, line[i + 1]!], x = (b[0] - a[0]) * big / 2, y = (b[1] - a[1]) * h, l = Math.hypot(x, y) || 1; return [y / l, -x / l] }
      let along = 0
      for (let i = 0; i + 1 < line.length; i++) {
        const [r0, y0] = line[i]!, [r1, y1] = line[i + 1]!, own = lean(i), long = Math.hypot((r1 - r0) * big / 2, (y1 - y0) * h), from = along
        // Two stretches that nearly go on in one line are rounded into each other; a sharp turn stays sharp.
        const [low, high] = [i ? lean(i - 1) : own, i + 2 < line.length ? lean(i + 1) : own].map(next => next[0] * own[0] + next[1] * own[1] > 0.45 ? [own[0] + next[0], own[1] + next[1]] : own) as [[number, number], [number, number]]
        this.sheet(around, 1, (a, b) => {
          const t = -a * Math.PI * 2, r = r0 + (r1 - r0) * b, up = y0 + (y1 - y0) * b, n = b ? high : low, l = Math.hypot(...n), bump = 1 + lumps * (Math.sin(t * 3 + seed + up * 5) + Math.sin(t * 5 + seed * 1.7 - up * 9) * 0.7), x = Math.sin(t), z = Math.cos(t)
          return { p: put(x * r * bump * w / 2, (up - 0.5) * h, z * r * bump * d / 2), n: flat(x * n[0] / l, n[1] / l, z * n[0] / l), u: a * Math.PI * big, v: from + b * long }
        }, paint, look, seed)
        along += long
      }
    } else if (shape === 'hose') {
      const line = part.path ?? [], n = line.length - 1, around = Math.max(w, d) < 0.35 ? 4 : Math.max(w, d) < 1.4 ? 6 : 10
      const way = (i: number): Vec3 => { const a = line[Math.max(0, i - 1)]!, b = line[Math.min(n, i + 1)]!, v: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
      const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v: Vec3): Vec3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
      // Each bend carries the last one's own side along, so that it never twists.
      const frames: [Vec3, Vec3][] = []; let side: Vec3 = Math.abs(way(0)[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0], along = 0
      for (let i = 0; i <= n; i++) { const f = way(i), across = unit(cross(f, side)); side = cross(across, f); frames.push([across, side]) }
      const far = line.map((p, i) => i ? along += Math.hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1], p[2] - line[i - 1]![2]) : 0)
      // Given a height, it is a ribbon that lies that far above its points.
      if (n > 0 && h) this.sheet(2, n, (a, b) => {
        const i = Math.round(b * n), f = way(i), l = Math.hypot(f[0], f[2]) || 1, wide = w + (d - w) * b, off = (0.5 - a) * wide
        return { p: [at[0] + line[i]![0] - f[2] / l * off, at[1] + line[i]![1] + h, at[2] + line[i]![2] + f[0] / l * off], n: [0, 1, 0], u: a * wide, v: far[i]! }
      }, paint, look, seed, [(w + d) / 2, along]); else if (n > 0) this.sheet(around, n, (a, b) => {
        const i = Math.round(b * n), [across, up] = frames[i]!, t = a * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), r = (w + (d - w) * b) / 2, m: Vec3 = [across[0] * c + up[0] * s, across[1] * c + up[1] * s, across[2] * c + up[2] * s]
        return { p: [at[0] + line[i]![0] + m[0] * r, at[1] + line[i]![1] + m[1] * r, at[2] + line[i]![2] + m[2] * r], n: m, u: a * Math.PI * Math.max(w, d), v: far[i]! }
      }, paint, look, seed)
    } else if (shape === 'wedge') {
      const l = Math.hypot(h, w / 2)
      for (const s of [-1, 1]) {
        const n = flat(s * h / l, w / 2 / l, 0)
        this.sheet(Math.max(1, Math.min(6, Math.round(d / 7))), 1, (a, b) => ({ p: put(s * w / 2 * (1 - b), (b - 0.5) * h, s * (a - 0.5) * d), n, u: a * d, v: b * l }), paint, look, seed, [d, l])
        const end = flat(0, 0, s)
        this.sheet(1, 1, (a, b) => ({ p: put(-s * (a - 0.5) * w * (1 - b), (b - 0.5) * h, s * d / 2), n: end, u: a * w, v: b * h }), paint, 'plain', seed)
      }
    } else if (shape === 'drip') {
      // Slime over a ledge: `at` is the middle of the top edge, `size` its width, how far the longest tongue hangs, and how far it stands off the wall.
      const tongues = Math.max(1, Math.round(w / (h > 20 ? 1.8 : 0.95))), cuts = tongues * (h > 1.5 ? 4 : 3), sag = (a: number) => {
        const t = a * tongues, i = Math.min(tongues - 1, Math.floor(t)), f = t - i, long = 0.3 + 0.7 * lose(i * 7.3 + seed * 1.9), round = Math.sin(Math.PI * clamp(f * 1.25 - 0.1))
        return h * (0.12 + long * 0.88 * Math.max(0, round) ** 0.7)
      }
      const top = at[1]
      this.sheet(cuts, h > 1.5 ? 2 : 1, (a, b) => {
        const down = sag(a) * (1 - b), out = d * (b > 0.99 ? 0.5 : b > 0.4 ? 1 : 0.75), t = turn((0.5 - a) * w, 0, out)
        return { p: [cx + t[0], top - down, cz + t[2]], n: turn(0, b > 0.99 ? 0.7 : 0.1, b > 0.99 ? 0.7 : 1), u: a * w, v: h - down }
      }, paint, 'goo', seed)
    } else {
      // A ring: `w` across its middle line, `h` thick.
      const around = w > 6 ? 28 : 14, tube = h > 1 ? 10 : 5
      this.sheet(around, tube, (a, b) => {
        const t = -a * Math.PI * 2, e = b * Math.PI * 2, r = w / 2 + Math.cos(e) * h / 2
        return { p: put(Math.sin(t) * r, Math.sin(e) * h / 2, Math.cos(t) * r), n: flat(Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e)), u: a * w * 3, v: b * h * 3 }
      }, paint, look, seed)
    }
  }
}

/** Which of the nine squares of the city a part stands in; what is outside it is all one far piece. */
export function squareOf([x, , z]: Vec3): string {
  if (Math.max(Math.abs(x), Math.abs(z)) > CITY.half + 4) return 'far'
  const third = (v: number) => v < -41 ? 0 : v > 41 ? 2 : 1
  return 'square-' + third(x) + third(z)
}
/** The city as ten meshes' worth of triangles. Each step makes one, so no frame has to wait for them all. */
export function* castCity(plan: CityPlan): Generator<Cast> {
  const dusk = new Dusk(plan), groups = new Map<string, Part[]>()
  for (const part of plan.parts) { const key = squareOf(part.at); groups.set(key, [...groups.get(key) ?? [], part]) }
  for (const [name, parts] of [...groups].sort()) {
    const pile = new Pile(name, dusk)
    for (const part of parts) pile.add(part)
    yield pile.cast
  }
}
/** The city as plain paint, leaving out what the Blender set has its own of: what tools/superfamous-city/ lights. */
export function* rawCity(plan: CityPlan, stretch: number): Generator<Cast> {
  const groups = new Map<string, Part[]>()
  plan.parts.forEach((part, i) => { if (plan.sculpts.some(({ parts: [from, to] }) => i >= from && i < to)) return; const key = squareOf(part.at); groups.set(key, [...groups.get(key) ?? [], part]) })
  for (const [name, parts] of [...groups].sort()) { const pile = new Pile(name, null, stretch); for (const part of parts) pile.add(part); yield pile.cast }
}
/** The ground's own light, on a grid `cells` wide over `size` metres. */
export function castGround(plan: CityPlan, size: number, cells: number): Cast {
  const pile = new Pile('ground', new Dusk(plan))
  pile.sheet(cells, cells, (a, b) => { const x = (a - 0.5) * size, z = (b - 0.5) * size; return { p: [x, 0, z], n: [0, 1, 0], u: x, v: z } }, [1, 1, 1], 'road', 0)
  return pile.cast
}
/** Things that move carry an even evening light with them. */
export function castThing(name: string, parts: readonly Part[]): Cast {
  const even = { at: (_x: number, _y: number, _z: number, nx: number, ny: number, nz: number): Vec3 => { const k = 0.62 + 0.34 * ny; return [k + 0.24 * Math.max(0, -nx), k + 0.2 * Math.max(0, nz), k * 1.05] } } as unknown as Dusk
  const pile = new Pile(name, even)
  for (const part of parts) pile.add(part)
  return pile.cast
}
