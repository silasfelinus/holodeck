// What can be bumped into, landed on and hit in the city: boxes in a grid, so a
// flying visitor and a dozen fireballs only ever ask about what is near them.
import { CITY } from './plan.ts'
import type { Solid, Vec3 } from './plan.ts'

const CELL = 12
export type Hit = { at: number; point: Vec3; normal: Vec3; solid?: Solid }

export class Solids {
  private readonly cells = new Map<number, Solid[]>()
  constructor(solids: readonly Solid[]) {
    for (const solid of solids) this.add(solid)
  }
  /** Something new in the way: a raised stone. Its footprint stays as it is; its height may change. */
  add(solid: Solid) { this.each(solid.min[0], solid.min[2], solid.max[0], solid.max[2], key => { const list = this.cells.get(key); if (list) list.push(solid); else this.cells.set(key, [solid]) }) }
  /** Something gone: a burnt poster, a stone sunk back. */
  remove(solid: Solid) { this.each(solid.min[0], solid.min[2], solid.max[0], solid.max[2], key => { const list = this.cells.get(key), i = list?.indexOf(solid) ?? -1; if (i >= 0) list!.splice(i, 1) }) }
  private each(x0: number, z0: number, x1: number, z1: number, visit: (key: number) => void) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let k = Math.floor(z0 / CELL); k <= Math.floor(z1 / CELL); k++) visit(i * 4096 + k)
  }
  near(x0: number, z0: number, x1: number, z1: number): Set<Solid> {
    const found = new Set<Solid>()
    this.each(x0, z0, x1, z1, key => { for (const solid of this.cells.get(key) ?? []) found.add(solid) })
    return found
  }
  /** Whether a ball of this size fits here. */
  free([x, y, z]: Vec3, radius: number, passes: (solid: Solid) => boolean = () => false): boolean {
    for (const s of this.near(x - radius, z - radius, x + radius, z + radius)) {
      if (passes(s)) continue
      const dx = Math.max(s.min[0] - x, 0, x - s.max[0]), dy = Math.max(s.min[1] - y, 0, y - s.max[1]), dz = Math.max(s.min[2] - z, 0, z - s.max[2])
      if (dx * dx + dy * dy + dz * dz < radius * radius) return false
    }
    return true
  }
  /** The highest thing to stand on at or under these feet; the street is at 0. */
  under(x: number, z: number, feet: number, reach = 0.3, step = 0.36): number {
    let top = 0
    for (const s of this.near(x - reach, z - reach, x + reach, z + reach)) if (x > s.min[0] - reach && x < s.max[0] + reach && z > s.min[2] - reach && z < s.max[2] + reach && s.max[1] <= feet + step && s.max[1] > top) top = s.max[1]
    return top
  }
  /**
   * Moves an upright visitor, `tall` from feet to eyes, and slides them along
   * whatever is in the way. Eyes in, eyes out. A step longer than their own
   * width is taken in shorter ones, so nobody goes through a wall by being fast.
   */
  slide(eyes: Vec3, step: Vec3, tall: number, radius = 0.42, passes: (solid: Solid) => boolean = () => false): Vec3 {
    const long = Math.hypot(...step), cuts = Math.max(1, Math.ceil(long / (radius * 0.9)))
    let [x, y, z] = eyes
    for (let i = 0; i < cuts; i++) {
      x += step[0] / cuts; y += step[1] / cuts; z += step[2] / cuts
      for (let round = 0; round < 3; round++) {
        let moved = false
        const feet = y - tall, head = y + 0.18
        for (const s of this.near(x - radius, z - radius, x + radius, z + radius)) {
          if (x + radius <= s.min[0] || x - radius >= s.max[0] || z + radius <= s.min[2] || z - radius >= s.max[2] || head <= s.min[1] || feet >= s.max[1] || passes(s)) continue
          // The shortest way out of the box; up on top of it if that is nearly where the feet are.
          const outs: [number, number][] = [[s.min[0] - radius - x, 0], [s.max[0] + radius - x, 0], [s.min[1] - head, 1], [s.max[1] - feet, 1], [s.min[2] - radius - z, 2], [s.max[2] + radius - z, 2]]
          const [by, axis] = outs.reduce((a, b) => Math.abs(b[0]) < Math.abs(a[0]) ? b : a)
          if (axis === 0) x += by; else if (axis === 1) y += by; else z += by
          moved = true
        }
        if (!moved) break
      }
    }
    // The edge of the city and the top of its sky.
    const out = Math.hypot(x, z)
    if (out > CITY.edge) { x *= CITY.edge / out; z *= CITY.edge / out }
    return [x, Math.min(CITY.ceiling, Math.max(tall, y)), z]
  }
  /** The first thing on the way from here to there, or the street. */
  trace(from: Vec3, to: Vec3, radius = 0): Hit | null {
    let best: Hit | null = null
    const way: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
    const take = (at: number, normal: Vec3, solid?: Solid) => { if (at >= 0 && at <= 1 && (!best || at < best.at)) best = { at, normal, ...(solid ? { solid } : {}), point: [from[0] + way[0] * at, from[1] + way[1] * at, from[2] + way[2] * at] } }
    if (way[1] < 0) take((radius - from[1]) / way[1], [0, 1, 0])
    for (const s of this.near(Math.min(from[0], to[0]) - radius, Math.min(from[2], to[2]) - radius, Math.max(from[0], to[0]) + radius, Math.max(from[2], to[2]) + radius)) {
      let enter = -Infinity, leave = Infinity, axis = 0
      for (let i = 0; i < 3; i++) {
        const low = s.min[i]! - radius, high = s.max[i]! + radius
        if (Math.abs(way[i]!) < 1e-9) { if (from[i]! < low || from[i]! > high) { leave = -Infinity; break } continue }
        const a = (low - from[i]!) / way[i]!, b = (high - from[i]!) / way[i]!
        if (Math.min(a, b) > enter) { enter = Math.min(a, b); axis = i }
        leave = Math.min(leave, Math.max(a, b))
      }
      if (enter <= leave && leave >= 0) { const normal: Vec3 = [0, 0, 0]; normal[axis] = way[axis]! > 0 ? -1 : 1; take(Math.max(0, enter), normal, s) }
    }
    return best
  }
}
