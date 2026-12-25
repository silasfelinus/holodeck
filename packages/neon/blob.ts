// Soft shapes for Neon Neko (Conductor resonance-worlds t-022): balls and limbs that melt into
// one another, turned into one mesh. A cat has no edges, so none of its shapes is put
// together from solids that show their seams. Pure numbers, worked out once when the club is
// built; nothing is a model file.
import type { Shape } from '../abyssal/shapes.ts'

export type Vec3 = [number, number, number]
/** A limb from `a` to `b`, `ra` thick at one end and `rb` at the other; a ball when both ends are one place. `flat` squeezes it along each axis. */
export type Blob = { a: Vec3; b?: Vec3; ra: number; rb?: number; flat?: Vec3; /** Which part of the figure it belongs to. */ part?: number; /** How far it melts into its neighbours, in place of the figure's own. */ melt?: number; /** Cut away instead of added. */ bite?: true }
export type Mould = {
  blobs: readonly Blob[]
  /** How far neighbours melt into one another, in metres. */
  melt: number
  /** The size of one cell: the smaller, the finer. */
  cell: number
}

/** How far a place is from a blob's skin; less than nothing inside it. */
export function far({ a, b, ra, rb = ra, flat }: Blob, x: number, y: number, z: number): number {
  const fx = flat?.[0] ?? 1, fy = flat?.[1] ?? 1, fz = flat?.[2] ?? 1, least = Math.min(fx, fy, fz)
  const px = (x - a[0]) / fx, py = (y - a[1]) / fy, pz = (z - a[2]) / fz
  if (!b) return (Math.hypot(px, py, pz) - ra) * least
  const dx = (b[0] - a[0]) / fx, dy = (b[1] - a[1]) / fy, dz = (b[2] - a[2]) / fz, t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1)))
  return (Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - ra - (rb - ra) * t) * least
}
/** All of them together, melted. */
export function depth({ blobs, melt }: Pick<Mould, 'blobs' | 'melt'>, x: number, y: number, z: number): number {
  let d = Infinity
  for (const blob of blobs) {
    const k = blob.melt ?? melt, e = far(blob, x, y, z)
    if (blob.bite) { const h = Math.max(0, 1 - Math.abs(-e - d) / k); d = Math.max(d, -e) + h * h * k * 0.25; continue }
    if (d === Infinity) { d = e; continue }
    const h = Math.max(0, 1 - Math.abs(e - d) / k); d = Math.min(d, e) - h * h * k * 0.25
  }
  return d
}
/** Which part a place belongs to: the blob it is nearest to. */
export function partAt(blobs: readonly Blob[], x: number, y: number, z: number): number {
  let least = Infinity, part = 0
  for (const blob of blobs) if (!blob.bite) { const d = far(blob, x, y, z); if (d < least) { least = d; part = blob.part ?? 0 } }
  return part
}

/**
 * The skin of a mould, as one closed mesh (surface nets: a point in every cell the skin goes through, pulled onto it).
 * `paint` and `own` say how each point looks, from where it is, which way it faces and which part it belongs to.
 */
export function cast(mould: Mould, paint: (p: Vec3, n: Vec3, part: number) => readonly [number, number, number, number], own: (p: Vec3, n: Vec3, part: number) => readonly [number, number]): Shape {
  const { blobs, cell, melt } = mould, low: Vec3 = [Infinity, Infinity, Infinity], high: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const { a, b, ra, rb = ra, flat, bite } of blobs) if (!bite) for (const [p, r] of [[a, ra], [b ?? a, rb]] as const) for (let i = 0; i < 3; i++) { const w = r * (flat?.[i] ?? 1) + melt * 0.3; low[i] = Math.min(low[i]!, p[i]! - w); high[i] = Math.max(high[i]!, p[i]! + w) }
  const n = [0, 1, 2].map(i => Math.ceil((high[i]! - low[i]!) / cell) + 3) as Vec3, [nx, ny, nz] = n, from = low.map(v => v - cell) as Vec3
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k), field = new Float32Array(nx * ny * nz)
  // First every fourth place each way: only blocks that the skin may go through are looked at closely.
  const block = 4, near = cell * block * 1.75
  for (let k = 0; k < nz; k += block) for (let j = 0; j < ny; j += block) for (let i = 0; i < nx; i += block) {
    const d = depth(mould, from[0] + (i + block / 2) * cell, from[1] + (j + block / 2) * cell, from[2] + (k + block / 2) * cell), fine = Math.abs(d) < near
    for (let c = k; c < Math.min(nz, k + block); c++) for (let b = j; b < Math.min(ny, j + block); b++) for (let a = i; a < Math.min(nx, i + block); a++) field[at(a, b, c)] = fine ? depth(mould, from[0] + a * cell, from[1] + b * cell, from[2] + c * cell) : d
  }
  const s: Shape = { positions: [], normals: [], colors: [], own: [], indices: [] }, point = new Int32Array(field.length).fill(-1)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let x = 0, y = 0, z = 0, many = 0
    const cross = (i0: number, j0: number, k0: number, i1: number, j1: number, k1: number) => { const a = field[at(i + i0, j + j0, k + k0)]!, b = field[at(i + i1, j + j1, k + k1)]!; if (a < 0 === b < 0) return; const t = a / (a - b); x += i0 + (i1 - i0) * t; y += j0 + (j1 - j0) * t; z += k0 + (k1 - k0) * t; many++ }
    for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) { cross(0, u, v, 1, u, v); cross(u, 0, v, u, 1, v); cross(u, v, 0, u, v, 1) }
    if (!many) continue
    const p: Vec3 = [from[0] + (i + x / many) * cell, from[1] + (j + y / many) * cell, from[2] + (k + z / many) * cell], e = cell * 0.35
    const slope = () => { const g: Vec3 = [depth(mould, p[0] + e, p[1], p[2]) - depth(mould, p[0] - e, p[1], p[2]), depth(mould, p[0], p[1] + e, p[2]) - depth(mould, p[0], p[1] - e, p[2]), depth(mould, p[0], p[1], p[2] + e) - depth(mould, p[0], p[1], p[2] - e)], l = Math.hypot(...g) || 1; return g.map(v => v / l) as Vec3 }
    // Once more onto the skin itself, so that thin ears keep their points.
    let g = slope(); const off = Math.max(-cell, Math.min(cell, depth(mould, ...p))); for (let c = 0; c < 3; c++) p[c] = p[c]! - g[c]! * off
    g = slope(); const part = partAt(blobs, ...p)
    point[at(i, j, k)] = s.positions.length / 3; s.positions.push(...p); s.normals.push(...g); s.colors.push(...paint(p, g, part)); s.own.push(...own(p, g, part))
  }
  // A square for each edge that goes through the skin, between the four cells round it. Babylon's front is clockwise.
  const square = (a: number, b: number, c: number, d: number, turn: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (turn) s.indices.push(a, c, b, a, d, c); else s.indices.push(a, b, c, a, c, d) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = field[at(i, j, k)]! < 0
    if (here !== field[at(i + 1, j, k)]! < 0) square(point[at(i, j - 1, k - 1)]!, point[at(i, j, k - 1)]!, point[at(i, j, k)]!, point[at(i, j - 1, k)]!, here)
    if (here !== field[at(i, j + 1, k)]! < 0) square(point[at(i - 1, j, k - 1)]!, point[at(i - 1, j, k)]!, point[at(i, j, k)]!, point[at(i, j, k - 1)]!, here)
    if (here !== field[at(i, j, k + 1)]! < 0) square(point[at(i - 1, j - 1, k)]!, point[at(i, j - 1, k)]!, point[at(i, j, k)]!, point[at(i - 1, j, k)]!, here)
  }
  return s
}
/** Two meshes as one. */
export function join(...all: readonly Shape[]): Shape {
  const s: Shape = { positions: [], normals: [], colors: [], own: [], indices: [] }
  for (const one of all) { const first = s.positions.length / 3; for (const key of ['positions', 'normals', 'colors', 'own'] as const) for (const v of one[key]) s[key].push(v); for (const i of one.indices) s.indices.push(i + first) }
  return s
}
