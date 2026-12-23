// The weird west cover shooter in Boot Hill (owner direction 2026-12-23: "a weird
// west cover shooter"). Whoever drank a case of Brother Peddler's tonic is up here,
// and so are some who had already been buried. Two six-shooters; get low behind
// something and they fill themselves. The same list of cover stops everybody's
// bullets (gulch.ts). Pure numbers in metres and seconds; `at` is always the feet.
import { dice } from '../superfamous/plan.ts'
import type { Solids } from '../superfamous/solids.ts'
import type { Vec3 } from './cast.ts'
import { JOINTS } from './figures.ts'
import type { FoeId } from './figures.ts'
import { COVER, GULCH, MARSHAL_SPOTS, STRETCHES } from './gulch.ts'
import type { Cover, Foe, Spot } from './gulch.ts'

export type Side = 'left' | 'right'
export const DRAW = { hearts: 5, rounds: 6, /** One round back in. */ load: 0.14, spared: 1.5, /** Hits in a row before everything slows down, and for how long. */ streak: 9, slow: 4, down: 6, blast: 3.2, reach: 90 }
type Nature = { health: number; pace: number; points: number; rises: number; /** How long they keep their heads down, aim, and what they fire. */ hides: readonly [number, number]; aims: number; speed: number }
export const NATURE: Readonly<Record<FoeId, Nature>> = {
  slinger: { health: 2, pace: 0, points: 100, rises: 0.5, hides: [1.3, 2.7], aims: 1.05, speed: 12 },
  mutant: { health: 4, pace: 0, points: 150, rises: 0.6, hides: [1.7, 3.2], aims: 1.25, speed: 9 },
  ghoul: { health: 2, pace: 1.25, points: 80, rises: 1.5, hides: [0, 0], aims: 0, speed: 0 },
  bones: { health: 1, pace: 3.3, points: 120, rises: 1.1, hides: [0, 0], aims: 0, speed: 0 },
  wisp: { health: 2, pace: 0.7, points: 150, rises: 1.2, hides: [2.6, 4], aims: 1.1, speed: 7 },
  marshal: { health: 28, pace: 1.6, points: 2500, rises: 2.6, hides: [0.6, 1.1], aims: 1.15, speed: 10.5 },
}
/** `rise` out of the ground or up to a cover; `hide` behind it; `aim`, seen; `walk` at you; `strike` with what they have; `fall`. */
export type Mood = 'rise' | 'hide' | 'aim' | 'walk' | 'strike' | 'fall'
export type Enemy = { id: number; kind: FoeId; at: Vec3; yaw: number; mood: Mood; t: number; wait: number; health: number; spot: Spot; /** 1 is all the way down behind something. */ low: number; /** Behind something at all. */ safe: boolean; hurt: number; veer: number; volley: number; goal: Vec3 | null }
/** Something in the air: straight, or thrown so that it comes down on a place. */
export type Slug = { id: number; from: FoeId; at: Vec3; way: Vec3; born: number; /** Where it will land, for one that is thrown. */ lands: Vec3 | null }
export type Phase = 'quiet' | 'on' | 'down' | 'won'
export type ShootEvent =
  | { kind: 'stretch'; n: number } | { kind: 'comes'; foe: Enemy } | { kind: 'aims'; foe: Enemy } | { kind: 'shoots'; slug: Slug } | { kind: 'splash'; at: Vec3; slug: Slug }
  | { kind: 'hit'; foe: Enemy; at: Vec3; head: boolean } | { kind: 'falls'; foe: Enemy; at: Vec3; points: number; head: boolean } | { kind: 'spark'; at: Vec3; normal: Vec3 } | { kind: 'popped'; at: Vec3 }
  | { kind: 'boom'; tonic: number; at: Vec3 } | { kind: 'hurt'; from: Vec3; left: number } | { kind: 'clear'; n: number } | { kind: 'round'; side: Side; full: boolean } | { kind: 'dry'; side: Side }
  | { kind: 'slow'; on: boolean } | { kind: 'half'; foe: Enemy } | { kind: 'down'; score: number } | { kind: 'won'; score: number } | { kind: 'reset'; score: number }

const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2])
/** How far along a ray meets an upright round thing, if it does. */
export function meets(from: Vec3, way: Vec3, [x, y, z]: Vec3, high: number, wide: number): number | null {
  const dx = from[0] - x, dz = from[2] - z, a = way[0] ** 2 + way[2] ** 2, b = dx * way[0] + dz * way[2], c = dx * dx + dz * dz - wide * wide
  if (a < 1e-9) return null
  const root = b * b - a * c
  if (root < 0) return null
  const near = (-b - Math.sqrt(root)) / a, far = (-b + Math.sqrt(root)) / a
  if (far < 0) return null
  const t = Math.max(0, near), at = from[1] + way[1] * t
  if (at >= y && at <= y + high) return t
  // In over the top, or up from under.
  const lid = (at > y + high ? y + high : y) - from[1], over = Math.abs(way[1]) < 1e-9 ? -1 : lid / way[1]
  return over >= t && over <= far ? over : null
}

export class Shootout {
  phase: Phase = 'quiet'
  /** The stretch they are in, or will be next. */
  stretch = 0
  /** How many barricades have come down. */
  open = 0
  hearts = DRAW.hearts
  score = 0
  streak = 0
  /** Seconds of slow left. */
  slow = 0
  left = 0
  readonly rounds: Record<Side, number> = { left: DRAW.rounds, right: DRAW.rounds }
  readonly foes: Enemy[] = []
  readonly slugs: Slug[] = []
  /** The tonic that has not gone off yet. */
  readonly tonic = new Set<number>()
  private readonly solids: Solids
  private readonly roll: () => number
  private queue: ShootEvent[] = []
  private pending: Foe[] = []
  private boss: 'none' | 'due' | 'here' = 'none'
  private next = 0
  private clock = 0
  private spared = 0
  private away = 0
  private t = 0
  private ids = 1
  private readonly loading: Record<Side, number> = { left: 0, right: 0 }
  private readonly dry: Record<Side, number> = { left: 0, right: 0 }
  /** `solids`: everything in the town that a bullet does not go through. */
  constructor(solids: Solids, seed: number) { this.solids = solids; this.roll = dice(seed); this.fill() }
  private fill() { for (const one of COVER) if (one.kind === 'tonic') this.tonic.add(one.id) }
  static inside([x, , z]: Vec3) { return x > GULCH.from - 1.5 && x < GULCH.to + 2 && Math.abs(z - GULCH.mid) < GULCH.half + 1.5 }
  /** What is between somebody and trouble, if they are down behind it. */
  behind(eyes: Vec3): Cover | null {
    for (const one of COVER) {
      if (one.kind === 'tonic') continue
      const dx = Math.max(0, Math.abs(eyes[0] - one.at[0]) - one.size[0] / 2), dz = Math.max(0, Math.abs(eyes[2] - one.at[2]) - one.size[2] / 2)
      if (Math.hypot(dx, dz) < 1.5 && eyes[1] < one.size[1] + 0.06) return one
    }
    return null
  }

  // --- the visitor's guns -------------------------------------------------
  /** One shot. Where it ended, or nothing when the gun is empty. */
  fire(side: Side, from: Vec3, way: Vec3): { to: Vec3; hit: boolean } | null {
    if (this.rounds[side] <= 0) { this.dry[side] ||= 0.01; this.queue.push({ kind: 'dry', side }); return null }
    this.rounds[side]--; this.loading[side] = -0.25
    const long = Math.hypot(...way) || 1, w = way.map(v => v / long) as Vec3, end = from.map((v, i) => v + w[i]! * DRAW.reach) as Vec3, wall = this.solids.trace(from, end)
    let least = wall ? wall.at * DRAW.reach : DRAW.reach, take: (() => void) | null = null
    const at = (t: number) => from.map((v, i) => v + w[i]! * t) as Vec3
    for (const foe of this.foes) {
      if (foe.mood === 'fall' || (foe.mood === 'rise' && foe.t < 0.35)) continue
      const { high, wide, head } = JOINTS[foe.kind], tall = high * (1 - 0.46 * foe.low), t = meets(from, w, foe.at, tall, wide + 0.05)
      if (t !== null && t < least) { least = t; const y = from[1] + w[1] * t - foe.at[1]; take = () => this.strike(foe, y > (head - 0.2) * tall / high ? 2 : 1, at(t), y > (head - 0.2) * tall / high) }
    }
    for (const one of COVER) if (this.tonic.has(one.id)) { const t = meets(from, w, one.at, one.size[1], one.size[0] / 2 + 0.05); if (t !== null && t < least) { least = t; take = () => this.boom(one) } }
    for (const slug of this.slugs) if (slug.lands) { const t = meets(from, w, [slug.at[0], slug.at[1] - 0.3, slug.at[2]], 0.6, 0.3); if (t !== null && t < least) { least = t; take = () => { this.slugs.splice(this.slugs.indexOf(slug), 1); this.score += 30; this.good(); this.queue.push({ kind: 'popped', at: at(t) }) } } }
    if (take) (take as () => void)(); else { this.streak = 0; if (wall) this.queue.push({ kind: 'spark', at: wall.point, normal: wall.normal }) }
    return { to: at(least), hit: !!take }
  }
  private good() { this.streak++; if (this.phase === 'on' && this.streak >= DRAW.streak && this.slow <= 0) { this.slow = DRAW.slow; this.streak = 0; this.queue.push({ kind: 'slow', on: true }) } }
  private strike(foe: Enemy, much: number, at: Vec3, head: boolean) {
    this.good(); foe.hurt = 1
    const half = NATURE[foe.kind].health / 2, before = foe.health
    foe.health -= much
    if (foe.health <= 0) { this.fell(foe, at, head); return }
    this.queue.push({ kind: 'hit', foe, at, head })
    if (foe.kind === 'marshal') { if (before > half && foe.health <= half) { this.queue.push({ kind: 'half', foe }); this.pending.push('ghoul', 'bones', 'ghoul') } return }
    // Whoever is hit thinks better of it.
    if (foe.mood === 'aim' && foe.kind !== 'mutant') this.duck(foe); else if (foe.mood === 'strike') { foe.mood = 'walk'; foe.t = 0; foe.wait = 0.5 }
  }
  private fell(foe: Enemy, at: Vec3, head: boolean) {
    const points = Math.round(NATURE[foe.kind].points * (head ? 1.5 : 1))
    foe.mood = 'fall'; foe.t = 0; this.score += points
    this.queue.push({ kind: 'falls', foe, at, points, head })
  }
  private boom(one: Cover) {
    if (!this.tonic.delete(one.id)) return
    const at: Vec3 = [one.at[0], 0.6, one.at[2]]
    this.queue.push({ kind: 'boom', tonic: one.id, at })
    for (const foe of [...this.foes]) if (foe.mood !== 'fall' && flat(foe.at, one.at) < DRAW.blast) this.strike(foe, 5, [foe.at[0], 1, foe.at[2]], false)
    for (const other of COVER) if (this.tonic.has(other.id) && flat(other.at, one.at) < DRAW.blast) this.boom(other)
    this.blasts.push(at)
  }
  private readonly blasts: Vec3[] = []

  // --- a frame ------------------------------------------------------------
  /** `eyes` in the town's metres; `down` the hands whose gun points at the ground. */
  step(seconds: number, eyes: Vec3, down: Readonly<Record<Side, boolean>>): ShootEvent[] {
    const real = Math.min(0.05, seconds)
    this.spared -= real
    if (this.slow > 0) { this.slow -= real; if (this.slow <= 0) this.queue.push({ kind: 'slow', on: false }) }
    const dt = real * (this.slow > 0 ? 0.36 : 1)
    this.clock += dt; this.t += real
    this.load(real, eyes, down)
    this.move(eyes, real, dt)
    for (const blast of this.blasts.splice(0)) if (Math.hypot(blast[0] - eyes[0], blast[2] - eyes[2]) < DRAW.blast * 0.7) this.hurt(blast)
    for (const foe of [...this.foes]) this.live(foe, dt, eyes)
    this.fly(dt, eyes)
    return this.queue.splice(0)
  }
  private load(dt: number, eyes: Vec3, down: Readonly<Record<Side, boolean>>) {
    const low = !!this.behind(eyes)
    for (const side of ['left', 'right'] as const) {
      if (this.dry[side] > 0) this.dry[side] += dt
      const on = this.rounds[side] < DRAW.rounds && (low || down[side] || this.dry[side] > 0.7)
      if (!on) { this.loading[side] = Math.min(0, this.loading[side]); continue }
      this.loading[side] += dt
      if (this.loading[side] < DRAW.load) continue
      this.loading[side] = 0; this.rounds[side]++
      const full = this.rounds[side] === DRAW.rounds
      if (full) this.dry[side] = 0
      this.queue.push({ kind: 'round', side, full })
    }
  }
  private move(eyes: Vec3, real: number, dt: number) {
    const inside = Shootout.inside(eyes)
    if (this.phase !== 'quiet' || this.open) {
      this.away = inside ? 0 : this.away + real
      if (this.away > 2) { this.reset(); return }
    }
    if (!inside) return
    if (this.phase === 'down') { if (this.t > DRAW.down) { this.phase = 'quiet'; this.hearts = DRAW.hearts; this.score = 0; this.streak = 0 } return }
    if (this.phase === 'won') return
    if (this.phase === 'quiet') {
      const one = STRETCHES[this.stretch]!
      if (eyes[0] < one.from + (this.stretch ? 0.9 : 0)) return
      this.phase = 'on'; this.boss = one.boss ? 'due' : 'none'; this.next = 0.9
      this.pending = (Object.keys(one.gang) as Foe[]).flatMap(kind => Array.from({ length: one.gang[kind]! }, () => kind))
      for (let i = this.pending.length - 1; i > 0; i--) { const k = Math.floor(this.roll() * (i + 1)), a = this.pending[i]!; this.pending[i] = this.pending[k]!; this.pending[k] = a }
      this.queue.push({ kind: 'stretch', n: this.stretch })
    }
    const one = STRETCHES[this.stretch]!, up = this.foes.filter(f => f.mood !== 'fall').length
    this.left = this.pending.length + up + (this.boss === 'due' ? 1 : 0)
    this.next -= dt
    if (!this.pending.length && this.boss === 'due' && up <= 1) { this.boss = 'here'; this.make('marshal', { at: MARSHAL_SPOTS[2]!, grave: true }); return }
    if (this.pending.length && this.next <= 0 && up < one.atOnce) {
      const kind = this.pending[0]!, spot = this.spotFor(kind, eyes)
      if (spot) { this.pending.shift(); this.make(kind, spot); this.next = 0.8 + this.roll() * 0.9 } else this.next = 0.4
    }
    if (this.left || this.slugs.length) return
    this.queue.push({ kind: 'clear', n: this.stretch }); this.open = this.stretch + 1; this.hearts = Math.min(DRAW.hearts, this.hearts + 2)
    if (this.stretch === STRETCHES.length - 1) { this.phase = 'won'; this.score += this.hearts * 200; this.queue.push({ kind: 'won', score: this.score }) } else { this.stretch++; this.phase = 'quiet' }
  }
  private spotFor(kind: Foe, eyes: Vec3): Spot | null {
    const one = STRETCHES[this.stretch]!, walks = NATURE[kind].pace > 1, free = one.spots.filter(s => flat(s.at, eyes) > 6 && s.at[0] > eyes[0] + 2 && this.foes.every(f => f.mood === 'fall' || flat(f.spot.at, s.at) > 0.9))
    const best = free.filter(s => walks || kind === 'wisp' ? s.grave : !s.grave), list = best.length ? best : walks || kind === 'wisp' ? free : []
    if (list.length) return list[Math.floor(this.roll() * list.length)]!
    // Somebody who has walked right through them meets the rest coming from the far end, or behind.
    const z = GULCH.mid + (this.roll() * 2 - 1) * (GULCH.half - 3), x = eyes[0] < one.to - 7 ? one.to - 2.2 : one.from + 2.5
    return Math.abs(x - eyes[0]) > 5 ? { at: [x, 0, z], grave: true } : null
  }
  private make(kind: FoeId, spot: Spot) {
    const foe: Enemy = { id: this.ids++, kind, at: [...spot.at], yaw: -Math.PI / 2, mood: 'rise', t: 0, wait: 0, health: NATURE[kind].health, spot, low: spot.grave ? 0 : 1, safe: !spot.grave, hurt: 0, veer: this.roll() < 0.5 ? 1 : -1, volley: 0, goal: null }
    this.foes.push(foe); this.queue.push({ kind: 'comes', foe })
  }
  private duck(foe: Enemy) { const [a, b] = NATURE[foe.kind].hides; foe.mood = 'hide'; foe.t = 0; foe.wait = a + this.roll() * (b - a) }
  private live(foe: Enemy, dt: number, eyes: Vec3) {
    const own = NATURE[foe.kind], dx = eyes[0] - foe.at[0], dz = eyes[2] - foe.at[2], far = Math.hypot(dx, dz) || 1
    foe.t += dt; foe.hurt = Math.max(0, foe.hurt - dt * 5)
    if (foe.mood === 'fall') { if (foe.t > (foe.kind === 'marshal' ? 4 : 1.6)) this.foes.splice(this.foes.indexOf(foe), 1); return }
    if (this.phase === 'down') return
    const turn = Math.atan2(dx, dz) - foe.yaw
    foe.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 7))
    const settle = (low: number) => { foe.low += (low - foe.low) * (1 - Math.exp(-dt * 9)) }
    if (foe.mood === 'rise') { if (foe.t > own.rises) { if (own.pace && foe.kind !== 'wisp' && foe.kind !== 'marshal') { foe.mood = 'walk'; foe.t = 0 } else this.duck(foe) } return }
    if (foe.kind === 'ghoul' || foe.kind === 'bones') { this.stalk(foe, dt, eyes, far); return }
    if (foe.kind === 'wisp') { const side = Math.sin(this.clock * 0.8 + foe.id) * own.pace * dt; foe.at = [foe.at[0], 0.25 + 0.2 * Math.sin(this.clock * 2 + foe.id), Math.max(GULCH.mid - GULCH.half + 1.5, Math.min(GULCH.mid + GULCH.half - 1.5, foe.at[2] + side))] }
    if (foe.kind === 'marshal' && foe.goal) {
      // From one end of his ground to the other, in no hurry.
      const gx = foe.goal[0] - foe.at[0], gz = foe.goal[2] - foe.at[2], gone = Math.hypot(gx, gz), go = own.pace * dt
      if (gone > go) { foe.at = [foe.at[0] + gx / gone * go, 0, foe.at[2] + gz / gone * go]; foe.mood = 'walk'; return }
      foe.goal = null; this.duck(foe)
    }
    if (foe.goal && foe.kind !== 'marshal') {
      // Up, and over to somewhere better, as fast as those legs go.
      settle(0.25); foe.mood = 'walk'
      const gone = flat(foe.goal, foe.at)
      if (gone > 0.25 && foe.t < 6) { this.toward(foe, Math.atan2(foe.goal[0] - foe.at[0], foe.goal[2] - foe.at[2]), Math.min(gone, 2.9 * dt), Math.min(0.8, gone)); return }
      if (gone <= 0.25) { foe.at = [...foe.goal]; foe.safe = !foe.spot.grave } else foe.safe = false
      foe.goal = null; this.duck(foe); foe.wait *= 0.6
    }
    if (foe.mood === 'hide') {
      if (foe.t > foe.wait && foe.kind !== 'marshal' && foe.kind !== 'wisp' && this.moves(foe, eyes)) return
      settle(foe.safe && dx < 0 ? 1 : 0)
      if (foe.t > foe.wait) { foe.mood = 'aim'; foe.t = 0; foe.volley = foe.kind === 'slinger' ? 1 + Math.floor(this.roll() * 2) : foe.kind === 'marshal' ? 3 : 1; this.queue.push({ kind: 'aims', foe }) }
      return
    }
    settle(0)
    if (foe.t < own.aims) return
    this.shoot(foe, eyes); foe.volley--
    if (foe.volley > 0) { foe.t = own.aims - (foe.kind === 'marshal' ? 0.55 : 0.42); return }
    if (foe.kind === 'marshal') { const list = MARSHAL_SPOTS.filter(s => flat(s, foe.at) > 1); foe.goal = [...list[Math.floor(this.roll() * list.length)]!]; foe.t = 0; return }
    this.duck(foe)
  }
  /** Somebody who cannot see what they are aiming at, or who has been in one place long enough, goes to another. */
  private moves(foe: Enemy, eyes: Vec3): boolean {
    const up = JOINTS[foe.kind].head - 0.2, sees = (at: Vec3) => !this.solids.trace([at[0], up, at[2]], [eyes[0], Math.max(1.5, eyes[1]), eyes[2]])
    if (sees(foe.at) && this.roll() > 0.16) return false
    const list = STRETCHES[this.stretch]!.spots.filter(s => !s.grave && s !== foe.spot && s.at[0] > eyes[0] + 2.5 && flat(s.at, foe.at) < 13 && sees(s.at) && this.foes.every(f => f.mood === 'fall' || f.spot !== s))
    if (!list.length) return false
    foe.spot = list[Math.floor(this.roll() * list.length)]!; foe.goal = [...foe.spot.at]; foe.safe = false; foe.t = 0; foe.mood = 'walk'
    return true
  }
  /** A step that way, turning aside from whatever is in it. */
  private toward(foe: Enemy, a: number, go: number, ahead = 0.8) {
    const wide = JOINTS[foe.kind].wide
    for (const add of [0, 0.7, -0.7, 1.3, -1.3, 1.9, -1.9]) { const way = a + add * foe.veer, to: Vec3 = [foe.at[0] + Math.sin(way) * ahead, 0.5, foe.at[2] + Math.cos(way) * ahead]; if (this.solids.free(to, wide + 0.02)) { a = way; if (add) foe.veer = Math.sign(add * foe.veer) || 1; break } }
    foe.at = [foe.at[0] + Math.sin(a) * go, 0, foe.at[2] + Math.cos(a) * go]
  }
  /** Straight at them, round whatever is in the way; the coyotes not so straight. */
  private stalk(foe: Enemy, dt: number, eyes: Vec3, far: number) {
    const own = NATURE[foe.kind], reach = foe.kind === 'bones' ? 1.7 : 1.35
    foe.wait -= dt
    if (foe.mood === 'strike') {
      if (foe.t < 0.6) return
      foe.mood = 'walk'; foe.t = 0; foe.wait = 1.1
      if (far < reach + 0.4) this.hurt([foe.at[0], 1.1, foe.at[2]])
      return
    }
    if (far < reach) { if (foe.wait <= 0) { foe.mood = 'strike'; foe.t = 0 } return }
    const weave = foe.kind === 'bones' && far > 3 ? Math.sin(foe.t * 3.1) * 0.75 : 0
    this.toward(foe, Math.atan2(eyes[0] - foe.at[0], eyes[2] - foe.at[2]) + weave, own.pace * dt)
    let x = 0, z = 0
    for (const other of this.foes) { const gap = flat(other.at, foe.at); if (other !== foe && other.mood !== 'fall' && gap < 0.9 && gap > 0.01) { x += (foe.at[0] - other.at[0]) / gap * dt; z += (foe.at[2] - other.at[2]) / gap * dt } }
    foe.at = [foe.at[0] + x, 0, foe.at[2] + z]
  }
  private shoot(foe: Enemy, eyes: Vec3) {
    const { speed } = NATURE[foe.kind], { head, wide } = JOINTS[foe.kind], long0 = flat(foe.at, eyes) || 1
    const from: Vec3 = [foe.at[0] + (eyes[0] - foe.at[0]) / long0 * (wide + 0.35), foe.at[1] + head - 0.22, foe.at[2] + (eyes[2] - foe.at[2]) / long0 * (wide + 0.35)]
    const send = (aim: Vec3, fast = speed, lands: Vec3 | null = null) => { const long = Math.hypot(...aim) || 1, slug: Slug = { id: this.ids++, from: foe.kind, at: [...from], way: aim.map(v => v / long * fast) as Vec3, born: this.clock, lands }; this.slugs.push(slug); this.queue.push({ kind: 'shoots', slug }) }
    const stray = () => (this.roll() - 0.5) * 0.5, aim: Vec3 = [eyes[0] - from[0], eyes[1] - 0.12 - from[1], eyes[2] - from[2]]
    if (foe.kind === 'wisp') {
      // Over the top of anything: the one that makes you move.
      const over = 1.5, lands: Vec3 = [eyes[0], 0, eyes[2]], slug: Slug = { id: this.ids++, from: 'wisp', at: [...from], way: [(lands[0] - from[0]) / over, (4.9 * over * over - from[1]) / over, (lands[2] - from[2]) / over], born: this.clock, lands }
      this.slugs.push(slug); this.queue.push({ kind: 'shoots', slug })
      return
    }
    if (foe.kind === 'slinger') { send([aim[0], aim[1] + stray() * 0.4, aim[2] + stray()]); return }
    // A spread: step between, or get down.
    const many = foe.kind === 'marshal' ? 5 : 3, open = foe.kind === 'marshal' ? 0.085 : 0.11
    for (let i = 0; i < many; i++) { const a = (i - (many - 1) / 2) * open, s = Math.sin(a), c = Math.cos(a); send([aim[0] * c + aim[2] * s, aim[1] + stray() * 0.2, aim[2] * c - aim[0] * s]) }
  }
  private fly(dt: number, eyes: Vec3) {
    for (const s of [...this.slugs]) {
      const i = this.slugs.indexOf(s), was = s.at
      if (i < 0) continue
      if (s.lands) s.way = [s.way[0], s.way[1] - 9.8 * dt, s.way[2]]
      s.at = was.map((v, k) => v + s.way[k]! * dt) as Vec3
      if (s.lands) { if (s.at[1] > 0.05) continue; this.slugs.splice(i, 1); this.queue.push({ kind: 'splash', at: [s.lands[0], 0.05, s.lands[2]], slug: s }); if (Math.hypot(eyes[0] - s.lands[0], eyes[2] - s.lands[2]) < 1.15) this.hurt(s.at); continue }
      const wall = this.solids.trace(was, s.at, 0.04), feet = Math.max(0, eyes[1] - 0.95), near = Math.hypot(s.at[0] - eyes[0], s.at[2] - eyes[2]) < 0.3 && s.at[1] > feet && s.at[1] < eyes[1] + 0.16
      if (!wall && !near && this.clock - s.born < 7) continue
      this.slugs.splice(i, 1); this.queue.push({ kind: 'splash', at: wall ? wall.point : s.at, slug: s })
      if (near && !wall) this.hurt(s.at)
    }
  }
  private hurt(from: Vec3) {
    if (this.spared > 0 || this.phase !== 'on') return
    this.spared = DRAW.spared; this.hearts--; this.streak = 0
    this.queue.push({ kind: 'hurt', from: [...from], left: this.hearts })
    if (this.hearts > 0) return
    this.phase = 'down'; this.t = 0; this.slow = 0; this.boss = 'none'; this.pending = []; this.slugs.length = 0
    for (const foe of this.foes) if (foe.mood !== 'fall') { foe.mood = 'fall'; foe.t = 0 }
    this.queue.push({ kind: 'down', score: this.score })
  }
  /** Everybody back in the ground, and the barricades up. */
  reset() {
    const { score } = this
    this.phase = 'quiet'; this.stretch = this.open = this.score = this.streak = this.left = this.slow = this.away = 0; this.hearts = DRAW.hearts; this.boss = 'none'; this.pending = []; this.foes.length = this.slugs.length = 0
    this.rounds.left = this.rounds.right = DRAW.rounds; this.fill()
    this.queue.push({ kind: 'reset', score })
  }
}
/** What is on the barrel sights: words for the plate that shows how it goes. */
export function plateOf(game: Shootout): { head: string; line: string } {
  if (game.phase === 'down') return { head: 'YOU ARE DEAD', line: 'That is not much of a problem here. Dig.' }
  if (game.phase === 'won') return { head: 'ALL QUIET', line: `${game.score} points. Mind the graves going out.` }
  if (game.phase === 'quiet') return game.open ? { head: STRETCHES[game.stretch]!.name.toUpperCase(), line: 'The way is open. Go on when ready.' } : { head: 'BOOT HILL', line: 'Walk in. Get low behind things to load.' }
  return { head: `${game.left} LEFT`, line: game.slow > 0 ? 'Everything is slow but you.' : STRETCHES[game.stretch]!.name }
}
