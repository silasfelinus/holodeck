// The last three powers (owner direction 2026-12-22): changing size, a beast's
// blink and claws, and summoned cats, with the game that goes with each. Pure
// numbers in metres and seconds.
import { dice } from './plan.ts'
import type { Vec3 } from './plan.ts'
import type { Solids } from './solids.ts'
import { overheadOf } from './moves.ts'

const LIVES = 3
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2])
const gap = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

// --- size ------------------------------------------------------------------
export const SIZE = { least: 1 / 6, most: 7, own: 0.12 }
/** Two hands pull the visitor larger and push them smaller. */
export class Stretch {
  private from: { gap: number; size: number } | null = null
  /** `apart` is how far apart the hands are, or null when either is let go. Returns the new size. */
  step(size: number, apart: number | null): number {
    if (apart === null) { this.from = null; return Math.abs(Math.log(size)) < SIZE.own ? 1 : size }
    this.from ??= { gap: Math.max(0.06, apart), size }
    // A full stretch of the arms is about three times over; let go and pull again for more.
    return Math.max(SIZE.least, Math.min(SIZE.most, this.from.size * (Math.max(0.06, apart) / this.from.gap) ** 1.3))
  }
  get pulling() { return this.from !== null }
}
/** Where somebody on these feet can stand when they are `size` times their own size: right here, a step aside, or nowhere. */
export function roomFor(solids: Solids, [x, y, z]: Vec3, tall: number, size: number): Vec3 | null {
  const passes = overheadOf(size), fits = (a: number, b: number) => [0.32, 0.62, 0.92].every(h => solids.free([a, y + tall * size * h, b], 0.27 * size, passes))
  if (fits(x, z)) return [x, y, z]
  for (const far of [0.15, 0.4, 0.8, 1.4]) for (let i = 0; i < 8; i++) { const a = x + Math.sin(i * Math.PI / 4) * far, b = z + Math.cos(i * Math.PI / 4) * far; if (fits(a, b)) return [a, y, b] }
  return null
}
export type Gnat = { id: number; at: Vec3; way: Vec3; back: number }
export const GNAT = { near: 0.7, reach: 0.17, swat: 0.7, seconds: 45 }
/** Bad Press: camera drones round a giant's head, for as long as the story lasts. Metres are the visitor's own. */
export class Press {
  score = 0
  left = GNAT.seconds
  readonly gnats: Gnat[] = []
  private clock = 0
  private readonly roll: () => number
  constructor(seed: number) { this.roll = dice(seed); for (let i = 0; i < 4; i++) this.add(0) }
  get over() { return this.left <= 0 }
  private add(after: number) { this.gnats.push({ id: this.gnats.length, at: [0, -9, 0], way: [this.roll() * 6.28, 0.5 + this.roll() * 0.9, (this.roll() < 0.5 ? -1 : 1) * (0.5 + this.roll() * 0.6)], back: this.clock + after }) }
  /** `hands` are measured from the head, with how fast each is moving. Returns where one was swatted. */
  step(seconds: number, look: Vec3, hands: readonly { at: Vec3; speed: number }[]): Vec3[] {
    const dt = Math.min(0.05, seconds), hit: Vec3[] = [], yaw = Math.atan2(look[0], look[2])
    if (this.over) return hit
    this.clock += dt; this.left = Math.max(0, this.left - dt)
    // More of them turn up the better the story gets.
    if (this.gnats.length < Math.min(9, 4 + this.score / 5)) this.add(1)
    for (const g of this.gnats) {
      if (this.clock < g.back) { g.at = [0, -9, 0]; continue }
      const [phase, wide, pace] = g.way, t = this.clock * pace + phase
      // They hang about in front, where the picture is, and dart in close.
      const side = yaw + Math.sin(t) * 1.15, far = GNAT.near + 0.25 * wide * (1 + Math.sin(t * 1.7 + phase)) / 2 - 0.12
      g.at = [Math.sin(side) * far, -0.12 + Math.sin(t * 1.3 + phase * 2) * 0.3, Math.cos(side) * far]
      if (!hands.some(h => h.speed > GNAT.swat && gap(h.at, g.at) < GNAT.reach)) continue
      this.score++; hit.push(g.at); g.back = this.clock + 0.9 + this.roll(); g.way = [this.roll() * 6.28, 0.4 + this.roll(), (this.roll() < 0.5 ? -1 : 1) * (0.5 + this.roll() * 0.6 + this.score * 0.012)]
    }
    return hit
  }
}

// --- beast -------------------------------------------------------------------
export const BLINK = { reach: 42, near: 0.985, rest: 0.12, off: 0.8, hangs: 0.6, bumps: 2.2 }
/** A zip is a dash and not a cut: this long for that far, so that it is felt as going there. */
export const dashOf = (metres: number) => 0.09 + Math.min(0.13, metres * 0.0032)
/** Where a dash is after `t` of its way: off at once, easing in at the end, over whatever lip it went for. */
export function dash(from: Vec3, to: Vec3, t: number): Vec3 {
  const k = 1 - (1 - t) ** 2, up = Math.sin(Math.PI * k) * Math.min(0.9, Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) * 0.03)
  return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k + up, from[2] + (to[2] - from[2]) * k]
}
/** Where a blink this way ends: on what is pointed at, beside a wall, or as far as it goes and then down. Eyes in, eyes out. */
export function blinkTo(solids: Solids, eyes: Vec3, from: Vec3, way: Vec3, tall: number): Vec3 {
  const to = from.map((v, i) => v + way[i]! * BLINK.reach) as Vec3, hit = solids.trace(from, to), [nx, ny, nz] = hit?.normal ?? [0, 0, 0], at = hit?.point ?? to
  // Over the lip of a roof counts as the roof.
  if (hit && ny < 0.5) { const top = solids.under(at[0] - nx * 0.7, at[2] - nz * 0.7, at[1] + 2.2); if (top > at[1] - 0.4 && top < at[1] + 2.2) { const over: Vec3 = [at[0] - nx * 0.7, top + tall, at[2] - nz * 0.7]; if (solids.free([over[0], over[1] - tall / 2, over[2]], 0.35)) return over } }
  const spot: Vec3 = [at[0] + nx * BLINK.off, ny > 0.5 ? at[1] + tall : Math.max(tall, at[1] + 0.2), at[2] + nz * BLINK.off]
  return solids.slide(spot, [0, 0, 0], tall) ?? eyes
}
/** Pointed nearly at something worth bumping into, a blink ends an arm's length before it, in the air if need be. */
export function blinkBeside(solids: Solids, from: Vec3, way: Vec3, lures: readonly Vec3[], tall: number): Vec3 | null {
  let best: Vec3 | null = null, most = BLINK.near
  for (const lure of lures) {
    const d: Vec3 = [lure[0] - from[0], lure[1] - from[1], lure[2] - from[2]], far = Math.hypot(...d), along = (d[0] * way[0] + d[1] * way[1] + d[2] * way[2]) / (far || 1)
    if (far < 2 || far > BLINK.reach || along < most || solids.trace(from, lure)?.solid) continue
    most = along; const flat = Math.hypot(d[0], d[2]) || 1; best = [lure[0] - d[0] / flat * 1.4, Math.max(lure[1], tall), lure[2] - d[2] / flat * 1.4]
  }
  return best && solids.slide(best, [0, 0, 0], tall)
}
export type Mark = { id: number; at: Vec3; fuse: number; long: number }
export type ProwlEvent = { kind: 'appears'; mark: Mark } | { kind: 'caught'; at: Vec3 } | { kind: 'hit'; at: Vec3 } | { kind: 'over'; score: number }
export const CLAW = { reach: 2.5, swipe: 1.5 }
/** Nine Lives, of which you get three: they turn up all round, and you have to be there before they have aimed. */
export class Prowl {
  score = 0
  lives = LIVES
  over = false
  readonly marks: Mark[] = []
  private next = 1.4
  private nextId = 1
  private readonly roll: () => number
  private readonly solids: Solids
  constructor(solids: Solids, seed: number) { this.solids = solids; this.roll = dice(seed) }
  get fuse() { return Math.max(1.9, 4.6 * 0.965 ** this.score) }
  /** Somewhere to stand, in sight, on the street or a low roof. */
  private place(eyes: Vec3): Vec3 | null {
    for (let i = 0; i < 24; i++) {
      const a = this.roll() * 6.28, far = 7 + this.roll() * 14, x = eyes[0] + Math.sin(a) * far, z = eyes[2] + Math.cos(a) * far, y = this.solids.under(x, z, eyes[1] + (this.roll() < 0.4 ? 9 : 0)) + 1.7
      const at: Vec3 = [x, y, z]
      if (Math.abs(y - eyes[1]) < 12 && this.solids.free([x, y - 0.4, z], 0.8) && !this.solids.trace(eyes, at)?.solid && !this.marks.some(m => gap(m.at, at) < 3)) return at
    }
    return null
  }
  /** `swipes`: a zip has ended here this frame. */
  step(seconds: number, eyes: Vec3, swipes: number): ProwlEvent[] {
    if (this.over) return []
    const dt = Math.min(0.05, seconds), events: ProwlEvent[] = []
    this.next -= dt
    if (this.next <= 0 && this.marks.length < 1 + Math.min(3, Math.floor(this.score / 5))) {
      const at = this.place(eyes)
      if (at) { const mark: Mark = { id: this.nextId++, at, fuse: this.fuse, long: this.fuse }; this.marks.push(mark); events.push({ kind: 'appears', mark }); this.next = Math.max(0.35, 1.1 - this.score * 0.03) }
    }
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]!
      m.fuse -= dt
      if (swipes && gap(m.at, eyes) < BLINK.bumps) { this.score++; this.marks.splice(i, 1); events.push({ kind: 'caught', at: m.at }); continue }
      if (m.fuse > 0) continue
      this.marks.splice(i, 1); this.lives--; events.push({ kind: 'hit', at: m.at })
      if (!this.lives) { this.over = true; events.push({ kind: 'over', score: this.score }); return events }
    }
    return events
  }
}

// --- summoned cats -------------------------------------------------------------
export type Cat = { id: number; at: Vec3; yaw: number; born: number; mood: 'follow' | 'chase' | 'leap' | 'sit'; hop: number; goal: Vec3 | null; until: number; coat: number }
export type Rat = { id: number; at: Vec3; way: number; caught: boolean }
export const CATS = { most: 3, pace: 11, near: 0.9, herd: 7, ball: 0.55 }
/** Up to three, each with a mind of its own: they chase what moves and otherwise come along. */
export class Clowder {
  readonly cats: Cat[] = []
  private nextId = 1
  /** One comes out of the yarn where it landed. `lasts` in seconds, for a game; none for a friend. */
  summon(at: Vec3, now: number, lasts = Infinity): Cat {
    const cat: Cat = { id: this.nextId++, at: [...at], yaw: 0, born: now, mood: 'sit', hop: 0, goal: null, until: now + lasts, coat: this.nextId % 3 }
    this.cats.push(cat)
    if (this.cats.length > CATS.most) this.cats.shift()
    return cat
  }
  /** `prey` are things to chase; the answer says which were caught, by index. */
  step(now: number, seconds: number, eyes: Vec3, prey: readonly Vec3[], solids: Solids): { cat: Cat; prey: number }[] {
    const dt = Math.min(0.05, seconds), caught: { cat: Cat; prey: number }[] = [], taken = new Set<number>()
    for (let i = this.cats.length - 1; i >= 0; i--) if (now > this.cats[i]!.until) this.cats.splice(i, 1)
    this.cats.forEach((cat, n) => {
      let best = -1, most = 16
      prey.forEach((p, i) => { if (taken.has(i)) return; const far = flat(p, cat.at) + Math.max(0, p[1] - cat.at[1] - 5); if (far < most) { most = far; best = i } })
      const target = best < 0 ? null : prey[best]!, side = [0, 1.2, -1.2][n % 3]!, goal: Vec3 = target ?? [eyes[0] + Math.sin(side + 0.6) * 2.6, 0, eyes[2] + Math.cos(side + 0.6) * 2.6], far = flat(goal, cat.at)
      if (best >= 0) taken.add(best)
      cat.goal = target
      const run = target ? CATS.pace : far > 3 ? Math.min(CATS.pace, far * 1.2) : 0
      cat.mood = target ? 'chase' : run ? 'follow' : 'sit'
      const step = Math.min(far, run * dt)
      if (step > 1e-4) {
        const x = (goal[0] - cat.at[0]) / far, z = (goal[2] - cat.at[2]) / far, turn = Math.atan2(x, z) - cat.yaw
        cat.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 12)
        const to = solids.slide([cat.at[0], cat.at[1] + 1, cat.at[2]], [x * step, 0, z * step], 1, 0.5)
        cat.at[0] = to[0]; cat.at[2] = to[2]
      }
      // Up at something that flies, and down again.
      const ground = solids.under(cat.at[0], cat.at[2], cat.at[1] + 0.3), leap = target && flat(target, cat.at) < 2.5 ? Math.min(6.5, target[1] - 0.6) : ground
      if (leap > cat.at[1] + 0.2) { cat.mood = 'leap'; cat.at[1] = Math.min(leap, cat.at[1] + 13 * dt); cat.hop = 0 } else { cat.hop += 9 * dt; cat.at[1] = Math.max(ground, cat.at[1] - cat.hop * dt) }
      if (target && flat(target, cat.at) < CATS.near + 0.5 && Math.abs(target[1] - cat.at[1] - 0.6) < 1.6) caught.push({ cat, prey: best })
    })
    return caught
  }
}
export type HerdEvent = { kind: 'stolen' } | { kind: 'over'; score: number }
/** Cheese Heist: rats make for your feet from every side, and a cat lasts seven seconds. */
export class Herd {
  score = 0
  lives = LIVES
  over = false
  readonly rats: Rat[] = []
  private next = 1.2
  private nextId = 1
  private clock = 0
  private readonly roll: () => number
  private readonly solids: Solids
  readonly cheese: Vec3
  constructor(cheese: Vec3, solids: Solids, seed: number) { this.cheese = cheese; this.solids = solids; this.roll = dice(seed) }
  get every() { return Math.max(0.3, 1.7 * 0.975 ** this.score) }
  get pace() { return Math.min(5.5, 2.4 + this.score * 0.035) }
  catch(index: number) { const rat = this.rats[index]; if (rat && !rat.caught) { rat.caught = true; this.score++ } }
  step(seconds: number): HerdEvent[] {
    if (this.over) return []
    const dt = Math.min(0.05, seconds), events: HerdEvent[] = []
    this.clock += dt
    if (this.clock >= this.next && this.rats.length < 22) {
      this.next = this.clock + this.every
      // Out of whichever gutter has a clear run.
      for (let i = 0; i < 20; i++) {
        const a = this.roll() * 6.28, far = 13 + this.roll() * 4, at: Vec3 = [this.cheese[0] + Math.sin(a) * far, this.cheese[1], this.cheese[2] + Math.cos(a) * far], up: Vec3 = [at[0], at[1] + 0.35, at[2]]
        if (!this.solids.free(up, 0.3) || this.solids.trace(up, [this.cheese[0], this.cheese[1] + 0.35, this.cheese[2]], 0.15)?.solid) continue
        this.rats.push({ id: this.nextId++, at, way: a, caught: false })
        break
      }
    }
    for (let i = this.rats.length - 1; i >= 0; i--) {
      const rat = this.rats[i]!
      if (rat.caught) { this.rats.splice(i, 1); continue }
      const x = this.cheese[0] - rat.at[0], z = this.cheese[2] - rat.at[2], far = Math.hypot(x, z) || 1, sway = Math.sin(this.clock * 7 + rat.id) * 0.4
      rat.at = [rat.at[0] + (x / far + z / far * sway) * this.pace * dt, rat.at[1], rat.at[2] + (z / far - x / far * sway) * this.pace * dt]; rat.way = Math.atan2(x / far + z / far * sway, z / far - x / far * sway)
      if (far > 0.7) continue
      this.rats.splice(i, 1); this.lives--; events.push({ kind: 'stolen' })
      if (!this.lives) { this.over = true; events.push({ kind: 'over', score: this.score }); return events }
    }
    return events
  }
}
