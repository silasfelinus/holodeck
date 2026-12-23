// Three villains who want to be famous too, each with a short game against you:
// one duels with drawn spells, one throws parcels to be thrown back, one has you
// shot at with things to pluck out of slowed air. Pure numbers in metres and
// seconds; the villain's place is given and the client draws what these say.
import { dice } from './plan.ts'
import type { Vec3 } from './plan.ts'
import { BEATEN_BY } from './runes.ts'
import type { Spell } from './runes.ts'

export const LIVES = 3
const SPELLS: readonly Spell[] = ['fire', 'stone', 'ice']
const gap = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

export type DuelEvent = { kind: 'begins'; spell: Spell } | { kind: 'won'; spell: Spell } | { kind: 'wrong'; spell: Spell } | { kind: 'hit'; spell: Spell } | { kind: 'over'; score: number }
/** The spell duel: he draws, and you draw what beats it before he is done. */
export class Duel {
  score = 0
  lives = LIVES
  over = false
  /** What he is drawing, and how much of it is there, 0 to 1. */
  spell: Spell | null = null
  drawn = 0
  private rest = 1.6
  private readonly roll: () => number
  constructor(seed: number) { this.roll = dice(seed) }
  /** How long he takes over a shape: less each time he is beaten. */
  get pace() { return Math.max(1.35, 4.4 * 0.93 ** this.score) }
  step(seconds: number): DuelEvent[] {
    if (this.over) return []
    const dt = Math.min(0.1, seconds)
    if (!this.spell) {
      this.rest -= dt
      if (this.rest > 0) return []
      this.spell = SPELLS[Math.floor(this.roll() * 3)]!; this.drawn = 0
      return [{ kind: 'begins', spell: this.spell }]
    }
    this.drawn += dt / this.pace
    if (this.drawn < 1) return []
    const events: DuelEvent[] = [{ kind: 'hit', spell: this.spell }]
    this.spell = null; this.rest = 1.3; this.lives--
    if (!this.lives) { this.over = true; events.push({ kind: 'over', score: this.score }) }
    return events
  }
  cast(spell: Spell): DuelEvent | null {
    const his = this.spell
    if (this.over || !his) return null
    if (BEATEN_BY[his] !== spell) { this.drawn = Math.min(0.97, this.drawn + 0.2); return { kind: 'wrong', spell } }
    this.score++; this.spell = null; this.rest = Math.max(0.6, 1.2 - this.score * 0.03)
    return { kind: 'won', spell }
  }
}

export type Parcel = { id: number; at: Vec3; way: Vec3; state: 'coming' | 'held' | 'sent'; born: number; look: number }
export type ReturnEvent = { kind: 'thrown'; parcel: Parcel } | { kind: 'hit'; at: Vec3 } | { kind: 'returned'; at: Vec3 } | { kind: 'over'; score: number }
export const PARCEL = { weight: 5, radius: 0.5, throw: 25, villain: 2, grab: 0.965 }
/** Return to Sender: he throws, you catch it in the air and he gets it back. */
export class Returns {
  score = 0
  lives = LIVES
  over = false
  readonly parcels: Parcel[] = []
  private clock = 0
  private next = 1.4
  private nextId = 1
  private readonly roll: () => number
  readonly villain: Vec3
  constructor(villain: Vec3, seed: number) { this.villain = villain; this.roll = dice(seed) }
  get every() { return Math.max(0.95, 2.7 * 0.96 ** this.score) }
  /** The parcel nearest to where this hand points, near enough to take. */
  aim(from: Vec3, way: Vec3): Parcel | null {
    let best: Parcel | null = null, most = PARCEL.grab
    for (const p of this.parcels) {
      if (p.state !== 'coming') continue
      const long = gap(p.at, from) || 1, on = ((p.at[0] - from[0]) * way[0] + (p.at[1] - from[1]) * way[1] + (p.at[2] - from[2]) * way[2]) / long
      // Close ones are easier to take.
      const score = on + Math.max(0, 0.05 - long * 0.008)
      if (score > most) { most = score; best = p }
    }
    return best
  }
  hold(p: Parcel) { p.state = 'held'; p.way = [0, 0, 0] }
  /** `way` is where the throw went; anything near him is helped along. */
  send(p: Parcel, way: Vec3) {
    const to: Vec3 = [this.villain[0] - p.at[0], this.villain[1] - p.at[1], this.villain[2] - p.at[2]], long = Math.hypot(...to) || 1, on = (to[0] * way[0] + to[1] * way[1] + to[2] * way[2]) / long
    const mix = on > 0.8 ? 0.92 : 0, d = way.map((v, i) => v * (1 - mix) + to[i]! / long * mix) as Vec3, size = Math.hypot(...d) || 1
    p.state = 'sent'; p.way = d.map(v => v / size * PARCEL.throw) as Vec3; p.born = this.clock
  }
  step(seconds: number, target: Vec3): ReturnEvent[] {
    if (this.over) return []
    const dt = Math.min(0.05, seconds), events: ReturnEvent[] = []
    this.clock += dt
    if (this.clock >= this.next) {
      this.next = this.clock + this.every
      const flight = Math.max(1.05, 2.1 * 0.975 ** this.score), at: Vec3 = [this.villain[0], this.villain[1] + 1, this.villain[2]], aim: Vec3 = [target[0] + (this.roll() - 0.5) * 0.5, target[1] - 0.15, target[2] + (this.roll() - 0.5) * 0.5]
      const parcel: Parcel = { id: this.nextId++, at, way: [(aim[0] - at[0]) / flight, (aim[1] - at[1]) / flight + PARCEL.weight * flight / 2, (aim[2] - at[2]) / flight], state: 'coming', born: this.clock, look: Math.floor(this.roll() * 3) }
      this.parcels.push(parcel); events.push({ kind: 'thrown', parcel })
    }
    for (let i = this.parcels.length - 1; i >= 0; i--) {
      const p = this.parcels[i]!
      if (p.state === 'held') continue
      if (p.state === 'coming') p.way[1] -= PARCEL.weight * dt
      const before = p.at
      p.at = p.at.map((v, k) => v + p.way[k]! * dt) as Vec3
      if (p.state === 'sent' && near(before, p.at, this.villain) < PARCEL.villain) { this.score++; events.push({ kind: 'returned', at: p.at }); this.parcels.splice(i, 1); continue }
      if (p.state === 'coming' && near(before, p.at, target) < PARCEL.radius) {
        events.push({ kind: 'hit', at: p.at }); this.parcels.splice(i, 1); this.lives--
        if (!this.lives) { this.over = true; events.push({ kind: 'over', score: this.score }); return events }
        continue
      }
      if (this.clock - p.born > 4 || p.at[1] < -1) this.parcels.splice(i, 1)
    }
    return events
  }
}

export type Shot = { id: number; at: Vec3; way: Vec3 }
export type PluckEvent = { kind: 'shot'; from: Vec3 } | { kind: 'plucked'; at: Vec3 } | { kind: 'hit'; at: Vec3 } | { kind: 'over'; score: number }
export const SHOT = { speed: 21, hand: 0.2, body: 0.24 }
/** Slowed time, and what is left of it. */
export const SLOW = { share: 0.1, lasts: 7, rests: 3 }
export class Slow {
  left = 1
  on = false
  /** `held` is the visitor asking for it. Returns how fast the world goes. */
  step(seconds: number, held: boolean): number {
    this.on = held && (this.on ? this.left > 0 : this.left > 0.12)
    this.left = Math.max(0, Math.min(1, this.left + seconds * (this.on ? -1 / SLOW.lasts : 1 / SLOW.rests)))
    return this.on ? SLOW.share : 1
  }
}
/** Hold That Thought: they shoot, and you take it out of the air. */
export class Pluck {
  score = 0
  lives = LIVES
  over = false
  readonly shots: Shot[] = []
  private clock = 0
  private next = 1.8
  private nextId = 1
  private readonly roll: () => number
  readonly villains: readonly Vec3[]
  constructor(villains: readonly Vec3[], seed: number) { this.villains = villains; this.roll = dice(seed) }
  get every() { return Math.max(0.34, 1.5 * 0.965 ** this.score) }
  /** `seconds` have already been slowed. `hands` are where the visitor's hands are; `head` their eyes. */
  step(seconds: number, head: Vec3, hands: readonly Vec3[]): PluckEvent[] {
    if (this.over) return []
    const dt = Math.min(0.05, seconds), events: PluckEvent[] = []
    this.clock += dt
    if (this.clock >= this.next) {
      this.next = this.clock + this.every
      // Within arm's reach of the head and chest, not always at them.
      const from = this.villains[Math.floor(this.roll() * this.villains.length)]!, aim: Vec3 = [head[0] + (this.roll() - 0.5) * 0.7, head[1] - 0.05 - this.roll() * 0.45, head[2] + (this.roll() - 0.5) * 0.7], long = gap(from, aim) || 1
      this.shots.push({ id: this.nextId++, at: [...from], way: aim.map((v, i) => (v - from[i]!) / long * SHOT.speed) as Vec3 })
      events.push({ kind: 'shot', from })
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]!, before = s.at
      s.at = s.at.map((v, k) => v + s.way[k]! * dt) as Vec3
      if (hands.some(hand => near(before, s.at, hand) < SHOT.hand)) { this.take(i); events.push({ kind: 'plucked', at: s.at }); continue }
      if (near(before, s.at, head) < SHOT.body || near(before, s.at, [head[0], head[1] - 0.45, head[2]]) < SHOT.body) {
        events.push({ kind: 'hit', at: s.at }); this.shots.splice(i, 1); this.lives--
        if (!this.lives) { this.over = true; events.push({ kind: 'over', score: this.score }); return events }
      } else if (gap(s.at, head) > 45) this.shots.splice(i, 1)
    }
    return events
  }
  private take(i: number) { this.score++; this.shots.splice(i, 1) }
  /** The page has no hands: a click takes the shot it points at, when that is close. */
  point(from: Vec3, way: Vec3): Shot | null {
    let best = -1, most = 0.985
    this.shots.forEach((s, i) => { const long = gap(s.at, from) || 1, on = s.at.reduce((n, v, k) => n + (v - from[k]!) * way[k]!, 0) / long; if (long < 5 && on > most) { most = on; best = i } })
    if (best < 0) return null
    const shot = this.shots[best]!
    this.take(best)
    return shot
  }
}
/** How near a step from here to there comes to a point. */
function near(a: Vec3, b: Vec3, p: Vec3): number {
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
  const t = dd ? Math.min(1, Math.max(0, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / dd)) : 0
  return Math.hypot(a[0] + d[0] * t - p[0], a[1] + d[1] * t - p[1], a[2] + d[2] * t - p[2])
}
