// Rush Hour: a street that makes itself up as fast as you can run it (owner
// direction 2026-12-22: "Super speed: dodging object as you run through rapidly
// generated streets for leaderboard"). Lean, duck and jump; the closer the miss,
// the better. Pure numbers: x is across the street, y up, z ahead of the start.
import { dice } from './plan.ts'

export const RUSH = { half: 4, start: 15, most: 44, gain: 0.011, lives: 3, jump: 6.6, weight: 15, sight: 170, body: 0.3 }
export type Thing = 'taxi' | 'cat' | 'fence' | 'banner' | 'drone' | 'crate'
/** Half its width, how far off the street it starts and ends, and half its depth. */
export const THINGS: Record<Thing, { half: number; low: number; high: number; deep: number }> = {
  taxi: { half: 1, low: 0, high: 1.75, deep: 2.1 }, cat: { half: 1, low: 0, high: 4, deep: 0.9 }, fence: { half: 4.6, low: 0, high: 0.72, deep: 0.25 },
  banner: { half: 4.6, low: 1.22, high: 2.5, deep: 0.15 }, drone: { half: 0.5, low: 1.25, high: 2.05, deep: 0.5 }, crate: { half: 0.75, low: 0, high: 1.2, deep: 0.75 },
}
export type Obstacle = { id: number; kind: Thing; x: number; z: number; drift: number; done: boolean; hit: boolean }
export type RushEvent = { kind: 'hit'; thing: Thing } | { kind: 'close'; thing: Thing; points: number } | { kind: 'over'; score: number }

export class Rush {
  metres = 0
  bonus = 0
  lives = RUSH.lives
  speed = RUSH.start
  over = false
  seconds = 0
  readonly things: Obstacle[] = []
  private made = 46
  private nextId = 1
  /** Where the way through was at the last row, so that the next one can be got to. */
  private gap = 0
  private sore = 0
  private readonly roll: () => number
  constructor(seed: number) { this.roll = dice(seed); this.grow() }
  get score() { return Math.round(this.metres + this.bonus) }
  private put(kind: Thing, x: number, z: number, drift = 0) { this.things.push({ id: this.nextId++, kind, x, z, drift, done: false, hit: false }) }
  private grow() {
    const r = this.roll
    while (this.made < this.metres + RUSH.sight) {
      const z = this.made, fast = this.speedAt(z), what = r()
      // Time to see it and move, less of it the further you get.
      const pause = Math.max(0.62, 1.25 - z / 2600)
      if (what < 0.17) this.put('fence', 0, z)
      else if (what < 0.32 && z > 160) this.put('banner', 0, z)
      else {
        // A row with a way through, wide enough and near enough to the last one.
        const reach = Math.min(RUSH.half, 5.2 * pause), wide = Math.max(1.15, 1.7 - z / 5000)
        this.gap = Math.max(-RUSH.half + 0.7, Math.min(RUSH.half - 0.7, this.gap + (r() * 2 - 1) * reach))
        for (let x = -RUSH.half - 0.4; x <= RUSH.half + 0.4; x += 1.9 + r() * 1.3) {
          const kind = r() < 0.42 ? 'taxi' : r() < 0.4 ? 'cat' : r() < 0.5 ? 'drone' : 'crate'
          if (Math.abs(x - this.gap) < THINGS[kind].half + wide) continue
          if (r() < 0.82) this.put(kind, x, z + (r() - 0.5) * 3, kind === 'drone' && r() < 0.5 ? (r() - 0.5) * 0.7 : 0)
        }
      }
      this.made += fast * pause
    }
  }
  speedAt(metres: number) { return Math.min(RUSH.most, RUSH.start + metres * RUSH.gain) }
  /** Where something is across the street right now: a drone slides over as you come. */
  across(t: Obstacle) { return t.x + t.drift * Math.max(0, t.z - this.metres) * 0.05 }
  /** One frame. `head` is where the runner's head is: across the street and above it, and `feet` how far their feet are off it. */
  step(seconds: number, head: { x: number; y: number }, feet: number): RushEvent[] {
    if (this.over) return []
    const dt = Math.min(0.05, Math.max(0, seconds)), events: RushEvent[] = [], before = this.metres
    this.seconds += dt; this.sore = Math.max(0, this.sore - dt)
    // A knock slows you down, and the legs come back.
    this.speed += (this.speedAt(this.metres) - this.speed) * (1 - Math.exp(-dt / 0.8))
    this.metres += this.speed * dt
    for (const t of this.things) {
      if (t.done) continue
      const size = THINGS[t.kind], x = this.across(t)
      if (this.metres < t.z - size.deep - 0.2) continue
      const aside = Math.abs(head.x - x) - size.half, inside = before < t.z + size.deep
      if (inside && !t.hit && aside < RUSH.body && feet < size.high - 0.05 && head.y + 0.1 > size.low) {
        t.hit = true
        if (this.sore) continue
        this.lives--; this.sore = 1.1; this.speed *= 0.45
        events.push({ kind: 'hit', thing: t.kind })
        if (!this.lives) { this.over = true; events.push({ kind: 'over', score: this.score }); return events }
      }
      if (this.metres > t.z + size.deep) {
        t.done = true
        const over = feet - size.high, under = size.low - head.y, near = aside >= RUSH.body ? aside - RUSH.body : over > -0.05 ? over : under > -0.1 ? under : 9
        if (!t.hit && near < 0.55) { this.bonus += 10; events.push({ kind: 'close', thing: t.kind, points: 10 }) }
      }
    }
    for (let i = this.things.length - 1; i >= 0; i--) if (this.things[i]!.z < this.metres - 14) this.things.splice(i, 1)
    this.grow()
    return events
  }
}
