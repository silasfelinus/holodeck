// Telekinesis: picks up what floats about the city, carries it in front of the
// hand and lets it fly. Something thrown breaks on what it meets and is back at
// its own business a little later. Pure numbers.
import type { Vec3 } from './plan.ts'
import type { Solids } from './solids.ts'

export const GRIP = { reach: 60, spread: 0.985, near: 5, pull: 7, push: 9, throw: 24, weight: 7, away: 7, big: 1.1 }
/** `kind` and `index` say what it is; the client knows where the rest of them are. */
export type Loose = { kind: string; index: number; at: Vec3; way: Vec3; held: boolean; gone: number | null; spin: number; /** Drawn this much of its size, on its way down a hole. */ shrink?: number }
export type Candidate = { kind: string; index: number; at: Vec3; size: number }
export type LooseEvent = { kind: 'broke'; what: Loose; at: Vec3; normal: Vec3 } | { kind: 'hit'; what: Loose; other: Candidate; at: Vec3 }

export class Grip {
  readonly things: Loose[] = []
  /** Whether this one is away from its own business. */
  away(kind: string, index: number): Loose | null { return this.things.find(t => t.kind === kind && t.index === index) ?? null }
  aim(from: Vec3, way: Vec3, all: readonly Candidate[], solids: Solids): Candidate | null {
    let best: Candidate | null = null, most = -Infinity
    for (const c of all) {
      if (this.away(c.kind, c.index)) continue
      const d: Vec3 = [c.at[0] - from[0], c.at[1] - from[1], c.at[2] - from[2]], long = Math.hypot(...d) || 1, on = (d[0] * way[0] + d[1] * way[1] + d[2] * way[2]) / long
      // A big thing nearby fills more of the view, and is as easy to take as it looks.
      if (long > GRIP.reach || on < Math.cos(Math.min(0.5, Math.acos(GRIP.spread) + Math.atan(c.size / long)))) continue
      const score = on - long * 0.002
      if (score <= most || solids.trace(from, from.map((v, i) => v + d[i]! * 0.97) as Vec3)?.solid) continue
      most = score; best = c
    }
    return best
  }
  take(c: Candidate): Loose {
    const thing: Loose = { kind: c.kind, index: c.index, at: [...c.at], way: [0, 0, 0], held: true, gone: null, spin: 0 }
    this.things.push(thing)
    return thing
  }
  /** Carries it to a spot in front of the hand; a turn of the wrist swings it round. */
  carry(thing: Loose, hand: Vec3, way: Vec3, seconds: number, far = GRIP.near) {
    const dt = Math.min(0.05, Math.max(1e-4, seconds)), k = 1 - Math.exp(-dt * GRIP.pull), before = thing.at
    thing.at = before.map((v, i) => v + (hand[i]! + way[i]! * far - v) * k) as Vec3
    thing.way = thing.at.map((v, i) => (v - before[i]!) / dt) as Vec3
  }
  /** `push` is how fast the hand was moving, in metres a second, and where. */
  release(thing: Loose, way: Vec3, push: Vec3) {
    const hard = Math.hypot(...push)
    thing.held = false
    // Flung goes far, set down stays near.
    thing.way = hard > 0.9 ? way.map((v, i) => v * GRIP.throw + push[i]! * GRIP.push * 0.6) as Vec3 : thing.way.map(v => v * 0.6) as Vec3
  }
  step(now: number, seconds: number, solids: Solids, others: readonly Candidate[]): LooseEvent[] {
    const dt = Math.min(0.05, seconds), events: LooseEvent[] = []
    for (let i = this.things.length - 1; i >= 0; i--) {
      const t = this.things[i]!
      if (t.gone !== null) { if (now > t.gone) this.things.splice(i, 1); continue }
      if (t.held) { t.spin *= Math.exp(-dt * 3); continue }
      t.spin += dt * Math.min(6, Math.hypot(...t.way) * 0.3)
      t.way[1] -= GRIP.weight * dt
      const to = t.at.map((v, k) => v + t.way[k]! * dt) as Vec3, wall = solids.trace(t.at, to, 0.4)
      const other = others.find(o => (o.kind !== t.kind || o.index !== t.index) && !this.away(o.kind, o.index) && Math.hypot(o.at[0] - to[0], o.at[1] - to[1], o.at[2] - to[2]) < o.size + GRIP.big)
      t.at = to
      if (other) { events.push({ kind: 'hit', what: t, other, at: to }); t.gone = now + GRIP.away }
      else if (wall) { events.push({ kind: 'broke', what: t, at: wall.point, normal: wall.normal }); t.gone = now + GRIP.away }
      else if (Math.hypot(to[0], to[2]) > 170 || to[1] > 170) t.gone = now
    }
    return events
  }
}
