// The spells: fire burns paper, stone lifts and shields, ice puts out flames and
// stops things. Everyone has them from the start (owner direction 2026-12-22:
// "let's not bother unlocking them ... Maybe a few are special and hidden"); true
// flight is the hidden one. What has been found and opened is remembered on this
// device. Pure numbers.
import type { Gate, Power, Solid, Vec3 } from './plan.ts'
import type { Solids } from './solids.ts'

export const POWERS: Record<Power, { name: string; color: string; how: string; keys: string }> = {
  fire: { name: 'FIRE', color: '#ff7a2b', how: 'Hold the trigger, then throw.', keys: 'Click to throw.' },
  stone: { name: 'STONE', color: '#d9b27a', how: 'Point at the street, hold the trigger, lift.', keys: 'Hold the button on the street.' },
  ice: { name: 'ICE', color: '#7ab8ff', how: 'Hand to your mouth, hold the trigger, breathe out.', keys: 'Hold the button and look.' },
  soar: { name: 'TRUE FLIGHT', color: '#d9b3ff', how: 'Reach out a fist and squeeze. Two go faster.', keys: 'Look and go. Space up, C down, Shift fast.' },
}
export const SPELLS = ['fire', 'stone', 'ice'] as const
export const HIDDEN = ['soar'] as const
export const KIT_KEY = 'holodeck.superfamous-powers.v1'
type Store = Pick<Storage, 'getItem' | 'setItem'>

export class Kit {
  readonly found = new Set<Power>()
  readonly opened = new Set<string>()
  /** The admin's switch: the hidden ones too, with nothing marked as found. */
  all = false
  private readonly store: Store | undefined
  constructor(store?: Store, gates: readonly Gate[] = []) {
    this.store = store
    try {
      const saved = JSON.parse(store?.getItem(KIT_KEY) ?? '{}') as { found?: unknown; opened?: unknown }
      if (Array.isArray(saved?.found)) for (const p of HIDDEN) if (saved.found.includes(p)) this.found.add(p)
      if (Array.isArray(saved?.opened)) for (const { id } of gates) if (saved.opened.includes(id)) this.opened.add(id)
    } catch { /* a damaged record starts over */ }
  }
  has(power: Power) { return this.all || !(HIDDEN as readonly Power[]).includes(power) || this.found.has(power) }
  take(power: Power) { if (this.found.has(power)) return false; this.found.add(power); this.save(); return true }
  open(id: string) { if (this.opened.has(id)) return false; this.opened.add(id); this.save(); return true }
  again() { this.found.clear(); this.opened.clear(); this.save() }
  private save() { try { this.store?.setItem(KIT_KEY, JSON.stringify({ found: [...this.found], opened: [...this.opened] })) } catch { /* kept for this visit */ } }
}

/** Stone: how wide a block is, how high it goes, how fast, how many, and how far away. */
export const BLOCK = { wide: 2.4, high: 9, rise: 8, most: 5, reach: 14, near: 2.2, lift: 12 }
export type Block = { solid: Solid; want: number; at: [number, number]; sinking: boolean }
/** Blocks of the street itself, raised by a lifting hand. Whoever stands on one goes up with it. */
export class Quarry {
  readonly blocks: Block[] = []
  private readonly solids: Solids
  constructor(solids: Solids) { this.solids = solids }
  /** The spot on the street this hand points at, or null; under the visitor's own feet when it is close by. */
  aim(hand: Vec3, point: Vec3, feet: Vec3): [number, number] | null {
    if (point[1] > -0.42 || feet[1] > 0.3) return null
    const t = -hand[1] / point[1], x = hand[0] + point[0] * t, z = hand[2] + point[2] * t, far = Math.hypot(x - feet[0], z - feet[2])
    if (far > BLOCK.reach) return null
    return far < BLOCK.near ? [feet[0], feet[2]] : [x, z]
  }
  /** Starts a block there, if there is room for one. */
  raise([x, z]: [number, number]): Block | null {
    const r = BLOCK.wide / 2, solid: Solid = { min: [x - r, 0, z - r], max: [x + r, 0.02, z + r] }
    if (this.room(solid) < 0.6) return null
    const block: Block = { solid, want: 0.3, at: [x, z], sinking: false }
    this.solids.add(solid); this.blocks.push(block)
    const up = this.blocks.filter(b => !b.sinking)
    if (up.length > BLOCK.most) up[0]!.sinking = true
    return block
  }
  /** How high something standing here can go before it meets what is above, or what it would grow into. */
  private room(mine: Solid): number {
    let room = BLOCK.high
    for (const s of this.solids.near(mine.min[0], mine.min[2], mine.max[0], mine.max[2])) {
      if (s === mine || s.max[0] <= mine.min[0] + 0.25 || s.min[0] >= mine.max[0] - 0.25 || s.max[2] <= mine.min[2] + 0.25 || s.min[2] >= mine.max[2] - 0.25) continue
      room = Math.min(room, s.min[1] - 2.2)
    }
    return room
  }
  /** `lifted` is how far the hand has come up, in metres. */
  lift(block: Block, lifted: number) { block.want = Math.min(this.room(block.solid), Math.max(block.want, 0.3 + lifted * BLOCK.lift)) }
  step(seconds: number) {
    for (let i = this.blocks.length - 1; i >= 0; i--) {
      const b = this.blocks[i]!, goal = b.sinking ? 0 : b.want, by = BLOCK.rise * Math.min(0.05, seconds)
      b.solid.max[1] += Math.min(by, Math.max(-by, goal - b.solid.max[1]))
      if (b.sinking && b.solid.max[1] < 0.03) { this.solids.remove(b.solid); this.blocks.splice(i, 1) }
    }
  }
  clear() { for (const b of this.blocks) this.solids.remove(b.solid); this.blocks.length = 0 }
}

/** Ice: how far a breath goes, how wide, and how long it takes to put out a wall of flames. */
export const BREATH = { reach: 11, spread: 0.86, seconds: 0.9, mouth: 0.27 }
export function atMouth(eyes: Vec3, look: Vec3, hand: Vec3): boolean {
  return Math.hypot(hand[0] - eyes[0] - look[0] * 0.1, hand[1] - eyes[1] + 0.1, hand[2] - eyes[2] - look[2] * 0.1) < BREATH.mouth
}
/** Whether a point, or the nearest side of a box, is in the breath. */
export function breathOn(from: Vec3, way: Vec3, to: Vec3): boolean {
  const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], long = Math.hypot(...d)
  return long < BREATH.reach && (long < 0.8 || (d[0] * way[0] + d[1] * way[1] + d[2] * way[2]) / long > BREATH.spread)
}
export function breathInto(from: Vec3, way: Vec3, box: Solid): boolean {
  for (const t of [1, 2.5, 4, 6, 8, 10]) {
    const at = from.map((v, i) => v + way[i]! * t) as Vec3
    if (at.every((v, i) => v > box.min[i]! - 0.6 && v < box.max[i]! + 0.6)) return true
  }
  return false
}

/** The critics at the end of their lane: a tomato every `every` seconds for anyone they can see coming. */
export const CRITICS = { every: 0.62, sight: 23, speed: 11, shove: 2.7, radius: 0.24, hit: 0.75 }
export type Tomato = { at: Vec3; way: Vec3; born: number }
export class Critics {
  readonly tomatoes: Tomato[] = []
  private next = 0
  private turn = 0
  quietUntil = 0
  private readonly solids: Solids
  private readonly seats: readonly Vec3[]
  constructor(seats: readonly Vec3[], solids: Solids) { this.seats = seats; this.solids = solids }
  /** One frame. `target` is the visitor's chest. Tells what was hit: the visitor, or something in between. */
  step(now: number, seconds: number, target: Vec3): { kind: 'you' | 'wall'; at: Vec3; way: Vec3 }[] {
    const seat = this.seats[this.turn % this.seats.length]
    if (seat && now >= this.next && now >= this.quietUntil && Math.hypot(seat[0] - target[0], seat[2] - target[2]) < CRITICS.sight && Math.abs(seat[2] - target[2]) < 3.4 && target[1] < 5.5) {
      const d: Vec3 = [target[0] - seat[0], target[1] - seat[1], target[2] - seat[2]], long = Math.hypot(...d)
      this.tomatoes.push({ at: [...seat], way: d.map(v => v / long * CRITICS.speed) as Vec3, born: now })
      this.next = now + CRITICS.every; this.turn++
    }
    const events: { kind: 'you' | 'wall'; at: Vec3; way: Vec3 }[] = []
    for (let i = this.tomatoes.length - 1; i >= 0; i--) {
      const t = this.tomatoes[i]!, to = t.at.map((v, k) => v + t.way[k]! * Math.min(0.05, seconds)) as Vec3, wall = this.solids.trace(t.at, to, CRITICS.radius * 0.5)
      if (Math.hypot(to[0] - target[0], to[1] - target[1], to[2] - target[2]) < CRITICS.hit) { events.push({ kind: 'you', at: to, way: t.way }); this.tomatoes.splice(i, 1); continue }
      if (wall || now - t.born > 4) { if (wall) events.push({ kind: 'wall', at: wall.point, way: t.way }); this.tomatoes.splice(i, 1); continue }
      t.at = to
    }
    return events
  }
}
