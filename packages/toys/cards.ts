// How loose cards lie, fan, fly and land (Conductor holodeck/t-205): the same in VR, in AR
// and on the page. Which card is where is decks.ts; what it looks like is drawn by the client.
// Pure numbers; metres, x right, y up, z ahead.
import { add, type Struck, type Vec3, type World } from './world.ts'

/** A poker card, a little thicker than a real one, so that a deck of 52 fills a hand. */
export const CARD = { w: 0.064, h: 0.089, thick: 0.00034 }
/** How near a hand has to be to the deck, and to a card. */
export const REACH = { deck: 0.13, card: 0.085, far: 4 }
/** Slower than this and a card is laid down, faster and it is thrown. */
export const GENTLE = 1.3

// ----- in a hand -----
export type FanSpot = { x: number; y: number; /** Turned this much clockwise, as its owner sees it. */ turn: number; /** Toward its owner. */ near: number }
/** Where each card of a fan is, from the middle one. The last is in front, so that every corner shows. */
export function fan(many: number, raised = -1): FanSpot[] {
  const pivot = 0.17, step = many > 1 ? Math.min(0.17, 2.2 / (many - 1)) : 0
  return Array.from({ length: many }, (_, i) => {
    const turn = (i - (many - 1) / 2) * step, out = pivot + (i === raised ? 0.022 : 0)
    return { x: Math.sin(turn) * out, y: Math.cos(turn) * out - pivot, turn, near: i * 0.0007 }
  })
}

// ----- on a table or the floor -----
/** A card that lies flat: its middle, which way its top points, and how many lie under it. */
export type Lying = { at: Vec3; yaw: number; level: number }
const corners = ({ at: [x, , z], yaw }: Pick<Lying, 'at' | 'yaw'>, slack: number) => {
  const c = Math.cos(yaw), s = Math.sin(yaw), w = CARD.w / 2 - slack, h = CARD.h / 2 - slack
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([a, b]) => [x + a! * c + b! * s, z - a! * s + b! * c] as const)
}
/** Whether two cards cover each other anywhere. */
export function covers(a: Pick<Lying, 'at' | 'yaw'>, b: Pick<Lying, 'at' | 'yaw'>): boolean {
  if (Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) > Math.hypot(CARD.w, CARD.h)) return false
  const one = corners(a, 0.0005), two = corners(b, 0.0005)
  for (const yaw of [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2]) {
    const x = Math.cos(yaw), z = -Math.sin(yaw), on = (box: typeof one) => box.map(p => p[0] * x + p[1] * z), p = on(one), q = on(two)
    if (Math.max(...p) < Math.min(...q) || Math.max(...q) < Math.min(...p)) return false
  }
  return true
}
/** On top of whatever lies there already. `at` is a place on the table itself. */
export function rest(at: Vec3, yaw: number, others: Iterable<Lying>): Lying {
  let level = 0
  for (const other of others) {
    const table = other.at[1] - lift(other.level)
    if (Math.abs(table - at[1]) < 0.02 && other.level >= level && covers({ at, yaw }, other)) level = other.level + 1
  }
  return { at: [at[0], at[1] + lift(level), at[2]], yaw, level }
}
/** A hair apart, or they flicker through each other. */
const lift = (level: number) => 0.0012 + level * 0.0006
/** A whole deck laid out in front of somebody: rows, the first card at the far left. */
export function spread(many: number): { x: number; z: number }[] {
  const wide = many <= 7 ? many : many <= 24 ? Math.ceil(many / 2) : Math.ceil(many / Math.ceil(many / 14)), rows = Math.ceil(many / wide)
  return Array.from({ length: many }, (_, i) => ({ x: (i % wide - (wide - 1) / 2) * (CARD.w + 0.008), z: ((rows - 1) / 2 - Math.floor(i / wide)) * (CARD.h + 0.01) }))
}

/**
 * Where a card is put down gently with nothing known to be there, as on a real table in AR, there is a table
 * from then on: what is laid or dealt next to it lies on it as well.
 */
export class Tops {
  readonly list: { at: Vec3; wide: number }[] = []
  /** A table as wide as an arm reaches, this high. */
  teach(at: Vec3, wide = 0.55) {
    const known = this.list.find(top => Math.abs(top.at[1] - at[1]) < 0.06 && Math.hypot(top.at[0] - at[0], top.at[2] - at[2]) < top.wide)
    if (known) return known.at[1]
    this.list.push({ at: [...at], wide })
    if (this.list.length > 6) this.list.shift()
    return at[1]
  }
  over(world: World): World {
    return {
      trace: (from, to, radius) => {
        let hit: Struck | null = world.trace(from, to, radius)
        for (const { at, wide } of this.list) {
          const y = at[1] + radius
          if (from[1] < y || to[1] >= y) continue
          const t = (from[1] - y) / (from[1] - to[1]), point = add(from, [to[0] - from[0], to[1] - from[1], to[2] - from[2]], t)
          if (t < (hit?.at ?? Infinity) && Math.hypot(point[0] - at[0], point[2] - at[2]) < wide) hit = { at: t, point, normal: [0, 1, 0] }
        }
        return hit
      },
      under: (x, z, y) => this.list.reduce((top, { at, wide }) => at[1] <= y + 0.02 && Math.hypot(x - at[0], z - at[2]) < wide && !(at[1] <= top) ? at[1] : top, world.under(x, z, y)),
    }
  }
  clear() { this.list.length = 0 }
}
/** What a gentle hand lays a card on from here: nothing when it would have to fall too far for that. */
export function below(world: World, at: Vec3, far = 0.3): number | null {
  const y = world.under(at[0], at[2], at[1] + 0.06)
  return Number.isFinite(y) && at[1] - y <= far ? y : null
}

/** Where a card that is dealt along this way comes to lie: what is pointed at, or the ground at the foot of it. */
export function dealt(world: World, from: Vec3, way: Vec3, floor: number): Vec3 {
  const far = REACH.far, to = add(from, way, far), hit = world.trace(from, to, 0.004)
  if (hit && hit.normal[1] > 0.6) return [hit.point[0], hit.point[1] - 0.004, hit.point[2]]
  // Not at the sky: an easy throw ahead. Not into a wall: at its foot.
  const flat = Math.hypot(way[0], way[2]) || 1, reach = hit ? Math.max(0, hit.at * far * flat - 0.1) : 1.6
  const x = from[0] + way[0] / flat * reach, z = from[2] + way[2] / flat * reach
  const y = world.under(x, z, hit ? Math.min(from[1], hit.point[1]) : from[1])
  return [x, Number.isFinite(y) ? y : floor, z]
}

// ----- in the air -----
export type Flying = { at: Vec3; v: Vec3; yaw: number; /** Turns round itself, radians a second. */ spin: number; age: number }
export const fling = (at: Vec3, v: Vec3, yaw: number): Flying => {
  const fast = Math.hypot(...v), k = fast > 9 ? 9 / fast : 1
  return { at: [...at], v: [v[0] * k, v[1] * k, v[2] * k], yaw, spin: Math.min(26, 5 + fast * 4) * (v[0] < 0 ? -1 : 1), age: 0 }
}
/** A spinning card sails: quick along, slow down. True once it lies. */
export function sail(card: Flying, seconds: number, world: World): boolean {
  const dt = Math.min(0.05, Math.max(0, seconds)), { v } = card
  card.age += dt
  // The faster it goes the better the air carries it.
  const along = Math.hypot(v[0], v[2]), carried = Math.min(0.75, along * 0.16)
  v[1] -= 9.8 * (1 - carried) * dt
  const falls = Math.exp(-(v[1] < 0 ? 4.2 : 1.4) * dt), slows = Math.exp(-0.75 * dt)
  v[0] *= slows; v[1] *= falls; v[2] *= slows
  card.yaw += card.spin * dt; card.spin *= Math.exp(-0.5 * dt)
  let to = add(card.at, v, dt)
  const hit = world.trace(card.at, to, 0.004)
  if (hit) {
    if (hit.normal[1] > 0.6) { card.at = [hit.point[0], hit.point[1] - 0.004, hit.point[2]]; return true }
    const into = v[0] * hit.normal[0] + v[1] * hit.normal[1] + v[2] * hit.normal[2]
    for (const i of [0, 1, 2] as const) v[i] = (v[i] - 1.35 * into * hit.normal[i]) * 0.5
    card.spin *= -0.4; to = add(hit.point, hit.normal, 0.006)
  }
  card.at = to
  return false
}

// ----- what a hand does -----
export type Press = { /** Closed, or opened. */ edge: 'close' | 'open' | null; /** It was only a tap. */ tap: boolean }
export class Hand {
  private down = false
  private since = 0
  step(closed: boolean, now: number): Press {
    if (closed === this.down) return { edge: null, tap: false }
    this.down = closed
    if (closed) { this.since = now; return { edge: 'close', tap: false } }
    return { edge: 'open', tap: now - this.since < 0.35 }
  }
  forget(closed = false) { this.down = closed; this.since = -9 }
}
/** A hand that shakes: to and fro at least this often, this fast, within a moment. */
export class Shake {
  private last: Vec3 = [0, 0, 0]
  private readonly turns: number[] = []
  step(v: Vec3, now: number): boolean {
    const fast = Math.hypot(...v)
    if (fast < 0.8) return false
    if (v[0] * this.last[0] + v[1] * this.last[1] + v[2] * this.last[2] < 0) this.turns.push(now)
    this.last = [...v]
    while (this.turns.length && now - this.turns[0]! > 0.9) this.turns.shift()
    if (this.turns.length < 4) return false
    this.turns.length = 0
    return true
  }
}
