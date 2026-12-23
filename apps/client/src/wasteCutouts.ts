// Who comes up in the Dustwater Shooting Gallery, drawn once in ink and poster paint.
// Every animal is there three times: as what climbs out of the ground, as the crooked
// board somebody painted of it, and as a neighbour with the shopping. Same coat, same
// ears: what tells is the eyes, and what is in the hand.
import { CREATURES } from '../../../packages/wasteland/gallery.ts'
import type { Creature, Mood } from '../../../packages/wasteland/gallery.ts'

type Ctx = CanvasRenderingContext2D
type P = readonly [number, number]
const CELL = 256, TALL = 320
/** How large one of them is, in metres, and the sheet they are on, in dots. */
export const CUTOUT_SHEET = { width: CELL * CREATURES.length, height: TALL * 3 + 480, cell: CELL, tall: TALL, metre: TALL / 1.5 }
export type Extra = 'hostess' | 'hand' | 'thing' | 'target'
const EXTRA: Readonly<Record<Extra, readonly [number, number, number, number]>> = { hostess: [0, TALL * 3, 384, 480], hand: [384, TALL * 3, 256, 480], thing: [640, TALL * 3, 1024, 480], target: [1664, TALL * 3, 384, 384] }
const ROW: Readonly<Record<Mood, number>> = { live: 0, painted: 1, honest: 2 }
/** Where one is on the sheet: x, y, width, height. */
export const cutoutCell = (who: Creature | Extra, mood: Mood = 'live'): readonly [number, number, number, number] => who in EXTRA ? EXTRA[who as Extra] : [CREATURES.indexOf(who as Creature) * CELL, ROW[mood] * TALL, CELL, TALL]

const INK = '#140c12', BLOOD = '#8a1420', TONGUE = '#b8324a', TOOTH = '#efe3bd'
type Dress = { fur: string; dark: string; pale: string; coat: string; shirt: string; scarf: string }
const DRESS: Readonly<Record<Creature, Dress>> = {
  hare: { fur: '#a59a92', dark: '#5f5458', pale: '#d8ccb8', coat: '#4a3630', shirt: '#8a7a60', scarf: '#9a2430' },
  dog: { fur: '#7c6256', dark: '#43333a', pale: '#c4ae92', coat: '#4a2228', shirt: '#93815f', scarf: '#b0642a' },
  crow: { fur: '#7d7466', dark: '#3f3a3e', pale: '#c9b27c', coat: '#57342c', shirt: '#9a8458', scarf: '#6a2434' },
  pig: { fur: '#a8786c', dark: '#5f3c40', pale: '#d0a08c', coat: '#3f3638', shirt: '#8a7650', scarf: '#6a7030' },
  cat: { fur: '#5e6472', dark: '#30333f', pale: '#b4b2ac', coat: '#5a2442', shirt: '#a08a60', scarf: '#c08a30' },
  lizard: { fur: '#6d7a48', dark: '#39442c', pale: '#b8b47c', coat: '#5a4030', shirt: '#93815c', scarf: '#b05028' },
  ghoul: { fur: '#7fc31c', dark: '#3c6a10', pale: '#d4f55a', coat: '#3a3a2a', shirt: '#5a6030', scarf: '#5a2a1c' },
  maw: { fur: '#a03a5c', dark: '#561c3c', pale: '#e08a8a', coat: '#561c3c', shirt: '#561c3c', scarf: '#561c3c' },
  koala: { fur: '#7f8894', dark: '#444a58', pale: '#c8ccca', coat: '#a0562a', shirt: '#c08a34', scarf: '#6a3a30' },
}

/** The pens: `c` stands in metres, y up, from between somebody's elbows. */
class Pen {
  private n = 1
  private readonly c: Ctx
  readonly line: number
  constructor(c: Ctx, line = 0.014, seed = 1) { this.c = c; this.line = line; this.n = seed }
  rnd(low = 0, high = 1) { this.n = (this.n * 16807 + 11) % 2147483647; return low + (high - low) * (this.n / 2147483647) }
  private done(color: string | CanvasGradient, ink: number) { const { c } = this; c.fillStyle = color; c.fill(); if (ink) { c.lineWidth = ink; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke() } }
  /** Round through the middles of its sides. */
  private round(l: readonly P[]) { const { c } = this, mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = l.length; c.beginPath(); c.moveTo(...mid(l[n - 1]!, l[0]!)); l.forEach((p, i) => c.quadraticCurveTo(p[0], p[1], ...mid(p, l[(i + 1) % n]!))); c.closePath() }
  blob(color: string, l: readonly P[], ink = this.line) { this.round(l); this.done(color, ink) }
  poly(color: string, l: readonly P[], ink = this.line) { const { c } = this; c.beginPath(); l.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); this.done(color, ink) }
  oval(color: string, x: number, y: number, w: number, h: number, turn = 0, ink = this.line) { const { c } = this; c.beginPath(); c.ellipse(x, y, w, h, turn, 0, 7); this.done(color, ink) }
  /** An outline with hair on it: tufts that lean the way the outline goes. */
  fur(color: string, l: readonly P[], long = 0.045, step = 0.05, ink = this.line) {
    const out: P[] = [], n = l.length
    let area = 0; for (let i = 0; i < n; i++) { const [ax, ay] = l[i]!, [bx, by] = l[(i + 1) % n]!; area += ax * by - bx * ay }
    for (let i = 0; i < n; i++) {
      const [ax, ay] = l[i]!, [bx, by] = l[(i + 1) % n]!, d = Math.hypot(bx - ax, by - ay), many = Math.max(1, Math.round(d / step)), nx = (by - ay) / d * Math.sign(area), ny = -(bx - ax) / d * Math.sign(area)
      for (let k = 0; k < many; k++) { const t = k / many, u = (k + this.rnd(0.7, 1.35)) / many, h = long * this.rnd(0.3, 1.45); out.push([ax + (bx - ax) * t, ay + (by - ay) * t], [ax + (bx - ax) * u + nx * h, ay + (by - ay) * u + ny * h]) }
    }
    this.poly(color, out, ink)
  }
  stroke(l: readonly P[], wide = this.line, color = INK) { const { c } = this; c.beginPath(); l.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.lineWidth = wide; c.strokeStyle = color; c.lineCap = c.lineJoin = 'round'; c.stroke() }
  /** Short strokes of the pen that follow one another: hair, creases, shade. */
  ticks(from: P, to: P, many: number, way: P, wide = 0.007, color = INK) { for (let i = 0; i < many; i++) { const t = (i + 0.5) / many, x = from[0] + (to[0] - from[0]) * t + this.rnd(-0.008, 0.008), y = from[1] + (to[1] - from[1]) * t + this.rnd(-0.008, 0.008), k = this.rnd(0.55, 1.2); this.stroke([[x, y], [x + way[0] * k, y + way[1] * k]], wide * this.rnd(0.6, 1.3), color) } }
  limb(color: string, l: readonly P[], wide: number) { this.stroke(l, wide + this.line * 2); this.stroke(l, wide, color) }
  glow(x: number, y: number, r: number, color: string) { const { c } = this, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + '00'); c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore() }
  turned(x: number, y: number, a: number, draw: () => void) { const { c } = this; c.save(); c.translate(x, y); c.rotate(a); draw(); c.restore() }
}

/** Rings, nailed on. */
function rings(p: Pen, x: number, y: number, r: number) {
  p.oval('#e6d8b4', x, y, r, r); for (const [k, color] of [[0.82, '#a81c22'], [0.58, '#e6d8b4'], [0.35, '#a81c22'], [0.13, '#e6d8b4']] as const) p.oval(color, x, y, r * k, r * k, 0, 0)
  p.ticks([x - r * 0.7, y - r * 0.3], [x + r * 0.3, y - r * 0.8], 7, [r * 0.26, r * 0.12], r * 0.03)
}
/** A mouth that is too large: `w` and `h` its halves. */
function maw(p: Pen, x: number, y: number, w: number, h: number, teeth: number, long: number) {
  p.blob(INK, [[x - w, y + h * 0.5], [x - w * 0.4, y + h * 1.15], [x + w * 0.4, y + h * 1.15], [x + w, y + h * 0.5], [x + w * 0.85, y - h * 0.7], [x, y - h * 1.3], [x - w * 0.85, y - h * 0.7]])
  p.blob(BLOOD, [[x - w * 0.72, y], [x, y + h * 0.4], [x + w * 0.72, y], [x + w * 0.5, y - h * 0.85], [x, y - h * 1.05], [x - w * 0.5, y - h * 0.85]], 0)
  p.blob(TONGUE, [[x - w * 0.4, y - h * 0.3], [x, y - h * 0.05], [x + w * 0.42, y - h * 0.32], [x + w * 0.34, y - h * 0.95], [x - w * 0.3, y - h * 0.95]], 0.006)
  for (let i = 0; i < teeth; i++) {
    const t = (i + 0.5) / teeth * 2 - 1, wide = w / teeth * 0.95, big = Math.abs(t) > 0.35 && Math.abs(t) < 0.75 ? 1.65 : 1, up = y + h * (1.0 - 0.42 * t * t), low = y - h * (1.02 - 0.62 * t * t)
    p.poly(TOOTH, [[x + t * w * 0.92 - wide, up], [x + t * w * 0.92 + wide, up], [x + t * w * 0.86 + p.rnd(-0.01, 0.01), up - long * big]], 0.007); p.poly(TOOTH, [[x + t * w * 0.76 - wide * 0.9, low], [x + t * w * 0.76 + wide * 0.9, low], [x + t * w * 0.72, low + long * big * 0.85]], 0.007)
  }
  for (const k of [-0.55, 0.15, 0.6]) p.stroke([[x + w * k, y + h * 0.7], [x + w * k + 0.004, y + h * 0.7 - p.rnd(0.06, 0.14)]], 0.006, '#d8d2c0')
}
/** Eyes that somebody has lit from inside. */
function embers(p: Pen, l: readonly P[], r: number, color = '#ff2a18') { for (const [x, y] of l) { p.oval(INK, x, y, r * 1.75, r * 1.4, 0, 0); p.oval(color, x, y, r, r * 0.9, 0, 0); p.oval('#ffe9a0', x, y, r * 0.42, r * 0.42, 0, 0); p.glow(x, y, r * 4.6, color + '99') } }
function mild(p: Pen, l: readonly P[], r: number, white = '#efe2be') { for (const [x, y] of l) { p.oval(white, x, y, r, r * 1.1, 0, 0.009); p.oval(INK, x + r * 0.1, y - r * 0.05, r * 0.5, r * 0.58, 0, 0); p.oval('#fff6da', x + r * 0.28, y + r * 0.2, r * 0.16, r * 0.16, 0, 0) } }
function hat(p: Pen, x: number, y: number, brim: number, high: number, color: string, band: string, torn = false) {
  const w = brim * 0.55
  p.blob(color, [[x - w, y], [x - w * 1.02, y + high * 0.9], [x - w * 0.6, y + high * 1.15], [x, y + high * 0.9], [x + w * 0.6, y + high * 1.2], [x + w * 1.05, y + high * 0.85], [x + w, y]]); p.poly(band, [[x - w * 0.97, y + high * 0.24], [x + w * 0.97, y + high * 0.24], [x + w * 0.97, y + high * 0.02], [x - w * 0.97, y + high * 0.02]], 0.008)
  p.blob(color, [[x - brim * 1.05, y + high * 0.26], [x - brim * 0.5, y + high * 0.02], [x, y - high * 0.06], [x + brim * 0.5, y + high * 0.02], [x + brim * 1.05, y + high * 0.32], [x + brim * 0.6, y - high * 0.2], [x, y - high * 0.3], [x - brim * 0.6, y - high * 0.2]])
  p.ticks([x + w * 0.15, y + high * 0.35], [x + w * 0.85, y + high * 0.8], 6, [0.03, -0.05]); if (torn) for (const k of [-0.7, 0.45]) p.poly(INK, [[x + brim * k, y - high * 0.16], [x + brim * (k + 0.09), y - high * 0.17], [x + brim * (k + 0.03), y + high * 0.06]], 0)
}
function claws(p: Pen, x: number, y: number, side: number, color: string, size = 1) {
  p.fur(color, [[x - 0.09 * size, y + 0.11 * size], [x + 0.09 * size, y + 0.11 * size], [x + 0.1 * size, y - 0.01], [x - 0.1 * size, y - 0.01]], 0.014, 0.03)
  for (let i = 0; i < 4; i++) { const a = x + (i - 1.5) * 0.053 * size; p.blob(color, [[a - 0.03 * size, y + 0.05 * size], [a + 0.03 * size, y + 0.05 * size], [a + 0.026 * size + side * 0.01, y - 0.07 * size], [a - 0.026 * size + side * 0.01, y - 0.07 * size]], 0.01); p.poly('#d8cba4', [[a - 0.016 * size + side * 0.01, y - 0.05 * size], [a + 0.016 * size + side * 0.01, y - 0.05 * size], [a + side * 0.02, y - 0.125 * size]], 0.007) }
}

function body(p: Pen, who: Creature, mood: Mood) {
  const d = DRESS[who], bad = mood !== 'honest', wide = who === 'pig' || who === 'koala' ? 1.18 : who === 'cat' || who === 'crow' ? 0.92 : 1, up = bad ? 0.62 : 0.74
  // A coat with the shoulders of somebody about to do something, or of somebody who is not.
  const w = (bad ? 0.43 : 0.31) * wide
  p.fur(d.coat, [[-w, up - 0.08], [-w * 0.62, up + 0.05], [0, up + 0.07], [w * 0.62, up + 0.05], [w, up - 0.08], [w * 1.04, 0.2], [w * 0.92, -0.06], [-w * 0.92, -0.06], [-w * 1.04, 0.2]], bad ? 0.022 : 0.003, 0.045)
  p.poly(d.shirt, [[-0.11 * wide, up + 0.05], [0.11 * wide, up + 0.05], [0.075 * wide, -0.06], [-0.075 * wide, -0.06]]); p.ticks([0.02, up - 0.05], [0.05, 0.05], 9, [0.05, -0.02])
  for (const s of [-1, 1]) { p.poly(d.coat, [[s * 0.1 * wide, up + 0.05], [s * 0.24 * wide, up - 0.02], [s * 0.2 * wide, up - 0.24], [s * 0.075 * wide, up - 0.3]], 0.011); p.ticks([s * w * 0.55, up - 0.12], [s * w * 0.72, 0.02], 10, [0.05, -0.035]) }
  for (let i = 0; i < 3; i++) p.oval('#b98a3a', -0.0, up - 0.2 - i * 0.13, 0.013, 0.013, 0, 0.006)
  p.blob(d.scarf, [[-0.17, up + 0.1], [0, up + 0.02], [0.17, up + 0.1], [0.15, up - 0.05], [0.04, up - 0.18], [-0.13, up - 0.07]]); p.ticks([-0.09, up + 0.02], [0.09, up + 0.01], 5, [0.01, -0.06])
}
/** The arms, over everything: claws on the edge of the box, or a board held up; or the shopping. */
function arms(p: Pen, who: Creature, mood: Mood) {
  const d = DRESS[who], wing = who === 'crow' ? d.dark : d.fur
  if (mood === 'live') { 
    // One hand on the edge of the box; the other is for you.
    const s = CREATURES.indexOf(who) % 2 ? 1 : -1
    p.limb(d.coat, [[s * 0.38, 0.5], [s * 0.5, 0.3], [s * 0.4, 0.14]], 0.14); p.ticks([s * 0.46, 0.4], [s * 0.42, 0.18], 5, [0.05, -0.02]); claws(p, s * 0.37, 0.09, s, wing, 1.2)
    p.limb(d.coat, [[-s * 0.36, 0.5], [-s * 0.52, 0.44], [-s * 0.5, 0.72]], 0.13); p.ticks([-s * 0.5, 0.5], [-s * 0.5, 0.7], 5, [0.05, -0.02])
    p.turned(-s * 0.49, 0.84, Math.PI + s * 0.28, () => { claws(p, 0, 0, 0, wing, 1.35); p.blob(wing, [[s * 0.1, 0.09], [s * 0.18, 0.03], [s * 0.17, -0.05], [s * 0.09, 0.02]], 0.01); p.oval(d.dark, 0, 0.055, 0.075, 0.035, 0, 0.006) })
    return
  }
  if (mood === 'painted') { p.limb(d.coat, [[-0.36, 0.5], [-0.46, 0.28], [-0.2, 0.2]], 0.125); p.limb(d.coat, [[0.36, 0.5], [0.46, 0.28], [0.2, 0.2]], 0.125); rings(p, 0, 0.25, 0.205); claws(p, -0.2, 0.2, -1, wing, 0.82); claws(p, 0.2, 0.2, 1, wing, 0.82); return }
  p.limb(d.coat, [[-0.27, 0.6], [-0.36, 0.36], [-0.17, 0.22]], 0.115); p.limb(d.coat, [[0.27, 0.6], [0.38, 0.4], [0.2, 0.32]], 0.115)
  p.turned(0.1, 0.36, 0, () => shopping(p, who)); p.oval(d.fur, 0.17, 0.3, 0.06, 0.055); for (const k of [-1, 0, 1]) p.stroke([[0.15 + k * 0.026, 0.33], [0.145 + k * 0.026, 0.28]], 0.008); p.oval(d.fur, -0.16, 0.2, 0.055, 0.05)
}
function shopping(p: Pen, who: Creature) {
  if (who === 'dog') { for (const [x, y, k] of [[-0.14, 0.24, '#c8405a'], [-0.02, 0.34, '#e0b83a'], [0.11, 0.24, '#e8e0d0'], [-0.06, 0.15, '#c8405a'], [0.05, 0.17, '#9a5ac0']] as const) { p.stroke([[0, -0.06], [x, y]], 0.018, '#4a6a34'); for (let i = 0; i < 5; i++) p.oval(k, x + Math.sin(i * 1.257) * 0.042, y + Math.cos(i * 1.257) * 0.042, 0.032, 0.032, 0, 0.006); p.oval('#6a4224', x, y, 0.02, 0.02, 0, 0.005) } p.poly('#e0d2ae', [[-0.11, 0.09], [0.11, 0.09], [0.03, -0.14], [-0.02, -0.14]]) }
  else if (who === 'cat') { p.poly('#dfe4dc', [[-0.09, -0.1], [0.09, -0.1], [0.09, 0.2], [0.045, 0.28], [0.045, 0.37], [-0.045, 0.37], [-0.045, 0.28], [-0.09, 0.2]]); p.poly('#3f7a80', [[-0.055, 0.37], [0.055, 0.37], [0.055, 0.41], [-0.055, 0.41]]); p.poly('#d0a83a', [[-0.065, 0.04], [0.065, 0.04], [0.065, 0.14], [-0.065, 0.14]], 0.008); p.stroke([[-0.065, 0], [-0.065, 0.18]], 0.014, '#ffffff') }
  else if (who === 'lizard') { p.poly('#e8dab4', [[-0.24, 0.02], [0.13, 0.07], [0.1, 0.33], [-0.27, 0.28]]); p.stroke([[-0.27, 0.28], [-0.07, 0.15], [0.1, 0.33]], 0.012); p.oval('#a81c22', -0.07, 0.15, 0.036, 0.036) }
  else if (who === 'crow') { p.poly('#9a744a', [[-0.25, 0.1], [0.2, 0.1], [0.14, -0.03], [-0.19, -0.03]]); for (let i = 0; i < 7; i++) p.oval('#c08a40', -0.21 + i * 0.062, 0.11, 0.038, 0.03); p.oval('#d8a050', -0.02, 0.16, 0.18, 0.06); for (const k of [-1, 0, 1]) { p.stroke([[k * 0.07 - 0.04, 0.18], [k * 0.07 - 0.01, 0.15]], 0.011); p.stroke([[k * 0.09, 0.25], [k * 0.09 + 0.02, 0.3], [k * 0.09 - 0.01, 0.37]], 0.011, '#efe6d0') } }
  else if (who === 'hare') { for (const [a, x] of [[-0.28, -0.07], [0, 0.01], [0.28, 0.08]] as const) { const s = Math.sin(a), k = Math.cos(a); p.poly('#d0702a', [[x - 0.045 * k, 0.12], [x + 0.045 * k, 0.12], [x - s * 0.3, -0.18]]); for (const t of [-1, 0, 1]) p.limb('#56803a', [[x, 0.12], [x + t * 0.045 + s * 0.06, 0.28 + 0.03 * k]], 0.014) } }
  else if (who === 'pig') { p.poly('#3f6a70', [[-0.22, -0.03], [0.12, 0.02], [0.09, 0.31], [-0.25, 0.26]]); p.poly('#e8dab4', [[0.12, 0.02], [0.15, 0.04], [0.12, 0.32], [0.09, 0.31]]); p.stroke([[-0.18, 0.19], [0.03, 0.22]], 0.02, '#d0a83a'); p.stroke([[-0.17, 0.12], [-0.03, 0.14]], 0.013, '#d0a83a') }
  else { p.poly('#e0d2ae', [[-0.14, 0.17], [0.11, 0.17], [0.075, 0], [-0.105, 0]]); p.stroke([[0.11, 0.13], [0.17, 0.11], [0.09, 0.04]], 0.024, '#e0d2ae'); p.oval('#7a8a3a', -0.015, 0.17, 0.125, 0.025); for (const k of [-1, 1]) p.stroke([[k * 0.04, 0.23], [k * 0.04 + 0.02, 0.3], [k * 0.04 - 0.01, 0.37]], 0.011, '#efe6d0') }
}

/** From the neck up, with the neck at nought. */
function head(p: Pen, who: Creature, mood: Mood) {
  const d = DRESS[who], bad = mood !== 'honest'
  if (who === 'hare') {
    for (const [s, a, bent] of (mood === 'live' ? [[-1, 1.15, 1], [1, 0.75, 0]] : [[-1, 0.34, 1], [1, 0.12, 0]]) as [number, number, number][]) p.turned(s * 0.1, 0.4, -s * a, () => {
      const l: P[] = bent && bad ? [[-0.06, 0], [-0.075, 0.24], [-0.02, 0.38], [0.02, 0.3], [0.075, 0.22], [0.06, 0]] : [[-0.055, 0], [-0.08, 0.26], [-0.01, 0.52], [0.06, 0.3], [0.06, 0]]
      if (bad) p.fur(d.fur, l, 0.022, 0.05); else p.blob(d.fur, l); p.blob('#8a4a4a', [[-0.025, 0.05], [-0.042, 0.24], [-0.01, 0.36], [0.026, 0.24], [0.03, 0.05]], 0.006)
      if (bad) p.poly(INK, [[0.066, 0.2], [0.012, 0.17], [0.07, 0.13]], 0)
    })
    if (bad) {
      p.fur(d.fur, [[-0.24, 0.2], [-0.23, 0.38], [-0.1, 0.48], [0.1, 0.48], [0.23, 0.38], [0.25, 0.18], [0.2, -0.08], [0.06, -0.17], [-0.08, -0.17], [-0.2, -0.06]], 0.05)
      p.ticks([-0.2, 0.36], [-0.17, 0.02], 11, [0.05, -0.04]); p.ticks([0.13, 0.42], [0.2, 0.05], 12, [0.045, -0.05]); maw(p, 0, 0.06, 0.165, 0.15, 7, 0.05)
      for (const s of [-1, 1]) p.poly(TOOTH, [[s * 0.002, 0.21], [s * 0.05, 0.21], [s * 0.043, 0.06], [s * 0.01, 0.055]], 0.009)
      p.blob('#5a2a30', [[-0.045, 0.27], [0.045, 0.27], [0, 0.215]]); p.stroke([[-0.12, 0.24], [-0.05, 0.27]]); p.stroke([[0.12, 0.24], [0.05, 0.27]]); embers(p, [[-0.115, 0.33], [0.12, 0.335]], 0.034); p.stroke([[-0.19, 0.42], [-0.05, 0.345]], 0.022); p.stroke([[0.2, 0.42], [0.05, 0.345]], 0.022)
      for (const s of [-1, 1]) for (const k of [0, 1, 2]) p.stroke([[s * 0.1, 0.235 - k * 0.02], [s * 0.3, 0.27 - k * 0.055]], 0.005)
    } else { p.blob(d.fur, [[-0.2, 0.18], [-0.19, 0.4], [0, 0.46], [0.19, 0.4], [0.2, 0.18], [0.1, -0.02], [-0.1, -0.02]]); for (const s of [-1, 1]) p.oval(d.pale, s * 0.052, 0.1, 0.07, 0.06); p.blob('#8a4a4a', [[-0.028, 0.17], [0.028, 0.17], [0, 0.13]], 0.008); p.poly(TOOTH, [[-0.026, 0.06], [0.026, 0.06], [0.022, 0], [-0.022, 0]], 0.008); mild(p, [[-0.09, 0.26], [0.09, 0.26]], 0.044); p.ticks([0.1, 0.4], [0.16, 0.14], 8, [0.04, -0.03]) }
  } else if (who === 'dog') {
    // A coyote, or near it.
    for (const s of [-1, 1]) { const l: P[] = [[s * 0.07, 0.34], [s * 0.2, 0.62], [s * 0.28, 0.26]]; if (bad) p.fur(d.fur, l, 0.025, 0.05); else p.poly(d.fur, l); p.poly('#4a2830', [[s * 0.12, 0.35], [s * 0.19, 0.53], [s * 0.235, 0.3]], 0.006) }
    if (bad) {
      p.fur(d.fur, [[-0.25, 0.18], [-0.23, 0.36], [0, 0.44], [0.23, 0.36], [0.25, 0.18], [0.27, 0.04], [0.13, -0.14], [0, -0.2], [-0.13, -0.14], [-0.27, 0.04]], 0.06); p.ticks([-0.2, 0.33], [-0.22, 0.04], 10, [0.045, -0.05]); p.ticks([0.17, 0.36], [0.2, 0.02], 12, [0.05, -0.05])
      p.blob(d.pale, [[-0.1, 0.32], [0.1, 0.32], [0.15, 0.13], [0, 0.17], [-0.15, 0.13]], 0.01); maw(p, 0, 0.01, 0.17, 0.11, 8, 0.055); p.blob(INK, [[-0.055, 0.235], [0.055, 0.235], [0.04, 0.165], [-0.04, 0.165]]); p.oval('#6a5a60', -0.018, 0.215, 0.014, 0.008, 0, 0)
      p.stroke([[-0.06, 0.26], [-0.11, 0.22], [-0.16, 0.14]]); p.stroke([[0.06, 0.26], [0.11, 0.22], [0.16, 0.14]]); embers(p, [[-0.115, 0.305], [0.115, 0.305]], 0.03, '#ff5a14'); p.stroke([[-0.2, 0.37], [-0.06, 0.32]], 0.022); p.stroke([[0.2, 0.37], [0.06, 0.32]], 0.022); hat(p, 0, 0.42, 0.36, 0.2, '#4a3026', '#8a2028', true)
    } else { p.blob(d.fur, [[-0.21, 0.16], [-0.2, 0.36], [0, 0.42], [0.2, 0.36], [0.21, 0.16], [0.09, -0.06], [-0.09, -0.06]]); p.blob(d.pale, [[-0.1, 0.18], [0, 0.23], [0.1, 0.18], [0.075, -0.03], [-0.075, -0.03]], 0.01); p.blob(INK, [[-0.045, 0.16], [0.045, 0.16], [0, 0.105]]); p.stroke([[0, 0.11], [0, 0.06], [-0.05, 0.035]]); p.stroke([[0, 0.06], [0.05, 0.035]]); mild(p, [[-0.095, 0.24], [0.095, 0.24]], 0.04); p.ticks([0.13, 0.34], [0.16, 0.08], 8, [0.04, -0.035]); hat(p, 0, 0.36, 0.32, 0.19, '#5a4434', '#b0642a') }
  } else if (who === 'crow') {
    // A bird that has eaten well for years, for a reason.
    for (const [a, h] of [[-0.5, 0.2], [-0.2, 0.28], [0.12, 0.25], [0.45, 0.18]] as const) p.turned(a * 0.2, 0.36, -a, () => p.blob(bad ? '#6a2434' : d.dark, [[-0.035, 0], [-0.02, h], [0.03, h * 0.9], [0.035, 0]], 0.01))
    p.fur(bad ? d.fur : d.dark, [[-0.19, 0.2], [-0.15, 0.38], [0, 0.44], [0.15, 0.38], [0.19, 0.2], [0.12, 0], [0.13, -0.14], [-0.13, -0.14], [-0.12, 0]], bad ? 0.035 : 0.014, 0.05); p.ticks([0.07, 0.38], [0.13, 0], 11, [0.045, -0.04])
    if (bad) {
      p.blob(INK, [[-0.13, 0.24], [0.13, 0.24], [0.11, -0.08], [0, -0.17], [-0.11, -0.08]]); p.blob(BLOOD, [[-0.085, 0.16], [0.085, 0.16], [0.06, -0.04], [0, -0.1], [-0.06, -0.04]], 0); p.blob(TONGUE, [[-0.02, 0.06], [0.02, 0.06], [0.045, -0.12], [0, -0.06], [-0.045, -0.12]], 0.006)
      p.poly(d.pale, [[-0.14, 0.27], [0, 0.34], [0.14, 0.27], [0.1, 0.18], [0.03, 0.15], [0.012, 0.02], [-0.02, 0.03], [-0.04, 0.15], [-0.1, 0.18]]); p.poly(d.pale, [[-0.12, -0.02], [-0.05, -0.06], [0.05, -0.06], [0.12, -0.02], [0.07, -0.16], [0, -0.23], [-0.07, -0.16]]); for (const k of [-1, 1]) p.oval(INK, k * 0.035, 0.25, 0.012, 0.007, 0, 0); p.ticks([0.02, 0.29], [0.1, 0.22], 5, [0.03, -0.02])
      embers(p, [[-0.12, 0.335], [0.12, 0.335]], 0.034, '#ffb01e'); p.stroke([[-0.2, 0.4], [-0.05, 0.36]], 0.018); p.stroke([[0.2, 0.4], [0.05, 0.36]], 0.018)
    } else { p.poly(d.pale, [[-0.075, 0.21], [0, 0.25], [0.075, 0.21], [0.02, -0.03], [-0.012, -0.04]]); p.stroke([[-0.05, 0.13], [0.052, 0.13]], 0.009); mild(p, [[-0.095, 0.27], [0.095, 0.27]], 0.043); p.poly('#a08a60', [[-0.24, 0.35], [0.24, 0.35], [0.2, 0.4], [-0.2, 0.4]]); p.blob('#a08a60', [[-0.14, 0.39], [-0.12, 0.5], [0.12, 0.5], [0.14, 0.39]]) }
  } else if (who === 'pig') {
    for (const s of [-1, 1]) { p.blob(d.fur, [[s * 0.1, 0.34], [s * 0.3, 0.5], [s * 0.33, 0.3], [s * 0.2, 0.18]]); if (bad && s > 0) p.poly(INK, [[0.32, 0.42], [0.24, 0.37], [0.33, 0.34]], 0) }
    const round: P[] = [[-0.27, 0.12], [-0.24, 0.35], [0, 0.43], [0.24, 0.35], [0.27, 0.12], [0.18, -0.14], [-0.18, -0.14]]
    if (bad) { p.fur(d.fur, round, 0.02, 0.05); p.ticks([0.12, 0.36], [0.2, -0.04], 13, [0.05, -0.04]); maw(p, 0, -0.03, 0.175, 0.095, 7, 0.036); for (const s of [-1, 1]) p.blob(TOOTH, [[s * 0.1, -0.07], [s * 0.17, -0.06], [s * 0.215, 0.12], [s * 0.18, 0.13], [s * 0.14, 0.02]], 0.01) } else { p.blob(d.fur, round); p.stroke([[-0.09, -0.03], [0, -0.055], [0.09, -0.03]]); p.ticks([0.14, 0.34], [0.19, 0.04], 9, [0.04, -0.035]) }
    p.oval(d.pale, 0, 0.13, 0.115, 0.082); for (const s of [-1, 1]) p.oval(INK, s * 0.042, 0.13, 0.02, 0.032, 0, 0); if (bad) { embers(p, [[-0.12, 0.27], [0.12, 0.27]], 0.027); p.stroke([[-0.21, 0.335], [-0.06, 0.285]], 0.024); p.stroke([[0.21, 0.335], [0.06, 0.285]], 0.024) } else mild(p, [[-0.12, 0.26], [0.12, 0.26]], 0.036)
    if (bad) { p.blob('#3a2c2c', [[-0.22, 0.36], [-0.17, 0.52], [0.17, 0.52], [0.22, 0.36], [0, 0.41]]); for (const s of [-1, 1]) { p.oval('#8a7a50', s * 0.1, 0.43, 0.078, 0.065); p.oval('#3a4a50', s * 0.1, 0.43, 0.052, 0.042, 0, 0.007); p.stroke([[s * 0.1 - 0.02, 0.45], [s * 0.1 + 0.008, 0.46]], 0.009, '#c8d8d0') } } else hat(p, 0, 0.38, 0.27, 0.15, '#2f2a30', '#b98a3a')
  } else if (who === 'cat') {
    for (const s of [-1, 1]) { const l: P[] = [[s * 0.05, 0.36], [s * 0.21, 0.58], [s * 0.25, 0.24]]; if (bad) p.fur(d.fur, l, 0.018, 0.05); else p.poly(d.fur, l); p.poly('#4a2838', [[s * 0.11, 0.36], [s * 0.195, 0.49], [s * 0.21, 0.29]], 0.006) }
    if (bad) {
      p.fur(d.fur, [[-0.26, 0.16], [-0.22, 0.36], [0, 0.42], [0.22, 0.36], [0.26, 0.16], [0.2, -0.06], [0.07, -0.15], [-0.07, -0.15], [-0.2, -0.06]], 0.045); for (const s of [-1, 1]) for (const k of [0, 1, 2]) p.poly(INK, [[s * 0.25, 0.26 - k * 0.075], [s * 0.15, 0.24 - k * 0.07], [s * 0.25, 0.23 - k * 0.075]], 0); for (const k of [-0.05, 0, 0.05]) p.poly(INK, [[k - 0.012, 0.42], [k + 0.012, 0.42], [k, 0.33]], 0)
      maw(p, 0, 0.03, 0.15, 0.115, 6, 0.045); for (const s of [-1, 1]) p.poly(TOOTH, [[s * 0.055, 0.145], [s * 0.1, 0.14], [s * 0.075, 0.02]], 0.008); p.poly('#a04a50', [[-0.03, 0.2], [0.03, 0.2], [0, 0.165]], 0.009); for (const s of [-1, 1]) p.stroke([[s * 0.02, 0.185], [s * 0.12, 0.17]], 0.012)
      embers(p, [[-0.11, 0.26], [0.11, 0.26]], 0.038, '#e8d41e'); for (const s of [-1, 1]) { p.oval(INK, s * 0.11, 0.26, 0.008, 0.032, 0, 0); p.stroke([[s * 0.2, 0.33], [s * 0.05, 0.285]], 0.018); for (const k of [0, 1, 2]) p.stroke([[s * 0.09, 0.15 - k * 0.018], [s * 0.34, 0.2 - k * 0.07]], 0.005) }
      p.blob('#26202a', [[-0.24, 0.4], [0.24, 0.4], [0.24, 0.36], [-0.24, 0.36]]); p.poly('#26202a', [[-0.14, 0.39], [0.14, 0.39], [0.17, 0.62], [-0.12, 0.65]]); p.poly('#8a2028', [[-0.14, 0.44], [0.145, 0.44], [0.142, 0.39], [-0.14, 0.39]], 0.008); p.poly(INK, [[0.03, 0.63], [0.08, 0.625], [0.045, 0.52]], 0)
    } else { p.blob(d.fur, [[-0.23, 0.16], [-0.21, 0.35], [0, 0.4], [0.21, 0.35], [0.23, 0.16], [0.1, -0.03], [-0.1, -0.03]]); p.oval(d.pale, 0, 0.09, 0.09, 0.07, 0, 0.009); p.poly('#a04a50', [[-0.026, 0.15], [0.026, 0.15], [0, 0.115]], 0.008); p.stroke([[-0.05, 0.07], [0, 0.095], [0.05, 0.07]]); mild(p, [[-0.1, 0.22], [0.1, 0.22]], 0.044, '#d8c24a'); for (const s of [-1, 1]) for (const k of [0, 1]) p.stroke([[s * 0.09, 0.11 - k * 0.025], [s * 0.28, 0.13 - k * 0.06]], 0.006); p.poly('#26222c', [[-0.13, 0.37], [0.13, 0.37], [0.12, 0.58], [-0.12, 0.58]]); p.blob('#26222c', [[-0.22, 0.4], [0.22, 0.4], [0.22, 0.35], [-0.22, 0.35]]) }
  } else if (who === 'lizard') {
    if (bad) {
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.32; p.turned(0, 0.18, -a, () => p.poly(d.dark, [[-0.045, 0.22], [0, 0.42 - Math.abs(a) * 0.05], [0.045, 0.22]], 0.01)) }
      p.blob(d.fur, [[-0.24, 0.12], [-0.23, 0.34], [-0.08, 0.4], [0.08, 0.4], [0.23, 0.34], [0.24, 0.12], [0.2, -0.12], [0, -0.2], [-0.2, -0.12]]); for (let i = 0; i < 26; i++) { const a = p.rnd(-0.2, 0.2), b = p.rnd(-0.08, 0.36); p.oval(d.dark, a, b, 0.012, 0.009, 0, 0) }
      maw(p, 0, 0.02, 0.19, 0.13, 10, 0.034); p.stroke([[0.02, -0.06], [0.05, -0.17], [0.13, -0.24]], 0.028); p.stroke([[0.02, -0.06], [0.05, -0.17], [0.13, -0.24]], 0.015, TONGUE); p.stroke([[0.05, -0.17], [0.03, -0.26]], 0.012, TONGUE)
      for (const s of [-1, 1]) { p.oval(d.fur, s * 0.15, 0.31, 0.085, 0.08); p.oval('#efc02a', s * 0.15, 0.31, 0.055, 0.055, 0, 0.009); p.oval(INK, s * 0.15, 0.31, 0.012, 0.048, 0, 0); p.glow(s * 0.15, 0.31, 0.14, '#ffc81e77'); p.oval(INK, s * 0.035, 0.215, 0.011, 0.008, 0, 0); p.stroke([[s * 0.24, 0.37], [s * 0.08, 0.335]], 0.024) }
    } else { p.blob(d.fur, [[-0.18, 0.12], [-0.17, 0.34], [0, 0.41], [0.17, 0.34], [0.18, 0.12], [0.08, -0.04], [-0.08, -0.04]]); p.blob(d.pale, [[-0.14, 0.09], [0, 0.05], [0.14, 0.09], [0.06, -0.035], [-0.06, -0.035]], 0.009); for (const s of [-1, 1]) { p.oval(d.fur, s * 0.125, 0.28, 0.075, 0.075); p.oval(INK, s * 0.025, 0.14, 0.009, 0.008, 0, 0) } mild(p, [[-0.125, 0.28], [0.125, 0.28]], 0.05, '#e0c24a'); hat(p, 0, 0.38, 0.33, 0.16, '#93775a', '#4a2e20') }
  } else if (who === 'ghoul') {
    const drip = (x: number, y: number, long: number, w: number) => { p.blob(d.fur, [[x - w, y], [x + w, y], [x + w * 0.7, y - long * 0.6], [x + w * 0.9, y - long * 0.9], [x, y - long * 1.1], [x - w * 0.9, y - long * 0.9], [x - w * 0.7, y - long * 0.6]]) }
    for (const [x, y, l, w] of [[-0.3, 0.02, 0.24, 0.05], [0.31, 0.04, 0.3, 0.045], [-0.17, -0.1, 0.34, 0.055], [0.18, -0.12, 0.26, 0.06], [0.02, -0.16, 0.4, 0.05]] as const) drip(x, y, l, w)
    p.blob(d.fur, [[-0.24, 0.14], [-0.21, 0.36], [0, 0.45], [0.21, 0.36], [0.24, 0.14], [0.3, -0.06], [0.14, -0.2], [-0.14, -0.2], [-0.3, -0.06]]); p.blob('#c8d8a0', [[-0.16, 0.2], [-0.15, 0.36], [0, 0.42], [0.15, 0.36], [0.16, 0.2], [0.11, 0.08], [-0.11, 0.08]], 0.01); for (const s of [-1, 1]) p.oval(INK, s * 0.08, 0.27, 0.056, 0.062); p.poly(INK, [[-0.022, 0.2], [0, 0.245], [0.022, 0.2]], 0)
    maw(p, 0, 0.01, 0.125, 0.125, 6, 0.042); for (const s of [-1, 1]) { p.oval('#e8ff5a', s * 0.08, 0.265, 0.02, 0.02, 0, 0); p.glow(s * 0.08, 0.265, 0.12, '#dcff3a99') } for (const [x, y] of [[-0.2, 0.05], [0.19, 0.28], [-0.12, -0.13], [0.2, -0.05]] as const) p.oval(d.pale, x, y, 0.022, 0.032, 0.4, 0); p.ticks([0.14, 0.38], [0.22, 0], 10, [0.05, -0.03], 0.008, d.dark); hat(p, 0.01, 0.42, 0.37, 0.2, '#4a3422', '#6a1c20', true)
  } else if (who === 'koala') { for (const s of [-1, 1]) { p.fur(d.fur, [[s * 0.15, 0.36], [s * 0.3, 0.42], [s * 0.37, 0.28], [s * 0.3, 0.16], [s * 0.18, 0.18]], 0.014, 0.04); p.oval(d.pale, s * 0.275, 0.285, 0.05, 0.06, 0, 0.006) } p.blob(d.fur, [[-0.24, 0.14], [-0.22, 0.36], [0, 0.42], [0.22, 0.36], [0.24, 0.14], [0.12, -0.05], [-0.12, -0.05]]); p.oval(INK, 0, 0.14, 0.052, 0.082); p.oval('#5a5f6c', -0.014, 0.175, 0.012, 0.02, 0, 0); p.stroke([[-0.05, 0.02], [0, 0.005], [0.05, 0.02]]); mild(p, [[-0.12, 0.21], [0.12, 0.21]], 0.034); p.poly('#b8944e', [[-0.44, 0.3], [-0.08, 0.5], [0.08, 0.5], [0.44, 0.3], [0, 0.36]]); for (const k of [-0.3, -0.15, 0, 0.15, 0.3]) p.stroke([[k * 0.25, 0.48], [k, 0.35]], 0.008) }
}
/** No neck, no coat: it is mostly what it eats with. */
function theMaw(p: Pen, mood: Mood) {
  const d = DRESS.maw
  for (let i = 0; i < 15; i++) { const a = (i - 7) * 0.235; p.turned(0, 0.5, -a, () => p.poly(i % 2 ? d.dark : d.fur, [[-0.09, 0.34], [p.rnd(-0.04, 0.04), 0.56 + p.rnd(0, 0.15)], [0.09, 0.34]], 0.012)) }
  p.fur(d.fur, [[-0.5, 0.1], [-0.5, 0.55], [-0.33, 0.86], [0, 0.98], [0.33, 0.86], [0.5, 0.55], [0.5, 0.1], [0.42, -0.08], [-0.42, -0.08]], 0.05, 0.08); p.ticks([0.28, 0.86], [0.44, 0.2], 18, [0.06, -0.05]); p.ticks([-0.4, 0.75], [-0.42, 0.2], 10, [0.05, -0.05]); maw(p, 0, 0.36, 0.38, 0.25, 11, 0.09)
  for (const [x, y, r] of [[-0.22, 0.78, 0.085], [0.16, 0.8, 0.1], [-0.02, 0.9, 0.055], [0.35, 0.68, 0.05]] as const) { p.oval('#efdf9a', x, y, r, r); p.oval('#c8641a', x, y, r * 0.56, r * 0.56, 0, 0); p.oval(INK, x, y, r * 0.26, r * 0.26, 0, 0); p.stroke([[x - r, y + r * 0.7], [x + r, y + r * 0.55]], 0.024) }
  if (mood === 'painted') rings(p, 0, 0.13, 0.17); else for (const s of [-1, 1]) claws(p, s * 0.4, 0.09, s, d.fur, 1.1)
}

export function creature(c: Ctx, who: Creature, mood: Mood) {
  const p = new Pen(c, 0.014, 7 + CREATURES.indexOf(who) * 31 + ROW[mood])
  if (who === 'maw') { theMaw(p, mood); return }
  const big = mood === 'live' ? 1.2 : 1
  body(p, who, mood); p.turned(mood === 'honest' ? 0 : p.rnd(-0.03, 0.03), mood === 'live' ? 0.8 : 0.84, mood === 'honest' ? 0.02 : who === 'dog' || who === 'cat' ? 0.15 : -0.15, () => { c.scale(big, big); head(p, who, mood) }); arms(p, who, mood)
}
/** She has stood by the counter since before there was one. */
function hostess(c: Ctx) {
  const p = new Pen(c, 0.013, 77), FUR = '#d8cbb4', RED = '#8a1c2a', NIGHT = '#241722'
  p.fur(RED, [[-0.2, 0.86], [0.2, 0.86], [0.42, 0.5], [0.6, 0.02], [-0.6, 0.02], [-0.42, 0.5]], 0.012, 0.06); for (let i = -4; i <= 4; i++) p.poly(NIGHT, [[i * 0.042 - 0.012, 0.84], [i * 0.042 + 0.014, 0.84], [i * 0.13 + 0.035, 0.04], [i * 0.13 - 0.035, 0.04]], 0); for (let i = -5; i <= 5; i++) p.blob(NIGHT, [[i * 0.108 - 0.07, 0.07], [i * 0.108 + 0.07, 0.07], [i * 0.108, -0.04]], 0.008)
  p.blob(NIGHT, [[-0.18, 0.88], [-0.215, 1.24], [-0.1, 1.31], [0.1, 1.31], [0.215, 1.24], [0.18, 0.88], [0, 0.8]]); p.poly(RED, [[-0.065, 1.27], [0.065, 1.27], [0.05, 0.86], [-0.05, 0.86]], 0.009); for (let i = 0; i < 5; i++) p.stroke([[-0.045, 1.22 - i * 0.075], [0.045, 1.18 - i * 0.075]], 0.007, '#d0a83a')
  p.blob(FUR, [[-0.2, 1.29], [-0.06, 1.42], [0.06, 1.42], [0.2, 1.29], [0.1, 1.27], [0, 1.24], [-0.1, 1.27]]); p.stroke([[-0.085, 1.38], [0, 1.35], [0.085, 1.38]], 0.024); p.oval('#c02a30', 0, 1.345, 0.02, 0.026, 0, 0.006)
  p.limb(NIGHT, [[0.21, 1.25], [0.4, 1.12], [0.6, 1.25]], 0.075); p.blob(NIGHT, [[0.56, 1.27], [0.64, 1.32], [0.72, 1.34], [0.71, 1.29], [0.74, 1.27], [0.6, 1.21]]); p.limb(NIGHT, [[-0.21, 1.25], [-0.38, 1.03], [-0.2, 0.88]], 0.075)
  for (const s of [-1, 1]) p.turned(s * 0.09 - 0.01, 1.62, -s * 0.42, () => { p.blob(FUR, [[-0.055, 0], [-0.085, 0.2], [0, 0.42], [0.08, 0.2], [0.055, 0]]); p.blob('#a86a68', [[-0.025, 0.05], [-0.042, 0.19], [0, 0.31], [0.042, 0.19], [0.025, 0.05]], 0.005) })
  p.blob('#a8762e', [[-0.17, 1.44], [-0.19, 1.64], [0, 1.74], [0.19, 1.64], [0.17, 1.42], [0.2, 1.34], [0.1, 1.36], [-0.1, 1.36], [-0.21, 1.33]]); p.blob(FUR, [[-0.12, 1.5], [-0.12, 1.64], [0, 1.69], [0.12, 1.64], [0.12, 1.5], [0.045, 1.4], [-0.045, 1.4]]); for (const s of [-1, 1]) { p.oval('#efe6d2', s * 0.03, 1.478, 0.042, 0.034, 0, 0.007); for (const k of [0, 1]) p.stroke([[s * 0.05, 1.485 - k * 0.014], [s * 0.19, 1.5 - k * 0.04]], 0.004) } p.blob('#a84a50', [[-0.022, 1.525], [0.022, 1.525], [0, 1.495]], 0.006); p.blob('#a81c2a', [[-0.034, 1.446], [0, 1.456], [0.04, 1.449], [0.004, 1.426]], 0.006)
  // One of them winks; the other one is lit.
  p.stroke([[-0.085, 1.585], [-0.05, 1.572], [-0.02, 1.585]], 0.014); embers(p, [[0.052, 1.58]], 0.017, '#ff6a1e'); p.stroke([[0.02, 1.615], [0.09, 1.622]], 0.009)
  p.turned(-0.03, 1.7, 0.16, () => { p.blob(RED, [[-0.25, 0.02], [0, -0.05], [0.25, 0.02], [0.18, 0.06], [-0.18, 0.06]]); p.blob(NIGHT, [[-0.12, 0.03], [-0.1, 0.15], [0.1, 0.15], [0.12, 0.03]]); p.blob('#b0402a', [[0.05, 0.08], [0.14, 0.2], [0.25, 0.18], [0.16, 0.08]], 0.009) }); p.ticks([0.1, 1.2], [0.13, 0.92], 7, [0.05, -0.02], 0.007, '#6a4a5a')
}
/** Out of the ground, and not finished arriving. */
function spectre(c: Ctx) {
  const p = new Pen(c, 0.012, 5), arm = (wide: number, color: string) => {
    const l: P[] = [[0.02, -0.1], [-0.06, 0.4], [0.04, 0.85], [0, 1.15]]; p.stroke(l, wide, color)
    for (const f of [[[-0.02, 1.1], [-0.24, 1.22], [-0.34, 1.42], [-0.28, 1.58]], [[-0.02, 1.16], [-0.13, 1.42], [-0.15, 1.68], [-0.06, 1.84]], [[0.02, 1.16], [0.05, 1.46], [0.07, 1.74], [0.17, 1.9]], [[0.04, 1.14], [0.2, 1.38], [0.26, 1.58], [0.38, 1.66]], [[0.04, 1.04], [0.24, 1.08], [0.38, 1.2], [0.46, 1.18]]] as const) p.stroke(f, wide * 0.42, color)
  }
  arm(0.34, '#4a127a'); arm(0.27, '#a03aff'); arm(0.2, '#e8b4ff'); arm(0.155, '#23083a')
  for (let i = 0; i < 9; i++) { const y = 0.1 + i * 0.12; p.stroke([[-0.06, y], [0.01, y + 0.05], [0.05, y + 0.015]], 0.008, '#c46bff') } p.oval('#f4dcff', 0.01, 1.04, 0.05, 0.05, 0, 0); p.oval('#23083a', 0.01, 1.04, 0.022, 0.034, 0, 0)
  for (let i = 0; i < 16; i++) p.oval(i % 3 ? '#a03aff' : '#f0c8ff', p.rnd(-0.42, 0.42), p.rnd(0.02, 1.3), 0.012, 0.018, 0, 0)
}
/** What the boards were painted from, perhaps. It is on nobody's list. */
function thing(c: Ctx) {
  const p = new Pen(c, 0.03, 9), DARK = '#0e0912'
  for (const s of [-1, 1]) {
    // Horns first, then hands long enough to reach round a moon.
    p.fur(DARK, [[s * 0.5, 1.15], [s * 1.15, 1.6], [s * 1.35, 2.15], [s * 1.55, 1.75], [s * 1.35, 1.25], [s * 0.7, 0.75]], 0.05, 0.12, 0)
    p.fur(DARK, [[s * 0.8, 0.55], [s * 1.9, 1.05], [s * 2.75, 0.8], [s * 2.8, 0.55], [s * 1.95, 0.7], [s * 0.9, 0]], 0.06, 0.12, 0)
    for (const [dx, dy, w] of [[1.05, 0.85, 0.12], [1.3, 0.35, 0.13], [1.18, -0.2, 0.12], [0.85, -0.62, 0.1]] as const) { const x = s * 2.65, y = 0.7; p.poly(DARK, [[x, y + w], [x + s * dx * 0.55, y + dy * 0.45 + w], [x + s * dx, y + dy], [x + s * dx * 0.5, y + dy * 0.4 - w], [x, y - w]], 0) }
  }
  p.fur(DARK, [[-0.95, 0.2], [-0.85, 0.95], [-0.4, 1.35], [0.4, 1.35], [0.85, 0.95], [0.95, 0.2], [1.5, -0.4], [1.7, -1], [-1.7, -1], [-1.5, -0.4]], 0.3, 0.16, 0); p.ticks([-0.9, 0.9], [-1.2, -0.7], 22, [-0.12, -0.1], 0.015, '#4a2a4a'); p.ticks([0.9, 0.9], [1.2, -0.7], 22, [0.12, -0.1], 0.015, '#4a2a4a')
  // A grin, all the way round.
  p.blob('#7a0e1c', [[-0.72, 0.28], [-0.4, 0.02], [0, -0.08], [0.4, 0.02], [0.72, 0.28], [0.5, -0.32], [0, -0.52], [-0.5, -0.32]], 0.02); p.glow(0, -0.2, 0.9, '#ff3a1444')
  for (let i = 0; i < 15; i++) { const t = (i + 0.5) / 15 * 2 - 1, a = t * 0.64, up = -0.06 + 0.29 * t * t, low = -0.44 + 0.55 * t * t; p.poly(TOOTH, [[a - 0.045, up], [a + 0.045, up], [a * 0.97, up - 0.24 * (1 - t * t * 0.6)]], 0.012); if (i % 2) p.poly(TOOTH, [[a - 0.04, low], [a + 0.04, low], [a, low + 0.17 * (1 - t * t * 0.6)]], 0.012) }
}

/** Everything on one sheet, one at a step. `scratch` is a canvas as large as the largest of them. */
export const SCRATCH = { width: 1024, height: 480 }
export function* paintCutouts(c: Ctx, scratch: readonly [Ctx, Ctx]): Generator<void> {
  const [s, edge] = scratch, M = CUTOUT_SHEET.metre
  c.clearRect(0, 0, CUTOUT_SHEET.width, CUTOUT_SHEET.height)
  const put = (cell: readonly [number, number, number, number], metre: number, foot: number, draw: (c: Ctx) => void, { wood = false, rim = 0.9 } = {}) => {
    const [x, y, w, h] = cell, clear = (on: Ctx) => { on.setTransform(1, 0, 0, 1, 0, 0); on.globalCompositeOperation = 'source-over'; on.globalAlpha = 1; on.clearRect(0, 0, SCRATCH.width, SCRATCH.height) }
    clear(s); s.setTransform(metre, 0, 0, -metre, w / 2, h - foot); draw(s); s.setTransform(1, 0, 0, 1, 0, 0)
    // Darker toward the foot, and an edge of lantern light down one side.
    if (rim) {
      s.globalCompositeOperation = 'source-atop'; const shade = s.createLinearGradient(0, h * 0.35, 0, h); shade.addColorStop(0, 'rgba(24,8,24,0)'); shade.addColorStop(1, 'rgba(24,8,24,.45)'); s.fillStyle = shade; s.fillRect(0, 0, w, h)
      clear(edge); edge.drawImage(s.canvas, 0, 0); edge.globalCompositeOperation = 'destination-out'; edge.drawImage(s.canvas, 5, 3); edge.globalCompositeOperation = 'source-in'; edge.fillStyle = '#ff9a3c'; edge.fillRect(0, 0, w, h); s.globalAlpha = rim; s.drawImage(edge.canvas, 0, 0); s.globalAlpha = 1; s.globalCompositeOperation = 'source-over'
    }
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip()
    // Sawn out of a plank a little outside the paint: the same shape, all round, in bare wood.
    if (wood) for (const [r, color] of [[10, INK], [7, '#c89a5c']] as const) { clear(edge); edge.drawImage(s.canvas, 0, 0); edge.globalCompositeOperation = 'source-in'; edge.fillStyle = color; edge.fillRect(0, 0, w, h); for (let i = 0; i < 20; i++) c.drawImage(edge.canvas, 0, 0, w, h, x + Math.sin(i / 20 * 6.283) * r, y + Math.cos(i / 20 * 6.283) * r, w, h) }
    c.drawImage(s.canvas, 0, 0, w, h, x, y, w, h); c.restore()
  }
  for (const who of CREATURES) for (const mood of ['live', 'painted', 'honest'] as const) {
    if (mood === 'honest' ? who === 'ghoul' || who === 'maw' : who === 'koala') continue
    put(cutoutCell(who, mood), M * 0.88, mood === 'live' ? 2 : 10, c => creature(c, who, mood), { wood: mood !== 'live' })
    yield
  }
  put(EXTRA.hostess, 236, 14, hostess, { wood: true }); yield
  put(EXTRA.hand, 236, 0, spectre, { rim: 0 }); yield
  put(EXTRA.thing, 134, 146, thing, { rim: 0 }); yield
  put(EXTRA.target, 192, 192, c => rings(new Pen(c, 0.03, 3), 0, 0, 0.96), { rim: 0 })
}
