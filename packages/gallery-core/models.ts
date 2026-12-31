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
export type Model = {
  positions: Float32Array; normals: Float32Array; indices: Uint32Array; part: Uint8Array; reach: number; foot: number
  /** How much light reaches each point, 1 in the open: what makes folds, faces and leaves read without a lamp. */
  open: Float32Array
  /** Round cushions of leaves for the ends of the branches: where and how big. */
  pads: readonly (readonly [number, number, number, number])[]
  /** Lenses over a face's own eyes, facing +z. */
  eyes: readonly (readonly [number, number, number, number])[]
}
/** What a point belongs to: 0 what it stands on or in, 1 its body or trunk, 2 its leaves. */
export const BASE = 0, BODY = 1, LEAF = 2

export const MODEL_TRIANGLES = 10_000
/** How much of a sculpture's height, from the floor up, is its plinth. The robot and its block are one casting. */
const STAND: Partial<Record<Piece, number>> = { 'gallery-sculpture-embrace': 0.085, 'gallery-sculpture-bear': 0.1 }
/** The bear's ball fills its height between these two, under feet that curl round it. */
const BALL = [0.12, 0.32] as const
/** Pieces whose picture left its shadow under them as a ragged sheet: how thick that is, and how much wider than what stands on it (a new model without one keeps its foot). They are cut off level above it. */
const SHADOW: Partial<Record<Piece, readonly [number, number]>> = { 'gallery-potted-tree': [0.06, 0], 'gallery-sculpture-reading-robot': [0.05, 1.2] }
const SLICES = 40
/** The reading robot of 2026-12-30, once its block is square to the room: where its eyes bulge and how big they are, and how high its block is. */
const EYES = [[-0.07, 0.813, 0.162, 0.045], [0.063, 0.81, 0.162, 0.045]] as const, BLOCK = 0.338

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

/** Without its lowest part, and level where that was. */
function cutLevel(raw: RawModel, share: number, wider: number): RawModel {
  let low = Infinity, high = -Infinity
  for (let i = 1; i < raw.positions.length; i += 3) { low = Math.min(low, raw.positions[i]!); high = Math.max(high, raw.positions[i]!) }
  if (wider) {
    // How far it reaches at the very bottom, and where its sides pass just above the cut.
    const reach = (points: Iterable<readonly [number, number]>) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) } return Math.max(0, x1 - x0 + z1 - z0) }
    const foot: [number, number][] = [], sides: [number, number][] = [], level = low + (high - low) * share * 1.4, p = raw.positions
    for (let v = 0; v < p.length; v += 3) if (p[v + 1]! <= low + (high - low) * 0.02) foot.push([p[v]!, p[v + 2]!])
    for (let i = 0; i < raw.indices.length; i++) {
      const a = raw.indices[i]! * 3, b = raw.indices[i % 3 === 2 ? i - 2 : i + 1]! * 3, t = (level - p[a + 1]!) / (p[b + 1]! - p[a + 1]!)
      if (t >= 0 && t <= 1) sides.push([p[a]! + (p[b]! - p[a]!) * t, p[a + 2]! + (p[b + 2]! - p[a + 2]!) * t])
    }
    if (reach(foot) <= reach(sides) * wider) return raw
  }
  const floor = low + (high - low) * share, at = new Int32Array(raw.positions.length / 3).fill(-1), positions: number[] = [], normals: number[] = [], indices: number[] = []
  for (let i = 0; i < raw.indices.length; i += 3) {
    const corners = [raw.indices[i]!, raw.indices[i + 1]!, raw.indices[i + 2]!]
    if (corners.every(v => raw.positions[v * 3 + 1]! <= floor)) continue
    for (const v of corners) {
      if (at[v]! < 0) { at[v] = positions.length / 3; for (let k = 0; k < 3; k++) { positions.push(k === 1 ? Math.max(floor, raw.positions[v * 3 + 1]!) : raw.positions[v * 3 + k]!); normals.push(raw.normals[v * 3 + k]!) } }
      indices.push(at[v]!)
    }
  }
  return { positions, normals, indices }
}

/** The ball that fills these heights: its middle and how big it is. */
function ballOf(positions: Float32Array, from: number, to: number): [number, number, number, number] {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y = (from + to) / 2, widest = 0
  for (let v = 0; v < positions.length; v += 3) if (positions[v + 1]! > from && positions[v + 1]! < to) { x0 = Math.min(x0, positions[v]!); x1 = Math.max(x1, positions[v]!); z0 = Math.min(z0, positions[v + 2]!); z1 = Math.max(z1, positions[v + 2]!) }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
  for (let v = 0; v < positions.length; v += 3) if (positions[v + 1]! > from && positions[v + 1]! < to) { const r = Math.hypot(positions[v]! - cx, positions[v + 2]! - cz); if (r > widest) { widest = r; y = positions[v + 1]! } }
  return [cx, y, cz, widest]
}

/** The light each point gets: how far its surroundings are empty, looking a short way out all round from its face. */
function openness(positions: Float32Array, normals: Float32Array, indices: Uint32Array): Float32Array {
  const CELLS = 40, STEPS = [1.6, 2.6, 4, 6], low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i++) { low[i % 3] = Math.min(low[i % 3]!, positions[i]!); high[i % 3] = Math.max(high[i % 3]!, positions[i]!) }
  const cell = Math.max(...high.map((h, k) => h - low[k]!)) / CELLS, side = CELLS + 1, full = new Uint8Array(side ** 3)
  const key = (x: number, y: number, z: number) => {
    const a = Math.floor((x - low[0]!) / cell), b = Math.floor((y - low[1]!) / cell), c = Math.floor((z - low[2]!) / cell)
    return a < 0 || b < 0 || c < 0 || a >= side || b >= side || c >= side ? -1 : (a * side + b) * side + c
  }
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3], edge = (p: number, q: number) => Math.hypot(positions[p]! - positions[q]!, positions[p + 1]! - positions[q + 1]!, positions[p + 2]! - positions[q + 2]!)
    const n = Math.min(24, Math.ceil(Math.max(edge(a, b), edge(b, c), edge(c, a)) / cell))
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const s = u / n, t = v / n, w = 1 - s - t, k = key(positions[a]! * s + positions[b]! * t + positions[c]! * w, positions[a + 1]! * s + positions[b + 1]! * t + positions[c + 1]! * w, positions[a + 2]! * s + positions[b + 2]! * t + positions[c + 2]! * w)
      if (k >= 0) full[k] = 1
    }
  }
  // Fourteen ways out: the faces and corners of a cube.
  const ways: Vec3[] = []
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) { const n = Math.abs(x) + Math.abs(y) + Math.abs(z); if (n === 1 || n === 3) ways.push([x / Math.sqrt(n), y / Math.sqrt(n), z / Math.sqrt(n)]) }
  const open = new Float32Array(positions.length / 3)
  for (let v = 0; v < open.length; v++) {
    const [x, y, z] = [positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!], n = [normals[v * 3]!, normals[v * 3 + 1]!, normals[v * 3 + 2]!]
    let sum = 0, all = 0
    for (const w of ways) {
      const facing = w[0] * n[0]! + w[1] * n[1]! + w[2] * n[2]!
      if (facing < 0.2) continue
      // Starts a little off the surface, so that a point is not in its own shade.
      let free = 1
      for (let i = 0; i < STEPS.length; i++) { const d = STEPS[i]! * cell, k = key(x + n[0]! * cell * 0.9 + w[0] * d, y + n[1]! * cell * 0.9 + w[1] * d, z + n[2]! * cell * 0.9 + w[2] * d); if (k >= 0 && full[k]) { free = i / STEPS.length; break } }
      sum += free * facing; all += facing
    }
    open[v] = all ? sum / all : 1
  }
  // Evened out along the edges, so that long thin triangles do not show.
  for (let pass = 0; pass < 2; pass++) {
    const sum = Float32Array.from(open), n = new Float32Array(open.length).fill(1)
    for (let i = 0; i < indices.length; i += 3) for (let k = 0; k < 3; k++) { const a = indices[i + k]!, b = indices[i + (k + 1) % 3]!; sum[a] = sum[a]! + open[b]!; sum[b] = sum[b]! + open[a]!; n[a] = n[a]! + 1; n[b] = n[b]! + 1 }
    for (let v = 0; v < open.length; v++) open[v] = sum[v]! / n[v]!
  }
  return open
}

/** Where branches end in a tangle of leaves: the fullest places, no two in the same one, from the top down. */
function leafPads(positions: Float32Array, from: number): [number, number, number, number][] {
  const REACH = 0.085, found: { at: Vec3; n: number }[] = [], above: number[] = []
  for (let v = 0; v < positions.length; v += 3) if (positions[v + 1]! > from) above.push(v)
  for (const v of above) {
    let n = 0, x = 0, y = 0, z = 0
    for (const o of above) if ((positions[o]! - positions[v]!) ** 2 + (positions[o + 1]! - positions[v + 1]!) ** 2 + (positions[o + 2]! - positions[v + 2]!) ** 2 < REACH ** 2) { n++; x += positions[o]!; y += positions[o + 1]!; z += positions[o + 2]! }
    found.push({ at: [x / n, y / n, z / n], n })
  }
  found.sort((a, b) => b.n - a.n)
  const pads: [number, number, number, number][] = [], most = found[0]?.n ?? 0
  for (const { at, n } of found) if (n > most * 0.16 && pads.length < 7 && pads.every(p => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) > 0.17)) pads.push([...at, 0.105 + 0.045 * Math.sqrt(n / most)])
  return pads
}

/** Turned until its block stands square, the way it nearly faces already, and over the middle of that block; null for a robot without this one's eyes. */
function squareRobot(positions: Float32Array, normals: Float32Array) {
  const turned = (list: Float32Array, a: number) => { const c = Math.cos(a), s = Math.sin(a), out = Float32Array.from(list); for (let i = 0; i < list.length; i += 3) { out[i] = list[i]! * c + list[i + 2]! * s; out[i + 2] = list[i + 2]! * c - list[i]! * s } return out }
  const foot = Float32Array.from(Array.from(positions).filter((_, i) => positions[Math.floor(i / 3) * 3 + 1]! < 0.08))
  const box = (list: Float32Array) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < list.length; i += 3) { x0 = Math.min(x0, list[i]!); x1 = Math.max(x1, list[i]!); z0 = Math.min(z0, list[i + 2]!); z1 = Math.max(z1, list[i + 2]!) } return [x0, x1, z0, z1] as const }
  let turn = 0, least = Infinity
  for (let d = -44; d <= 44; d++) { const [x0, x1, z0, z1] = box(turned(foot, d * Math.PI / 180)), area = (x1 - x0) * (z1 - z0); if (area < least - 1e-6) { least = area; turn = d * Math.PI / 180 } }
  const out = turned(positions, turn), ways = turned(normals, turn), [x0, x1, z0, z1] = box(turned(foot, turn)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
  for (let i = 0; i < out.length; i += 3) { out[i] = out[i]! - cx; out[i + 2] = out[i + 2]! - cz }
  // It is this robot when it has an antenna on either side of its head and bulging eyes where it has them.
  const some = (least: number, is: (x: number, y: number, z: number, front: number) => boolean) => { let n = 0; for (let i = 0; i < out.length; i += 3) if (is(out[i]!, out[i + 1]!, out[i + 2]!, ways[i + 2]!)) n++; return n >= least }
  if (![-1, 1].every(side => some(3, (x, y) => y > 0.96 && x * side > 0.12)) || !EYES.every(([ex, ey, ez, r]) => some(10, (x, y, z, front) => front > 0.2 && Math.hypot(x - ex, y - ey) < r && Math.abs(z - ez) < r))) return null
  return { positions: out, normals: ways, block: [(x1 - x0) / 2 + 0.006, (z1 - z0) / 2 + 0.006] as const }
}

/** Ready for its place, or null when it is not a shape the gallery can use. */
export function prepareModel(piece: Piece, given: RawModel): Model | null {
  let raw = given
  const count = raw.positions.length / 3, triangles = raw.indices.length / 3
  if (!Number.isInteger(count) || !Number.isInteger(triangles) || !triangles || triangles > MODEL_TRIANGLES || raw.normals.length !== raw.positions.length) return null
  for (let i = 0; i < raw.indices.length; i++) if (!(raw.indices[i]! >= 0 && raw.indices[i]! < count)) return null
  if (SHADOW[piece] && Array.prototype.every.call(raw.positions, Number.isFinite)) raw = cutLevel(raw, ...SHADOW[piece])
  let positions = Float32Array.from(raw.positions), normals = Float32Array.from(raw.normals)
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

  const points = positions.length / 3, robot = piece === 'gallery-sculpture-reading-robot' ? squareRobot(positions, normals) : null
  if (robot) ({ positions, normals } = robot)
  let pads: Model['pads'] = []
  const part = new Uint8Array(points).fill(BODY), out = whale ? [] : outline(positions), reach = Math.max(0, ...out), foot = Math.max(0, ...out.slice(0, 3))
  if ((TREES as readonly string[]).includes(piece)) {
    // Its waist is the bare trunk: under it the pot or the roots, and leaves from where it spreads again.
    let waist = 2
    for (let s = 2; s < SLICES * 0.6; s++) if (out[s]! > 0 && out[s]! < out[waist]!) waist = s
    let pot = waist, leaves = waist
    while (pot > 0 && out[pot - 1]! < foot * 0.6) pot--
    while (leaves < SLICES - 1 && out[leaves]! < reach * 0.42) leaves++
    if (piece === 'gallery-potted-tree') pads = leafPads(positions, (waist + 3) / SLICES)
    for (let v = 0; v < points; v++) {
      const y = positions[v * 3 + 1]! * SLICES
      part[v] = piece !== 'gallery-potted-tree' ? (y >= leaves ? LEAF : BODY) : y < pot ? BASE : pads.some(p => Math.hypot(positions[v * 3]! - p[0], positions[v * 3 + 1]! - p[1], positions[v * 3 + 2]! - p[2]) < p[3]) ? LEAF : BODY
    }
  } else if (!whale) {
    const stand = STAND[piece] ?? 0, ball = piece === 'gallery-sculpture-bear' ? ballOf(positions, ...BALL) : null
    for (let v = 0; v < points; v++) part[v] = positions[v * 3 + 1]! < stand || (ball && Math.hypot(positions[v * 3]! - ball[0], positions[v * 3 + 1]! - ball[1], positions[v * 3 + 2]! - ball[2]) < ball[3] * 1.04) ? BASE : BODY
    if (robot) for (let v = 0; v < points; v++) if (positions[v * 3 + 1]! < BLOCK && Math.abs(positions[v * 3]!) < robot.block[0] && Math.abs(positions[v * 3 + 2]!) < robot.block[1]) part[v] = BASE
  }

  // Front faces wind the way the kits' do: the cross product of a triangle's sides points away from its normal.
  const indices = Uint32Array.from(raw.indices)
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3], d = (p: number, q: number, k: number) => positions[q + k]! - positions[p + k]!
    const n = [d(a, b, 1) * d(a, c, 2) - d(a, b, 2) * d(a, c, 1), d(a, b, 2) * d(a, c, 0) - d(a, b, 0) * d(a, c, 2), d(a, b, 0) * d(a, c, 1) - d(a, b, 1) * d(a, c, 0)]
    if ([0, 1, 2].reduce((sum, k) => sum + n[k]! * (normals[a + k]! + normals[b + k]! + normals[c + k]!), 0) > 0) { indices[i + 1] = c / 3; indices[i + 2] = b / 3 }
  }
  return { positions, normals, indices, part, reach, foot, open: openness(positions, normals, indices), pads, eyes: robot ? EYES : [] }
}

/** Stands a piece where the shape is, `height` tall unless that makes it wider than `reach`, and its foot no wider than `foot`. */
export function standModel(s: Shape, m: Model, height: number, colors: readonly [Rgb, Rgb, Rgb], { reach = Infinity, foot = Infinity }: { reach?: number; foot?: number } = {}) {
  const scale = Math.min(height, reach / m.reach), squeeze = Math.min(1, foot / (m.foot * scale))
  const at = (v: number): Vec3 => {
    const x = m.positions[v * 3]!, y = m.positions[v * 3 + 1]!, z = m.positions[v * 3 + 2]!, k = (squeeze + (1 - squeeze) * Math.min(1, y / 0.2)) * scale
    return [x * k, y * scale, z * k]
  }
  // A little darker low down, in the leaves' undersides and wherever little light gets in.
  s.soup(m, at, v => { const y = m.positions[v * 3 + 1]!, lit = 0.52 + 0.52 * m.open[v]!; return m.part[v] === LEAF ? tint(colors[LEAF], (0.8 + 0.34 * y) * lit) : tint(colors[m.part[v] as 0 | 1], (0.84 + 0.18 * Math.min(1, y * 2)) * lit) })
  m.pads.forEach(([x, y, z, r], i) => { const k = scale * r; s.ball([x * scale, y * scale, z * scale], [k, k * 0.72, k], tint(colors[LEAF], 0.86 + 0.07 * (i % 3) + 0.14 * y)) })
  // Pale lenses, with pupils that look down at the book.
  for (const [x, y, z, r] of m.eyes) {
    const k = scale * r
    s.ball([x * scale, y * scale, z * scale], [k, k, k * 0.62], mix(colors[BASE], [1, 0.98, 0.94], 0.62))
    s.ball([x * scale, (y - r * 0.26) * scale, (z + r * 0.5) * scale], [k * 0.42, k * 0.42, k * 0.24], tint(colors[BODY], 0.3), 10, 6)
  }
}

/** The whale's own colours: a dark back, a pale throat and belly under its front half. */
export function whaleColor(x: number, up: number, open = 1): Rgb {
  const belly = Math.max(0, -up - 0.15) * 1.6 * Math.min(1, Math.max(0, 0.75 - (x + 0.5)) * 5)
  return tint(mix([0.16, 0.34, 0.5], [0.72, 0.84, 0.9], Math.min(1, belly)), (0.9 + 0.16 * Math.max(0, up)) * (0.55 + 0.47 * open))
}
