// A dance floor out of a box (Conductor resonance-worlds/t-031): squares that lie on
// whatever ground there is, each with a note of its own, lit while that note sounds; feet
// light them as well, and play them. Over it a mirror ball. A square changes its light
// slowly enough that no part of the floor can flash. Pure numbers.
import { PITCH_HUES, hsv } from '../resonance/color.ts'
import type { PartySong } from './song.ts'
import { add, long, sub, unit } from './world.ts'
import type { Vec3, World } from './world.ts'

export const FLOOR = { across: 8, square: 0.5, /** Seconds until all of it is out. */ opens: 1.1, /** No square lies this much higher or lower than the box. */ step: 0.3, ball: 2.35, ballSize: 0.17, lights: 24, reach: 11 }
/** Milliseconds for a square to come on, and to go off: with one start in 340 ms it cannot flash more than three times a second. */
const UP = 110, DOWN = 620, HOLD = 0.34
export type Square = { x: number; z: number; /** How far from the box: it opens from the middle. */ ring: number; /** Its height, once it is known; null where it has no room. */ y: number | null | undefined; note: number; level: number; heat: number; held: number; rising: boolean; rgb: [number, number, number] }
const HALF = (FLOOR.across - 1) / 2
/** Which note a square has, in each part of a song. */
const PATTERNS: readonly ((i: number, j: number) => number)[] = [
  (i, j) => i + j,
  (i, j) => Math.floor(Math.max(Math.abs(i - HALF), Math.abs(j - HALF))) * 5,
  (i, j) => (i % 2 ? i * 3 + 7 : i * 3) + (j >> 1) * 4,
  (i, j) => Math.round(Math.atan2(i - HALF, j - HALF) / (Math.PI * 2) * 12) + 12,
  (i, j) => i * 5 + j * 2,
]

export class DanceFloor {
  readonly at: Vec3
  readonly big: boolean
  readonly squares: Square[] = []
  readonly ball: Vec3
  age = 0
  turn = 0
  private pattern = 0
  private patternAt = 0
  private under = -1
  private asked = 0
  constructor(at: Vec3, world: World, big = false) {
    this.at = [...at]; this.big = big
    for (let i = 0; i < FLOOR.across; i++) for (let j = 0; j < FLOOR.across; j++) {
      const x = (i - HALF) * FLOOR.square, z = (j - HALF) * FLOOR.square, ring = Math.hypot(i - HALF, j - HALF)
      if (ring > HALF + 0.9) continue
      this.squares.push({ x, z, ring, y: undefined, note: ((PATTERNS[0]!(i, j) % 12) + 12) % 12, level: 0.3, heat: 0, held: 9, rising: false, rgb: [0.5, 0.4, 0.8] })
    }
    this.squares.sort((a, b) => a.ring - b.ring)
    const top = world.trace([at[0], at[1] + 0.3, at[2]], [at[0], at[1] + FLOOR.ball + 0.4, at[2]], FLOOR.ballSize)
    this.ball = [at[0], top ? Math.max(at[1] + 1.2, top.point[1] - 0.25) : at[1] + FLOOR.ball, at[2]]
  }
  /** 0 to 1: how far out a square is. */
  out(square: Square) { return Math.max(0, Math.min(1, (this.age / FLOOR.opens * (HALF + 2.2) - square.ring) / 1.2)) }
  get open() { return this.age >= FLOOR.opens }
  /** The square under somebody's feet that was just stepped on. */
  step(seconds: number, world: World, song: PartySong, feet: Vec3 | null): Square | null {
    const dt = Math.min(0.1, Math.max(0, seconds))
    this.age += dt; this.turn += dt * (song.bpm ? song.bpm / 60 * 0.28 : 0.3)
    // Three squares a frame ask what they lie on, from the middle out.
    for (let k = 0; k < 3 && this.asked < this.squares.length; k++) {
      const square = this.squares[this.asked++]!, x = this.at[0] + square.x, z = this.at[2] + square.z, y = this.at[1], hit = world.trace([x, y + 0.9, z], [x, y - 0.6, z], 0.01)
      square.y = hit && Math.abs(hit.point[1] - 0.01 - y) < FLOOR.step ? hit.point[1] - 0.01 : null
    }
    if (song.moment && this.age - this.patternAt > 5) {
      this.patternAt = this.age; this.pattern = (this.pattern + 1) % PATTERNS.length
      for (const square of this.squares) square.note = ((PATTERNS[this.pattern]!(Math.round(square.x / FLOOR.square + HALF), Math.round(square.z / FLOOR.square + HALF)) % 12) + 12) % 12
    }
    let stepped: Square | null = null
    if (feet) {
      const i = this.squares.findIndex(({ x, z, y }) => y !== null && y !== undefined && Math.abs(feet[0] - this.at[0] - x) < FLOOR.square / 2 && Math.abs(feet[2] - this.at[2] - z) < FLOOR.square / 2 && Math.abs(feet[1] - y) < 0.35)
      if (this.open && i !== this.under) { this.under = i; if (i >= 0) { stepped = this.squares[i]!; stepped.heat = 1 } }
      else if (i >= 0) this.squares[i]!.heat = Math.max(this.squares[i]!.heat, 0.55)
    } else this.under = -1
    const up = 1 - Math.exp(-dt * 1000 / (song.soft ? UP * 6 : UP)), down = 1 - Math.exp(-dt * 1000 / (song.soft ? DOWN * 2 : DOWN)), glide = 1 - Math.exp(-dt / 0.55)
    for (const square of this.squares) {
      square.heat = Math.max(0, square.heat - dt * 0.85); square.held += dt
      // With no music a slow wave goes out from the box.
      const idle = song.still ? 0.4 : 0.42 + 0.2 * Math.sin(this.age * 1.5 - square.ring * 0.9), note = song.still ? 0.2 : song.notes[square.note]! * (0.55 + 0.45 * song.big)
      const goal = Math.min(1, Math.max(idle * (1 - song.on) + (0.2 + 0.75 * note) * song.on, square.heat))
      // It may start up again only so often, and waits where it is until then.
      if (goal <= square.level) { square.rising = false; square.level += (goal - square.level) * down }
      else if (square.rising || square.held >= HOLD) { if (!square.rising) { square.rising = true; square.held = 0 } square.level += (goal - square.level) * up }
      const [r, g, b] = hsv(PITCH_HUES[square.note]!, 0.8, 1)
      square.rgb[0] += (r - square.rgb[0]) * glide; square.rgb[1] += (g - square.rgb[1]) * glide; square.rgb[2] += (b - square.rgb[2]) * glide
    }
    return stepped
  }
}

/** The lights that a mirror ball throws: each keeps to the wall it was last found on, and one or two a frame look again. */
export class Mirrors {
  readonly spots: { way: Vec3; at: Vec3 | null; normal: Vec3; tone: number }[]
  private readonly ways: Vec3[]
  private next = 0
  constructor(many = FLOOR.lights) {
    this.ways = Array.from({ length: many }, (_, i) => { const y = 0.45 - 1.25 * (i + 0.5) / many, a = i * 2.399963, flat = Math.sqrt(1 - y * y); return unit([Math.sin(a) * flat, y, Math.cos(a) * flat]) })
    this.spots = this.ways.map((way, i) => ({ way, at: null, normal: [0, 1, 0], tone: i % 12 }))
  }
  step(from: Vec3, turn: number, world: World, looks = 2) {
    const s = Math.sin(turn), c = Math.cos(turn), { spots } = this
    spots.forEach((spot, i) => { const [x, y, z] = this.ways[i]!; spot.way = [x * c + z * s, y, z * c - x * s] })
    for (let k = 0; k < looks; k++) {
      const spot = spots[this.next++ % spots.length]!, hit = world.trace(from, add(from, spot.way, FLOOR.reach), 0.01)
      if (hit) { spot.at = hit.point; spot.normal = hit.normal } else spot.at = null
    }
    for (const spot of spots) {
      if (!spot.at) continue
      // Along the wall it is on, until it is looked at again.
      const n = spot.normal, into = spot.way[0] * n[0] + spot.way[1] * n[1] + spot.way[2] * n[2], d = sub(spot.at, from), far = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / (into || -1e-6)
      if (into > -0.08 || far < 0 || far > FLOOR.reach) { spot.at = null; continue }
      spot.at = add(from, spot.way, far)
    }
  }
  get seen() { return this.spots.filter(spot => spot.at && long(spot.at) >= 0).length }
}
