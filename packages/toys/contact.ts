// Toys that knock into each other. Everybody moves first, each by its own rules and the
// room's (hold.ts, rods.ts, balls.ts, cats.ts); then this looks at who ran into whom on the
// way, puts them where they met and shares out the speed by weight. What lies still asks
// for nothing until something reaches it. How a toy joins in: docs/toy-contact.md.
// Pure numbers; the room is only asked when something has to be moved aside.
import { add, dot, long, sub } from './world.ts'
import type { Vec3, World } from './world.ts'
import type { Voice } from './stuff.ts'

/** One round end of a thing. A ball has one; a club has two, and is as thick as they are between them. */
export type End = { at: Vec3; /** Where it was when everybody began to move. */ was: Vec3; v: Vec3; radius: number; weight: number }
export type Solid = {
  ends: readonly [End] | readonly [End, End]
  springs: number
  voice: Voice
  /** Pushes and is not pushed: what a hand holds, or what has a path of its own. */
  firm: boolean
  /** Lying still. Knocked awake only by a knock worth it. */
  asleep: boolean
  /** In this hand, which then feels the knock. */
  side?: 'left' | 'right'
  /** Never touches another with the same. */
  kin?: string
  /** After each touch, with `ends` already as they have become. */
  met?(other: Solid, touch: Touch): void
}
/** `normal` points from `b` to `a`. `hard` is how fast they came together; `fresh` is the first touch and not a lean. */
export type Touch = { a: Solid; b: Solid; at: Vec3; normal: Vec3; hard: number; fresh: boolean }

/** Slower than this is leaning and not knocking: nobody hears it. */
export const KNOCK = 0.45
/** Less than this given to something that lies still leaves it lying. */
const WAKES = 0.12
/** Seconds without touching until the next touch is a new one. */
const APART = 0.14, CLOSE = 0.0008, FAR = 2.5

export const round = (at: Vec3, v: Vec3, radius: number, weight: number, more: Partial<Solid> = {}): Solid => ({ ends: [{ at: [...at], was: [...at], v: [...v], radius, weight }], springs: 0.46, voice: 'plastic', firm: false, asleep: false, ...more })

/** The nearest points of two stretches: how far along each, 0 to 1. */
function nearest(a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3): [number, number] {
  const u = sub(a1, a0), w = sub(b1, b0), r = sub(a0, b0), a = dot(u, u), e = dot(w, w), f = dot(w, r), c = dot(u, r), hold = (t: number) => Math.max(0, Math.min(1, t))
  if (a < 1e-10 && e < 1e-10) return [0, 0]
  if (a < 1e-10) return [0, hold(f / e)]
  if (e < 1e-10) return [hold(-c / a), 0]
  const b = dot(u, w), d = a * e - b * b
  let s = d > 1e-10 ? hold((b * f - c * e) / d) : 0.5, t = (b * s + f) / e
  if (t < 0) { t = 0; s = hold(-c / a) } else if (t > 1) { t = 1; s = hold((b - c) / a) }
  return [s, t]
}
const between = (a: Vec3, b: Vec3, k: number): Vec3 => k <= 0 ? [...a] : k >= 1 ? [...b] : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const two = (one: Solid): readonly [End, End] => [one.ends[0], one.ends[1] ?? one.ends[0]]

type Near = { s: number; t: number; gap: number; normal: Vec3; at: Vec3 }
/** How things stand between two of them, this far through the frame. */
function near(a: Solid, b: Solid, k: number): Near {
  const [a0, a1] = two(a), [b0, b1] = two(b), pa = between(a0.was, a0.at, k), qa = a1 === a0 ? pa : between(a1.was, a1.at, k), pb = between(b0.was, b0.at, k), qb = b1 === b0 ? pb : between(b1.was, b1.at, k)
  const [s, t] = nearest(pa, qa, pb, qb), on = between(pa, qa, s), to = between(pb, qb, t), d = sub(on, to), far = long(d)
  const ra = a0.radius + (a1.radius - a0.radius) * s, rb = b0.radius + (b1.radius - b0.radius) * t
  // One right inside the other comes out at the top.
  const normal: Vec3 = far > 1e-6 ? [d[0] / far, d[1] / far, d[2] / far] : [0, 1, 0]
  return { s, t, gap: far - ra - rb, normal, at: add(to, normal, rb) }
}
/** The first moment of this frame at which they touch, or null. Never steps over anything. */
function meet(a: Solid, b: Solid): { k: number; how: Near } | null {
  let most = 0
  const moved = (one: End): Vec3 => sub(one.at, one.was)
  for (const p of a.ends) for (const q of b.ends) most = Math.max(most, long(sub(moved(p), moved(q))))
  let k = 0, how = near(a, b, 0)
  if (how.gap <= CLOSE) return { k, how }
  for (let n = 0; n < 24 && most > 1e-7; n++) {
    k += Math.max(how.gap, CLOSE * 0.5) / most
    if (k > 1) { const end = near(a, b, 1); return end.gap <= CLOSE ? { k: 1, how: end } : null }
    how = near(a, b, k)
    if (how.gap <= CLOSE) return { k, how }
  }
  return null
}

type Box = { one: Solid; n: number; low: Vec3; high: Vec3; stirs: boolean }
export class Contacts {
  /** When each pair last touched. */
  private readonly since = new Map<string, number>()
  private readonly names = new WeakMap<Solid, number>()
  private next = 1
  private now = 0
  /** For whoever counts: pairs looked at closely, last time. */
  looked = 0
  private name(one: Solid) { let n = this.names.get(one); if (!n) this.names.set(one, n = this.next++); return n }
  /** Once a frame, after everybody has moved. Ends with everybody where the next frame begins. */
  step(seconds: number, all: readonly Solid[], world: World): Touch[] {
    this.now += seconds; this.looked = 0
    const touches: Touch[] = []
    if (all.some(one => !one.asleep)) {
      const boxes = all.map((one): Box => {
        const low: Vec3 = [Infinity, Infinity, Infinity], high: Vec3 = [-Infinity, -Infinity, -Infinity]
        for (const end of one.ends) {
          // Put somewhere else, rather than moved there.
          if (long(sub(end.at, end.was)) > FAR) end.was = [...end.at]
          for (let i = 0; i < 3; i++) { low[i] = Math.min(low[i]!, end.at[i]! - end.radius, end.was[i]! - end.radius); high[i] = Math.max(high[i]!, end.at[i]! + end.radius, end.was[i]! + end.radius) }
        }
        return { one, n: this.name(one), low, high, stirs: !one.asleep }
      }).sort((p, q) => p.low[0] - q.low[0])
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const p = boxes[i]!, q = boxes[j]!
        if (q.low[0] > p.high[0] + CLOSE) break
        if ((!p.stirs && !q.stirs) || p.low[1] > q.high[1] + CLOSE || q.low[1] > p.high[1] + CLOSE || p.low[2] > q.high[2] + CLOSE || q.low[2] > p.high[2] + CLOSE) continue
        if (p.one.kin !== undefined && p.one.kin === q.one.kin) continue
        this.looked++
        const touch = this.pair(p, q, world, Math.min(0.05, seconds))
        if (touch) touches.push(touch)
      }
    }
    if (this.since.size > 200) for (const [key, at] of this.since) if (this.now - at > 1) this.since.delete(key)
    for (const one of all) for (const end of one.ends) end.was = [...end.at]
    return touches
  }
  private pair(p: Box, q: Box, world: World, seconds: number): Touch | null {
    const a = p.one, b = q.one, found = meet(a, b)
    if (!found) return null
    const { k, how: { s, t, normal, at, gap } } = found, [a0, a1] = two(a), [b0, b1] = two(b)
    const speed = (e0: End, e1: End, x: number): Vec3 => e0 === e1 ? e0.v : between(e0.v, e1.v, x)
    const way = sub(speed(a0, a1, s), speed(b0, b1, t)), into = -dot(way, normal)
    // Already on their way apart: whoever is fired out of something is not stopped by it.
    if (into <= 0 && k === 0) return null
    const key = p.n < q.n ? p.n + ' ' + q.n : q.n + ' ' + p.n, was = this.since.get(key) ?? -9, fresh = this.now - was > APART && into > KNOCK
    this.since.set(key, this.now)
    /** How easily the point that was touched moves. */
    const light = (one: Solid, e0: End, e1: End, x: number) => one.firm ? 0 : e0 === e1 ? 1 / e0.weight : (1 - x) * (1 - x) / e0.weight + x * x / e1.weight
    let wa = light(a, a0, a1, s), wb = light(b, b0, b1, t)
    const springs = into > KNOCK ? Math.sqrt(a.springs * b.springs) : 0
    if (into > 0 && wa + wb > 0) {
      let push = (1 + springs) * into / (wa + wb)
      // A lean does not wake what lies still: then it is as good as a wall.
      if (a.asleep && push * wa < WAKES) wa = 0
      if (b.asleep && push * wb < WAKES) wb = 0
      push = wa + wb > 0 ? (1 + springs) * into / (wa + wb) : 0
      const give = (one: Solid, e0: End, e1: End, x: number, w: number, k: number) => {
        if (!w) return
        one.asleep = false
        if (e0 === e1) { e0.v = add(e0.v, normal, k * push / e0.weight); return }
        e0.v = add(e0.v, normal, k * push * (1 - x) / e0.weight); e1.v = add(e1.v, normal, k * push * x / e1.weight)
      }
      give(a, a0, a1, s, wa, 1); give(b, b0, b1, t, wb, -1)
    }
    p.stirs = !a.asleep; q.stirs = !b.asleep
    // Back to where they met, then on with what is left of the frame the way each goes now.
    const apart = Math.min(0.04, Math.max(0, CLOSE - gap)), sum = wa + wb, left = (1 - k) * seconds
    if (!a.firm && !a.asleep) this.place(a, k, left, normal, sum ? apart * wa / sum : apart, world)
    if (!b.firm && !b.asleep) this.place(b, k, left, normal, sum ? -apart * wb / sum : -apart, world)
    const touch: Touch = { a, b, at, normal, hard: Math.max(0, into), fresh }
    a.met?.(b, touch); b.met?.(a, touch)
    return touch
  }
  private place(one: Solid, k: number, left: number, normal: Vec3, aside: number, world: World) {
    for (const end of one.ends) {
      const to = add(add(between(end.was, end.at, k), normal, aside), end.v, left), wall = world.trace(end.was, to, end.radius)
      // Never pushed through a wall to get out of a toy.
      end.at = wall ? add(wall.point, wall.normal, 0.002) : to
    }
  }
}
