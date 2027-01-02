// Every globe that is not simply standing on its shelf: in a hand, in the air, on the floor, in
// pieces. A place gives up its globe when somebody takes it and grows another once that one has
// come to its end, whatever the end was, so nothing is ever lost and nothing is there twice.
// Rules and motion only. Whoever draws it hands over places, so it stands in any room.
import { CAULDRON, LAB, PLAN, SOLID, alcoveAt, nearestSide } from './plan.ts'
import type { Place, Vec3 } from './plan.ts'
import type { Pot } from './stage.ts'

export type Side = 'left' | 'right'
/** x, y, z, w. */
export type Turn = [number, number, number, number]
/** hand: held. come: on its way into a hand. fly: on its way into the cauldron. home: back to its place.
 * fall: let go of. rest: lying somewhere. rise: up out of the cauldron, new. */
export type Going = 'hand' | 'come' | 'fly' | 'home' | 'fall' | 'rest' | 'rise'
export type Loose = {
  id: number; element: string; going: Going; at: Vec3; turn: Turn; v: Vec3; spin: Vec3; side: Side | null
  /** The place that waits for it. */
  from: number | null
  t: number; begin: Vec3; stir: number
}
export type News =
  | { kind: 'take' | 'drop' | 'rest' | 'home'; element: string; at: Vec3; side: Side | null }
  | { kind: 'break'; element: string; at: Vec3; v: Vec3 }
  | { kind: 'splash'; element: string; at: Vec3 }
/** What a room is to a globe: how far down there is something to lie on, and what stands in its way. */
export type Ground = {
  floor(at: Vec3): number; wall(at: Vec3, radius: number): Vec3 | null
  /** Cushions: what lands here does not break. */
  soft?(at: Vec3): boolean
  /** Further off than anybody throws: back it goes. */
  out?(at: Vec3): boolean
  /** What is put down here stays put down. */
  stays?: boolean
}
export type Hand = { side: Side; at: Vec3; turn: Turn; grip: boolean; busy: boolean }

const G = 7.4, R = PLAN.globe.glass, STEP = 1 / 120
/** Faster than this, and glass is glass. */
export const BREAKS = 2.3
/** A place grows its globe again this long after the last one's end, and takes this long about it. */
export const REGROW = 1.4, GROWN = 0.7
/** At most this many are about at once: the one that has been lying longest goes home. */
export const MOST = 8
/** How near a hand has to be to close on one. */
export const REACH = 0.15
const IN_HAND = 0.055

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const far = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const length = (v: Vec3) => Math.hypot(...v)
export const yawTurn = (yaw: number): Turn => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
export function turnBy([ax, ay, az, aw]: Turn, [bx, by, bz, bw]: Turn): Turn { return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz] }
function blend(a: Turn, b: Turn, k: number): Turn { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => v + (b[i]! * s - v) * k) as Turn, l = Math.hypot(...q) || 1; return q.map(v => v / l) as Turn }
const soft = (t: number) => t * t * (3 - 2 * t)

/** The tower room's own ground: floor, workbench, shelves, the pot's outside. */
export const TOWER: Ground = {
  floor([x, , z]) { for (const s of SOLID.slice(2)) if (Math.hypot(x - s.x, z - s.z) < s.radius) return s.top; return 0 },
  wall(at, radius) {
    const { side, left } = nearestSide(at[0], at[2]), deep = alcoveAt(side) === null || at[1] > 2 ? 0 : PLAN.shelf.depth
    if (left < deep + radius) { const a = side * 2 * Math.PI / PLAN.sides; return [-Math.sin(a), 0, -Math.cos(a)] }
    const out = Math.hypot(at[0], at[2]), { rim, body, top } = CAULDRON, wide = at[1] > top - 0.12 ? rim + 0.02 : body
    // Over the mouth there is nothing in the way.
    if (at[1] < top + radius * 0.5 && out < wide + radius && out > CAULDRON.inner * 0.8) return [at[0] / out, 0, at[2] / out]
    return null
  },
}
/** Whether something here, going down, goes into the pot. */
export const overPot = ([x, y, z]: Vec3, pot: Pot = CAULDRON) => Math.hypot(x, z) < pot.inner && y < pot.top + 0.05 && y > pot.brew - 0.2
/** Out of every room there is. */
const LOST = ([x, y, z]: Vec3) => y < -1 || Math.hypot(x, z) > LAB.corner + 1

export class Globes {
  readonly loose: Loose[] = []
  readonly news: News[] = []
  /** What stands in each place, or null where there is nothing yet. */
  readonly standing: (string | null)[]
  /** 0: nothing there. 1: grown. */
  readonly grown: Float32Array
  private readonly waits: Float32Array
  places: readonly Place[]
  private ground: Ground; private pot: Pot; private next = 1; private readonly held = new Map<Side, { grip: boolean; past: { at: Vec3; turn: Turn; t: number }[] }>(); private time = 0
  /** Turned off, a globe that would break rolls home instead. */
  breaks = true

  constructor(places: readonly Place[], ground: Ground = TOWER, pot: Pot = CAULDRON) { this.places = places; this.ground = ground; this.pot = pot; this.standing = places.map(() => null); this.grown = new Float32Array(places.length); this.waits = new Float32Array(places.length) }

  /** The same globes in another room, or in this one set out afresh. There have to be as many places as before. */
  move(places: readonly Place[], ground: Ground, pot: Pot) { this.settle(); this.places = places; this.ground = ground; this.pot = pot }
  /** Says what belongs in a place. It grows there unless `grown`, and stays away while its last one is about. */
  stand(place: number, element: string | null, grown = false) {
    if (this.standing[place] === element) return
    this.standing[place] = element
    for (const g of this.loose) if (g.from === place && g.element !== element) g.from = null
    this.grown[place] = element && grown && !this.isOut(place) ? 1 : 0; this.waits[place] = 0
  }
  isOut(place: number) { return this.loose.some(g => g.from === place) }
  /** Whether there is a globe to take here. */
  has(place: number) { return this.standing[place] !== null && this.grown[place]! > 0.6 }
  private give(place: number, going: Going, side: Side | null): Loose | null {
    const element = this.standing[place]
    if (!element || !this.has(place)) return null
    const { at, yaw } = this.places[place]!
    this.grown[place] = 0; this.waits[place] = REGROW
    return this.make(element, going, [...at], yawTurn(yaw), side, place)
  }
  private make(element: string, going: Going, at: Vec3, turn: Turn, side: Side | null, from: number | null): Loose {
    while (this.loose.length >= MOST) { const idle = this.loose.find(g => g.going === 'rest') ?? this.loose.find(g => g.going !== 'hand' && g.going !== 'come' && g.going !== 'rise') ?? this.loose[0]!; this.end(idle) }
    const globe: Loose = { id: this.next++, element, going, at, turn, v: [0, 0, 0], spin: [0, 0, 0], side, from, t: 0, begin: [...at], stir: 0 }
    this.loose.push(globe); return globe
  }
  private end(globe: Loose) { const i = this.loose.indexOf(globe); if (i >= 0) this.loose.splice(i, 1); if (globe.from !== null) this.waits[globe.from] = REGROW }
  heldBy(side: Side) { return this.loose.find(g => g.side === side && (g.going === 'hand' || g.going === 'come')) ?? null }

  // ---- What people do with them
  /** Into a hand from a place, however far off it is. */
  take(place: number, side: Side): Loose | null { if (this.heldBy(side)) return null; const globe = this.give(place, 'come', side); if (globe) this.news.push({ kind: 'take', element: globe.element, at: globe.at, side }); return globe }
  /** A copy out of the air: what the book hands over when its shelf cannot. */
  summon(element: string, side: Side, at: Vec3): Loose | null { if (this.heldBy(side)) return null; const globe = this.make(element, 'come', [...at], [0, 0, 0, 1], side, null); this.news.push({ kind: 'take', element, at: globe.at, side }); return globe }
  catch(globe: Loose, side: Side): boolean {
    if (this.heldBy(side) || globe.going === 'fly' || (globe.going === 'hand' && globe.side === side)) return false
    globe.going = 'come'; globe.side = side; globe.t = 0; globe.begin = [...globe.at]; this.news.push({ kind: 'take', element: globe.element, at: globe.at, side }); return true
  }
  /** Straight into the cauldron: the way for whoever would rather not throw. */
  toPot(place: number): Loose | null { return this.give(place, 'fly', null) }
  send(globe: Loose, going: 'fly' | 'home') { globe.going = going; globe.side = null; globe.t = 0; globe.begin = [...globe.at]; globe.v = [0, 0, 0] }
  /** One that nobody has to fetch from anywhere. */
  sendNew(element: string, at: Vec3) { return this.make(element, 'fly', [...at], [0, 0, 0, 1], null, null) }
  /** What the cauldron made, on its way up. `place` is where it will live. */
  rise(element: string, place: number | null): Loose { const globe = this.make(element, 'rise', [0, this.pot.brew - 0.1, 0], yawTurn(Math.PI), null, place); if (place !== null) { this.grown[place] = 0; this.waits[place] = 0 } return globe }
  smash(globe: Loose) { this.news.push({ kind: 'break', element: globe.element, at: add(globe.at, [0, PLAN.globe.middle, 0]), v: globe.v }); this.end(globe) }
  letGo(side: Side) {
    const globe = this.heldBy(side), past = this.held.get(side)?.past ?? []
    if (!globe) return
    globe.side = null; globe.going = 'fall'; globe.t = 0
    const last = past.at(-1), before = past.find(p => last && last.t - p.t < 0.075) ?? last
    if (last && before && last.t > before.t) {
      const dt = last.t - before.t; globe.v = add(last.at, before.at, -1).map(v => Math.max(-9, Math.min(9, v / dt * 1.15))) as Vec3
      const q = turnBy(last.turn, [-before.turn[0], -before.turn[1], -before.turn[2], before.turn[3]]), s = q[3] < 0 ? -1 : 1; globe.spin = [q[0], q[1], q[2]].map(v => Math.max(-14, Math.min(14, 2 * v * s / dt))) as Vec3
    } else { globe.v = [0, 0, 0]; globe.spin = [0, 0, 0] }
    // Held out over the pot and simply let go of, it goes in.
    if (length(globe.v) < 0.9 && Math.hypot(globe.at[0], globe.at[2]) < this.pot.rim + 0.06 && globe.at[1] > this.pot.brew - 0.1) { this.send(globe, 'fly'); return }
    this.news.push({ kind: 'drop', element: globe.element, at: globe.at, side })
    if (length(globe.v) < 1.1 && this.nearPlace(globe) !== null) this.send(globe, 'home')
  }
  /** Its own place, when it is let go of about there. */
  private nearPlace(globe: Loose): number | null { return globe.from !== null && far(globe.at, this.places[globe.from]!.at) < 0.3 ? globe.from : null }
  /** Everybody has left: nothing hangs in the air, and nothing is missing next time. */
  settle() { this.loose.length = 0; this.news.length = 0; this.held.clear(); for (let i = 0; i < this.places.length; i++) { this.waits[i] = 0; this.grown[i] = this.standing[i] ? 1 : 0 } }

  // ---- Every frame
  update(seconds: number, hands: readonly Hand[]) {
    this.time += seconds
    for (let i = 0; i < this.places.length; i++) if (this.standing[i] && this.grown[i]! < 1 && !this.isOut(i)) { if (this.waits[i]! > 0) this.waits[i]! -= seconds; else this.grown[i] = Math.min(1, this.grown[i]! + seconds / GROWN) }
    for (const side of ['left', 'right'] as const) {
      const hand = hands.find(h => h.side === side)
      // A hand that is lost from sight keeps hold for a moment, and then the globe goes home by itself.
      if (!hand) { const globe = this.heldBy(side); if (globe && (globe.t += seconds) > 1.2) this.send(globe, 'home'); this.held.delete(side); continue }
      const was = this.held.get(side) ?? { grip: false, past: [] }; this.held.set(side, was)
      was.past.push({ at: [...hand.at], turn: [...hand.turn], t: this.time }); while (was.past.length > 14) was.past.shift()
      const globe = this.heldBy(side)
      if (globe) this.carry(globe, hand, seconds)
      was.grip = hand.grip
    }
    for (const globe of [...this.loose]) {
      globe.stir = Math.max(0, globe.stir - seconds * 0.6)
      if (globe.going === 'hand' || globe.going === 'come') continue
      globe.t += seconds
      if (globe.going === 'fly') this.flying(globe)
      else if (globe.going === 'home') this.homing(globe)
      else if (globe.going === 'rise') this.rising(globe, seconds)
      else if (globe.going === 'fall') { for (let left = Math.min(seconds, 0.1); left > 1e-6 && globe.going === 'fall' && this.loose.includes(globe); left -= STEP) this.falling(globe, Math.min(STEP, left)) }
      else if (globe.t > 7 && !this.ground.stays) this.send(globe, 'home')
    }
  }
  private carry(globe: Loose, hand: Hand, seconds: number) {
    const [x, y, z, w] = hand.turn
    // Its foot sits in the palm: a little ahead of the grip and upright with it.
    const palm: Vec3 = [hand.at[0] + IN_HAND * 2 * (x * z + w * y), hand.at[1] + IN_HAND * 2 * (y * z - w * x) - PLAN.globe.middle * 0.35, hand.at[2] + IN_HAND * (1 - 2 * (x * x + y * y))]
    const want = turnBy(hand.turn, [0, 1, 0, 0])
    if (globe.going === 'come') {
      globe.t += seconds; const long = Math.max(0.12, Math.min(0.45, far(globe.begin, palm) * 0.16)), k = soft(Math.min(1, globe.t / long))
      const before = globe.at; globe.at = [0, 1, 2].map(i => globe.begin[i]! + (palm[i]! - globe.begin[i]!) * k) as Vec3; globe.at[1] += Math.sin(k * Math.PI) * Math.min(0.25, far(globe.begin, palm) * 0.12); globe.turn = blend(globe.turn, want, k); void before
      if (k >= 1) { globe.going = 'hand'; globe.t = 0 }
    } else {
      const moved = far(globe.at, palm) / Math.max(seconds, 1e-3); if (moved > 0.9) globe.stir = Math.min(1, globe.stir + seconds * moved * 1.4)
      globe.at = palm; globe.turn = want; globe.t = 0
    }
  }
  private flying(globe: Loose) {
    const { pot } = this, to: Vec3 = [0, pot.brew, 0], long = 0.45 + Math.min(0.5, far(globe.begin, to) * 0.13), k = Math.min(1, globe.t / long), over = Math.max(pot.top + 0.42, globe.begin[1] + 0.12)
    // Up and over the rim, whatever it came from.
    globe.at = [0, 1, 2].map(i => globe.begin[i]! + (to[i]! - globe.begin[i]!) * soft(Math.min(1, k * 1.12))) as Vec3; const p = 1 - k; globe.at[1] = p * p * globe.begin[1] + 2 * p * k * (over * 1.35) + k * k * to[1]
    globe.turn = turnBy(globe.turn, [0.03, 0.02, 0.01, Math.sqrt(1 - 0.0014)])
    if (k >= 1) { this.news.push({ kind: 'splash', element: globe.element, at: to }); this.end(globe) }
  }
  private homing(globe: Loose) {
    const place = globe.from === null ? null : this.places[globe.from]!, long = 0.35 + (place ? Math.min(0.8, far(globe.begin, place.at) * 0.2) : 0.2), k = soft(Math.min(1, globe.t / long))
    if (place) { globe.at = [0, 1, 2].map(i => globe.begin[i]! + (place.at[i]! - globe.begin[i]!) * k) as Vec3; globe.at[1] += Math.sin(k * Math.PI) * Math.min(0.3, far(globe.begin, place.at) * 0.12); globe.turn = blend(globe.turn, yawTurn(place.yaw), k) }
    if (k < 1) return
    const { from } = globe; this.end(globe); this.news.push({ kind: 'home', element: globe.element, at: globe.at, side: null })
    if (from !== null) { this.waits[from] = 0; this.grown[from] = 1 }
  }
  private rising(globe: Loose, seconds: number) {
    const k = soft(Math.min(1, globe.t / 1.1)); globe.at = [0, this.pot.brew - 0.1 + k * this.pot.rise + Math.sin(globe.t * 1.7) * 0.012 * k, 0]; const a = Math.max(0.35, 5 * (1 - globe.t / 1.1)) * seconds / 2; globe.turn = turnBy([0, Math.sin(a), 0, Math.cos(a)], globe.turn)
  }
  private falling(globe: Loose, dt: number) {
    const { v } = globe, was = globe.at[1]; v[1] -= G * dt; globe.at = add(globe.at, v, dt)
    const s = length(globe.spin); if (s > 0.01) { const a = s * dt / 2, k = Math.sin(a) / s; globe.turn = turnBy([globe.spin[0] * k, globe.spin[1] * k, globe.spin[2] * k, Math.cos(a)], globe.turn); const l = Math.hypot(...globe.turn); globe.turn = globe.turn.map(q => q / l) as Turn }
    if (v[1] < 0 && overPot(globe.at, this.pot) && was >= this.pot.brew) { this.news.push({ kind: 'splash', element: globe.element, at: [globe.at[0], this.pot.brew, globe.at[2]] }); this.end(globe); return }
    const wall = this.ground.wall(add(globe.at, [0, PLAN.globe.middle, 0]), R)
    if (wall) {
      const into = -(v[0] * wall[0] + v[1] * wall[1] + v[2] * wall[2])
      if (into > 0) { if (this.hit(globe, into)) return; globe.v = add(v, wall, into * 1.35); globe.v = globe.v.map(k => k * 0.8) as Vec3 }
      globe.at = add(globe.at, wall, 0.004)
    }
    const floor = this.ground.floor(globe.at)
    if (globe.at[1] <= floor && was > floor - 0.12) {
      const into = -v[1]; globe.at[1] = floor
      if (this.hit(globe, Math.hypot(into, length([v[0], 0, v[2]]) * 0.5))) return
      if (into < 0.5) { globe.going = 'rest'; globe.t = 0; globe.v = [0, 0, 0]; globe.spin = [0, 0, 0]; this.news.push({ kind: 'rest', element: globe.element, at: globe.at, side: null }); const yaw = 2 * Math.atan2(globe.turn[1], globe.turn[3]); globe.turn = yawTurn(yaw); return }
      globe.v = [v[0] * 0.6, into * 0.32, v[2] * 0.6]
    }
    if ((this.ground.out ?? LOST)(globe.at)) this.send(globe, 'home')
  }
  private hit(globe: Loose, speed: number): boolean { if (speed < (this.ground.soft?.(globe.at) ? BREAKS * 3 : BREAKS)) return false; if (!this.breaks) { this.send(globe, 'home'); return true } this.smash(globe); return true }
}
