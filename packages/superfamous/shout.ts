// The super shout: how loud a voice has to be, how far it goes, and every window
// in the city that it can break. Pure numbers.
import type { CityPlan, Vec3 } from './plan.ts'
import type { Solids } from './solids.ts'

export const SHOUT = { quiet: 0.05, reach: 13, more: 17, spread: 0.45, rest: 0.9, heals: 45, zones: 6, wave: 30 }
/** Turns the loudness of a microphone (0 to 1) into shouts. Without one, `held` time stands in. */
export class Voice {
  private room = 0.03
  private best = 0
  private loud = 0
  private rested = 0
  /** One frame; the answer is how hard a shout just was, 0 to 1, or null. */
  hear(level: number, seconds: number): number | null {
    const dt = Math.min(0.1, seconds)
    this.rested += dt
    // What the room sounds like when nobody shouts, learnt slowly upward and quickly down.
    if (!this.loud) this.room += (level - this.room) * (1 - Math.exp(-dt / (level > this.room ? 2.5 : 0.25)))
    const over = level - Math.max(SHOUT.quiet, this.room * 2.2)
    if (over > 0 && this.rested > SHOUT.rest) { this.loud += dt; this.best = Math.max(this.best, level); if (this.loud < 0.45) return null }
    else if (!this.loud) return null
    const long = this.loud, best = this.best
    this.loud = 0; this.best = 0
    // A cough is not a shout.
    if (long < 0.12) return null
    this.rested = 0
    return Math.min(1, 0.25 + best * 1.6 + long * 0.3)
  }
}

export type Zone = { at: Vec3; radius: number; born: number }
/** Every window, as points, and which are broken. */
export class Panes {
  readonly count: number
  readonly zones: Zone[] = []
  private readonly at: Float32Array
  private readonly until: Float32Array
  constructor(plan: CityPlan) {
    const list: number[] = []
    for (const part of plan.parts) {
      const bay = part.look === 'flats' ? [2.5, 3.1] : part.look === 'glass' ? [1.6, 3.4] : part.look === 'deco' ? [2, 3.7] : null
      if (!bay || part.shape !== 'box' || part.tip || part.roll) continue
      const [w, h, d] = part.size, c = Math.cos(part.yaw ?? 0), s = Math.sin(part.yaw ?? 0), floors = Math.floor(h / bay[1]!)
      for (const [wide, out, turn] of [[w, d / 2, 0], [w, -d / 2, 0], [d, w / 2, 1], [d, -w / 2, 1]] as const) {
        const across = Math.floor(wide / bay[0]!)
        for (let i = 0; i < across; i++) for (let k = 0; k < floors; k++) {
          const along = (i + 0.5) * bay[0]! - wide / 2, x = turn ? out : along, z = turn ? along : out
          list.push(part.at[0] + x * c + z * s, part.at[1] + (k + 0.5) * bay[1]!, part.at[2] - x * s + z * c)
        }
      }
    }
    this.at = new Float32Array(list); this.count = list.length / 3; this.until = new Float32Array(this.count)
  }
  /** Breaks what a shout reaches. Returns how many, and a few of them for the shards. */
  shout(from: Vec3, way: Vec3, power: number, now: number, solids: Solids): { broken: number; some: Vec3[]; zone: Zone } {
    const reach = SHOUT.reach + SHOUT.more * power, wall = solids.trace(from, from.map((v, i) => v + way[i]! * 60) as Vec3), far = wall ? wall.at * 60 : 60
    // The middle of the damage is on the first wall it meets, or out where the voice gives up.
    const out = Math.min(far, reach), zone: Zone = { at: from.map((v, i) => v + way[i]! * out) as Vec3, radius: reach * 0.72, born: now }, some: Vec3[] = []
    let broken = 0
    for (let i = 0; i < this.count; i++) {
      const x = this.at[i * 3]!, y = this.at[i * 3 + 1]!, z = this.at[i * 3 + 2]!
      if (this.until[i]! > now || (x - zone.at[0]) ** 2 + (y - zone.at[1]) ** 2 + (z - zone.at[2]) ** 2 > zone.radius ** 2) continue
      this.until[i] = now + SHOUT.heals; broken++
      if (some.length < 40 && (broken % 5 === 1 || broken < 20)) some.push([x, y, z])
    }
    this.zones.push(zone)
    if (this.zones.length > SHOUT.zones) this.zones.shift()
    return { broken, some, zone }
  }
  /** Breaks everything within a few metres: a giant's fist, or claws. */
  smash(at: Vec3, radius: number, now: number): number {
    let broken = 0
    for (let i = 0; i < this.count; i++) { if (this.until[i]! > now || (this.at[i * 3]! - at[0]) ** 2 + (this.at[i * 3 + 1]! - at[1]) ** 2 + (this.at[i * 3 + 2]! - at[2]) ** 2 > radius ** 2) continue; this.until[i] = now + SHOUT.heals; broken++ }
    if (broken) { this.zones.push({ at: [...at], radius: radius + 1, born: now }); if (this.zones.length > SHOUT.zones) this.zones.shift() }
    return broken
  }
  /** How wide a zone is now: it opens as the wave arrives and closes when the glaziers have been. */
  width(zone: Zone, now: number) { const age = now - zone.born; return age > SHOUT.heals ? 0 : Math.min(zone.radius, age * SHOUT.wave) * Math.min(1, (SHOUT.heals - age) / 1.5) }
  tidy(now: number) { while (this.zones[0] && now - this.zones[0].born > SHOUT.heals) this.zones.shift() }
}
