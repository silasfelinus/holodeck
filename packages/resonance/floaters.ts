// Things that hang in the air at arm's length and can be batted about (Conductor resonance-worlds
// t-030): bubbles in the sea, dandelion clocks in the glen, balls of light in the club, balloons
// in the theatre, beach balls by the sea. Each has a note, lights up when the song plays it, and sounds in tune with the
// song when it is hit. One that is hit hard and upward sails off and opens in the sky
// (skyShow.ts). Pure, in the world's own metres; floaterMesh.ts in the client draws them.
import type { V3 } from './motion.ts'
import { inTune } from './skyShow.ts'
import type { Resonance } from './engine.ts'
import { clamp, ease } from './spectrum.ts'

export const FLOATER_LOOKS = ['bubble', 'puff', 'holo', 'balloon', 'beachball'] as const
export type FloaterStyle = {
  look: typeof FLOATER_LOOKS[number]
  many: number
  /** Metres from their middle to their skin. */
  size: readonly [number, number]
  /** Where they like to be: a ring round a middle, and how high over the ground there. */
  middle: readonly [number, number]; ring: readonly [number, number]; high: readonly [number, number]
  /** How fast a push dies away, in seconds, and how strongly they come back to their height. */
  glides: number; lifts: number
  ground?: (x: number, z: number) => number
}
export type Floater = {
  at: V3; way: V3; size: number; note: number
  /** 1 just after it was hit, easing to 0; and how it is squashed by that. */
  lit: number; squash: number
  /** 0 not there, 1 there. One that has flown off comes back after a while. */
  there: number; back: number
  /** On its way up into the sky. */
  flies: boolean
  home: V3; own: number
  /** Which hands are in it now, so that one touch is one hit. */
  held: Record<string, boolean>
}
export type FloaterHand = { side: string; at: Readonly<V3> }
/** Metres a second of a blow that sends one up, and how high it goes before it opens. */
export const HARD = 2.6, OPENS_AT = 9
const HAND = 0.07, BACK_AFTER = 7, FASTEST = 7
const lose = (n: number) => { const s = Math.sin(n * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s) }

export class Floaters {
  readonly style: FloaterStyle
  readonly all: Floater[]
  /** Something was hit: how hard, 0 to 1, the note that fits the song now, and whose hand. */
  onHit: (at: V3, note: number, hard: number, side: string | null) => void = () => {}
  /** One has risen into the sky, and is to open there. */
  onOpen: (at: V3, note: number) => void = () => {}
  /** How many are drawn and move; the rest are put away. */
  many: number
  private time = 0
  /** How often any of them has been hit. */
  hits = 0
  private harmony: ArrayLike<number> | null = null
  private readonly hands = new Map<string, V3>()
  constructor(style: FloaterStyle) {
    this.style = style; this.many = style.many
    this.all = Array.from({ length: style.many }, (_, i) => {
      const a = (i + 0.5 * lose(i)) / style.many * Math.PI * 2, r = style.ring[0] + (style.ring[1] - style.ring[0]) * lose(i + 0.4), x = style.middle[0] + Math.sin(a) * r, z = style.middle[1] + Math.cos(a) * r, y = this.floor(x, z) + style.high[0] + (style.high[1] - style.high[0]) * lose(i + 0.7)
      return { at: [x, y, z], way: [0, 0, 0], size: style.size[0] + (style.size[1] - style.size[0]) * lose(i + 0.2), note: i * 7 % 12, lit: 0, squash: 0, there: 1, back: 0, flies: false, home: [x, y, z], own: lose(i + 0.9), held: {} }
    })
  }
  private floor(x: number, z: number) { return this.style.ground?.(x, z) ?? 0 }
  get shown() { return this.all.slice(0, this.many) }

  private strike(f: Floater, way: readonly number[], hard: number, side: string | null) {
    const note = inTune(this.harmony, this.hits++)
    f.note = note; f.lit = 1; f.squash = 1
    for (let i = 0; i < 3; i++) f.way[i] = clamp(f.way[i]! + way[i]!, -FASTEST, FASTEST)
    if (hard >= HARD && f.way[1]! > HARD * 0.45) { f.flies = true; f.way[1] = Math.max(f.way[1]!, 3.4) }
    this.onHit([...f.at], note, clamp(hard / FASTEST, 0.15, 1), side)
  }
  /** The first one a ray meets within reach, and how far off. */
  find(from: readonly number[], way: readonly number[], reach = 16): { floater: Floater; far: number } | null {
    let best: { floater: Floater; far: number } | null = null
    for (const f of this.shown) {
      if (f.there < 0.5 || f.flies) continue
      const d = f.at.map((v, i) => v - from[i]!), along = d[0]! * way[0]! + d[1]! * way[1]! + d[2]! * way[2]!
      if (along <= 0 || along > (best?.far ?? reach)) continue
      if (Math.hypot(...d.map((v, i) => v - way[i]! * along)) < Math.max(f.size * 1.15, along * 0.02)) best = { floater: f, far: along }
    }
    return best
  }
  /** Pointed at and pressed: off it goes, a little upward; pressed from below, all the way. */
  poke(from: readonly number[], way: readonly number[], side: string | null = null): boolean {
    const hit = this.find(from, way); if (!hit) return false
    const up = way[1]!; this.strike(hit.floater, [way[0]! * 3, Math.max(up * 4, 0.9), way[2]! * 3], up > 0.3 ? HARD + 1 : 1.5, side); return true
  }
  /** Hands, wherever they are this frame: one that comes into a floater hits it as fast as it was going. True for each side that did. */
  touch(hands: readonly FloaterHand[], dt: number): string[] {
    const did: string[] = []
    for (const { side, at } of hands) {
      const was = this.hands.get(side), way = was && dt > 0 ? at.map((v, i) => clamp((v - was[i]!) / dt, -FASTEST, FASTEST)) : [0, 0, 0], fast = Math.hypot(...way)
      // Tracking that jumps is not a blow.
      const real = !was || Math.hypot(...at.map((v, i) => v - was[i]!)) < 0.6
      this.hands.set(side, [...at] as V3)
      for (const f of this.shown) {
        const d = f.at.map((v, i) => v - at[i]!), far = Math.hypot(...d) || 1e-3, inside = f.there > 0.5 && !f.flies && far < f.size + HAND
        if (inside && !f.held[side] && real) { const push = 0.7 + 0.35 * fast; this.strike(f, way.map((v, i) => v * 0.85 + d[i]! / far * push), fast, side); did.push(side) }
        // And it never stays inside a hand.
        if (inside) for (let i = 0; i < 3; i++) f.at[i]! += d[i]! / far * Math.max(0, f.size + HAND - far) * 0.5
        f.held[side] = inside
      }
    }
    for (const side of this.hands.keys()) if (!hands.some(h => h.side === side)) { this.hands.delete(side); for (const f of this.all) f.held[side] = false }
    return did
  }
  /** Once a frame. `pace` 0 lets them hang still until somebody comes. */
  step(deltaMs: number, eyes: Readonly<V3>, sound: Pick<Resonance, 'harmony' | 'active' | 'hitLow'>, pace = 1) {
    const dt = clamp(deltaMs / 1000, 0, 0.05), { style } = this, list = this.shown
    this.time += dt * pace; this.harmony = sound.active > 0.2 ? sound.harmony : null
    for (const [i, f] of list.entries()) {
      f.lit = ease(f.lit, 0, deltaMs, 700); f.squash = ease(f.squash, 0, deltaMs, 220)
      if (f.back > 0) { f.back -= dt; f.there = 0; if (f.back <= 0) { f.at = [...f.home]; f.way = [0, 0, 0]; f.flies = false; f.note = i * 7 % 12 } continue }
      f.there = ease(f.there, 1, deltaMs, 600)
      const floor = this.floor(f.at[0], f.at[2])
      if (f.flies) {
        f.way[1] = Math.min(FASTEST, f.way[1]! + 3 * dt); f.way[0]! *= 1 - 0.5 * dt; f.way[2]! *= 1 - 0.5 * dt
        if (f.at[1] - floor > OPENS_AT) { this.onOpen([...f.at], f.note); f.back = BACK_AFTER * (0.8 + 0.5 * f.own); f.there = 0; continue }
      } else {
        const slow = Math.exp(-dt / style.glides), t = this.time * 0.35 + f.own * 40
        for (let k = 0; k < 3; k++) f.way[k]! *= slow
        // Back to its height, slowly back to its own place, and a little of its own way; every kick drum lifts it a hand's breadth.
        f.way[1]! += ((f.home[1] - this.floor(f.home[0], f.home[2]) + floor + 0.14 * Math.sin(t * 1.7) - f.at[1]) * style.lifts + sound.hitLow * 1.5) * dt
        for (const k of [0, 2] as const) f.way[k]! += ((f.home[k] - f.at[k]) * 0.10 + 0.10 * Math.sin(t * (1 + 0.3 * k) + k) * pace) * dt
        // Not through whoever stands there, nor through one another.
        const x = f.at[0] - eyes[0], z = f.at[2] - eyes[2], near = Math.hypot(x, z) || 1e-3, room = f.size + 0.24
        if (near < room && f.at[1] > eyes[1] - 1.5 && f.at[1] < eyes[1] + 0.3) { f.way[0]! += x / near * (room - near) * 14 * dt; f.way[2]! += z / near * (room - near) * 14 * dt }
        for (const g of list) { if (g === f || g.there < 0.5 || g.flies) continue; const d = f.at.map((v, k) => v - g.at[k]!), far = Math.hypot(...d) || 1e-3, touch = f.size + g.size; if (far < touch) for (let k = 0; k < 3; k++) f.way[k]! += d[k]! / far * (touch - far) * 18 * dt }
      }
      for (let k = 0; k < 3; k++) f.at[k]! += f.way[k]! * dt
      if (f.at[1] < floor + f.size) { f.at[1] = floor + f.size; if (f.way[1]! < 0) f.way[1]! *= -0.6 }
    }
  }
}
