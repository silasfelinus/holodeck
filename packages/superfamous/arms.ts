// Four more arms (owner direction 2026-12-24: "beast mode is boring and needs to be
// replaced"). They grew out of the visitor's back this morning, they are stronger than
// the other two, and they do the walking: over cabs, up walls, across alleys, and they
// catch whoever falls. `Carry` is what they do for a body, `Spares` where the four hands
// are, and `Climber` the game. Pure numbers in the city's metres and seconds.
import { dice } from './plan.ts'
import type { Vec3 } from './plan.ts'
import type { Solids } from './solids.ts'

/**
 * `ride`: how far off the street feet hang. `reach`: as far as an arm goes. `off`: how near a wall eyes come, for their
 * own sake. `catches`: from how high up they take somebody's fall. `strays`: how far from its place a hand may be left behind.
 */
export const ARMS = { ride: 2.1, reach: 4.4, holds: 3.4, off: 1.2, pace: 7, climbs: 6, catches: 5, sinks: 9, weight: 13, eases: 0.12, vault: 9, flung: 0.55, swings: 0.16, strays: 1.3, grabs: 32 }
const AROUND = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.sin(i * Math.PI / 4), Math.cos(i * Math.PI / 4)] as const)

/** A body carried by its spare arms. Eyes in, eyes out. */
export class Carry {
  speed: Vec3 = [0, 0, 0]
  /** The wall they are on, by the way it faces, when it holds them up. */
  wall: Vec3 | null = null
  private flung = 0
  /** Under a ledge: how much longer they reach out round it. */
  private round = 0
  begin(speed: Vec3) { this.speed = [...speed]; this.wall = null; this.flung = this.round = 0 }
  /** `wish` is where the stick goes, in metres a second; `look` where the eyes do; `let go` jumps off whatever it is. */
  step(solids: Solids, eyes: Vec3, tall: number, seconds: number, wish: Vec3, look: Vec3, letGo: boolean): Vec3 {
    const dt = Math.min(0.05, Math.max(1e-4, seconds)), v = this.speed, feet = eyes[1] - tall, level = Math.hypot(look[0], look[2]) || 1, lx = look[0] / level, lz = look[2] / level
    const hard = Math.hypot(wish[0], wish[2]), above = feet - solids.under(eyes[0], eyes[2], feet, 0.5) - ARMS.ride
    if (letGo) { this.flung = ARMS.flung; const n = this.wall; v[0] = lx * ARMS.vault + (n ? n[0] * 3 : 0); v[1] = ARMS.vault; v[2] = lz * ARMS.vault + (n ? n[2] * 3 : 0) }
    this.flung = Math.max(0, this.flung - dt); this.round = Math.max(0, this.round - dt)
    let want: Vec3 = [wish[0], 0, wish[2]], steer = 1 - Math.exp(-dt / ARMS.eases)
    // What is within an arm's length, nearest first, from the chest and from the feet.
    let wall: Vec3 | null = null, near: number = ARMS.holds
    for (const [x, z] of AROUND) for (const high of [eyes[1] - 0.5, feet + 0.15]) {
      const hit = solids.trace([eyes[0], high, eyes[2]], [eyes[0] + x * ARMS.holds, high, eyes[2] + z * ARMS.holds])
      if (hit?.solid && hit.normal[1] === 0 && hit.at * ARMS.holds < near) { near = hit.at * ARMS.holds; wall = hit.normal }
    }
    const ahead = hard > 0.3 ? [eyes[1] - 0.5, feet + 0.15].map(high => solids.trace([eyes[0], high, eyes[2]], [eyes[0] + wish[0] / hard * (ARMS.off + 0.5), high, eyes[2] + wish[2] / hard * (ARMS.off + 0.5)])).find(hit => hit?.solid && hit.normal[1] === 0) : null
    this.wall = null
    if (this.flung) { v[1] -= ARMS.weight * dt; want = [v[0], v[1], v[2]]; steer = 0 }
    else if (ahead) {
      // Into a wall is up it.
      const n = ahead.normal, into = Math.max(0, -(wish[0] * n[0] + wish[2] * n[2])), far = ahead.at * (ARMS.off + 0.5) * into / hard
      want = [wish[0] + n[0] * into, ARMS.climbs * into / ARMS.pace, wish[2] + n[2] * into]
      const keep = Math.max(-1.5, Math.min(2.5, (ARMS.off - far) * 5)); want[0] += n[0] * keep; want[2] += n[2] * keep
      if (this.round) { want[0] = n[0] * 4.5; want[2] = n[2] * 4.5 }
      this.wall = n
    } else if (wall && this.round) { this.wall = wall; want = [wall[0] * 2, ARMS.climbs, wall[2] * 2]
    } else if (wall && above > 0.8) {
      this.wall = wall
      const from = wish[0] * wall[0] + wish[2] * wall[2]
      // Backwards off it is down it. Forwards off it is across the street, for as long as there is something to hold.
      if (hard > 0.3 && from > hard * 0.4 && wish[0] * lx + wish[2] * lz < 0) want = [wish[0] - wall[0] * from, -ARMS.climbs * 1.3 * from / ARMS.pace, wish[2] - wall[2] * from]
    } else if (above > ARMS.catches) { want[1] = Math.max(-ARMS.sinks * 1.4, v[1] - ARMS.weight * dt); v[1] = want[1] }
    else want[1] = Math.max(-ARMS.sinks, Math.min(5.5, -above * 5))
    for (let i = 0; i < 3; i++) v[i]! += (want[i]! - v[i]!) * steer
    const step: Vec3 = [v[0] * dt, v[1] * dt, v[2] * dt], at = solids.slide(eyes, step, tall)
    // Its head against something that sticks out: out, and on up.
    if (this.wall && !this.flung && v[1] > 1 && at[1] - eyes[1] < step[1] * 0.3) this.round = 0.5
    for (let i = 0; i < 3; i++) if (Math.abs(at[i]! - eyes[i]! - step[i]!) > Math.abs(step[i]!) * 0.5 + 1e-3) v[i] = 0
    return at
  }
}

/** One spare hand: on something, on its way, or in the air. */
export type Spare = { at: Vec3; from: Vec3; to: Vec3; face: Vec3; t: number; holds: boolean }
/** Left and right, high and low, seen from behind. */
const PLACES = [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const
/** Where the arms come out of the back, from the eyes: aside, up, ahead. */
export const SHOULDERS: readonly Vec3[] = [[-0.36, -0.28, -0.42], [0.36, -0.28, -0.42], [-0.26, -0.66, -0.36], [0.26, -0.66, -0.36]]
export class Spares {
  readonly hands: readonly Spare[] = PLACES.map(() => ({ at: [0, 0, 0], from: [0, 0, 0], to: [0, 0, 0], face: [0, 1, 0], t: 1, holds: false }))
  private known = false
  begin() { this.known = false }
  static shoulder(i: number, eyes: Vec3, yaw: number): Vec3 { const [x, y, z] = SHOULDERS[i]!, s = Math.sin(yaw), c = Math.cos(yaw); return [eyes[0] + c * x + s * z, eyes[1] + y, eyes[2] - s * x + c * z] }
  /** Returns where a hand took hold. */
  step(solids: Solids, seconds: number, eyes: Vec3, yaw: number, speed: Vec3, wall: Vec3 | null): Vec3[] {
    const dt = Math.min(0.05, seconds), s = Math.sin(yaw), c = Math.cos(yaw), took: Vec3[] = [], busy = this.hands.filter(h => h.t < 1).length
    let going = busy
    this.hands.forEach((hand, i) => {
      const [side, up] = PLACES[i]!, root = Spares.shoulder(i, eyes, yaw)
      if (hand.t < 1) {
        hand.t = Math.min(1, hand.t + dt / ARMS.swings)
        const k = hand.t * hand.t * (3 - 2 * hand.t), lift = Math.sin(Math.PI * hand.t) * 0.55
        hand.at = hand.from.map((v, n) => v + (hand.to[n]! - v) * k + hand.face[n]! * lift) as Vec3
        if (hand.t >= 1 && hand.holds) took.push([...hand.to])
        if (hand.t < 1) return
      }
      // Where it ought to be: spread over the wall they are on, or over the street round them.
      const lead = 0.16, from: Vec3 = [root[0] + speed[0] * lead, root[1] + speed[1] * lead, root[2] + speed[2] * lead]
      const ways: Vec3[] = wall ? [[-wall[0] * 1.2 - wall[2] * side * 0.9 * (Math.sign(-wall[0] * s - wall[2] * c) || 1), up * 0.85, -wall[2] * 1.2 + wall[0] * side * 0.9 * (Math.sign(-wall[0] * s - wall[2] * c) || 1)]] : []
      ways.push([c * side * 0.75 + s * (up > 0 ? 1.15 : -0.7), -1.15, -s * side * 0.75 + c * (up > 0 ? 1.15 : -0.7)], [c * side + s * up * 0.3, 0.1, -s * side + c * up * 0.3])
      let spot: { at: Vec3; face: Vec3 } | null = null
      for (const way of ways) { const long = Math.hypot(...way), hit = solids.trace(from, from.map((v, n) => v + way[n]! / long * ARMS.reach) as Vec3); if (hit) { spot = { at: hit.point, face: hit.normal }; break } }
      // Nothing there: held out in the air, ready.
      const goal = spot?.at ?? [root[0] + c * side * 1.15 + s * (1.5 + up * 0.5), root[1] + up * 0.35 - 0.1, root[2] - s * side * 1.15 + c * (1.5 + up * 0.5)] as Vec3
      if (!this.known) { hand.at = [...goal]; hand.to = [...goal]; hand.face = spot?.face ?? [0, 1, 0]; hand.holds = !!spot; hand.t = 1; return }
      if (!spot && !hand.holds) { const k = 1 - Math.exp(-dt * 9); hand.at = hand.at.map((v, n) => v + (goal[n]! - v) * k) as Vec3; hand.to = [...hand.at]; return }
      const left = Math.hypot(hand.to[0] - goal[0], hand.to[1] - goal[1], hand.to[2] - goal[2]), far = Math.hypot(hand.to[0] - root[0], hand.to[1] - root[1], hand.to[2] - root[2])
      // Two at a time at most, unless one is being torn off.
      if (hand.holds === !!spot && left < ARMS.strays && far < ARMS.reach * 1.05) return
      if (going >= 2 && far < ARMS.reach * 1.15) return
      going++
      hand.from = [...hand.at]; hand.to = goal; hand.face = spot?.face ?? [0, 1, 0]; hand.holds = !!spot; hand.t = 0
    })
    this.known = true
    return took
  }
}

export type Prize = { id: number; at: Vec3; face: Vec3; fuse: number; long: number }
export type ClimbEvent = { kind: 'took'; at: Vec3 } | { kind: 'missed'; at: Vec3 } | { kind: 'over'; score: number }
export const CLIMB = { lives: 3, takes: 2.9, off: 1.1, near: 7, far: 24 }
/** Social Climber: somebody has nailed things worth having to the walls, higher and higher, and will not leave them there. */
export class Climber {
  score = 0
  lives = CLIMB.lives
  over = false
  prize: Prize | null = null
  private nextId = 1
  private rest = 0.6
  private looked = 0
  private readonly roll: () => number
  private readonly solids: Solids
  constructor(solids: Solids, seed: number) { this.solids = solids; this.roll = dice(seed) }
  get fuse() { return Math.max(5.5, 13 * 0.965 ** this.score) }
  private place(eyes: Vec3, yaw: number): { at: Vec3; face: Vec3 } | null {
    // A few looks round a frame, wider and wider: ahead of them first, then anywhere, then lower down.
    for (let i = 0; i < 6; i++) {
      this.looked++
      const turn = (this.roll() - 0.5) * (this.looked < 30 ? 2.2 : 6.28), up = this.looked > 90 ? 3.5 + this.roll() * 14 : Math.min(48, Math.max(4, eyes[1] + (this.roll() - 0.25) * (8 + this.score * 0.8))), reach = this.looked > 90 ? CLIMB.far * 2 : CLIMB.far, x = Math.sin(yaw + turn), z = Math.cos(yaw + turn), aside = this.looked < 60 ? 0 : 12, from: Vec3 = [eyes[0] + (this.roll() * 2 - 1) * aside, up, eyes[2] + (this.roll() * 2 - 1) * aside]
      if (!this.solids.free(from, 0.5)) continue
      const hit = this.solids.trace(from, [from[0] + x * reach, up, from[2] + z * reach])
      if (!hit?.solid || hit.normal[1] !== 0 || hit.solid.max[1] < up + 0.6 || hit.solid.min[1] > up - 1) continue
      const at: Vec3 = [hit.point[0] + hit.normal[0] * CLIMB.off, up, hit.point[2] + hit.normal[2] * CLIMB.off], far = Math.hypot(at[0] - eyes[0], at[1] - eyes[1], at[2] - eyes[2])
      if (far < CLIMB.near || far > CLIMB.far * 1.6 || !this.solids.free([at[0] + hit.normal[0] * 0.6, up, at[2] + hit.normal[2] * 0.6], 0.5) || Math.hypot(at[0], at[2]) > 130) continue
      // Not over a deck or an awning that would have to be gone round.
      const foot: Vec3 = [at[0] + hit.normal[0] * 0.3, Math.min(up, Math.max(2.5, eyes[1] - 1)), at[2] + hit.normal[2] * 0.3]
      if (this.solids.trace([foot[0], up, foot[2]], foot, 0.4)?.solid) continue
      this.looked = 0
      return { at, face: hit.normal }
    }
    return null
  }
  step(seconds: number, eyes: Vec3, look: Vec3): ClimbEvent[] {
    if (this.over) return []
    const dt = Math.min(0.05, seconds)
    if (!this.prize) {
      this.rest -= dt
      if (this.rest > 0) return []
      const spot = this.place(eyes, Math.atan2(look[0], look[2]))
      if (spot) this.prize = { id: this.nextId++, ...spot, fuse: this.fuse, long: this.fuse }
      return []
    }
    const { prize } = this
    prize.fuse -= dt
    const took = Math.hypot(prize.at[0] - eyes[0], prize.at[1] - eyes[1] + 0.4, prize.at[2] - eyes[2]) < CLIMB.takes
    if (!took && prize.fuse > 0) return []
    this.prize = null; this.rest = 0.35
    if (took) { this.score++; return [{ kind: 'took', at: prize.at }] }
    this.lives--
    this.over = this.lives <= 0
    return [{ kind: 'missed', at: prize.at }, ...(this.over ? [{ kind: 'over' as const, score: this.score }] : [])]
  }
}
