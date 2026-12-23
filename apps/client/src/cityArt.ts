// Everything painted in the Superfamous city: ads, shop signs, blade signs,
// shop windows, the streets and the dusk. Drawn in code when someone first walks
// in; no pictures are kept here. The cast's own pictures come from Kind Robots
// while the page runs, and each ad has a drawing for when one does not.
import { ADS, BLADES, SHOPS, STAR_ADS, TICKER } from '../../../packages/superfamous/brands.ts'
import type { Ad, AdArt, StarAd, Trade } from '../../../packages/superfamous/brands.ts'
import { BLOCKS, CITY, dice } from '../../../packages/superfamous/plan.ts'

export type Ctx = CanvasRenderingContext2D
type Picture = CanvasImageSource & { width: number; height: number }
const DISPLAY = 'Impact, Haettenschweiler, "Arial Narrow Bold", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif'
const TAU = Math.PI * 2

/** Text as big as fits a width and a height, in one line. */
export function fit(c: Ctx, text: string, x: number, y: number, width: number, height: number, weight = 900, family = DISPLAY) {
  c.font = `${weight} ${Math.round(height)}px ${family}`
  const wide = c.measureText(text).width, squeeze = Math.min(1.25, width / Math.max(1, wide))
  c.save(); c.translate(x, y); c.scale(squeeze, 1); c.fillText(text, 0, 0); c.restore()
}
function wrap(c: Ctx, text: string, width: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) { const next = line ? line + ' ' + word : word; if (line && c.measureText(next).width > width) { lines.push(line); line = word } else line = next }
  if (line) lines.push(line)
  return lines
}
const shape = (c: Ctx, points: readonly (readonly [number, number])[]) => { c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath() }
const oval = (c: Ctx, x: number, y: number, rx: number, ry = rx, turn = 0) => { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), turn, 0, TAU) }
const fillOval = (c: Ctx, color: string, x: number, y: number, rx: number, ry = rx, turn = 0) => { c.fillStyle = color; oval(c, x, y, rx, ry, turn); c.fill() }
function burst(c: Ctx, x: number, y: number, r: number, rays: number, color: string, turn = 0) {
  c.fillStyle = color
  for (let i = 0; i < rays; i++) { const a = turn + i * TAU / rays, b = a + TAU / rays / 2; shape(c, [[x, y], [x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(b) * r, y + Math.sin(b) * r]]); c.fill() }
}
function star(c: Ctx, x: number, y: number, r: number, color: string, turn = -Math.PI / 2) {
  c.fillStyle = color
  shape(c, Array.from({ length: 10 }, (_, i) => { const a = turn + i * Math.PI / 5, q = i % 2 ? r * 0.42 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q] as const })); c.fill()
}
function dots(c: Ctx, x: number, y: number, w: number, h: number, step: number, color: string, from: number, to: number) {
  c.fillStyle = color
  for (let r = 0; r * step < h; r++) for (let i = 0; i * step < w + step; i++) { oval(c, x + (i + (r % 2) / 2) * step, y + r * step, step * 0.5 * (from + (to - from) * r * step / h)); c.fill() }
}

/** A cat's face, masked or not. */
function cat(c: Ctx, x: number, y: number, r: number, fur: string, opts: { mask?: string; eye?: string; cape?: string; crown?: boolean; bored?: boolean; monocle?: boolean } = {}) {
  if (opts.cape) { c.fillStyle = opts.cape; shape(c, [[x - r * 0.7, y + r * 0.7], [x - r * 2.1, y + r * 3], [x + r * 2.1, y + r * 3], [x + r * 0.7, y + r * 0.7]]); c.fill(); fillOval(c, fur, x, y + r * 2, r * 0.85, r * 1.35); star(c, x, y + r * 1.75, r * 0.4, '#ffd23f') }
  for (const s of [-1, 1]) {
    c.fillStyle = fur; shape(c, [[x + s * r * 0.95, y - r * 0.25], [x + s * r * 0.86, y - r * 1.45], [x + s * r * 0.15, y - r * 0.8]]); c.fill()
    c.fillStyle = '#ff9fb8'; shape(c, [[x + s * r * 0.8, y - r * 0.5], [x + s * r * 0.76, y - r * 1.15], [x + s * r * 0.36, y - r * 0.78]]); c.fill()
  }
  fillOval(c, fur, x, y, r * 1.08, r * 0.92)
  if (opts.mask) { c.fillStyle = opts.mask; shape(c, [[x - r * 1.08, y - r * 0.38], [x, y - r * 0.18], [x + r * 1.08, y - r * 0.38], [x + r * 0.86, y + r * 0.22], [x, y + r * 0.1], [x - r * 0.86, y + r * 0.22]]); c.fill() }
  for (const s of [-1, 1]) {
    const ex = x + s * r * 0.43, ey = y - r * 0.08
    fillOval(c, opts.eye ?? '#b8ff6a', ex, ey, r * 0.23, r * (opts.bored ? 0.13 : 0.24))
    fillOval(c, '#160c26', ex, ey, r * 0.07, r * (opts.bored ? 0.12 : 0.21))
    fillOval(c, '#ffffff', ex + r * 0.07, ey - r * 0.08, r * 0.045)
    if (opts.bored) { c.fillStyle = opts.mask ?? fur; c.fillRect(ex - r * 0.27, ey - r * 0.27, r * 0.54, r * 0.2) }
    c.strokeStyle = '#ffffffcc'; c.lineWidth = r * 0.03
    for (const k of [-0.1, 0.06, 0.22]) { c.beginPath(); c.moveTo(x + s * r * 0.45, y + r * (0.36 + k * 0.4)); c.lineTo(x + s * r * 1.5, y + r * (0.3 + k * 1.3)); c.stroke() }
  }
  c.fillStyle = '#ff6f8f'; shape(c, [[x - r * 0.1, y + r * 0.2], [x + r * 0.1, y + r * 0.2], [x, y + r * 0.32]]); c.fill()
  c.strokeStyle = '#3a1a30'; c.lineWidth = r * 0.045; c.beginPath(); c.arc(x - r * 0.13, y + r * 0.36, r * 0.13, 0.1, Math.PI * 0.95); c.moveTo(x + r * 0.26, y + r * 0.37); c.arc(x + r * 0.13, y + r * 0.36, r * 0.13, 0.1, Math.PI * 0.95); c.stroke()
  if (opts.monocle) { c.strokeStyle = '#ffd23f'; c.lineWidth = r * 0.06; oval(c, x + r * 0.43, y - r * 0.08, r * 0.32); c.stroke(); c.beginPath(); c.moveTo(x + r * 0.7, y + r * 0.1); c.quadraticCurveTo(x + r * 1.1, y + r * 0.8, x + r * 0.7, y + r * 1.4); c.stroke() }
  if (opts.crown) { c.fillStyle = '#ffd23f'; shape(c, [[x - r * 0.5, y - r * 0.85], [x - r * 0.6, y - r * 1.5], [x - r * 0.25, y - r * 1.15], [x, y - r * 1.65], [x + r * 0.25, y - r * 1.15], [x + r * 0.6, y - r * 1.5], [x + r * 0.5, y - r * 0.85]]); c.fill() }
}
/** A hero from the chest up, cape flying, for an ad whose picture has not come. */
function hero(c: Ctx, x: number, y: number, r: number, suit: string, cape: string, seed: number) {
  const roll = dice(seed * 7919 + 13), skin = ['#5a3423', '#8a5636', '#c68a5e', '#e8b48c', '#f3cfae', '#6f4630'][Math.floor(roll() * 6)]!, hair = ['#1c1220', '#5a2a18', '#d8a040', '#e8e2f0', '#c0304a', '#3a4ad0'][Math.floor(roll() * 6)]!, style = Math.floor(roll() * 4)
  c.fillStyle = cape; c.beginPath(); c.moveTo(x - r * 0.9, y + r * 0.9); c.bezierCurveTo(x - r * 2.6, y + r * 0.8, x - r * 2.4, y + r * 2.4, x - r * 3.4, y + r * 3.2); c.lineTo(x + r * 1.8, y + r * 3.2); c.lineTo(x + r * 0.9, y + r * 0.9); c.fill()
  if (style === 0) fillOval(c, hair, x, y - r * 0.2, r * 1.25, r * 1.15)
  if (style === 1) { fillOval(c, hair, x, y + r * 0.2, r * 1.05, r * 1.5) }
  c.fillStyle = suit; c.beginPath(); c.moveTo(x - r * 0.35, y + r * 0.75); c.bezierCurveTo(x - r * 1.7, y + r * 1.1, x - r * 1.75, y + r * 1.8, x - r * 1.6, y + r * 3.2); c.lineTo(x + r * 1.6, y + r * 3.2); c.bezierCurveTo(x + r * 1.75, y + r * 1.8, x + r * 1.7, y + r * 1.1, x + r * 0.35, y + r * 0.75); c.fill()
  c.fillStyle = skin; c.fillRect(x - r * 0.3, y + r * 0.5, r * 0.6, r * 0.6); fillOval(c, skin, x, y, r * 0.78, r * 0.96)
  if (style === 2) { c.fillStyle = hair; c.beginPath(); c.arc(x, y - r * 0.25, r * 0.86, Math.PI, TAU); c.quadraticCurveTo(x + r * 0.3, y - r * 0.75, x - r * 0.86, y - r * 0.25); c.fill() } else if (style !== 3) { c.fillStyle = hair; c.beginPath(); c.arc(x, y - r * 0.3, r * 0.82, Math.PI * 1.02, TAU * 0.99); c.fill() }
  c.fillStyle = cape; shape(c, [[x - r * 0.84, y - r * 0.32], [x, y - r * 0.12], [x + r * 0.84, y - r * 0.32], [x + r * 0.6, y + r * 0.2], [x, y + r * 0.08], [x - r * 0.6, y + r * 0.2]]); c.fill()
  for (const s of [-1, 1]) fillOval(c, '#ffffff', x + s * r * 0.33, y - r * 0.05, r * 0.17, r * 0.1, s * 0.2)
  c.strokeStyle = '#ffffff'; c.lineWidth = r * 0.1; c.lineCap = 'round'; c.beginPath(); c.arc(x, y + r * 0.32, r * 0.26, 0.25, Math.PI - 0.25); c.stroke()
  star(c, x, y + r * 1.9, r * 0.48, '#ffffff')
}

const drawings: Record<AdArt, (c: Ctx, w: number, h: number, colors: Ad['colors']) => void> = {
  'cat-hero': (c, w, h, [a, , g]) => { burst(c, w * 0.3, h * 0.45, w, 22, a + '88'); cat(c, w * 0.3, h * 0.42, h * 0.27, '#ff9f4a', { mask: '#3a1ad0', cape: '#e8203f' }); star(c, w * 0.9, h * 0.18, h * 0.09, g) },
  'cat-boss': (c, w, h, [a, , g]) => { fillOval(c, a, w * 0.29, h * 0.55, h * 0.62); c.fillStyle = '#1c1426'; shape(c, [[w * 0.08, h], [w * 0.16, h * 0.72], [w * 0.42, h * 0.72], [w * 0.5, h]]); c.fill(); c.fillStyle = '#ffffff'; shape(c, [[w * 0.24, h * 0.72], [w * 0.34, h * 0.72], [w * 0.29, h]]); c.fill(); c.fillStyle = g; shape(c, [[w * 0.275, h * 0.75], [w * 0.305, h * 0.75], [w * 0.315, h * 0.98], [w * 0.265, h * 0.98]]); c.fill(); cat(c, w * 0.29, h * 0.45, h * 0.27, '#e9e4f2', { bored: true, monocle: true, eye: '#ffd23f' }) },
  cola: (c, w, h, [a, , g]) => { burst(c, w * 0.26, h * 0.5, w, 16, a + '66'); c.save(); c.translate(w * 0.26, h * 0.52); c.rotate(-0.14); c.fillStyle = a; c.fillRect(-h * 0.2, -h * 0.38, h * 0.4, h * 0.76); fillOval(c, '#d9e4ea', 0, -h * 0.38, h * 0.2, h * 0.045); fillOval(c, '#0a6b42', 0, h * 0.38, h * 0.2, h * 0.045); cat(c, 0, -h * 0.02, h * 0.13, g, { eye: '#111' }); c.restore(); for (let i = 0; i < 16; i++) fillOval(c, g + '99', w * (0.08 + (i * 0.137) % 0.4), h * ((i * 0.271) % 1), 3 + i % 6) },
  laser: (c, w, h, [a, , g]) => { c.strokeStyle = a; c.lineWidth = 5; c.beginPath(); c.moveTo(0, h * 0.1); c.lineTo(w * 0.43, h * 0.82); c.stroke(); fillOval(c, a + '55', w * 0.43, h * 0.82, 44, 20); fillOval(c, '#ffffff', w * 0.43, h * 0.82, 12, 6); cat(c, w * 0.2, h * 0.5, h * 0.24, '#7a86a8', { eye: g }); star(c, w * 0.9, h * 0.16, h * 0.06, g) },
  box: (c, w, h, [a]) => { c.fillStyle = '#d9a566'; shape(c, [[w * 0.08, h * 0.55], [w * 0.48, h * 0.55], [w * 0.45, h * 0.95], [w * 0.11, h * 0.95]]); c.fill(); cat(c, w * 0.28, h * 0.45, h * 0.23, '#4a4458', { eye: '#ffd23f' }); c.fillStyle = '#c48e50'; c.fillRect(w * 0.08, h * 0.6, w * 0.4, h * 0.36); c.fillStyle = a; c.fillRect(w * 0.25, h * 0.6, w * 0.06, h * 0.36) },
  button: (c, w, h, [a]) => { fillOval(c, '#5a5568', w * 0.27, h * 0.7, h * 0.4, h * 0.2); fillOval(c, '#8a849c', w * 0.27, h * 0.64, h * 0.4, h * 0.19); fillOval(c, '#8a0a18', w * 0.27, h * 0.56, h * 0.28, h * 0.14); c.fillStyle = '#8a0a18'; c.fillRect(w * 0.27 - h * 0.28, h * 0.44, h * 0.56, h * 0.12); fillOval(c, a, w * 0.27, h * 0.43, h * 0.28, h * 0.14); fillOval(c, '#ffffff66', w * 0.24, h * 0.4, h * 0.12, h * 0.04) },
  chair: (c, w, h, [a, , g]) => { fillOval(c, a + '77', w * 0.27, h * 0.5, h * 0.48); c.fillStyle = '#1a0a24'; c.beginPath(); c.roundRect(w * 0.27 - h * 0.24, h * 0.12, h * 0.48, h * 0.6, h * 0.14); c.fill(); c.fillRect(w * 0.27 - h * 0.31, h * 0.52, h * 0.62, h * 0.1); c.fillRect(w * 0.27 - h * 0.03, h * 0.7, h * 0.06, h * 0.2); fillOval(c, '#1a0a24', w * 0.27, h * 0.92, h * 0.22, h * 0.05); c.fillStyle = g; c.fillRect(w * 0.27 + h * 0.24, h * 0.36, h * 0.1, h * 0.16); fillOval(c, '#e8b48c', w * 0.27 + h * 0.3, h * 0.36, h * 0.05) },
  volcano: (c, w, h, [a, , g]) => { fillOval(c, a, w * 0.27, h * 0.22, h * 0.16, h * 0.2); fillOval(c, '#ffd23f', w * 0.27, h * 0.25, h * 0.08, h * 0.13); c.fillStyle = '#4a2438'; shape(c, [[0, h], [w * 0.2, h * 0.34], [w * 0.34, h * 0.34], [w * 0.54, h]]); c.fill(); c.fillStyle = a; shape(c, [[w * 0.2, h * 0.34], [w * 0.34, h * 0.34], [w * 0.31, h * 0.62], [w * 0.28, h * 0.46], [w * 0.25, h * 0.8], [w * 0.23, h * 0.5]]); c.fill(); c.fillStyle = '#ffffff'; c.fillRect(w * 0.13, h * 0.78, w * 0.13, h * 0.1); c.fillStyle = '#a82020'; fit(c, 'SOLD', w * 0.195, h * 0.832, w * 0.11, h * 0.09); c.fillStyle = g; c.fillRect(0, h * 0.97, w * 0.6, h * 0.03) },
  mic: (c, w, h, [a, , g]) => { for (let i = 1; i < 5; i++) { c.strokeStyle = a + ['', 'cc', '99', '66', '33'][i]; c.lineWidth = 7; oval(c, w * 0.27, h * 0.36, h * 0.1 * i + h * 0.1); c.stroke() } c.save(); c.translate(w * 0.27, h * 0.36); c.rotate(0.35); c.fillStyle = '#2a2438'; c.fillRect(-h * 0.05, 0, h * 0.1, h * 0.7); fillOval(c, '#c9c4d8', 0, -h * 0.02, h * 0.13, h * 0.16); c.strokeStyle = g; c.lineWidth = 4; for (const k of [-0.08, 0, 0.08]) { c.beginPath(); c.moveTo(-h * 0.12, h * (k - 0.02)); c.lineTo(h * 0.12, h * (k - 0.02)); c.stroke() } c.restore() },
  cape: (c, w, h, [a, , g]) => { burst(c, w * 0.24, h * 0.4, w, 18, a + '66'); hero(c, w * 0.3, h * 0.3, h * 0.17, a, '#e8203f', 5); star(c, w * 0.08, h * 0.16, h * 0.07, g) },
  glasses: (c, w, h, [a]) => { fillOval(c, '#c68a5e', w * 0.27, h * 0.52, h * 0.3, h * 0.38); c.fillStyle = '#1c1220'; c.beginPath(); c.arc(w * 0.27, h * 0.4, h * 0.31, Math.PI, TAU); c.fill(); c.strokeStyle = '#101018'; c.lineWidth = h * 0.045; for (const s of [-1, 1]) { fillOval(c, a + '66', w * 0.27 + s * h * 0.14, h * 0.5, h * 0.11); oval(c, w * 0.27 + s * h * 0.14, h * 0.5, h * 0.115); c.stroke(); fillOval(c, '#101018', w * 0.27 + s * h * 0.14, h * 0.5, h * 0.03) } c.beginPath(); c.moveTo(w * 0.27 - h * 0.04, h * 0.5); c.lineTo(w * 0.27 + h * 0.04, h * 0.5); c.moveTo(w * 0.27 - h * 0.08, h * 0.72); c.lineTo(w * 0.27 + h * 0.08, h * 0.71); c.stroke() },
  shield: (c, w, h, [a, , g]) => { burst(c, w * 0.27, h * 0.48, w, 24, a + '55'); const path = (k: number, color: string) => { c.fillStyle = color; const x = w * 0.27, y = h * 0.48, r = h * 0.4 * k; c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x + r * 0.5, y - r * 0.75, x + r * 0.85, y - r * 0.8); c.quadraticCurveTo(x + r * 0.95, y + r * 0.5, x, y + r); c.quadraticCurveTo(x - r * 0.95, y + r * 0.5, x - r * 0.85, y - r * 0.8); c.quadraticCurveTo(x - r * 0.5, y - r * 0.75, x, y - r); c.fill() }; path(1, a); path(0.84, '#3a1a70'); path(0.7, g); star(c, w * 0.27, h * 0.45, h * 0.17, '#ffffff') },
  mirror: (c, w, h, [a, , g]) => { c.fillStyle = '#0c0616'; c.beginPath(); c.roundRect(w * 0.15, h * 0.06, w * 0.25, h * 0.9, 26); c.fill(); c.fillStyle = a; c.beginPath(); c.roundRect(w * 0.16, h * 0.09, w * 0.23, h * 0.84, 18); c.fill(); c.save(); c.beginPath(); c.rect(w * 0.16, h * 0.09, w * 0.23, h * 0.84); c.clip(); hero(c, w * 0.275, h * 0.36, h * 0.15, '#5fe0e6', '#3a1070', 11); c.restore(); for (let i = 0; i < 9; i++) { const x = w * (0.42 + (i * 0.031) % 0.08), y = h * (0.85 - i * 0.09); c.fillStyle = i % 2 ? '#ff3b5c' : g; c.font = `${h * 0.09}px sans-serif`; c.fillText('♥', x, y) } },
  frame: (c, w, h, [a]) => { const x = w * 0.27, y = h * 0.5; burst(c, x, y, w, 20, '#ffffff22'); c.fillStyle = a; oval(c, x, y, h * 0.36, h * 0.44); c.fill(); fillOval(c, '#efe6ff', x, y, h * 0.29, h * 0.37); c.fillStyle = '#5a1060'; c.font = `900 ${h * 0.5}px ${DISPLAY}`; c.fillText('?', x, y); for (let i = 0; i < 16; i++) fillOval(c, i % 2 ? '#ffffff' : '#ff4f9a', x + Math.cos(i * TAU / 16) * h * 0.325, y + Math.sin(i * TAU / 16) * h * 0.405, h * 0.02) },
  wanted: (c, w, h, [a, , g]) => { c.save(); c.translate(w * 0.27, h * 0.5); c.rotate(-0.07); c.fillStyle = a; c.fillRect(-h * 0.31, -h * 0.43, h * 0.62, h * 0.86); c.fillStyle = '#3a2414'; fit(c, 'WANTED', 0, -h * 0.32, h * 0.54, h * 0.15); hero(c, 0, -h * 0.05, h * 0.11, '#6a5040', g, 3); c.fillStyle = a; c.fillRect(-h * 0.31, h * 0.24, h * 0.62, h * 0.19); c.fillStyle = '#3a2414'; fit(c, 'BY EVERYONE', 0, h * 0.34, h * 0.5, h * 0.09); c.restore() },
  shark: (c, w, h, [a, , g]) => { c.fillStyle = a + '88'; c.fillRect(0, h * 0.5, w * 0.6, h * 0.5); c.fillStyle = '#6a86a0'; c.beginPath(); c.moveTo(w * 0.06, h * 0.72); c.quadraticCurveTo(w * 0.27, h * 0.34, w * 0.5, h * 0.66); c.quadraticCurveTo(w * 0.3, h * 0.92, w * 0.06, h * 0.72); c.fill(); shape(c, [[w * 0.23, h * 0.52], [w * 0.3, h * 0.2], [w * 0.34, h * 0.54]]); c.fill(); c.fillStyle = '#ffffff'; for (let i = 0; i < 7; i++) { shape(c, [[w * (0.33 + i * 0.02), h * 0.7], [w * (0.35 + i * 0.02), h * 0.7], [w * (0.34 + i * 0.02), h * 0.77]]); c.fill() } fillOval(c, '#101018', w * 0.4, h * 0.58, h * 0.022); c.fillStyle = '#c9c4d8'; c.fillRect(w * 0.33, h * 0.42, w * 0.09, h * 0.07); c.strokeStyle = g; c.lineWidth = 8; c.beginPath(); c.moveTo(w * 0.42, h * 0.455); c.lineTo(w * 1.05, h * 0.36); c.stroke() },
  booth: (c, w, h, [a, , g]) => { c.fillStyle = a; c.fillRect(w * 0.15, h * 0.05, w * 0.24, h * 0.92); c.fillStyle = g; for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) c.fillRect(w * (0.17 + i * 0.105), h * (0.2 + k * 0.25), w * 0.095, h * 0.22); c.fillStyle = '#ffffff'; fit(c, 'CHANGE', w * 0.27, h * 0.125, w * 0.2, h * 0.1); c.fillStyle = '#22305acc'; c.fillRect(w * 0.23, h * 0.52, w * 0.035, h * 0.42); fillOval(c, '#22305acc', w * 0.26, h * 0.42, h * 0.08, h * 0.1); c.fillStyle = '#e8203fcc'; shape(c, [[w * 0.27, h * 0.5], [w * 0.36, h * 0.72], [w * 0.36, h * 0.9], [w * 0.25, h * 0.92]]); c.fill() },
  stars: (c, w, h, [a, , g]) => { burst(c, w * 0.5, h * 1.1, w * 1.2, 26, a + '55'); for (let i = 0; i < 12; i++) star(c, w * ((i * 0.183 + 0.05) % 1), h * ((i * 0.37 + 0.08) % 0.95), h * (0.03 + (i % 3) * 0.02), i % 2 ? '#ffffff' : g) },
}

function backdrop(c: Ctx, w: number, h: number, a: string, b: string) {
  const g = c.createLinearGradient(0, 0, w * 0.5, h)
  g.addColorStop(0, a); g.addColorStop(1, b)
  c.fillStyle = g; c.fillRect(0, 0, w, h)
}
/** An ad drawn in code, filling w by h from the corner. */
export function drawAd(c: Ctx, w: number, h: number, ad: Ad) {
  c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip()
  c.textAlign = 'center'; c.textBaseline = 'middle'
  backdrop(c, w, h, ad.colors[1], ad.colors[0] + 'cc'); c.globalAlpha = 1
  dots(c, 0, h * 0.55, w, h * 0.45, h * 0.05, ad.colors[2] + '2a', 0.1, 0.9)
  drawings[ad.art](c, w, h, ad.colors)
  const middle = ad.art === 'stars', x = middle ? w * 0.5 : w * 0.755, wide = middle ? w * 0.94 : w * 0.45
  c.shadowColor = '#000000aa'; c.shadowBlur = h * 0.03; c.shadowOffsetY = h * 0.012
  c.textAlign = 'center'; c.textBaseline = 'middle'
  const words = ad.brand.split(' '), lines = middle || ad.brand.length < 11 ? [ad.brand] : words.length > 2 ? [words.slice(0, -1).join(' '), words.at(-1)!] : words
  const size = middle ? h * 0.42 : h * (lines.length > 1 ? 0.24 : 0.32)
  c.fillStyle = ad.colors[2]
  lines.forEach((line, i) => fit(c, line, x, h * 0.4 + (i - (lines.length - 1) / 2) * size * 1.02, wide, size))
  c.fillStyle = '#ffffff'; c.font = `700 ${h * 0.082}px "Avenir Next", "Trebuchet MS", Arial, sans-serif`
  wrap(c, ad.line, wide).forEach((line, i) => c.fillText(line, x, h * (middle ? 0.76 : 0.735) + i * h * 0.095, wide))
  c.restore()
}
/** One of the cast, on a billboard. */
export function drawStarAd(c: Ctx, w: number, h: number, ad: StarAd, picture: Picture | null, seed: number) {
  c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip()
  if (picture) {
    const zoom = Math.max(w / picture.width, h / picture.height), sw = w / zoom, sh = h / zoom
    c.drawImage(picture, (picture.width - sw) / 2, (picture.height - sh) / 2, sw, sh, 0, 0, w, h)
  } else { backdrop(c, w, h, '#1a0a3a', ad.color); burst(c, w * 0.32, h * 0.4, w, 20, '#ffffff22'); hero(c, w * 0.34, h * 0.34, h * 0.2, ad.color, '#e8203f', seed + 2) }
  const shade = c.createLinearGradient(0, h * 0.42, 0, h)
  shade.addColorStop(0, '#0a041800'); shade.addColorStop(0.45, '#0a0418b0'); shade.addColorStop(1, '#0a0418f4')
  c.fillStyle = shade; c.fillRect(0, h * 0.42, w, h * 0.58)
  c.textBaseline = 'middle'; c.textAlign = 'left'
  c.fillStyle = ad.color; fit(c, ad.brand, w * 0.04, h * 0.76, Math.min(w * 0.92, ad.brand.length * h * 0.12), h * 0.19)
  c.fillStyle = '#ffffff'; c.font = `700 ${h * 0.077}px "Avenir Next", "Trebuchet MS", Arial, sans-serif`; c.fillText(ad.line, w * 0.04, h * 0.915, w * 0.92)
  const tag = ad.star; c.font = `900 ${h * 0.08}px ${DISPLAY}`
  const long = c.measureText(tag).width + h * 0.1
  c.fillStyle = ad.color; c.fillRect(w - long - h * 0.05, h * 0.05, long, h * 0.12); c.fillStyle = '#120626'; c.fillText(tag, w - long, h * 0.114)
  c.restore()
}
/** A screen's short answer to a fireball, and the city's to all twelve. */
export function drawShout(c: Ctx, w: number, h: number, text: string, a: string, b: string) {
  c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip()
  c.fillStyle = a; c.fillRect(0, 0, w, h); burst(c, w / 2, h / 2, w, 22, b)
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.strokeStyle = '#120626'; c.lineJoin = 'round'
  c.font = `900 ${h * 0.24}px ${DISPLAY}`
  const lines = wrap(c, text, w * 0.86)
  lines.forEach((line, i) => { const y = h / 2 + (i - (lines.length - 1) / 2) * h * 0.25; c.lineWidth = h * 0.05; c.strokeText(line, w / 2, y, w * 0.92); c.fillText(line, w / 2, y, w * 0.92) })
  c.restore()
}

/** A game's sign, 1024 by 256: what it says and how many of three cat's lives are left. */
export function paintTally(c: Ctx, text: string, lives: number, edge: string) {
  c.save(); c.scale(4 / 3, 4 / 3)
  c.fillStyle = '#120626'; c.fillRect(0, 0, 768, 192); c.strokeStyle = edge; c.lineWidth = 12; c.strokeRect(6, 6, 756, 180)
  c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#ffd23f'; c.font = `900 ${text.length > 12 ? 78 : 120}px ${DISPLAY}`; c.fillText(text, 40, 102, 480)
  for (let i = 0; i < 3; i++) { c.beginPath(); c.fillStyle = i < lives ? '#ff4f9a' : '#3a1f70'; const x = 566 + i * 72; c.arc(x, 104, 24, 0, TAU); c.moveTo(x - 24, 98); c.lineTo(x - 21, 62); c.lineTo(x - 2, 82); c.moveTo(x + 24, 98); c.lineTo(x + 21, 62); c.lineTo(x + 2, 82); c.fill() }
  c.restore()
}
/** The three places' own sheet: a board for each gate, and eight epitaphs. */
export const PLACES_SHEET = 1024
export function placeCell(cell: { sign: number } | { words: number }): Cell { return 'sign' in cell ? [0, cell.sign * 240, 1024, 240] : [cell.words % 4 * 256, 720 + Math.floor(cell.words / 4) * 128, 256, 128] }
export function paintPlaces(c: Ctx, signs: readonly { name: string; line: string }[], epitaphs: readonly string[]) {
  const looks = [['#2a2140', '#b8ffc0', '#8dff9a'], ['#e4f0f2', '#103a4a', '#2f9a3a'], ['#7a3f1a', '#ffe9b0', '#ffb04a']] as const
  c.textAlign = 'center'; c.textBaseline = 'middle'
  signs.forEach(({ name, line }, i) => {
    const [back, ink, edge] = looks[i]!, y = i * 240
    c.fillStyle = back; c.fillRect(0, y, 1024, 240); c.strokeStyle = edge; c.lineWidth = 12; c.strokeRect(12, y + 12, 1000, 216)
    c.fillStyle = ink; c.font = `900 118px ${DISPLAY}`; c.fillText(name, 512, y + 96, 930); c.fillStyle = edge; c.font = '700 44px "Trebuchet MS", Arial, sans-serif'; c.fillText(line, 512, y + 186, 900)
  })
  epitaphs.forEach((words, i) => {
    const x = i % 4 * 256, y = 720 + Math.floor(i / 4) * 128
    c.fillStyle = '#c4b6cc'; c.fillRect(x, y, 256, 128); c.fillStyle = '#4a3a5a'; c.font = `900 36px ${DISPLAY}`
    const split = words.length > 12 ? words.indexOf(' ', Math.floor(words.length / 2) - 2) : -1
    if (split < 0) c.fillText(words, x + 128, y + 66, 236); else { c.fillText(words.slice(0, split), x + 128, y + 42, 236); c.fillText(words.slice(split + 1), x + 128, y + 88, 236) }
  })
}
/** The cafe table's card, while nobody is playing the board game on it. */
export function paintTableCard(c: Ctx, card: { title: string; line: string; note: string }) {
  const w = 1280, h = 800
  c.fillStyle = '#5a2ad0'; c.fillRect(0, 0, w, h); burst(c, w / 2, h * 0.4, w, 26, '#6d3ce0')
  c.strokeStyle = '#ffd23f'; c.lineWidth = 26; c.strokeRect(13, 13, w - 26, h - 26)
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = '#120626'
  c.font = `900 210px ${DISPLAY}`; c.lineWidth = 34; c.strokeText(card.title.toUpperCase(), w / 2, h * 0.36, w - 130); c.fillStyle = '#ff4f9a'; c.fillText(card.title.toUpperCase(), w / 2, h * 0.36, w - 130)
  c.font = `900 92px ${DISPLAY}`; c.lineWidth = 18; c.strokeText(card.line, w / 2, h * 0.62, w - 160); c.fillStyle = '#ffd23f'; c.fillText(card.line, w / 2, h * 0.62, w - 160)
  c.font = '600 38px "Trebuchet MS", Arial, sans-serif'; c.fillStyle = '#ffffff'
  wrap(c, card.note, w - 260).slice(0, 2).forEach((line, i) => c.fillText(line, w / 2, h * 0.79 + i * 48))
}

/** Where each picture sits in a sheet: [x, y, width, height] in pixels. */
export type Cell = [number, number, number, number]
export const SHEET = 2048
/** The two ad sheets. Six big cells first, then small ones; a shout and the finale have cells of their own. */
export const AD_COUNT = STAR_ADS.length + ADS.length
export const AD_CELLS: readonly { sheet: 0 | 1; cell: Cell }[] = [
  ...Array.from({ length: 6 }, (_, i) => ({ sheet: 0 as const, cell: [i % 2 * 1024, Math.floor(i / 2) * 576, 1024, 576] as Cell })),
  ...Array.from({ length: 4 }, (_, i) => ({ sheet: 0 as const, cell: [i * 512, 1728, 512, 288] as Cell })),
  ...Array.from({ length: 28 }, (_, i) => ({ sheet: 1 as const, cell: [i % 4 * 512, Math.floor(i / 4) * 288, 512, 288] as Cell })),
]
/** Which ad has which cell: the biggest go to the cast and the city itself. */
const ORDER = (() => { const stars = STAR_ADS.map((_, i) => i), ads = ADS.map((_, i) => STAR_ADS.length + i), last = ads.pop()!, whiskers = ads.shift()!; return [last, stars[0]!, stars[1]!, whiskers, stars[3]!, stars[8]!, ...stars.filter(i => ![0, 1, 3, 8].includes(i)), ...ads] })()
export const BIG_ADS = 6
export const SHOUT_CELL = AD_COUNT, FINALE_CELL = AD_COUNT + 1
export function paintAds(c: Ctx, sheet: 0 | 1, picture: (signature: string) => Picture | null) {
  ORDER.forEach((ad, slot) => {
    const place = AD_CELLS[slot]!
    if (place.sheet !== sheet) return
    const [x, y, w, h] = place.cell
    c.save(); c.translate(x, y)
    if (ad < STAR_ADS.length) drawStarAd(c, w, h, STAR_ADS[ad]!, picture(STAR_ADS[ad]!.signature), ad); else drawAd(c, w, h, ADS[ad - STAR_ADS.length]!)
    c.restore()
  })
}

const SIGN: Record<Trade, readonly [string, string][]> = {
  cat: [['#ff4f9a', '#fff4e0'], ['#fff0d8', '#d02a70'], ['#5a2ad0', '#ffd23f'], ['#ff9a3d', '#3a1030']],
  hero: [['#1f4fe0', '#ffe04a'], ['#e8283f', '#ffffff'], ['#ffd23f', '#1a2a80'], ['#ffffff', '#d81f3a']],
  villain: [['#1a0a2a', '#8dff5a'], ['#3a1070', '#ff5fd0'], ['#0c2a16', '#d8ff4a'], ['#2a0a14', '#ff5a3d']],
  fame: [['#120626', '#ffd86a'], ['#ff3f8f', '#fff6c8'], ['#0a5a6a', '#ffffff'], ['#ffd86a', '#5a1040']],
}
/** 48 shop signs above, 16 blade signs along the bottom. */
export const signCell = (shop: number): Cell => [shop % 4 * 512, Math.floor(shop / 4) * 128, 512, 128]
export const bladeCell = (blade: number): Cell => [blade * 128, 1536, 128, 512]
export function paintSigns(c: Ctx) {
  c.textAlign = 'center'; c.textBaseline = 'middle'
  SHOPS.forEach((shop, i) => {
    const [x, y, w, h] = signCell(i), [back, ink] = SIGN[shop.trade][(i * 7 + 3) % 4]!
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip()
    c.fillStyle = back; c.fillRect(0, 0, w, h)
    c.strokeStyle = ink; c.lineWidth = 5; c.beginPath(); c.roundRect(7, 7, w - 14, h - 14, 16); c.stroke()
    c.fillStyle = ink
    fit(c, shop.name, w / 2 + 34, 52, w - 116, 66)
    c.font = '700 24px "Avenir Next", "Trebuchet MS", Arial, sans-serif'; c.fillText(shop.line, w / 2 + 34, 100, w - 112)
    if (shop.trade === 'cat') cat(c, 47, 68, 27, ink === '#ffffff' || ink === '#fff4e0' ? '#ffb46a' : ink, { eye: back })
    else if (shop.trade === 'hero') star(c, 46, 64, 32, ink)
    else if (shop.trade === 'villain') { fillOval(c, ink, 46, 60, 26, 28); fillOval(c, back, 36, 58, 7, 9); fillOval(c, back, 56, 58, 7, 9); for (const s of [-1, 1]) { c.fillStyle = ink; shape(c, [[46 + s * 14, 40], [46 + s * 30, 14], [46 + s * 26, 48]]); c.fill() } c.fillStyle = back; c.fillRect(34, 76, 24, 5) }
    else { c.strokeStyle = ink; c.lineWidth = 6; c.strokeRect(22, 40, 48, 48); fillOval(c, ink, 46, 64, 12); c.fillRect(32, 28, 18, 10) }
    c.restore()
  })
  BLADES.forEach(({ word, trade }, i) => {
    const [x, y, w, h] = bladeCell(i), [back, ink] = SIGN[trade][i % 4]!
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip()
    c.fillStyle = back; c.fillRect(0, 0, w, h); c.strokeStyle = ink; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12)
    c.fillStyle = ink
    const letters = [...word], step = (h - 110) / letters.length
    letters.forEach((letter, k) => fit(c, letter, w / 2, 96 + step * (k + 0.5), letter === 'I' ? 26 : 80, Math.min(98, step * 0.94)))
    if (trade === 'cat') cat(c, w / 2, 62, 28, ink, { eye: back }); else star(c, w / 2, 56, 34, ink)
    c.restore()
  })
}

/** 32 shop windows, eight to a trade. */
export const FRONTS = { width: 2048, height: 1024 }
const TRADES: readonly Trade[] = ['cat', 'hero', 'villain', 'fame']
export const frontCell = (trade: Trade, art: number): Cell => { const i = TRADES.indexOf(trade) * 8 + art % 8; return [i % 8 * 256, Math.floor(i / 8) * 256, 256, 256] }
export function paintFronts(c: Ctx) {
  const inside: Record<Trade, [string, string]> = { cat: ['#ffe2b8', '#ff9fb8'], hero: ['#cfe6ff', '#5f8fff'], villain: ['#3a1a5a', '#58c060'], fame: ['#fff0c0', '#ff8fc0'] }
  for (const trade of TRADES) for (let art = 0; art < 8; art++) {
    const [x, y, w, h] = frontCell(trade, art), [light, deep] = inside[trade], roll = dice(TRADES.indexOf(trade) * 100 + art + 7)
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip()
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, light); g.addColorStop(1, deep); c.fillStyle = g; c.fillRect(0, 0, w, h)
    c.fillStyle = '#00000022'; for (const s of [70, 128, 186]) c.fillRect(0, s, 176, 5)
    // On the shelves and in the window: what this trade sells.
    for (let i = 0; i < 9; i++) {
      const px = 22 + i % 3 * 58, py = 66 + Math.floor(i / 3) * 58, tint = ['#ff4f9a', '#5c8dff', '#ffd23f', '#7de05a', '#ff7a3d', '#b04cff'][Math.floor(roll() * 6)]!
      if (trade === 'cat') { if (i % 2) cat(c, px, py - 16, 13, tint); else fillOval(c, tint, px, py - 14, 13) }
      else if (trade === 'hero') { if (i % 2) star(c, px, py - 16, 17, tint); else { c.fillStyle = tint; shape(c, [[px - 6, py - 34], [px + 6, py - 34], [px + 16, py], [px - 16, py]]); c.fill() } }
      else if (trade === 'villain') { if (i % 2) { fillOval(c, tint, px, py - 14, 13); fillOval(c, '#120626', px - 5, py - 16, 3); fillOval(c, '#120626', px + 5, py - 16, 3) } else { c.fillStyle = '#c9c4d8'; c.fillRect(px - 14, py - 14, 28, 14); fillOval(c, '#ff2b3d', px, py - 16, 9, 6) } }
      else { c.fillStyle = tint; c.fillRect(px - 14, py - 34, 28, 34); fillOval(c, '#ffffff', px, py - 20, 8) }
    }
    if (art % 2) { const s = roll() < 0.5 ? 60 : 118; hero(c, s, 116, 22, ['#1f4fe0', '#3a1a5a', '#e8283f', '#0a8a6a'][art >> 1]!, ['#ffd23f', '#ff4f9a', '#7de05a', '#ffffff'][art >> 1]!, art + 20) } else if (trade === 'cat') cat(c, 90, 206, 32, '#ff9f4a', { crown: art % 4 === 0, bored: art % 4 === 2 })
    // Door, handle, frame, poster.
    c.fillStyle = '#2a1a3a'; c.fillRect(180, 40, 70, 216); c.fillStyle = light + 'cc'; c.fillRect(187, 48, 56, 208); c.fillStyle = '#ffd23f'; c.fillRect(192, 146, 6, 34)
    c.fillStyle = '#ffffff'; c.fillRect(198, 70, 36, 26); c.fillStyle = trade === 'villain' ? '#a82020' : '#1f4fe0'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, trade === 'villain' ? 'BEWARE' : trade === 'cat' ? 'PUSH?' : 'OPEN', 216, 84, 32, 18)
    c.fillStyle = '#2a1a3a'; c.fillRect(0, 0, w, 10); c.fillRect(0, h - 14, 180, 14); for (const px of [0, 176, 250]) c.fillRect(px, 0, 7, h)
    c.fillStyle = '#ffffff30'; shape(c, [[20, 10], [70, 10], [10, 240], [-40, 240]]); c.fill()
    c.restore()
  }
}

/** One long strip of news, read from left to right, that meets itself at the ends. */
export const TICKER_SIZE = { width: 4096, height: 64 }
export function paintTicker(c: Ctx) {
  const { width, height } = TICKER_SIZE, text = TICKER.join('   ★   ') + '   ★   '
  c.fillStyle = '#0c0618'; c.fillRect(0, 0, width, height)
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#ffd23f'
  c.font = `900 ${height * 0.72}px ${DISPLAY}`
  c.save(); c.scale(width / c.measureText(text).width, 1); c.fillText(text, 0, height * 0.54); c.restore()
}

/** The streets from above, north at the top: SHEET pixels for the whole city. */
export const GROUND = CITY.half * 2
export function paintGround(c: Ctx) {
  const px = SHEET / GROUND, X = (x: number) => (x + CITY.half) * px, Y = (z: number) => (CITY.half - z) * px
  const rect = (x0: number, z0: number, x1: number, z1: number, color: string) => { c.fillStyle = color; c.fillRect(X(x0), Y(z1), (x1 - x0) * px, (z1 - z0) * px) }
  const roll = dice(44)
  c.fillStyle = '#5c5670'; c.fillRect(0, 0, SHEET, SHEET)
  for (let i = 0; i < 2600; i++) { c.fillStyle = roll() < 0.5 ? '#ffffff0a' : '#0000000e'; c.fillRect(roll() * SHEET, roll() * SHEET, 6 + roll() * 60, 2 + roll() * 9) }
  // Lane lines, then the blocks with their paving.
  const lanes = [-77, -41, 0, 41, 77]
  for (const lane of lanes) for (let t = -CITY.half; t < CITY.half; t += 5) {
    if (lanes.some(o => Math.abs(t + 1.4 - o) < (o ? 7 : 12))) continue
    const wide = lane === 0 ? [-0.35, 0.35] : [0]
    for (const w of wide) { rect(lane + w - 0.1, t, lane + w + 0.1, t + (lane ? 2.6 : 5), '#ffe08a'); rect(t, lane + w - 0.1, t + (lane ? 2.6 : 5), lane + w + 0.1, '#ffe08a') }
  }
  for (const [x0, x1] of BLOCKS) for (const [z0, z1] of BLOCKS) {
    rect(x0, z0, x1, z1, '#b8a9b8')
    for (let t = x0; t < x1; t += 1.5) rect(t, z0, t + 0.06, z1, '#8d8096')
    for (let t = z0; t < z1; t += 1.5) rect(x0, t, x1, t + 0.06, '#8d8096')
    c.strokeStyle = '#e8dce0'; c.lineWidth = 0.3 * px; c.strokeRect(X(x0), Y(z1), (x1 - x0) * px, (z1 - z0) * px)
  }
  const stripes = (x: number, z: number, wide: number, deep: number, count: number, turn: number) => {
    c.save(); c.translate(X(x), Y(z)); c.rotate(turn); c.fillStyle = '#fbf4ec'
    for (let i = 0; i < count; i++) c.fillRect((-wide / 2 + (i + 0.2) * wide / count) * px, -deep / 2 * px, wide / count * 0.55 * px, deep * px)
    c.restore()
  }
  for (const s of [-1, 1]) { stripes(0, s * 12.4, 19, 3.6, 14, 0); stripes(s * 12.4, 0, 19, 3.6, 14, Math.PI / 2) }
  stripes(0, 0, 25, 4, 18, Math.PI / 4); stripes(0, 0, 25, 4, 18, -Math.PI / 4)
  // A star in the middle of the crossing, as big as a house.
  fillOval(c, '#ff4f9a', X(0), Y(0), 5.2 * px); fillOval(c, '#fbf4ec', X(0), Y(0), 4.8 * px); star(c, X(0), Y(0), 4.6 * px, '#ffb52e')
  // Stars set in the pavement down both sides of the avenue.
  for (let t = -104; t <= 104; t += 4) for (const s of [-1, 1]) if (Math.abs(t) > 12) { star(c, X(s * 11), Y(t), 0.75 * px, '#ff7aa8'); star(c, X(t), Y(s * 11), 0.75 * px, '#ffcf5a') }
  // Paw prints go for a walk through the cat quarter.
  for (let i = 0; i < 130; i++) { const x = -100 + i * 0.68, z = -41 + Math.sin(i * 0.16) * 2.6 + (i % 2) * 0.9; for (const [dx, dz, r] of [[0, 0, 0.26], [-0.26, 0.3, 0.11], [0, 0.4, 0.11], [0.26, 0.3, 0.11]] as const) fillOval(c, '#ff9fd0', X(x + dz), Y(z + dx), r * px) }
  // The park's grass and pond, the cafe's tiles, the theatre's carpet.
  const [px0, px1] = BLOCKS[1]!, [pz0, pz1] = BLOCKS[4]!
  rect(px0 + 1.5, pz0 + 1.5, px1 - 1.5, pz1 - 1.5, '#6fae6a'); fillOval(c, '#e8d8b8', X(-59), Y(59), 6 * px); fillOval(c, '#58b8d8', X(-52.5), Y(52), 4.2 * px, 3 * px); fillOval(c, '#8fe0ee', X(-53), Y(52.6), 2.4 * px, 1.4 * px)
  for (let i = 0; i < 240; i++) fillOval(c, i % 3 ? '#ffc0dc' : '#8fd08a', X(-71 + roll() * 24), Y(47 + roll() * 24), 0.14 * px)
  for (let i = 0; i < 17; i++) for (let k = 0; k < 17; k++) if (i > 6 || k > 6) { const x = 10.6 + i * 1.5, z = -36 + k * 1.5; rect(x, z, x + 1.5, z + 1.5, (i + k) % 2 ? '#ffe6cc' : '#ff9fb8') }
  rect(38, -61, 46.6, -57, '#c0203a'); rect(36, -61.4, 46.6, -61, '#ffd86a'); rect(36, -57, 46.6, -56.6, '#ffd86a')
  c.fillStyle = '#6a5a70'; for (const [x, y, w, h] of [[0, 0, SHEET, 3], [0, SHEET - 3, SHEET, 3], [0, 0, 3, SHEET], [SHEET - 3, 0, 3, SHEET]] as const) c.fillRect(x, y, w, h)
}

/** Dusk all the way round: `width` is the compass from north through east, `height` from just under the horizon to straight up. */
export const DUSK = { width: 2048, height: 1024, low: -0.12 }
export function paintDusk(c: Ctx) {
  const { width: w, height: h, low } = DUSK, roll = dice(9), Y = (e: number) => h * (1 - (e - low) / (1 - low))
  const g = c.createLinearGradient(0, Y(low), 0, 0)
  const at = (e: number) => (e - low) / (1 - low)
  for (const [e, color] of [[low, '#d98a86'], [0, '#ffb27a'], [0.05, '#ff9a80'], [0.13, '#e8709a'], [0.26, '#a653b4'], [0.45, '#5f3fae'], [0.7, '#34267c'], [1, '#1b1450']] as const) g.addColorStop(at(e), color)
  c.fillStyle = g; c.fillRect(0, 0, w, h)
  // The sun has just gone, in the west-north-west.
  for (const sx of [w * 0.79, w * -0.21]) {
    const glow = c.createRadialGradient(sx, Y(0.02), 10, sx, Y(0.02), w * 0.3)
    glow.addColorStop(0, '#fff0b8ee'); glow.addColorStop(0.2, '#ffc070a0'); glow.addColorStop(1, '#ff906000')
    c.fillStyle = glow; c.fillRect(0, 0, w, h)
  }
  for (let i = 0; i < 420; i++) { const e = 0.3 + roll() ** 0.7 * 0.7; c.globalAlpha = (e - 0.25) * (0.3 + roll() * 0.7); fillOval(c, roll() < 0.8 ? '#ffffff' : '#ffd8a0', roll() * w, Y(e), 0.6 + roll() * 1.3) }
  c.globalAlpha = 1
  // Long clouds, lit from below, drawn twice so that they meet behind you.
  for (let i = 0; i < 30; i++) {
    const x = roll() * w, e = 0.07 + roll() ** 1.6 * 0.42, long = 120 + roll() * 300, west = Math.max(0, Math.cos((x / w - 0.79) * TAU))
    for (let k = 0; k < 26; k++) {
      const px = x + (roll() - 0.5) * long * 1.7, py = Y(e) + (roll() - 0.5) * 24, r = (14 + roll() * 34) * (1 - Math.abs(px - x) / long / 1.1)
      if (r <= 2) continue
      for (const wrapX of [-w, 0, w]) {
        c.globalAlpha = 0.16; fillOval(c, '#4a2f86', px + wrapX, py, r * 2.2, r * 0.5)
        c.globalAlpha = 0.1 + 0.16 * west; fillOval(c, west > 0.5 ? '#ffc890' : '#ff8fb8', px + wrapX, py + r * 0.36, r * 1.9, r * 0.2)
      }
    }
  }
  c.globalAlpha = 1
  // A bigger city yet, on the horizon, with its lights coming on.
  for (const [shade, tall, light] of [['#a85f92', 0.1, '#ffd8a0'], ['#7a4a8c', 0.065, '#ffe6b0']] as const) for (let x = 0; x < w;) {
    const wide = 10 + roll() * 34, e = tall * (0.35 + roll() * 0.8)
    c.fillStyle = shade; c.fillRect(x, Y(e), wide, Y(low) - Y(e))
    c.fillStyle = light; for (let i = 0; i < wide * e * 9; i++) c.fillRect(x + 2 + roll() * (wide - 5), Y(e) + 4 + roll() * (Y(0) - Y(e)), 1.6, 2.2)
    x += wide + roll() * 8
  }
}
