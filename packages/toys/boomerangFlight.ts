// A forgiving virtual toy arc, not a physical boomerang model. No real targets or forces.
import { add, dot, long, sub, unit } from './world.ts'
import type { Vec3, World } from './world.ts'
import type { Side } from './items.ts'

type Status = 'flying' | 'returning' | 'caught' | 'recovered'
const finite = (v: Vec3) => v.every(Number.isFinite)
const MAX_AGE = 3.6
const RADIUS = 0.08
const CATCH = 0.16
const OUT = 0.67

export class BoomerangFlight {
  at: Vec3
  age = 0
  status: Status = 'flying'
  private readonly ahead: Vec3
  private readonly across: Vec3
  private readonly reach: number
  private readonly origin: Vec3
  constructor(at: Vec3, way: Vec3, carried: Vec3, side: Side) {
    this.origin = [...at]; this.at = [...at]
    const forward = finite(way) && Math.hypot(way[0], way[2]) > 0.025 ? unit([way[0], 0, way[2]]) : [0, 0, 1] as Vec3
    const swing = finite(carried) ? [carried[0], 0, carried[2]] as Vec3 : [0, 0, 0] as Vec3
    // A small forward flick adds range and some aim; no hard wind-up or full arm motion is needed.
    this.ahead = dot(unit(swing), forward) > 0.25 ? unit(add(forward, unit(swing), 0.55 * Math.min(1, long(swing)))) : forward
    const sign = side === 'left' ? 1 : -1
    this.across = [this.ahead[2] * sign, 0, -this.ahead[0] * sign]
    this.reach = 2.25 + Math.min(1.35, Math.max(0, dot(swing, this.ahead)) * 0.4)
  }
  recall() { if (this.status === 'flying') this.status = 'returning' }
  step(seconds: number, hand: Vec3, world: World): Status {
    if (this.status === 'caught' || this.status === 'recovered') return this.status
    if (!finite(hand)) return this.status = 'recovered'
    const dt = Number.isFinite(seconds) ? Math.min(0.05, Math.max(0, seconds)) : 0
    if (!dt) return this.status
    this.age += dt
    if (this.age >= MAX_AGE || long(sub(hand, this.origin)) > 6) return this.status = 'recovered'
    if (this.status === 'flying') {
      const u = Math.min(1, this.age / OUT)
      const next = add(add(this.origin, this.ahead, this.reach * Math.sin(u * Math.PI / 2)), this.across, Math.sin(u * Math.PI / 2) ** 2 * 0.82)
      next[1] += 0.19 * Math.sin(u * Math.PI * 0.8)
      if (world.trace(this.at, next, RADIUS)) this.status = 'returning'
      else { this.at = next; if (u === 1) this.status = 'returning' }
      return this.status
    }
    const delta = sub(hand, this.at), dist = long(delta)
    if (dist <= CATCH) {
      if (!world.trace(this.at, hand, RADIUS)) {
        this.at = [...hand]
        return this.status = 'caught'
      }
      return this.status
    }
    // Cover open space briskly but slow the final approach into the hand.
    const speed = Math.min(6.5, Math.max(1.35, dist * 4))
    const next = add(this.at, delta, Math.min(1, dt * speed / dist))
    // Keep the assist soft; when furniture blocks the path, do not push through it.
    if (!world.trace(this.at, next, RADIUS)) this.at = next
    return this.status
  }
}
