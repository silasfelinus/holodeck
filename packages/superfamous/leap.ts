// Frog leaping (owner direction 2026-12-22): point at where you want to be, and
// spring there in an arc. Frogs stick to walls. Lily Pads is its game. Pure
// numbers; units are metres and seconds.
import { dice } from './plan.ts'
import type { Vec3 } from './plan.ts'
import type { Solids } from './solids.ts'
import { blinkTo } from './wild.ts'

/** `weight` is how hard a frog falls: a leap is quick, or it is a balloon ride. `off`: how far from a wall it hangs, for the sake of its eyes. */
export const LEAP = { reach: 44, clings: 6, near: 0.98, weight: 22, off: 0.85 }
export type Perch = { at: Vec3; wall: Vec3 | null }
/** Where a leap this way ends, eyes: on what is pointed at, on a wall, or on one of the `pads` it nearly points at. */
export function perch(solids: Solids, eyes: Vec3, from: Vec3, way: Vec3, tall: number, pads: readonly Vec3[] = []): Perch {
  let best: Vec3 | null = null, most = LEAP.near
  for (const pad of pads) {
    const d = pad.map((v, i) => v - from[i]!) as Vec3, far = Math.hypot(...d) || 1, along = (d[0] * way[0] + d[1] * way[1] + d[2] * way[2]) / far
    if (far < LEAP.reach && along > most) { most = along; best = pad }
  }
  if (best) return { at: [best[0], best[1] + tall, best[2]], wall: null }
  const hit = solids.trace(from, from.map((v, i) => v + way[i]! * LEAP.reach) as Vec3), at = blinkTo(solids, eyes, from, way, tall)
  // High enough on a wall to hang there, and not at the lip of a roof.
  if (hit?.solid && Math.abs(hit.normal[1]) < 0.5 && hit.point[1] > tall + 0.8 && at[1] - tall < hit.point[1] - 0.6) return { at: [hit.point[0] + hit.normal[0] * LEAP.off, hit.point[1], hit.point[2] + hit.normal[2] * LEAP.off], wall: hit.normal }
  // Pointed at the sky: there is still only one way that ends.
  return { at: [at[0], solids.under(at[0], at[2], at[1] - tall) + tall, at[2]], wall: null }
}
/** How high over the higher end a leap goes, when nothing is in its way. */
const bowOf = (from: Vec3, to: Vec3) => 0.8 + Math.hypot(to[0] - from[0], to[2] - from[2]) * 0.09
/** The speed that carries eyes from here to there, `over` the higher end of the two. */
export function spring(from: Vec3, to: Vec3, over = bowOf(from, to)): { speed: Vec3; seconds: number } {
  const w = LEAP.weight, dx = to[0] - from[0], dz = to[2] - from[2], top = Math.max(from[1], to[1]) + over, up = Math.sqrt(2 * w * (top - from[1])), seconds = up / w + Math.sqrt(2 * (top - to[1]) / w)
  return { speed: [dx / seconds, up + w / 144, dz / seconds], seconds }
}
/** Where that leap is after `t` of its way, for the line that shows it. */
export function bow(from: Vec3, to: Vec3, t: number, over = bowOf(from, to)): Vec3 {
  const { speed, seconds } = spring(from, to, over), s = t * seconds
  return [from[0] + speed[0] * s, from[1] + speed[1] * s - LEAP.weight * s * s / 2, from[2] + speed[2] * s]
}
/** How high to leap so as not to meet a sign or a roof's edge on the way: as usual, flatter, or over it. */
export function clear(solids: Solids, from: Vec3, to: Vec3, tall: number): number {
  const usual = bowOf(from, to)
  for (const over of [usual, 0.4, usual + 2.5, usual + 6, usual + 11]) {
    let last = from, free = true
    // Its last stretch is spent coming down on the place, or against the wall.
    for (let i = 1; i < 11 && free; i++) { const at = bow(from, to, i / 11, over); free = [0.1, 0.5, 0.92].every(h => !solids.trace([last[0], last[1] - tall * h, last[2]], [at[0], at[1] - tall * h, at[2]], 0.3)?.solid); last = at }
    if (free) return over
  }
  return usual
}

/** A hand's own trembling is not aiming, and a hand that opens jerks. */
export const STEADY = { calm: 0.09, quick: 0.12, back: 0.09 }
export class Steady<T> {
  private way: Vec3 | null = null
  private readonly kept: { at: number; what: T }[] = []
  /** Where the hand points, without the tremble: small turns are eased, large ones followed at once. */
  ease(way: Vec3, seconds: number): Vec3 {
    if (!this.way) return this.way = [...way]
    const far = Math.hypot(way[0] - this.way[0], way[1] - this.way[1], way[2] - this.way[2]), k = 1 - Math.exp(-seconds / STEADY.calm * (1 + far / STEADY.quick * 6)), to = this.way.map((v, i) => v + (way[i]! - v) * k) as Vec3, long = Math.hypot(...to) || 1
    return this.way = to.map(v => v / long) as Vec3
  }
  keep(what: T, now: number) { this.kept.push({ at: now, what }); while (this.kept.length > 1 && now - this.kept[1]!.at >= STEADY.back) this.kept.shift() }
  /** What it was at just before the hand opened. */
  take(): T | null { const first = this.kept[0]?.what ?? null; this.forget(); return first }
  forget() { this.way = null; this.kept.length = 0 }
}

export type Pad = { id: number; at: Vec3; fuse: number; long: number; mine: boolean }
export type PadEvent = { kind: 'landed'; at: Vec3 } | { kind: 'sunk'; at: Vec3 } | { kind: 'wet'; at: Vec3 } | { kind: 'over'; score: number }
export const PADS = { lives: 3, most: 3, wide: 1.7, idle: 15 }
/** Lily Pads: they turn up on streets and roofs, and sink whether you are on them or not. */
export class Pads {
  score = 0
  lives = PADS.lives
  over = false
  readonly pads: Pad[] = []
  private nextId = 1
  /** Seconds since the last leap: a frog that only sits is no show. */
  private sat = 0
  private readonly roll: () => number
  private readonly solids: Solids
  constructor(solids: Solids, seed: number) { this.solids = solids; this.roll = dice(seed) }
  private place(feet: Vec3): Vec3 | null {
    const far = Math.min(30, 13 + this.score * 0.6), eyes: Vec3 = [feet[0], feet[1] + 1.7, feet[2]]
    for (let i = 0; i < 40; i++) {
      const a = this.roll() * 6.28, long = 6 + this.roll() * (far - 6), x = feet[0] + Math.sin(a) * long, z = feet[2] + Math.cos(a) * long, y = this.solids.under(x, z, this.roll() < 0.5 ? feet[1] + 8 : feet[1] + 0.5)
      if (Math.abs(x) > 135 || Math.abs(z) > 135 || !this.solids.free([x, y + 1.4, z], 1.1) || this.pads.some(p => Math.hypot(p.at[0] - x, p.at[2] - z) < 4) || this.solids.trace(eyes, [x, y + 1, z])?.solid) continue
      // Whole pads only: every side of it has something under it.
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([p, q]) => this.solids.under(x + p! * 1.1, z + q! * 1.1, y + 0.1, 0) !== y)) continue
      return [x, y, z]
    }
    return null
  }
  /** `landed` on the frame somebody's feet come down from a leap. */
  step(seconds: number, feet: Vec3, landed: boolean): PadEvent[] {
    if (this.over) return []
    const dt = Math.min(0.05, seconds), events: PadEvent[] = []
    while (this.pads.filter(p => !p.mine).length < PADS.most) {
      const at = this.place(feet)
      if (!at) break
      const long = Math.max(4.5, 10 * 0.975 ** this.score) + this.pads.length * 1.5
      this.pads.push({ id: this.nextId++, at, fuse: long, long, mine: false })
    }
    this.sat = landed ? 0 : this.sat + dt
    if (this.sat > PADS.idle) { this.sat = 0; this.lives--; events.push({ kind: 'sunk', at: [...feet] }) }
    if (landed) {
      const on = this.pads.find(p => Math.hypot(p.at[0] - feet[0], p.at[2] - feet[2]) < PADS.wide && Math.abs(p.at[1] - feet[1]) < 0.8)
      if (!on) { this.lives--; events.push({ kind: 'wet', at: [...feet] }) }
      else if (!on.mine) { for (const p of this.pads) p.mine = false; on.mine = true; on.fuse = on.long = Math.max(2.4, 4.5 * 0.98 ** this.score); this.score++; events.push({ kind: 'landed', at: on.at }) }
    }
    for (let i = this.pads.length - 1; i >= 0; i--) {
      const pad = this.pads[i]!
      pad.fuse -= dt
      if (pad.fuse > 0) continue
      this.pads.splice(i, 1)
      // One that nobody reached costs nothing: there are others.
      if (pad.mine && Math.hypot(pad.at[0] - feet[0], pad.at[2] - feet[2]) < PADS.wide && Math.abs(pad.at[1] - feet[1]) < 0.8) { this.lives--; events.push({ kind: 'sunk', at: pad.at }) }
    }
    if (this.lives <= 0) { this.over = true; events.push({ kind: 'over', score: this.score }) }
    return events
  }
}
