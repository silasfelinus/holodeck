// False Front Alley, the shooting gallery (owner direction 2026-12-23: "something
// that feels Logan's alleyish"): painted people swing up in a street that is only
// fronts. Whoever holds a weapon is crooked. Whoever holds the shopping is not, and
// what sort of animal they are says nothing about it: each kind comes as both. Pure
// numbers in metres and seconds, in the town's metres; range.ts has the ground.
import { dice } from '../superfamous/plan.ts'
import type { Vec3 } from './cast.ts'
import { BOTTLES, RANGE, SLOTS } from './range.ts'
import { DRAW } from './shootout.ts'
import type { Side } from './shootout.ts'

/** Who is painted on them, in the order of the sheet's columns (wasteCutouts.ts). The last has only an honest side. */
export const PAINTED = ['dog', 'cat', 'lizard', 'crow', 'hare', 'pig', 'koala'] as const
export type Painted = typeof PAINTED[number]
export const CUTOUT = { wide: 0.86, high: 1.86, strikes: 3, /** How quickly they swing up, and away. */ swing: 0.22 }
export type Cutout = { id: number; who: Painted; crooked: boolean; slot: number; /** Since it began to come up. */ t: number; /** How long it stands. */ stays: number; state: 'up' | 'hit' | 'away' }
export type GalleryEvent =
  | { kind: 'begins' } | { kind: 'wave'; n: number } | { kind: 'flips'; one: Cutout } | { kind: 'hit'; one: Cutout; at: Vec3; points: number; times: number } | { kind: 'wrong'; one: Cutout; at: Vec3 } | { kind: 'bang'; one: Cutout }
  | { kind: 'spared'; one: Cutout } | { kind: 'bottle'; n: number; at: Vec3 } | { kind: 'miss'; at: Vec3 } | { kind: 'over'; score: number; wave: number } | { kind: 'dry'; side: Side } | { kind: 'round'; side: Side; full: boolean } | { kind: 'left'; score: number }

export class Gallery {
  phase: 'waits' | 'on' | 'over' = 'waits'
  score = 0
  strikes = 0
  wave = 0
  /** Right ones in a row; each four make the next worth more. */
  streak = 0
  readonly rounds: Record<Side, number> = { left: DRAW.rounds, right: DRAW.rounds }
  readonly up: Cutout[] = []
  readonly bottles = new Set<number>(BOTTLES.map((_, i) => i))
  private readonly roll: () => number
  private queue: GalleryEvent[] = []
  private coming: { at: number; one: Omit<Cutout, 'id' | 't' | 'state'> }[] = []
  private t = 0
  private ids = 1
  private away = 0
  private readonly empty: Record<Side, number> = { left: 0, right: 0 }
  constructor(seed: number) { this.roll = dice(seed) }
  /** Whether somebody stands at the counter, or near enough. */
  static inside([x, , z]: Vec3) { return x > RANGE.front - 0.6 && x < RANGE.counter + 0.7 && Math.abs(z - RANGE.mid) < RANGE.half }
  get times() { return Math.min(4, 1 + Math.floor(this.streak / 4)) }
  /** How far up one is, 0 to 1. */
  static rise(one: Cutout) { const { swing } = CUTOUT; return one.state === 'up' ? Math.min(1, one.t / swing, Math.max(0, (one.stays + swing * 2 - one.t) / swing)) : one.state === 'hit' ? Math.max(0, 1 - one.t / 0.5) : 0 }

  fire(side: Side, from: Vec3, way: Vec3): { to: Vec3; hit: boolean } | null {
    if (this.rounds[side] <= 0) { this.empty[side] ||= 0.01; this.queue.push({ kind: 'dry', side }); return null }
    this.rounds[side]--
    const long = Math.hypot(...way) || 1, w = way.map(v => v / long) as Vec3, at = (t: number) => from.map((v, i) => v + w[i]! * t) as Vec3
    // Everything here faces the counter, so each is a plane at its own distance.
    const upon = (x: number) => { const t = (x - from[0]) / w[0]; return w[0] > 0.05 && t > 0 ? t : null }
    let least = upon(RANGE.end - 0.1) ?? 40, take: (() => void) | null = null
    if (this.phase !== 'on') { const { at: b, width, height } = RANGE.board, t = upon(b[0]); if (t !== null) { const [, y, z] = at(t); if (Math.abs(y - b[1]) < height / 2 && Math.abs(z - b[2]) < width / 2) { this.begin(); return { to: at(t), hit: true } } } }
    for (const n of this.bottles) { const [x, y, z] = BOTTLES[n]!, t = upon(x); if (t === null || t >= least) continue; const p = at(t); if (Math.abs(p[2] - z) < 0.09 && p[1] > y - 0.03 && p[1] < y + 0.34) { least = t; take = () => { this.bottles.delete(n); if (this.phase === 'on') this.score += 25; this.queue.push({ kind: 'bottle', n, at: p }) } } }
    for (const one of this.up) {
      if (one.state !== 'up' || Gallery.rise(one) < 0.55) continue
      const [x, y, z] = SLOTS[one.slot]!.at, t = upon(x)
      if (t === null || t >= least) continue
      const p = at(t), dz = Math.abs(p[2] - z), dy = p[1] - y
      if (dy > 0 && dy < CUTOUT.high && dz < (dy > 1.32 ? 0.27 : 0.36)) { least = t; take = () => this.struck(one, p) }
    }
    const to = at(least)
    if (take) (take as () => void)(); else this.queue.push({ kind: 'miss', at: to })
    return { to, hit: !!take }
  }
  private struck(one: Cutout, at: Vec3) {
    const early = Math.max(0, 1 - (one.t - CUTOUT.swing) / one.stays), { row } = SLOTS[one.slot]!
    one.state = 'hit'; one.t = 0
    if (!one.crooked) { this.queue.push({ kind: 'wrong', one, at }); this.strike(); return }
    const { times } = this, points = Math.round((100 + row * 25 + 50 * early) / 5) * 5 * times
    this.streak++; this.score += points
    this.queue.push({ kind: 'hit', one, at, points, times })
  }
  private strike() {
    this.streak = 0; this.strikes++
    if (this.strikes < CUTOUT.strikes) return
    this.phase = 'over'; this.t = 0; this.coming = []; for (const one of this.up) if (one.state === 'up') { one.state = 'away'; one.t = 0 }
    this.queue.push({ kind: 'over', score: this.score, wave: this.wave })
  }
  private begin() {
    this.phase = 'on'; this.score = this.strikes = this.wave = this.streak = 0; this.t = 0; this.up.length = 0; this.coming = []; this.fill()
    this.rounds.left = this.rounds.right = DRAW.rounds; this.empty.left = this.empty.right = 0
    this.queue.push({ kind: 'begins' })
  }
  private fill() { BOTTLES.forEach((_, i) => this.bottles.add(i)) }
  /** A handful at a time: more of them, further off and for less long. */
  private deal() {
    this.wave++; this.t = 0
    const { wave } = this, many = Math.min(5, 1 + Math.floor((wave + 1) / 3)), stays = Math.max(0.95, 2.6 * 0.94 ** wave), deep = wave < 4 ? 0 : wave < 8 ? 1 : 2, free = SLOTS.map((_, i) => i).filter(i => SLOTS[i]!.row <= deep)
    const honest = wave < 2 ? 0 : many === 1 ? (this.roll() < 0.3 ? 1 : 0) : 1 + Math.floor(this.roll() * (many - 1) * 0.7)
    let late = 0.5
    for (let i = 0; i < many; i++) {
      const crooked = i >= honest, slot = free.splice(Math.floor(this.roll() * free.length), 1)[0]!, who = PAINTED[Math.floor(this.roll() * (crooked ? 6 : 7))]!
      this.coming.push({ at: 0, one: { who, crooked, slot, stays: stays + SLOTS[slot]!.row * 0.12 } })
    }
    // Not all at once, and not the honest ones first.
    for (let i = this.coming.length - 1; i > 0; i--) { const k = Math.floor(this.roll() * (i + 1)), a = this.coming[i]!; this.coming[i] = this.coming[k]!; this.coming[k] = a }
    for (const one of this.coming) { one.at = late; late += Math.max(0.12, 0.7 - wave * 0.03) * this.roll() + 0.1 }
    if (wave % 5 === 0) this.fill()
    this.queue.push({ kind: 'wave', n: wave })
  }
  step(seconds: number, eyes: Vec3, down: Readonly<Record<Side, boolean>>): GalleryEvent[] {
    const dt = Math.min(0.05, seconds)
    this.t += dt
    for (const side of ['left', 'right'] as const) {
      if (this.empty[side] > 0) this.empty[side] += dt
      if (this.rounds[side] < DRAW.rounds && (down[side] || this.empty[side] > 0.45)) { this.empty[side] = 0; this.rounds[side] = DRAW.rounds; this.queue.push({ kind: 'round', side, full: true }) }
    }
    this.away = Gallery.inside(eyes) ? 0 : this.away + dt
    if (this.phase === 'on' && this.away > 3) { this.queue.push({ kind: 'left', score: this.score }); this.phase = 'waits'; this.coming = []; for (const one of this.up) { one.state = 'away'; one.t = 0 } }
    for (let i = this.coming.length - 1; i >= 0; i--) if (this.phase === 'on' && this.t >= this.coming[i]!.at) { const one: Cutout = { ...this.coming.splice(i, 1)[0]!.one, id: this.ids++, t: 0, state: 'up' }; this.up.push(one); this.queue.push({ kind: 'flips', one }) }
    for (const one of [...this.up]) {
      one.t += dt
      const gone = one.state === 'hit' ? one.t > 0.5 : one.state === 'away' ? one.t > 0.05 : one.t > one.stays + CUTOUT.swing * 2
      if (!gone) continue
      this.up.splice(this.up.indexOf(one), 1)
      if (one.state !== 'up' || this.phase !== 'on') continue
      if (one.crooked) { this.queue.push({ kind: 'bang', one }); this.strike() } else { this.streak++; this.score += 50; this.queue.push({ kind: 'spared', one }) }
    }
    if (this.phase === 'on' && !this.up.length && !this.coming.length && this.t > 0.6) this.deal()
    return this.queue.splice(0)
  }
}
