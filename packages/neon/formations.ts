// What the pixels of Neon Neko form on a drop (Conductor resonance-worlds t-018): drawn as lines,
// and shared out along them, so that thirty pixels and a hundred both read as the same picture.
import type { Vec3 } from './blob.ts'

type Line = readonly (readonly [number, number])[]
const TAU = Math.PI * 2, BOTH = [-1, 1] as const
const round = (x: number, y: number, rx: number, ry: number, from = 0, to = TAU, steps = 18): Line => Array.from({ length: steps + 1 }, (_, i) => { const a = from + (to - from) * i / steps; return [x + Math.sin(a) * rx, y + Math.cos(a) * ry] as const })
/** Each about two units across, from its middle. */
export const PICTURES = {
  cat: [[[-0.78, 0.18], [-0.86, 0.98], [-0.36, 0.62], [0, 0.66], [0.36, 0.62], [0.86, 0.98], [0.78, 0.18], [0.62, -0.42], [0.24, -0.72], [-0.24, -0.72], [-0.62, -0.42], [-0.78, 0.18]], ...BOTH.map(s => round(s * 0.36, 0.1, 0.13, 0.17)), [[-0.12, -0.3], [0, -0.42], [0.12, -0.3]], ...BOTH.flatMap(s => [[[s * 0.86, -0.12], [s * 1.28, -0.02]], [[s * 0.84, -0.3], [s * 1.26, -0.38]]] as Line[])],
  paw: [round(0, -0.34, 0.56, 0.44), ...[[-0.78, 0.26], [-0.28, 0.66], [0.28, 0.66], [0.78, 0.26]].map(([x, y]) => round(x!, y!, 0.19, 0.26))],
  heart: [Array.from({ length: 33 }, (_, i) => { const a = i / 32 * TAU; return [0.98 * Math.sin(a) ** 3, 0.08 + (0.78 * Math.cos(a) - 0.3 * Math.cos(2 * a) - 0.12 * Math.cos(3 * a) - 0.06 * Math.cos(4 * a))] as const })],
  fish: [[[-0.5, 0], [-0.1, 0.4], [0.45, 0.42], [0.95, 0.04], [0.45, -0.36], [-0.1, -0.36], [-0.5, 0], [-1.05, 0.42], [-0.92, 0], [-1.05, -0.42], [-0.5, 0]], round(0.55, 0.1, 0.07, 0.07)],
  crown: [[[-0.9, -0.5], [-1, 0.45], [-0.45, 0.02], [0, 0.75], [0.45, 0.02], [1, 0.45], [0.9, -0.5], [-0.9, -0.5]], ...[[-1, 0.62], [0, 0.93], [1, 0.62]].map(([x, y]) => round(x!, y!, 0.08, 0.08))],
} as const satisfies Record<string, readonly Line[]>
export type Picture = keyof typeof PICTURES
export const PICTURE_NAMES = Object.keys(PICTURES) as Picture[]
const long = (line: Line) => line.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - line[i]![0], p[1] - line[i]![1]), 0)
/** So many places, evenly along all of its lines. */
export function places(name: Picture, many: number): [number, number][] {
  const lines: readonly Line[] = PICTURES[name], whole = lines.reduce((sum, l) => sum + long(l), 0), out: [number, number][] = []
  for (let i = 0; i < many; i++) {
    let left = (i + 0.5) / many * whole
    for (const line of lines) {
      const l = long(line); if (left > l) { left -= l; continue }
      for (let k = 1; k < line.length; k++) { const [ax, ay] = line[k - 1]!, [bx, by] = line[k]!, d = Math.hypot(bx - ax, by - ay); if (left <= d) { out.push([ax + (bx - ax) * left / d, ay + (by - ay) * left / d]); break } left -= d }
      break
    }
    if (out.length <= i) { const last = lines.at(-1)!.at(-1)!; out.push([last[0], last[1]]) }
  }
  return out
}
/** Stood up in the club: `at` its middle, `size` half its width, `yaw` the way it faces. */
export function stand([x, y]: readonly [number, number], at: Vec3, size: number, yaw: number): Vec3 { return [at[0] + Math.cos(yaw) * x * size, at[1] + y * size, at[2] - Math.sin(yaw) * x * size] }
