// A slope of loose stuff: a haystack, later a hill of ducks. Its face leans back from
// the clear floor to as high as arms go, and is covered in columns a few layers
// deep. Take something out of a column and what lay on it settles down one, so
// digging looks like digging and nothing is ever left hanging in the air.
import type { SpawnZone, Vec3 } from './contract.ts'
import { armsLength, band, comfortable, ringPoint } from './space.ts'
import type { PlaySpace } from './space.ts'

export type HeapCell = { at: Vec3; /** Straight out of the slope. */ out: Vec3; bearing: number }
/** Metres between two layers, and how far under the slope's own face the lowest lies, unless the zone says otherwise. */
export const LAYER = { step: 0.066, under: 0.045 }
/** However little of arm's height a zone asks for, it gets this much: a small person's reach is little enough. */
const LEAST = 1.2
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

export class Heap {
  readonly cells: HeapCell[] = []
  readonly layers: number
  readonly span: readonly [number, number]
  readonly top: number
  private readonly step: number; private readonly under: number; private readonly cushion: number
  private readonly space: PlaySpace
  constructor(zone: Extract<SpawnZone, { kind: 'heap' }>, space: PlaySpace) {
    this.space = space
    this.span = space.stance === 'walk' ? zone.bearing : zone.still ?? zone.bearing
    this.layers = zone.layers; this.step = zone.step ?? LAYER.step; this.under = zone.under ?? LAYER.under; this.cushion = zone.cushion ?? 0
    const { low, high } = band(space)
    this.top = Math.min(high, Math.max(high * (zone.top ?? 1), LEAST))
    const mid = (this.span[0] + this.span[1]) / 2, half = (this.span[1] - this.span[0]) / 2
    let y = low, row = 0
    while (y <= this.top) {
      // Round the slope at this height, a cell's width at a time.
      let bearing = this.span[0] + (row % 2 ? 0.5 : 0) * this.turn(mid, y, zone.cell)
      while (bearing <= this.span[1]) {
        if (y <= this.tall(bearing)) {
          this.cells.push({ at: this.point(bearing, y), out: this.normal(bearing, y), bearing })
          // A column any part of which would be out of comfortable reach is no column.
          const cell = this.cells.length - 1
          const first = this.spot(cell, 0), last = this.spot(cell, zone.layers - 1)
          if (!comfortable(space, first) || !comfortable(space, last) || (space.stance === 'walk' && armsLength(space, last[0], last[2]) < 0.02)) this.cells.pop()
        }
        bearing += Math.max(1, this.turn(bearing, y, zone.cell))
      }
      const here = this.point(mid - half * 0.2, y)
      let step = 0.02
      while (step < 0.4) { const next = this.point(mid - half * 0.2, y + step); if (Math.hypot(next[0] - here[0], next[1] - here[1], next[2] - here[2]) >= zone.cell * 0.87) break; step += 0.01 }
      y += step; row++
    }
  }
  /** How high anything lies on it at this bearing: it comes down at the ends. */
  tall(bearing: number) { return this.top * (1 - 0.5 * this.edge(bearing)) }
  /** 0 in the middle of the slope, 1 at either end, where it comes round and down. */
  private edge(bearing: number) {
    const mid = (this.span[0] + this.span[1]) / 2, half = (this.span[1] - this.span[0]) / 2
    return smooth(0.72, 1.06, Math.abs(bearing - mid) / half)
  }
  private turn(bearing: number, y: number, metres: number) {
    const a = this.point(bearing, y), b = this.point(bearing + 2, y)
    return 2 * metres / Math.max(0.005, Math.hypot(a[0] - b[0], a[2] - b[2]))
  }
  /** The face of the slope at this bearing and height. Above arm's reach it goes on back, for whatever is drawn there. */
  point(bearing: number, y: number): Vec3 {
    const t = Math.max(0, y / this.top), lump = 0.035 * Math.sin(bearing * 0.11 + y * 2.3) + 0.025 * Math.sin(bearing * 0.19 - y * 4.1 + 1)
    let share = 0.36 + 0.52 * (t <= 1 ? t ** 1.35 : 1 + (t - 1) * 1.6) + lump
    share += (1.02 - Math.min(share, 1.02)) * 0.8 * this.edge(bearing)
    const [x, z] = ringPoint(this.space, bearing, share)
    return [x, y, z]
  }
  normal(bearing: number, y: number): Vec3 {
    const a = this.point(bearing - 1.5, y), b = this.point(bearing + 1.5, y), low = Math.max(0, y - 0.03), c = this.point(bearing, low), d = this.point(bearing, y + 0.03)
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]] as const
    const n: Vec3 = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]], long = Math.hypot(...n) || 1
    // Out of the slope is toward the player.
    const sign = n[0] * d[0] + n[2] * d[2] > 0 ? -1 : 1
    return [n[0] / long * sign, n[1] / long * sign, n[2] / long * sign]
  }
  /** Where the middle of whatever lies `layer` deep from the bottom of a column is. */
  spot(cell: number, layer: number): Vec3 {
    const { at, out } = this.cells[cell]!, k = layer * this.step - this.under
    return [at[0] + out[0] * k, at[1] + out[1] * k, at[2] + out[2] * k]
  }
  /** Which way a point lies, in the slope's own degrees: one behind the player goes on past 180. */
  private toward(x: number, z: number) { const bearing = Math.atan2(x, z) * 180 / Math.PI; return bearing < this.span[0] - 40 ? bearing + 360 : bearing }
  /** The same, but never off the end of the slope. */
  bearingAt(x: number, z: number) { return Math.max(this.span[0], Math.min(this.span[1], this.toward(x, z))) }
  /** Metres a point is inside the slope: above zero is under its face. */
  depth([x, y, z]: Vec3): number {
    if (y > this.top * 2.2) return -1
    const bearing = this.toward(x, z)
    if (bearing < this.span[0] - 6 || bearing > this.span[1] + 6) return -1
    const [fx, , fz] = this.point(Math.max(this.span[0], Math.min(this.span[1], bearing)), Math.max(0, y))
    return Math.hypot(x, z) - Math.hypot(fx, fz) + this.cushion
  }
}
