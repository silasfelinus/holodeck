// What a costume is, and how one is cut (Conductor resonance-worlds t-015). A world
// gives each sister an Outfit: colours and a pattern for the suit she already wears,
// gloves, and pieces of its own, cut to her measurements by a Tailor. All of what is
// added is one mesh and one draw. Nothing is a model file: see docs/costumes.md.
import type { CompanionSlug } from '../scene-protocol/companion-appearance.ts'
import { unit } from './body.ts'
import type { Body, Mat, Vec3 } from './body.ts'
import { Cloth } from './cloth.ts'
import type { Medium } from './cloth.ts'
import type { Pattern } from './pattern.ts'

/** What a piece may ride on. Each is a bone, but for her belt, which goes with four at once as the suit's own does. */
export const SEATS = ['Belt', 'Spine', 'neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'] as const
export type Seat = typeof SEATS[number]
/** How much each bone has to say about a seat. */
export const RIDES = SEATS.map(seat => seat === 'Belt' ? [['Hips', 0.5], ['Spine02', 0.16], ['LeftUpLeg', 0.17], ['RightUpLeg', 0.17]] as const : [[seat, 1]] as const) as readonly (readonly (readonly [bone: string, share: number])[])[]
/** Colour, and how much of it is its own light: 0 to 1 each. */
export type Paint = readonly [r: number, g: number, b: number, glow: number]
/** A piece as any world's own modeller makes one. `own`: how solid it is, 0 to 1, and how far along something it is, which its light runs down. */
export type PieceShape = { positions: ArrayLike<number>; normals: ArrayLike<number>; colors: ArrayLike<number>; own: ArrayLike<number>; indices: ArrayLike<number> }

export type Outfit = {
  /** In a few words, for whoever looks after it. */
  name: string
  /** Her suit, and its trim or her boots, in place of the colours she has saved. */
  suit: string; trim: string
  /** Drawn on the suit's cloth, and only there. */
  pattern?: Pattern
  /** Gloves over her own skin, `up` how far up her upper arm they come, 0 the shoulder and 1 the elbow. */
  gloves?: { color: string; up: number }
  medium: Medium
  cut(tailor: Tailor): void
}
export type Costume = Readonly<Record<CompanionSlug, Outfit>>

/** At most, for one sister: a costume may not cost a headset more than another of her wigs. */
export const COSTUME_BUDGET = { draws: 1, triangles: 6000, points: 420 }

export type DrapeCut = {
  seat: Seat
  columns: number; rows: number
  /** Round her, with no edge. */
  closed?: boolean
  /** Where each point is as she stands in her file; the first row is sewn on. */
  at(column: number, row: number): Vec3
  /** How strongly each row keeps its shape: times a second it goes most of the way back. */
  hold(row: number): number
  paint(column: number, row: number): Paint
  solid?(column: number, row: number): number
}
export type StrandCut = {
  /** A point of a drape that it hangs from, or a place on a bone. */
  from: number | { seat: Seat; at: Vec3 }
  seat: Seat
  /** The rest of it, from the top down. */
  points: readonly Vec3[]
  hold: number
  /** Metres across, along it from 0 to 1. */
  wide(t: number): number
  paint(t: number): Paint
  solid?(t: number): number
}
type Drape = { first: number; points: number; columns: number; rows: number; closed: boolean }
type Strand = { first: number; ids: number[]; wide: number[] }

/** Cuts and sews: an outfit's `cut` calls it, `finish` hands over the result. */
export class Tailor {
  readonly body: Body
  readonly cloth: Cloth
  private readonly loose = { positions: [] as number[], colors: [] as number[], own: [] as number[] }
  private readonly fixed = { positions: [] as number[], normals: [] as number[], colors: [] as number[], own: [] as number[] }
  private readonly looseFaces: { ids: number[]; solid: boolean }[] = []
  private readonly fixedFaces: { ids: number[]; solid: boolean }[] = []
  private readonly drapes: Drape[] = []
  private readonly strands: Strand[] = []
  constructor(body: Body, medium: Medium) { this.body = body; this.cloth = new Cloth(body, medium) }

  /** A piece that rides on one bone, modelled where she stands in her file. */
  wear(seat: Seat, s: PieceShape) {
    const { fixed } = this, first = fixed.positions.length / 3, slot = SEATS.indexOf(seat)
    for (let i = 0; i < s.positions.length; i++) { fixed.positions.push(s.positions[i]!); fixed.normals.push(s.normals[i]!) }
    for (let i = 0; i < s.colors.length; i++) fixed.colors.push(s.colors[i]!)
    for (let i = 0; i < s.own.length; i += 2) fixed.own.push(slot, s.own[i]!, s.own[i + 1]!)
    for (let i = 0; i < s.indices.length; i += 3) { const ids = [0, 1, 2].map(k => s.indices[i + k]!); this.fixedFaces.push({ ids: ids.map(v => v + first), solid: ids.every(v => s.own[v * 2]! >= 1) }) }
  }
  private hang(at: Vec3, paint: Paint, solid: number, along: number) { const { loose } = this; loose.positions.push(...at); loose.colors.push(...paint); loose.own.push(-1, solid, along); return loose.positions.length / 3 - 1 }
  /** A sheet of cloth. The answer is the number of the point at a column and a row, for strands to hang from. */
  drape(cut: DrapeCut): (column: number, row: number) => number {
    const { cloth } = this, { columns, rows, closed = false } = cut, seat = SEATS.indexOf(cut.seat), points = cloth.size, first = this.loose.positions.length / 3
    const id = (c: number, r: number) => points + r * columns + (c + columns) % columns
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) { const at = cut.at(c, r); cloth.point(at, seat, r ? cut.hold(r) : Infinity); this.hang(at, cut.paint(c, r), cut.solid?.(c, r) ?? 1, r / (rows - 1)) }
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
      if (r) cloth.link(id(c, r - 1), id(c, r))
      if (r && (closed || c < columns - 1)) { cloth.link(id(c, r), id(c + 1, r)); cloth.link(id(c, r - 1), id(c + 1, r)); cloth.link(id(c + 1, r - 1), id(c, r)) }
      if (r < rows - 1 && (closed || c < columns - 1)) {
        const v = (a: number, b: number) => first + b * columns + a % columns, corners = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]] as const
        for (const three of [[0, 1, 2], [0, 2, 3]]) this.looseFaces.push({ ids: three.map(k => v(...corners[k]!)), solid: three.every(k => (cut.solid?.(corners[k]![0] % columns, corners[k]![1]) ?? 1) >= 1) })
      }
    }
    this.drapes.push({ first, points, columns, rows, closed })
    return id
  }
  /** A ribbon, a tentacle, a string of beads: a line of points, drawn as a strip that faces outward. */
  strand(cut: StrandCut) {
    const { cloth } = this, seat = SEATS.indexOf(cut.seat), n = cut.points.length, first = this.loose.positions.length / 3
    const top = typeof cut.from === 'number' ? cut.from : cloth.point(cut.from.at, SEATS.indexOf(cut.from.seat), Infinity)
    const ids = [top, ...cut.points.map(p => cloth.point(p, seat, cut.hold))]
    ids.forEach((id, i) => { const t = i / n; if (i) cloth.link(ids[i - 1]!, id); for (let k = 0; k < 2; k++) this.hang([0, 0, 0], cut.paint(t), cut.solid?.(t) ?? 1, t) })
    const solid = !cut.solid || ids.every((_, i) => cut.solid!(i / n) >= 1)
    for (let i = 0; i < n; i++) { const a = first + i * 2; this.looseFaces.push({ ids: [a, a + 1, a + 3], solid }, { ids: [a, a + 3, a + 2], solid }) }
    this.strands.push({ first, ids, wide: ids.map((_, i) => cut.wide(i / n)) })
  }
  finish(): Garment {
    const { loose, fixed, looseFaces, fixedFaces, drapes, strands, cloth } = this, moving = loose.positions.length / 3, faces = [...looseFaces, ...fixedFaces.map(f => ({ ids: f.ids.map(i => i + moving), solid: f.solid }))]
    return new Garment(cloth, drapes, strands, {
      positions: Float32Array.from([...loose.positions, ...fixed.positions]), normals: Float32Array.from([...loose.positions.map((_, i) => i % 3 === 1 ? 1 : 0), ...fixed.normals]),
      colors: Float32Array.from([...loose.colors, ...fixed.colors]), own: Float32Array.from([...loose.own, ...fixed.own]),
      // What can be seen through comes after everything solid.
      indices: [...faces.filter(f => f.solid), ...faces.filter(f => !f.solid)].flatMap(f => f.ids),
    }, moving)
  }
}

export type GarmentMesh = {
  positions: Float32Array; normals: Float32Array; colors: Float32Array
  /** Which of SEATS it rides on (-1 for what hangs), how solid it is, and how far along it is. */
  own: Float32Array
  indices: number[]
}
/** What a tailor hands over: one mesh, whose first `moving` points are cloth. */
export class Garment {
  readonly cloth: Cloth
  readonly mesh: GarmentMesh
  readonly moving: number
  private readonly drapes: readonly Drape[]
  private readonly strands: readonly Strand[]
  constructor(cloth: Cloth, drapes: readonly Drape[], strands: readonly Strand[], mesh: GarmentMesh, moving: number) { this.cloth = cloth; this.drapes = drapes; this.strands = strands; this.mesh = mesh; this.moving = moving }
  /** Puts the cloth where it is now into the mesh. `into` brings the world to the space the mesh is drawn in, `middle` is the middle of her there. */
  lay(into: Mat, middle: Readonly<Vec3>) {
    const { positions: p, normals: n } = this.mesh, w = this.cloth.now
    const put = (v: number, id: number) => { const x = w[id * 3]!, y = w[id * 3 + 1]!, z = w[id * 3 + 2]!; p[v * 3] = into[0]! * x + into[4]! * y + into[8]! * z + into[12]!; p[v * 3 + 1] = into[1]! * x + into[5]! * y + into[9]! * z + into[13]!; p[v * 3 + 2] = into[2]! * x + into[6]! * y + into[10]! * z + into[14]! }
    for (const { first, points, columns, rows, closed } of this.drapes) {
      for (let i = 0; i < columns * rows; i++) put(first + i, points + i)
      for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
        const v = first + r * columns, a = v + (closed ? (c + columns - 1) % columns : Math.max(0, c - 1)), b = v + (closed ? (c + 1) % columns : Math.min(columns - 1, c + 1)), d = first + Math.max(0, r - 1) * columns + c, e = first + Math.min(rows - 1, r + 1) * columns + c, at = (v + c) * 3
        const ux = p[b * 3]! - p[a * 3]!, uy = p[b * 3 + 1]! - p[a * 3 + 1]!, uz = p[b * 3 + 2]! - p[a * 3 + 2]!, vx = p[e * 3]! - p[d * 3]!, vy = p[e * 3 + 1]! - p[d * 3 + 1]!, vz = p[e * 3 + 2]! - p[d * 3 + 2]!
        let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const out = x * (p[at]! - middle[0]) + z * (p[at + 2]! - middle[2]) < 0 ? -1 : 1, l = out / (Math.hypot(x, y, z) || 1)
        n[at] = x * l; n[at + 1] = y * l; n[at + 2] = z * l
      }
    }
    for (const { first, ids, wide } of this.strands) ids.forEach((id, i) => {
      const v = first + i * 2; put(v, id); put(v + 1, id)
      const a = ids[Math.max(0, i - 1)]! * 3, b = ids[Math.min(ids.length - 1, i + 1)]! * 3, dx = w[b]! - w[a]!, dy = w[b + 1]! - w[a + 1]!, dz = w[b + 2]! - w[a + 2]!
      const x = into[0]! * dx + into[4]! * dy + into[8]! * dz, y = into[1]! * dx + into[5]! * dy + into[9]! * dz, z = into[2]! * dx + into[6]! * dy + into[10]! * dz
      const away = unit([p[v * 3]! - middle[0], 0, p[v * 3 + 2]! - middle[2]]), side = unit([y * away[2] - z * away[1], z * away[0] - x * away[2], x * away[1] - y * away[0]]), half = wide[i]! / 2
      for (let k = 0; k < 3; k++) { const at = p[v * 3 + k]!; p[v * 3 + k] = at - side[k]! * half; p[(v + 1) * 3 + k] = at + side[k]! * half; n[v * 3 + k] = n[(v + 1) * 3 + k] = away[k]! }
    })
  }
}
export function tailored(outfit: Outfit, body: Body): Garment { const tailor = new Tailor(body, outfit.medium); outfit.cut(tailor); return tailor.finish() }
