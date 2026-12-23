// Fireballs: light one in your palm by holding the trigger, then throw, punch or
// just point and let go. Camera drones are there to be hit. Pure numbers. The
// arcade's older gesture (packages/cube-world/fireballGesture.ts) wants a squeeze
// and a push toward one wall; here a squeeze flies and targets are all round.
import { AIRSHIP, CITY, dice } from './plan.ts'
import type { Solid, Vec3 } from './plan.ts'
import type { Solids } from './solids.ts'

export const FIRE = { speed: 34, throwSpeed: 1.1, warm: 0.45, cool: 0.16, life: 3.2, most: 10, radius: 0.22, fall: 3.5 }
export type Ball = { id: number; at: Vec3; way: Vec3; born: number; size: number }
export type Drone = { id: number; at: Vec3; downUntil: number; ring: number; height: number; pace: number; phase: number }
export type FireEvent = { kind: 'wall' | 'drone' | 'fizzle' | 'mark'; at: Vec3; normal: Vec3; size: number; way?: Vec3; drone?: number; mark?: number; solid?: Solid }

type Track = { at: number; hand: Vec3 }
/** One hand's fire. Feed it every frame; it says when something is thrown. */
export class Palm {
  private lit = -1
  private last = -Infinity
  private readonly tracks: Track[] = []
  /** 0 with an empty hand, up to 1 when the flame is full. */
  heat(now: number) { return this.lit < 0 ? 0 : Math.min(1, 0.25 + 0.75 * (now - this.lit) / FIRE.warm) }
  put() { this.lit = -1; this.tracks.length = 0 }
  /** `held` is the trigger, `point` the way the hand points. Seconds, metres, units. */
  feed(now: number, held: boolean, hand: Vec3, point: Vec3): { way: Vec3; size: number; thrown: boolean } | null {
    this.tracks.push({ at: now, hand: [...hand] })
    while (this.tracks.length > 2 && now - this.tracks[0]!.at > 0.12) this.tracks.shift()
    if (held) { if (this.lit < 0 && now - this.last >= FIRE.cool) this.lit = now; return null }
    if (this.lit < 0) return null
    const size = this.heat(now), first = this.tracks[0]!, dt = now - first.at
    this.lit = -1; this.last = now
    const move: Vec3 = dt > 0.01 ? [(hand[0] - first.hand[0]) / dt, (hand[1] - first.hand[1]) / dt, (hand[2] - first.hand[2]) / dt] : [0, 0, 0], speed = Math.hypot(...move)
    // A real throw goes the way the hand went, helped a little toward where it points; a still hand just shoots.
    const thrown = speed > FIRE.throwSpeed, mix = thrown ? 0.65 : 0
    const way = [0, 1, 2].map(i => mix * move[i]! / Math.max(speed, 1e-6) + (1 - mix) * point[i]!) as Vec3, long = Math.hypot(...way)
    if (!Number.isFinite(long) || long < 1e-3) return null
    return { way: [way[0] / long, way[1] / long, way[2] / long], size, thrown }
  }
}

/** Every ball in the air and every drone, one city's worth. */
export class FireField {
  readonly balls: Ball[] = []
  readonly drones: Drone[] = []
  /** Whoever else can be hit just now. */
  marks: { id: number; at: Vec3; radius: number }[] = []
  hits = 0
  private nextId = 1
  private readonly solids: Solids
  constructor(solids: Solids, drones = 12) {
    this.solids = solids
    const roll = dice(77)
    for (let i = 0; i < drones; i++) this.drones.push({ id: i, at: [0, -50, 0], downUntil: 0, ring: 16 + (i % 4) * 25 + roll() * 8, height: 9 + roll() * 34, pace: (i % 2 ? -1 : 1) * (0.05 + roll() * 0.07), phase: roll() * Math.PI * 2 })
    this.fly(0)
  }
  cast(from: Vec3, way: Vec3, size: number, now: number, carried: Vec3 = [0, 0, 0]) {
    const speed = FIRE.speed * (0.75 + 0.35 * size)
    this.balls.push({ id: this.nextId++, at: [...from], way: [way[0] * speed + carried[0], way[1] * speed + carried[1], way[2] * speed + carried[2]], born: now, size })
    if (this.balls.length > FIRE.most) this.balls.shift()
  }
  private fly(now: number) {
    for (const d of this.drones) {
      const a = d.phase + now * d.pace, wobble = Math.sin(now * 0.7 + d.phase * 3)
      // Their rounds follow the streets: a square with soft corners.
      const c = Math.cos(a), s = Math.sin(a), k = d.ring / Math.max(Math.abs(c), Math.abs(s)) * (0.82 + 0.18 * Math.max(Math.abs(c), Math.abs(s)))
      d.at = [c * k, d.height + wobble * 1.6, s * k]
      if (!this.solids.free(d.at, 0.9)) d.at[1] = Math.min(CITY.ceiling - 6, d.at[1] + 40)
    }
  }
  /** One frame. Tells what was hit, and by how big a ball. */
  step(now: number, seconds: number): FireEvent[] {
    const events: FireEvent[] = [], dt = Math.min(0.05, Math.max(0, seconds))
    this.fly(now)
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i]!
      ball.way[1] -= FIRE.fall * dt
      const to: Vec3 = [ball.at[0] + ball.way[0] * dt, ball.at[1] + ball.way[1] * dt, ball.at[2] + ball.way[2] * dt]
      const wall = this.solids.trace(ball.at, to, FIRE.radius * ball.size)
      let first = wall?.at ?? 2, struck: Drone | undefined
      for (const drone of this.drones) if (now >= drone.downUntil) { const t = passes(ball.at, to, drone.at, 0.85 + FIRE.radius * ball.size); if (t !== null && t < first) { first = t; struck = drone } }
      let mark: { id: number; at: Vec3; radius: number } | undefined
      for (const m of this.marks) { const t = passes(ball.at, to, m.at, m.radius + FIRE.radius * ball.size); if (t !== null && t < first) { first = t; mark = m } }
      if (mark) { events.push({ kind: 'mark', at: [...mark.at], normal: [0, 1, 0], size: ball.size, way: ball.way, mark: mark.id }); this.balls.splice(i, 1); continue }
      if (struck) { struck.downUntil = now + 9; this.hits++; events.push({ kind: 'drone', at: [...struck.at], normal: [0, 1, 0], size: ball.size, drone: struck.id }); this.balls.splice(i, 1); continue }
      if (wall) { events.push({ kind: 'wall', at: wall.point, normal: wall.normal, size: ball.size, ...(wall.solid ? { solid: wall.solid } : {}) }); this.balls.splice(i, 1); continue }
      ball.at = to
      if (now - ball.born > FIRE.life) { events.push({ kind: 'fizzle', at: to, normal: [0, 1, 0], size: ball.size }); this.balls.splice(i, 1) }
    }
    return events
  }
}
/** How far along a step it comes within `radius` of a point, or null. */
export function passes(a: Vec3, b: Vec3, centre: Vec3, radius: number): number | null {
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], o: Vec3 = [centre[0] - a[0], centre[1] - a[1], centre[2] - a[2]], dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
  const t = dd ? Math.min(1, Math.max(0, (o[0] * d[0] + o[1] * d[1] + o[2] * d[2]) / dd)) : 0
  return Math.hypot(o[0] - d[0] * t, o[1] - d[1] * t, o[2] - d[2] * t) <= radius ? t : null
}
/** Where the airship is, and the way its nose points. */
export function airshipAt(now: number): { at: Vec3; yaw: number } {
  const a = now / AIRSHIP.seconds * Math.PI * 2
  return { at: [Math.sin(a) * AIRSHIP.radius, AIRSHIP.height + Math.sin(now * 0.2) * 1.2, Math.cos(a) * AIRSHIP.radius], yaw: a + Math.PI / 2 }
}
