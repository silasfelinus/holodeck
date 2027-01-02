// Holding on and letting go. A closing hand takes an item; a quick tap keeps it there
// with an open hand, and a hand that stays closed lets go of it by opening, as hands do.
// What is let go of flies with whatever the hand was doing, bounces and comes to rest.
// Pure numbers.
import { add, dot, long, reflect } from './world.ts'
import type { Vec3, World } from './world.ts'
import { PLAIN } from './stuff.ts'
import type { Stuff } from './stuff.ts'

/** A grip shorter than this is a tap: it takes, and keeps. */
export const TAP = 0.35
export class Grasp {
  private down = false
  private since = 0
  private took = false
  /** Every frame: whether the hand is closed, the time in seconds, and whether there is something in it. */
  step(closed: boolean, now: number, full: boolean): 'take' | 'drop' | null {
    if (closed === this.down) return null
    this.down = closed
    if (closed) { this.since = now; this.took = !full; return full ? null : 'take' }
    if (!full) return null
    // The tap that took it hold of it keeps it.
    return this.took && now - this.since < TAP ? null : 'drop'
  }
  /** Something else has the hand now: whatever it was doing with its grip is forgotten. */
  forget(closed = false) { this.down = closed; this.took = false; this.since = -9 }
}

export const LOOSE = { radius: 0.13, weight: 9.8, springs: 0.46, drag: 0.6, most: 12, fastest: 16, reach: 0.38, far: 4 }
/** An item lying about, or on its way there. */
export type Body = { at: Vec3; v: Vec3; /** Turns a second while it flies. */ spin: number; /** 0 in the air, 1 when it has come to rest. */ rest: number; squash: number; /** On something just now, which turns what is round. */ low?: boolean }
export const thrown = (at: Vec3, v: Vec3): Body => { const fast = long(v), k = fast > LOOSE.fastest ? LOOSE.fastest / fast : 1; return { at: [...at], v: [v[0] * k, v[1] * k, v[2] * k], spin: Math.min(3, fast * 0.35), rest: 0, squash: 0 } }
/** True on the frame it lands hard enough to be heard. */
export function fall(body: Body, seconds: number, world: World, radius = LOOSE.radius, stuff: Stuff = PLAIN): boolean {
  body.squash = Math.max(0, body.squash - seconds * 5)
  if (body.rest >= 1) return false
  let left = Math.min(0.05, seconds), landed = false
  body.low = false
  body.v[1] -= LOOSE.weight * left
  for (let part = 0; part < 3 && left > 1e-5; part++) {
    const to = add(body.at, body.v, left), wall = world.trace(body.at, to, radius)
    if (!wall) { body.at = to; break }
    body.at = add(wall.point, wall.normal, 0.002); left *= 1 - wall.at
    const into = -dot(body.v, wall.normal)
    body.v = reflect(body.v, wall.normal, into > 1.2 ? stuff.springs : 0)
    if (into > 1.2) { landed = true; body.squash = Math.min(1, into / 9); body.spin *= 0.6 }
    // Lying on something: it slides to a stop, rolls to one, or goes on down what is too steep for it.
    const up = wall.normal[1]
    if (up > 0.6) {
      const rub = Math.max(0, 1 - stuff.grip * Math.min(0.05, seconds))
      body.low = true; body.v[0] *= rub; body.v[2] *= rub
      if (long(body.v) < stuff.still && Math.sqrt(Math.max(0, 1 - up * up)) <= up * stuff.holds) { body.rest = Math.min(1, body.rest + seconds * 4 + 0.05); body.v = [0, 0, 0]; body.spin = 0 }
    }
  }
  return landed
}
/** How fast a hand moves, from where it was over the last few frames. */
export class Swing {
  private readonly was: { at: Vec3; now: number }[] = []
  add(at: Vec3, now: number) { this.was.push({ at: [...at], now }); while (this.was.length > 2 && now - this.was[0]!.now > 0.1) this.was.shift() }
  get v(): Vec3 { const a = this.was[0], b = this.was.at(-1); if (!a || !b || b.now - a.now < 0.008) return [0, 0, 0]; const k = 1 / (b.now - a.now); return [(b.at[0] - a.at[0]) * k, (b.at[1] - a.at[1]) * k, (b.at[2] - a.at[2]) * k] }
  clear() { this.was.length = 0 }
}
