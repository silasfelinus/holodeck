// Ways to get about like a hero (owner direction 2026-12-22): a jetpack whose
// nozzles are your hands, lines to swing from, and legs that outrun taxis. All
// share one body with weight and momentum. Pure numbers; units are metres and seconds.
import type { Solid, Vec3 } from './plan.ts'
import type { Solids } from './solids.ts'
import { paceOf } from './giant.ts'

export type Move = 'jet' | 'swing' | 'speed' | 'leap' | 'blink' | 'soar'
export const MOVES: Record<Move, { name: string; color: string; how: string; keys: string; brief: readonly [hands: string, page: string] }> = {
  jet: { name: 'JETPACK', color: '#ff9a3b', how: 'Squeeze to fire. Point your hands down to go up.', keys: 'Hold Space to fire, WASD to lean.', brief: ['Squeeze to fire, hands down to go up.', 'Hold Space, lean with WASD.'] },
  swing: { name: 'SWING', color: '#5fe0e6', how: 'Squeeze at the ring. Pull your arm back to be reeled in. Let go to fly on.', keys: 'Hold F or the right button. Space reels you in. Let go to fly on.', brief: ['Squeeze, pull back to reel in, let go to fly.', 'Hold F. Space reels you in.'] },
  speed: { name: 'SPEED', color: '#ffd23f', how: 'Push the stick and run. A jumps.', keys: 'W runs, Space jumps.', brief: ['Push the stick. A jumps.', 'W runs, Space jumps.'] },
  leap: { name: 'FROG LEAP', color: '#7dff9a', how: 'Hold the grip and point where you want to land. Let go to leap. You stick to walls.', keys: 'Hold F and look where you want to land. Let go to leap.', brief: ['Hold to aim, let go to leap. You stick to walls.', 'Hold F to aim, let go to leap.'] },
  blink: { name: 'ZIP', color: '#b06cff', how: 'Hold the grip and point. Let go and you are there. Zip into drones and foes.', keys: 'Hold F and look. Let go and you are there. Zip into drones and foes.', brief: ['Hold to aim, let go to be there.', 'Hold F, let go to be there.'] },
  soar: { name: 'TRUE FLIGHT', color: '#d9b3ff', how: 'Reach out a fist and squeeze. Two go faster.', keys: 'Look and go. Space up, C down, Shift fast.', brief: ['Reach out a fist and squeeze.', 'Look and go. Shift is fast.'] },
}
/** `soar` is hidden: it waits on the highest head in town. */
export const MOVE_ORDER = ['jet', 'swing', 'speed', 'leap', 'blink', 'soar'] as const

export const WEIGHT = 9
export const JET = { thrust: 9.5, drag: 0.3, most: 30 }
/**
 * `lifts` is how fast a line shortens to keep feet off the street, and `yanks` how fast it does for an arm pulled
 * back; `tension` is the most it may add to somebody's speed each second, so that a line takes hold like a line and not
 * like a wall; `gives` is how long a sudden pull takes. `carries`: how much of a fall it turns into going forward.
 */
export const SWING = { reach: 75, drag: 0.05, most: 36, reel: 3.2, lifts: 10, yanks: 15, yank: 0.5, tug: 7, tension: 55, carries: 0.6, gives: 0.07, hop: 4.5, taut: 0.94, shortest: 5, clear: 2.6, pump: 8, leap: 3, boost: 1.08, steer: 1.5, aside: 0.7, bounce: 1, catchSeconds: 0.12, catchSpeed: 2.4 }
export const RUN = { most: 23, gain: 9, jump: 7.4 }
const length = (v: Vec3) => Math.hypot(v[0], v[1], v[2])

/**
 * A line is fast to the building at `anchor`, and carries as if it hung from `hold`: nearer the way you look, so
 * that it takes you down the street and not into the wall. `pace` is how fast it is getting shorter, and `yank` how
 * much longer an arm pulls on it.
 */
export type Rope = { anchor: Vec3; hold: Vec3; long: number; pace: number; yank: number; catchLeft?: number }
/** Where to look for something to hang from, aside and up, a glance first and then all round the front of them. */
const CASTS = [[0, 0], [0, 0.1], [0.08, 0.05], [-0.08, 0.05], [0, 0.22], [0.17, 0.1], [-0.17, 0.1], [0.12, 0.3], [-0.12, 0.3], [0.3, 0.2], [-0.3, 0.2], [0.3, 0.45], [-0.3, 0.45], [0.6, 0.35], [-0.6, 0.35], [1, 0.5], [-1, 0.5]] as const
/** Where a line shot this way catches: straight ahead first, then to every side and up, so that a glance is aim enough. */
export function shoot(solids: Solids, from: Vec3, way: Vec3, look: Vec3 = way): Rope | null {
  const level = Math.hypot(way[0], way[2]) || 1e-6, side: Vec3 = [way[2] / level, 0, -way[0] / level], up: Vec3 = [-way[0] / level * way[1], level, -way[2] / level * way[1]]
  for (const [a, b] of CASTS) {
    const cast = way.map((v, i) => v + side[i]! * a + up[i]! * b) as Vec3, long = length(cast), hit = solids.trace(from, from.map((v, i) => v + cast[i]! / long * SWING.reach) as Vec3)
    // Off to the side they did not point there: only something well overhead will do.
    if (!hit?.solid || hit.point[1] < 3 || (Math.abs(a) > 0.2 && hit.point[1] < from[1] + 5)) continue
    const d: Vec3 = [hit.point[0] - from[0], hit.point[1] - from[1], hit.point[2] - from[2]]
    if (length(d) < 2.5) continue
    const flat = Math.hypot(look[0], look[2]) || 1, x = look[0] / flat, z = look[2] / flat, aside = (d[0] * z - d[2] * x) * SWING.aside, hold: Vec3 = [hit.point[0] - z * aside, hit.point[1], hit.point[2] + x * aside]
    return { anchor: hit.point, hold, long: Math.hypot(hold[0] - from[0], hold[1] - from[1], hold[2] - from[2]) * SWING.taut, pace: 0, yank: 0, catchLeft: SWING.catchSeconds }
  }
  return null
}
/** An arm pulled back on a line: a tug at once, and then it reels them in. */
export function yank(rope: Rope, eyes: Vec3, speed: Vec3) {
  if (rope.yank > 0) return
  const d = rope.hold.map((v, i) => v - eyes[i]!) as Vec3, far = length(d) || 1
  rope.yank = SWING.yank
  rope.long = Math.min(rope.long, far)
  for (let i = 0; i < 3; i++) speed[i]! += d[i]! / far * SWING.tug
}
/** Letting go of the last line: up a little, and on with all of it. */
export function flyOn(speed: Vec3) { for (let i = 0; i < 3; i++) speed[i]! *= SWING.boost; speed[1] += SWING.leap }

export type Push = {
  /** The street speed wanted, and how much of it steers in the air. */
  walk: Vec3
  /** Extra pull in metres a second, each second. */
  force: Vec3
  ropes: readonly Rope[]
  /** Hang in the air, rising or sinking this much of full pace, instead of falling. */
  hover?: { rise: number } | null
  look: Vec3
  jump: boolean
  drag: number; most: number
  /** How hard they fall, when not as everybody does. */
  weight?: number
  /** How much of what goes into a wall comes back out of it. */
  bounce?: number
}
/** One hero's weight and momentum. Eyes in, eyes out. */
/** A giant brushes past rails, wires and signs. */
export const overheadOf = (size: number) => (s: Solid) => size > 2 && s.min[1] > 2 && s.max[1] - s.min[1] < 2.5
/** Let go of the jetpack and stay there: how soon you hang still, in seconds, and how fast you drift, rise and sink. */
export const HOVER = { settles: 0.35, drift: 5, lift: 5 }
export class Body {
  speed: Vec3 = [0, 0, 0]
  grounded = true
  /** How hard the last landing was, once. */
  landed = 0
  still() { this.speed = [0, 0, 0]; this.grounded = true }
  /**
   * `size` is how many times their own size this visitor is. Speeds and pushes are
   * always their own, and a giant goes about them more slowly, as heavy things do.
   */
  move(solids: Solids, eyes: Vec3, tall: number, seconds: number, push: Push, size = 1): Vec3 {
    if (size !== 1) {
      const overhead = overheadOf(size), small: Vec3 = [eyes[0] / size, eyes[1] / size, eyes[2] / size]
      return this.go({ under: (x, z, feet) => solids.under(x * size, z * size, feet * size, 0.3 * size, 0.36 * size) / size, slide: (from, step, high) => solids.slide(from.map(v => v * size) as Vec3, step.map(v => v * size) as Vec3, high * size, Math.max(0.16, 0.42 * size), overhead).map(v => v / size) as Vec3 }, small, tall / size, seconds * paceOf(size), push).map(v => v * size) as Vec3
    }
    return this.go(solids, eyes, tall, seconds, push)
  }
  private go(solids: Pick<Solids, 'under' | 'slide'>, eyes: Vec3, tall: number, seconds: number, push: Push): Vec3 {
    const dt = Math.min(0.05, Math.max(0, seconds)), weight = push.weight ?? WEIGHT, v = this.speed, feet = eyes[1] - tall, ground = solids.under(eyes[0], eyes[2], feet)
    this.landed = 0
    if (this.grounded && feet > ground + 0.4) this.grounded = false
    if (push.jump && this.grounded) { v[1] = RUN.jump; this.grounded = false }
    if (push.ropes.length && this.grounded) v[1] = Math.max(v[1], SWING.hop)
    if (push.force[1] > WEIGHT || push.ropes.length) this.grounded = false
    if (this.grounded) {
      // Releasing the controls stops feet on the street, not momentum in the air.
      if (Math.hypot(push.walk[0], push.walk[2]) < 1e-6) { v[0] = v[2] = 0 }
      else {
        const hold = 1 - Math.exp(-dt / 0.1)
        v[0] += (push.walk[0] - v[0]) * hold; v[2] += (push.walk[2] - v[2]) * hold
      }
      v[1] = 0
      let at = solids.slide(eyes, [v[0] * dt, 0, v[2] * dt], tall)
      const want = Math.hypot(v[0], v[2]) * dt
      if (want > 1e-6 && Math.hypot(at[0] - eyes[0], at[2] - eyes[2]) < want * 0.5) {
        const over = solids.slide(solids.slide(eyes, [0, 0.45, 0], tall), [v[0] * dt, 0, v[2] * dt], tall)
        if (Math.hypot(over[0] - eyes[0], over[2] - eyes[2]) > want * 0.8) at = over
        else { v[0] = (at[0] - eyes[0]) / Math.max(dt, 1e-3); v[2] = (at[2] - eyes[2]) / Math.max(dt, 1e-3) }
      }
      const top = solids.under(at[0], at[2], at[1] - tall)
      if (at[1] - tall - top > 0.4) { this.grounded = false; return at }
      return [at[0], top + tall, at[2]]
    }
    // Hanging still, or drifting where the stick says.
    if (push.hover) {
      const ease = 1 - Math.exp(-dt / HOVER.settles), pace = Math.hypot(push.walk[0], push.walk[2]), share = pace > HOVER.drift ? HOVER.drift / pace : 1
      v[0] += (push.walk[0] * share - v[0]) * ease; v[1] += (push.hover.rise * HOVER.lift - v[1]) * ease; v[2] += (push.walk[2] * share - v[2]) * ease
      const step: Vec3 = [v[0] * dt, v[1] * dt, v[2] * dt], at = solids.slide(eyes, step, tall)
      for (let i = 0; i < 3; i++) if (Math.abs(at[i]! - eyes[i]! - step[i]!) > Math.abs(step[i]!) * 0.5 + 1e-3) v[i] = 0
      const under = solids.under(at[0], at[2], at[1] - tall)
      if (v[1] <= 0.05 && at[1] - tall <= under + 0.03) { this.landed = 0.01; this.grounded = true; v[1] = 0; at[1] = under + tall }
      return at
    }
    // In the air: weight, what pushes, and a little say in where it goes.
    for (let i = 0; i < 3; i++) v[i]! += push.force[i]! * dt
    v[1] -= weight * dt
    v[0] += Math.sign(push.walk[0]) * Math.min(Math.abs(push.walk[0]), 5) * 1.1 * dt; v[2] += Math.sign(push.walk[2]) * Math.min(Math.abs(push.walk[2]), 5) * 1.1 * dt
    if (push.ropes.length) {
      // Leaning into it: it goes where you look, and swaying off to the side dies down.
      const level = Math.hypot(push.look[0], push.look[2]) || 1, x = push.look[0] / level, z = push.look[2] / level, aside = v[0] * z - v[2] * x, less = aside * (1 - Math.exp(-SWING.steer * dt))
      v[0] += x * SWING.pump * dt - z * less; v[2] += z * SWING.pump * dt + x * less; v[1] += push.look[1] * SWING.pump * 0.3 * dt
    }
    const slow = Math.exp(-push.drag * dt), fast = length(v), cap = fast > push.most ? push.most / fast : 1
    for (let i = 0; i < 3; i++) v[i]! *= slow * cap
    for (const rope of push.ropes) {
      // A short, once-per-catch pull, spread over several frames instead of a jerk.
      if (rope.catchLeft) {
        const step = Math.min(dt, rope.catchLeft), d = rope.hold.map((x, i) => x - eyes[i]!) as Vec3, far = length(d) || 1
        for (let i = 0; i < 3; i++) v[i]! += d[i]! / far * SWING.catchSpeed * step / SWING.catchSeconds
        rope.catchLeft -= step
      }
      // Short enough to clear the street at the bottom of the swing, and shorter all the time.
      const clears = rope.hold[1] - tall - SWING.clear, wanted = rope.yank > 0 ? SWING.yanks : rope.long > clears ? SWING.lifts : SWING.reel
      rope.yank = Math.max(0, rope.yank - dt)
      rope.pace += (wanted - rope.pace) * (1 - Math.exp(-dt / 0.12))
      rope.long = Math.max(SWING.shortest, rope.long - rope.pace * dt)
      const d: Vec3 = [eyes[0] + v[0] * dt - rope.hold[0], eyes[1] + v[1] * dt - rope.hold[1], eyes[2] + v[2] * dt - rope.hold[2]], far = length(d)
      if (far <= rope.long) continue
      // Out of its reach nobody goes. Back into it they are drawn, as real speed: it is theirs to keep on letting go.
      const n = d.map(x => x / far) as Vec3, away = v[0] * n[0] + v[1] * n[1] + v[2] * n[2], back = -Math.min(SWING.yanks, (far - rope.long) / 0.12)
      if (away <= back) continue
      const had = length(v), cut = Math.min(away - back, Math.max(0, away) * (1 - Math.exp(-dt / SWING.gives)) + SWING.tension * dt)
      for (let i = 0; i < 3; i++) v[i]! -= n[i]! * cut
      const has = length(v)
      if (away > 0 && has > 1) for (let i = 0; i < 3; i++) v[i]! *= 1 + Math.max(0, had / has - 1) * SWING.carries
    }
    const to: Vec3 = [eyes[0] + v[0] * dt, eyes[1] + v[1] * dt, eyes[2] + v[2] * dt]
    const step: Vec3 = [to[0] - eyes[0], to[1] - eyes[1], to[2] - eyes[2]], at = solids.slide(eyes, step, tall)
    // A wall takes the speed that went into it, and leaves what went along it. Feet on it, somebody on a line comes off it again.
    for (let i = 0; i < 3; i++) if (Math.abs(at[i]! - eyes[i]! - step[i]!) > Math.abs(step[i]!) * 0.5 + 1e-3) { const back = i !== 1 && Math.abs(v[i]!) > 3 ? push.bounce ?? 0 : 0; v[i]! *= -back }
    const under = solids.under(at[0], at[2], at[1] - tall)
    if (v[1] <= 0.5 && at[1] - tall <= under + 0.03 && push.force[1] <= WEIGHT && !push.ropes.length) { this.landed = Math.max(0.01, -(step[1] / Math.max(dt, 1e-3))); this.grounded = true; v[1] = 0; at[1] = under + tall }
    return at
  }
}
/** The push of hands that fire: each goes against the way it points. */
export function thrust(points: readonly Vec3[]): Vec3 {
  const sum: Vec3 = [0, 0, 0]
  for (const p of points) for (let i = 0; i < 3; i++) sum[i]! -= p[i]! * JET.thrust
  return sum
}

/** Metres swung since the pavement: it counts from the first line and ends on the street. */
export class Streak {
  metres = 0
  going = false
  /** Returns the finished streak when feet come back to the street. */
  step(from: Vec3, to: Vec3, roped: boolean, onStreet: boolean): number | null {
    if (roped && !this.going) { this.going = true; this.metres = 0 }
    if (!this.going) return null
    this.metres += Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])
    if (!onStreet) return null
    this.going = false
    return this.metres
  }
}

/** Rings to fly through in order, against the clock. The first starts it. */
export const RING = 3.4
export class Course {
  next = 0
  seconds = 0
  private readonly rings: readonly Vec3[]
  constructor(rings: readonly Vec3[]) { this.rings = rings }
  get running() { return this.next > 0 }
  stop() { this.next = 0; this.seconds = 0 }
  step(from: Vec3, to: Vec3, seconds: number): { passed: number } | { time: number } | null {
    if (this.running) this.seconds += seconds
    const ring = this.rings[this.next]
    if (!ring) return null
    const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], o: Vec3 = [ring[0] - from[0], ring[1] - from[1], ring[2] - from[2]], dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
    const t = dd ? Math.min(1, Math.max(0, (o[0] * d[0] + o[1] * d[1] + o[2] * d[2]) / dd)) : 0
    if (Math.hypot(o[0] - d[0] * t, o[1] - d[1] * t, o[2] - d[2] * t) > RING) return null
    if (this.next === 0) this.seconds = 0
    this.next++
    if (this.next < this.rings.length) return { passed: this.next }
    const time = this.seconds
    this.stop()
    return { time }
  }
}

/** The five best of each game on this device. */
export const SCORES_KEY = 'holodeck.superfamous-scores.v1'
export type Game = 'rush' | 'swing' | 'rings' | 'duel' | 'returns' | 'pluck' | 'glass' | 'press' | 'prowl' | 'herd' | 'pads' | 'climb' | 'graves' | 'lab' | 'zoo'
/** One zombie, two zombies. */
export const units = (game: Game, score: number) => score === 1 && /^(zombies|mutants|aliens|cats|pads|panes|windows|rats)$/.test(GAMES[game].unit) ? GAMES[game].unit.slice(0, -1) : GAMES[game].unit
export const GAMES: Record<Game, { name: string; unit: string; low: boolean }> = {
  rush: { name: 'RUSH HOUR', unit: 'm', low: false }, swing: { name: 'NO PAVEMENT', unit: 'm', low: false }, rings: { name: 'THE RUNWAY', unit: 's', low: true },
  duel: { name: 'SPELL DUEL', unit: 'won', low: false }, returns: { name: 'RETURN TO SENDER', unit: 'returned', low: false }, pluck: { name: 'HOLD THAT THOUGHT', unit: 'plucked', low: false }, glass: { name: 'GLASS HOUSES', unit: 'windows', low: false },
  press: { name: 'BAD PRESS', unit: 'swatted', low: false }, prowl: { name: 'NINE LIVES', unit: 'caught', low: false }, herd: { name: 'CHEESE HEIST', unit: 'swallowed', low: false }, pads: { name: 'LILY PADS', unit: 'pads', low: false }, climb: { name: 'SOCIAL CLIMBER', unit: 'taken', low: false },
  graves: { name: 'DEAD FAMOUS', unit: 'zombies', low: false }, lab: { name: 'SIDE EFFECTS', unit: 'mutants', low: false }, zoo: { name: 'VISITING HOURS', unit: 'aliens', low: false },
}
export type Score = { score: number; who: string }
type Store = Pick<Storage, 'getItem' | 'setItem'>
const initials = (who: unknown) => typeof who === 'string' && /^[A-Z0-9]{3}$/.test(who) ? who : 'CAT'
export class Scores {
  /** Three letters, as arcades have it: whoever played last. */
  who = 'CAT'
  private readonly book = Object.fromEntries(Object.keys(GAMES).map(game => [game, []])) as unknown as Record<Game, Score[]>
  private readonly store: Store | undefined
  constructor(store?: Store) {
    this.store = store
    try {
      const saved = JSON.parse(store?.getItem(SCORES_KEY) ?? '{}') as Record<string, unknown>
      this.who = initials(saved?.who)
      for (const game of Object.keys(GAMES) as Game[]) {
        const list = saved?.[game]
        if (Array.isArray(list)) this.book[game] = this.sort(game, list.flatMap((row: { score?: unknown; who?: unknown } | null) => typeof row?.score === 'number' && row.score > 0 && row.score < 1e6 ? [{ score: row.score, who: initials(row.who) }] : []))
      }
    } catch { /* a damaged list starts over */ }
  }
  private sort(game: Game, list: Score[]) { return [...list].sort((a, b) => GAMES[game].low ? a.score - b.score : b.score - a.score).slice(0, 5) }
  best(game: Game): readonly Score[] { return this.book[game] }
  /** Its place from 1, or null when five others were better. */
  add(game: Game, score: number): number | null {
    if (!(score > 0) || !Number.isFinite(score)) return null
    const row = { score: Math.round(score * 10) / 10, who: this.who }, list = this.sort(game, [...this.book[game], row]), place = list.indexOf(row)
    this.book[game] = list
    this.save()
    return place < 0 ? null : place + 1
  }
  /** Turns one letter of a row that has just been made, up or down the alphabet. */
  letter(game: Game, place: number, at: number, by: number) {
    const row = this.book[game][place - 1]
    if (!row || at < 0 || at > 2) return
    const all = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', next = all[(all.indexOf(row.who[at]!) + by + all.length) % all.length]!
    row.who = this.who = row.who.slice(0, at) + next + row.who.slice(at + 1)
    this.save()
  }
  private save() { try { this.store?.setItem(SCORES_KEY, JSON.stringify({ who: this.who, ...this.book })) } catch { /* kept for this visit */ } }
}
