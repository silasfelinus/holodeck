// Superballs: rubber that has not heard of friction. A ball keeps what speed it has for
// its first bounces and hits harder after each, so the best shot is the one off two
// walls. Every one that lands near somebody leans a little their way: cartoon luck.
// Pure numbers; the owner's ball limit (Conductor holodeck/t-042) is kept here.
import { add, chances, dot, long, reflect, sub, unit } from './world.ts'
import type { Vec3, World } from './world.ts'
import { SUPERBALL_DEFAULT_LIMIT, isSuperballLimit } from '../cube-world/superballs.ts'
import type { SuperballLimit } from '../cube-world/superballs.ts'
import { round } from './contact.ts'
import type { Solid } from './contact.ts'
import { RUBBER } from './stuff.ts'

export const BALL = { radius: 0.085, speed: 21, weight: 9, fresh: 0.3, seconds: 7, bounces: 10, luck: 0.32, sees: 11, fastest: 34 }
export const BIG = { radius: 0.6, speed: 13, bounces: 7, seconds: 9, pieces: 12 }
export const HUES = ['#ff4b5c', '#ffd23f', '#4cf0a0', '#48c8ff', '#b06cff', '#ff7ae0'] as const

export type Ball = {
  id: number; at: Vec3; v: Vec3; radius: number; hue: number; age: number; bounces: number; big: boolean
  /** How flat it is just now, 0 to 1, and against what. */
  squash: number; against: Vec3
  /** Who it has just been through, so that one touch counts once. */
  met: number; metAt: number
}
/** Somebody to hit: `at` is their middle. */
export type Target = { id: number; at: Vec3; radius: number }
export type BallEvent =
  | { kind: 'bounce'; ball: Ball; at: Vec3; normal: Vec3; speed: number }
  | { kind: 'hit'; ball: Ball; target: number; at: Vec3; way: Vec3; power: number }
  | { kind: 'gone'; at: Vec3; hue: number; big: boolean }

export class Balls {
  readonly list: Ball[] = []
  limit: SuperballLimit = SUPERBALL_DEFAULT_LIMIT
  private next = 1
  private hue = 0
  private readonly roll: () => number
  constructor(seed = 1) { this.roll = chances(seed) }
  /** The owner's rule: a lower limit lets the oldest go at once, a higher one brings none back. */
  setLimit(limit: unknown) { if (isSuperballLimit(limit)) { this.limit = limit; this.trim() } }
  private trim() { while (this.list.length > this.limit) this.list.shift() }
  /** A full house makes room for the newest by letting the oldest go. */
  shoot(from: Vec3, way: Vec3, carried: Vec3 = [0, 0, 0], big = false): Ball {
    const ball: Ball = { id: this.next++, at: [...from], v: add(carried, unit(way), big ? BIG.speed : BALL.speed), radius: big ? BIG.radius : BALL.radius, hue: this.hue++ % HUES.length, age: 0, bounces: 0, big, squash: 0, against: [0, 1, 0], met: 0, metAt: -9 }
    this.list.push(ball); this.trim()
    return ball
  }
  clear() { this.list.length = 0 }
  private readonly bodies = new WeakMap<Ball, Solid>()
  /** One as the other toys meet it. Made before it first moves, so that nothing right in front of the barrel is stepped over. */
  private body(ball: Ball): Solid {
    let one = this.bodies.get(ball)
    if (!one) this.bodies.set(ball, one = round(ball.at, ball.v, ball.radius, ball.big ? RUBBER.big : RUBBER.weight, { springs: RUBBER.springs, voice: 'rubber', met: (other, { normal, a, hard }) => {
      const [end] = one!.ends
      ball.at = [...end.at]; ball.v = [...end.v]
      if (hard < 1) return
      ball.squash = Math.min(1, hard / 14); ball.against = a === one ? normal : [-normal[0], -normal[1], -normal[2]]
      // Off a toy is as good as off a wall; off another ball is not.
      if (other.voice !== 'rubber') ball.bounces++
    } }))
    return one
  }
  /** All of them, where they are after a step. */
  solids(): Solid[] { return this.list.map(ball => { const one = this.body(ball), [end] = one.ends; end.at = [...ball.at]; end.v = [...ball.v]; return one }) }
  step(seconds: number, world: World, targets: readonly Target[]): BallEvent[] {
    const events: BallEvent[] = [], dt = Math.min(0.05, Math.max(0, seconds)), done = new Set<Ball>()
    if (!dt) return events
    for (const ball of [...this.list]) {
      this.body(ball)
      ball.age += dt; ball.squash = Math.max(0, ball.squash - dt * 7)
      // Until it first meets something it goes nearly where it was pointed.
      ball.v[1] -= BALL.weight * (ball.bounces ? 1 : BALL.fresh) * dt
      let left = dt
      for (let part = 0; part < 4 && left > 1e-5; part++) {
        const to = add(ball.at, ball.v, left), wall = world.trace(ball.at, to, ball.radius), met = this.first(ball, to, targets)
        if (met && (!wall || met.at <= wall.at)) {
          const { target } = met, at = add(ball.at, sub(to, ball.at), met.at), away = unit(sub(at, target.at))
          events.push({ kind: 'hit', ball, target: target.id, at: add(target.at, away, target.radius), way: unit(ball.v), power: ball.big ? 6 : 1 + ball.bounces })
          ball.met = target.id; ball.metAt = ball.age; ball.at = at; left *= 1 - met.at
          // The big one goes on through; the others come off with a little lift.
          if (!ball.big) { ball.v = reflect(ball.v, away, 0.9); ball.v[1] += 2.4; ball.bounces++; ball.squash = 1; ball.against = away; this.lean(ball, targets) }
          continue
        }
        if (!wall) { ball.at = to; break }
        ball.at = add(wall.point, wall.normal, 0.002); left *= 1 - wall.at
        const into = -dot(ball.v, wall.normal)
        ball.v = reflect(ball.v, wall.normal, ball.big ? 0.86 : ball.bounces < 6 ? 0.97 : 0.8)
        // Rolling along is not bouncing.
        if (into < 1) continue
        ball.bounces++; ball.squash = Math.min(1, into / 14); ball.against = wall.normal
        events.push({ kind: 'bounce', ball, at: wall.point, normal: wall.normal, speed: into })
        if (!ball.big) this.lean(ball, targets)
      }
      const fast = long(ball.v)
      if (fast > BALL.fastest) ball.v = ball.v.map(v => v * BALL.fastest / fast) as Vec3
      if (ball.age > (ball.big ? BIG.seconds : BALL.seconds) || ball.bounces > (ball.big ? BIG.bounces : BALL.bounces)) { done.add(ball); events.push({ kind: 'gone', at: ball.at, hue: ball.hue, big: ball.big }) }
    }
    if (done.size) { const kept = this.list.filter(ball => !done.has(ball)); this.list.length = 0; this.list.push(...kept) }
    // The big one ends as a dozen small ones.
    for (const event of events) if (event.kind === 'gone' && event.big) for (let i = 0; i < BIG.pieces; i++) { const a = i / BIG.pieces * Math.PI * 2 + this.roll(), up = 0.35 + this.roll() * 0.9; const one = this.shoot(event.at, [Math.sin(a), up, Math.cos(a)]); one.v = one.v.map(v => v * 0.6) as Vec3; one.bounces = 2 }
    return events
  }
  private first(ball: Ball, to: Vec3, targets: readonly Target[]): { at: number; target: Target } | null {
    let best: { at: number; target: Target } | null = null
    const way = sub(to, ball.at), square = dot(way, way)
    if (!square) return null
    for (const target of targets) {
      if (target.id === ball.met && ball.age - ball.metAt < 0.5) continue
      const from = sub(ball.at, target.at), reach = target.radius + ball.radius, b = dot(from, way), c = dot(from, from) - reach * reach
      // Already inside, or on the way in.
      const at = c <= 0 ? 0 : b < 0 && b * b - square * c >= 0 ? (-b - Math.sqrt(b * b - square * c)) / square : Infinity
      if (at <= 1 && (!best || at < best.at)) best = { at, target }
    }
    return best
  }
  /** Off a wall, and there is somebody more or less that way: a nudge toward them. */
  private lean(ball: Ball, targets: readonly Target[]) {
    const fast = long(ball.v), way = unit(ball.v)
    let best: Vec3 | null = null, most = 0.62
    for (const target of targets) {
      if (target.id === ball.met && ball.age - ball.metAt < 0.5) continue
      const to = sub(target.at, ball.at), far = long(to), along = dot(way, to) / (far || 1)
      if (far < BALL.sees && along > most) { most = along; best = [to[0] / far, to[1] / far + far * BALL.weight / (2 * fast * fast), to[2] / far] }
    }
    if (best) ball.v = unit(add(way, sub(best, way), BALL.luck * (1 + 0.12 * ball.bounces))).map(v => v * fast) as Vec3
  }
}
