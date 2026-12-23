// The Dustwater Shooting Gallery (owner direction 2026-12-23: "the fun of a popup
// shooter experience, like a horror themed hogans alley"): five rounds of whatever comes
// up. The crooked have fire in their eyes. Whoever has the shopping is only a
// neighbour, and what sort of animal they are says nothing about it. Between the
// rounds everything is worth shooting; at the end something comes that is on nobody's
// list. Pure numbers in metres and seconds, in the town's metres; range.ts has the ground.
import { dice } from '../superfamous/plan.ts'
import type { Vec3 } from './cast.ts'
import { BOTTLES, RANGE, SLOTS } from './range.ts'
import { DRAW } from './shootout.ts'
import type { Side } from './shootout.ts'

/** Who comes up, in the order of the sheet's columns (wasteCutouts.ts). Two are never anything but crooked, and the last never is. */
export const CREATURES = ['hare', 'dog', 'crow', 'pig', 'cat', 'lizard', 'ghoul', 'maw', 'koala'] as const
export type Creature = typeof CREATURES[number]
/** What it is this time: out of the ground, painted on a board, or only somebody with the shopping. */
export type Mood = 'live' | 'painted' | 'honest'
export const CARD = { wide: 1.2, high: 1.5, hearts: 3, /** How quickly they are up, and gone. */ swing: 0.2 }
export const ROUNDS = 5
/** After which rounds everything is worth shooting, and for how long; how long a hand's gift lasts; and what the last of them takes. */
export const EXTRA = { after: [2, 4] as readonly number[], bonus: 11, magic: 6, thing: { hits: 12, seconds: 32, open: 1.5 } }
export type Target = { id: number; who: Creature | 'mark' | 'hand'; mood: Mood; slot: number; /** Since it began to come up. */ t: number; /** How long it stands. */ stays: number; /** Which way it goes, on a rail. */ way: 1 | -1; state: 'up' | 'hit' | 'away' }
export type GalleryEvent =
  | { kind: 'begins' } | { kind: 'round-starts'; n: number } | { kind: 'cleared'; n: number } | { kind: 'bonus' } | { kind: 'healed' } | { kind: 'pops'; one: Target } | { kind: 'hit'; one: Target; at: Vec3; points: number; times: number } | { kind: 'wrong'; one: Target; at: Vec3 } | { kind: 'bitten'; one: Target }
  | { kind: 'spared'; one: Target } | { kind: 'magic'; at: Vec3; struck: Target[] } | { kind: 'bottle'; n: number; at: Vec3 } | { kind: 'miss'; at: Vec3 } | { kind: 'thing' } | { kind: 'eye'; n: number; at: Vec3; left: number } | { kind: 'banished' } | { kind: 'over'; score: number; stars: number; won: boolean } | { kind: 'dry'; side: Side } | { kind: 'round'; side: Side; full: boolean } | { kind: 'left'; score: number }

export class Gallery {
  phase: 'waits' | 'on' | 'bonus' | 'thing' | 'rest' | 'over' = 'waits'
  score = 0
  hearts = CARD.hearts
  round = 0
  /** Rounds cleared, and one for the last of it. */
  stars = 0
  /** Right ones in a row; each four make the next worth more. */
  streak = 0
  best = 0
  /** Seconds left of dark magic: everything counts twice. */
  magic = 0
  /** What is left of a bonus round, or of the last of it. */
  left = 0
  readonly rounds: Record<Side, number> = { left: DRAW.rounds, right: DRAW.rounds }
  readonly up: Target[] = []
  readonly bottles = new Set<number>(BOTTLES.map((_, i) => i))
  /** What stands before the moon: how far up it is, which eyes are open, and what it can still take. */
  readonly thing = { up: 0, eyes: [] as { n: number; t: number }[], hits: 0, hurt: 0 }
  private readonly roll: () => number
  private queue: GalleryEvent[] = []
  private coming: { at: number; one: Omit<Target, 'id' | 't' | 'state'> }[] = []
  private cards = 0
  private t = 0
  private ids = 1
  private away = 0
  private then: 'round' | 'bonus' | 'thing' = 'round'
  private readonly empty: Record<Side, number> = { left: 0, right: 0 }
  constructor(seed: number) { this.roll = dice(seed) }
  /** Whether somebody stands at the counter, or near enough. */
  static inside([x, , z]: Vec3) { return x > RANGE.front - 0.6 && x < RANGE.counter + 0.7 && Math.abs(z - RANGE.mid) < RANGE.half }
  get times() { return Math.min(4, 1 + Math.floor(this.streak / 4)) * (this.magic > 0 ? 2 : 1) }
  get playing() { return this.phase !== 'waits' && this.phase !== 'over' }
  /** How far up one is, 0 to 1. */
  static rise(one: Target) { const { swing } = CARD; return one.state === 'up' ? Math.min(1, one.t / swing, Math.max(0, (one.stays + swing * 2 - one.t) / swing)) : one.state === 'hit' ? Math.max(0, 1 - one.t / 0.45) : 0 }
  /** Where its foot is now. */
  static foot(one: Target): Vec3 { const { at, run = 0 } = SLOTS[one.slot]!; return run ? [at[0], at[1], at[2] + one.way * run * (Math.min(1, one.t / (one.stays + CARD.swing * 2)) * 2 - 1)] : [...at] }
  /** The middle of one of its eyes. */
  eye(n: number): Vec3 { const { at, eyes, down } = RANGE.thing, [across, up] = eyes[n]!; return [at[0] - 0.12, at[1] + up - (1 - this.thing.up) * down, at[2] + across] }

  /** The button, by hand; or a shot at it, or at the board. */
  press(): boolean { if (this.playing) return false; this.begin(); return true }
  fire(side: Side, from: Vec3, way: Vec3): { to: Vec3; hit: boolean } | null {
    if (this.rounds[side] <= 0) { this.empty[side] ||= 0.01; this.queue.push({ kind: 'dry', side }); return null }
    this.rounds[side]--
    const long = Math.hypot(...way) || 1, w = way.map(v => v / long) as Vec3, at = (t: number) => from.map((v, i) => v + w[i]! * t) as Vec3
    if (!this.playing) { const b = RANGE.button, t = b.reduce((n, v, i) => n + (v - from[i]!) * w[i]!, 0), p = at(t); if (t > 0 && Math.hypot(...p.map((v, i) => v - b[i]!)) < 0.16) { this.begin(); return { to: p, hit: true } } }
    if (!this.playing) { const { at: b, wide } = RANGE.start, t = (b[0] - from[0]) / w[0], p = at(t); if (w[0] > 0.05 && Math.hypot(p[1] - b[1], p[2] - b[2]) < wide / 2) { this.begin(); return { to: p, hit: true } } }
    // Everything here faces the counter, so each is a plane at its own distance.
    const upon = (x: number) => { const t = (x - from[0]) / w[0]; return w[0] > 0.05 && t > 0 ? t : null }
    let least = upon(RANGE.end - 0.1) ?? 40, take: (() => void) | null = null
    if (!this.playing) { const { at: b, width, height } = RANGE.board, t = upon(b[0]); if (t !== null) { const [, y, z] = at(t); if (Math.abs(y - b[1]) < height / 2 && Math.abs(z - b[2]) < width / 2) { this.begin(); return { to: at(t), hit: true } } } }
    if (this.phase === 'thing') for (const { n } of this.thing.eyes) { const e = this.eye(n), t = upon(e[0]); if (t === null) continue; const p = at(t); if (Math.hypot(p[1] - e[1], p[2] - e[2]) < 0.5) { least = t; take = () => this.blind(n, p) } }
    for (const n of this.bottles) { const [x, y, z] = BOTTLES[n]!, t = upon(x); if (t === null || t >= least) continue; const p = at(t); if (Math.abs(p[2] - z) < 0.1 && p[1] > y - 0.03 && p[1] < y + 0.34) { least = t; take = () => { this.bottles.delete(n); if (this.playing) this.score += 25 * this.times; this.queue.push({ kind: 'bottle', n, at: p }) } } }
    for (const one of this.up) {
      if (one.state !== 'up' || Gallery.rise(one) < 0.5) continue
      const [x, y, z] = Gallery.foot(one), { size } = SLOTS[one.slot]!, t = upon(x)
      if (t === null || t >= least) continue
      const p = at(t), dz = Math.abs(p[2] - z) / size, dy = (p[1] - y) / size
      if (one.who === 'mark' ? Math.hypot(dz, dy) < 0.5 : one.who === 'hand' ? dy > -0.05 && dy < 1.95 && dz < 0.4 : dy > -0.05 && dy < 1.38 && dz < (dy > 0.72 ? 0.36 : 0.5)) { least = t; take = () => this.struck(one, p) }
    }
    const to = at(least)
    if (take) (take as () => void)(); else { this.streak = 0; this.queue.push({ kind: 'miss', at: to }) }
    return { to, hit: !!take }
  }
  private struck(one: Target, at: Vec3) {
    one.state = 'hit'
    const early = Math.max(0, 1 - (one.t - CARD.swing) / one.stays), { row } = SLOTS[one.slot]!; one.t = 0
    if (one.mood === 'honest') { this.queue.push({ kind: 'wrong', one, at }); this.hurt(); return }
    if (one.who === 'hand') {
      // What it was reaching for, it lets go; and everything crooked goes with it.
      this.magic = EXTRA.magic; const struck = this.up.filter(o => o.state === 'up' && o.mood !== 'honest' && o.who !== 'mark')
      this.queue.push({ kind: 'magic', at, struck }); for (const o of struck) { o.state = 'hit'; o.t = 0; this.pay(o, Gallery.foot(o), 100) }
      this.pay(one, at, 200); return
    }
    this.pay(one, at, one.who === 'mark' ? 300 : 100 + row * 25 + Math.round(early * 10) * 5)
  }
  private pay(one: Target, at: Vec3, worth: number) { const { times } = this, points = worth * times; this.streak++; this.best = Math.max(this.best, this.streak); this.score += points; this.queue.push({ kind: 'hit', one, at, points, times }) }
  private blind(n: number, at: Vec3) {
    const { thing } = this
    thing.eyes = thing.eyes.filter(eye => eye.n !== n); thing.hits--; thing.hurt = 0.35; this.streak++; this.score += 150 * this.times
    this.queue.push({ kind: 'eye', n, at, left: thing.hits })
    if (thing.hits > 0) return
    this.score += 2500; this.stars = ROUNDS; this.queue.push({ kind: 'banished' }); this.end(true)
  }
  private hurt() { this.streak = 0; if (--this.hearts <= 0) this.end(false) }
  private end(won: boolean) { this.phase = 'over'; this.t = 0; this.magic = 0; this.thing.eyes = []; this.clear(); this.queue.push({ kind: 'over', score: this.score, stars: this.stars, won }) }
  private clear() { this.coming = []; for (const one of this.up) if (one.state === 'up') { one.state = 'away'; one.t = 0 } }
  private begin() {
    this.score = this.streak = this.best = this.stars = this.round = this.magic = 0; this.hearts = CARD.hearts; this.up.length = 0; this.coming = []; this.thing.up = 0; this.thing.eyes = []
    this.rounds.left = this.rounds.right = DRAW.rounds; this.empty.left = this.empty.right = 0; this.queue.push({ kind: 'begins' }); this.rest('round', 1.1)
  }
  /** A breath, and what comes after it. */
  private rest(then: 'round' | 'bonus' | 'thing', seconds = 2.4) { this.phase = 'rest'; this.then = then; this.left = seconds; this.clear(); BOTTLES.forEach((_, i) => this.bottles.add(i)) }
  private go() {
    this.t = 0
    if (this.then === 'round') { this.phase = 'on'; this.round++; this.cards = 7 + this.round * 3; this.queue.push({ kind: 'round-starts', n: this.round }) }
    else if (this.then === 'bonus') { this.phase = 'bonus'; this.left = EXTRA.bonus; this.queue.push({ kind: 'bonus' }) }
    else { this.phase = 'thing'; this.left = EXTRA.thing.seconds; this.thing.hits = EXTRA.thing.hits; this.thing.up = 0; this.queue.push({ kind: 'thing' }) }
  }
  /** Places nobody is in, of some kinds, no further off than `deep`. */
  private places(kinds: readonly string[], deep: number) { return SLOTS.map((_, i) => i).filter(i => kinds.includes(SLOTS[i]!.how) && SLOTS[i]!.row <= deep && !this.up.some(o => o.slot === i) && !this.coming.some(o => o.one.slot === i)) }
  private draw(kinds: readonly string[], deep: number, honest: boolean, stays: number, at: number) {
    const free = this.places(kinds, deep); if (!free.length) return
    const slot = free[Math.floor(this.roll() * free.length)]!, { how, row } = SLOTS[slot]!
    // Two of them hold no shopping, and one of them holds nothing else.
    const who = CREATURES[Math.floor(this.roll() * (honest ? 7 : 8))]!, one = honest && who === 'ghoul' ? 'koala' : who
    this.coming.push({ at, one: { who: one, mood: honest ? 'honest' : how === 'hatch' ? 'live' : 'painted', slot, stays: stays + row * 0.12 + (how === 'rail' ? 0.9 : 0), way: this.roll() < 0.5 ? 1 : -1 } })
  }
  /** A handful at a time: more of them, further off and for less long. */
  private deal() {
    this.t = 0
    const { round } = this, many = Math.min(this.cards, 1 + Math.floor(this.roll() * (1 + round * 0.75))), stays = 2.35 - round * 0.24, deep = round < 2 ? 1 : 2, kinds = round < 2 ? ['hatch', 'window'] : ['hatch', 'hatch', 'window', 'rail']
    let late = 0.25
    for (let i = 0; i < many; i++) { this.draw(kinds, deep, this.roll() < (round < 2 ? 0.18 : 0.32), stays, late); late += 0.12 + this.roll() * (0.75 - round * 0.07) }
    this.cards -= many
    if (this.roll() < 0.24) this.extra('mark', late * this.roll()); if (round > 1 && this.roll() < 0.2 && this.magic <= 0) this.extra('hand', late)
  }
  private extra(who: 'mark' | 'hand', at: number) { const free = this.places([who === 'mark' ? 'post' : 'earth'], 2); if (free.length) this.coming.push({ at, one: { who, mood: 'live', slot: free[Math.floor(this.roll() * free.length)]!, stays: who === 'mark' ? 1.7 : 2.2, way: 1 } }) }

  step(seconds: number, eyes: Vec3, down: Readonly<Record<Side, boolean>>): GalleryEvent[] {
    const dt = Math.min(0.05, seconds)
    this.t += dt; this.magic = Math.max(0, this.magic - dt); this.thing.hurt = Math.max(0, this.thing.hurt - dt)
    for (const side of ['left', 'right'] as const) {
      if (this.empty[side] > 0) this.empty[side] += dt
      if (this.rounds[side] < DRAW.rounds && (down[side] || this.empty[side] > 0.45)) { this.empty[side] = 0; this.rounds[side] = DRAW.rounds; this.queue.push({ kind: 'round', side, full: true }) }
    }
    this.away = Gallery.inside(eyes) ? 0 : this.away + dt
    if (this.playing && this.away > 3) { this.queue.push({ kind: 'left', score: this.score }); this.phase = 'waits'; this.thing.eyes = []; this.clear() }
    for (let i = this.coming.length - 1; i >= 0; i--) if (this.t >= this.coming[i]!.at) { const one: Target = { ...this.coming.splice(i, 1)[0]!.one, id: this.ids++, t: 0, state: 'up' }; this.up.push(one); this.queue.push({ kind: 'pops', one }) }
    for (const one of [...this.up]) {
      one.t += dt
      const gone = one.state === 'hit' ? one.t > 0.45 : one.state === 'away' ? one.t > 0.05 : one.t > one.stays + CARD.swing * 2
      if (!gone) continue
      this.up.splice(this.up.indexOf(one), 1)
      if (one.state !== 'up' || !this.playing || this.phase === 'bonus' || one.who === 'mark' || one.who === 'hand') continue
      if (one.mood === 'honest') { this.score += 50 * this.times; this.queue.push({ kind: 'spared', one }) } else { this.queue.push({ kind: 'bitten', one }); this.hurt() }
    }
    const quiet = !this.up.length && !this.coming.length
    if (this.phase === 'rest') { this.left -= dt; if (this.left <= 0) this.go() }
    else if (this.phase === 'on' && quiet && this.t > 0.45) {
      if (this.cards > 0) this.deal()
      else { this.stars = this.round - (this.round === ROUNDS ? 1 : 0); this.queue.push({ kind: 'cleared', n: this.round }); this.rest(this.round === ROUNDS ? 'thing' : EXTRA.after.includes(this.round) ? 'bonus' : 'round') }
    } else if (this.phase === 'bonus') {
      this.left -= dt
      if (this.left > 0.8 && this.coming.length < 2 && this.up.length < 5) { if (this.roll() < 0.3) this.extra('mark', this.t + 0.1); this.draw(['hatch', 'window', 'rail'], 2, false, 1.5, this.t + 0.1 + this.roll() * 0.35) }
      if (this.left <= 0) { if (this.hearts < CARD.hearts) { this.hearts++; this.queue.push({ kind: 'healed' }) } this.rest('round') }
    } else if (this.phase === 'thing') {
      const { thing } = this; this.left -= dt; thing.up = Math.min(1, thing.up + dt / 2.2)
      for (const eye of [...thing.eyes]) if ((eye.t += dt) > EXTRA.thing.open) thing.eyes.splice(thing.eyes.indexOf(eye), 1)
      // Two at a time once it is angry; and it has sent a few of the others ahead.
      if (thing.up >= 1 && thing.eyes.length < (thing.hits < 7 ? 2 : 1)) { const shut = RANGE.thing.eyes.map((_, i) => i).filter(i => !thing.eyes.some(eye => eye.n === i)); thing.eyes.push({ n: shut[Math.floor(this.roll() * shut.length)]!, t: -0.15 }) }
      if (thing.up >= 1 && this.up.length + this.coming.length < 1 && this.roll() < dt * 0.55) this.draw(['hatch'], 1, false, 1.9, this.t)
      if (this.left <= 0) this.end(false)
    }
    if (this.phase === 'over' || this.phase === 'waits') this.thing.up = Math.max(0, this.thing.up - dt / 0.8)
    return this.queue.splice(0)
  }
}
