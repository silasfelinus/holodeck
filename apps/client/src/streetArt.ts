// The paper and paint of Slime City's streets: the council's signs with the E that
// has been put into every one of them, the bills pasted under them, the shop signs
// and windows of six crews, and the ads. Drawn in code with one pen, black round
// everything, as the cards are.
import { ADS, BLADES, SHOPS, STAR_ADS } from '../../../packages/superfamous/brands.ts'
import type { Ad, AdArt, StarAd } from '../../../packages/superfamous/brands.ts'
import { BILLS, CIVIC } from '../../../packages/superfamous/civic.ts'
import type { Bill, BillArt, EMark } from '../../../packages/superfamous/civic.ts'
import { TURFS, TURF_IDS } from '../../../packages/superfamous/turf.ts'
import type { Turf } from '../../../packages/superfamous/turf.ts'

export type Ctx = CanvasRenderingContext2D
export type Picture = CanvasImageSource & { width: number; height: number }
/** Where each picture sits in a sheet: [x, y, width, height] in pixels. */
export type Cell = [number, number, number, number]
export const DISPLAY = 'Impact, Haettenschweiler, "Arial Narrow Bold", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif'
export const BODY = '"Avenir Next", "Trebuchet MS", Arial, sans-serif'
export const INK = '#170f1e', SLIME = '#b4ec1e', BONE = '#f6e8c8'
const TAU = Math.PI * 2
type Point = readonly [number, number]

/** A small random number maker of its own, so that a sheet is the same for everyone. */
export const lots = (seed: number) => { let a = seed * 2654435761 >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/** Text as big as fits a width and a height, in one line. */
export function fit(c: Ctx, text: string, x: number, y: number, width: number, height: number, weight = 900, family = DISPLAY) {
  c.font = `${weight} ${Math.round(height)}px ${family}`
  const wide = c.measureText(text).width, squeeze = Math.min(1.25, width / Math.max(1, wide))
  c.save(); c.translate(x, y); c.scale(squeeze, 1); c.fillText(text, 0, 0); c.restore()
}
export function wrap(c: Ctx, text: string, width: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) { const next = line ? line + ' ' + word : word; if (line && c.measureText(next).width > width) { lines.push(line); line = word } else line = next }
  if (line) lines.push(line)
  return lines
}
/** Two lines as even as the words allow, or one when it is short. */
export function halves(text: string, most: number): string[] {
  if (text.length <= most || !text.includes(' ')) return [text]
  const words = text.split(' ')
  let best = [text], worst = Infinity
  for (let i = 1; i < words.length; i++) { const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')], long = Math.max(pair[0]!.length, pair[1]!.length); if (long < worst) { worst = long; best = pair } }
  return best
}
export const shape = (c: Ctx, points: readonly Point[]) => { c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath() }
export const oval = (c: Ctx, x: number, y: number, rx: number, ry = rx, turn = 0) => { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), turn, 0, TAU) }
export const fillOval = (c: Ctx, color: string, x: number, y: number, rx: number, ry = rx, turn = 0) => { c.fillStyle = color; oval(c, x, y, rx, ry, turn); c.fill() }
export function burst(c: Ctx, x: number, y: number, r: number, rays: number, color: string, turn = 0) {
  c.fillStyle = color
  for (let i = 0; i < rays; i++) { const a = turn + i * TAU / rays, b = a + TAU / rays / 2; shape(c, [[x, y], [x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(b) * r, y + Math.sin(b) * r]]); c.fill() }
}
export function star(c: Ctx, x: number, y: number, r: number, color: string, turn = -Math.PI / 2) {
  c.fillStyle = color
  shape(c, Array.from({ length: 10 }, (_, i) => { const a = turn + i * Math.PI / 5, q = i % 2 ? r * 0.42 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q] as const })); c.fill()
}

/** Everything below is drawn in a unit square and scaled, with ink as thick as `w`. */
class Pen {
  readonly c: Ctx
  readonly w: number
  constructor(c: Ctx, x: number, y: number, size: number, turn = 0, w = 0.03) { this.c = c; this.w = w; c.save(); c.translate(x, y); c.rotate(turn); c.scale(size, size); c.lineJoin = c.lineCap = 'round' }
  end() { this.c.restore() }
  private done(fill: string | null, w: number) { const { c } = this; if (fill) { c.fillStyle = fill; c.fill() } if (w) { c.strokeStyle = INK; c.lineWidth = w; c.stroke() } return this }
  poly(fill: string | null, points: readonly Point[], w = this.w) { shape(this.c, points); return this.done(fill, w) }
  oval(fill: string | null, x: number, y: number, rx: number, ry = rx, turn = 0, w = this.w) { oval(this.c, x, y, rx, ry, turn); return this.done(fill, w) }
  box(fill: string | null, x: number, y: number, wide: number, high: number, r = 0, w = this.w) { this.c.beginPath(); this.c.roundRect(x, y, wide, high, r); return this.done(fill, w) }
  /** A soft closed curve through these points. */
  blob(fill: string | null, points: readonly Point[], w = this.w) {
    const n = points.length, mid = (i: number): Point => { const a = points[i % n]!, b = points[(i + 1) % n]!; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }
    this.c.beginPath(); this.c.moveTo(...mid(0)); for (let i = 1; i <= n; i++) this.c.quadraticCurveTo(...points[i % n]!, ...mid(i)); this.c.closePath(); return this.done(fill, w)
  }
  line(color: string, w: number, ...points: Point[]) { const { c } = this; c.beginPath(); points.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.strokeStyle = color; c.lineWidth = w; c.stroke(); return this }
  /** A coloured line with ink on both sides. */
  tube(color: string, w: number, ...points: Point[]) { return this.line(INK, w + this.w * 2, ...points).line(color, w, ...points) }
  eye(x: number, y: number, r: number, iris = SLIME, look: Point = [0, 0], lid = 0, skin = '#c06080') {
    this.oval('#fff6e0', x, y, r, r * 0.86); const { c } = this
    c.save(); oval(c, x, y, r, r * 0.86); c.clip()
    this.oval(iris, x + look[0] * r, y + look[1] * r, r * 0.5); this.oval(INK, x + look[0] * r, y + look[1] * r, r * 0.16, r * 0.4, 0, 0); this.oval('#ffffff', x + look[0] * r + r * 0.18, y + look[1] * r - r * 0.2, r * 0.1, r * 0.1, 0, 0)
    if (lid) this.box(skin, x - r * 1.2, y - r * 1.2, r * 2.4, r * lid)
    c.restore(); oval(c, x, y, r, r * 0.86); return this.done(null, this.w)
  }
  /** Slime over the top edge of something `wide` across, tongues as long as `long`. */
  drip(color: string, x: number, y: number, wide: number, long: number, seed = 1) {
    const roll = lots(seed), n = Math.max(2, Math.round(wide / (long * 0.55))), { c } = this
    c.beginPath(); c.moveTo(x, y)
    for (let i = 0; i < n; i++) { const a = x + i * wide / n, b = a + wide / n, m = (a + b) / 2, k = y + long * (0.3 + 0.7 * roll()); c.bezierCurveTo(a + (m - a) * 0.4, y + long * 0.1, a + (m - a) * 0.3, k, m, k); c.bezierCurveTo(b - (b - m) * 0.3, k, b - (b - m) * 0.4, y + long * 0.1, b, y + long * 0.12) }
    c.lineTo(x + wide, y); c.closePath(); return this.done(color, this.w)
  }
}

/** What years of this place do to a flat thing: scratches, rust from its screws, and a stain. */
function wear(c: Ctx, w: number, h: number, seed: number, much = 1) {
  const roll = lots(seed)
  for (let i = 0; i < 16 * much; i++) { c.strokeStyle = roll() < 0.6 ? '#170f1e33' : '#ffffff2a'; c.lineWidth = 1 + roll() * 1.6; const x = roll() * w, y = roll() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (roll() - 0.5) * w * 0.12, y + (roll() - 0.3) * h * 0.3); c.stroke() }
  for (let i = 0; i < 3 * much; i++) { const x = roll() * w, long = h * (0.3 + roll() * 0.6), g = c.createLinearGradient(0, 0, 0, long); g.addColorStop(0, '#6a2f1266'); g.addColorStop(1, '#6a2f1200'); c.fillStyle = g; c.fillRect(x, 0, 4 + roll() * w * 0.03, long) }
}

// --- the council's signs --------------------------------------------------
/** An E, as four strokes in a unit box: a spine and its arms, top to bottom. */
const E: readonly (readonly [Point, Point])[] = [[[0.1, 0], [0.06, 1]], [[0.1, 0.02], [0.68, -0.03]], [[0.08, 0.5], [0.58, 0.46]], [[0.06, 0.98], [0.72, 1.02]]]
const along = ([a, b]: readonly [Point, Point], t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const each = (count: number, put: (x: number, y: number, turn: number, i: number) => void) => { let n = 0; for (const s of E) { const turn = Math.atan2(s[1][1] - s[0][1], s[1][0] - s[0][0]), many = s === E[0] ? count : Math.max(2, Math.round(count * 0.62)); for (let i = 0; i < many; i++) { const [x, y] = along(s, (i + 0.5) / many); put(x, y, turn, n++) } } }
const strokes = (p: Pen, color: string, w: number, ink = true) => { if (ink) for (const s of E) p.line(INK, w + p.w * 2, ...s); for (const s of E) p.line(color, w, ...s) }
/** Every way that somebody has found to put the letter back. */
const MARKS: Record<EMark, (p: Pen) => void> = {
  spray: p => { const roll = lots(3); for (let i = 0; i < 120; i++) p.oval('#d5ff22', roll() * 1.0 - 0.14, roll() * 1.3 - 0.15, 0.006 + roll() * 0.012, undefined, 0, 0); strokes(p, '#d5ff22', 0.2, false); for (const [x, y, l] of [[0.1, 1, 0.34], [0.5, 1.02, 0.22], [0.4, 0.5, 0.24], [0.62, 0, 0.18]] as const) p.line('#d5ff22', 0.045, [x, y], [x, y + l]) },
  claws: p => { for (const [a, b] of E) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l; for (const k of [-0.075, 0, 0.075]) { const q = (t: number, o: number): Point => [a[0] + dx * t + nx * (k + o), a[1] + dy * t + ny * (k + o)]; p.poly('#ff5fb0', [q(-0.12, 0), q(0.4, 0.05), q(1.14, 0), q(0.4, -0.04)], 0); p.poly(INK, [q(-0.08, 0), q(0.4, 0.034), q(1.08, 0), q(0.4, -0.026)], 0) } } },
  stitched: p => { strokes(p, '#f08aa0', 0.24); each(7, (x, y, t) => { const s = Math.sin(t), c = Math.cos(t); p.line(INK, 0.035, [x - s * 0.15 - c * 0.03, y + c * 0.15 - s * 0.03], [x + s * 0.15 + c * 0.03, y - c * 0.15 + s * 0.03]) }) },
  fishbone: p => { strokes(p, BONE, 0.06); each(8, (x, y, t) => { const s = Math.sin(t), c = Math.cos(t); p.tube(BONE, 0.03, [x + c * 0.05 - s * 0.13, y + s * 0.05 + c * 0.13], [x, y], [x + c * 0.05 + s * 0.13, y + s * 0.05 - c * 0.13]) }); p.poly(BONE, [[-0.02, -0.08], [0.1, -0.3], [0.24, -0.08], [0.1, 0.02]]); p.oval(INK, 0.12, -0.13, 0.03) },
  welded: p => { strokes(p, '#ffb03a', 0.29, false); strokes(p, '#9aa0b8', 0.23); each(5, (x, y) => p.oval('#d8dcec', x, y, 0.035)) },
  chain: p => { each(7, (x, y, t, i) => p.oval(null, x, y, 0.1, i % 2 ? 0.035 : 0.06, t, 0.075)); each(7, (x, y, t, i) => { p.c.strokeStyle = '#c8cce0'; p.c.lineWidth = 0.035; oval(p.c, x, y, 0.1, i % 2 ? 0.035 : 0.06, t); p.c.stroke() }); p.box('#ff8a2a', 0.6, 0.98, 0.22, 0.2, 0.03) },
  tape: p => { for (const [i, s] of E.entries()) { const [a, b] = s, t = Math.atan2(b[1] - a[1], b[0] - a[0]), l = Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.2; p.c.save(); p.c.translate(...a); p.c.rotate(t); p.box(i % 2 ? '#b8bccb' : '#a4a9bc', -0.1, -0.12, l, 0.24); for (let k = 0; k < 5; k++) p.line('#8a8fa4', 0.012, [k * l / 5, -0.1], [k * l / 5 + 0.03, 0.1]); p.c.restore() } },
  jaw: p => { strokes(p, '#d84a6a', 0.22); each(8, (x, y, t) => { const s = Math.sin(t), c = Math.cos(t); for (const k of [-1, 1]) p.poly(BONE, [[x - c * 0.05 - s * 0.12 * k, y - s * 0.05 + c * 0.12 * k], [x + c * 0.05 - s * 0.12 * k, y + s * 0.05 + c * 0.12 * k], [x, y + 0]], 0.015) }) },
  inkhand: p => { each(5, (x, y, t, i) => { p.c.save(); p.c.translate(x, y); p.c.rotate(t + 1.2 + i * 0.7); p.oval('#0e5a8a', 0, 0.02, 0.08, 0.09, 0, 0); for (let k = -2; k < 3; k++) p.line('#0e5a8a', 0.038, [k * 0.034, 0], [k * 0.062, -0.17 + Math.abs(k) * 0.02]); p.c.restore() }); p.line('#0e5a8a', 0.03, [0.6, 1.05], [0.61, 1.4]) },
  pipes: p => { strokes(p, '#4fa0a8', 0.17); each(4, (x, y, t) => { p.c.save(); p.c.translate(x, y); p.c.rotate(t); p.box('#7fc8cc', -0.03, -0.125, 0.06, 0.25); p.c.restore() }); p.drip(SLIME, 0.52, 1.1, 0.24, 0.34, 5) },
  eel: p => { const body = (s: readonly [Point, Point], color: string, w: number) => p.line(color, w, ...Array.from({ length: 13 }, (_, i) => { const [x, y] = along(s, i / 12), v = Math.sin(i * 1.05) * 0.055, up = s === E[0]; return [x + (up ? v : 0), y + (up ? 0 : v)] as Point })); for (const s of E) body(s, INK, 0.2); for (const s of E) body(s, '#3fae8a', 0.14); for (const s of E) body(s, '#d8ff6a', 0.03); for (const [x, y] of [[0.68, -0.03], [0.58, 0.46], [0.72, 1.02]] as const) { p.oval('#3fae8a', x, y, 0.11, 0.085); p.oval('#ffffff', x + 0.03, y - 0.03, 0.034); p.oval(INK, x + 0.04, y - 0.03, 0.012, 0.012, 0, 0) } },
  wet: p => { strokes(p, '#7ff0f0', 0.18); each(6, (x, y, _, i) => { if (i % 2) p.line('#7ff0f0', 0.03, [x, y], [x, y + 0.2 + (i % 5) * 0.05]); p.oval('#ffffff', x - 0.03, y - 0.04, 0.03, 0.016, 0, 0) }) },
  lipstick: p => { strokes(p, '#e0103f', 0.17, false); each(9, (x, y, t) => p.line('#ff5a7a', 0.02, [x - Math.cos(t) * 0.05, y - Math.sin(t) * 0.05 - 0.03], [x + Math.cos(t) * 0.05, y + Math.sin(t) * 0.05 - 0.03])); lips(p, 0.86, 0.6, 0.17, '#e0103f') },
  bulbs: p => { strokes(p, '#5a1430', 0.25); each(6, (x, y, _, i) => { const on = i % 5 !== 3; if (on) p.oval('#ffd23f66', x, y, 0.1, 0.1, 0, 0); p.oval(on ? '#fff6b0' : '#4a3a4a', x, y, 0.055) }) },
  burnt: p => { strokes(p, '#ff7a1f', 0.27, false); strokes(p, '#2a1210', 0.19, false); each(6, (x, y, _, i) => p.oval(i % 2 ? '#ffb03a' : '#2a1210', x + (i % 3 - 1) * 0.08, y + 0.09, 0.03, 0.03, 0, 0)) },
  fishnet: p => { strokes(p, '#ff5fb0', 0.25); each(8, (x, y, t) => { for (const k of [0.8, -0.8]) p.line(INK, 0.018, [x - Math.cos(t + k) * 0.13, y - Math.sin(t + k) * 0.13], [x + Math.cos(t + k) * 0.13, y + Math.sin(t + k) * 0.13]) }) },
  pins: p => { each(5, (x, y, t, i) => { p.c.save(); p.c.translate(x, y); p.c.rotate(t + (i % 2 ? 0.25 : -0.25)); p.tube('#e8ecf8', 0.028, [-0.12, 0.045], [0.12, 0.045]); p.tube('#e8ecf8', 0.028, [0.1, -0.04], [-0.12, -0.04]); p.oval('#ff4fd0', 0.13, 0, 0.055, 0.07); p.oval('#e8ecf8', -0.13, 0, 0.045, 0.05); p.c.restore() }) },
  yarn: p => { strokes(p, '#ff7ac0', 0.26); each(10, (x, y, t, i) => { const s = Math.sin(t), c = Math.cos(t); p.line(i % 4 < 2 ? '#ffe04a' : '#5fe0e6', 0.035, [x - c * 0.05 - s * 0.11, y - s * 0.05 + c * 0.11], [x + c * 0.02, y + s * 0.02], [x - c * 0.05 + s * 0.11, y - s * 0.05 - c * 0.11]) }); p.tube('#ff7ac0', 0.03, [0.7, 1.02], [0.86, 1.14], [0.8, 1.3], [0.95, 1.42]) },
  neon: p => { strokes(p, '#ff2fd044', 0.34, false); strokes(p, '#ff2fd0', 0.13, false); strokes(p, '#ffe6ff', 0.045, false); p.line(INK, 0.03, [0.06, 1], [-0.1, 1.25]) },
  tattoo: p => { strokes(p, '#26408a', 0.15, false); strokes(p, '#e8dcf6', 0.05, false); heart(p, 0.86, 0.5, 0.16, '#e02a5a'); p.poly('#ffe04a', [[0.68, 0.46], [1.06, 0.46], [1.02, 0.56], [0.72, 0.56]]) },
  invoice: p => { for (const [i, s] of E.entries()) { const t = Math.atan2(s[1][1] - s[0][1], s[1][0] - s[0][0]), n = i ? 2 : 3; for (let k = 0; k < n; k++) { const [x, y] = along(s, (k + 0.5) / n); p.c.save(); p.c.translate(x, y); p.c.rotate(t + (k % 2 ? 0.1 : -0.12)); p.box('#fffdf0', -0.19, -0.13, 0.38, 0.26); for (let l = 0; l < 3; l++) p.line('#8a8a9a', 0.014, [-0.15, -0.07 + l * 0.055], [0.1, -0.07 + l * 0.055]); p.c.restore() } } p.c.save(); p.c.translate(0.42, 0.72); p.c.rotate(-0.3); p.box(null, -0.24, -0.1, 0.48, 0.2, 0, 0); p.c.fillStyle = '#d0102f'; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.font = `900 0.24px ${DISPLAY}`; p.c.fillText('LEASED', 0, 0); p.c.restore() },
  candles: p => { strokes(p, '#c0203a', 0.17); each(5, (x, y, _, i) => { p.oval('#ffd23f', x, y - 0.17 - (i % 2) * 0.02, 0.035, 0.07, 0, 0.012); p.line('#e8405a', 0.03, [x + 0.04, y + 0.06], [x + 0.04, y + 0.19]) }) },
  hooks: p => { strokes(p, '#c9cde0', 0.08); for (const [x, y] of [[0.68, -0.03], [0.58, 0.46], [0.72, 1.02]] as const) { p.c.beginPath(); p.c.arc(x, y + 0.1, 0.1, -Math.PI / 2, Math.PI * 0.8); p.c.strokeStyle = INK; p.c.lineWidth = 0.11; p.c.stroke(); p.c.strokeStyle = '#c9cde0'; p.c.lineWidth = 0.055; p.c.stroke() } p.blob('#c8283a', [[0.5, 0.62], [0.72, 0.6], [0.74, 0.86], [0.62, 0.95], [0.5, 0.84]]) },
  goldleaf: p => { strokes(p, '#a8741a', 0.25); strokes(p, '#ffd86a', 0.17, false); strokes(p, '#fff6c8', 0.04, false); each(3, (x, y, _, i) => { if (i % 3 === 1) star(p.c, x + 0.05, y - 0.05, 0.08, '#ffffff') }) },
}
function lips(p: Pen, x: number, y: number, r: number, color: string) { p.blob(color, [[x - r * 1.5, y], [x - r * 0.6, y - r * 0.8], [x, y - r * 0.4], [x + r * 0.6, y - r * 0.8], [x + r * 1.5, y], [x, y + r * 1.1]], 0); p.line('#7a0420', r * 0.14, [x - r * 0.9, y - r * 0.05], [x, y + r * 0.06], [x + r * 0.9, y - r * 0.05]) }
function heart(p: Pen, x: number, y: number, r: number, color: string) { p.c.beginPath(); p.c.moveTo(x, y + r); p.c.bezierCurveTo(x - r * 1.7, y - r * 0.2, x - r * 0.8, y - r * 1.3, x, y - r * 0.45); p.c.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.7, y - r * 0.2, x, y + r); p.c.closePath(); p.c.fillStyle = color; p.c.fill(); p.c.strokeStyle = INK; p.c.lineWidth = p.w; p.c.stroke() }

/** Signs, bills and all: one sheet. */
export const PAPERS = 2048
export const civicCell = (sign: number): Cell => [sign % 4 * 512, Math.floor(sign / 4) * 128, 512, 128]
export const billCell = (bill: number): Cell => [bill % 8 * 256, 768 + Math.floor(bill / 8) * 384, 256, 384]
export function paintPapers(c: Ctx) {
  CIVIC.forEach(({ line, mark, reply }, i) => {
    const [x, y, w, h] = civicCell(i)
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip()
    // Enamel, once: the council's own green, its own capitals, and its pair of shears.
    c.fillStyle = '#d9ead0'; c.fillRect(0, 0, w, h); c.fillStyle = '#2f6a58'; c.fillRect(0, h * 0.7, w, h * 0.3)
    c.strokeStyle = '#2f6a58'; c.lineWidth = 7; c.strokeRect(5, 5, w - 10, h - 10)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#2f6a58'; fit(c, 'SLIM', w * 0.27, h * 0.375, w * 0.32, h * 0.6); fit(c, 'CITY', w * 0.76, h * 0.375, w * 0.32, h * 0.6)
    c.fillStyle = '#e8f6dc'; if (reply) fit(c, line, w * 0.27, h * 0.845, w * 0.48, h * 0.16, 700, BODY); else fit(c, line, w / 2, h * 0.845, w * 0.9, h * 0.17, 700, BODY)
    wear(c, w, h, i + 5)
    const p = new Pen(c, w * 0.478, h * 0.1, h * 0.56, 0.06 * (i % 3 - 1), 0.04); MARKS[mark](p); p.end()
    if (reply) { c.save(); c.translate(w * 0.755, h * 0.83); c.rotate(-0.04); c.lineJoin = 'round'; c.font = `900 ${h * 0.24}px ${DISPLAY}`; c.strokeStyle = INK; c.lineWidth = 6; const wide = Math.min(w * 0.45, c.measureText(reply).width); c.strokeText(reply, 0, 0, wide); c.fillStyle = ['#ff3fa8', '#d5ff22', '#ffffff', '#ffd23f'][i % 4]!; c.fillText(reply, 0, 0, wide); c.restore() }
    if (i % 3 === 0) { const d = new Pen(c, 0, 0, h, 0, 0.025); d.drip(SLIME, 0.1 + i % 5 * 0.5, 0, 0.9, 0.34, i + 2); d.end() }
    c.strokeStyle = INK; c.lineWidth = 4; c.strokeRect(1, 1, w - 2, h - 2)
    c.restore()
  })
  BILLS.forEach((bill, i) => { const [x, y, w, h] = billCell(i); c.save(); c.translate(x, y); drawBill(c, w, h, bill, i); c.restore() })
}
const ART: Record<BillArt, (p: Pen, a: string, b: string, d: string) => void> = {
  letter: p => MARKS.spray(p),
  star: (p, _a, b, d) => { burst(p.c, 0.5, 0.95, 1.1, 18, d + '88'); p.poly('#ffffff', [[0.18, 0.75], [0.82, 0.75], [0.76, 0.84], [0.24, 0.84]]); for (const [x, h] of [[0.26, 0.22], [0.38, 0.38], [0.5, 0.56], [0.62, 0.42], [0.74, 0.26]] as const) p.poly(x === 0.5 ? d : '#ffffff', [[x - 0.05, 0.75], [x - 0.04, 0.75 - h], [x, 0.68 - h], [x + 0.04, 0.75 - h], [x + 0.05, 0.75]]); p.blob(b, [[0.05, 0.98], [0.25, 0.9], [0.5, 0.97], [0.75, 0.9], [0.97, 0.98], [0.7, 1.05], [0.3, 1.05]]) },
  cannon: (p, _a, b) => { burst(p.c, 0.74, 0.28, 0.42, 14, b); p.poly('#3a2a5a', [[0.06, 0.72], [0.52, 0.34], [0.68, 0.52], [0.24, 0.92]]); p.oval('#8a4a2a', 0.26, 0.86, 0.14); p.tube('#5fe0e6', 0.05, [0.72, 0.36], [0.86, 0.2]); p.tube('#5fe0e6', 0.05, [0.76, 0.4], [0.94, 0.3]); p.oval('#ffffff', 0.9, 0.14, 0.05, 0.03); p.oval('#ffffff', 0.98, 0.25, 0.05, 0.03) },
  wing: (p, _a, b, d) => { for (const k of [-1, 1]) for (const [y, l] of [[0.3, 0.48], [0.44, 0.4], [0.57, 0.28]] as const) p.poly(k > 0 ? b : d, [[0.5, 0.52], [0.5 + k * l, y - 0.16], [0.5 + k * l * 0.86, y + 0.02]]); p.box('#170f1e', 0.36, 0.58, 0.28, 0.3, 0.03); p.oval('#8a8aa0', 0.5, 0.74, 0.1); p.oval('#c89a70', 0.5, 0.38, 0.12, 0.14); for (let i = 0; i < 5; i++) p.poly('#ff3fd0', [[0.4 + i * 0.05, 0.29], [0.38 + i * 0.06, 0.1], [0.45 + i * 0.05, 0.27]]); p.line('#ffffff', 0.02, [0.44, 0.38], [0.48, 0.39]).line('#ffffff', 0.02, [0.52, 0.39], [0.56, 0.38]); p.line(INK, 0.03, [0.44, 0.46], [0.56, 0.45]) },
  lizard: p => { p.blob('#4fae6a', [[0.12, 0.62], [0.2, 0.34], [0.5, 0.24], [0.82, 0.36], [0.98, 0.5], [0.94, 0.64], [0.6, 0.72], [0.3, 0.84]]); p.eye(0.52, 0.36, 0.08, '#ffb03a', [0.2, 0]); p.box('#b8bccb', 0.5, 0.56, 0.46, 0.16, 0.03); for (let i = 0; i < 6; i++) p.poly('#e8ecf8', [[0.53 + i * 0.07, 0.56], [0.6 + i * 0.07, 0.56], [0.565 + i * 0.07, 0.48]], 0.015); for (let i = 0; i < 5; i++) p.poly('#ff8a2a', [[0.16 + i * 0.07, 0.42 - i * 0.03], [0.17 + i * 0.07, 0.26 - i * 0.03], [0.24 + i * 0.07, 0.38 - i * 0.025]]) },
  cleaver: (p, _a, b) => { p.box('#d8dcec', 0.2, 0.16, 0.5, 0.36, 0.03); p.oval('#5a1420', 0.62, 0.24, 0.035); p.box('#7a3a1a', 0.7, 0.28, 0.28, 0.1, 0.03); p.box('#fffdf0', 0.24, 0.56, 0.46, 0.4, 0.02); p.box('#c02a3a', 0.24, 0.56, 0.46, 0.1, 0.02); p.c.fillStyle = '#170f1e'; p.c.font = `900 0.26px ${DISPLAY}`; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.fillText('TUE', 0.47, 0.82); p.line(b, 0.05, [0.2, 0.52], [0.7, 0.52]) },
  bee: (p, a, b) => { const roll = lots(7); p.poly('#c89a5a', [[0.24, 0.4], [0.76, 0.4], [0.86, 0.98], [0.14, 0.98]]); p.poly('#a87a3a', [[0.24, 0.4], [0.36, 0.28], [0.64, 0.28], [0.76, 0.4]]); for (let i = 0; i < 7; i++) { const x = 0.08 + roll() * 0.84, y = 0.04 + roll() * 0.34, r = 0.06; p.oval('#ffffffcc', x - 0.03, y - 0.05, 0.045, 0.03, -0.5, 0.012); p.oval(a === '#ffc83a' ? '#ffe04a' : a, x, y, r, r * 0.7); p.line(b, 0.025, [x, y - 0.04], [x, y + 0.04]); p.line(INK, 0.016, [x - 0.05, y - 0.05], [x - 0.02, y - 0.02]) } p.eye(0.4, 0.62, 0.08, '#ff5a2a', [0, 0.1], 0.6, '#c89a5a'); p.eye(0.6, 0.62, 0.08, '#ff5a2a', [0, 0.1], 0.6, '#c89a5a') },
  ear: (p, _a, b) => { p.oval('#4a5a70', 0.5, 0.56, 0.46, 0.4); for (let i = 0; i < 5; i++) p.line(INK, 0.04, [0.2 + i * 0.15, 0.24], [0.2 + i * 0.15, 0.9]); p.blob('#d8909a', [[0.38, 0.9], [0.3, 0.5], [0.36, 0.18], [0.62, 0.14], [0.78, 0.4], [0.64, 0.62], [0.58, 0.9]]); p.c.beginPath(); p.c.arc(0.54, 0.42, 0.14, -2.6, 1.4); p.c.strokeStyle = '#8a3a4a'; p.c.lineWidth = 0.045; p.c.stroke(); p.oval('#8a3a4a', 0.5, 0.6, 0.05, 0.07, 0, 0); for (const k of [0.1, 0.2]) { p.c.beginPath(); p.c.arc(0.9, 0.3, k, 2.2, 4); p.c.strokeStyle = b; p.c.lineWidth = 0.03; p.c.stroke() } },
  lungs: p => { p.tube('#f6d8c8', 0.1, [0.5, 0.02], [0.5, 0.32]); for (const k of [-1, 1]) { p.blob('#e8607c', [[0.5 + k * 0.06, 0.3], [0.5 + k * 0.26, 0.2], [0.5 + k * 0.46, 0.56], [0.5 + k * 0.42, 0.92], [0.5 + k * 0.12, 0.86]]); p.line('#8a1a3a', 0.025, [0.5 + k * 0.05, 0.34], [0.5 + k * 0.24, 0.5], [0.5 + k * 0.32, 0.74]).line('#8a1a3a', 0.02, [0.5 + k * 0.24, 0.5], [0.5 + k * 0.34, 0.5]) } p.box('#fffdf0', 0.56, 0.6, 0.3, 0.2, 0.02); p.c.fillStyle = INK; p.c.font = `900 0.13px ${DISPLAY}`; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.fillText('€$¥', 0.71, 0.705) },
  cat: p => { p.poly('#d8884a', [[0.2, 0.42], [0.16, 0.06], [0.42, 0.24]]); p.poly('#4a3a3a', [[0.8, 0.42], [0.9, 0.14], [0.78, 0.2], [0.74, 0.1], [0.58, 0.24]]); p.blob('#f0d8b0', [[0.14, 0.5], [0.3, 0.2], [0.7, 0.2], [0.86, 0.5], [0.72, 0.86], [0.28, 0.86]]); p.blob('#d8884a', [[0.16, 0.5], [0.28, 0.24], [0.48, 0.24], [0.46, 0.5], [0.26, 0.62]], 0); p.eye(0.34, 0.46, 0.11, SLIME, [0.1, 0]); p.line(INK, 0.04, [0.58, 0.38], [0.74, 0.54]).line(INK, 0.04, [0.74, 0.38], [0.58, 0.54]); p.poly('#c02a3a', [[0.46, 0.58], [0.54, 0.58], [0.5, 0.64]]); p.line(INK, 0.03, [0.34, 0.74], [0.42, 0.68], [0.5, 0.72], [0.58, 0.68], [0.68, 0.72]); for (let i = 0; i < 4; i++) p.line(INK, 0.02, [0.62 + i * 0.05, 0.24 + i * 0.03], [0.66 + i * 0.05, 0.32 + i * 0.03]) },
  slug: p => { p.blob('#a8d83a', [[0.02, 0.9], [0.1, 0.66], [0.4, 0.5], [0.62, 0.22], [0.82, 0.3], [0.86, 0.6], [0.98, 0.92], [0.5, 0.98]]); for (const [x, y] of [[0.66, 0.06], [0.84, 0.08]] as const) { p.tube('#a8d83a', 0.04, [0.73, 0.28], [x, y]); p.eye(x, y, 0.06, '#ff8a2a') } p.line(INK, 0.035, [0.64, 0.44], [0.74, 0.5], [0.84, 0.42]); p.box('#170f1e', 0.6, 0.0 + 0.17, 0.0, 0.0); p.poly('#ff3fa8', [[0.66, 0.58], [0.78, 0.64], [0.9, 0.56], [0.9, 0.7], [0.78, 0.64], [0.66, 0.72]]); p.box('#fffdf0', 0.2, 0.62, 0.28, 0.17, 0.01); p.c.fillStyle = '#c02a3a'; p.c.font = `900 0.12px ${DISPLAY}`; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.fillText('DEBT', 0.34, 0.71) },
  bus: (p, _a, b, d) => { p.box('#6a4ad0', 0.04, 0.26, 0.92, 0.5, 0.08); for (let i = 0; i < 4; i++) p.box(i === 2 ? INK : b, 0.1 + i * 0.21, 0.34, 0.16, 0.18, 0.02); p.eye(0.39, 0.43, 0.05, '#ff3b5c'); for (const x of [0.24, 0.76]) { p.oval(INK, x, 0.78, 0.1); p.oval(d, x, 0.78, 0.04) } p.box(INK, 0.3, 0.12, 0.4, 0.14, 0.02); p.c.fillStyle = b; p.c.font = `900 0.12px ${DISPLAY}`; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.fillText('Nº —', 0.5, 0.195); for (let i = 0; i < 5; i++) p.poly(BONE, [[0.08 + i * 0.05, 0.62], [0.13 + i * 0.05, 0.62], [0.105 + i * 0.05, 0.7]], 0.014) },
  tower: (p, _a, b, d) => { for (const k of [-1, 1]) { p.box(k > 0 ? '#7a9ad8' : '#5fb0c0', 0.5 + (k > 0 ? 0.12 : -0.38), 0.12, 0.26, 0.84); for (let i = 0; i < 12; i++) p.box((i * 5) % 3 ? b : INK, 0.5 + (k > 0 ? 0.15 : -0.35) + i % 2 * 0.11, 0.18 + Math.floor(i / 2) * 0.125, 0.08, 0.08, 0, 0.01) } p.tube('#d84a70', 0.05, [0.38, 0.34], [0.5, 0.42], [0.62, 0.3]); p.tube('#d84a70', 0.06, [0.38, 0.72], [0.5, 0.62], [0.62, 0.76]); heart(p, 0.5, 0.54, 0.14, d) },
  mouth: p => { p.blob('#e0204a', [[0.0, 0.42], [0.28, 0.22], [0.5, 0.32], [0.72, 0.22], [1.0, 0.42], [0.8, 0.84], [0.5, 0.94], [0.2, 0.84]]); p.blob(INK, [[0.12, 0.46], [0.5, 0.4], [0.88, 0.46], [0.72, 0.74], [0.5, 0.8], [0.28, 0.74]]); for (let i = 0; i < 7; i++) p.box(i === 4 ? '#ffc83a' : BONE, 0.19 + i * 0.09, 0.43 + Math.abs(i - 3) * 0.006, 0.08, 0.15, 0.02, 0.016); p.box('#5fe0e6', 0.02, 0.36, 0.06, 0.12, 0.02); p.box('#5fe0e6', 0.92, 0.36, 0.06, 0.12, 0.02); p.line('#5fe0e6', 0.02, [0.05, 0.36], [0.0, 0.06]).line('#5fe0e6', 0.02, [0.95, 0.36], [1.0, 0.06]) },
  tooth: p => { p.blob('#fff6e0', [[0.2, 0.3], [0.34, 0.14], [0.5, 0.22], [0.66, 0.14], [0.8, 0.3], [0.76, 0.62], [0.66, 0.96], [0.56, 0.68], [0.44, 0.68], [0.34, 0.96], [0.24, 0.62]]); p.eye(0.38, 0.42, 0.075, '#6a7af0', [0, -0.3]); p.eye(0.62, 0.42, 0.075, '#6a7af0', [0, -0.3]); p.oval(INK, 0.5, 0.58, 0.05, 0.065); p.oval('#ffe9a0', 0.9, 0.1, 0.09); p.tube('#c8cce0', 0.03, [0.06, 0.94], [0.2, 0.6]); p.tube('#c8cce0', 0.03, [0.2, 0.6], [0.26, 0.62]) },
  halo: (p, _a, b) => { for (const [x, y, r, t] of [[0.5, 0.24, 0.32, 0.1], [0.36, 0.48, 0.26, -0.25], [0.66, 0.56, 0.24, 0.3]] as const) { p.c.save(); p.c.translate(x, y); p.c.rotate(t); p.c.strokeStyle = INK; p.c.lineWidth = 0.13; oval(p.c, 0, 0, r, r * 0.34); p.c.stroke(); p.c.strokeStyle = '#ffd23f'; p.c.lineWidth = 0.075; p.c.stroke(); p.c.restore() } p.blob('#8a8494', [[0.26, 0.98], [0.3, 0.74], [0.5, 0.66], [0.7, 0.74], [0.74, 0.98]]); p.blob(INK, [[0.28, 0.82], [0.42, 0.76], [0.5, 0.82], [0.58, 0.76], [0.72, 0.82], [0.58, 0.9], [0.42, 0.9]], 0); p.oval('#ffffff', 0.4, 0.83, 0.03); p.oval('#ffffff', 0.6, 0.83, 0.03); for (const k of [-1, 1]) p.poly('#8a8494', [[0.5 + k * 0.12, 0.74], [0.5 + k * 0.2, 0.62], [0.5 + k * 0.24, 0.78]]); p.line(b, 0.02, [0.5, 0.9], [0.5, 0.94]) },
  heart: p => { heart(p, 0.5, 0.56, 0.34, '#d8284a'); p.tube('#d8284a', 0.09, [0.44, 0.3], [0.36, 0.08]); p.tube('#5a7ad8', 0.08, [0.58, 0.3], [0.7, 0.1]); p.line('#8a0a2a', 0.03, [0.34, 0.44], [0.46, 0.56], [0.44, 0.74]); for (const [x, y] of [[0.08, 0.3], [0.92, 0.36], [0.12, 0.8], [0.9, 0.78]] as const) p.line(INK, 0.03, [x - 0.04, y - 0.02], [x + 0.04, y + 0.02]) },
  form: (p, _a, b, d) => { p.c.save(); p.c.translate(0.5, 0.5); p.c.rotate(-0.08); p.box('#fffdf0', -0.36, -0.46, 0.72, 0.92); p.c.fillStyle = b; p.c.font = `900 0.17px ${DISPLAY}`; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.fillText('FORM 88', 0, -0.33); for (const [i, t] of ['HA', 'HA HA', 'HEE', 'OTHER'].entries()) { p.box(i === 3 ? d : null, -0.28, -0.18 + i * 0.13, 0.08, 0.08, 0, 0.02); p.c.textAlign = 'left'; p.c.font = `700 0.095px ${BODY}`; p.c.fillStyle = INK; p.c.fillText(t, -0.15, -0.13 + i * 0.13) } p.c.restore(); p.c.save(); p.c.translate(0.68, 0.74); p.c.rotate(-0.35); p.box(null, -0.26, -0.09, 0.52, 0.18, 0.02, 0.0); p.c.strokeStyle = d; p.c.lineWidth = 0.03; p.c.strokeRect(-0.26, -0.09, 0.52, 0.18); p.c.fillStyle = d; p.c.textAlign = 'center'; p.c.font = `900 0.15px ${DISPLAY}`; p.c.fillText('DENIED', 0, 0.01); p.c.restore() },
  eye: p => { p.blob('#7a9a1a', [[-0.02, 0.5], [0.24, 0.16], [0.5, 0.1], [0.76, 0.16], [1.02, 0.5], [0.76, 0.86], [0.5, 0.92], [0.24, 0.86]]); p.eye(0.5, 0.5, 0.36, '#ff3b5c'); for (const [x, y] of [[0.2, 0.4], [0.22, 0.62], [0.8, 0.4], [0.78, 0.6]] as const) p.line('#d02a4a', 0.018, [x, y], [x + (0.5 - x) * 0.3, y + 0.02], [x + (0.5 - x) * 0.42, y - 0.03]) },
  hand: p => { p.blob('#ffd0b0', [[0.3, 0.96], [0.26, 0.6], [0.36, 0.48], [0.68, 0.48], [0.76, 0.62], [0.7, 0.96]]); for (const [x, y] of [[0.32, 0.16], [0.44, 0.06], [0.57, 0.08], [0.69, 0.18]] as const) p.tube('#ffd0b0', 0.09, [x + 0.02, 0.56], [x, y]); p.tube('#ffd0b0', 0.1, [0.3, 0.74], [0.1, 0.48]); p.box('#ff5fb0', 0.26, 0.82, 0.48, 0.07, 0.02); for (let i = 0; i < 6; i++) p.line(INK, 0.02, [0.3 + i * 0.08, 0.79], [0.3 + i * 0.08, 0.92]); p.eye(0.51, 0.64, 0.09, SLIME) },
}
function drawBill(c: Ctx, w: number, h: number, { head, body, foot, art, colors: [a, b, d] }: Bill, seed: number) {
  c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.fillStyle = a; c.fillRect(0, 0, w, h)
  c.fillStyle = b + '22'; for (let y = 0; y < 26; y++) for (let x = 0; x < 18; x++) { oval(c, (x + y % 2 / 2) * w / 17, y * h / 25, 1 + 4 * y / 26); c.fill() }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = b
  const lines = halves(head, 9), size = lines.length > 1 ? h * 0.105 : h * 0.17
  if (art === 'letter') { const p = new Pen(c, w * 0.26, h * 0.12, h * 0.5, 0.05, 0.03); strokes(p, b, 0.2, false); p.end() } else {
    lines.forEach((line, i) => fit(c, line, w / 2, h * 0.03 + size * (i + 0.55), w * 0.92, size))
    const p = new Pen(c, w * 0.12, h * (lines.length > 1 ? 0.27 : 0.235), w * 0.76, 0, 0.03); ART[art](p, a, b, d); p.end()
  }
  c.fillStyle = b; c.fillRect(0, h * 0.775, w, h * 0.225); c.fillStyle = a
  const say = halves(body, 14); say.forEach((line, i) => fit(c, line, w / 2, h * (say.length > 1 ? 0.817 : 0.845) + i * h * 0.064, w * 0.9, h * 0.066))
  c.fillStyle = d === b ? a : d; fit(c, foot, w / 2, h * 0.955, w * 0.8, h * 0.036, 700, BODY)
  // Paste, creases, a corner somebody took.
  wear(c, w, h, seed + 40, 1.4); const roll = lots(seed + 9)
  c.fillStyle = '#0000001c'; for (const k of [0.34, 0.67]) c.fillRect(0, h * k, w, 2); c.fillRect(w * 0.5, 0, 2, h)
  c.strokeStyle = INK; c.lineWidth = 6; c.strokeRect(2, 2, w - 4, h - 4)
  const cx = roll() < 0.5 ? 0 : w, s = cx ? -1 : 1, r = 26 + roll() * 40; shape(c, [[cx, h], [cx + s * r, h], [cx + s * r * 0.6, h - r * 0.4], [cx + s * r * 0.4, h - r], [cx, h - r * 1.3]]); c.fillStyle = '#e8dcc8'; c.fill(); c.stroke()
}

// --- shops ----------------------------------------------------------------
const SIGN: Record<Turf, readonly [string, string][]> = {
  chimera: [['#2ac8c0', '#1d1236'], ['#ff5fb0', '#fff6e0'], ['#2a1a5a', '#4ff0e0'], ['#fff0d8', '#d02a80']],
  foundry: [['#3a2a2a', '#ffb03a'], ['#ff8a2a', '#2a1210'], ['#c9bba0', '#7a2a14'], ['#5a2a1e', '#ffe0a0']],
  undertow: [['#103a5a', '#5fe0e6'], ['#0c2a3a', '#d8ff6a'], ['#5fc8d0', '#0c2036'], ['#e0f4ec', '#1a5a7a']],
  redline: [['#d0143f', '#fff0c0'], ['#ffd23f', '#a00a3a'], ['#2a0a1e', '#ff4f8a'], ['#ff4f6a', '#2a0a1e']],
  needles: [['#2a103a', '#ff4fd0'], ['#c04fe0', '#1a0a2a'], ['#1a0a1e', '#d5ff22'], ['#ff7ad0', '#3a0a4a']],
  crown: [['#5a1420', '#ffd86a'], ['#ffd86a', '#5a1420'], ['#f0e0b8', '#7a1a2a'], ['#2a1210', '#ffc04a']],
}
/** Each crew's own mark, in a unit square. */
const CREST: Record<Turf, (p: Pen, ink: string, back: string) => void> = {
  chimera: (p, ink, back) => { p.poly(ink, [[0.08, 0.95], [0.06, 0.1], [0.34, 0.34], [0.66, 0.34], [0.84, 0.2], [0.82, 0.3], [0.94, 0.12], [0.92, 0.95]], 0); p.oval(back, 0.32, 0.6, 0.1, 0.13, 0, 0); p.oval(back, 0.68, 0.6, 0.1, 0.13, 0, 0); p.oval(ink, 0.32, 0.6, 0.03, 0.11, 0, 0); p.line(back, 0.05, [0.6, 0.52], [0.76, 0.68]) },
  foundry: (p, ink, back) => { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; p.line(ink, 0.17, [0.5, 0.5], [0.5 + Math.cos(a) * 0.4, 0.5 + Math.sin(a) * 0.4]) } p.oval(ink, 0.5, 0.5, 0.34, 0.34, 0, 0); p.oval(back, 0.5, 0.5, 0.2, 0.2, 0, 0); for (let i = 0; i < 4; i++) p.poly(ink, [[0.34 + i * 0.08, 0.36], [0.42 + i * 0.08, 0.36], [0.38 + i * 0.08, 0.5]], 0) },
  undertow: (p, ink, back) => { p.blob(ink, [[0, 0.5], [0.25, 0.16], [0.75, 0.16], [1, 0.5], [0.75, 0.84], [0.25, 0.84]], 0); p.oval(back, 0.5, 0.5, 0.2, 0.2, 0, 0); p.oval(ink, 0.5, 0.5, 0.06, 0.16, 0, 0) },
  redline: (p, ink) => { p.oval(ink, 0.44, 0.62, 0.34, 0.34, 0, 0); p.line(ink, 0.12, [0.62, 0.34], [0.74, 0.22]); p.line(ink, 0.05, [0.74, 0.2], [0.84, 0.06], [0.96, 0.14]); star(p.c, 0.95, 0.12, 0.15, ink) },
  needles: (p, ink) => { p.line(ink, 0.08, [0.2, 0.86], [0.78, 0.28]); p.line(ink, 0.08, [0.84, 0.44], [0.32, 0.96]); p.oval(null, 0.84, 0.2, 0.12, 0.12, 0, 0); p.c.strokeStyle = ink; p.c.lineWidth = 0.09; oval(p.c, 0.84, 0.28, 0.11); p.c.stroke(); for (const k of [0, 1]) p.poly(ink, [[0.4 - k * 0.12, 0.46 + k * 0.1], [0.02, 0.12 + k * 0.26], [0.2, 0.52 + k * 0.1]], 0) },
  crown: (p, ink, back) => { p.poly(ink, [[0.08, 0.86], [0.02, 0.26], [0.28, 0.52], [0.5, 0.08], [0.72, 0.52], [0.98, 0.26], [0.92, 0.86]], 0); p.blob(back, [[0.36, 0.64], [0.5, 0.56], [0.64, 0.64], [0.6, 0.78], [0.4, 0.78]], 0) },
}
export const SHEET = 2048
/** 48 shop signs above, 16 blade signs along the bottom. */
export const signCell = (shop: number): Cell => [shop % 4 * 512, Math.floor(shop / 4) * 128, 512, 128]
export const bladeCell = (blade: number): Cell => [blade * 128, 1536, 128, 512]
export function paintSigns(c: Ctx) {
  c.textAlign = 'center'; c.textBaseline = 'middle'
  SHOPS.forEach((shop, i) => {
    const [x, y, w, h] = signCell(i), [back, ink] = SIGN[shop.turf][i % 4]!, roll = lots(i + 300)
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip()
    c.fillStyle = back; c.fillRect(0, 0, w, h)
    c.fillStyle = ink + '1c'; for (let k = 0; k < 9; k++) c.fillRect(0, k * 15 + 3, w, 5)
    c.strokeStyle = ink; c.lineWidth = 5; c.beginPath(); c.roundRect(10, 10, w - 20, h - 20, i % 3 ? 4 : 18); c.stroke()
    const p = new Pen(c, 20, 26, 76, (roll() - 0.5) * 0.2, 0); CREST[shop.turf](p, ink, back); p.end()
    // The name in thick letters with their own shadow, one of them loose.
    const at = w / 2 + 44, tall = 70; c.fillStyle = INK; fit(c, shop.name, at + 4, 53, w - 136, tall); c.fillStyle = ink; fit(c, shop.name, at, 48, w - 136, tall)
    c.font = `700 24px ${BODY}`; c.fillText(shop.line, at, 101, w - 136)
    wear(c, w, h, i + 77)
    if (roll() < 0.3) { const d = new Pen(c, 0, 0, h, 0, 0.03); d.drip(SLIME, roll() * 2.6, 0, 0.8 + roll() * 0.8, 0.26 + roll() * 0.2, i); d.end() }
    c.strokeStyle = INK; c.lineWidth = 7; c.strokeRect(2, 2, w - 4, h - 4)
    c.restore()
  })
  BLADES.forEach(({ word, turf }, i) => {
    const [x, y, w, h] = bladeCell(i), [back, ink] = SIGN[turf][(i * 3 + 2) % 4]!
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip()
    c.fillStyle = back; c.fillRect(0, 0, w, h); c.strokeStyle = ink; c.lineWidth = 6; c.strokeRect(11, 11, w - 22, h - 22)
    const letters = [...word], step = (h - 130) / letters.length, size = Math.min(100, step * 0.96)
    letters.forEach((letter, k) => { const y = 108 + step * (k + 0.5); c.fillStyle = INK; fit(c, letter, w / 2 + 4, y + 4, letter === 'I' ? 26 : 82, size); c.fillStyle = ink; fit(c, letter, w / 2, y, letter === 'I' ? 26 : 82, size) })
    const p = new Pen(c, w / 2 - 36, 26, 72, 0, 0); CREST[turf](p, ink, back); p.end()
    wear(c, w, h, i + 140); if (i % 3 === 0) { const d = new Pen(c, 0, 0, w, 0, 0.03); d.drip(SLIME, 0, 0, 1, 0.62, i + 3); d.end() }
    c.strokeStyle = INK; c.lineWidth = 7; c.strokeRect(2, 2, w - 4, h - 4)
    c.restore()
  })
}

/** Thirty shop windows, five to a crew, each about eight metres of street. */
export const FRONTS = { width: 2048, height: 2048 }
export const frontCell = (turf: Turf, art: number): Cell => { const i = TURF_IDS.indexOf(turf) * 5 + art % 5; return [i % 4 * 512, Math.floor(i / 4) * 256, 512, 256] }
type Goods = (p: Pen, i: number) => void
const jar = (p: Pen, x: number, y: number, r: number, liquid: string, inside: () => void) => { p.box(liquid, x - r, y - r * 1.5, r * 2, r * 2.6, r * 0.3); inside(); p.box('#d8dcec', x - r * 0.9, y - r * 1.85, r * 1.8, r * 0.4, r * 0.1); p.line('#ffffffaa', r * 0.16, [x - r * 0.6, y - r * 1.1], [x - r * 0.6, y + r * 0.5]) }
/** Five windows' worth of goods for each crew: every one fills 1.4 by 0.8 from the corner. */
const WINDOW: Record<Turf, readonly Goods[]> = {
  chimera: [
    p => { for (let i = 0; i < 4; i++) jar(p, 0.2 + i * 0.34, 0.52, 0.14, ['#a8e8a0', '#8fe0e6', '#ffb0d0', '#d8ff9a'][i]!, () => i % 2 ? p.eye(0.2 + i * 0.34, 0.52, 0.09, '#ff5fb0') : p.blob('#e08aa0', [[0.12 + i * 0.34, 0.5], [0.2 + i * 0.34, 0.4], [0.28 + i * 0.34, 0.5], [0.22 + i * 0.34, 0.62]])) },
    p => { for (let i = 0; i < 3; i++) { const x = 0.24 + i * 0.46; p.poly('#e8b8a0', [[x - 0.12, 0.16], [x - 0.1, 0.0], [x - 0.02, 0.1], [x + 0.04, 0.1], [x + 0.12, 0.0], [x + 0.12, 0.18]]); p.oval('#e8b8a0', x, 0.24, 0.13, 0.12); p.line(INK, 0.02, [x - 0.07, 0.22], [x - 0.02, 0.23]).line(INK, 0.02, [x + 0.02, 0.23], [x + 0.07, 0.22]); p.poly(['#ff5fb0', '#4ff0e0', '#ffd23f'][i]!, [[x - 0.17, 0.38], [x + 0.17, 0.38], [x + 0.12, 0.8], [x - 0.12, 0.8]]); p.tube('#7a5ad0', 0.05, [x + 0.12, 0.7], [x + 0.24, 0.6], [x + 0.2, 0.44]) } },
    p => { for (let i = 0; i < 7; i++) { const x = 0.05 + i % 4 * 0.34 + (i > 3 ? 0.16 : 0), y = i > 3 ? 0.18 : 0.48; p.box('#c89a5a', x, y, 0.3, 0.3); p.line('#8a5a2a', 0.02, [x + 0.15, y], [x + 0.15, y + 0.3]); if (i % 3 === 0) { p.eye(x + 0.09, y + 0.16, 0.045); p.eye(x + 0.21, y + 0.16, 0.045) } } },
    p => { p.box('#5fd0b0', 0.05, 0.05, 1.3, 0.72, 0.05); for (let i = 0; i < 3; i++) { const x = 0.28 + i * 0.42, y = 0.42 + (i % 2) * 0.1; p.blob(['#ff9f6a', '#c98af0', '#ffd23f'][i]!, [[x - 0.16, y], [x, y - 0.13], [x + 0.14, y], [x + 0.22, y - 0.1], [x + 0.22, y + 0.12], [x, y + 0.12]]); p.eye(x - 0.08, y - 0.02, 0.04) } for (let i = 0; i < 9; i++) p.oval('#ffffff88', 0.12 + i * 0.14, 0.12 + (i * 7 % 5) * 0.1, 0.02) },
    p => { p.box('#d8dcec', 0.06, 0.3, 0.6, 0.12, 0.03); p.tube('#8a90a8', 0.04, [0.36, 0.42], [0.36, 0.78]); p.blob('#f0a0a0', [[0.1, 0.28], [0.3, 0.16], [0.62, 0.22], [0.64, 0.3]]); p.box('#ffffff', 0.78, 0.06, 0.5, 0.42); p.c.fillStyle = '#c02a3a'; p.c.fillRect(0.98, 0.12, 0.1, 0.3); p.c.fillRect(0.88, 0.22, 0.3, 0.1); for (let i = 0; i < 3; i++) p.box(['#5fe0e6', '#ff5fb0', '#d8ff6a'][i]!, 0.8 + i * 0.17, 0.56, 0.12, 0.22, 0.02) },
  ],
  foundry: [
    p => { for (let i = 0; i < 4; i++) { const x = 0.2 + i * 0.34; for (const s of [-1, 1]) { p.box(i % 2 ? '#c8cce0' : '#ffb03a', x - 0.14, 0.4 + (s > 0 ? 0.04 : -0.14), 0.28, 0.1, 0.03); for (let k = 0; k < 4; k++) p.poly(BONE, [[x - 0.12 + k * 0.065, 0.4 + s * 0.04], [x - 0.06 + k * 0.065, 0.4 + s * 0.04], [x - 0.09 + k * 0.065, 0.4 - s * 0.03]], 0.01) } } },
    p => { p.box('#6a4a3a', 0, 0.62, 1.4, 0.16); for (let i = 0; i < 3; i++) { const x = 0.26 + i * 0.44; p.blob('#e0a050', [[x - 0.18, 0.4], [x, 0.24], [x + 0.18, 0.4], [x + 0.17, 0.46], [x - 0.17, 0.46]]); p.box('#7fc04a', x - 0.19, 0.44, 0.38, 0.04); p.box('#8a3a2a', x - 0.18, 0.48, 0.36, 0.06); p.box('#e0a050', x - 0.17, 0.54, 0.34, 0.07, 0.03) } for (let i = 0; i < 6; i++) p.tube('#c85a3a', 0.05, [0.1 + i * 0.24, 0.02], [0.16 + i * 0.24, 0.12], [0.28 + i * 0.24, 0.04]) },
    p => { p.c.fillStyle = '#ff8a2a55'; p.c.fillRect(0, 0, 1.4, 0.8); for (let i = 0; i < 3; i++) { const x = 0.24 + i * 0.46; p.line(INK, 0.02, [x, 0], [x, 0.1]); p.poly('#c02a2a', [[x - 0.12, 0.2], [x - 0.05, 0.1], [x + 0.05, 0.1], [x + 0.12, 0.2]]); p.oval('#ffe6a0', x, 0.22, 0.06); for (let k = 0; k < 3; k++) { p.oval(['#d8f0c0', '#f0e0c0', '#c0e8e0'][k]!, x + (k - 1) * 0.12, 0.64, 0.08, 0.11); if (k === i) p.line(INK, 0.018, [x + (k - 1) * 0.12 - 0.05, 0.62], [x + (k - 1) * 0.12, 0.58], [x + (k - 1) * 0.12 + 0.02, 0.65]) } } p.box('#8a6a3a', 0.02, 0.72, 1.36, 0.07) },
    p => { for (let i = 0; i < 8; i++) { const x = 0.18 + i % 4 * 0.34, y = 0.24 + Math.floor(i / 4) * 0.36; p.oval(['#b8bccb', '#ff8a2a', '#4a90d0', '#d0d0d8'][i % 4]!, x, y, 0.13); p.oval('#5a4a3a', x, y, 0.06) } },
    p => { p.box('#4a3a4a', 0, 0.5, 1.4, 0.28); for (let i = 0; i < 4; i++) { const x = 0.16 + i * 0.36; p.box('#7a5a3a', x - 0.02, 0.62, 0.04, 0.16); p.oval('#c02a2a', x, 0.62, 0.1, 0.03) } for (let i = 0; i < 9; i++) p.box(['#3f8a4a', '#a85a2a', '#5a7ad0'][i % 3]!, 0.08 + i * 0.14, 0.14 + i % 2 * 0.03, 0.08, 0.3, 0.03); p.box('#2a1a1a', 0.02, 0.44, 1.36, 0.05) },
  ],
  undertow: [
    p => { for (let i = 0; i < 8; i++) { const x = 0.18 + i % 4 * 0.34, y = 0.22 + Math.floor(i / 4) * 0.36; p.eye(x - 0.065, y, 0.055, '#3fd0ff', [Math.sin(i) * 0.4, 0]); p.eye(x + 0.065, y, 0.055, '#3fd0ff', [Math.sin(i) * 0.4, 0]); p.c.strokeStyle = INK; p.c.lineWidth = 0.03; oval(p.c, x - 0.065, y, 0.07); p.c.stroke(); oval(p.c, x + 0.065, y, 0.07); p.c.stroke() } },
    p => { p.box('#5a3a2a', 0, 0.36, 1.4, 0.05); p.box('#5a3a2a', 0, 0.74, 1.4, 0.05); for (let i = 0; i < 14; i++) { const x = 0.08 + i % 7 * 0.2, y = i > 6 ? 0.74 : 0.36, color = ['#4a8a3a', '#7a2a4a', '#3a6a8a', '#a8c03a'][i * 5 % 4]!; p.box(color, x - 0.045, y - 0.2, 0.09, 0.2, 0.02); p.box(color, x - 0.018, y - 0.29, 0.036, 0.1); p.box('#f0e6c8', x - 0.04, y - 0.14, 0.08, 0.07, 0, 0.01) } },
    p => { p.line(INK, 0.02, [0, 0.12], [1.4, 0.16]); for (let i = 0; i < 5; i++) { const x = 0.16 + i * 0.27; p.poly(['#d8f0f0', '#5fb0d0', '#e8d0f0', '#f0f0d0', '#8fd0b0'][i]!, [[x - 0.12, 0.18], [x + 0.12, 0.18], [x + 0.17, 0.32], [x + 0.09, 0.32], [x + 0.09, 0.62], [x - 0.09, 0.62], [x - 0.09, 0.32], [x - 0.17, 0.32]]); if (i % 2) p.blob(SLIME, [[x - 0.05, 0.4], [x + 0.03, 0.36], [x + 0.06, 0.5], [x - 0.03, 0.54]]) } p.drip('#5fe0e6', 0, 0.7, 1.4, 0.1, 9) },
    p => { p.box('#1a5a6a', 0.03, 0.1, 1.34, 0.66, 0.04); for (let k = 0; k < 4; k++) { const pts = Array.from({ length: 14 }, (_, i) => [0.1 + i * 0.09, 0.22 + k * 0.14 + Math.sin(i * 0.9 + k) * 0.05] as Point); p.tube(['#3fae8a', '#d8c03a', '#5f8ad0', '#3fae8a'][k]!, 0.06, ...pts); p.oval('#ffffff', 1.25, 0.2 + k * 0.14 + Math.sin(11.7 + k) * 0.05, 0.02) } },
    p => { for (let i = 0; i < 4; i++) { const x = 0.2 + i * 0.34; p.c.beginPath(); p.c.arc(x, 0.34, 0.16, Math.PI, 0); p.c.closePath(); p.c.fillStyle = ['#ffd23f', '#ff5f8a', '#5fe0e6', '#a8e83a'][i]!; p.c.fill(); p.c.strokeStyle = INK; p.c.lineWidth = p.w; p.c.stroke(); p.line(INK, 0.03, [x, 0.34], [x, 0.7], [x + 0.06, 0.74]) } for (let i = 0; i < 3; i++) { const x = 0.36 + i * 0.36; p.blob('#ffe04a', [[x - 0.1, 0.7], [x - 0.02, 0.62], [x + 0.02, 0.5], [x + 0.1, 0.52], [x + 0.1, 0.7], [x, 0.78]]); p.poly('#ff8a2a', [[x + 0.09, 0.56], [x + 0.17, 0.58], [x + 0.09, 0.62]]); p.oval(INK, x + 0.06, 0.56, 0.012, 0.012, 0, 0) } },
  ],
  redline: [
    p => { for (let i = 0; i < 5; i++) { const x = 0.12 + i * 0.27; p.blob(i % 2 ? '#e8b890' : '#8a5636', [[x, 0.02], [x + 0.13, 0.04], [x + 0.12, 0.4], [x + 0.2, 0.66], [x + 0.02, 0.68], [x + 0.03, 0.4]]); for (let k = 0; k < 6; k++) p.line(INK, 0.01, [x + 0.01, 0.08 + k * 0.09], [x + 0.12, 0.16 + k * 0.09]).line(INK, 0.01, [x + 0.12, 0.08 + k * 0.09], [x + 0.01, 0.16 + k * 0.09]); p.poly('#e0143f', [[x + 0.0, 0.6], [x + 0.22, 0.66], [x + 0.22, 0.72], [x + 0.06, 0.7], [x + 0.04, 0.78], [x, 0.78]]) } },
    p => { for (let i = 0; i < 6; i++) { const x = 0.14 + i * 0.225, h = 0.3 + (i * 3 % 4) * 0.06; for (let k = -1; k < 2; k++) p.box(['#e8203f', '#ff8a2a', '#e8203f'][k + 1]!, x + k * 0.055 - 0.027, 0.74 - h, 0.054, h, 0.01); p.box('#ffd23f', x - 0.09, 0.62, 0.18, 0.05); p.line(INK, 0.015, [x, 0.74 - h], [x + 0.03, 0.64 - h], [x - 0.02, 0.58 - h]); star(p.c, x - 0.02, 0.57 - h, 0.05, '#ffd23f') } },
    p => { for (let i = 0; i < 4; i++) { const x = 0.2 + i * 0.34, hair = ['#ff3fa8', '#ffd23f', '#5fe0e6', '#d5ff22'][i]!; p.blob(hair, [[x - 0.17, 0.6], [x - 0.16, 0.2], [x, 0.08], [x + 0.16, 0.2], [x + 0.17, 0.6], [x + 0.06, 0.56], [x - 0.06, 0.56]]); p.oval('#e8dcd0', x, 0.4, 0.095, 0.13); p.line(INK, 0.022, [x - 0.07, 0.34], [x - 0.02, 0.31]).line(INK, 0.022, [x + 0.02, 0.31], [x + 0.07, 0.34]); p.line('#e0143f', 0.03, [x - 0.03, 0.47], [x + 0.03, 0.47]) } },
    p => { const roll = lots(12); for (let i = 0; i < 4; i++) { const x = 0.18 + i * 0.35; p.blob(['#ff5fb0', '#ffd23f', '#5fe0e6', '#c98af0'][i]!, [[x - 0.15, 0.78], [x - 0.17, 0.5], [x - 0.05, 0.36], [x + 0.05, 0.36], [x + 0.17, 0.5], [x + 0.15, 0.78]]) } for (let i = 0; i < 70; i++) star(p.c, roll() * 1.4, roll() * 0.8, 0.014 + roll() * 0.02, roll() < 0.5 ? '#ffffff' : '#ffe04a') },
    p => { p.tube('#3a2a5a', 0.2, [0.2, 0.62], [0.72, 0.28]); p.oval('#ff8a2a', 0.28, 0.66, 0.11); burst(p.c, 0.94, 0.16, 0.24, 11, '#ffd23f'); p.oval('#ffffff', 1.08, 0.12, 0.07); p.box('#e0143f', 1.02, 0.42, 0.32, 0.34); p.c.fillStyle = '#fff0c0'; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.font = `900 0.13px ${DISPLAY}`; p.c.fillText('ONE', 1.18, 0.53); p.c.fillText('WAY', 1.18, 0.66) },
  ],
  needles: [
    p => { for (let i = 0; i < 6; i++) { p.c.save(); p.c.translate(0.14 + i * 0.225, 0.4 + (i % 2) * 0.08); p.c.rotate(0.3 - (i % 3) * 0.3); p.tube('#e0e4f4', 0.03, [-0.06, 0.24], [-0.06, -0.24]); p.tube('#e0e4f4', 0.03, [0.05, -0.2], [0.05, 0.24]); p.oval(['#ff4fd0', '#d5ff22', '#c77dff'][i % 3]!, 0, -0.27, 0.09, 0.07); p.oval('#e0e4f4', 0, 0.27, 0.07, 0.05); p.c.restore() } },
    p => { for (let i = 0; i < 3; i++) { const x = 0.06 + i * 0.46; p.box('#2a1a3a', x, 0.28, 0.38, 0.48, 0.03); p.oval('#8a80a8', x + 0.19, 0.55, 0.14); p.oval(INK, x + 0.19, 0.55, 0.05); for (let k = 0; k < 4; k++) p.oval(['#ff4fd0', '#d5ff22'][k % 2]!, x + 0.08 + k * 0.075, 0.34, 0.02) } p.poly('#ff3fa8', [[0.5, 0.26], [0.62, 0.02], [0.72, 0.2], [0.86, 0.04], [0.84, 0.28]]); p.tube('#d8b070', 0.03, [0.7, 0.2], [1.1, 0.02]) },
    p => { for (let i = 0; i < 8; i++) { const x = 0.18 + i % 4 * 0.34, y = 0.22 + Math.floor(i / 4) * 0.38; p.oval(INK, x, y, 0.16); p.c.strokeStyle = '#4a3a5a'; p.c.lineWidth = 0.008; for (const r of [0.08, 0.11, 0.14]) { oval(p.c, x, y, r); p.c.stroke() } p.oval(['#ff4fd0', '#c01f3a', '#d5ff22', '#c77dff'][i % 4]!, x, y, 0.055) } },
    p => { p.oval('#ffe9a0', 1.12, 0.22, 0.17); p.blob('#c8a0e0', [[0.1, 0.78], [0.12, 0.3], [0.4, 0.16], [0.66, 0.3], [0.7, 0.78]]); p.blob(INK, [[0.24, 0.5], [0.4, 0.42], [0.56, 0.5], [0.4, 0.74]]); for (let i = 0; i < 4; i++) p.box('#fff6e0', 0.28 + i * 0.065, 0.48, 0.055, 0.08, 0.01, 0.012); p.eye(0.3, 0.32, 0.055, '#d5ff22', [0.4, -0.4]); p.eye(0.5, 0.32, 0.055, '#d5ff22', [0.4, -0.4]); p.tube('#d8dcec', 0.025, [0.8, 0.76], [0.56, 0.56]) },
    p => { for (let i = 0; i < 5; i++) { const x = 0.14 + i * 0.28, color = ['#ff7ac0', '#ffe04a', '#5fe0e6', '#c77dff', '#d5ff22'][i]!; p.oval(color, x, 0.6, 0.13); p.c.strokeStyle = INK; p.c.lineWidth = 0.012; for (const k of [-0.5, 0, 0.5]) { oval(p.c, x, 0.6, 0.12, 0.05, k); p.c.stroke() } p.box(color, x - 0.1, 0.06, 0.2, 0.28, 0.02); for (let k = 0; k < 4; k++) p.line(INK, 0.012, [x - 0.08, 0.12 + k * 0.06], [x, 0.15 + k * 0.06], [x + 0.08, 0.12 + k * 0.06]) } p.tube('#e0e4f4', 0.02, [0.2, 0.44], [1.2, 0.8]) },
  ],
  crown: [
    p => { p.line(INK, 0.03, [0, 0.05], [1.4, 0.05]); for (let i = 0; i < 5; i++) { const x = 0.16 + i * 0.27; p.line('#c8cce0', 0.025, [x, 0.05], [x, 0.16]); if (i % 2) { p.blob('#e8a090', [[x - 0.07, 0.2], [x + 0.07, 0.2], [x + 0.1, 0.44], [x + 0.03, 0.62], [x - 0.08, 0.5]]); for (let k = 0; k < 4; k++) p.tube('#e8a090', 0.03, [x - 0.06 + k * 0.04, 0.5], [x - 0.08 + k * 0.05, 0.66]) } else { p.blob('#c8303a', [[x - 0.1, 0.24], [x, 0.14], [x + 0.11, 0.26], [x + 0.08, 0.6], [x - 0.07, 0.62]]); p.blob('#f6d8c0', [[x - 0.04, 0.28], [x + 0.03, 0.26], [x + 0.02, 0.5], [x - 0.03, 0.5]], 0) } } },
    p => { p.c.fillStyle = '#ffe9a055'; p.c.fillRect(0, 0, 1.4, 0.8); for (let i = 0; i < 6; i++) { const x = 0.2 + i % 3 * 0.48 + (i > 2 ? 0.08 : 0), y = i > 2 ? 0.56 : 0.2; p.c.save(); p.c.translate(x, y); p.c.rotate((i % 2 ? 1 : -1) * 0.18); p.c.strokeStyle = INK; p.c.lineWidth = 0.1; oval(p.c, 0, 0, 0.17, 0.07); p.c.stroke(); p.c.strokeStyle = '#ffd23f'; p.c.lineWidth = 0.05; p.c.stroke(); p.c.restore(); p.box('#ffffff', x + 0.08, y + 0.08, 0.13, 0.08, 0, 0.012) } },
    p => { p.box('#c02a3a', 0, 0.6, 1.4, 0.2); for (let i = 0; i < 4; i++) { const x = 0.2 + i * 0.34; p.box('#fffdf0', x - 0.1, 0.12, 0.2, 0.34); for (let k = 0; k < 9; k++) p.line('#6a6a7a', 0.006, [x - 0.08, 0.15 + k * 0.033], [x + 0.08, 0.15 + k * 0.033]) } p.c.strokeStyle = INK; p.c.lineWidth = 0.09; oval(p.c, 0.62, 0.4, 0.18); p.c.stroke(); p.c.strokeStyle = '#ffd86a'; p.c.lineWidth = 0.045; p.c.stroke(); p.tube('#7a3a1a', 0.05, [0.76, 0.54], [0.94, 0.74]) },
    p => { for (let i = 0; i < 4; i++) { const x = 0.2 + i * 0.34; p.box('#7a5a3a', x - 0.11, 0.5, 0.22, 0.28); p.blob('#ffd23f', [[x - 0.1, 0.32], [x - 0.08, 0.14], [x + 0.08, 0.14], [x + 0.1, 0.32], [x, 0.46]]); p.oval(INK, x - 0.04, 0.26, 0.02, 0.03, 0, 0); p.oval(INK, x + 0.04, 0.26, 0.02, 0.03, 0, 0); p.line(INK, 0.018, [x - 0.04, 0.36], [x, i % 2 ? 0.34 : 0.39], [x + 0.04, 0.36]) } },
    p => { p.box('#3a1a1a', 0.1, 0.5, 1.2, 0.26, 0.04); p.blob('#c8b0a0', [[0.2, 0.52], [0.3, 0.36], [0.56, 0.4], [1.2, 0.44], [1.24, 0.52]]); p.line(INK, 0.02, [0.3, 0.42], [0.36, 0.44]); p.line('#e08a9a', 0.03, [0.3, 0.48], [0.38, 0.47]); for (const x of [0.12, 1.28]) { p.box('#f6e8c8', x - 0.03, 0.2, 0.06, 0.3); p.oval('#ffb03a', x, 0.14, 0.03, 0.06) } for (let i = 0; i < 4; i++) p.oval(['#ff7a9a', '#ffffff'][i % 2]!, 0.46 + i * 0.16, 0.36, 0.05) },
  ],
}
export function paintFronts(c: Ctx) {
  for (const turf of TURF_IDS) for (let art = 0; art < 5; art++) {
    const [x, y, w, h] = frontCell(turf, art), { walls, trim, glow } = TURFS[turf], roll = lots(TURF_IDS.indexOf(turf) * 31 + art + 600)
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip()
    // Lit from inside, badly.
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, glow); g.addColorStop(1, walls[art]!); c.fillStyle = g; c.fillRect(0, 0, w, h)
    c.fillStyle = '#170f1e2a'; for (let i = 0; i < 26; i++) { c.beginPath(); c.moveTo(i * 24 - 60, 0); c.lineTo(i * 24 - 52, 0); c.lineTo(i * 24 - 112, h); c.lineTo(i * 24 - 120, h); c.fill() }
    const p = new Pen(c, 18, 36, 248, 0, 0.018); WINDOW[turf][art]!(p, art); p.end()
    // Glass, with what is on it.
    c.fillStyle = '#ffffff2c'; shape(c, [[60, 14], [120, 14], [30, 240], [-30, 240]]); c.fill(); shape(c, [[260, 14], [284, 14], [194, 240], [170, 240]]); c.fill()
    // The door, and what it says.
    c.fillStyle = INK; c.fillRect(382, 0, 130, h); c.fillStyle = trim; c.fillRect(392, 34, 108, 222); c.fillStyle = INK; c.fillRect(402, 46, 88, 120); c.fillStyle = glow; c.fillRect(406, 50, 80, 112); c.fillStyle = '#ffffff44'; shape(c, [[440, 50], [460, 50], [426, 162], [406, 162]]); c.fill()
    c.fillStyle = '#ffd23f'; c.fillRect(398, 176, 8, 34); c.save(); c.translate(446, 104); c.rotate((roll() - 0.5) * 0.3); c.fillStyle = '#fffdf0'; c.fillRect(-32, -15, 64, 30); c.strokeStyle = INK; c.lineWidth = 3; c.strokeRect(-32, -15, 64, 30); c.fillStyle = '#c0203a'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, ['OPEN', 'OPEN-ISH', 'KNOCK', 'BITES', 'NO'][Math.floor(roll() * 5)]!, 0, 1, 54, 22); c.restore()
    // Frame, sill, muck in the corners.
    c.fillStyle = INK; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 20, 384, 20); for (const at of [0, 186, 374]) c.fillRect(at, 0, 9, h)
    wear(c, w, h, art + 900); const d = new Pen(c, 0, 0, h, 0, 0.018); d.drip(SLIME, roll() * 1.0, 0.04, 0.3 + roll() * 0.4, 0.14 + roll() * 0.2, art + 60); d.end()
    c.restore()
  }
}

// --- ads -------------------------------------------------------------------
/** Each drawing fills the left of a screen, in a square as high as it is. */
const DRAWN: Record<AdArt, (p: Pen, colors: Ad['colors']) => void> = {
  letter: () => undefined,
  gold: (p, [a]) => { p.blob('#6a4a1a', [[0.1, 0.96], [0.14, 0.7], [0.34, 0.66], [0.3, 0.46], [0.5, 0.42], [0.5, 0.2], [0.66, 0.4], [0.7, 0.62], [0.9, 0.72], [0.92, 0.96]]); p.drip(a, 0.34, 0.2, 0.4, 0.62, 4); p.poly('#c8cce0', [[0.7, 0.02], [0.98, 0.12], [0.88, 0.36], [0.62, 0.26]]); p.drip(a, 0.6, 0.24, 0.26, 0.24, 6); for (const [x, y] of [[0.2, 0.3], [0.86, 0.52], [0.24, 0.62]] as const) star(p.c, x, y, 0.07, '#ffffff') },
  lips: (p, [a, , d]) => { p.box('#ffd23f', 0.36, 0.62, 0.26, 0.36, 0.02); p.poly(a, [[0.39, 0.62], [0.39, 0.3], [0.59, 0.14], [0.59, 0.62]]); lips(p, 0.5, 0.36, 0.0, a); p.c.save(); p.c.translate(0.76, 0.3); p.c.rotate(-0.3); lips(p, 0, 0, 0.14, a); p.c.restore(); p.c.save(); p.c.translate(0.2, 0.62); p.c.rotate(0.3); lips(p, 0, 0, 0.11, d); p.c.restore() },
  glass: p => { p.poly('#e8f8f0', [[0.16, 0.08], [0.84, 0.08], [0.62, 0.5], [0.38, 0.5]]); p.poly('#a8d83a', [[0.23, 0.2], [0.77, 0.2], [0.61, 0.48], [0.39, 0.48]]); p.eye(0.46, 0.32, 0.07, '#ff5a2a'); p.tube('#e8f8f0', 0.05, [0.5, 0.5], [0.5, 0.86]); p.oval('#e8f8f0', 0.5, 0.9, 0.24, 0.05); p.tube('#5a3a6a', 0.07, [0.76, 0.12], [0.92, 0.0], [1.0, 0.16], [0.9, 0.24]) },
  bees: p => ART.bee(p, '#ffe04a', INK, '#ff5a2a'),
  cereal: p => { p.poly('#ff7a2a', [[0.18, 0.06], [0.72, 0.06], [0.72, 0.72], [0.18, 0.72]]); p.poly('#c0501a', [[0.72, 0.06], [0.84, 0.0], [0.84, 0.64], [0.72, 0.72]]); p.poly('#1d2a4a', [[0.27, 0.16], [0.63, 0.16], [0.63, 0.36], [0.45, 0.5], [0.27, 0.36]]); p.c.fillStyle = '#ffffff'; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.font = `900 0.13px ${DISPLAY}`; p.c.fillText('CRUNCH', 0.45, 0.6); p.c.beginPath(); p.c.arc(0.6, 0.72, 0.28, 0, Math.PI); p.c.closePath(); p.c.fillStyle = '#5fe0e6'; p.c.fill(); p.c.strokeStyle = INK; p.c.lineWidth = p.w; p.c.stroke(); for (let i = 0; i < 6; i++) p.poly('#4a5a8a', [[0.36 + i * 0.08, 0.72], [0.4 + i * 0.08, 0.64], [0.45 + i * 0.08, 0.73]]) },
  hands: p => { p.box('#fffdf0', 0.12, 0.4, 0.76, 0.52); for (let i = 0; i < 5; i++) p.line('#9a90a0', 0.014, [0.18, 0.5 + i * 0.06], [0.66, 0.5 + i * 0.06]); p.blob('#c8303a', [[0.4, 0.86], [0.36, 0.72], [0.52, 0.66], [0.6, 0.76], [0.56, 0.9]], 0); for (let i = 0; i < 4; i++) p.line('#c8303a', 0.045, [0.42 + i * 0.045, 0.74], [0.38 + i * 0.07, 0.56]); p.blob('#8ab070', [[0.5, 0.02], [0.82, 0.0], [0.8, 0.26], [0.7, 0.36], [0.52, 0.3]]); for (let i = 0; i < 4; i++) p.tube('#8ab070', 0.06, [0.54 + i * 0.07, 0.28], [0.52 + i * 0.07, 0.44]); p.tube('#ffd86a', 0.03, [0.56, 0.42], [0.44, 0.62]) },
  teeth: p => { for (const [y, s] of [[0.2, 1], [0.6, -1]] as const) { p.blob('#e0506a', [[0.06, y + 0.1], [0.2, y - 0.08 * s], [0.5, y - 0.1 * s], [0.8, y - 0.08 * s], [0.94, y + 0.1], [0.5, y + 0.16]]); for (let i = 0; i < 7; i++) p.box(i === 2 ? '#ffc83a' : i === 5 && s > 0 ? INK : BONE, 0.14 + i * 0.105, y + (s > 0 ? 0.08 : -0.1), 0.095, 0.15, 0.02) } p.oval('#c8cce0', 0.95, 0.4, 0.06); p.line(INK, 0.03, [0.92, 0.4], [0.98, 0.4]) },
  halo: p => ART.halo(p, '#ffffff', INK, '#ffffff'),
  eye: p => { p.box('#8a90a8', 0.42, 0.7, 0.16, 0.28); p.oval('#5a5a78', 0.5, 0.46, 0.44, 0.4); p.eye(0.5, 0.46, 0.34, '#ff3b5c', [0.15, 0.05], 0.36, '#5a5a78'); for (let i = 0; i < 5; i++) p.line(INK, 0.03, [0.24 + i * 0.13, 0.13 - Math.abs(i - 2) * -0.03], [0.2 + i * 0.15, 0.02 + Math.abs(i - 2) * 0.03]) },
  fuse: p => { p.blob('#f6d8e8', [[0.1, 0.7], [0.5, 0.6], [0.9, 0.7], [0.88, 0.94], [0.12, 0.94]]); p.drip('#ff5fb0', 0.14, 0.7, 0.72, 0.16, 8); for (let i = 0; i < 5; i++) { const x = 0.22 + i * 0.14; p.box('#e8203f', x - 0.04, 0.34, 0.08, 0.34, 0.01); p.line(INK, 0.018, [x, 0.34], [x + 0.03, 0.24], [x - 0.01, 0.18]); star(p.c, x - 0.01, 0.16, 0.07, '#ffd23f') } },
  heart: p => { ART.heart(p, '#ff4a6a', INK, '#ffe0d0'); p.box('#fffdf0', 0.62, 0.6, 0.3, 0.16, 0.02); p.c.fillStyle = INK; p.c.textAlign = 'center'; p.c.textBaseline = 'middle'; p.c.font = `900 0.11px ${DISPLAY}`; p.c.fillText('SPARE', 0.77, 0.685) },
  lift: p => { p.box('#ffffff', 0.18, 0.06, 0.64, 0.9); p.box('#ffd86a', 0.24, 0.12, 0.52, 0.78); p.box('#fff6d0', 0.28, 0.16, 0.21, 0.7); p.box('#fff6d0', 0.51, 0.16, 0.21, 0.7); p.tube('#e0143f', 0.05, [0.04, 0.6], [0.5, 0.72], [0.96, 0.6]); for (const x of [0.05, 0.95]) { p.tube('#ffd86a', 0.05, [x, 0.56], [x, 0.96]); p.oval('#ffd86a', x, 0.54, 0.045) } },
  needle: p => ART.tooth(p, '#ffffff', INK, '#ffffff'),
  jar: p => { p.box('#b8e8b0', 0.2, 0.18, 0.6, 0.76, 0.1); p.blob('#f090a8', [[0.28, 0.6], [0.34, 0.38], [0.5, 0.32], [0.68, 0.38], [0.74, 0.6], [0.6, 0.76], [0.4, 0.76]]); for (const [x, y] of [[0.36, 0.48], [0.5, 0.42], [0.62, 0.5], [0.44, 0.62], [0.58, 0.64]] as const) { p.c.beginPath(); p.c.arc(x, y, 0.05, 0.4, 4); p.c.strokeStyle = '#a83a5a'; p.c.lineWidth = 0.022; p.c.stroke() } p.box('#ffd23f', 0.17, 0.06, 0.66, 0.14, 0.03); p.box('#fffdf0', 0.3, 0.78, 0.4, 0.12, 0.01); p.line('#ffffff', 0.03, [0.26, 0.28], [0.26, 0.7]) },
  umbrella: (p, [a]) => { p.c.beginPath(); p.c.arc(0.5, 0.44, 0.42, Math.PI, 0); p.c.quadraticCurveTo(0.78, 0.34, 0.64, 0.44); p.c.quadraticCurveTo(0.5, 0.34, 0.36, 0.44); p.c.quadraticCurveTo(0.22, 0.34, 0.08, 0.44); p.c.closePath(); p.c.fillStyle = '#ff5f8a'; p.c.fill(); p.c.strokeStyle = INK; p.c.lineWidth = p.w; p.c.stroke(); for (const [x, y, r] of [[0.3, 0.2, 0.06], [0.62, 0.16, 0.05], [0.76, 0.32, 0.06], [0.46, 0.3, 0.04]] as const) p.oval(INK, x, y, r); p.tube('#d8dcec', 0.03, [0.5, 0.42], [0.5, 0.9], [0.6, 0.94]); for (let i = 0; i < 9; i++) p.line(a, 0.025, [0.06 + i * 0.11, 0.52 + i % 3 * 0.12], [0.04 + i * 0.11, 0.62 + i % 3 * 0.12]) },
  slug: p => ART.slug(p, '', INK, ''),
  smile: p => { p.box('#7a5ad0', 0.18, 0.06, 0.64, 0.92); for (let i = 0; i < 4; i++) p.box(i % 3 ? '#ffd23f' : INK, 0.26 + i % 2 * 0.34, 0.68 + Math.floor(i / 2) * 0.14, 0.14, 0.09); p.eye(0.36, 0.26, 0.11, SLIME, [0, 0.2], 0.7, '#7a5ad0'); p.eye(0.64, 0.26, 0.11, SLIME, [0, 0.2], 0.7, '#7a5ad0'); p.line(INK, 0.05, [0.32, 0.5], [0.5, 0.56], [0.68, 0.5]) },
}
/** An ad drawn in code, filling w by h from the corner. */
export function drawAd(c: Ctx, w: number, h: number, ad: Ad) {
  const [a, b, d] = ad.colors
  c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'
  if (ad.art === 'letter') {
    // The council's own, on the biggest screens in town. It has not been spared.
    c.fillStyle = a; c.fillRect(0, 0, w, h); c.fillStyle = b; c.fillRect(0, h * 0.72, w, h * 0.28); fit(c, 'SLIM', w * 0.25, h * 0.37, w * 0.38, h * 0.56); fit(c, 'CITY', w * 0.77, h * 0.37, w * 0.38, h * 0.56)
    c.fillStyle = a; fit(c, ad.line, w / 2, h * 0.86, w * 0.7, h * 0.15, 700, BODY); wear(c, w, h, 4, 3)
    const p = new Pen(c, w * 0.455, h * 0.08, h * 0.62, 0.07, 0.03); MARKS.spray(p); p.end()
  } else {
    c.fillStyle = a; c.fillRect(0, 0, w, h); burst(c, w * 0.27, h * 0.5, w, 20, b + '55')
    c.fillStyle = b; shape(c, [[w * 0.52, 0], [w, 0], [w, h], [w * 0.46, h]]); c.fill(); c.strokeStyle = INK; c.lineWidth = h * 0.025; c.beginPath(); c.moveTo(w * 0.52, -5); c.lineTo(w * 0.46, h + 5); c.stroke()
    const p = new Pen(c, w * 0.02, h * 0.06, h * 0.88, 0, 0.026); DRAWN[ad.art](p, ad.colors); p.end()
    const x = w * 0.745, wide = w * 0.45, words = ad.brand.split(' '), lines = ad.brand.length < 10 ? [ad.brand] : words.length > 3 ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : words.length > 2 ? [words.slice(0, -1).join(' '), words.at(-1)!] : words, size = h * (lines.length > 1 ? 0.24 : 0.34)
    lines.forEach((line, i) => { const y = h * 0.33 + (i - (lines.length - 1) / 2) * size * 1.02; c.fillStyle = INK; fit(c, line, x + h * 0.012, y + h * 0.014, wide, size); c.fillStyle = d; fit(c, line, x, y, wide, size) })
    c.fillStyle = '#ffffff'; c.font = `700 ${h * 0.076}px ${BODY}`; const said = wrap(c, ad.line, wide); said.forEach((line, i) => c.fillText(line, x, h * (said.length > 3 ? 0.62 : 0.68) + i * h * 0.09, wide))
  }
  c.strokeStyle = INK; c.lineWidth = h * 0.02; c.strokeRect(0, 0, w, h)
  c.restore()
}
/** One of Slime City's own scenes, and what is being sold with it. */
export function drawStarAd(c: Ctx, w: number, h: number, ad: StarAd, picture: Picture | null, seed: number) {
  c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip()
  if (picture) {
    const zoom = Math.max(w / picture.width, h / picture.height), sw = w / zoom, sh = h / zoom
    c.drawImage(picture, (picture.width - sw) / 2, (picture.height - sh) / 2, sw, sh, 0, 0, w, h)
  } else { c.fillStyle = '#2a103a'; c.fillRect(0, 0, w, h); burst(c, w * 0.32, h * 0.4, w, 20, ad.color + '55'); const p = new Pen(c, w * 0.08, h * 0.02, h * 0.72, 0, 0.026); const all = Object.values(ART); all[(seed * 5 + 4) % all.length]!(p, ad.color, INK, '#ff5fb0'); p.end() }
  c.fillStyle = INK; shape(c, [[0, h * 0.7], [w, h * 0.62], [w, h], [0, h]]); c.fill(); c.fillStyle = ad.color; shape(c, [[0, h * 0.685], [w, h * 0.605], [w, h * 0.625], [0, h * 0.705]]); c.fill()
  c.textBaseline = 'middle'; c.textAlign = 'left'
  c.fillStyle = ad.color; fit(c, ad.brand, w * 0.035, h * 0.805, Math.min(w * 0.93, ad.brand.length * h * 0.105), h * 0.18)
  c.fillStyle = '#ffffff'; c.font = `700 ${h * 0.077}px ${BODY}`; c.fillText(ad.line, w * 0.035, h * 0.935, w * 0.93)
  c.font = `900 ${h * 0.085}px ${DISPLAY}`; const long = c.measureText(ad.star).width + h * 0.1
  c.save(); c.translate(w - long / 2 - h * 0.06, h * 0.12); c.rotate(0.05); c.fillStyle = INK; c.fillRect(-long / 2 + 6, -h * 0.07 + 6, long, h * 0.14); c.fillStyle = ad.color; c.fillRect(-long / 2, -h * 0.07, long, h * 0.14); c.fillStyle = INK; c.textAlign = 'center'; c.fillText(ad.star, 0, h * 0.005); c.restore()
  c.strokeStyle = INK; c.lineWidth = h * 0.02; c.strokeRect(0, 0, w, h)
  c.restore()
}
/** The two ad sheets. Six big cells first, then small ones; a shout and the finale have cells of their own. */
export const AD_COUNT = STAR_ADS.length + ADS.length
export const AD_CELLS: readonly { sheet: 0 | 1; cell: Cell }[] = [
  ...Array.from({ length: 6 }, (_, i) => ({ sheet: 0 as const, cell: [i % 2 * 1024, Math.floor(i / 2) * 576, 1024, 576] as Cell })),
  ...Array.from({ length: 4 }, (_, i) => ({ sheet: 0 as const, cell: [i * 512, 1728, 512, 288] as Cell })),
  ...Array.from({ length: 28 }, (_, i) => ({ sheet: 1 as const, cell: [i % 4 * 512, Math.floor(i / 4) * 288, 512, 288] as Cell })),
]
export const BIG_ADS = 6
/** Which ad has which cell: the biggest go to the council, the war for it, and the one place that would rather not be seen here. */
const ORDER = (() => { const all = Array.from({ length: AD_COUNT }, (_, i) => i), ad = (art: AdArt) => STAR_ADS.length + ADS.findIndex(a => a.art === art), first = [ad('letter'), 5, 0, ad('lift'), 9, 6]; return [...first, ...all.filter(i => !first.includes(i))] })()
export const SHOUT_CELL = AD_COUNT, FINALE_CELL = AD_COUNT + 1
export function paintAds(c: Ctx, sheet: 0 | 1, picture: (scene: string) => Picture | null) {
  ORDER.forEach((ad, slot) => {
    const place = AD_CELLS[slot]!
    if (place.sheet !== sheet) return
    const [x, y, w, h] = place.cell
    c.save(); c.translate(x, y)
    if (ad < STAR_ADS.length) drawStarAd(c, w, h, STAR_ADS[ad]!, picture(STAR_ADS[ad]!.scene), ad); else drawAd(c, w, h, ADS[ad - STAR_ADS.length]!)
    c.restore()
  })
}
/** A screen's short answer to a fireball, and the city's to all twelve. */
export function drawShout(c: Ctx, w: number, h: number, text: string, a: string, b: string) {
  c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip()
  c.fillStyle = a; c.fillRect(0, 0, w, h); burst(c, w / 2, h / 2, w, 22, b)
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineJoin = 'round'
  c.font = `900 ${h * 0.24}px ${DISPLAY}`
  const lines = wrap(c, text, w * 0.86)
  lines.forEach((line, i) => { const y = h / 2 + (i - (lines.length - 1) / 2) * h * 0.25; c.lineWidth = h * 0.05; c.strokeText(line, w / 2, y, w * 0.92); c.fillText(line, w / 2, y, w * 0.92) })
  c.restore()
}
