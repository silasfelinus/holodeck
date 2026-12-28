// The places Constellation Prize is played in (huntSets.ts puts them up): a hill over the
// farm after dark, and a very small Earth, which is in the way. How that is seen to is a
// matter of simple solids flying apart. The lawn is not among them.
import type { Shape, Vec3 } from '../../../packages/finders-keepers/contract.ts'
import { INK, build, empty, linear } from '../../../packages/finders-keepers/shape.ts'
import type { Geometry } from '../../../packages/finders-keepers/shape.ts'
import { about, after, turned, unit } from '../../../packages/finders-keepers/turn.ts'
import type { Turn } from '../../../packages/finders-keepers/turn.ts'
import { farm, looks } from './huntFarm'

type More = Partial<Shape>
const box = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'box', at, size, color, ...more })
const ball = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'ball', at, size, color, ...more })
const tube = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'tube', at, size, color, ...more })
const ring = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'ring', at, size, color, ...more })
const RAD = Math.PI / 180, CREAM = '#fff1cf', RED = '#d8402f', GOLD = '#f2bd2e', GRASS = '#7fae45', LEAF = '#4f8f4a', DIRT = '#8a5a3c', WOOD = '#a5673a'
export const wander = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
export const at = (bearing: number, far: number, y = 0): Vec3 => [Math.sin(bearing * RAD) * far, y, Math.cos(bearing * RAD) * far]

// ---- The hill
/** How far below the hill the farm lies: low enough that nothing down there gets in front of a star that is asked for. */
export const BELOW = 5.4
export const farmBelow = (): Shape[] => farm(1.5).filter(s => Math.hypot(s.at[0], s.at[2]) > 7.5 || s.size[0] > 60).map(s => ({ ...s, at: [s.at[0], s.at[1] - BELOW, s.at[2]] }))
export function hill(notices: readonly number[]): Shape[] {
  const out: Shape[] = [tube([0, -BELOW / 2 - 0.02, 0], [15, BELOW, 7.4], '#7fa94e', { sides: 26 }), tube([0, -0.03, 0], [7.4, 0.04, 7.1], '#93b655', { sides: 26, bare: true })]
  for (let i = 0; i < 46; i++) { const [x, , z] = at(i * 137.5, 1.9 + wander(i) * 1.7); for (let k = 0; k < 3; k++) out.push(tube([x + (k - 1) * 0.05, 0.09, z], [0.05, 0.2 + wander(i + k) * 0.1, 0.004], i % 2 ? '#6f9c4a' : '#86a94a', { sides: 4, turn: [0, i * 40, (k - 1) * 20] })) }
  for (const [i, b] of [18, -26, 74, 118, 170, 214].entries()) { const [x, , z] = at(b, 2.7 + (i % 3) * 0.3); out.push(tube([x, 0.1, z], [0.02, 0.22, 0.015], LEAF, { sides: 4 }), ...[0, 1, 2, 3, 4].map(k => ball([x + Math.cos(k * 1.257) * 0.045, 0.22, z + Math.sin(k * 1.257) * 0.045], [0.06, 0.025, 0.06], i % 2 ? '#fff6e6' : '#ffb0cc', { sides: 6 })), ball([x, 0.23, z], [0.05, 0.04, 0.05], GOLD, { sides: 6 })) }
  for (const b of notices) { const [x, , z] = at(b, 3.06); out.push(tube([x, 0.42, z], [0.07, 0.86, 0.06], WOOD, { sides: 6 })) }
  // Somebody else is up here too: a sheep, on its back, with opinions about bears.
  const [sx, , sz] = at(128, 2.9); out.push(ball([sx, 0.2, sz], [0.62, 0.42, 0.46], '#fff6e6', { sides: 10 }), ...[0, 1, 2, 3, 4, 5].map(i => ball([sx + Math.cos(i) * 0.24, 0.24 + (i % 2) * 0.06, sz + Math.sin(i) * 0.16], [0.24, 0.22, 0.24], '#fff6e6', { sides: 8 })), ...[-1, 1].flatMap(k => [0, 1].map(j => tube([sx - 0.12 + j * 0.26, 0.5, sz + k * 0.12], [0.06, 0.24, 0.05], '#3a2740', { sides: 6, turn: [k * 14, 0, j ? -10 : 10] }))), ball([sx + 0.4, 0.2, sz], [0.26, 0.24, 0.24], '#3a2740', { sides: 9 }), ...[-1, 1].map(k => ball([sx + 0.42, 0.3, sz + k * 0.06], [0.08, 0.07, 0.08], '#fff8e6', { sides: 7, bare: true })))
  return out
}

// ---- The Earth, in pieces from the beginning
export const GLOBE = { round: 40, deep: 0.7, middle: 0.86 } as const
export type Piece = { /** From the middle of the Earth to its own. */ way: Vec3; geometry: Geometry; cap: boolean }
/** Turns upright things to stand on the globe at a place, seen from the top of it. */
const stood = (bearing: number, down: number): Turn => after(about([0, 1, 0], bearing * RAD), about([1, 0, 0], down * RAD))
const spotOf = (bearing: number, down: number): Vec3 => turned(stood(bearing, down), [0, 1, 0])
const tree = (s: number, color = LEAF): Shape[] => [tube([0, 0.5 * s, 0], [0.3 * s, 1.1 * s, 0.2 * s], '#6d4030', { sides: 6 }), ball([0, 1.6 * s, 0], [1.5 * s, 1.5 * s, 1.5 * s], color, { sides: 9 }), ball([0.5 * s, 1.2 * s, 0.2 * s], [1 * s, 0.9 * s, 1 * s], '#a8bf4a', { sides: 8 })]
const house = (wall: string, roof: string): Shape[] => [box([0, 0.7, 0], [1.7, 1.5, 1.4], wall), tube([0, 1.95, 0], [2.5, 1.1, 0.1], roof, { sides: 4, turn: [0, 45, 0] }), box([0.35, 0.5, -0.72], [0.45, 0.95, 0.06], '#3f78b8'), box([-0.4, 0.8, -0.72], [0.45, 0.45, 0.06], '#ffe27a'), box([-0.55, 2.1, 0.2], [0.28, 0.8, 0.28], '#8a4a4a')]
const TOWN: readonly { b: number; d: number; what: readonly Shape[]; yaw?: number }[] = [
  { b: -24, d: 13, what: house('#fff1cf', RED), yaw: 20 }, { b: -34, d: 14.5, what: house('#e8a5b8', '#3f78b8'), yaw: -30 }, { b: -14, d: 16, what: house('#a9d6c8', '#8a5cc4') }, { b: -44, d: 11.5, what: tree(1) }, { b: -6, d: 13.4, what: tree(0.8, '#6f9c4a') }, { b: 46, d: 12.6, what: tree(1.2) }, { b: 54, d: 14, what: tree(0.9, '#6f9c4a') }, { b: 150, d: 12, what: tree(1.1) }, { b: 205, d: 13, what: tree(1) }, { b: 214, d: 14.4, what: tree(1.3, '#6f9c4a') },
  // The sights: a lighthouse, a town hall that was measured wrong, a volcano that has been told to hold it, a pyramid.
  { b: 78, d: 15, what: [tube([0, 1.7, 0], [1.5, 3.4, 0.9], '#fff6e6', { sides: 11 }), ...[0.7, 1.9].map(y => tube([0, y, 0], [1.46 - y * 0.14, 0.55, 1.36 - y * 0.14], RED, { sides: 11 })), tube([0, 3.7, 0], [0.8, 0.6, 0.8], '#ffe27a', { sides: 9 }), tube([0, 4.2, 0], [1.1, 0.5, 0.05], RED, { sides: 9 })] },
  { b: 20, d: 17.5, what: [box([-1.3, 1.6, 0], [1, 3.2, 1], '#8a7fb0'), box([0, 2.4, 0.2], [1.1, 4.8, 1.1], '#c9a27a'), box([1.3, 1.2, 0], [1.2, 2.4, 1], '#a9d6c8'), tube([0, 5.2, 0.2], [1.4, 1, 0.06], '#3f78b8', { sides: 6 }), ...[0, 1, 2].flatMap(i => [box([-1.3, 0.9 + i * 0.8, -0.52], [0.5, 0.35, 0.05], '#ffe27a', { bare: true }), box([0, 1.1 + i * 1.1, -0.37], [0.55, 0.4, 0.05], '#ffe27a', { bare: true })])] },
  { b: 118, d: 19, what: [tube([0, 1.8, 0], [6.4, 3.6, 1.5], '#7a5a78', { sides: 12 }), tube([0, 3.5, 0], [1.56, 0.4, 1.4], '#ff7a45', { sides: 12 }), ...looks([0, 2.2, -1.75], 0.55, 0.7, [0.3, 0.3]).map(s => ({ ...s, at: [s.at[0], s.at[1], -3.5 - s.at[2]] as Vec3 })), box([0, 1.2, -2.2], [0.9, 0.16, 0.1], INK, { turn: [-30, 0, 4], bare: true })], yaw: 180 },
  { b: 178, d: 18, what: [tube([0, 1.6, 0], [5.4, 3.2, 0.05], '#e8c06a', { sides: 4 })] }, { b: 252, d: 15, what: [ball([0, 0.3, 0], [2.6, 1.6, 2.2], '#dff4ee', { sides: 8 }), ball([0.4, 1.3, 0], [0.5, 0.7, 0.45], INK, { sides: 8 }), ball([0.4, 1.25, -0.12], [0.34, 0.5, 0.3], '#fff6e6', { sides: 8 }), tube([0.4, 1.45, -0.3], [0.1, 0.2, 0.01], '#ff9a3b', { sides: 5, turn: [-90, 0, 0] })], yaw: 30 },
]
/** Whether the Earth is dry at a direction: a handful of continents, none of them anybody's. */
const LAND: readonly (readonly [number, number, number])[] = [[0, 0, 9.5], [-30, 19, 9.5], [21, 19, 7], [52, 16, 6], [205, 17, 8], [250, 17, 5], [78, 17, 4], [118, 26, 15], [178, 28, 13], [60, 50, 20], [-70, 56, 22], [150, 66, 24], [250, 80, 20], [20, 100, 24], [100, 120, 22], [210, 130, 26]]
const dry = (d: Vec3) => { let most = -99; for (const [b, down, wide] of LAND) { const c = spotOf(b, down); most = Math.max(most, wide - Math.acos(Math.max(-1, Math.min(1, c[0] * d[0] + c[1] * d[1] + c[2] * d[2]))) / RAD) } return most + 2.6 * Math.sin(d[0] * 17) * Math.sin(d[2] * 15 + 1) + 1.5 * Math.sin(d[1] * 29 + d[0] * 23) }
/** The Earth, cut into this many pieces and the one that is stood on. The middle is the origin. */
export function globe(count = 13): Piece[] {
  // A ball with even faces: twenty of them, each cut in four and four and four and four.
  const t = (1 + Math.sqrt(5)) / 2, points: Vec3[] = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as Vec3[]).map(unit), middles = new Map<string, number>()
  let faces: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
  const middle = (a: number, b: number) => { const key = Math.min(a, b) + '/' + Math.max(a, b); let m = middles.get(key); if (m === undefined) { const [p, q] = [points[a]!, points[b]!]; middles.set(key, m = points.push(unit([p[0] + q[0], p[1] + q[1], p[2] + q[2]])) - 1) } return m }
  for (let i = 0; i < 4; i++) faces = faces.flatMap(([a, b, c]) => { const x = middle(a, b), y = middle(b, c), z = middle(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]] as [number, number, number][] })
  // Where the pieces are: one on top, the others round it like the seams of a very old football.
  const seeds: Vec3[] = [[0, 1, 0], ...Array.from({ length: count }, (_, i): Vec3 => { const y = 0.8 - 1.76 * (i + 0.5) / count, r = Math.sqrt(1 - y * y), a = i * 2.39996 + 0.4; return [Math.sin(a) * r, y, Math.cos(a) * r] })]
  const own = (d: Vec3) => { let best = 0, most = -9; seeds.forEach((s, i) => { const near = s[0] * d[0] + s[1] * d[1] + s[2] * d[2] + (i ? 0.03 * Math.sin(d[0] * 21 + i) * Math.sin(d[2] * 19) : 0.012); if (near > most) { most = near; best = i } }); return best }
  const pieces = seeds.map((way, i): Piece => ({ way, geometry: empty(), cap: !i })), whose = faces.map(f => { const [p, q, r] = f.map(i => points[i]!) as [Vec3, Vec3, Vec3]; return own(unit([p[0] + q[0] + r[0], p[1] + q[1] + r[1], p[2] + q[2] + r[2]])) }), edges = new Map<string, number>()
  const ink = linear(INK), put = (g: Geometry, p: Vec3, n: Vec3, c: Vec3, a: number) => { g.positions.push(...p); g.normals.push(...n); g.colors.push(...c, a); return g.positions.length / 3 - 1 }, out = (d: Vec3, k: number): Vec3 => [d[0] * GLOBE.round * k, d[1] * GLOBE.round * k, d[2] * GLOBE.round * k]
  faces.forEach((f, i) => f.forEach((a, k) => edges.set(a + '>' + f[(k + 1) % 3]!, whose[i]!)))
  faces.forEach((f, i) => {
    const g = pieces[whose[i]!]!.geometry, d = f.map(j => points[j]!) as [Vec3, Vec3, Vec3], mid = unit([d[0][0] + d[1][0] + d[2][0], d[0][1] + d[1][1] + d[2][1], d[0][2] + d[1][2] + d[2][2]]), land = dry(mid)
    const color = linear(land > 7 ? '#8bb253' : land > 1.2 ? GRASS : land > 0 ? '#e8d08a' : land > -2.5 ? '#5fb7cf' : '#3f86bf')
    // Babylon winds its faces the other way round from this list.
    const [a, b, c] = d.map(v => put(g, out(v, 1), v, color, 1)) as [number, number, number]; g.indices.push(a, c, b)
    const [x, y, z] = d.map(v => put(g, out(v, 1.0008), v, ink, 0)) as [number, number, number]; g.indices.push(x, y, z)
    // And its underside, which nobody was meant to see.
    const u = unit([-mid[0], -mid[1], -mid[2]]), [e, h, j] = d.map(v => put(g, out(v, GLOBE.deep), u, linear('#7a2448'), 1)) as [number, number, number]; g.indices.push(e, h, j)
    f.forEach((p, k) => {
      const q = f[(k + 1) % 3]!; if (edges.get(q + '>' + p) === whose[i]) return
      // The cut: crust, then what is under it, which is mostly caramel.
      const P = points[p]!, Q = points[q]!, w = unit([Q[1] * P[2] - Q[2] * P[1], Q[2] * P[0] - Q[0] * P[2], Q[0] * P[1] - Q[1] * P[0]])
      for (const [from, to, hex] of [[1, 0.955, DIRT], [0.955, 0.84, '#e8923e'], [0.84, GLOBE.deep, '#c2405e']] as const) { const four = [out(P, from), out(P, to), out(Q, to), out(Q, from)].map(v => put(g, v, w, linear(hex), 1)); g.indices.push(four[0]!, four[2]!, four[1]!, four[0]!, four[3]!, four[2]!) }
    })
  })
  for (const { b, d, what, yaw = 0 } of TOWN) { const way = spotOf(b, d), upright = after(stood(b, d), about([0, 1, 0], yaw * RAD)); build(what, pieces[own(way)]!.geometry, { at: out(way, 0.999), turn: upright }) }
  // Each about its own middle, so that it can turn over and shrink there.
  for (const { way, geometry: { positions } } of pieces) for (let i = 0; i < positions.length; i++) positions[i]! -= way[i % 3]! * GLOBE.round * GLOBE.middle
  return pieces
}

// ---- What is left
/** A piece of ground with nothing under it: `wide` metres from its middle to its edge. With `lawn`, the one that is insured. */
export function clod(wide: number, seed: number, lawn = false): Shape[] {
  const n = Math.round(9 + wide * 9), out: Shape[] = [tube([0, -0.055, 0], [wide * 1.94, 0.11, wide * 2], GRASS, { sides: 22 }), tube([0, -0.11 - wide * 0.3, 0], [wide * 0.5, wide * 0.6, wide * 1.9], DIRT, { sides: 13 }), tube([0.05, -0.11 - wide * 0.72, 0.02], [wide * 0.08, wide * 0.4, wide * 0.55], '#6d4030', { sides: 9 })]
  for (let i = 0; i < n; i++) {
    // Its edge, singed; and roots, stones and a worm that has been overtaken by events.
    const a = i * 360 / n + wander(i + seed) * 14, s = 0.13 + wander(i + seed + 3) * 0.1, [x, , z] = at(a, wide * 0.97); out.push(ball([x, -0.05, z], [s * 1.25, s * 0.7, s * 1.25], i % 3 ? '#4a3a3a' : '#5f6a3a', { sides: 7, turn: [0, i * 50, 0] }))
    if (i % 2) { const [u, , v] = at(a + 9, wide * 0.7); out.push(ball([u, -0.2 - wide * 0.24 * wander(i), v], [s * 0.9, s * 0.8, s * 0.9], i % 4 === 1 ? '#a89bb0' : '#a5673a', { sides: 6 }), tube([u * 0.8, -0.3 - wide * 0.4, v * 0.8], [0.004, 0.26, 0.026], '#5a3a30', { sides: 4, turn: [wander(i) * 30 - 15, i * 40, 14], bare: true })) }
    for (let k = 0; k < 2; k++) { const [u, , v] = at(a + k * 7, wide * (0.72 + 0.2 * wander(i + k * 5 + seed))); out.push(tube([u, 0.05, v], [0.03, 0.13 + wander(i + k) * 0.06, 0.003], k ? LEAF : '#a8bf4a', { sides: 4, turn: [(wander(i) - 0.5) * 40, i * 60, (wander(i + k) - 0.5) * 40] })) }
  }
  if (lawn) {
    const [x, , z] = at(140, wide * 0.76), [u, , v] = at(-140, wide * 0.8), [p, , q] = at(52, wide * 0.8)
    out.push(tube([x, 0.1, z], [0.018, 0.22, 0.014], LEAF, { sides: 4 }), ...[0, 1, 2, 3, 4, 5].map(k => ball([x + Math.cos(k * 1.047) * 0.05, 0.22, z + Math.sin(k * 1.047) * 0.05], [0.065, 0.025, 0.065], '#fff6e6', { sides: 6 })), ball([x, 0.23, z], [0.055, 0.04, 0.055], GOLD, { sides: 6 }))
    // KEEP OFF THE GRASS, which is now a matter of some urgency; and a gnome who saw nothing.
    out.push(tube([p, 0.07, q], [0.02, 0.16, 0.016], WOOD, { sides: 5 }), box([p, 0.17, q], [0.19, 0.1, 0.012], CREAM, { turn: [-12, 232, 5] }), ...[0.02, -0.012].map((y, i) => box([p, 0.17 + y, q], [0.13 - i * 0.03, 0.014, 0.02], RED, { turn: [-12, 232, 5], bare: true })))
    out.push(tube([u, 0.07, v], [0.15, 0.14, 0.1], '#3f78b8', { sides: 9 }), ball([u, 0.18, v], [0.12, 0.12, 0.12], '#f0c39a', { sides: 9 }), ball([u, 0.145, v], [0.13, 0.11, 0.13], '#fff6e6', { sides: 8 }), tube([u, 0.27, v], [0.125, 0.17, 0.008], RED, { sides: 8, turn: [0, 0, 8] }))
  }
  return out
}
/** What it is done with: a crate, a very round bomb, and the string. The end of the string is where the spark goes. */
export const FUSE: readonly Vec3[] = [[-1.15, 0.03, -0.5], [-0.8, 0.03, -0.1], [-0.95, 0.03, 0.35], [-0.5, 0.03, 0.55], [-0.35, 0.03, 0.05], [-0.62, 0.12, -0.18], [-0.3, 0.5, -0.1], [-0.12, 0.98, 0]]
export const BOMB: Shape[] = [
  box([0, 0.13, 0], [0.86, 0.26, 0.7], WOOD), ...[-1, 1].map(k => box([k * 0.3, 0.13, 0], [0.07, 0.28, 0.74], '#6d4030')), ball([0, 0.56, 0], [0.7, 0.7, 0.7], '#3a3458', { sides: 16 }), ball([-0.14, 0.72, 0.26], [0.16, 0.12, 0.06], '#a9a4d0', { sides: 7, bare: true, turn: [-20, -24, 20] }), tube([-0.03, 0.93, 0], [0.22, 0.12, 0.2], '#8a83a6', { sides: 10, turn: [0, 0, 6] }),
  ...looks([0, 0.55, 0.33], 0.105, 0.15, [0, 0.4], '#3a3458'), box([0, 0.38, 0.32], [0.14, 0.022, 0.03], CREAM, { bare: true, turn: [14, 0, 4] }),
  ...FUSE.slice(1).map((b, i) => { const a = FUSE[i]!, d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], long = Math.hypot(...d); return tube([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [0.035, long + 0.02, 0.035], '#e8d08a', { sides: 5, turn: [Math.acos(d[1] / long) / RAD, Math.atan2(d[0], d[2]) / RAD, 0] }) }),
]
export const SPARK: Shape[] = [ball([0, 0, 0], [0.09, 0.09, 0.09], '#fff6c0', { sides: 7, bare: true }), ...Array.from({ length: 8 }, (_, i) => tube([Math.cos(i * 0.785) * 0.09, Math.sin(i * 0.785) * 0.09, 0], [0.03, i % 2 ? 0.1 : 0.16, 0.002], i % 2 ? '#ff9a3b' : '#ffe14f', { sides: 4, turn: [0, 0, i * 45 - 90], bare: true }))]
/** What comes out instead, the first time: a flag on a stick. */
export const STICK: Shape[] = [tube([0, 0.22, 0], [0.025, 0.44, 0.02], WOOD, { sides: 5 }), ball([0, 0.45, 0], [0.05, 0.05, 0.05], GOLD, { sides: 6 })]
export const PUFF: Shape[] = [ball([0, 0, 0], [1, 0.9, 1], 'tint', { sides: 11 }), ball([0.36, 0.12, 0.1], [0.66, 0.6, 0.66], 'tint', { sides: 9 }), ball([-0.34, 0.06, -0.1], [0.7, 0.62, 0.7], 'tint', { sides: 9 }), ball([0.02, 0.3, -0.16], [0.6, 0.54, 0.6], 'tint', { sides: 9 })]
/** The whole of the noise, as paper: stars within a star, facing whoever looks along z. One unit from the middle to a tip. */
export const BANG: Shape[] = [['#d8402f', 1, 0], ['#ff9a3b', 0.8, -0.02], ['#ffe14f', 0.58, -0.04], ['#fffbe0', 0.34, -0.06]].flatMap(([color, r, z], j) => Array.from({ length: 11 }, (_, i): Shape => { const a = i * 360 / 11 + j * 13, far = (r as number) * (i % 2 ? 0.82 : 1); return { form: 'tube', at: [Math.sin(a * RAD) * far / 2, Math.cos(a * RAD) * far / 2, z as number], size: [(r as number) * 0.62, far, 0.006], color: color as string, sides: 4, turn: [0, 0, -a], bare: true } })).map(s => ({ ...s, size: [s.size[0], s.size[1], s.size[2]] as Vec3 }))
/** Everybody, leaving in good order. */
export const EVERYBODY: Shape[] = [tube([0, 0, 0], [0.9, 0.32, 3.2], '#8f7fb0', { sides: 16 }), tube([0, 0.28, 0], [3.2, 0.26, 2.2], '#ffb545', { sides: 16 }), ball([0, 0.55, 0], [2.2, 1.3, 2.2], '#8fd8d0', { sides: 12 }), ...Array.from({ length: 9 }, (_, i) => { const a = i * 40 * RAD, c = ['#f0c39a', '#c98a5a', '#8a5a3c', '#e8a5b8', '#a8bf4a'][i % 5]!; return ball([Math.sin(a) * 0.86, 0.72 + (i % 3) * 0.1, Math.cos(a) * 0.86], [0.42, 0.46, 0.42], c, { sides: 7 }) }), box([0, 1.32, 0], [1.5, 0.5, 0.9], WOOD, { turn: [0, 20, 4] }), box([0.2, 1.72, 0.05], [0.9, 0.36, 0.6], RED, { turn: [0, -10, -5] }), box([-0.2, 1.98, 0], [0.6, 0.24, 0.5], '#3f78b8', { turn: [0, 30, 3] })]
/** For the cow, who had been told it might rain. */
export const UMBRELLA: Shape[] = [tube([0, 0.5, 0], [0.035, 1.3, 0.035], '#6d4030', { sides: 6 }), ball([0, 1.1, 0], [1.7, 0.7, 1.7], RED, { sides: 12 }), ball([0, 1.0, 0], [1.6, 0.5, 1.6], '#8f2a2f', { sides: 12, bare: true }), ball([0, 1.47, 0], [0.09, 0.1, 0.09], GOLD, { sides: 6 }), ring([0.06, -0.18, 0], [0.17, 0.035, 1], '#6d4030', { sides: 8, turn: [90, 0, 0] })]
export const CRUMBS = [[21, -47, 9], [-22, -52, 12], [-96, -45, 11], [-128, -42, 14], [6, -62, 16]] as const
