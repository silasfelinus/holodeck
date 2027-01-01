// Light and paint that hang in the air where a hand has been (Conductor
// resonance-worlds/t-031): a ribbon of short pieces, each of which knows when it was made
// and how long it stays. There is room for so many pieces and no more; past that the oldest
// make way, so a long party costs a headset no more than a short one. Pure numbers.
import { dot, long, sub, unit } from './world.ts'
import type { Vec3 } from './world.ts'

export type Style = 'paint' | 'light' | 'flame' | 'marker'
const STYLES: Readonly<Record<Style, number>> = { paint: 0, light: 1, flame: 2, marker: 3 }
/** Numbers to a piece: its two ends and how far along the stroke they are, which way is across at each and when each was made, colour and style, half its width at each end, how long it stays, and a chance. */
export const PIECE = 24
export const ROOM = { paint: 700, trails: 700 }
/** Seconds a stroke of paint stays, and at its end takes to go. */
export const PAINT = { stays: 45, goes: 4, wide: 0.075, step: 0.035 }
export type PortableDrawing = Readonly<{ version: 1; pieces: readonly number[][] }>

const portable = (pieces: number[][]): PortableDrawing | null => {
  if (!pieces.length || pieces.length > ROOM.paint || !pieces.every(row => Array.isArray(row) &&
    row.length === PIECE && row.every(n => Number.isFinite(n)) && (row[19] === 0 || row[19] === 3)
    && [0, 1, 2, 4, 5, 6].every(i => Math.abs(row[i]!) <= 8)
    && [3, 7].every(i => row[i]! >= 0 && row[i]! <= 10000)
    && [8, 9, 10, 12, 13, 14].every(i => Math.abs(row[i]!) <= 1)
    && [16, 17, 18, 23].every(i => row[i]! >= 0 && row[i]! <= 1)
    && [20, 21].every(i => row[i]! > 0 && row[i]! <= .4)
    && row[11] === 0 && row[15] === 0 && row[22] === 0)) return null
  return { version: 1, pieces }
}
export function readPortableDrawing(raw: string | null): PortableDrawing | null {
  if (!raw || raw.length > 180_000) return null
  try {
    const value = JSON.parse(raw)
    return value?.version === 1 && Array.isArray(value.pieces) ? portable(value.pieces) : null
  } catch { return null }
}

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
  visible(now: number) {
    let count = 0
    for (let i = 0; i < this.filled; i++) {
      const o = i * PIECE, stays = this.data[o + 22]!
      if (stays > 0 && now - this.data[o + 15]! < stays) count++
    }
    return count
  }
  /** The paint within this reach of a point, and which of its seven bands that is; null for none. */
  near(at: Vec3, reach: number, now: number): { band: number; at: Vec3; along: number } | null {
    const { data } = this
    let best: { band: number; at: Vec3; along: number } | null = null, least = reach
    for (let i = 0; i < this.filled; i++) {
      const o = i * PIECE
      if (data[o + 19] !== 0 || !data[o + 22] || now - data[o + 11]! > data[o + 22]! - 1) continue
      const x = at[0] - data[o]!, y = at[1] - data[o + 1]!, z = at[2] - data[o + 2]!
      if (x * x + y * y + z * z > 0.09) continue
      const wide = data[o + 20]!, across = x * data[o + 8]! + y * data[o + 9]! + z * data[o + 10]!, on = Math.max(-wide, Math.min(wide, across)), p: Vec3 = [data[o]! + data[o + 8]! * on, data[o + 1]! + data[o + 9]! * on, data[o + 2]! + data[o + 10]! * on], far = long(sub(at, p))
      if (far < least) { least = far; best = { band: Math.max(0, Math.min(6, Math.floor((on / (wide || 1) * 0.5 + 0.5) * 7))), at: p, along: data[o + 3]! } }
    }
    return best
  }
  /** A sketch keeps the ink only, centered on its own bounds, never the room pose. */
  saveDrawing(now: number): PortableDrawing | null {
    const pieces: number[][] = [], low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
    for (let id = this.made - this.filled; id < this.made; id++) {
      const o = id % this.most * PIECE, style = this.data[o + 19]!, stays = this.data[o + 22]!
      if ((style !== 0 && style !== 3) || !stays || now - this.data[o + 15]! >= stays) continue
      const row = Array.from(this.data.subarray(o, o + PIECE))
      for (let i = 0; i < 3; i++) {
        low[i] = Math.min(low[i]!, row[i]!, row[i + 4]!)
        high[i] = Math.max(high[i]!, row[i]!, row[i + 4]!)
      }
      row[11] = row[15] = row[22] = 0
      pieces.push(row)
    }
    for (const row of pieces) {
      for (let i = 0; i < 3; i++) {
        const origin = (low[i]! + high[i]!) / 2
        row[i] = row[i]! - origin
        row[i + 4] = row[i + 4]! - origin
      }
      for (let i = 0; i < PIECE; i++) row[i] = Math.round(row[i]! * 10000) / 10000
    }
    return portable(pieces)
  }
  /** Deliberate open at a new point. Old session coordinates cannot affect placement. */
  openDrawing(drawing: PortableDrawing, at: Vec3, now: number) {
    if (!at.every(Number.isFinite) || !Number.isFinite(now) || drawing.pieces.length > this.most || this.visible(now)) return false
    this.clear()
    for (const piece of drawing.pieces) {
      const row = [...piece], i = this.made++, stays = row[19] === 3 ? 1e6 : PAINT.stays
      for (let n = 0; n < 3; n++) { row[n] = row[n]! + at[n]!; row[n + 4] = row[n + 4]! + at[n]! }
      row[11] = row[15] = now
      row[22] = stays
      this.data.set(row, i * PIECE)
      this.until = Math.max(this.until, now + stays)
    }
    return true
  }
  /** Remove only ribbon segments that the marker tip comes close enough to touch. */
  erase(at: Vec3, radius: number, now: number): number {
    let erased = 0
    const { data } = this
    for (let i = 0; i < this.filled; i++) {
      const o = i * PIECE, stays = data[o + 22]!
      if (!stays || now - data[o + 15]! >= stays) continue
      const x = data[o]!, y = data[o + 1]!, z = data[o + 2]!
      const dx = at[0] - x, dy = at[1] - y, dz = at[2] - z
      const ax = data[o + 4]! - x, ay = data[o + 5]! - y, az = data[o + 6]! - z
      const t = Math.max(0, Math.min(1, (ax * dx + ay * dy + az * dz) / (ax * ax + ay * ay + az * az || 1)))
      const distance = Math.hypot(dx - t * ax, dy - t * ay, dz - t * az)
      if (distance > radius + Math.max(data[o + 20]!, data[o + 21]!)) continue
      data[o + 22] = 0
      this.touch(i)
      erased++
    }
    return erased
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
