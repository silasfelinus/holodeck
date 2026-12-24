// Cloth, fins and tentacles that hang on somebody who dances (Conductor
// resonance-worlds t-015): points joined by threads, some of them pinned to a bone,
// each drawn back a little toward the shape it was cut in, and none of them inside a
// leg. Works in the world's own metres, so that a turn or a walk swings it. Pure.
import { BULK } from './body.ts'
import type { Body, Mat, Vec3 } from './body.ts'

/** What it hangs in. Water holds it up and slows it down, and is never quite still. */
export type Medium = {
  /** Metres a second, every second, that it falls. */
  weight: number
  /** How soon its own speed is gone: the share left after a second is exp(-drag). */
  drag: number
  /** The speed of the drift that moves it when nothing else does, in metres a second. */
  drift: number
}
/** Something flat to stay behind: a place on it, and the way that is free. */
export type Wall = { x: number; z: number; nx: number; nz: number }
/** One leg or her hips as it is now, in the world. */
type Shell = { hand: boolean; tube: Body['limbs']['hips']; from: Vec3; along: Vec3; ahead: Vec3; aside: Vec3; long: number; size: number }

/** How far off her skin it stays, in metres. */
const CLEAR = 0.012
const LONGEST = 1 / 60, ROUNDS = 4
/** Cloth held at least this closely lies on her, and a hand on her hip presses it down instead of lifting it. */
const CLOSE = 12, GENTLE = 0.2
/** Further than this in one frame is not a step but another place. */
const LEAP = 0.6

export class Cloth {
  /** Every point now, in the world, three numbers each. */
  now = new Float64Array(0)
  private was = new Float64Array(0)
  private rest: number[] | Float64Array = []
  /** Which seat each goes with, and how strongly it is drawn to its place there: how many times a second it goes most of the way. Infinity: it is sewn on. */
  readonly seats: number[] = []
  private hold: number[] | Float64Array = []
  private links: number[] | Int32Array = []
  private longs: number[] | Float64Array = []
  private readonly goal: Vec3 = [0, 0, 0]
  private readonly shells: Shell[]
  private started = false
  private clock = 0
  private last = LONGEST
  readonly medium: Medium

  constructor(body: Body, medium: Medium) {
    this.medium = medium
    this.shells = BULK.map(name => ({ hand: name.endsWith('Hand'), tube: body.limbs[name], from: [0, 0, 0], along: [0, 0, 0], ahead: [0, 0, 0], aside: [0, 0, 0], long: 1, size: 1 }))
  }
  get size() { return this.seats.length }
  /** A point where she stands as she was made; the answer is its number. */
  point(at: Readonly<Vec3>, seat: number, hold: number): number { (this.rest as number[]).push(...at); this.seats.push(seat); (this.hold as number[]).push(hold); return this.seats.length - 1 }
  /** Two points that stay as far apart as they were cut, or nearer. */
  link(a: number, b: number) { const r = this.rest; (this.links as number[]).push(a, b); (this.longs as number[]).push(Math.hypot(r[a * 3]! - r[b * 3]!, r[a * 3 + 1]! - r[b * 3 + 1]!, r[a * 3 + 2]! - r[b * 3 + 2]!)) }
  /** The longest any thread is now, against what it was cut to. */
  stretch(size: number): number {
    let most = 0
    const { now: n, links, longs } = this
    for (let k = 0; k < longs.length; k++) { const a = links[k * 2]! * 3, b = links[k * 2 + 1]! * 3; most = Math.max(most, Math.hypot(n[a]! - n[b]!, n[a + 1]! - n[b + 1]!, n[a + 2]! - n[b + 2]!) / longs[k]! / size) }
    return most
  }
  /** Starts again in the shape it was cut in. */
  settle() { this.started = false }

  private place(i: number, seats: readonly Mat[]): Vec3 {
    const m = seats[this.seats[i]!]!, r = this.rest, x = r[i * 3]!, y = r[i * 3 + 1]!, z = r[i * 3 + 2]!, g = this.goal
    g[0] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!; g[1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!; g[2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!
    return g
  }
  /**
   * `seats` take a place on her as she was made to where it is in the world now; `bulk` does the same for BULK, in that order.
   * `size` is how large she is drawn, `floor` how high the ground is.
   */
  update(seconds: number, seats: readonly Mat[], bulk: readonly Mat[], size: number, floor = -Infinity, wall: Wall | null = null) {
    const n = this.size, { medium } = this
    if (!n) return
    let first = !this.started
    if (!first) for (let i = 0; i < n; i++) if (this.hold[i] === Infinity) { const g = this.place(i, seats); if (Math.hypot(g[0] - this.now[i * 3]!, g[1] - this.now[i * 3 + 1]!, g[2] - this.now[i * 3 + 2]!) > LEAP) first = true; break }
    if (first) {
      // Nothing is added once it is worn.
      if (Array.isArray(this.rest)) { this.rest = Float64Array.from(this.rest); this.hold = Float64Array.from(this.hold); this.links = Int32Array.from(this.links); this.longs = Float64Array.from(this.longs) }
      this.now = new Float64Array(n * 3)
      for (let i = 0; i < n; i++) this.now.set(this.place(i, seats), i * 3)
      this.was = this.now.slice(); this.started = true; this.last = LONGEST
    }
    this.shells.forEach((s, k) => {
      const m = bulk[k]!, { tube } = s, way = (out: Vec3, v: Readonly<Vec3>) => { for (let i = 0; i < 3; i++) out[i] = (m[i]! * v[0] + m[4 + i]! * v[1] + m[8 + i]! * v[2]) / size }
      s.size = size; s.long = tube.long * size; way(s.along, tube.along); way(s.ahead, tube.ahead); way(s.aside, tube.aside)
      const f = tube.from; for (let i = 0; i < 3; i++) s.from[i] = m[i]! * f[0] + m[4 + i]! * f[1] + m[8 + i]! * f[2] + m[12 + i]!
    })
    const whole = Math.max(0, Math.min(0.1, seconds))
    if (!whole) return
    const steps = Math.ceil(whole / LONGEST - 1e-6), dt = whole / steps, { now, was, links, longs, hold } = this
    for (let step = 1; step <= steps; step++) {
      this.clock += dt
      const keep = Math.exp(-medium.drag * dt), fall = medium.weight * dt * dt, t = this.clock, pace = dt / this.last
      this.last = dt
      for (let i = 0; i < n; i++) {
        const k = i * 3, held = hold[i]!, g = this.place(i, seats)
        if (held === Infinity) {
          // Sewn on: it goes there evenly over the steps of this frame.
          for (let a = 0; a < 3; a++) { was[k + a] = now[k + a]!; now[k + a] = now[k + a]! + (g[a]! - now[k + a]!) / (steps - step + 1) }
          continue
        }
        const x = now[k]!, y = now[k + 1]!, z = now[k + 2]!, slow = medium.drift * dt * (1 - keep)
        // The drift is one slow swell that goes through all of it, a little later further down.
        now[k] = x + (x - was[k]!) * pace * keep + slow * Math.sin(t * 0.9 + y * 3 + z * 2)
        now[k + 1] = y + (y - was[k + 1]!) * pace * keep + slow * 0.4 * Math.sin(t * 0.7 + x * 4) - fall
        now[k + 2] = z + (z - was[k + 2]!) * pace * keep + slow * Math.cos(t * 0.8 + y * 3 - x * 2)
        was[k] = x; was[k + 1] = y; was[k + 2] = z
        const pull = 1 - Math.exp(-held * dt)
        for (let a = 0; a < 3; a++) now[k + a] = now[k + a]! + (g[a]! - now[k + a]!) * pull
      }
      for (let round = 0; round < ROUNDS; round++) {
        for (let k = 0; k < longs.length; k++) {
          const i = links[k * 2]!, j = links[k * 2 + 1]!, a = i * 3, b = j * 3, dx = now[b]! - now[a]!, dy = now[b + 1]! - now[a + 1]!, dz = now[b + 2]! - now[a + 2]!, square = dx * dx + dy * dy + dz * dz, long = longs[k]! * size
          if (square <= long * long) continue
          const wa = hold[i] === Infinity ? 0 : 1, wb = hold[j] === Infinity ? 0 : 1
          if (!(wa + wb)) continue
          const far = Math.sqrt(square), by = (far - long) / far / (wa + wb)
          now[a] = now[a]! + dx * by * wa; now[a + 1] = now[a + 1]! + dy * by * wa; now[a + 2] = now[a + 2]! + dz * by * wa
          now[b] = now[b]! - dx * by * wb; now[b + 1] = now[b + 1]! - dy * by * wb; now[b + 2] = now[b + 2]! - dz * by * wb
        }
        if (round % 2) this.clear(floor, wall)
      }
    }
  }
  /** Out of her legs and hands, off the floor and behind the wall. */
  private clear(floor: number, wall: Wall | null) {
    const { now, hold } = this
    for (let i = 0; i < hold.length; i++) {
      if (hold[i] === Infinity) continue
      const k = i * 3
      if (wall) { const deep = (now[k]! - wall.x) * wall.nx + (now[k + 2]! - wall.z) * wall.nz; if (deep < 0) { now[k] = now[k]! - wall.nx * deep; now[k + 2] = now[k + 2]! - wall.nz * deep } }
      for (const { hand, tube, from, along, ahead, aside, long, size } of this.shells) {
        if (hand && hold[i]! >= CLOSE) continue
        const dx = now[k]! - from[0], dy = now[k + 1]! - from[1], dz = now[k + 2]! - from[2], t = (dx * along[0] + dy * along[1] + dz * along[2]) / long
        if (t < 0 || t > 1) continue
        const x = dx * ahead[0] + dy * ahead[1] + dz * ahead[2], y = dx * aside[0] + dy * aside[1] + dz * aside[2], square = x * x + y * y, most = tube.most * size + CLEAR
        if (square > most * most || square < 1e-12) continue
        const out = Math.sqrt(square), deep = tube.radius(t, Math.atan2(y, x)) * size + CLEAR - out
        if (deep <= 0) continue
        // A hand that sweeps through takes the cloth along; it does not throw it.
        const by = hand ? deep * GENTLE : deep
        const u = x / out * by, v = y / out * by
        now[k] = now[k]! + ahead[0] * u + aside[0] * v; now[k + 1] = now[k + 1]! + ahead[1] * u + aside[1] * v; now[k + 2] = now[k + 2]! + ahead[2] * u + aside[2] * v
      }
      if (now[k + 1]! < floor + CLEAR) now[k + 1] = floor + CLEAR
    }
  }
  /** How deep the deepest free point is inside her, in metres; for tests. */
  deepest(): number {
    let most = 0
    for (let i = 0; i < this.size; i++) {
      if (this.hold[i] === Infinity) continue
      const p: Vec3 = [this.now[i * 3]!, this.now[i * 3 + 1]!, this.now[i * 3 + 2]!]
      for (const { hand, tube, from, along, ahead, aside, long, size } of this.shells) {
        if (hand) continue
        const d: Vec3 = [p[0] - from[0], p[1] - from[1], p[2] - from[2]], on = (v: Vec3) => d[0] * v[0] + d[1] * v[1] + d[2] * v[2], t = on(along) / long
        if (t >= 0 && t <= 1) { const x = on(ahead), y = on(aside); most = Math.max(most, tube.radius(t, Math.atan2(y, x)) * size - Math.hypot(x, y)) }
      }
    }
    return most
  }
}
