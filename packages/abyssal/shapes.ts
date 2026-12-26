// The sanctuary's shapes, made in code: ruins, corals, and everything that swims. Each is
// one mesh of plain numbers. A vertex has a colour, whose fourth number is how much it
// glows, and two numbers of its own that the shaders read: for stone, which of the twelve
// notes lights it (-1 for none) and whether light can wake in its seams (0 for sand); for what grows or
// swims, how far it moves and where in its movement it is.
import { cross, seeded, smooth, unit } from '../space-couch/sculpt.ts'
import { ARCH, FLOOR, GATE, LINTELS, ORGAN, PILLARS, STEPS, TEMPLE, ground, noise, slope } from './plan.ts'
import type { Kind, Vec3 } from './plan.ts'

export type Shape = { positions: number[]; normals: number[]; colors: number[]; own: number[]; indices: number[] }
export const shape = (): Shape => ({ positions: [], normals: [], colors: [], own: [], indices: [] })
export const triangles = (s: Shape) => s.indices.length / 3
type Paint = readonly [number, number, number, number]
type Own = readonly [number, number]
const TAU = Math.PI * 2
const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const less = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

/** Winds every triangle the way round that Babylon calls its front, which is where its own light falls. */
export function faced(s: Shape): Shape {
  const { positions: p, normals: n, indices: i } = s
  for (let t = 0; t < i.length; t += 3) {
    const [a, b, c] = [i[t]! * 3, i[t + 1]! * 3, i[t + 2]! * 3], at = (k: number): Vec3 => [p[k]!, p[k + 1]!, p[k + 2]!], way = cross(less(at(b), at(a)), less(at(c), at(a)))
    if (way[0] * (n[a]! + n[b]! + n[c]!) + way[1] * (n[a + 1]! + n[b + 1]! + n[c + 1]!) + way[2] * (n[a + 2]! + n[b + 2]! + n[c + 2]!) > 0) { i[t + 1] = c / 3; i[t + 2] = b / 3 }
  }
  return s
}

/** Puts shapes into one mesh, each turned and moved as `move` says. */
export class Maker {
  readonly s: Shape
  private place: (p: Vec3) => Vec3 = p => p
  private turn: (n: Vec3) => Vec3 = n => n
  constructor(s: Shape = shape()) { this.s = s }
  /** Everything after this stands here, turned about the upright by `yaw` and then tilted: `lean` radians toward its own x. */
  at(at: Vec3 = [0, 0, 0], yaw = 0, lean = 0, size = 1) {
    const s = Math.sin(yaw), c = Math.cos(yaw), t = Math.sin(lean), u = Math.cos(lean)
    this.turn = ([x, y, z]) => { const a = x * u + y * t, b = -x * t + y * u; return [a * c + z * s, b, -a * s + z * c] }
    this.place = p => { const q = this.turn(p); return [q[0] * size + at[0], q[1] * size + at[1], q[2] * size + at[2]] }
    return this
  }
  point(p: Vec3, n: Vec3, paint: Paint, own: Own): number {
    const s = this.s
    s.positions.push(...this.place(p)); s.normals.push(...unit(this.turn(n))); s.colors.push(...paint); s.own.push(...own)
    return s.positions.length / 3 - 1
  }
  face(...i: number[]) { for (let k = 1; k < i.length - 1; k++) this.s.indices.push(i[0]!, i[k]!, i[k + 1]!) }
  /** Something turned on a lathe: rings of a radius at a height, from the bottom up. `around` may cut it open. */
  lathe(rings: readonly (readonly [number, number])[], sides: number, paint: (row: number, turn: number) => Paint, own: (row: number, turn: number) => Own, more: { from?: number; to?: number; bump?: (turn: number, row: number) => number; inward?: boolean } = {}) {
    const { from = 0, to = TAU, bump = () => 1, inward = false } = more, rows = rings.length, first = this.s.positions.length / 3
    for (let r = 0; r < rows; r++) {
      const [radius, y] = rings[r]!, a = rings[Math.max(0, r - 1)]!, b = rings[Math.min(rows - 1, r + 1)]!, up = b[1] - a[1], out = b[0] - a[0], flip = inward ? -1 : 1
      for (let k = 0; k <= sides; k++) { const t = from + (to - from) * k / sides, s = Math.sin(t), c = Math.cos(t), w = radius * bump(t, r); this.point([s * w, y, c * w], [s * up * flip, -out * flip, c * up * flip], paint(r, t), own(r, t)) }
    }
    const w = sides + 1
    for (let r = 0; r < rows - 1; r++) for (let k = 0; k < sides; k++) { const a = first + r * w + k; if (inward) this.face(a, a + w, a + w + 1, a + 1); else this.face(a, a + 1, a + w + 1, a + w) }
    return this
  }
  /** A tube along a path, thinner or thicker as it goes. */
  tube(path: readonly Vec3[], radius: (t: number) => number, sides: number, paint: (t: number) => Paint, own: (t: number) => Own, capped = true) {
    const first = this.s.positions.length / 3, n = path.length
    let side: Vec3 | null = null
    path.forEach((p, i) => {
      const way = unit(less(path[Math.min(n - 1, i + 1)]!, path[Math.max(0, i - 1)]!)), t = i / (n - 1)
      const across: Vec3 = side ? unit(add(side, way, -(side[0] * way[0] + side[1] * way[1] + side[2] * way[2]))) : unit(cross(way, Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), other = cross(way, across), r = radius(t)
      side = across
      for (let k = 0; k <= sides; k++) { const a = k / sides * TAU, d = add([across[0] * Math.cos(a), across[1] * Math.cos(a), across[2] * Math.cos(a)], other, Math.sin(a)); this.point(add(p, d, r), d, paint(t), own(t)) }
    })
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = first + i * (sides + 1) + k; this.face(a, a + sides + 1, a + sides + 2, a + 1) }
    if (capped) { const way = unit(less(path[n - 1]!, path[n - 2]!)), tip = this.point(add(path[n - 1]!, way, radius(1) * 0.7), way, paint(1), own(1)), last = first + (n - 1) * (sides + 1); for (let k = 0; k < sides; k++) this.face(last + k, tip, last + k + 1) }
    return this
  }
  ball(at: Vec3, size: Vec3, sides: number, rows: number, paint: (up: number) => Paint, own: (up: number) => Own, bump: (d: Vec3) => number = () => 1) {
    const first = this.s.positions.length / 3
    for (let r = 0; r <= rows; r++) for (let k = 0; k <= sides; k++) {
      const u = Math.PI * (r / rows - 0.5), a = k / sides * TAU, d: Vec3 = [Math.cos(u) * Math.sin(a), Math.sin(u), Math.cos(u) * Math.cos(a)], b = bump(d)
      this.point([at[0] + d[0] * size[0] * b, at[1] + d[1] * size[1] * b, at[2] + d[2] * size[2] * b], [d[0] / size[0], d[1] / size[1], d[2] / size[2]], paint(d[1]), own(d[1]))
    }
    const w = sides + 1
    for (let r = 0; r < rows; r++) for (let k = 0; k < sides; k++) { const a = first + r * w + k; if (r) this.face(a, a + 1, a + w + 1); if (r < rows - 1) this.face(a, a + w + 1, a + w) }
    return this
  }
  /** A block with worn corners is only a block, but no two of its faces have quite the same colour. */
  block([w, h, d]: Vec3, at: Vec3, paint: (n: Vec3) => Paint, own: Own = [-1, 1]) {
    for (const [axis, way] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
      const n: Vec3 = [0, 0, 0]; n[axis] = way
      const u = (axis + 1) % 3, v = (axis + 2) % 3, half = [w / 2, h / 2, d / 2], ids: number[] = []
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const p: Vec3 = [0, 0, 0]; p[axis] = way * half[axis]!; p[u] = a * way * half[u]!; p[v] = b * half[v]!; const low = p[1] < 0 ? 0.72 : 1, [r, g, bl, glow] = paint(n); ids.push(this.point(add(at, p), n, [r * low, g * low, bl * low, glow], own)) }
      this.face(...ids)
    }
    return this
  }
}

// ---- Stone
const STONE: Vec3 = [0.44, 0.57, 0.58], PEARL: Vec3 = [0.8, 0.86, 0.82], MOSS: Vec3 = [0.16, 0.42, 0.36], DARK: Vec3 = [0.16, 0.24, 0.3], GOLD: Vec3 = [0.86, 0.7, 0.4]
const none: Own = [-1, 1]
const stone = (k = 1, glow = 0, tone: Vec3 = STONE): Paint => [tone[0] * k, tone[1] * k, tone[2] * k, glow]
/** Weather: patches of moss and wear that lie across everything alike. */
function weather(s: Shape, from = 0) {
  for (let v = from; v < s.positions.length / 3; v++) {
    if (s.colors[v * 4 + 3]! > 0.05) continue
    const x = s.positions[v * 3]!, y = s.positions[v * 3 + 1]!, z = s.positions[v * 3 + 2]!, up = s.normals[v * 3 + 1]!
    const worn = 0.78 + 0.44 * noise(x * 0.9 + y * 0.7, z * 0.9 - y * 0.5), moss = Math.min(0.75, smooth(0.46, 0.74, noise(x * 0.42 + 9, z * 0.42 + y * 0.3)) * (0.35 + 0.65 * Math.max(0, up)))
    for (let c = 0; c < 3; c++) s.colors[v * 4 + c] = s.colors[v * 4 + c]! * worn * (1 - moss) + MOSS[c]! * worn * moss
  }
}

/** The sea floor: fine in the middle, coarse far out. */
export function seaFloor(sides = 112): Shape {
  const s = shape(), rings: number[] = [0]
  for (let r = 1.6; r < 132; r += Math.max(1.1, r * 0.058)) rings.push(r)
  rings.forEach((r, i) => {
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r, y = ground(x, z), n = slope(x, z), steep = 1 - n[1]
      // Sand where it lies flat, rock where it does not, and the gardens' own carpet between.
      const sand = 0.86 + 0.24 * noise(x * 0.3, z * 0.3), rock = smooth(0.1, 0.34, steep + 0.12 * (noise(x * 0.5, z * 0.5) - 0.5)), green = smooth(0.42, 0.7, noise(x * 0.11 + 30, z * 0.11)) * smooth(15, 22, r) * 0.55 * (1 - rock)
      const tone = [0, 1, 2].map(c => ([0.62, 0.66, 0.6][c]! * (1 - green) + [0.16, 0.46, 0.4][c]! * green) * sand * (1 - rock) + [0.2, 0.3, 0.38][c]! * (0.7 + 0.5 * noise(x * 0.8, z * 0.8 + y * 0.4)) * rock)
      s.positions.push(x, y, z); s.normals.push(...n); s.colors.push(tone[0]!, tone[1]!, tone[2]!, 0); s.own.push(-1, 0)
    }
    if (i) for (let k = 0; k < sides; k++) { const w = sides + 1, a = (i - 1) * w + k; if (i > 1) s.indices.push(a, a + w, a + 1); s.indices.push(a + 1, a + w, a + w + 1) }
  })
  return faced(s)
}

/** The round floor with its inlay, the twelve pillars, the steps and the dais. */
export function hall(): Shape {
  const m = new Maker(), flat = (from: number, to: number, y: number, paint: Paint, own: Own = none, a = 0, b = TAU, sides = 72) => m.at().lathe([[to, y - 0.16], [to, y], [from, y]], Math.max(2, Math.round(sides * (b - a) / TAU)), r => r ? paint : [paint[0] * 0.5, paint[1] * 0.5, paint[2] * 0.5, 0], () => own, { from: a, to: b })
  flat(0.02, 4.3, 0.05, stone(1.05)); flat(4.5, 6.4, 0.04, stone(0.86)); flat(6.6, 10.6, 0.035, stone(0.98)); flat(10.9, FLOOR.radius, 0.05, stone(0.8))
  flat(4.32, 4.48, 0.062, stone(1, 0.35, PEARL)); flat(10.62, 10.88, 0.062, stone(1, 0.35, PEARL))
  // From the dais to each pillar a line of its own note, and a rosette before its foot.
  for (const { note, yaw } of PILLARS) {
    const c = Math.cos(yaw), s = Math.sin(yaw), hits = (r: number) => { const a = Math.abs(yaw > Math.PI ? TAU - yaw : yaw); return a > STEPS.from && a < STEPS.to && r > 6.5 && r < 11.2 }
    for (let r = 4.8; r < 10.4; r += 0.62) if (!hits(r)) m.at([s * (r + 0.24), 0.062, c * (r + 0.24)], yaw).block([0.1, 0.03, 0.46], [0, 0, 0], () => stone(1, 1, PEARL), [note, 1])
    m.at([s * 11.02, 0.055, c * 11.02], yaw).lathe([[0.3, 0], [0.24, 0.03], [0.02, 0.035]], 12, () => stone(1, 1, PEARL), () => [note, 1])
  }
  for (const { note, at, yaw, tall, whole } of PILLARS) {
    m.at(at, yaw)
    m.lathe([[0.95, -0.4], [0.95, 0.24], [0.84, 0.3], [0.84, 0.46], [0.7, 0.56]], 16, () => stone(0.92), () => none)
    // Drums, fluted, each a little out of true; three bands let into them that are lit by the note.
    const drums = Math.ceil(tall / 1.5), lost = seeded(note * 77 + 5)
    for (let d = 0; d < drums; d++) {
      const y0 = 0.5 + d * 1.5, y1 = Math.min(tall - (whole ? 0.7 : 0), y0 + 1.5); if (y1 - y0 < 0.1) continue
      const wide = 0.62 - d * 0.014, broken = !whole && d === drums - 1
      m.at([at[0] + (lost() - 0.5) * 0.05, 0, at[2] + (lost() - 0.5) * 0.05], yaw + lost())
      m.lathe([[wide * 0.95, y0], [wide, y0 + 0.05], [wide, y1 - 0.05], [wide * 0.95, y1], [0.02, y1 + (broken ? 0.12 : 0)]], 20, r => stone(r === 0 || r === 3 ? 0.7 : 1), () => none, { bump: (t, r) => (r > 0 && r < 3 ? 0.955 + 0.045 * Math.cos(t * 10) : 1) * (broken && r > 1 ? 0.86 + 0.26 * Math.sin(t * 2.3 + note) * Math.sin(t * 5.1) : 1) })
      if (y1 - y0 > 1.2) m.lathe([[wide * 1.03, y1 - 0.34], [wide * 1.055, y1 - 0.3], [wide * 1.055, y1 - 0.2], [wide * 1.03, y1 - 0.16]], 20, () => stone(1, 1, PEARL), () => [note, 1])
    }
    if (!whole) continue
    m.at(at, yaw).lathe([[0.56, tall - 0.72], [0.62, tall - 0.6], [0.6, tall - 0.5], [0.86, tall - 0.2], [0.9, tall - 0.12]], 16, () => stone(1.04), () => none); m.block([1.9, 0.26, 1.9], [0, tall, 0], n => stone(n[1] > 0 ? 1.1 : 0.95))
  }
  for (const [a, b] of LINTELS) {
    const p = PILLARS[a]!.at, q = PILLARS[b]!.at, long = Math.hypot(p[0] - q[0], p[2] - q[2]), yaw = Math.atan2(q[0] - p[0], q[2] - p[2])
    m.at([(p[0] + q[0]) / 2, 7.53 + 0.36, (p[2] + q[2]) / 2], yaw).block([1.24, 0.72, long + 0.3], [0, 0, 0], n => stone(n[1] > 0 ? 1.05 : 0.92)); m.block([1.5, 0.2, long + 0.5], [0, 0.44, 0], n => stone(n[1] > 0 ? 1.1 : 0.98))
  }
  // Steps to sit on. Some of the edge has gone.
  for (const [i, [radius, high]] of STEPS.rows.entries()) for (const side of [-1, 1]) {
    const from = side > 0 ? STEPS.from : TAU - STEPS.to, to = side > 0 ? STEPS.to : TAU - STEPS.from
    m.at().lathe([[radius, 0], [radius, high - 0.07], [radius - 0.05, high - 0.05], [radius - 0.05, high], [radius + STEPS.deep, high]], 14, r => stone(r < 2 ? 0.66 : r < 4 ? 1.12 : 0.98), () => none, { from, to, inward: true, bump: (t, r) => r === 2 || r === 3 ? 1 + 0.004 * Math.sin(t * 31 + i) : 1 })
    for (const end of [from, to]) { const s = Math.sin(end), c = Math.cos(end), way = end === from ? -1 : 1, n: Vec3 = [c * way, 0, -s * way], ids = ([[radius, 0], [radius, high], [radius + STEPS.deep, high], [radius + STEPS.deep, 0]] as const).map(([r, y]) => m.point([s * r, y, c * r], n, stone(0.8), none)); m.face(...(way > 0 ? ids : ids.reverse())) }
  }
  m.at().lathe([[STEPS.rows[2]![0] + STEPS.deep, 0], [STEPS.rows[2]![0] + STEPS.deep, STEPS.rows[2]![1]]], 14, () => stone(0.7), () => none, { from: STEPS.from, to: STEPS.to }).lathe([[STEPS.rows[2]![0] + STEPS.deep, 0], [STEPS.rows[2]![0] + STEPS.deep, STEPS.rows[2]![1]]], 14, () => stone(0.7), () => none, { from: TAU - STEPS.to, to: TAU - STEPS.from })
  // The dais the console stands on.
  m.at([0, 0, 2.4]).lathe([[1.9, 0], [1.88, 0.14], [1.7, 0.15], [1.66, 0.3], [0.02, 0.3]], 32, r => stone(r === 1 || r === 3 ? 1.12 : 0.86), () => none).lathe([[1.5, 0.305], [1.42, 0.315], [1.34, 0.305]], 32, () => stone(1, 0.5, GOLD), () => none)
  weather(m.s)
  return faced(m.s)
}

/** What stands further off: the ring of the way in, the arch over the edge, the temple and the organ. */
export function ruins(): Shape {
  const m = new Maker(), lost = seeded(41)
  // A ring of cut stones, with a line of light let into the side that is walked through.
  const ring = (at: Vec3, yaw: number, radius: number, wide: number, deep: number, count: number, gone: (i: number) => boolean, glow: number) => {
    const s = Math.sin(yaw), c = Math.cos(yaw)
    for (let i = 0; i < count; i++) {
      if (gone(i)) continue
      const a0 = (i + 0.03) / count * TAU, a1 = (i + 0.97) / count * TAU, k = 1 + (lost() - 0.5) * 0.05, d = deep * (0.96 + lost() * 0.08), ids: number[][] = [], corner = (a: number, r: number, z: number): Vec3 => { const x = Math.sin(a) * r, y = Math.cos(a) * r; return [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c] }, shade = 0.86 + lost() * 0.26
      const inner = radius, outer = radius + wide * k, side = (pts: Vec3[], n: Vec3, paint: Paint, own: Own = none) => { ids.push(pts.map(p => m.at().point(p, n, paint, own))); m.face(...ids.at(-1)!) }
      const mid = (a0 + a1) / 2, out: Vec3 = [Math.sin(mid) * c, Math.cos(mid), -Math.sin(mid) * s], along: Vec3 = [Math.cos(mid) * c, -Math.sin(mid), -Math.cos(mid) * s], front: Vec3 = [s, 0, c], flip = (v: Vec3): Vec3 => [-v[0], -v[1], -v[2]]
      side([corner(a0, inner, d / 2), corner(a0, outer, d / 2), corner(a1, outer, d / 2), corner(a1, inner, d / 2)], front, stone(shade)); side([corner(a0, inner, -d / 2), corner(a1, inner, -d / 2), corner(a1, outer, -d / 2), corner(a0, outer, -d / 2)], flip(front), stone(shade))
      side([corner(a0, outer, d / 2), corner(a0, outer, -d / 2), corner(a1, outer, -d / 2), corner(a1, outer, d / 2)], out, stone(shade * 1.1)); side([corner(a0, inner, -d / 2), corner(a0, inner, d / 2), corner(a1, inner, d / 2), corner(a1, inner, -d / 2)], flip(out), stone(shade * 0.8))
      side([corner(a0, inner, -d / 2), corner(a0, outer, -d / 2), corner(a0, outer, d / 2), corner(a0, inner, d / 2)], flip(along), stone(shade * 0.7)); side([corner(a1, inner, d / 2), corner(a1, outer, d / 2), corner(a1, outer, -d / 2), corner(a1, inner, -d / 2)], along, stone(shade * 0.7))
      if (glow) for (const z of [d / 2 + 0.012, -d / 2 - 0.012]) { const w = wide * 0.36, pts = [corner(a0, inner + w, z), corner(a0, inner + w + 0.09, z), corner(a1, inner + w + 0.09, z), corner(a1, inner + w, z)]; side(z > 0 ? pts : pts.reverse(), z > 0 ? front : flip(front), stone(1, glow, PEARL), [i % 12, 1]) }
    }
  }
  ring(GATE.at, GATE.yaw, 2.5, 0.85, 1.1, 24, () => false, 1)
  m.at([0, 0, GATE.at[2]], 0).block([7.4, 0.5, 2.2], [0, -0.26, 0], n => stone(n[1] > 0 ? 1 : 0.8))
  for (const s of [-1, 1]) { m.block([1.5, 1.3, 1.7], [s * 3.1, 0.3, 0], n => stone(n[1] > 0 ? 1.06 : 0.86)); m.block([1.1, 0.5, 1.3], [s * 3.2, 1.15, 0], n => stone(n[1] > 0 ? 1.1 : 0.9)) }
  // Slabs along the lane.
  for (let z = -33.2, i = 0; z < -14.6; z += 1.52, i++) { const x = Math.sin(i * 1.7) * 0.24, y = ground(x, z); m.at([x, y + 0.02, z], (lost() - 0.5) * 0.2, (lost() - 0.5) * 0.05).block([2.5 + lost() * 0.5, 0.16, 1.32], [0, 0, 0], n => stone(n[1] > 0 ? 0.94 + (i % 3) * 0.06 : 0.6)) }
  // The arch at the edge. Three stones of it are gone, and nothing has fallen that anybody has found.
  const foot = ground(ARCH.half, ARCH.z)
  ring([0, 6.6, ARCH.z], 0, ARCH.half - 0.9, 1.9, 1.9, 26, i => (i > 7 && i < 18) || i === 2 || i === 3 || i === 4, 0.8)
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const y = foot - 3 + k * 1.75; if (y > 6.4) break; m.at([s * (ARCH.half + 0.05) + (lost() - 0.5) * 0.12, y, ARCH.z], (lost() - 0.5) * 0.1).block([2.05 - k * 0.03, 1.7, 2.15 - k * 0.03], [0, 0.85, 0], n => stone((n[1] > 0 ? 1.05 : 0.9) + (lost() - 0.5) * 0.12)) }
  // The temple: a round floor, eight thin pillars, and what is left of its dome.
  const [tx, ty, tz] = TEMPLE.at
  m.at(TEMPLE.at).lathe([[TEMPLE.radius + 0.5, -1.6], [TEMPLE.radius + 0.5, 0], [TEMPLE.radius, 0.02], [TEMPLE.radius, 0.25], [0.02, 0.25]], 32, r => stone(r === 1 || r === 3 ? 1.08 : 0.88), () => none).lathe([[3.1, 0.255], [3.0, 0.27], [2.86, 0.255]], 32, () => stone(1, 0.6, PEARL), () => [7, 1])
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4, x = tx + Math.sin(a) * 4.1, z = tz + Math.cos(a) * 4.1; m.at([x, ty + 0.25, z], a).lathe([[0.42, 0], [0.4, 0.14], [0.27, 0.24], [0.25, 3.7], [0.4, 3.95], [0.42, 4.1]], 12, r => stone(r === 1 || r === 4 ? 1.1 : 0.98), () => none); m.lathe([[0.275, 3.3], [0.29, 3.36], [0.275, 3.42]], 12, () => stone(1, 0.9, PEARL), () => [i, 1]) }
  m.at([tx, ty + 4.35, tz]).lathe([[4.62, 0], [4.7, 0.05], [4.7, 0.5], [4.5, 0.62]], 36, () => stone(1), () => none).lathe([[3.7, 0], [3.7, 0.55]], 36, () => stone(0.62), () => none, { inward: true })
  const dome = Array.from({ length: 7 }, (_, i) => [4.45 * Math.cos(i / 6.6 * Math.PI / 2), 0.6 + 3.6 * Math.sin(i / 6.6 * Math.PI / 2)] as const)
  // The side toward the water is open.
  m.lathe(dome, 22, r => stone(1.02 - r * 0.02), () => none, { from: 2.5, to: 6.5 }).lathe(dome.map(([r, y]) => [r - 0.22, y - 0.1] as const), 22, () => stone(0.5), () => none, { from: 2.5, to: 6.5, inward: true })
  // The organ: vents that somebody, or something, has tuned.
  const os = Math.sin(ORGAN.yaw), oc = Math.cos(ORGAN.yaw)
  organPipes().forEach(({ at: [x, y, z], radius, tall, note }) => {
    m.at([x, y - 1.2, z], note * 1.3, (lost() - 0.5) * 0.06)
    const bump = (t: number, r: number) => 1 + 0.09 * Math.sin(t * 5 + r * 1.3 + note) * (r < 6 ? 1 : 0.3)
    m.lathe([[radius * 1.7, 0], [radius * 1.25, tall * 0.12], [radius * 1.02, tall * 0.4], [radius * 0.96, tall * 0.75], [radius * 1.06, tall + 0.9], [radius * 1.2, tall + 1.12], [radius * 0.98, tall + 1.2]], 14, r => stone(0.7 + r * 0.06, 0, [0.46, 0.44, 0.56]), () => none, { bump }).lathe([[radius * 0.98, tall + 1.2], [radius * 0.86, tall + 1.1], [radius * 0.8, tall + 0.1]], 14, r => r === 0 ? stone(0.7) : stone(1, r === 1 ? 1 : 0.6, PEARL), () => [note, 1], { inward: true })
    for (const h of [0.55, 0.62]) m.lathe([[radius * 1.03, tall * h], [radius * 1.1, tall * h + 0.05], [radius * 1.03, tall * h + 0.1]], 14, () => stone(1, 0.9, PEARL), () => [note, 1])
  })
  m.at([ORGAN.at[0] - os * 1.4, ORGAN.at[1] - 0.9, ORGAN.at[2] - oc * 1.4], ORGAN.yaw).block([9.6, 1.4, 1.1], [0, 0, 1.9], n => stone(n[1] > 0 ? 1.05 : 0.8))
  // Far out in the blue, where nobody goes: needles of rock.
  for (const [x, z, y, wide, high] of NEEDLES) m.at([x, y, z], x).lathe(Array.from({ length: 9 }, (_, i) => [wide * (1 - i / 8.4) ** 0.72, i / 8 * high] as const), 11, r => stone(0.5 + r * 0.03, 0, DARK), () => none, { bump: (t, r) => 0.8 + 0.4 * noise(Math.sin(t) * 1.8 + r * 0.6 + x, Math.cos(t) * 1.8 + r) })
  weather(m.s)
  return faced(m.s)
}
/** Each needle's foot, how wide and how high. */
export const NEEDLES: readonly (readonly [number, number, number, number, number])[] = [[-34, 78, -36, 7, 46], [22, 92, -40, 9, 62], [48, 70, -30, 6, 40], [-8, 118, -44, 12, 70], [-62, 96, -36, 10, 58], [66, 104, -40, 11, 66]]
export type Pipe = { at: Vec3; radius: number; tall: number; note: number }
/** Twelve pipes in two rows, the tallest in the middle. */
export function organPipes(): Pipe[] {
  const s = Math.sin(ORGAN.yaw), c = Math.cos(ORGAN.yaw)
  return Array.from({ length: 12 }, (_, i) => {
    const row = i % 2, place = (i - 5.5) * 0.82, tall = 4.2 + 7.2 * Math.exp(-(((i - 5.2) / 3.4) ** 2)) + (i % 3) * 0.5, x = ORGAN.at[0] + c * place - s * row * 1.15, z = ORGAN.at[2] - s * place - c * row * 1.15
    return { at: [x, ORGAN.at[1], z] as Vec3, radius: 0.34 + 0.3 * (tall / 12), tall, note: i }
  })
}

// ---- What grows. About a metre high each; white is the plant's own colour. `own`: how far it sways, and where in the sway.
const grey = (k: number, glow = 0): Paint => [k, k, k, glow]
const still: Own = [0, 0]
/** `coarse`: the plainer one, for copies that nobody comes near. */
export function plant(kind: Kind, coarse = false): Shape {
  const m = new Maker(), lost = seeded(kind.length * 991 + kind.charCodeAt(0) * 17 + kind.charCodeAt(1))
  if (kind === 'branch') {
    const grow = (from: Vec3, way: Vec3, long: number, thick: number, left: number) => {
      const bend: Vec3 = unit([way[0] + (lost() - 0.5) * 0.5, way[1] + 0.3, way[2] + (lost() - 0.5) * 0.5]), mid = add(from, way, long * 0.5), to = add(mid, bend, long * 0.5)
      m.tube(coarse ? [from, to] : [from, mid, to], t => thick * (1 - 0.34 * t), coarse ? 3 : 4, t => grey(0.5 + 0.5 * (to[1] * 0.8 + t * 0.2), left ? 0 : t * 0.95), t => [0.05 * to[1] * t, to[1]], !left)
      if (left) for (let i = 0; i < (left > 1 ? 3 : 2); i++) { const a = i * 2.2 + lost() * 1.4; grow(to, unit([bend[0] * 0.8 + Math.sin(a) * 0.75, bend[1] * 0.75 + 0.2, bend[2] * 0.8 + Math.cos(a) * 0.75]), long * (0.68 + lost() * 0.2), thick * 0.68, left - 1) }
    }
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; grow([Math.sin(a) * 0.08, 0, Math.cos(a) * 0.08], unit([Math.sin(a) * 0.55, 1, Math.cos(a) * 0.55]), 0.38, coarse ? 0.09 : 0.075, 2) }
  } else if (kind === 'tubes') {
    const sides = coarse ? 5 : 8
    for (let i = 0; i < (coarse ? 5 : 7); i++) {
      const a = i * 2.4, r = 0.09 + 0.05 * i, high = 1.05 - 0.085 * i + lost() * 0.12, w = (coarse ? 0.13 : 0.1) + lost() * 0.05
      m.at([Math.sin(a) * r * 0.8, 0, Math.cos(a) * r * 0.8], a, 0.12 + r * 0.3)
      m.lathe([[w * 0.6, 0], [w * 0.8, high * 0.5], [w * 1.1, high * 0.94], [w * 1.12, high]], sides, k => grey(0.42 + 0.18 * k, k === 3 ? 0.9 : 0), k => [0.02 * k, a]).lathe([[w * 1.12, high], [w * 0.8, high * 0.92], [w * 0.5, high * 0.66]], sides, k => grey(1 - 0.2 * k, 0.9 - 0.2 * k), () => [0.06, a], { inward: true })
    }
  } else if (kind === 'fan') {
    // A flat net of ribs, seen from both sides.
    const ribs = coarse ? 7 : 13, rows = coarse ? 3 : 6
    for (const face of [1, -1]) {
      const first = m.s.positions.length / 3
      for (let i = 0; i <= ribs; i++) { const a = (i / ribs - 0.5) * 2.7; for (let k = 0; k <= rows; k++) { const t = k / rows, r = 0.06 + t * (0.94 + 0.1 * Math.sin(i * 2.7)) , fold = (i % 2 ? 0.035 : -0.035) * (0.3 + t), p: Vec3 = [Math.sin(a) * r, 0.12 + Math.cos(a) * r * 0.92, fold + 0.12 * t * t]; m.at().point(p, [(i % 2 ? 0.5 : -0.5) * face, 0.1, face], grey((i % 2 ? 1 : 0.62) * (0.55 + 0.45 * t), k === rows ? 0.9 : i % 2 ? 0.16 : 0), [0.09 * t * t, i * 0.2]) } }
      for (let i = 0; i < ribs; i++) for (let k = 0; k < rows; k++) { const a = first + i * (rows + 1) + k, w = rows + 1; if (face > 0) m.face(a, a + w, a + w + 1, a + 1); else m.face(a, a + 1, a + w + 1, a + w) }
    }
    m.at().tube([[0, -0.05, 0], [0, 0.16, 0]], () => 0.05, 5, () => grey(0.5), () => still)
  } else if (kind === 'brain') {
    m.ball([0, 0.1, 0], [0.55, 0.5, 0.52], coarse ? 10 : 18, coarse ? 5 : 9, up => grey(0.5 + 0.5 * Math.max(0, up)), () => still, d => 1 + 0.045 * Math.sin(d[0] * 13 + 3 * Math.sin(d[2] * 7)) + 0.03 * Math.sin(d[2] * 15))
    // The valleys are what glows.
    for (let v = 0; v < m.s.positions.length / 3; v++) { const x = m.s.positions[v * 3]! / 0.55, z = m.s.positions[v * 3 + 2]! / 0.52, deep = Math.sin(x * 13 + 3 * Math.sin(z * 7)); if (m.s.normals[v * 3 + 1]! > 0) m.s.colors[v * 4 + 3] = Math.max(0, -deep) * 0.7 }
  } else if (kind === 'table') {
    m.lathe([[0.2, -0.05], [0.12, 0.18], [0.14, 0.36], [0.62, 0.5], [0.8, 0.55]], 14, k => grey(0.36 + k * 0.06), () => still, { bump: t => 1 + 0.1 * Math.sin(t * 3 + 1) + 0.05 * Math.sin(t * 7) }).lathe([[0.8, 0.55], [0.77, 0.61], [0.62, 0.56], [0.56, 0.6], [0.4, 0.55], [0.34, 0.585], [0.02, 0.54]], 14, k => grey(k === 0 ? 0.8 : k % 2 ? 1.05 : 0.62, k === 0 ? 0.95 : k % 2 ? 0.5 : 0), () => still, { bump: t => 1 + 0.1 * Math.sin(t * 3 + 1) + 0.05 * Math.sin(t * 7) })
  } else if (kind === 'anemone') {
    m.lathe([[0.3, 0], [0.34, 0.2], [0.3, 0.3], [0.02, 0.26]], 10, () => grey(0.45), () => still)
    const arms = coarse ? 12 : 24
    for (let i = 0; i < arms; i++) { const a = i * 2.399, r = 0.06 + 0.25 * Math.sqrt(i / arms), out = 0.2 + r * 1.5, s = Math.sin(a), c = Math.cos(a); m.tube([[s * r, 0.26, c * r], [s * (r + out * 0.3), 0.56, c * (r + out * 0.3)], [s * (r + out * 0.66), 0.84 - r * 0.5, c * (r + out * 0.66)]], t => (coarse ? 0.05 : 0.036) * (1 - 0.3 * t), 3, t => grey(0.6 + 0.4 * t, t * t), t => [0.28 * t * t, a], true) }
  } else if (kind === 'lamps') {
    for (let i = 0; i < (coarse ? 5 : 7); i++) { const a = i * 2.4, r = 0.05 + i * 0.055, high = 0.95 - i * 0.09 + lost() * 0.1, s = Math.sin(a), c = Math.cos(a), top: Vec3 = [s * r * 2.1, high, c * r * 2.1]; m.at().tube([[s * r * 0.5, 0, c * r * 0.5], [s * r * 1.5, high * 0.55, c * r * 1.5], top], () => 0.018, 3, t => grey(0.35 + 0.2 * t), t => [0.12 * t * t, a], false); m.ball(top, [0.075, 0.09, 0.075], coarse ? 5 : 6, coarse ? 3 : 4, up => grey(1, 0.8 + 0.2 * up), () => [0.12, a]) }
  } else if (kind === 'grass') {
    for (let i = 0; i < (coarse ? 5 : 8); i++) {
      const a = i * 2.4, r = 0.03 + 0.016 * i, high = 0.6 + lost() * 0.4, s = Math.sin(a), c = Math.cos(a), w = coarse ? 0.034 : 0.022, first = m.s.positions.length / 3
      for (let k = 0; k <= 3; k++) { const t = k / 3, b = r + t * t * 0.2; for (const e of [-1, 1]) m.point([s * b + c * w * e * (1 - t * 0.9), high * t, c * b - s * w * e * (1 - t * 0.9)], [s, 0.4, c], grey(0.42 + 0.58 * t, t > 0.9 ? 0.6 : 0), [0.3 * t * t, a]) }
      for (let k = 0; k < 3; k++) { const f = first + k * 2; m.face(f, f + 1, f + 3, f + 2) }
    }
  } else if (kind === 'kelp') {
    // One long stem with leaves up it, made for ten metres and more.
    for (let stem = 0; stem < (coarse ? 1 : 2); stem++) {
      const a = stem * 2.6, off: Vec3 = [Math.sin(a) * 0.03, 0, Math.cos(a) * 0.03], high = 1 - stem * 0.24
      m.at(off, a).tube(Array.from({ length: 7 }, (_, i) => [0.012 * Math.sin(i * 1.2), i / 6 * high, 0] as Vec3), t => 0.0065 * (1 - 0.6 * t), 3, t => grey(0.5 + 0.5 * t), t => [0.16 * (t * high) ** 1.6, t * high * 5])
      for (let i = 1; i < 14; i++) {
        const y = i / 14 * high, b = i * 2.4, s = Math.sin(b), c = Math.cos(b), long = 0.13 * (1 - 0.35 * y), first = m.s.positions.length / 3, sway = 0.16 * y ** 1.6, x0 = 0.012 * Math.sin(y / high * 7.2)
        for (const [t, w] of [[0, 0.004], [0.35, 0.016], [0.75, 0.012], [1, 0.001]] as const) for (const e of [-1, 1]) m.point([x0 + s * long * t + c * w * e, y + long * (0.55 * t - 0.75 * t * t), c * long * t - s * w * e], [s * 0.3, 1, c * 0.3], grey(0.6 + 0.5 * t, 0), [sway + 0.022 * t * t, y * 5 + b])
        for (let k = 0; k < 3; k++) { const f = first + k * 2; m.face(f, f + 1, f + 3, f + 2) }
        // The float that holds it up: a small lamp of its own.
        if (i % 4 === 1) m.ball([x0 + s * 0.012, y + 0.004, c * 0.012], [0.006, 0.008, 0.006], 4, 3, () => grey(1.2, 0.85), () => [sway, y * 5])
      }
    }
  } else if (kind === 'rock') {
    const lump = (d: Vec3) => { const a = noise(d[0] * 1.6 + 5, d[2] * 1.6 + d[1] * 2.1), b = Math.abs(noise(d[0] * 3.1 - d[1] * 1.7 + 9, d[2] * 3.1 + 2) - 0.5) * 2; return 0.62 + 0.66 * a + 0.24 * b }
    m.ball([0, 0.26, 0], [0.62, 0.56, 0.55], coarse ? 9 : 14, coarse ? 5 : 8, up => grey(0.6 + 0.4 * Math.max(-0.4, up)), () => still, lump)
    // Flat faces, as if it had been broken off something: each corner takes the way its own piece of the skin lies.
    const { positions: p, normals: n, colors: c } = m.s
    for (let v = 0; v < p.length / 3; v++) { const d = unit([p[v * 3]!, (p[v * 3 + 1]! - 0.26) * 1.1, p[v * 3 + 2]!]), e = 0.12, k = lump(d), x = lump(unit([d[0] + e, d[1], d[2]])) - k, y = lump(unit([d[0], d[1] + e, d[2]])) - k, z = lump(unit([d[0], d[1], d[2] + e])) - k, way = unit([d[0] - x * 5, d[1] - y * 5, d[2] - z * 5]); n[v * 3] = way[0]; n[v * 3 + 1] = way[1]; n[v * 3 + 2] = way[2]; const crust = way[1] > 0.45 && noise(p[v * 3]! * 5 + 3, p[v * 3 + 2]! * 5) > 0.52; if (crust) { c[v * 4] = 0.9; c[v * 4 + 1] = 1.25; c[v * 4 + 2] = 1.05 } }
  } else {
    const first = m.point([0, 0.12, 0], [0, 1, 0], grey(1, 0.35), still), ids: number[] = []
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, r = i % 2 ? 0.34 : 1; ids.push(m.point([Math.sin(a) * r, i % 2 ? 0.06 : 0.02, Math.cos(a) * r], [Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4], grey(i % 2 ? 0.9 : 0.62, i % 2 ? 0.1 : 0.5), still)) }
    for (let i = 0; i < 10; i++) m.face(first, ids[i]!, ids[(i + 1) % 10]!)
  }
  return faced(m.s)
}

// ---- What swims, each looking along z.
/** A jellyfish a metre across. `own`: how far down the bell or the arms (0 to 1 the bell, 1 to 2 what hangs from it), and the way round. */
export function jellyfish(sides = 24, arms = 14, long = 3.2, rows = 9, steps = 12): Shape {
  const m = new Maker()
  const bell = (inside: boolean) => Array.from({ length: rows }, (_, i) => { const t = i / (rows - 1), a = t * 1.86; return [Math.sin(a) * 0.5 * (inside ? 0.86 : 1), Math.cos(a) * (inside ? 0.34 : 0.42) + (inside ? 0.0 : 0.02)] as const })
  // Its top first: down the outside, then the paler lining.
  const skin = (inside: boolean) => m.lathe([...bell(inside)].reverse(), sides, (r, t) => { const down = 1 - r / (rows - 1), rib = 0.5 + 0.5 * Math.cos(t * 8); return [0.75 + 0.25 * rib, 0.8 + 0.2 * rib, 1, inside ? 0.28 : 0.3 + 0.45 * smooth(0.72, 1, down) + 0.3 * rib * down] }, (r, t) => [1 - r / (rows - 1), t], { inward: inside, bump: (t, r) => r < 2 ? 1 + 0.045 * Math.cos(t * 16) : 1 })
  skin(false); skin(true)
  // Four frilled arms in the middle, and threads from the rim.
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4, first = m.s.positions.length / 3; for (let k = 0; k <= steps; k++) { const t = k / steps, w = 0.062 * (1 - 0.9 * t * t) * (1 + 0.28 * Math.sin(k * 1.9 + i)); for (const e of [-1, 1]) m.point([Math.sin(a + t * 1.8) * 0.09 + Math.cos(a + t * 1.8) * w * e, 0.12 - t * long * 0.66, Math.cos(a + t * 1.8) * 0.09 - Math.sin(a + t * 1.8) * w * e], [Math.sin(a), 0.2, Math.cos(a)], [1, 0.86, 1, 0.62 * (1 - 0.8 * t)], [1 + t, a + e * 0.03]) } for (let k = 0; k < steps; k++) { const f = first + k * 2; m.face(f, f + 1, f + 3, f + 2) } }
  for (let i = 0; i < arms; i++) { const a = (i + 0.5) / arms * TAU, reach = long * (0.7 + 0.3 * Math.sin(i * 2.3)), first = m.s.positions.length / 3; for (let k = 0; k <= steps; k++) { const t = k / steps, w = 0.0115 * (1 - 0.6 * t); for (const e of [-1, 1]) m.point([Math.sin(a) * 0.47 + Math.cos(a) * w * e, -0.1 - t * reach, Math.cos(a) * 0.47 - Math.sin(a) * w * e], [Math.sin(a), 0, Math.cos(a)], [0.8, 0.95, 1, 0.8 * (1 - 0.75 * t)], [1 + t, a]) } for (let k = 0; k < steps; k++) { const f = first + k * 2; m.face(f, f + 1, f + 3, f + 2) } }
  return faced(m.s)
}
/** A small deep fish, a metre long. `own`: how far back from the nose, 0 to 1. */
export function fish(): Shape {
  const m = new Maker(), rows = [[-0.5, 0.01, 0.02], [-0.32, 0.055, 0.12], [-0.08, 0.085, 0.2], [0.16, 0.06, 0.15], [0.34, 0.018, 0.045]] as const, sides = 6, first = 0
  rows.forEach(([z, w, h]) => { for (let k = 0; k <= sides; k++) { const a = k / sides * TAU, s = Math.sin(a), c = Math.cos(a), belly = c < -0.3 ? 1.25 : 1; m.point([s * w, c * h, -z], [s / w * 0.06, c, -z * 0.2], [0.5 * belly + 0.3, 0.56 * belly + 0.3, 0.6 * belly + 0.3, Math.abs(c) < 0.6 ? 0.55 : 0.08], [z + 0.5, 0]) } })
  for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < sides; k++) { const a = first + r * (sides + 1) + k, w = sides + 1; m.face(a, a + w, a + w + 1, a + 1) }
  const thin = (points: readonly Vec3[]) => { const ids = points.map(p => m.point(p, [1, 0, 0], [0.8, 0.9, 1, 0.4], [0.5 - p[2], 0])); m.face(...ids) }
  thin([[0, 0, -0.33], [0, 0.17, -0.58], [0, 0, -0.48], [0, -0.17, -0.58]]); thin([[0, 0.17, 0.12], [0, 0.3, -0.08], [0, 0.14, -0.2]]); thin([[0, -0.16, 0.06], [0, -0.27, -0.12], [0, -0.12, -0.18]])
  return faced(m.s)
}
/** A manta four metres from tip to tip. `own`: how far out along the wing, 0 to 1, and how far back. */
export function manta(): Shape {
  const m = new Maker(), across = 14, along = 7
  const edge = (u: number) => { const a = Math.abs(u); return [0.95 * (1 - a ** 1.5) - 0.42 * a, -0.78 * (1 - a ** 0.8) - 0.5 * a] as const }
  for (const face of [1, -1]) {
    const first = m.s.positions.length / 3
    for (let i = 0; i <= across; i++) { const u = i / across * 2 - 1, [front, back] = edge(u), a = Math.abs(u); for (let k = 0; k <= along; k++) { const t = k / along, z = front + (back - front) * t, thick = 0.2 * (1 - a) ** 1.4 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)), spot = face > 0 && noise(u * 5 + 3, z * 5) > 0.66 ? 0.8 : 0; m.point([u * 2, thick * face + 0.03 * face, z], [u * 0.3, face, (0.5 - t) * 0.4], face > 0 ? [0.12 + spot * 0.2, 0.2 + spot * 0.5, 0.32 + spot * 0.5, spot * 0.8 + (t < 0.03 || t > 0.97 ? 0.35 : 0)] : [0.72, 0.84, 0.88, 0.1], [a, t]) } }
    for (let i = 0; i < across; i++) for (let k = 0; k < along; k++) { const a = first + i * (along + 1) + k, w = along + 1; if (face > 0) m.face(a, a + 1, a + w + 1, a + w); else m.face(a, a + w, a + w + 1, a + 1) }
  }
  for (const s of [-1, 1]) m.tube([[s * 0.3, 0, 0.8], [s * 0.34, -0.03, 1.08], [s * 0.26, -0.08, 1.24]], t => 0.07 * (1 - 0.6 * t), 5, () => [0.14, 0.22, 0.34, 0.1], () => [0.1, 0])
  m.tube(Array.from({ length: 7 }, (_, i) => [0, 0, -0.74 - i * 0.34] as Vec3), t => 0.035 * (1 - 0.85 * t), 4, () => [0.14, 0.24, 0.36, 0.25], t => [0, 1 + t])
  return faced(m.s)
}
/** A turtle a metre and a half long that has all the time there is. `own`: how far out along a flipper, and which. */
export function turtle(): Shape {
  const m = new Maker()
  m.ball([0, 0.04, 0], [0.5, 0.24, 0.62], 16, 8, up => up > 0 ? [0.34, 0.42, 0.3, 0] : [0.78, 0.8, 0.62, 0], () => [0, 0], d => 1 + (d[1] > 0.1 ? 0.03 * Math.sin(d[0] * 9) * Math.sin(d[2] * 9) : 0))
  // Lines of light between the plates of its shell.
  for (let v = 0; v < m.s.positions.length / 3; v++) { const x = m.s.positions[v * 3]! / 0.5, z = m.s.positions[v * 3 + 2]! / 0.62; if (m.s.normals[v * 3 + 1]! > 0.1 && Math.sin(x * 9) * Math.sin(z * 9) < -0.12) { m.s.colors[v * 4] = 0.4; m.s.colors[v * 4 + 1] = 0.95; m.s.colors[v * 4 + 2] = 0.8; m.s.colors[v * 4 + 3] = 0.55 } }
  m.ball([0, 0.06, 0.78], [0.14, 0.13, 0.2], 10, 6, () => [0.42, 0.52, 0.36, 0], () => [0, 0]); m.tube([[0, 0.04, 0.5], [0, 0.05, 0.7]], () => 0.1, 8, () => [0.4, 0.5, 0.36, 0], () => [0, 0], false)
  for (const s of [-1, 1]) m.ball([s * 0.115, 0.1, 0.86], [0.03, 0.034, 0.034], 6, 4, () => [0.02, 0.03, 0.05, 0], () => [0, 0])
  const paddle = (s: number, z: number, long: number, wide: number, back: number, which: number) => { for (const face of [1, -1]) { const first = m.s.positions.length / 3; for (let k = 0; k <= 5; k++) { const t = k / 5, w = wide * (1 - t * 0.75) * (0.8 + 0.6 * Math.sin(t * 2.6)); for (const e of [-1, 1]) m.point([s * (0.36 + long * t), -0.02 + 0.015 * face, z - back * t * t + w * e], [0, face, 0], [0.4, 0.5, 0.34, t > 0.9 ? 0.4 : 0], [t, which]) } for (let k = 0; k < 5; k++) { const f = first + k * 2; if (s * face > 0) m.face(f, f + 1, f + 3, f + 2); else m.face(f, f + 2, f + 3, f + 1) } } }
  for (const s of [-1, 1]) { paddle(s, 0.34, 0.86, 0.13, 0.55, 0); paddle(s, -0.44, 0.34, 0.1, 0.28, 1) }
  return faced(m.s)
}

// ---- Plain shapes that keep the places of the pieces being modelled.
/** A scallop shell, its hinge at the middle, its lip toward z; the inside is mother of pearl. */
export function scallop(m: Maker, size: number, up: number, outside: Vec3, inside: Vec3, glow: number, own: Own) {
  const ribs = 15, rows = 7
  for (const face of [1, -1]) {
    const first = m.s.positions.length / 3
    for (let i = 0; i <= ribs; i++) { const a = (i / ribs - 0.5) * 2.5; for (let k = 0; k <= rows; k++) { const t = k / rows, r = size * t * (1 - 0.12 * a * a + (i % 2 ? 0.035 : 0) * t), bow = Math.sin(t * 2.5) * size * 0.3 + (i % 2 ? 0.02 : -0.02) * size * t; m.point([Math.sin(a) * r, bow * up + 0.012 * size * face * up, Math.cos(a) * r], [Math.sin(a) * (t - 0.4), face * up, Math.cos(a) * (t - 0.4)], face > 0 ? [outside[0] * (i % 2 ? 1 : 0.72), outside[1] * (i % 2 ? 1 : 0.72), outside[2] * (i % 2 ? 1 : 0.72), k === rows ? 0.5 * glow : 0] : [inside[0] * (i % 2 ? 0.7 : 1), inside[1] * (i % 2 ? 0.74 : 1), inside[2] * (i % 2 ? 0.86 : 1), glow * (0.2 + 0.35 * t) * (i % 2 ? 0.6 : 1)], own) } }
    for (let i = 0; i < ribs; i++) for (let k = 0; k < rows; k++) { const a = first + i * (rows + 1) + k, w = rows + 1; if (face * up > 0) m.face(a, a + 1, a + w + 1, a + w); else m.face(a, a + w, a + w + 1, a + 1) }
  }
}
const SHELL: Vec3 = [0.72, 0.6, 0.82], NACRE: Vec3 = [0.92, 0.95, 0.98], VIOLET: Vec3 = [0.5, 0.36, 0.86], TEAL: Vec3 = [0.3, 0.86, 0.82], BRONZE: Vec3 = [0.5, 0.56, 0.38]
const paint = (c: Vec3, glow = 0): Paint => [c[0], c[1], c[2], glow]
export const PARTS = ['console', 'clam', 'clam-lid', 'conch', 'conch-shell', 'chimes', 'bell', 'bell-swing', 'lantern', 'seat'] as const
export type PartId = typeof PARTS[number]
export function part(id: PartId): Shape {
  const m = new Maker()
  if (id === 'console') {
    // A coral stem, a great shell open on it, and crystals growing round. Its face is for the player's own controls.
    m.lathe([[0.5, 0], [0.36, 0.1], [0.24, 0.34], [0.3, 0.56], [0.5, 0.72]], 14, r => paint([0.86, 0.5, 0.62], r === 1 ? 0.2 : 0), () => none, { bump: (t, r) => 1 + 0.14 * Math.sin(t * 5 + r * 1.4) })
    m.at([0, 0.72, -0.34], 0); scallop(m, 0.98, -1, SHELL, NACRE, 0.5, [-1, 1])
    const lid = m.s.positions.length / 3; m.at(); scallop(m, 0.94, 1, SHELL, [0.62, 0.7, 0.86], 0.45, [-1, 1])
    // The upper half stands up behind.
    for (let v = lid; v < m.s.positions.length / 3; v++) { const turn = (l: number[], b: Vec3) => { const y = l[v * 3 + 1]!, z = l[v * 3 + 2]!, a = 1.32; l[v * 3 + 1] = y * Math.cos(a) + z * Math.sin(a) + b[1]; l[v * 3 + 2] = -y * Math.sin(a) + z * Math.cos(a) + b[2] }; turn(m.s.positions, [0, 0.76, -0.4]); turn(m.s.normals, [0, 0, 0]) }
    for (const [x, z, h, a, c] of [[-0.78, -0.1, 0.5, -0.3, TEAL], [-0.66, -0.34, 0.8, -0.2, VIOLET], [0.72, -0.24, 0.72, 0.24, TEAL], [0.84, 0.02, 0.42, 0.34, VIOLET], [0.6, -0.42, 0.95, 0.1, NACRE]] as const) m.at([x * 0.72, 0.5, z], 0, a).lathe([[0.05, 0], [0.075, h * 0.7], [0.002, h]], 6, r => paint(c, 0.45 + r * 0.25), () => [-1, 1])
    m.at([0, 0.79, 0.16]).ball([0, 0, 0], [0.085, 0.085, 0.085], 12, 8, () => paint(NACRE, 0.75), () => none)
  } else if (id === 'clam') {
    m.at([0, 0.34, -0.7]); scallop(m, 1.5, -1, [0.42, 0.52, 0.56], [0.34, 0.8, 0.84], 1, [4, 1])
    m.at([0, 0.44, 0.1]).ball([0, 0, 0], [0.2, 0.2, 0.2], 16, 10, () => paint(NACRE, 0.95), () => [4, 1])
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.2; m.at([Math.sin(a) * 1.12, 0.36, -0.7 + Math.cos(a) * 1.16]).ball([0, 0, 0], [0.16, 0.08, 0.12], 8, 5, () => paint(i % 2 ? VIOLET : TEAL, 0.8), () => [4, 1]) }
  } else if (id === 'clam-lid') scallop(m, 1.48, 1, [0.46, 0.56, 0.6], [0.4, 0.62, 0.86], 0.8, [4, 1])
  else if (id === 'conch') {
    m.lathe([[0.42, 0], [0.4, 0.12], [0.28, 0.2], [0.26, 0.86], [0.38, 0.95], [0.38, 1.02], [0.02, 1.02]], 14, r => stone(r > 3 ? 1.05 : 0.9), () => none)
  } else if (id === 'conch-shell') {
    const path = Array.from({ length: 34 }, (_, i) => { const t = i / 33, a = t * TAU * 3.1, r = 0.13 * t ** 1.3; return [-0.22 + t * 0.3, 0.16 + Math.cos(a) * r, Math.sin(a) * r] as Vec3 })
    m.at().tube(path, t => 0.012 + 0.1 * t ** 1.4, 9, t => { const band = Math.sin(t * 40) > 0.2; return paint(band ? [0.98, 0.72, 0.62] : [0.96, 0.9, 0.8], t > 0.96 ? 0.6 : band ? 0.16 : 0) }, () => [9, 1], false)
  } else if (id === 'chimes') {
    m.lathe([[0.8, 0], [0.66, 0.16], [0.3, 0.26], [0.02, 0.28]], 14, () => paint([0.7, 0.42, 0.62]), () => none, { bump: (t, r) => 1 + 0.12 * Math.sin(t * 4 + r) })
    chimes().forEach(({ at, tall, note, radius }, i) => { m.at(at, i, 0.05).lathe([[radius * 0.9, 0], [radius, tall * 0.1], [radius, tall], [radius * 0.7, tall + 0.02]], 6, r => paint(i % 2 ? VIOLET : TEAL, 0.3 + r * 0.16), () => [note, 1]).lathe([[radius * 0.7, tall + 0.02], [radius * 0.64, tall * 0.5]], 6, () => paint(NACRE, 0.7), () => [note, 1], { inward: true }) })
  } else if (id === 'bell') {
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) m.at([s * 1.5 + (k % 2 ? 0.03 : -0.02), k * 0.56, 0], (k % 2 ? 1 : -1) * 0.05).block([0.52 - k * 0.02, 0.6, 0.56 - k * 0.02], [0, 0.3, 0], n => stone(n[1] > 0 ? 1.05 : 0.88))
    for (let k = 0; k < 5; k++) { const a = -1.25 + k * 0.5; m.at([Math.sin(a) * 1.5, 2.1 + Math.cos(a) * 0.72, 0], 0, a).block([0.8, 0.4, 0.52], [0, 0, 0], n => stone(n[1] > 0 ? 1.08 : 0.86 + (k % 2) * 0.1)) }
  } else if (id === 'bell-swing') {
    m.lathe([[0.56, -1.0], [0.52, -0.96], [0.43, -0.76], [0.35, -0.42], [0.28, -0.2], [0.1, -0.1], [0.06, 0]], 20, r => paint([BRONZE[0] * (0.9 + r * 0.04), BRONZE[1] * (0.9 + r * 0.04), BRONZE[2]], r === 2 ? 0.25 : 0), () => [2, 1]).lathe([[0.55, -1], [0.42, -0.74], [0.33, -0.42], [0.02, -0.2]], 20, () => paint([0.2, 0.26, 0.22]), () => none, { inward: true }).ball([0, -0.98, 0], [0.09, 0.11, 0.09], 8, 6, () => paint(GOLD, 0.2), () => none)
  } else if (id === 'lantern') {
    m.ball([0, 0.02, 0], [0.115, 0.115, 0.115], 14, 9, () => paint([1, 0.94, 0.82], 1), () => none)
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; m.tube(Array.from({ length: 6 }, (_, k) => { const u = (k / 5 - 0.5) * 2.7; return [Math.sin(a + k * 0.12) * 0.16 * Math.cos(u), 0.02 + 0.18 * Math.sin(u), Math.cos(a + k * 0.12) * 0.16 * Math.cos(u)] as Vec3 }), () => 0.011, 5, () => paint([0.95, 0.5, 0.56], 0.12), () => none, false) }
    m.tube(Array.from({ length: 9 }, (_, k) => { const u = k / 8 * Math.PI; return [Math.cos(u) * 0.085, 0.19 + Math.sin(u) * 0.12, 0] as Vec3 }), () => 0.012, 5, () => paint(GOLD, 0.1), () => none)
  } else {
    // A seat: half a shell, lined with something soft that glows a little when somebody means to sit in it.
    m.at([0, 0.32, 0.34], Math.PI); scallop(m, 0.96, -1, [0.62, 0.5, 0.78], [0.86, 0.9, 0.94], 0.55, [-1, 1]); m.at([0, 0.3, -0.2]).ball([0, 0, 0], [0.42, 0.1, 0.36], 14, 6, () => paint([0.36, 0.66, 0.78], 0.12), () => none)
  }
  return faced(m.s)
}
/** Where the parts of the finished pieces are, as they were modelled, and how much larger they stand here: the plain shapes keep to it. */
export const CORAL = { scale: 1.7, tubes: [[0.277, 0.127, -0.134, 0.622], [0.422, 0.108, 0.153, 0.52], [-0.261, 0.15, -0.13, 0.516], [0.008, 0.142, -0.265, 0.426], [-0.41, 0.131, 0.166, 0.385]] as const }
export const BELL = { scale: 1.4, /** What it hangs from, over the ground, as it stands. */ hangs: 2.05 }
export const CLAM = { scale: 1.9, /** How far its lid comes down, in radians. */ shut: 0.6 }
/** The five tubes of the singing coral: a pentatonic run, so that nobody can play a wrong note on them. */
export function chimes(): { at: Vec3; tall: number; note: number; radius: number }[] {
  return CORAL.tubes.map(([x, y, z, tall], i) => ({ at: [x * CORAL.scale, y * CORAL.scale, z * CORAL.scale] as Vec3, tall: tall * CORAL.scale, note: [0, 2, 4, 7, 9][i]!, radius: 0.12 }))
}
