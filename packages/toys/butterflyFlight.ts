import { add, long, sub, unit } from './world.ts'
import type { Vec3, World } from './world.ts'

export const BUTTERFLY_TRIP = 9
const BUFFER = 0.1

/** One small, local flight. Callers never grant it a world object or a score. */
export class ButterflyFlight {
  at: Vec3
  readonly start: Vec3
  readonly ahead: Vec3
  readonly side: Vec3
  way: Vec3
  age = 0
  returning = false
  private returnAge = 0

  constructor(at: Vec3, toward: Vec3) {
    this.start = this.at = [...at]
    const flat: Vec3 = [toward[0], 0, toward[2]]
    this.ahead = this.way = long(flat) > 0.01 ? unit(flat) : [0, 0, 1]
    this.side = [this.ahead[2], 0, -this.ahead[0]]
  }

  recall() { this.returning = true }

  /** False once back at its dock, or when its owner has gone too far to follow. */
  step(seconds: number, dock: Vec3, world: World, gentle = false): boolean {
    const dt = Number.isFinite(seconds) ? Math.max(0, Math.min(seconds, 0.08)) : 0
    this.age += dt
    if (long(sub(this.at, dock)) > 3.5) return false
    if (this.age >= BUTTERFLY_TRIP) this.recall()
    if (this.returning) {
      this.returnAge += dt
      if (this.returnAge > 1.8 || long(sub(this.at, dock)) <= 0.085) return false
    }
    const coast = Math.min(1, this.age / 0.6), arc = (this.age - 0.6) * 2.2
    const orbit = gentle ? 0.12 : 0.25
    const distance = 0.95 * coast
    const up = 0.22 * coast + (coast === 1 ? Math.sin(arc * 1.5) * orbit * 0.28 : 0)
    let goal = add(add(this.start, this.ahead, distance), [0, up, 0])
    if (coast === 1) {
      goal = add(add(goal, this.side, Math.sin(arc) * orbit), this.ahead, (Math.cos(arc) - 1) * orbit * 0.52)
    }
    if (this.returning) goal = dock
    const delta = sub(goal, this.at), len = long(delta)
    if (!len || !dt) return true
    const trial = add(this.at, delta, Math.min(1, dt * (this.returning ? 3.0 : 2.3) / len))
    if (world.trace(this.at, trial, BUFFER)) {
      this.recall()
      return true
    }
    if (len > 0.06) {
      const facing: Vec3 = [delta[0], 0, delta[2]]
      if (long(facing) > 0.06) {
        const nextWay = add(this.way, sub(unit(facing), this.way), Math.min(1, dt * 6))
        if (long(nextWay) > 0.01) this.way = unit(nextWay)
      }
    }
    this.at = trial
    return true
  }
}
