import { parseManifestation } from './manifestation.ts'
import type { Manifestation } from './manifestation.ts'
import type { Vec3 } from './index.ts'

// Conservative authored-volume navigation for PRIVATE preview only.
// A swept player box must remain within the union of individually eroded
// navigable rectangles, with no intersection of expanded obstacles.
const RADIUS = 0.35
const HEIGHT = 1.8
const EPS = 1e-9
type Interval = [number, number]
function interval(start: Vec3, end: Vec3, x0: number, x1: number, z0: number, z1: number): Interval | null {
  if (x0 > x1 || z0 > z1) return null
  let lo = 0, hi = 1
  for (const [axis, lower, upper] of [[0,x0,x1],[2,z0,z1]] as const) {
    const delta = end[axis] - start[axis]
    if (Math.abs(delta) < EPS) {
      if (start[axis] < lower || start[axis] > upper) return null
    } else {
      const a = (lower-start[axis])/delta, b = (upper-start[axis])/delta
      lo = Math.max(lo, Math.min(a,b))
      hi = Math.min(hi, Math.max(a,b))
      if (lo > hi) return null
    }
  }
  return [lo,hi]
}
export function createPrivateNavigation(input: Manifestation) {
  const m = parseManifestation(input)
  return {
    canStep(start: Vec3, end: Vec3): boolean {
      if (![...start,...end].every(Number.isFinite) || start[1] !== end[1] ||
          Math.hypot(end[0]-start[0],end[2]-start[2]) > 0.25 + EPS) return false
      const floor = start[1]
      const coverage = m.navigation.flatMap(b => {
        if (Math.abs(floor-b.min[1]) >= 0.01 || floor+HEIGHT > b.max[1]) return []
        const hit = interval(start,end,b.min[0]+RADIUS,b.max[0]-RADIUS,b.min[2]+RADIUS,b.max[2]-RADIUS)
        return hit ? [hit] : []
      }).sort((a,b) => a[0]-b[0])
      let covered = 0
      for (const [lo,hi] of coverage) {
        if (lo > covered + EPS) return false
        covered = Math.max(covered,hi)
      }
      if (!coverage.length || covered < 1-EPS) return false
      return !m.obstacles.some(b => floor < b.max[1] && floor+HEIGHT > b.min[1] &&
        interval(start,end,b.min[0]-RADIUS,b.max[0]+RADIUS,b.min[2]-RADIUS,b.max[2]+RADIUS) !== null)
    },
  }
}
