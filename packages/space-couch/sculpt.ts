// A small modeller for the Space Couch (t-050, t-138). Every shape is a grid
// of points with its light worked out once and kept in its colours, so a whole
// living room or a whole solar system is one mesh, one unlit material and one
// draw call (Quest 2 floor). Original procedural geometry; no model files.
// Pure: Babylon's left-handed metres, y up. spaceCouchRoom.ts draws it.
export type Vec3 = [number, number, number]
export type Rgb = readonly [number, number, number]
export type Paint = Rgb | ((point: Vec3, normal: Vec3) => Rgb)
/** The light that falls on a painted point, baked into the mesh. */
export type Light = (point: Vec3, normal: Vec3, color: Rgb) => Rgb
export type MeshData = { positions: number[]; normals: number[]; colors: number[]; uvs: number[]; indices: number[] }

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const times = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const clamp = (x: number, low = 0, high = 1) => Math.max(low, Math.min(high, x))
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
/** One step nearer to `goal`, and still once there. */
export const toward = (now: number, goal: number, step: number) => goal > now ? Math.min(goal, now + step) : Math.max(goal, now - step)
export const hex = (color: string): Rgb => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255) as unknown as Rgb

export function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const lattice = (x: number, y: number, z: number, seed: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(seed, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Smooth noise in 0..1. */
export function noise(p: Vec3, seed = 0) {
  const i = p.map(Math.floor) as Vec3, f = p.map((v, k) => { const t = v - i[k]!; return t * t * (3 - 2 * t) }) as Vec3
  let sum = 0
  for (let c = 0; c < 8; c++) {
    const x = c & 1, y = (c >> 1) & 1, z = c >> 2
    sum += lattice(i[0] + x, i[1] + y, i[2] + z, seed) * (x ? f[0] : 1 - f[0]) * (y ? f[1] : 1 - f[1]) * (z ? f[2] : 1 - f[2])
  }
  return sum
}
export function fbm(p: Vec3, octaves = 4, seed = 0) {
  let sum = 0, amount = 0.5, total = 0
  for (let o = 0; o < octaves; o++) { sum += amount * noise(times(p, 2 ** o), seed + o); total += amount; amount /= 2 }
  return sum / total
}

type Turn = { at: Vec3; yaw: number; pitch: number; roll: number; scale: number }
export type Place = Partial<Omit<Turn, 'at'>> & { at?: Vec3 }
/** Roll about z, then pitch about x, then yaw about y: Babylon's own order. */
function rotate(p: Vec3, t: Turn): Vec3 {
  let [x, y, z] = p
  if (t.roll) { const c = Math.cos(t.roll), s = Math.sin(t.roll); [x, y] = [x * c - y * s, x * s + y * c] }
  if (t.pitch) { const c = Math.cos(t.pitch), s = Math.sin(t.pitch); [y, z] = [y * c - z * s, y * s + z * c] }
  if (t.yaw) { const c = Math.cos(t.yaw), s = Math.sin(t.yaw); [x, z] = [x * c + z * s, z * c - x * s] }
  return [x, y, z]
}

export type BoxStyle = {
  /** Rounding of the edges, metres. */
  round?: number
  /** How far each face swells in the middle, metres: a cushion. */
  puff?: number
  /** Points along each flat side, for light that changes across it. */
  steps?: number
}

export class Sculpt {
  readonly mesh: MeshData = { positions: [], normals: [], colors: [], uvs: [], indices: [] }
  readonly #light: Light
  #turns: Turn[] = []
  readonly #coarse: boolean
  /** `coarse` rounds and swells with fewer points, for something seen from a distance. */
  constructor(light: Light = (_p, _n, c) => c, coarse = false) { this.#light = light; this.#coarse = coarse }
  get triangles() { return this.mesh.indices.length / 3 }

  /** Everything drawn inside `draw` is moved, turned and scaled as a whole. */
  within(place: Place, draw: () => void) {
    this.#turns.push({ at: place.at ?? [0, 0, 0], yaw: place.yaw ?? 0, pitch: place.pitch ?? 0, roll: place.roll ?? 0, scale: place.scale ?? 1 })
    draw()
    this.#turns.pop()
    return this
  }
  #point(p: Vec3): Vec3 { for (let i = this.#turns.length - 1; i >= 0; i--) { const t = this.#turns[i]!; p = add(rotate(times(p, t.scale), t), t.at) } return p }
  #normal(n: Vec3): Vec3 { for (let i = this.#turns.length - 1; i >= 0; i--) n = rotate(n, this.#turns[i]!); return n }

  #vertex(point: Vec3, normal: Vec3, paint: Paint, alpha: number, u: number, v: number) {
    const m = this.mesh, color = typeof paint === 'function' ? paint(point, normal) : paint
    const p = this.#point(point), n = this.#normal(normal), lit = this.#light(p, n, color)
    m.positions.push(...p); m.normals.push(...n); m.colors.push(lit[0], lit[1], lit[2], alpha); m.uvs.push(u, v)
    return m.positions.length / 3 - 1
  }
  /** Faces its normals whichever way its corners were walked. */
  #triangle(a: number, b: number, c: number) {
    const { positions: p, normals: n, indices } = this.mesh
    const at = (i: number): Vec3 => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!]
    const A = at(a), face = cross(sub(at(b), A), sub(at(c), A))
    if (Math.hypot(...face) < 1e-12) return
    const out = (n[a * 3]! + n[b * 3]! + n[c * 3]!) * face[0] + (n[a * 3 + 1]! + n[b * 3 + 1]! + n[c * 3 + 1]!) * face[1] + (n[a * 3 + 2]! + n[b * 3 + 2]! + n[c * 3 + 2]!) * face[2]
    if (out < 0) indices.push(a, b, c); else indices.push(a, c, b)
  }

  /** The one primitive: a sheet of points, with its normals worked out from it. `out` says which side is the front. */
  sheet(us: readonly number[], vs: readonly number[], at: (u: number, v: number) => Vec3, paint: Paint, options: { alpha?: number | ((u: number, v: number) => number); out?: (p: Vec3) => Vec3; flat?: Vec3 } = {}) {
    const rows: number[][] = [], e = 1e-3
    for (const u of us) {
      const row: number[] = []
      for (const v of vs) {
        const p = at(u, v)
        let n = options.flat
        if (!n) {
          const du = sub(at(u + e, v), at(u - e, v)), dv = sub(at(u, v + e), at(u, v - e))
          n = cross(du, dv)
          const outward = options.out?.(p)
          if (Math.hypot(...n) < 1e-12) n = outward ?? [0, 1, 0]
          else if (outward && dot(n, outward) < 0) n = times(n, -1)
          n = unit(n)
        }
        row.push(this.#vertex(p, n, paint, typeof options.alpha === 'function' ? options.alpha(u, v) : options.alpha ?? 1, u, v))
      }
      rows.push(row)
    }
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
      const a = rows[i]![j]!, b = rows[i]![j + 1]!, c = rows[i + 1]![j]!, d = rows[i + 1]![j + 1]!
      this.#triangle(a, b, c); this.#triangle(b, d, c)
    }
    return this
  }

  box(size: Vec3, centre: Vec3, paint: Paint, style: BoxStyle = {}) {
    const h = times(size, 0.5), r = Math.min(style.round ?? 0, ...h), puff = style.puff ?? 0, steps = Math.min(this.#coarse ? 2 : Infinity, style.steps ?? (puff ? 6 : 1))
    const inner = h.map(v => v - r) as Vec3
    const place = (q: Vec3, axis: number, a: number, b: number): Vec3 => {
      let p = q
      if (r) {
        const core = q.map((v, i) => clamp(v, -inner[i]!, inner[i]!)) as Vec3
        p = add(core, times(unit(sub(q, core)), r))
      }
      if (puff) p = p.map((v, i) => i === axis ? v + Math.sign(q[axis]!) * puff * (1 - a * a) * (1 - b * b) : v) as Vec3
      return add(p, centre)
    }
    const stops = (half: number) => {
      const bend = r ? (r < 0.02 || this.#coarse ? [0, 1] : r < 0.05 ? [0, 0.5, 1] : [0, 0.3, 0.62, 1]).map(t => (1 - Math.cos(t * Math.PI / 2)) * r) : [0]
      const flat = Array.from({ length: Math.max(0, steps - 1) }, (_, i) => -half + r + (2 * (half - r)) * (i + 1) / steps)
      return [...bend.map(b => -half + b), ...flat, ...bend.map(b => half - b).reverse()]
    }
    for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
      const i = (axis + 1) % 3, j = (axis + 2) % 3
      const flat = [0, 0, 0] as Vec3
      flat[axis] = side
      this.sheet(stops(h[i]!), stops(h[j]!), (u, v) => {
        const q = [0, 0, 0] as Vec3
        q[axis] = side * h[axis]!; q[i] = u; q[j] = v
        return place(q, axis, clamp(u / h[i]!, -1, 1), clamp(v / h[j]!, -1, 1))
      }, paint, r || puff ? { out: p => { const o = sub(p, centre); return add(times(o, 0.2), times(flat, 0.8 * h[axis]!)) } } : { flat })
    }
    return this
  }

  /** A profile of [radius, height] turned about the upright. */
  lathe(profile: readonly (readonly [number, number])[], centre: Vec3, paint: Paint, segments = 20, options: { alpha?: number } = {}) {
    const last = profile.length - 1
    const at = (row: number): readonly [number, number] => {
      const k = clamp(row, 0, last), i = Math.min(last - 1, Math.floor(k)), t = k - i, a = profile[i]!, b = profile[i + 1]!
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    // Each band has its own normals, so corners stay crisp.
    for (let row = 0; row < last; row++) {
      const [r0, y0] = profile[row]!, [r1, y1] = profile[row + 1]!
      const slope = unit([y1 - y0, r0 - r1, 0])
      for (const [ring, turnSign] of [[row, 1]] as const) {
        const us = [ring, ring + 1], vs = Array.from({ length: segments + 1 }, (_, s) => s / segments)
        const start: number[][] = us.map(u => vs.map(v => {
          const [r, y] = at(u), a = v * 2 * Math.PI
          return this.#vertex([centre[0] + Math.cos(a) * r, centre[1] + y, centre[2] + Math.sin(a) * r],
            [Math.cos(a) * slope[0] * turnSign, slope[1] * turnSign, Math.sin(a) * slope[0] * turnSign], paint, options.alpha ?? 1, v, u / last)
        }))
        for (let s = 0; s < segments; s++) {
          this.#triangle(start[0]![s]!, start[0]![s + 1]!, start[1]![s]!)
          this.#triangle(start[0]![s + 1]!, start[1]![s + 1]!, start[1]![s]!)
        }
      }
    }
    return this
  }
  cylinder(bottom: number, top: number, height: number, centre: Vec3, paint: Paint, segments = 18) {
    return this.lathe([[0, -height / 2], [bottom, -height / 2], [top, height / 2], [0, height / 2]], centre, paint, segments)
  }
  ball(radius: number | Vec3, centre: Vec3, paint: Paint, rings = 12, segments = 18, options: { alpha?: number; bump?: (direction: Vec3) => number; from?: number; to?: number } = {}) {
    const r: Vec3 = typeof radius === 'number' ? [radius, radius, radius] : radius
    const from = options.from ?? -1, to = options.to ?? 1
    return this.sheet(Array.from({ length: rings + 1 }, (_, i) => from + (to - from) * i / rings), Array.from({ length: segments + 1 }, (_, i) => i / segments), (u, v) => {
      const lat = u * Math.PI / 2, a = v * 2 * Math.PI, d: Vec3 = [Math.cos(lat) * Math.cos(a), Math.sin(lat), Math.cos(lat) * Math.sin(a)]
      const k = options.bump ? 1 + options.bump(d) : 1
      return [centre[0] + d[0] * r[0] * k, centre[1] + d[1] * r[1] * k, centre[2] + d[2] * r[2] * k]
    }, paint, { alpha: options.alpha, out: p => sub(p, centre) })
  }
  torus(radius: number, tube: number, centre: Vec3, paint: Paint, segments = 28, sides = 8) {
    return this.sheet(Array.from({ length: segments + 1 }, (_, i) => i / segments), Array.from({ length: sides + 1 }, (_, i) => i / sides), (u, v) => {
      const a = u * 2 * Math.PI, b = v * 2 * Math.PI, r = radius + Math.cos(b) * tube
      return [centre[0] + Math.cos(a) * r, centre[1] + Math.sin(b) * tube, centre[2] + Math.sin(a) * r]
    }, paint, { out: p => { const d = sub(p, centre), flat = Math.hypot(d[0], d[2]) || 1; return [d[0] - d[0] / flat * radius, d[1], d[2] - d[2] / flat * radius] } })
  }
  /** A bent tube through points: lamp stems, legs, whiskers. */
  tube(points: readonly Vec3[], thickness: number | ((t: number) => number), paint: Paint, sides = 7) {
    const last = points.length - 1
    const at = (t: number): Vec3 => { const k = clamp(t, 0, 1) * last, i = Math.min(last - 1, Math.floor(k)), f = k - i; return add(points[i]!, times(sub(points[i + 1]!, points[i]!), f)) }
    return this.sheet(Array.from({ length: last * 3 + 1 }, (_, i) => i / (last * 3)), Array.from({ length: sides + 1 }, (_, i) => i / sides), (t, v) => {
      const along = unit(sub(at(t + 0.02), at(t - 0.02))), side = unit(cross(Math.abs(along[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], along)), up = cross(along, side)
      const a = v * 2 * Math.PI, r = typeof thickness === 'function' ? thickness(clamp(t)) : thickness
      return add(at(t), add(times(side, Math.cos(a) * r), times(up, Math.sin(a) * r)))
    }, paint, { out: p => { let best = 0, near = Infinity; for (let i = 0; i <= last * 3; i++) { const d = Math.hypot(...sub(p, at(i / (last * 3)))); if (d < near) { near = d; best = i } } return sub(p, at(best / (last * 3))) } })
  }
  /** A flat round, facing up unless turned. */
  disc(radius: number, centre: Vec3, paint: Paint, options: { rings?: number; segments?: number; alpha?: (r: number) => number; inner?: number; up?: Vec3 } = {}) {
    const rings = options.rings ?? 1, segments = options.segments ?? 24, inner = options.inner ?? 0
    return this.sheet(Array.from({ length: rings + 1 }, (_, i) => inner + (1 - inner) * i / rings), Array.from({ length: segments + 1 }, (_, i) => i / segments), (u, v) => {
      const a = v * 2 * Math.PI
      return [centre[0] + Math.cos(a) * u * radius, centre[1], centre[2] + Math.sin(a) * u * radius]
    }, paint, { flat: options.up ?? [0, 1, 0], alpha: options.alpha ? u => options.alpha!(u) : 1 })
  }
  /** A four-cornered card facing `normal`, for soft round sprites. */
  card(centre: Vec3, normal: Vec3, size: number, color: Rgb, alpha = 1, stretch = 1) {
    const n = unit(normal), right = unit(Math.abs(n[1]) > 0.98 ? [1, 0, 0] : cross([0, 1, 0], n)), up = cross(n, right), start = this.mesh.positions.length / 3
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const)
      this.#vertex(add(centre, add(times(right, x * size / 2), times(up, y * size * stretch / 2))), n, color, alpha, (x + 1) / 2, (y + 1) / 2)
    this.#triangle(start, start + 1, start + 2); this.#triangle(start, start + 2, start + 3)
    return this
  }
}
