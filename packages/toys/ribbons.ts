// Light and paint that hang in the air where a hand has been (Conductor
// resonance-worlds/t-031): a ribbon of short pieces, each of which knows when it was made
// and how long it stays. There is room for so many pieces and no more; past that the oldest
// make way, so a long party costs a headset no more than a short one. Pure numbers.
import { dot, long, sub, unit } from './world.ts'
import type { Vec3 } from './world.ts'

export type Style = 'paint' | 'light' | 'flame'
const STYLES: Readonly<Record<Style, number>> = { paint: 0, light: 1, flame: 2 }
/** Numbers to a piece: its two ends and how far along the stroke they are, which way is across at each and when each was made, colour and style, half its width at each end, how long it stays, and a chance. */
export const PIECE = 24
export const ROOM = { paint: 700, trails: 700 }
/** Seconds a stroke of paint stays, and at its end takes to go. */
export const PAINT = { stays: 45, goes: 4, wide: 0.075, step: 0.035 }

export type Stroke = { style: Style; tone: readonly [number, number, number]; wide: number; stays: number; at: Vec3; side: Vec3; born: number; along: number; seed: number; /** The piece before this end, to be bent round the corner; -1 with none. */ last: number; count: number }

export class Ribbons {
  readonly data: Float32Array
  readonly most: number
  /** Pieces made since the beginning; the newest is at `(made - 1) % most`. */
  made = 0
  /** The pieces that changed since they were last sent on. */
  private low = Infinity
  private high = -1
  /** When the last of them goes. */
  private until = -Infinity
  constructor(most: number) { this.most = most; this.data = new Float32Array(most * PIECE) }

  begin(style: Style, at: Vec3, side: Vec3, now: number, more: { tone?: readonly [number, number, number]; wide?: number; stays?: number } = {}): Stroke {
    return { style, tone: more.tone ?? [1, 1, 1], wide: more.wide ?? PAINT.wide, stays: more.stays ?? PAINT.stays, at: [...at], side: [...side], born: now, along: 0, seed: this.made * 0.6180339 % 1, last: -1, count: 0 }
  }
  /** On to here, unless that is no farther than `step`. For light `side` is of no matter: it is turned to whoever looks. True when there is a new piece. */
  draw(stroke: Stroke, at: Vec3, side: Vec3, now: number, step = PAINT.step, wide = stroke.wide): boolean {
    const way = sub(at, stroke.at), far = long(way)
    if (far < step) return false
    // Sent somewhere else, it does not draw a line from there to here.
    if (far > 3) { Object.assign(stroke, { at: [...at], side: [...side], born: now, last: -1 }); return false }
    const { data } = this, i = this.made++ % this.most, o = i * PIECE, before = stroke.last, light = stroke.style !== 'paint', own: Vec3 = light ? unit(way) : [...side]
    // Paint goes on the way it went, or a turn of the wrist would tie it in a knot.
    if (!light && (stroke.count ? dot(own, stroke.side) < 0 : own[1] > 0.02)) { own[0] *= -1; own[1] *= -1; own[2] *= -1 }
    const was = light ? stroke.count ? unit([own[0] + stroke.side[0], own[1] + stroke.side[1], own[2] + stroke.side[2]]) : own : stroke.count ? stroke.side : own
    // Light bends round the corner: the end of the piece before looks the same way.
    if (light && before >= 0 && this.made - 1 - before < this.most) { const p = before % this.most * PIECE; data[p + 12] = was[0]; data[p + 13] = was[1]; data[p + 14] = was[2]; this.touch(before % this.most) }
    data.set([...stroke.at, stroke.along, ...at, stroke.along + far, ...was, stroke.born, ...own, now, ...stroke.tone, STYLES[stroke.style], stroke.wide, wide, stroke.stays, stroke.seed], o)
    this.touch(i); this.until = Math.max(this.until, now + stroke.stays)
    stroke.at = [...at]; stroke.side = own; stroke.born = now; stroke.along += far; stroke.wide = wide; stroke.last = this.made - 1; stroke.count++
    return true
  }
  private touch(i: number) { this.low = Math.min(this.low, i); this.high = Math.max(this.high, i) }
  /** What to send on: from which piece, and how many; and then nothing until more has changed. */
  changed(): [number, number] | null { if (this.high < 0) return null; const said: [number, number] = [this.low, this.high - this.low + 1]; this.low = Infinity; this.high = -1; return said }
  busy(now: number) { return now < this.until }
  get filled() { return Math.min(this.made, this.most) }
  /** The paint within this reach of a point, and which of its seven bands that is; null for none. */
  near(at: Vec3, reach: number, now: number): { band: number; at: Vec3; along: number } | null {
    const { data } = this
    let best: { band: number; at: Vec3; along: number } | null = null, least = reach
    for (let i = 0; i < this.filled; i++) {
      const o = i * PIECE
      if (data[o + 19] !== 0 || now - data[o + 11]! > data[o + 22]! - 1) continue
      const x = at[0] - data[o]!, y = at[1] - data[o + 1]!, z = at[2] - data[o + 2]!
      if (x * x + y * y + z * z > 0.09) continue
      const wide = data[o + 20]!, across = x * data[o + 8]! + y * data[o + 9]! + z * data[o + 10]!, on = Math.max(-wide, Math.min(wide, across)), p: Vec3 = [data[o]! + data[o + 8]! * on, data[o + 1]! + data[o + 9]! * on, data[o + 2]! + data[o + 10]! * on], far = long(sub(at, p))
      if (far < least) { least = far; best = { band: Math.max(0, Math.min(6, Math.floor((on / (wide || 1) * 0.5 + 0.5) * 7))), at: p, along: data[o + 3]! } }
    }
    return best
  }
  clear() { this.data.fill(0); this.made = 0; this.low = 0; this.high = this.most - 1; this.until = -Infinity }
}
/** Which way is across for a brush that goes `way`: a stroke faces whoever paints, however the wrist is held, and only one that goes straight in or out lies as the brush does. */
export function across(way: Vec3, ahead: Vec3, brush: Vec3): Vec3 {
  const go = unit(way), s: Vec3 = [go[1] * ahead[2] - go[2] * ahead[1], go[2] * ahead[0] - go[0] * ahead[2], go[0] * ahead[1] - go[1] * ahead[0]], much = long(s)
  if (much > 0.4) return unit(s)
  const k = dot(brush, go), flat: Vec3 = [brush[0] - go[0] * k, brush[1] - go[1] * k, brush[2] - go[2] * k]
  return long(flat) > 0.2 ? unit(flat) : much > 0.01 ? unit(s) : brush
}
/** From here to there as a rainbow stands, no higher than `most`: at `k` of the way, 0 to 1, and which way is across, which is down and in: red is outermost, as in the sky. */
export function arch(from: Vec3, to: Vec3, k: number, most = 5): { at: Vec3; side: Vec3 } {
  const x = to[0] - from[0], z = to[2] - from[2], far = Math.hypot(x, z) || 1, high = Math.min(most, 0.9 + far * 0.42), turn = Math.PI * k, out = Math.cos(turn), up = Math.sin(turn)
  const at: Vec3 = [from[0] + x * (1 - out) / 2, from[1] + (to[1] - from[1]) * k + high * up, from[2] + z * (1 - out) / 2]
  return { at, side: unit([x / far * out * high, -up * far / 2 - 1e-3, z / far * out * high]) }
}
