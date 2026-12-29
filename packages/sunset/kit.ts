// The modeller of the beach: the ocean's (packages/abyssal/shapes.ts), with two more numbers for
// every point. For what stands still they are how far it sways and when; for what dances (rig.ts),
// which of its bones carries it, where 3.25 is a quarter of the way from the third to the fourth.
import { Maker, faced, shape } from '../abyssal/shapes.ts'
import type { Shape } from '../abyssal/shapes.ts'
import { cross, unit } from '../space-couch/sculpt.ts'
import type { Vec3 } from './plan.ts'

export type Paint = readonly [number, number, number, number]
export type Own = readonly [number, number]
export type Kitted = Shape & { more: number[] }
export const TAU = Math.PI * 2
/** Whose light a glowing point has (sunsetShaders.ts): 0 to 11 a note's, 12 to 23 a surfboard's, and these. From `graph` on it is lit from the foot up: twelve notes, then four bands. */
export const LIT = { none: -1, board: 12, drum: 24, always: 28, neon: 29, bass: 30, snare: 31, fire: 32, beacon: 33, lamps: 34, bingo: 35, cabana: 36, tube: 41, torch: 42, dial: 43, wonder: 44, hat: 45, graph: 60, bands: 72 } as const
export const NONE: Own = [LIT.none, 0], ALWAYS: Own = [LIT.always, 0]
export const paint = (c: Vec3, glow = 0, k = 1): Paint => [c[0] * k, c[1] * k, c[2] * k, glow]
export const blend = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const TONES = {
  teal: [0.07, 0.62, 0.66], hot: [1, 0.24, 0.48], sunny: [1, 0.78, 0.18], cream: [1, 0.93, 0.80], mint: [0.50, 0.96, 0.72], tangerine: [1, 0.47, 0.14], navy: [0.13, 0.15, 0.40], wood: [0.72, 0.45, 0.25], drift: [0.70, 0.60, 0.52], red: [0.93, 0.15, 0.20], chrome: [0.74, 0.82, 0.90],
  dark: [0.12, 0.09, 0.16], sand: [0.98, 0.76, 0.55], stone: [0.33, 0.50, 0.46], slate: [0.24, 0.31, 0.38], moss: [0.42, 0.66, 0.22], plum: [0.46, 0.18, 0.56], toxic: [0.55, 1, 0.25], white: [1, 1, 1], pink: [1, 0.60, 0.72], concrete: [0.70, 0.68, 0.66], bamboo: [0.86, 0.68, 0.34], lilac: [0.72, 0.52, 0.98],
} satisfies Record<string, Vec3>

export class Kit extends Maker {
  readonly more: number[] = []
  /** What the next points get: two numbers, or how to find them from where the point has come to stand and its place along its light. */
  tag: Own | ((at: Vec3, own: Own) => Own) = [0, 0]
  constructor() { super(shape()) }
  override point(p: Vec3, n: Vec3, colour: Paint, own: Own): number {
    const i = super.point(p, n, colour, own), at = this.s.positions
    this.more.push(...(typeof this.tag === 'function' ? this.tag([at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!], own) : this.tag))
    return i
  }
  /** Flat things: a ring of corners, in order, and which way they look. */
  plate(corners: readonly Vec3[], n: Vec3, colour: Paint | ((i: number) => Paint), own: Own | ((i: number) => Own) = NONE) { this.face(...corners.map((p, i) => this.point(p, n, typeof colour === 'function' ? colour(i) : colour, typeof own === 'function' ? own(i) : own))); return this }
  /** A flat outline (x and y) given a thickness along z, with its edge. `inside` paints the two faces. */
  cut(outline: readonly (readonly [number, number])[], from: number, to: number, face: Paint, edge: Paint, own: Own = NONE) {
    const mid = outline.reduce((a, [x, y]) => [a[0] + x / outline.length, a[1] + y / outline.length] as [number, number], [0, 0] as [number, number])
    for (const [z, way] of [[from, -1], [to, 1]] as const) { const m = this.point([mid[0], mid[1], z], [0, 0, way], face, own), ids = outline.map(([x, y]) => this.point([x, y, z], [0, 0, way], face, own)); ids.forEach((id, i) => this.face(m, id, ids[(i + 1) % ids.length]!)) }
    outline.forEach(([x, y], i) => { const [a, b] = outline[(i + 1) % outline.length]!, long = Math.hypot(a - x, b - y) || 1; let n: Vec3 = [(b - y) / long, -(a - x) / long, 0]; if (n[0] * ((x + a) / 2 - mid[0]) + n[1] * ((y + b) / 2 - mid[1]) < 0) n = [-n[0], -n[1], 0]; this.plate([[x, y, from], [a, b, from], [a, b, to], [x, y, to]], n, edge) })
    return this
  }
  /** A rod between two places. */
  rod(a: Vec3, b: Vec3, radius: number, sides: number, colour: Paint, own: Own = NONE, thin = radius) { return this.tube([a, b], t => radius + (thin - radius) * t, sides, () => colour, () => own, true) }
  /** Rounds of a body at any places: each with its middle, its two half-widths, and which way is along. */
  body(rounds: readonly { at: Vec3; wide: number; deep: number }[], sides: number, colour: (row: number, turn: number) => Paint, own: (row: number, turn: number) => Own = () => NONE) {
    const first = this.s.positions.length / 3, n = rounds.length
    rounds.forEach((r, i) => {
      const a = rounds[Math.max(0, i - 1)]!.at, b = rounds[Math.min(n - 1, i + 1)]!.at, way = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), side = unit(cross(Math.abs(way[2]) > 0.95 ? [0, 1, 0] : [0, 0, 1], way)), out = cross(way, side), before = rounds[Math.max(0, i - 1)]!, after = rounds[Math.min(n - 1, i + 1)]!, long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, slope = ((before.wide + before.deep) - (after.wide + after.deep)) / 2 / long
      for (let k = 0; k <= sides; k++) { const t = k / sides * TAU, s = Math.sin(t), c = Math.cos(t), d: Vec3 = [side[0] * s * r.wide + out[0] * c * r.deep, side[1] * s * r.wide + out[1] * c * r.deep, side[2] * s * r.wide + out[2] * c * r.deep], nn = unit([side[0] * s / (r.wide || 1) + out[0] * c / (r.deep || 1), side[1] * s / (r.wide || 1) + out[1] * c / (r.deep || 1), side[2] * s / (r.wide || 1) + out[2] * c / (r.deep || 1)]); this.point([r.at[0] + d[0], r.at[1] + d[1], r.at[2] + d[2]], [nn[0] + way[0] * slope, nn[1] + way[1] * slope, nn[2] + way[2] * slope], colour(i, t), own(i, t)) }
    })
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = first + i * (sides + 1) + k; this.face(a, a + 1, a + sides + 2, a + sides + 1) }
    return this
  }
  done(): Kitted { return Object.assign(faced(this.s), { more: this.more }) }
}
