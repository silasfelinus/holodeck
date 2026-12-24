// Generated models for the gallery's scenery (t-032): two trees, three
// sculptures and a whale, made on the owner's own machine and approved by the
// owner in Kind Robots. No model file is kept here. The page reads the approved
// ones from the public catalog (galleryModels.ts) and hands their bare
// triangles over; this file stands them up straight, works out what is trunk
// and what is leaf, and lets the kits use them in place of the shapes made in
// code. A piece that is not approved yet, or cannot be read, leaves its
// code-made shape where it was. Pure; metres, y up.
import { mix, tint } from './kit.ts'
import type { Rgb, Shape, Vec3 } from './kit.ts'

export const TREES = ['gallery-hall-tree', 'gallery-potted-tree'] as const
export const SCULPTURES = ['gallery-sculpture-embrace', 'gallery-sculpture-bear', 'gallery-sculpture-reading-robot'] as const
export const PIECES = [...TREES, ...SCULPTURES, 'gallery-whale'] as const
export type Piece = typeof PIECES[number]
export type RawModel = { positions: ArrayLike<number>; normals: ArrayLike<number>; indices: ArrayLike<number> }
/** Standing on 0 and one metre tall (the whale: one metre long about 0, nose towards -x), its triangles wound as the kits' are. */
export type Model = { positions: Float32Array; normals: Float32Array; indices: Uint32Array; part: Uint8Array; reach: number; foot: number }
/** What a point belongs to: 0 what it stands on or in, 1 its body or trunk, 2 its leaves. */
export const BASE = 0, BODY = 1, LEAF = 2

export const MODEL_TRIANGLES = 10_000
/** How much of a sculpture's height, from the floor up, is what the figure stands or sits on. */
const STAND: Partial<Record<Piece, number>> = { 'gallery-sculpture-embrace': 0.08, 'gallery-sculpture-bear': 0.4, 'gallery-sculpture-reading-robot': 0.3 }
const SLICES = 40

const known = new Map<Piece, Model>()
let version = 0
export const model = (piece: Piece): Model | undefined => known.get(piece)
export const anyModels = () => known.size > 0
/** Counts up whenever a piece arrives, for whoever has to build again. */
export const modelsVersion = () => version
export function keepModel(piece: Piece, value: Model) { known.set(piece, value); version++ }
export function forgetModels() { known.clear(); version++ }

/** The piece a catalog entry is: by the key it was asked for under, or else by its title. */
export function pieceOf(entry: { key?: unknown; title?: unknown }): Piece | null {
  const words = typeof entry.key === 'string' ? entry.key : typeof entry.title === 'string' ? entry.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') : ''
  return PIECES.find(p => p === words) ?? null
}

/** How far out it goes in each slice of its height, from the bottom up. */
function outline(positions: Float32Array) {
  const out = new Array<number>(SLICES).fill(0)
  for (let i = 0; i < positions.length; i += 3) {
    const s = Math.min(SLICES - 1, Math.max(0, Math.floor(positions[i + 1]! * SLICES)))
    out[s] = Math.max(out[s]!, Math.hypot(positions[i]!, positions[i + 2]!))
  }
  // A smooth stretch can pass several slices without a point in them.
  let last = 0
  for (let s = 1; s < SLICES; s++) if (out[s]) { for (let k = last + 1; k < s; k++) out[k] = out[last]! + (out[s]! - out[last]!) * (k - last) / (s - last); last = s }
  return out
}

/** Which way the long side lies on the floor, and whether the thin end, a tail, is towards +x once it is turned. */
function lengthwise(p: Float32Array) {
  let xx = 0, zz = 0, xz = 0, mx = 0, mz = 0
  const n = p.length / 3
  for (let i = 0; i < p.length; i += 3) { mx += p[i]! / n; mz += p[i + 2]! / n }
  for (let i = 0; i < p.length; i += 3) { const x = p[i]! - mx, z = p[i + 2]! - mz; xx += x * x; zz += z * z; xz += x * z }
  const turn = 0.5 * Math.atan2(2 * xz, xx - zz), c = Math.cos(turn), s = Math.sin(turn)
  let low = Infinity, high = -Infinity
  const along = (i: number) => (p[i]! - mx) * c + (p[i + 2]! - mz) * s
  for (let i = 0; i < p.length; i += 3) { const a = along(i); low = Math.min(low, a); high = Math.max(high, a) }
  // The thinnest place between a tenth and a third of the way in from either end: the tail's, not the head's.
  const tops = Array.from({ length: SLICES }, () => [Infinity, -Infinity] as [number, number])
  for (let i = 0; i < p.length; i += 3) { const t = tops[Math.min(SLICES - 1, Math.floor((along(i) - low) / (high - low) * SLICES))]!; t[0] = Math.min(t[0], p[i + 1]!); t[1] = Math.max(t[1], p[i + 1]!) }
  const thin = (from: number, to: number) => Math.min(...tops.slice(from, to).map(([a, b]) => b > a ? b - a : Infinity))
  const a = Math.round(SLICES * 0.1), b = Math.round(SLICES / 3)
  return thin(a, b) < thin(SLICES - b, SLICES - a) ? turn + Math.PI : turn
}

/** Ready for its place, or null when it is not a shape the gallery can use. */
export function prepareModel(piece: Piece, raw: RawModel): Model | null {
  const count = raw.positions.length / 3, triangles = raw.indices.length / 3
  if (!Number.isInteger(count) || !Number.isInteger(triangles) || !triangles || triangles > MODEL_TRIANGLES || raw.normals.length !== raw.positions.length) return null
  for (let i = 0; i < raw.indices.length; i++) if (!(raw.indices[i]! >= 0 && raw.indices[i]! < count)) return null
  const positions = Float32Array.from(raw.positions), normals = Float32Array.from(raw.normals)
  if (!positions.every(Number.isFinite) || !normals.every(Number.isFinite)) return null
  const whale = piece === 'gallery-whale'
  if (whale) {
    const turn = lengthwise(positions), c = Math.cos(turn), s = Math.sin(turn)
    for (const list of [positions, normals]) for (let i = 0; i < list.length; i += 3) { const x = list[i]!, z = list[i + 2]!; list[i] = x * c + z * s; list[i + 2] = z * c - x * s }
  }
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i++) { low[i % 3] = Math.min(low[i % 3]!, positions[i]!); high[i % 3] = Math.max(high[i % 3]!, positions[i]!) }
  const size = whale ? high[0]! - low[0]! : high[1]! - low[1]!
  if (!(size > 1e-6)) return null
  // A tree or a figure is centred over what it stands on, not over its widest branch.
  let cx = (low[0]! + high[0]!) / 2, cz = (low[2]! + high[2]!) / 2
  if (!whale) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (let i = 0; i < positions.length; i += 3) if (positions[i + 1]! < low[1]! + size * 0.06) { x0 = Math.min(x0, positions[i]!); x1 = Math.max(x1, positions[i]!); z0 = Math.min(z0, positions[i + 2]!); z1 = Math.max(z1, positions[i + 2]!) }
    cx = (x0 + x1) / 2; cz = (z0 + z1) / 2
  }
  const cy = whale ? (low[1]! + high[1]!) / 2 : low[1]!
  for (let i = 0; i < positions.length; i += 3) { positions[i] = (positions[i]! - cx) / size; positions[i + 1] = (positions[i + 1]! - cy) / size; positions[i + 2] = (positions[i + 2]! - cz) / size }

  const part = new Uint8Array(count).fill(BODY), out = whale ? [] : outline(positions), reach = Math.max(0, ...out), foot = Math.max(0, ...out.slice(0, 3))
  if ((TREES as readonly string[]).includes(piece)) {
    // Its waist is the bare trunk: under it the pot or the roots, and leaves from where it spreads again.
    let waist = 2
    for (let s = 2; s < SLICES * 0.6; s++) if (out[s]! > 0 && out[s]! < out[waist]!) waist = s
    let pot = waist, leaves = waist
    while (pot > 0 && out[pot - 1]! < foot * 0.6) pot--
    while (leaves < SLICES - 1 && out[leaves]! < reach * 0.42) leaves++
    for (let v = 0; v < count; v++) {
      const y = positions[v * 3 + 1]! * SLICES
      part[v] = piece === 'gallery-potted-tree' && y < pot ? BASE : y >= leaves ? LEAF : BODY
    }
  } else if (!whale) for (let v = 0; v < count; v++) part[v] = positions[v * 3 + 1]! < STAND[piece]! ? BASE : BODY

  // Front faces wind the way the kits' do: the cross product of a triangle's sides points away from its normal.
  const indices = Uint32Array.from(raw.indices)
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3], d = (p: number, q: number, k: number) => positions[q + k]! - positions[p + k]!
    const n = [d(a, b, 1) * d(a, c, 2) - d(a, b, 2) * d(a, c, 1), d(a, b, 2) * d(a, c, 0) - d(a, b, 0) * d(a, c, 2), d(a, b, 0) * d(a, c, 1) - d(a, b, 1) * d(a, c, 0)]
    if ([0, 1, 2].reduce((sum, k) => sum + n[k]! * (normals[a + k]! + normals[b + k]! + normals[c + k]!), 0) > 0) { indices[i + 1] = c / 3; indices[i + 2] = b / 3 }
  }
  return { positions, normals, indices, part, reach, foot }
}

/** Stands a piece where the shape is, `height` tall unless that makes it wider than `reach`, and its foot no wider than `foot`. */
export function standModel(s: Shape, m: Model, height: number, colors: readonly [Rgb, Rgb, Rgb], { reach = Infinity, foot = Infinity }: { reach?: number; foot?: number } = {}) {
  const scale = Math.min(height, reach / m.reach), squeeze = Math.min(1, foot / (m.foot * scale))
  const at = (v: number): Vec3 => {
    const x = m.positions[v * 3]!, y = m.positions[v * 3 + 1]!, z = m.positions[v * 3 + 2]!, k = (squeeze + (1 - squeeze) * Math.min(1, y / 0.2)) * scale
    return [x * k, y * scale, z * k]
  }
  // A little darker low down and in the leaves' undersides, as the code-made ones are.
  s.soup(m, at, v => { const y = m.positions[v * 3 + 1]!; return m.part[v] === LEAF ? tint(colors[LEAF], 0.8 + 0.34 * y) : tint(colors[m.part[v] as 0 | 1], 0.84 + 0.18 * Math.min(1, y * 2)) })
}

/** The whale's own colours: a dark back, a pale throat and belly under its front half. */
export function whaleColor(x: number, up: number): Rgb {
  const belly = Math.max(0, -up - 0.15) * 1.6 * Math.min(1, Math.max(0, 0.75 - (x + 0.5)) * 5)
  return tint(mix([0.16, 0.34, 0.5], [0.72, 0.84, 0.9], Math.min(1, belly)), 0.9 + 0.16 * Math.max(0, up))
}
