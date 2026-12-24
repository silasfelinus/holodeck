// Shapes that costumes of any world are made of (Conductor resonance-worlds t-015):
// a sheet of points, a band that sits on a limb, and a fin on its rays. For anything
// else use whatever modeller the world has; a Tailor takes any PieceShape.
import { unit } from './body.ts'
import type { Tube, Vec3 } from './body.ts'
import type { Paint, PieceShape } from './costume.ts'

type Sheet = { columns: number; rows: number; closed?: boolean; at(column: number, row: number): Vec3; paint(column: number, row: number): Paint; solid?(column: number, row: number): number; along?(column: number, row: number): number }
/** A sheet that keeps its shape, with its light worked out from the way it bends. */
export function sheet({ columns, rows, closed = false, at, paint, solid = () => 1, along = (_c, r) => r / (rows - 1) }: Sheet): PieceShape {
  const p: number[] = [], n: number[] = [], colors: number[] = [], own: number[] = [], indices: number[] = [], c_ = (c: number) => closed ? (c + columns) % columns : Math.max(0, Math.min(columns - 1, c)), r_ = (r: number) => Math.max(0, Math.min(rows - 1, r))
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const [a, b, d, e] = [at(c_(c - 1), r), at(c_(c + 1), r), at(c, r_(r - 1)), at(c, r_(r + 1))], u = [0, 1, 2].map(i => b[i]! - a[i]!), v = [0, 1, 2].map(i => e[i]! - d[i]!)
    p.push(...at(c, r)); n.push(...unit([u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!])); colors.push(...paint(c, r)); own.push(solid(c, r), along(c, r))
    if (r < rows - 1 && (closed || c < columns - 1)) { const i = r * columns + c, j = r * columns + c_(c + 1); indices.push(i, j, j + columns, i, j + columns, i + columns) }
  }
  return { positions: p, normals: n, colors, own, indices }
}
/** A cuff, a bracelet, a choker: round a limb from `from` to `to` (0 where it begins, 1 where it ends), `lift` off her skin and rounded over its edges. */
export function band(limb: Tube, from: number, to: number, lift: number, paint: (row: number, angle: number) => Paint, columns = 18): PieceShape {
  // The first and last row go into her skin, so that no gap shows when a wrist bends.
  const rows = [[from, -0.006], [from, lift * 0.8], [from + (to - from) * 0.2, lift], [to - (to - from) * 0.2, lift], [to, lift * 0.8], [to, -0.006]] as const
  return sheet({ columns, rows: rows.length, closed: true, at: (c, r) => limb.point(rows[r]![0], c / columns * Math.PI * 2, rows[r]![1]), paint: (c, r) => paint(r, c / columns * Math.PI * 2) })
}
/** Skin stretched between rays that stand on a line: `base` and `way` say where and which way at 0 to 1 along it, `long` how far. */
export function fin({ rays, rows = 4, base, way, long, between = 0.68, paint, solid }: { rays: number; rows?: number; base(u: number): Vec3; way(u: number): Vec3; long(u: number): number; /** How far the skin comes up between two rays, against the rays themselves. */ between?: number; paint(t: number, ray: boolean): Paint; solid?(t: number, ray: boolean): number }): PieceShape {
  const columns = rays * 2 - 1, on = (c: number) => c % 2 === 0
  return sheet({ columns, rows, at: (c, r) => { const u = c / (columns - 1), b = base(u), w = unit(way(u)), l = long(u) * (on(c) ? 1 : between) * r / (rows - 1); return [b[0] + w[0] * l, b[1] + w[1] * l, b[2] + w[2] * l] }, paint: (c, r) => paint(r / (rows - 1), on(c)), solid: (c, r) => solid?.(r / (rows - 1), on(c)) ?? 1 })
}
