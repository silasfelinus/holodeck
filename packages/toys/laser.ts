// Laser guns that were sold with goggles. The light comes off walls as it would off a
// mirror, and a hit round a corner is worth more, as with everything here. The special
// throws up a mirror ball, which finds everybody by itself. Pure numbers.
import { add, chances, dot, long, reflect, sub, unit } from './world.ts'
import type { Vec3, World } from './world.ts'
import type { Target } from './balls.ts'

export const LASER = { reach: 38, turns: 3, wide: 0.06, power: 1 }
export const DISCO = { seconds: 5, every: 0.16, speed: 8, high: 2.6, wide: 0.24, reach: 24 }
export type Leg = { from: Vec3; to: Vec3 }
export type Beam = { legs: Leg[]; /** Where it came off a wall, and which way that faces. */ turns: { at: Vec3; normal: Vec3 }[]; hits: { target: number; at: Vec3; way: Vec3; trick: number }[] }
/** Whoever this straight piece of light meets, nearest first. */
function met(from: Vec3, way: Vec3, far: number, targets: readonly Target[], not: ReadonlySet<number>) {
  const found: { along: number; target: Target }[] = []
  for (const target of targets) {
    if (not.has(target.id)) continue
    const d = sub(target.at, from), along = dot(d, way), off = dot(d, d) - along * along, reach = target.radius + LASER.wide
    if (along > -target.radius && off < reach * reach) { const at = Math.max(0, along - Math.sqrt(reach * reach - off)); if (at < far) found.push({ along: at, target }) }
  }
  return found.sort((a, b) => a.along - b.along)
}
/** One shot, all the way: it goes through whoever it meets, and off up to three walls. */
export function shine(from: Vec3, way: Vec3, world: World, targets: readonly Target[], turns = LASER.turns): Beam {
  const beam: Beam = { legs: [], turns: [], hits: [] }, seen = new Set<number>()
  let at: Vec3 = [...from], go = unit(way), left = LASER.reach
  for (let turn = 0; turn <= turns && left > 0.2; turn++) {
    const wall = world.trace(at, add(at, go, left), 0.01), far = wall ? wall.at * left : left, to = add(at, go, far)
    for (const { along, target } of met(at, go, far, targets, seen)) { seen.add(target.id); beam.hits.push({ target: target.id, at: add(at, go, along), way: go, trick: 1 + turn * 2 }) }
    beam.legs.push({ from: at, to })
    if (!wall) break
    beam.turns.push({ at: wall.point, normal: wall.normal })
    left -= far; at = add(wall.point, wall.normal, 0.02); go = unit(reflect(go, wall.normal))
  }
  return beam
}

/** Thrown up, it hangs there, turns, and lights up everybody it can see. */
export class Disco {
  at: Vec3; v: Vec3; age = 0; turn = 0
  private next = 0.45
  private readonly roll: () => number
  constructor(from: Vec3, way: Vec3, seed = 1) { this.at = [...from]; this.v = add([0, 3.2, 0], unit(way), DISCO.speed); this.roll = chances(seed) }
  get over() { return this.age >= DISCO.seconds }
  /** The beams of this frame. */
  step(seconds: number, world: World, targets: readonly Target[]): Beam[] {
    const dt = Math.min(0.05, seconds), beams: Beam[] = [], floor = world.under(this.at[0], this.at[2], this.at[1])
    this.age += dt; this.turn += dt * 5
    // It slows down to a hover, over heads if there is room.
    const want = Math.max(floor + 1.2, Math.min(floor + DISCO.high, this.at[1] + 1))
    this.v = [this.v[0] * (1 - 2.4 * dt), this.v[1] * (1 - 3 * dt) + (want - this.at[1]) * 9 * dt, this.v[2] * (1 - 2.4 * dt)]
    const to = add(this.at, this.v, dt), wall = world.trace(this.at, to, DISCO.wide)
    if (wall) { this.at = add(wall.point, wall.normal, 0.01); this.v = reflect(this.v, wall.normal, 0.4) } else this.at = to
    for (this.next -= dt; this.next <= 0; this.next += DISCO.every) {
      const seen = targets.filter(target => { const d = long(sub(target.at, this.at)); return d < DISCO.reach && !world.trace(this.at, add(this.at, sub(target.at, this.at), Math.max(0, 1 - target.radius / d)), 0.01) })
      const chosen = seen.length ? seen[Math.floor(this.roll() * seen.length)]! : null, a = this.roll() * Math.PI * 2, up = this.roll() * 1.4 - 0.9
      beams.push(shine(this.at, chosen ? sub(chosen.at, this.at) : [Math.sin(a), up, Math.cos(a)], world, targets, chosen ? 1 : 2))
    }
    return beams
  }
}
