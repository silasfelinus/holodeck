// Things in the air. Nothing in a room moves until a hand has been at it; then it
// flies, bounces and comes to rest here, and lies as still as before. A throw that
// would nearly have gone into CHOMP goes into CHOMP, and nothing ends up where
// nobody can get at it again. Fixed steps, so a throw is the same at any frame rate.
import type { HuntItem, Vec3 } from './contract.ts'
import { longOf, roundOf } from './place.ts'
import type { Population, Thing } from './place.ts'
import { RACK, inBay, ofBay } from './rack.ts'
import type { Bay, Board, Rack } from './rack.ts'
import { clearHalf, fetches, reachable, ringPoint } from './space.ts'
import { about, after, along, turned, unit } from './turn.ts'
import type { Turn } from './turn.ts'

export const FLIGHT = {
  gravity: 9.8, step: 1 / 120, /** Metres round the middle of the mouth that count as in it. */ capture: 0.24,
  /** A throw that would pass this near is helped the rest of the way. */ helped: 0.8,
  /** How fast a hand has to let go for it to be a throw at all. */ throw: 0.9,
  bounce: 0.38, most: 9, /** Metres past the floor's edge where things turn back. */ fence: 0.28,
}
/** How something set off: the same one is the same flight on every device. */
export type Flight = { at: Vec3; way: Vec3; turn: Turn; spin: Vec3; /** On its way to the mouth, spat out of it, over the edge, coming back over it, or back to its own place. */ goes: 'in' | 'out' | 'over' | 'back' | 'home' | null; /** Seconds until it is there, for one on its way home. */ long?: number }
export type Flying = Flight & { thing: Thing; item: HuntItem; age: number }
export type FlightEvent =
  | { kind: 'fed'; thing: Thing }
  | { kind: 'hit'; thing: Thing; at: Vec3; hard: number; what: 'floor' | 'slope' | 'top' | 'fence' }
  | { kind: 'settled'; thing: Thing; on: 'floor' | 'slope' | 'top' | 'home' }
  /** It had come down out of reach and is on its way back. */
  | { kind: 'returned'; thing: Thing }
  /** It went over the edge. What was asked for is on its way back; anything else is gone. */
  | { kind: 'splash'; thing: Thing; at: Vec3; gone: boolean }

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const far = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** The push that takes something from here to there in this many seconds. */
export const lob = (from: Vec3, to: Vec3, seconds: number): Vec3 => [(to[0] - from[0]) / seconds, (to[1] - from[1]) / seconds + FLIGHT.gravity * seconds / 2, (to[2] - from[2]) / seconds]

export class Loose {
  readonly flying: Flying[] = []
  private readonly pop: Population
  private readonly items: Map<string, HuntItem>
  private spare = 0
  /** Whether a thing is anywhere at all: what is in a hand or in CHOMP takes up no room on a shelf. */
  absent: (thing: Thing) => boolean = () => false
  constructor(pop: Population) { this.pop = pop; this.items = new Map(pop.room.items.map(item => [item.id, item])) }

  /** Lets go of a thing. `help` is how near the mouth a throw has to pass to be helped in: more for a ray than for a hand. */
  let(thing: Thing, at: Vec3, turn: Turn, push: Vec3, spin: Vec3 = [0, 0, 0], help = FLIGHT.helped): Flying {
    const speed = Math.hypot(...push), k = speed > FLIGHT.most ? FLIGHT.most / speed : 1
    let way: Vec3 = [push[0] * k, push[1] * k, push[2] * k], goes: Flying['goes'] = null
    if (speed >= FLIGHT.throw) { const into = this.helped(at, way, help); if (into) { way = into; goes = 'in' } }
    if (!goes && speed >= FLIGHT.throw && this.items.get(thing.item)!.floats && this.over(at, way)) goes = 'over'
    return this.launch(thing, { at, way, turn, spin, goes })
  }
  /** Sets something off that is already known to fly like this. */
  launch(thing: Thing, { at, way, turn, spin, goes, long }: Flight): Flying {
    const one: Flying = { thing, item: this.items.get(thing.item)!, at: [...at], way: [...way], turn: [...turn], spin: [...spin], goes, ...(long === undefined ? {} : { long }), age: 0 }
    this.flying.push(one)
    return one
  }
  /** Out of the air, wherever it is. */
  stop(thing: Thing): Flying | null { const i = this.flying.findIndex(f => f.thing === thing); return i < 0 ? null : this.flying.splice(i, 1)[0]! }
  /** Where a throw passes the mouth nearest, and, when that is near enough, the throw that would have been better. */
  private helped(at: Vec3, way: Vec3, help: number): Vec3 | null {
    const mouth = this.pop.mouth.at
    let least = Infinity, when = 0
    for (let t = 0.05; t < 1.6; t += 0.025) {
      const p: Vec3 = [at[0] + way[0] * t, at[1] + way[1] * t - FLIGHT.gravity * t * t / 2, at[2] + way[2] * t]
      if (p[1] < -0.2) break
      const d = far(p, mouth)
      if (d < least) { least = d; when = t }
    }
    // Thrown at it from across the floor counts as aimed, wherever it would have dropped.
    const to = unit([mouth[0] - at[0], 0, mouth[2] - at[2]]), flat = Math.hypot(way[0], way[2]), aimed = flat > 1 && (way[0] * to[0] + way[2] * to[2]) / flat > 0.93
    if (least > help && !aimed) return null
    const away = Math.hypot(mouth[0] - at[0], mouth[2] - at[2])
    return lob(at, mouth, Math.max(0.22, Math.min(0.85, aimed && least > help ? away / Math.max(2, flat) : when || away / 3)))
  }
  /** Throws a thing out over the edge for good, high enough to clear whatever is in between. `where` is 0 to 1. */
  overboard(thing: Thing, at: Vec3, turn: Turn, where: number) {
    const { space, room } = this.pop, board = space.stance === 'walk' ? room.board.bearing : room.board.still, bearing = (board + (where < 0.5 ? 1 : -1) * (24 + where * 20)) * Math.PI / 180, far = this.edge + 1.6 + where
    return this.launch(thing, { at, way: lob(at, [Math.sin(bearing) * far, -0.1, Math.cos(bearing) * far], 0.95), turn, spin: [5, 3, where * 8 - 4], goes: 'over' })
  }
  private get edge() { return this.pop.space.stance === 'walk' ? this.pop.space.size / 2 + FLIGHT.fence : 1.75 }
  /** Whether a throw comes down past the edge without hitting anything on its way. */
  private over(at: Vec3, way: Vec3) {
    for (let t = 0.03; t < 3; t += 0.03) {
      const p: Vec3 = [at[0] + way[0] * t, at[1] + way[1] * t - FLIGHT.gravity * t * t / 2, at[2] + way[2] * t]
      if ([...this.pop.heaps.values()].some(heap => heap.depth(p) > -0.02)) return false
      if (p[1] < 0) return Math.max(Math.abs(p[0]), Math.abs(p[2])) > this.edge + 0.2
    }
    return true
  }
  /** Through the air to where it has always stood, in no way of anything. False when it has no such place, or somebody else has it. */
  home(thing: Thing, at: Vec3, turn: Turn, long = 0.7): Flying | null {
    const { home } = thing
    if (!home || home.nook >= 0 || this.pop.things.some(o => o !== thing && !this.absent(o) && o.nook < 0 && Math.abs(o.at[1] - home.at[1]) < 0.14 && Math.hypot(o.at[0] - home.at[0], o.at[2] - home.at[2]) < 0.09)) return null
    return this.launch(thing, { at, way: lob(at, home.at, long), turn, spin: [0, 0, 0], goes: 'home', long })
  }
  /** Out of CHOMP's mouth in a bow, to somewhere it can be picked up again. `where` is 0 to 1. */
  spit(thing: Thing, where: number, seconds = 0.8): Flying {
    const { mouth } = this.pop, from = add(mouth.at, [Math.sin(mouth.yaw) * 0.16, 0.05, Math.cos(mouth.yaw) * 0.16]), back = this.home(thing, from, thing.turn, 0.95)
    if (back) return back
    const to = this.landing(where, thing)
    return this.launch(thing, { at: from, way: lob(from, to, seconds), turn: thing.turn, spin: [5 - where * 9, 3, where * 8 - 4], goes: 'out' })
  }
  /** Somewhere in reach, away from the mouth: on the floor for walkers, on the slope or a top for the others. */
  landing(where: number, thing: Thing): Vec3 {
    const { space, room, heaps, mouth } = this.pop, item = this.items.get(thing.item)!, high = this.lying(item, thing)
    const chomp = space.stance === 'walk' ? room.chomp.bearing : room.chomp.still
    if (space.stance !== 'walk' && heaps.size) {
      const [heap] = heaps.values(), y = heap!.top * (0.45 + 0.3 * where), bearing = heap!.span[0] * 0.75 + (heap!.span[1] - heap!.span[0]) * 0.6 * where
      const [x, , z] = heap!.point(bearing, y); return [x * 0.97, y + high, z * 0.97]
    }
    // Anywhere on the ring but in front of CHOMP itself.
    const bearing = chomp + 40 + where * 280, [x, z] = ringPoint(space, bearing, this.pop.racks.length ? 0.14 : 0.45), slope = [...heaps.values()].find(h => h.depth([x, 0.05, z]) > -0.02)
    if (slope) { const b = slope.bearingAt(x, z), y = slope.top * 0.4, p = slope.point(b, y); return [p[0], y + high, p[2]] }
    return far([x, mouth.at[1], z], mouth.at) < 0.3 ? [0, high, 0] : [x, high, z]
  }
  private lying(item: HuntItem, thing: Thing) { return item.rests === 'stands' ? longOf(item, thing) : roundOf(item, thing) }

  step(seconds: number): FlightEvent[] {
    const events: FlightEvent[] = []
    this.spare = Math.min(0.1, this.spare + seconds)
    while (this.spare >= FLIGHT.step) {
      this.spare -= FLIGHT.step
      for (let i = this.flying.length - 1; i >= 0; i--) if (this.move(this.flying[i]!, events)) this.flying.splice(i, 1)
    }
    return events
  }
  /** One small step. True when it is over. */
  private move(one: Flying, events: FlightEvent[]): boolean {
    const { thing, item } = one, dt = FLIGHT.step, { space, mouth, heaps, tops } = this.pop, size = this.lying(item, thing)
    one.age += dt
    one.way[1] -= FLIGHT.gravity * dt
    if (one.goes === 'home' && one.age >= one.long!) {
      const { at, turn } = thing.home!
      thing.at = [...at]; thing.turn = [...turn]; thing.zone = 'home'; thing.cell = -1; thing.layer = 0; thing.nook = -1
      events.push({ kind: 'settled', thing, on: 'home' })
      return true
    }
    const before = one.at
    const at = one.at = add(one.at, one.way, dt), rate = Math.hypot(...one.spin)
    if (rate > 0.01) one.turn = after(about(unit(one.spin), rate * dt), one.turn)
    if (one.goes === 'home') return false
    if (one.goes === 'over') {
      if (at[1] > -0.06) return false
      events.push({ kind: 'splash', thing, at: [...at], gone: !thing.wanted })
      if (!thing.wanted) return true
      at[1] = 0; one.way = lob(at, this.landing((one.age * 7.31) % 1, thing), 0.95); one.goes = 'back'; one.age = 0
      return false
    }
    // Over whatever stands round the floor, until it is nearly down.
    if (one.goes === 'back' && one.age < 0.72) return false
    if (one.goes !== 'out' && (one.goes === 'in' || one.age > 0.03) && far(at, mouth.at) < FLIGHT.capture + (one.goes === 'in' ? 0.08 : 0)) { events.push({ kind: 'fed', thing }); return true }
    const hit = (normal: Vec3, what: 'floor' | 'slope' | 'top' | 'fence', back: number, drag: number) => {
      const into = dot(one.way, normal)
      if (into >= 0) return
      if (into < -0.5) events.push({ kind: 'hit', thing, at: [...at], hard: Math.min(1, -into / 4), what })
      const along_ = add(one.way, normal, -into)
      one.way = add([along_[0] * drag, along_[1] * drag, along_[2] * drag], normal, -into > 0.6 ? -into * back : 0)
      one.spin = [one.spin[0] * 0.6 + one.way[2] * 4, one.spin[1] * 0.6, one.spin[2] * 0.6 - one.way[0] * 4]
      if (one.goes === 'in') one.goes = null
    }
    if (one.goes !== 'in') {
      const edge = this.edge
      for (const k of [0, 2] as const) if (Math.abs(at[k]) > edge) { const s = Math.sign(at[k]); at[k] = s * edge; hit(k ? [0, 0, -s] : [-s, 0, 0], 'fence', 0.4, 0.8) }
    }
    let on: 'floor' | 'slope' | 'top' | null = null
    for (const heap of heaps.values()) {
      const deep = heap.depth(at)
      if (deep > -size * 0.6) {
        const out = heap.normal(heap.bearingAt(at[0], at[2]), Math.max(0.02, at[1]))
        one.at = add(at, out, Math.min(0.05, (deep + size * 0.6) * 0.5)); hit(out, 'slope', 0.12, 0.8)
        on = 'slope'
      }
    }
    for (const top of tops) {
      const dx = at[0] - top.at[0], dz = at[2] - top.at[2], c = Math.cos(top.yaw), s = Math.sin(top.yaw), across = Math.abs(dx * c - dz * s), out = dx * s + dz * c
      if (across > top.width / 2 + 0.06 || Math.abs(out) > top.deep / 2 + 0.04 || at[1] - size > top.at[1]) continue
      if (before[1] - size >= top.at[1] - 0.06) { one.at[1] = top.at[1] + size; hit([0, 1, 0], 'top', FLIGHT.bounce, 0.8); on = 'top' }
      // Against its side: back toward the clear floor.
      else { one.at = add(one.at, [s, 0, c], 0.02); hit([s, 0, c], 'top', 0.3, 0.8) }
    }
    for (const rack of this.pop.racks) for (const [i, bay] of rack.bays.entries()) {
      // The foot of a shelf is as good as a wall, and so is its back; a board is something to come down on.
      const [across, up, out] = ofBay(bay, one.at)
      if (Math.abs(across) > bay.width / 2 + (i === 0 || i === rack.bays.length - 1 ? 0.01 : 0) || out > 0.02 || out < -rack.deep - 0.4 || up > rack.top + 0.6) continue
      const front: Vec3 = [Math.sin(bay.yaw), 0, Math.cos(bay.yaw)], deepest = -rack.deep + 0.03
      if (up + size * 0.4 < rack.open) { one.at = inBay(bay, across, up, 0.025); hit(front, 'top', 0.35, 0.7); continue }
      if (out < deepest) { one.at = inBay(bay, across, up, deepest); hit(front, 'top', 0.25, 0.6) }
      for (const board of rack.boards) if (board.bay === i && before[1] - size >= board.at[1] - 0.012 && one.at[1] - size <= board.at[1]) { one.at[1] = board.at[1] + size; hit([0, 1, 0], 'top', FLIGHT.bounce * 0.6, 0.6); on = 'top' }
    }
    if (one.at[1] <= size) { one.at[1] = size; hit([0, 1, 0], 'floor', FLIGHT.bounce, 0.72); on = 'floor' }
    if (one.age > 6 || (on && Math.hypot(...one.way) < (on === 'slope' ? 0.55 : 0.3))) return this.settle(one, on ?? 'floor', events)
    return false
  }
  private settle(one: Flying, on: 'floor' | 'slope' | 'top', events: FlightEvent[]): boolean {
    const { thing, item } = one
    const board = on === 'top' && this.pop.racks.length ? this.boardUnder(one) : null
    if (board) {
      const room = this.roomOn(board, one)
      if (room) one.at = room
    }
    if (!item.cover && (!this.within(one.at) || (board && !this.roomOn(board, one, true)))) {
      // Out of reach is out of the question.
      one.way = lob(one.at, this.landing((one.age * 7.31) % 1, thing), 0.75); one.goes = 'out'; one.age = 0
      events.push({ kind: 'returned', thing })
      return false
    }
    thing.at = [...one.at]; thing.turn = this.rest(item, one.turn); thing.zone = on; thing.cell = -1; thing.layer = 0; thing.nook = -1
    events.push({ kind: 'settled', thing, on })
    return true
  }
  private boardUnder(one: Flying): { rack: Rack; bay: Bay; board: Board } | null {
    const foot = one.at[1] - this.lying(one.item, one.thing)
    for (const rack of this.pop.racks) for (const board of rack.boards) { const bay = rack.bays[board.bay]!, [across, , out] = ofBay(bay, one.at); if (Math.abs(foot - board.at[1]) < 0.02 && Math.abs(across) <= bay.width / 2 + 0.01 && out < 0.03 && out > -rack.deep) return { rack, bay, board } }
    return null
  }
  /** The nearest spot on a board where it stands in nothing else; `here`: whether that is where it is. Behind a curtain there is none. */
  private roomOn({ rack, bay, board }: { rack: Rack; bay: Bay; board: Board }, one: Flying, here = false): Vec3 | null {
    if (board.nook >= 0) return null
    const [across, up, out] = ofBay(bay, one.at), wide = bay.width / 2 - 0.05, { thing, item } = one, size = roundOf(item, thing)
    const others = this.pop.things.filter(o => o !== thing && !this.absent(o) && !this.flying.some(f => f.thing === o) && Math.abs(o.at[1] - one.at[1]) < 0.16)
    const free = (at: Vec3) => !this.pop.books.some(b => Math.abs(b.at[1] + 0.07 - at[1]) < 0.14 && Math.hypot(b.at[0] - at[0], b.at[2] - at[2]) < 0.055 + size * 0.7) && others.every(o => Math.hypot(o.at[0] - at[0], o.at[2] - at[2]) > (size + roundOf(this.items.get(o.item)!, o)) * 0.86)
    if (here) return free(one.at) ? one.at : null
    const spots: Vec3[] = []
    for (const o of [Math.max(-rack.deep + 0.07, Math.min(-0.06, out)), ...RACK.rows.filter(r => r < rack.deep - 0.05).map(r => -r)]) for (let k = 0; k <= 12; k++) for (const s of k ? [1, -1] : [1]) { const a = across + s * k * 0.025; if (Math.abs(a) <= wide) spots.push(inBay(bay, a, up, o)) }
    const near = (at: Vec3) => Math.hypot(at[0] - one.at[0], at[2] - one.at[2])
    return spots.filter(at => near(at) < 0.3 && free(at)).sort((a, b) => near(a) - near(b))[0] ?? null
  }
  private within(at: Vec3) {
    const { space } = this.pop
    // Somebody with a ray gets everything back from the floor; feet need it within an arm's length of where they can stand.
    return reachable(space, at) || (fetches(space) && at[1] < 0.4 && Math.max(Math.abs(at[0]), Math.abs(at[2])) < Math.max(1.8, clearHalf(space) + 1))
  }
  /** Everything lands on its feet, or flat. */
  private rest(item: HuntItem, turn: Turn): Turn {
    const up = turned(turn, [0, 1, 0]), ahead = turned(turn, [0, 0, 1])
    if (item.rests === 'stands') return about([0, 1, 0], Math.atan2(ahead[0], ahead[2]))
    return Math.hypot(up[0], up[2]) > 0.05 ? along([up[0], 0, up[2]]) : along([1, 0, 0])
  }
}
