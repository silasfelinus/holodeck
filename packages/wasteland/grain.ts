// Dead grain, higher than most heads, on both sides of the road in and out over the
// plain. It stops nobody and hides nearly everything. The same metres as the plan.
import { packLight } from '../superfamous/shape.ts'
import { Evening, SKYLIGHT, SUN, SUNLIGHT, lose } from './cast.ts'
import type { Lamp } from './cast.ts'
import { GULCH } from './gulch.ts'
import { RANGE } from './range.ts'

/** Where it has been trodden down, or never grew: x, z and how wide. */
const CLEAR: readonly (readonly [number, number, number])[] = [[0, -45, 4.4], [-7, -32, 4], [3.6, -36.2, 2.4], [6.2, -35.6, 3.9], [17, -40, 2.8], [28, -44, 2.6], [40, -34, 3.4], [-24, -38, 10.6], [-12.5, -20.5, 4.6], [14.6, -19.5, 7.4], [-13.4, -42, 2.4], [-37, -9, 5]]
const PATHS: readonly (readonly [number, number, number, number])[] = [[-23, -14.5, 22, 60], [-13, -22.8, 12, -18.2], [-46, -3.6, -20, 5.4], [-50, -17, -44, 19], [RANGE.keep[0], RANGE.keep[1] - 1, RANGE.keep[2] + 1, RANGE.keep[3] + 1], [GULCH.keep[0], GULCH.keep[1] - 1, GULCH.keep[2] + 2, GULCH.keep[3] + 2], [20, 9, 29, 26], [36, -13, 47, 10], [26, -20, 34, -12], [-32, -15, -20, 46]]
/** How high it stands at a spot, or nought. */
export function tall(x: number, z: number): number {
  const road = 3.7 + 0.7 * Math.sin(z * 0.34) + 0.4 * Math.sin(z * 0.83 + 1)
  if (Math.abs(x) < road || x < -66 || x > 92 || z < -64 || z > 64) return 0
  if (CLEAR.some(([a, c, r]) => (x - a) ** 2 + (z - c) ** 2 < r * r) || PATHS.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) return 0
  const near = z < -12 && Math.abs(x) < 24, patch = Math.sin(x * 0.13 + 1.7) + Math.sin(z * 0.11 + x * 0.05) + Math.sin(x * 0.31 - z * 0.23)
  return near ? 2.75 : patch > 0.35 ? 1.9 : 0
}
export type Grain = { positions: number[]; lights: number[]; sway: number[]; indices: number[] }
/** In squares, so that what is behind somebody is not drawn. */
export function grain(lamps: readonly Lamp[], cell = 22): Grain[] {
  const light = new Evening(lamps), squares = new Map<string, Grain>()
  let n = 0
  for (let z = -63; z < 64;) {
    for (let x = -65; x < 91;) {
      const near = z < -12 && Math.abs(x) < 24, step = near ? 0.84 : 1.9, a = x + (lose(n * 3.1) - 0.5) * step, c = z + (lose(n * 5.7 + 2) - 0.5) * step, high = tall(a, c); n++; x += step
      if (!high) continue
      const key = Math.floor(a / cell) + ',' + Math.floor(c / cell), g = squares.get(key) ?? squares.set(key, { positions: [], lights: [], sway: [], indices: [] }).get(key)!
      const lit = light.at([a, high * 0.8, c], [0, 1, 0]).map((v, k) => packLight(Math.max(0, v - SKYLIGHT[k]! - SUNLIGHT[k]! * SUN[1] * 0.8)))
      for (let i = 0; i < 4; i++) {
        const own = lose(n * 1.7 + i * 9.1), turn = own * 6.283, off = 0.06 + 0.4 * lose(n + i * 4.3), px = a + Math.sin(turn * 3) * off, pz = c + Math.cos(turn * 3) * off, h = high * (0.72 + 0.42 * lose(n * 2.3 + i)), w = 0.022 + 0.03 * own, lean = 0.12 + 0.5 * lose(n * 0.7 + i * 2), dx = Math.sin(turn), dz = Math.cos(turn), base = g.positions.length / 3
        // Up, over, and down again at the tip, the way a leaf of corn goes.
        for (const [up, out, wide] of [[0, 0, 0.5], [0.62, 0.25, 1], [0.95, 0.8, 0]] as const) for (const s of wide ? [-1, 1] : [0]) { g.positions.push(px + dx * out * lean * h + dz * s * w * wide, h * up, pz + dz * out * lean * h - dx * s * w * wide); g.lights.push(lit[0]!, lit[1]!, lit[2]!, 1); g.sway.push(up, own) }
        g.indices.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4)
      }
    }
    z += z < -12 ? 0.84 : 1.9
  }
  return [...squares.values()]
}
