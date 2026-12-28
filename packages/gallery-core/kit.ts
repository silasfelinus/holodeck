// The gallery's asset kits (t-032 Phase 3): the shapes that furnish every
// layout, as plain triangles. A piece is a function that adds itself to a
// Shape, so a whole room of pieces is one mesh and one draw call, however many
// there are. Everything is drawn unlit with its shade worked into the vertex
// colours. Nothing here is a model file. frames.ts has the frames and mounts,
// stage.ts sets the Wall of Wonders and the Dreamscape, museumBuild.ts the
// Infinite Museum. Pure and deterministic; metres, y up.
export type Vec3 = [number, number, number]
export type Rgb = [number, number, number]
export type KitMesh = { positions: number[]; colors: number[]; uvs: number[]; indices: number[] }

export const rgb = (hex: string): Rgb => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const tint = (a: Rgb, k: number): Rgb => [Math.min(1, a[0] * k), Math.min(1, a[1] * k), Math.min(1, a[2] * k)]
export const BLACK: Rgb = [0, 0, 0]

/** How bright a face is by the way it looks. */
export type Shade = (normal: Vec3) => number
/** Soft daylight from the south-west and above, so every face of a corner reads: the museum's. */
const SUN: Vec3 = [-0.42, 0.78, -0.46]
export const daylight: Shade = n => 0.85 + 0.17 * Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) + (n[1] < -0.9 ? 0.06 : 0)
/** A dim room lit by its screens, which stand to the north. */
export const screenlight: Shade = n => 0.74 + 0.3 * Math.max(0, n[1]) + 0.34 * Math.max(0, n[2]) - 0.14 * Math.max(0, -n[1])

const TURN = 2 * Math.PI
/** Three rows of a turning matrix, and where it is put. */
type Placing = { m: readonly number[]; t: Vec3 }

export class Shape {
  readonly mesh: KitMesh = { positions: [], colors: [], uvs: [], indices: [] }
  readonly shade: Shade
  #at: Placing | null = null
  constructor(shade: Shade = daylight) { this.shade = shade }

  /** Everything `work` adds stands at a point, turned by `yaw` and tipped back by `pitch` as a screen is. */
  at(position: Vec3, yaw: number, work: () => void, pitch = 0) {
    const before = this.#at, c = Math.cos(yaw), s = Math.sin(yaw), cp = Math.cos(-pitch), sp = Math.sin(-pitch)
    // About its own level axis first, then about the upright; the same turn galleryRoom.ts gives a screen.
    const m = [c, sp * s, cp * s, 0, cp, -sp, -s, sp * c, cp * c]
    this.#at = before ? { m: times(before.m, m), t: moved(before, position) } : { m, t: position }
    try { work() } finally { this.#at = before }
  }
  #point(p: Vec3): Vec3 { return this.#at ? moved(this.#at, p) : p }
  #way(n: Vec3): Vec3 { const m = this.#at?.m; return m ? [m[0]! * n[0] + m[1]! * n[1] + m[2]! * n[2], m[3]! * n[0] + m[4]! * n[1] + m[5]! * n[2], m[6]! * n[0] + m[7]! * n[1] + m[8]! * n[2]] : n }

  /** Four corners in order round the edge, facing `normal`, in exactly these colours. */
  quad(points: readonly Vec3[], normal: Vec3, colors: Rgb | readonly Rgb[], alpha: number | readonly number[] = 1, uvs?: readonly (readonly [number, number])[], both = false) {
    const m = this.mesh, base = m.positions.length / 3, [a, b, c] = points as [Vec3, Vec3, Vec3]
    // Pushed one number at a time: a hall is some four thousand of these, built between two frames.
    const each = Array.isArray(colors[0]) ? colors as readonly Rgb[] : undefined, all = colors as Rgb
    for (let i = 0; i < 4; i++) {
      const p = this.#point(points[i]!), color = each ? each[i]! : all, uv = uvs?.[i]
      m.positions.push(p[0], p[1], p[2])
      m.colors.push(Math.min(1, color[0]), Math.min(1, color[1]), Math.min(1, color[2]), typeof alpha === 'number' ? alpha : alpha[i]!)
      m.uvs.push(uv ? uv[0] : 0, uv ? uv[1] : 0)
    }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const facing = (uy * vz - uz * vy) * normal[0] + (uz * vx - ux * vz) * normal[1] + (ux * vy - uy * vx) * normal[2]
    // Babylon's left-handed front faces wind the other way from the cross product. A corner given twice makes a triangle.
    const d = points[3]!, three = (d[0] === c[0] && d[1] === c[1] && d[2] === c[2]) || (d[0] === a[0] && d[1] === a[1] && d[2] === a[2])
    if (facing < 0 || both) { m.indices.push(base, base + 1, base + 2); if (!three) m.indices.push(base, base + 2, base + 3) }
    if (facing >= 0 || both) { m.indices.push(base, base + 2, base + 1); if (!three) m.indices.push(base, base + 3, base + 2) }
  }
  /** Rounder than flat faces need: light from above and from where the shade is brightest. */
  #round(w: Vec3) { return this.shade === daylight ? 0.62 + 0.42 * Math.max(0, w[0] * SUN[0] + w[1] * SUN[1] + w[2] * SUN[2]) + 0.08 * w[1] : this.shade(w) }
  /** Any triangles at all, already wound like the rest: where each point goes and what colour it is. */
  soup(of: { normals: ArrayLike<number>; indices: ArrayLike<number> }, at: (v: number) => Vec3, color: (v: number) => Rgb) {
    const m = this.mesh, base = m.positions.length / 3
    for (let v = 0; v < of.normals.length / 3; v++) {
      const p = this.#point(at(v)), k = this.#round(this.#way([of.normals[v * 3]!, of.normals[v * 3 + 1]!, of.normals[v * 3 + 2]!])), c = color(v)
      m.positions.push(p[0], p[1], p[2]); m.uvs.push(0, 0)
      m.colors.push(Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k), 1)
    }
    for (let i = 0; i < of.indices.length; i++) m.indices.push(base + of.indices[i]!)
  }
  /** The same, shaded by the way it faces. */
  face(points: readonly Vec3[], normal: Vec3, color: Rgb, k = 1) { this.quad(points, normal, tint(color, this.shade(this.#way(normal)) * k)) }
  flat(x0: number, z0: number, x1: number, z1: number, y: number, up: boolean, color: Rgb, alpha = 1) {
    const n: Vec3 = [0, up ? 1 : -1, 0]
    this.quad([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], n, tint(color, this.shade(n)), alpha)
  }
  /** An upright wall between two floor points, darker towards the floor and a little towards the ceiling. */
  wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, normal: Vec3, color: Rgb) {
    const s = this.shade(this.#way(normal)), rows: [number, number][] = [[y0, 0.8], [Math.min(y0 + 0.9, y1), 0.97], ...(y1 - y0 > 3.4 ? [[y1 - 1.1, 1] as [number, number]] : []), [y1, y1 - y0 > 3.4 ? 0.95 : 1]]
    for (let i = 0; i + 1 < rows.length; i++) {
      const [ya, a] = rows[i]!, [yb, b] = rows[i + 1]!
      if (yb - ya < 0.01) continue
      const low = tint(color, s * a), high = tint(color, s * b)
      this.quad([[x0, ya, z0], [x1, ya, z1], [x1, yb, z1], [x0, yb, z0]], normal, [low, low, high, high])
    }
  }
  /** `skip` leaves out faces nobody sees: t top, b bottom. */
  box(centre: Vec3, half: Vec3, color: Rgb, skip = '') {
    const [x, y, z] = centre, [a, b, c] = half
    this.face([[x + a, y - b, z - c], [x + a, y - b, z + c], [x + a, y + b, z + c], [x + a, y + b, z - c]], [1, 0, 0], color)
    this.face([[x - a, y - b, z - c], [x - a, y - b, z + c], [x - a, y + b, z + c], [x - a, y + b, z - c]], [-1, 0, 0], color)
    this.face([[x - a, y - b, z + c], [x + a, y - b, z + c], [x + a, y + b, z + c], [x - a, y + b, z + c]], [0, 0, 1], color)
    this.face([[x - a, y - b, z - c], [x + a, y - b, z - c], [x + a, y + b, z - c], [x - a, y + b, z - c]], [0, 0, -1], color)
    if (!skip.includes('t')) this.face([[x - a, y + b, z - c], [x + a, y + b, z - c], [x + a, y + b, z + c], [x - a, y + b, z + c]], [0, 1, 0], color)
    if (!skip.includes('b')) this.face([[x - a, y - b, z - c], [x + a, y - b, z - c], [x + a, y - b, z + c], [x - a, y - b, z + c]], [0, -1, 0], color)
  }
  ball(centre: Vec3, radius: Vec3, color: Rgb, around = 14, up = 9) {
    const m = this.mesh, base = m.positions.length / 3
    for (let i = 0; i <= up; i++) for (let j = 0; j <= around; j++) {
      const lat = (i / up - 0.5) * Math.PI, lon = j / around * TURN, n: Vec3 = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)], w = this.#way(n)
      const c = tint(color, this.#round(w))
      const p = this.#point([centre[0] + n[0] * radius[0], centre[1] + n[1] * radius[1], centre[2] + n[2] * radius[2]])
      m.positions.push(p[0], p[1], p[2]); m.colors.push(c[0], c[1], c[2], 1); m.uvs.push(0, 0)
    }
    const row = around + 1
    for (let i = 0; i < up; i++) for (let j = 0; j < around; j++) { const a = base + i * row + j; m.indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row) }
  }
  /** An upright tube, open at both ends. */
  tube(x: number, z: number, y0: number, y1: number, r0: number, r1: number, color: Rgb, sides = 18) {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * TURN, b = (i + 1) / sides * TURN, n: Vec3 = [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)]
      this.face([[x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0], [x + Math.cos(b) * r0, y0, z + Math.sin(b) * r0], [x + Math.cos(b) * r1, y1, z + Math.sin(b) * r1], [x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1]], n, color)
    }
  }
  /** A round top in exactly this colour; `sides` even. */
  disc(x: number, z: number, y: number, r: number, color: Rgb, sides = 18, up = true) {
    for (let i = 0; i < sides; i += 2) {
      const at = (k: number): Vec3 => [x + Math.cos(k / sides * TURN) * r, y, z + Math.sin(k / sides * TURN) * r]
      this.quad([[x, y, z], at(i), at(i + 1), at(i + 2)], [0, up ? 1 : -1, 0], color)
    }
  }
  /** A square bar between any two points; its ends are open. */
  bar(from: Vec3, to: Vec3, half: number, color: Rgb) {
    const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], l = Math.hypot(...d)
    if (l < 1e-6) return
    const u: Vec3 = [d[0] / l, d[1] / l, d[2] / l], a = unit(cross(Math.abs(u[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], u)), b = cross(u, a)
    const corner = (p: Vec3, i: number, j: number): Vec3 => [0, 1, 2].map(k => p[k]! + (a[k]! * i + b[k]! * j) * half) as Vec3
    for (const [i, j, n] of [[1, 0, a], [-1, 0, neg(a)], [0, 1, b], [0, -1, neg(b)]] as const) {
      const [p, q] = i ? [[i, -1], [i, 1]] as const : [[-1, j], [1, j]] as const
      this.face([corner(from, p[0], p[1]), corner(from, q[0], q[1]), corner(to, q[0], q[1]), corner(to, p[0], p[1])], n, color)
    }
  }
  /**
   * A block bent round the upright through the origin, from one angle to another (0 is north, growing to the east),
   * between two radii. `skip`: b bottom, t top, i inner side, o outer side, e the ends.
   */
  arc(r0: number, r1: number, y0: number, y1: number, from: number, to: number, steps: number, color: Rgb, skip = 'b') {
    const p = (a: number, r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r]
    for (let i = 0; i < steps; i++) {
      const a = from + (to - from) * i / steps, b = from + (to - from) * (i + 1) / steps, m = (a + b) / 2, out: Vec3 = [Math.sin(m), 0, Math.cos(m)]
      if (!skip.includes('t')) this.face([p(a, r0, y1), p(a, r1, y1), p(b, r1, y1), p(b, r0, y1)], [0, 1, 0], color)
      if (!skip.includes('b')) this.face([p(a, r0, y0), p(a, r1, y0), p(b, r1, y0), p(b, r0, y0)], [0, -1, 0], color)
      if (!skip.includes('i')) this.face([p(a, r0, y0), p(b, r0, y0), p(b, r0, y1), p(a, r0, y1)], neg(out), color)
      if (!skip.includes('o')) this.face([p(a, r1, y0), p(b, r1, y0), p(b, r1, y1), p(a, r1, y1)], out, color)
    }
    if (skip.includes('e') || Math.abs(Math.abs(to - from) - TURN) < 1e-6) return
    const way = Math.sign(to - from)
    for (const [a, s] of [[from, -way], [to, way]] as const) this.face([p(a, r0, y0), p(a, r1, y0), p(a, r1, y1), p(a, r0, y1)], [Math.cos(a) * s, 0, -Math.sin(a) * s], color)
  }
  /** A flat ring lying down, in exactly these colours from its inner edge to its outer one. */
  annulus(r0: number, r1: number, y: number, inner: Rgb, outer: Rgb = inner, steps = 48, alpha: readonly [number, number] = [1, 1], from = 0, to = TURN) {
    const p = (a: number, r: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r]
    for (let i = 0; i < steps; i++) {
      const a = from + (to - from) * i / steps, b = from + (to - from) * (i + 1) / steps
      this.quad([p(a, r0), p(a, r1), p(b, r1), p(b, r0)], [0, 1, 0], [inner, outer, outer, inner], [alpha[0], alpha[1], alpha[1], alpha[0]])
    }
  }
  /** A round light seen face on from `toward`: bright in the middle, nothing at the rim. For meshes drawn as added light. */
  halo(centre: Vec3, radius: number, color: Rgb, strength: number, toward: Vec3 = [0, 1.65, 0], sides = 12) {
    const n = unit([toward[0] - centre[0], toward[1] - centre[1], toward[2] - centre[2]]), right = unit(Math.abs(n[1]) > 0.98 ? [1, 0, 0] : cross([0, 1, 0], n)), up = cross(n, right)
    const at = (k: number, r: number): Vec3 => [0, 1, 2].map(i => centre[i]! + (right[i]! * Math.cos(k / sides * TURN) + up[i]! * Math.sin(k / sides * TURN)) * r) as Vec3
    for (let k = 0; k < sides; k++) {
      this.quad([centre, at(k, radius * 0.4), at(k + 1, radius * 0.4), centre], n, color, [strength, strength * 0.34, strength * 0.34, strength])
      this.quad([at(k, radius * 0.4), at(k, radius), at(k + 1, radius), at(k + 1, radius * 0.4)], n, color, [strength * 0.34, 0, 0, strength * 0.34])
    }
  }
}
function times(a: readonly number[], b: readonly number[]) { return Array.from({ length: 9 }, (_, i) => { const r = Math.floor(i / 3) * 3, c = i % 3; return a[r]! * b[c]! + a[r + 1]! * b[c + 3]! + a[r + 2]! * b[c + 6]! }) }
function moved({ m, t }: Placing, p: Vec3): Vec3 { return [m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + t[0], m[3]! * p[0] + m[4]! * p[1] + m[5]! * p[2] + t[1], m[6]! * p[0] + m[7]! * p[1] + m[8]! * p[2] + t[2]] }
const neg = (v: Vec3): Vec3 => [-v[0], -v[1], -v[2]]
export const unit = (v: Vec3): Vec3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const triangles = (m: KitMesh) => m.indices.length / 3

// ----- seating -----
/** A long upholstered bench on a recessed foot, its length along x. */
export function bench(s: Shape, halfLong: number, halfWide: number, height: number, cushion: Rgb, foot: Rgb) {
  s.box([0, height * 0.24, 0], [halfLong - 0.1, height * 0.24, halfWide - 0.07], foot, 'tb')
  s.box([0, height * 0.74, 0], [halfLong, height * 0.26, halfWide], cushion)
  // The seam that says it is soft.
  for (const w of [-1, 1]) s.face([[-halfLong, height * 0.7, w * (halfWide + 0.004)], [halfLong, height * 0.7, w * (halfWide + 0.004)], [halfLong, height * 0.74, w * (halfWide + 0.004)], [-halfLong, height * 0.74, w * (halfWide + 0.004)]], [0, 0, w], cushion, 0.62)
}
/** A sofa bent round the viewing spot, facing in. */
export function curvedSofa(s: Shape, radius: number, from: number, to: number, seat: Rgb, foot: Rgb, steps = 8) {
  const gap = 0.012
  s.arc(radius + 0.1, radius + 0.82, 0, 0.14, from + gap, to - gap, steps, foot, 'bt')
  s.arc(radius, radius + 0.7, 0.14, 0.43, from, to, steps, seat, 'bo')
  s.arc(radius + 0.66, radius + 0.9, 0.14, 0.84, from, to, steps, tint(seat, 0.86))
  const arm = 0.2 / radius
  for (const [a, b] of [[from, from + arm], [to - arm, to]] as const) s.arc(radius + 0.02, radius + 0.67, 0.42, 0.6, a, b, 1, tint(seat, 0.92))
}
/** A round stool. */
export function pouf(s: Shape, radius: number, height: number, color: Rgb, sides = 14) {
  s.tube(0, 0, 0.03, height * 0.8, radius * 0.94, radius, color, sides)
  s.tube(0, 0, height * 0.8, height, radius, radius * 0.86, tint(color, 1.05), sides)
  s.disc(0, 0, height, radius * 0.86, tint(color, s.shade([0, 1, 0])), sides)
}
/** A ring of seat round a planter. */
export function ringSeat(s: Shape, inner: number, outer: number, height: number, color: Rgb, foot: Rgb, steps = 20) {
  s.arc(inner, outer - 0.1, 0, height * 0.5, 0, TURN, steps, foot, 'bti')
  s.arc(inner, outer, height * 0.5, height, 0, TURN, steps, color, 'bi')
}

// ----- pillars and accents -----
/** A square pier with a foot, a collar under each floor it carries and a seam of light up one side. */
export function pier(s: Shape, half: number, height: number, every: number, color: Rgb, accent: Rgb, seam: Rgb) {
  s.box([0, height / 2, 0], [half, height / 2, half], color, 'tb')
  for (let y = 0; y < height - 0.1; y += every) {
    s.box([0, y + 0.09, 0], [half + 0.05, 0.09, half + 0.05], accent, 'b')
    s.box([0, Math.min(height, y + every) - 0.36, 0], [half + 0.035, 0.035, half + 0.035], accent)
  }
  for (const n of [-1, 1]) s.quad([[-0.03, 0.3, n * (half + 0.006)], [0.03, 0.3, n * (half + 0.006)], [0.03, height - 0.5, n * (half + 0.006)], [-0.03, height - 0.5, n * (half + 0.006)]], [0, 0, n], seam)
}
/** A tapering pylon with a light in its edge: the ends of the wall where no rig carries it. */
export function pylon(s: Shape, half: number, height: number, color: Rgb, seam: Rgb) {
  const top = half * 0.42, H = height
  s.box([0, 0.12, 0], [half + 0.16, 0.12, half + 0.16], tint(color, 0.8), 'b')
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const at = (a: number, h: number, r: number): Vec3 => x ? [x * r, h, a * r] : [a * r, h, z * r]
    s.face([at(-1, 0.24, half), at(1, 0.24, half), at(1, H, top), at(-1, H, top)], unit([x, 0.04, z]), color)
    s.quad([at(-0.09, 0.5, half + 0.006), at(0.09, 0.5, half + 0.006), at(0.09, H * 0.94, top + 0.012), at(-0.09, H * 0.94, top + 0.012)], [x, 0, z], [tint(seam, 0.35), tint(seam, 0.35), seam, seam])
    s.quad([at(-1, H, top), at(1, H, top), [0, H + half * 1.5, 0], [0, H + half * 1.5, 0]], unit([x, 0.6, z]), [seam, seam, tint(seam, 1.2), tint(seam, 1.2)])
  }
}
/** An upright of stage truss: four legs and their braces. */
export function trussTower(s: Shape, half: number, height: number, color: Rgb) {
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const, bays = Math.max(2, Math.round(height / 1.1))
  s.box([0, 0.05, 0], [half + 0.18, 0.05, half + 0.18], tint(color, 0.7), 'b')
  for (const [x, z] of legs) s.bar([x * half, 0.1, z * half], [x * half, height, z * half], 0.045, color)
  for (let i = 0; i < 4; i++) {
    const a = legs[i]!, b = legs[(i + 1) % 4]!
    for (let k = 0; k < bays; k++) {
      const y0 = 0.1 + (height - 0.1) * k / bays, y1 = 0.1 + (height - 0.1) * (k + 1) / bays, [p, q] = k % 2 ? [a, b] : [b, a]
      s.bar([p[0] * half, y0, p[1] * half], [q[0] * half, y1, q[1] * half], 0.022, tint(color, 0.85))
    }
  }
}
/** A truss along a line of points: two chords one above the other, zigzag between. */
export function truss(s: Shape, points: readonly Vec3[], deep: number, color: Rgb) {
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!, b = points[i + 1]!, down = (p: Vec3): Vec3 => [p[0], p[1] - deep, p[2]], half: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    s.bar(a, b, 0.045, color); s.bar(down(a), down(b), 0.045, color)
    s.bar(down(a), half, 0.022, tint(color, 0.85)); s.bar(half, down(b), 0.022, tint(color, 0.85))
  }
}
/** A small tree in a round pot. */
export function planter(s: Shape, radius: number, height: number, pot: Rgb, leaf: Rgb, trunk: Rgb) {
  const deep = 0.55
  s.tube(0, 0, 0, deep, radius * 0.86, radius, pot, 16)
  s.disc(0, 0, deep - 0.05, radius * 0.94, tint(trunk, 0.6), 16)
  crown(s, height, leaf, trunk, deep - 0.05)
}
/** The tree itself: a trunk that leans and forks, and rounded clouds of leaves. */
export function crown(s: Shape, height: number, leaf: Rgb, trunk: Rgb, from = 0) {
  const fork: Vec3 = [0.05 * height, from + (height - from) * 0.45, 0.02 * height]
  s.bar([0, from, 0], fork, 0.028 * height, trunk)
  for (const [x, y, z, r, k] of [[-0.17, 0.7, 0.05, 0.19, 0.94], [0.2, 0.74, -0.08, 0.2, 1.04], [0.02, 0.86, 0.04, 0.21, 1.12], [0.06, 0.66, 0.18, 0.15, 0.86], [-0.03, 0.72, -0.18, 0.16, 0.9]] as const) {
    s.bar(fork, [x * height, y * height, z * height], 0.012 * height, trunk)
    s.ball([x * height, y * height, z * height], [r * height, r * height * 0.78, r * height], tint(leaf, k), 9, 6)
  }
}
/** A closed band of colour standing on its edge. */
export function hoopSculpture(s: Shape, base: number, size: number, colors: readonly Rgb[]) {
  colors.forEach((color, i) => {
    const r = size * (0.62 - i * 0.17), y = base + size * 0.72, turn = 0.5 + i * 0.95, wide = 0.1 * size, thick = 0.055 * size, steps = 18
    s.at([0, y - (0.62 * size - r), 0], turn, () => {
      for (let k = 0; k < steps; k++) {
        const a = k / steps * TURN, b = (k + 1) / steps * TURN, m = (a + b) / 2
        const p = (t: number, q: number, z: number): Vec3 => [Math.cos(t) * q, Math.sin(t) * q, z], out: Vec3 = [Math.cos(m), Math.sin(m), 0]
        s.face([p(a, r + thick, -wide), p(b, r + thick, -wide), p(b, r + thick, wide), p(a, r + thick, wide)], out, color)
        s.face([p(a, r - thick, -wide), p(b, r - thick, -wide), p(b, r - thick, wide), p(a, r - thick, wide)], neg(out), color, 0.86)
        for (const w of [-1, 1]) s.face([p(a, r - thick, w * wide), p(a, r + thick, w * wide), p(b, r + thick, w * wide), p(b, r - thick, w * wide)], [0, 0, w], color, 0.94)
      }
    })
  })
}
/** A slab that turns as it climbs. */
export function twistSculpture(s: Shape, base: number, size: number, colors: readonly Rgb[]) {
  const steps = 14, tall = size * 1.6, corner = (k: number, i: number): Vec3 => {
    const t = k / steps, a = t * 2.4 + i * Math.PI / 2 + 0.4, r = size * 0.36 * (1 - 0.35 * t) * (i % 2 ? 1 : 0.55)
    return [Math.cos(a) * r, base + t * tall, Math.sin(a) * r]
  }
  for (let k = 0; k < steps; k++) for (let i = 0; i < 4; i++) {
    const p = corner(k, i), q = corner(k, (i + 1) % 4), r = corner(k + 1, (i + 1) % 4), u = corner(k + 1, i), n = unit([p[0] + q[0] + r[0] + u[0], 0, p[2] + q[2] + r[2] + u[2]])
    s.face([p, q, r, u], n, mix(colors[i % 2]!, colors[2]!, k / steps))
  }
  s.quad([0, 1, 2, 3].map(i => corner(steps, i)), [0, 1, 0], tint(colors[2]!, 1.05))
}

// ----- lights -----
/** A bright strip under a ceiling. */
export function stripLight(s: Shape, x: number, z: number, halfX: number, halfZ: number, y: number, color: Rgb) { s.quad([[x - halfX, y, z - halfZ], [x + halfX, y, z - halfZ], [x + halfX, y, z + halfZ], [x - halfX, y, z + halfZ]], [0, -1, 0], color) }
/** A hoop of light hung from `up` metres above by three wires. */
export function ringPendant(s: Shape, radius: number, up: number, metal: Rgb, light: Rgb, steps = 20) {
  s.arc(radius - 0.05, radius + 0.05, -0.05, 0.05, 0, TURN, steps, metal, 'bio')
  for (const [r, n] of [[radius - 0.05, -1], [radius + 0.05, 1]] as const) for (let i = 0; i < steps; i++) {
    const a = i / steps * TURN, b = (i + 1) / steps * TURN, m = (a + b) / 2, p = (t: number, y: number): Vec3 => [Math.sin(t) * r, y, Math.cos(t) * r]
    s.quad([p(a, -0.05), p(b, -0.05), p(b, 0.05), p(a, 0.05)], [Math.sin(m) * n, 0, Math.cos(m) * n], light)
  }
  s.arc(radius - 0.05, radius + 0.05, -0.05, -0.05, 0, TURN, steps, light, 'tio')
  for (let i = 0; i < 3; i++) { const a = i / 3 * TURN; s.bar([Math.sin(a) * radius, 0.05, Math.cos(a) * radius], [0, up, 0], 0.008, metal) }
}
/** A spotlight on a stalk, looking along `aim`. */
export function spot(s: Shape, at: Vec3, aim: Vec3, size: number, metal: Rgb, light: Rgb) {
  const d = unit(aim), nose: Vec3 = [at[0] + d[0] * size, at[1] - size * 0.9 + d[1] * size, at[2] + d[2] * size], tail: Vec3 = [at[0] - d[0] * size * 0.5, at[1] - size * 0.9 - d[1] * size * 0.5, at[2] - d[2] * size * 0.5]
  s.bar(at, [at[0], at[1] - size * 0.9, at[2]], size * 0.1, metal)
  s.bar(tail, nose, size * 0.38, metal)
  const a = unit(cross(Math.abs(d[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], d)), b = cross(d, a), k = size * 0.32
  s.quad(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => [0, 1, 2].map(c => nose[c]! + (a[c]! * i + b[c]! * j) * k - d[c]! * 0.004) as Vec3), d, light)
  // Its back is closed.
  s.face(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => [0, 1, 2].map(c => tail[c]! + (a[c]! * i + b[c]! * j) * size * 0.38) as Vec3), neg(d), metal)
}
/** A bollard with a glowing head, for the edge of a floor. */
export function bollard(s: Shape, height: number, metal: Rgb, light: Rgb) {
  s.tube(0, 0, 0, height * 0.78, 0.075, 0.06, metal, 6)
  for (let i = 0; i < 6; i++) { const a = i / 6 * TURN, b = (i + 1) / 6 * TURN, m = (a + b) / 2; s.quad([[Math.cos(a) * 0.06, height * 0.78, Math.sin(a) * 0.06], [Math.cos(b) * 0.06, height * 0.78, Math.sin(b) * 0.06], [Math.cos(b) * 0.06, height, Math.sin(b) * 0.06], [Math.cos(a) * 0.06, height, Math.sin(a) * 0.06]], [Math.cos(m), 0, Math.sin(m)], light) }
  s.disc(0, 0, height, 0.075, tint(metal, 1.2), 6)
}
/** A floating lantern: a paper globe lit from inside, held between two caps. */
export function lantern(s: Shape, size: number, metal: Rgb, light: Rgb) {
  const rows = [[-0.46, 0.2, 0.62], [-0.26, 0.44, 0.86], [0, 0.52, 1.1], [0.26, 0.44, 1], [0.46, 0.2, 0.78]] as const, sides = 10
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < sides; i++) {
    const [y0, r0, k0] = rows[r]!, [y1, r1, k1] = rows[r + 1]!, a = i / sides * TURN, b = (i + 1) / sides * TURN, m = (a + b) / 2, rib = i % 2 ? 1 : 0.93, p = (t: number, q: number, y: number): Vec3 => [Math.cos(t) * q * size, y * size, Math.sin(t) * q * size]
    s.quad([p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1)], [Math.cos(m), y0 + y1, Math.sin(m)], [tint(light, k0 * rib), tint(light, k0 * rib), tint(light, k1 * rib), tint(light, k1 * rib)])
  }
  for (const y of [-0.5, 0.5]) s.arc(0, size * 0.22, y * size - size * 0.05, y * size + size * 0.05, 0, TURN, 8, metal, 'i')
}

// ----- desks -----
/** A control desk bent round the viewing spot, with panes set into its top. */
export function desk(s: Shape, radius: number, from: number, to: number, body: Rgb, top: Rgb, light: Rgb, steps = 7) {
  const H = 0.74
  s.arc(radius + 0.12, radius + 0.56, 0, H - 0.05, from + 0.02, to - 0.02, steps, body, 'bt')
  s.arc(radius, radius + 0.68, H - 0.05, H, from, to, steps, top, '')
  const p = (a: number, r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r]
  for (let i = 0; i < steps; i++) {
    const a = from + (to - from) * i / steps, b = from + (to - from) * (i + 1) / steps, pad = (b - a) * 0.09, m = (a + b) / 2, back: Vec3 = [-Math.sin(m), 0, -Math.cos(m)], out: Vec3 = [Math.sin(m), 0, Math.cos(m)]
    // The line of light along the front and the back of the body.
    s.quad([p(a, radius - 0.004, H - 0.035), p(b, radius - 0.004, H - 0.035), p(b, radius - 0.004, H - 0.015), p(a, radius - 0.004, H - 0.015)], back, light)
    s.quad([p(a, radius + 0.566, 0.1), p(b, radius + 0.566, 0.1), p(b, radius + 0.566, 0.16), p(a, radius + 0.566, 0.16)], out, light)
    // A pane that leans back, with a few lines on it.
    const pane = (u0: number, u1: number, v0: number, v1: number, off: number): Vec3[] => { const q = (u: number, v: number): Vec3 => p(a + pad + (b - a - 2 * pad) * u, radius + 0.2 + 0.26 * v, H + 0.012 + 0.13 * v + off); return [q(u0, v0), q(u1, v0), q(u1, v1), q(u0, v1)] }
    const n: Vec3 = unit([back[0] * 0.45, 0.9, back[2] * 0.45])
    s.quad(pane(0, 1, 0, 1, 0), n, [tint(top, 0.5), tint(top, 0.5), mix(top, light, 0.3), mix(top, light, 0.3)], 1, undefined, true)
    for (let k = 0; k < 3; k++) s.quad(pane(0.1, 0.35 + ((i * 7 + k * 5) % 6) * 0.1, 0.2 + k * 0.25, 0.28 + k * 0.25, 0.005), n, k === 1 ? tint(light, 0.9) : tint(light, 0.55))
  }
}
