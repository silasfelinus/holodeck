// Magic drawn in the air (owner direction 2026-12-22: "Magic?", and yes to spells
// that are drawn): hold the trigger, draw, let go. Three shapes that no tired arm
// can mix up: a ring is fire, a mountain is stone, a zigzag is ice. Pure numbers.
import type { Vec3 } from './plan.ts'

export type Spell = 'fire' | 'stone' | 'ice'
export const RUNES: Record<Spell, { shape: string; points: readonly [number, number][] }> = {
  fire: { shape: 'ring', points: Array.from({ length: 25 }, (_, i) => [Math.sin(i / 24 * Math.PI * 2) * 0.5, Math.cos(i / 24 * Math.PI * 2) * 0.5]) },
  stone: { shape: 'mountain', points: [[-0.5, -0.4], [0, 0.5], [0.5, -0.4]] },
  ice: { shape: 'zigzag', points: [[-0.45, 0.45], [0.45, 0.45], [-0.45, -0.45], [0.45, -0.45]] },
}
/** Each is beaten by one other: stone shrugs off fire, ice cracks stone, fire melts ice. */
export const BEATEN_BY: Record<Spell, Spell> = { fire: 'stone', stone: 'ice', ice: 'fire' }
export const DRAWN = { size: 0.24, path: 0.55, points: 40 }

/** One hand's stroke, seen from the eyes that watched it begin. */
export class Stroke {
  readonly points: [number, number][] = []
  private deep: [number, number] = [0, 0]
  private side: Vec3 = [1, 0, 0]
  private up: Vec3 = [0, 1, 0]
  private ahead: Vec3 = [0, 0, 1]
  begin(look: Vec3) {
    const flat = Math.hypot(look[0], look[2]) || 1e-6, x = look[0] / flat, z = look[2] / flat
    this.points.length = 0; this.deep = [Infinity, -Infinity]
    this.side = [z, 0, -x]; this.ahead = [look[0], look[1], look[2]]; this.up = [-x * look[1], flat, -z * look[1]]
  }
  /** `hand` is measured from the eyes, so that flying does not smear the drawing. */
  add(hand: Vec3) {
    const dot = (a: Vec3) => a[0] * hand[0] + a[1] * hand[1] + a[2] * hand[2], x = dot(this.side), y = dot(this.up), deep = dot(this.ahead), last = this.points[this.points.length - 1]
    this.deep = [Math.min(this.deep[0], deep), Math.max(this.deep[1], deep)]
    if (!last || Math.hypot(x - last[0], y - last[1]) > 0.012) this.points.push([x, y])
    if (this.points.length > 600) this.points.shift()
  }
  /** What was drawn, or null for a throw, a wave or a scribble. */
  read(): Spell | null {
    const spell = readRune(this.points)
    if (!spell) return null
    const xs = this.points.map(p => p[0]), ys = this.points.map(p => p[1]), wide = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    // A throw goes away from the eyes further than it goes across them.
    return this.deep[1] - this.deep[0] > wide * 1.1 ? null : spell
  }
}
export function readRune(points: readonly [number, number][]): Spell | null {
  if (points.length < 6) return null
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]), size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  let path = 0
  for (let i = 1; i < points.length; i++) path += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1])
  if (size < DRAWN.size || path < DRAWN.path) return null
  const even = resample(points, path, DRAWN.points), n = even.length, reach = 5
  // How far the way turns at each point, over a little stretch either side of it.
  const turns: number[] = []
  let around = 0
  for (let i = 1; i < n - 1; i++) {
    const turn = (by: number) => { const a = even[Math.max(0, i - by)]!, b = even[i]!, c = even[Math.min(n - 1, i + by)]!, x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = c[0] - b[0], y2 = c[1] - b[1]; return Math.atan2(x1 * y2 - y1 * x2, x1 * x2 + y1 * y2) }
    around += turn(1); turns.push(turn(reach))
  }
  const gap = Math.hypot(even[0]![0] - even[n - 1]![0], even[0]![1] - even[n - 1]![1])
  const corners: number[] = []
  for (let i = 2; i < turns.length - 2; i++) {
    const t = turns[i]!, sharp = Math.abs(t)
    if (sharp < 1.15 || turns.slice(Math.max(0, i - 4), i + 5).some(o => Math.abs(o) > sharp + 1e-9)) continue
    if (corners.length && i - corners[corners.length - 1]! < 5) continue
    corners.push(i)
  }
  const flips = corners.filter((c, i) => i && Math.sign(turns[c]!) !== Math.sign(turns[corners[i - 1]!]!)).length
  if (Math.abs(around) > 4.2 && gap < size * 0.55) return 'fire'
  if (flips) return 'ice'
  return corners.length === 1 && gap > size * 0.3 ? 'stone' : null
}
function resample(points: readonly [number, number][], path: number, count: number): [number, number][] {
  const step = path / (count - 1), out: [number, number][] = [[...points[0]!]]
  let need = step, [px, py] = points[0]!
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i]!
    let long = Math.hypot(x - px, y - py)
    while (long >= need && out.length < count) { const t = need / long; px += (x - px) * t; py += (y - py) * t; out.push([px, py]); long -= need; need = step }
    need -= long; px = x; py = y
  }
  while (out.length < count) out.push([...points[points.length - 1]!])
  return out
}
