// A ball of fire on a cord (Conductor resonance-worlds/t-031): it hangs, swings and goes
// round as such a thing does when the hand that has it moves, and for whoever has never
// done it the trigger keeps it going round by itself, in time with the song. Pure numbers.
import { add, dot, long, sub, unit } from './world.ts'
import type { Vec3 } from './world.ts'

export const POI = { cord: 0.62, weight: 9.8, drag: 0.35, head: 0.055, fastest: 14, flower: 8, petals: 5 }

/** Turns a second: one to a beat, as long as an arm could do it. */
export function spinRate(bpm: number | null): number {
  let rate = (bpm ?? 72) / 60
  while (rate > 1.75) rate /= 2
  while (rate < 0.85) rate *= 2
  return rate
}
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** Round an axis through nothing. */
export function roundAxis(p: Vec3, axis: Vec3, turn: number): Vec3 {
  const c = Math.cos(turn), s = Math.sin(turn), over = cross(axis, p), k = dot(axis, p) * (1 - c)
  return [p[0] * c + over[0] * s + axis[0] * k, p[1] * c + over[1] * s + axis[1] * k, p[2] * c + over[2] * s + axis[2] * k]
}

export class Poi {
  at: Vec3; v: Vec3 = [0, 0, 0]
  private hand: Vec3
  constructor(hand: Vec3) { this.hand = [...hand]; this.at = [hand[0], hand[1] - POI.cord, hand[2]] }
  /** How fast it goes, beside the hand. */
  get fast() { return long(this.v) }
  /** `axis` with a `rate`: kept going round it by itself, so many turns a second. */
  step(seconds: number, hand: Vec3, axis: Vec3 | null = null, rate = 0) {
    const left = Math.min(0.1, Math.max(0, seconds)), parts = Math.max(1, Math.ceil(left / 0.004)), h = left / parts
    if (!h) return
    // Sent somewhere else with its owner, it hangs as it did.
    if (long(sub(hand, this.hand)) > 1.5) { this.at = add(this.at, sub(hand, this.hand)); this.hand = [...hand] }
    const from = this.hand, move: Vec3 = [(hand[0] - from[0]) / left, (hand[1] - from[1]) / left, (hand[2] - from[2]) / left]
    for (let i = 1; i <= parts; i++) {
      const held = add(from, move, h * i), v = this.v
      if (axis && rate) {
        const out = sub(this.at, held), flat = add(out, axis, -dot(out, axis)), n = long(flat) > 0.05 ? unit(flat) : unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), round = cross(axis, n), speed = rate * Math.PI * 2 * POI.cord, off = dot(out, axis), k = Math.min(1, 14 * h)
        for (const j of [0, 1, 2] as const) v[j] += (move[j]! + round[j]! * speed - axis[j]! * off * 6 - v[j]!) * k
      } else { v[1] -= POI.weight * h; const slow = Math.max(0, 1 - POI.drag * h); v[0] *= slow; v[1] *= slow; v[2] *= slow }
      this.at = add(this.at, v, h)
      const out = sub(this.at, held), far = long(out)
      if (far > POI.cord) {
        const n = unit(out), pull = dot(sub(v, move), n)
        this.at = add(held, n, POI.cord)
        if (pull > 0) this.v = add(v, n, -pull)
      }
      const fast = long(this.v)
      if (fast > POI.fastest) this.v = [this.v[0] * POI.fastest / fast, this.v[1] * POI.fastest / fast, this.v[2] * POI.fastest / fast]
    }
    this.hand = [...hand]
  }
}
