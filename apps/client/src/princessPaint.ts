// The two pictures of the bridge that are written rather than modelled: what is on the desk, and
// what is seen through its gate in the hall.
import { BUTTONS, CREW, LILT, NAMES } from '../../../packages/space-princess/plan.ts'
import type { ButtonId } from '../../../packages/space-princess/plan.ts'
import type { Stage } from '../../../packages/space-princess/flight.ts'
import type { Line } from '../../../packages/space-princess/lines.ts'
import { RAINBOW, heartLine } from '../../../packages/space-princess/shapes.ts'
import { broken } from './labPaint'

type C = CanvasRenderingContext2D
export const DESK_SIZE = { wide: 1024, high: 512 } as const
export type DeskLook = { stage: Stage; hearts: number; of: number; charge: number; freed: number; boss: number | null; phase: number; line: Line | null; over: ButtonId | null; calm: boolean; sound: boolean; shield: number; worn: boolean; best: string | null; sure: ButtonId | null }
const INK = '#120f22', GLASS = '#1b1732', CREAM = '#ffeede', CORAL = '#e0707f', AMBER = '#ffb52e', MOON = '#7fe9f0', QUIET = '#3a3458', FACE = '"Trebuchet MS", ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'
const trace = (c: C, line: readonly (readonly [number, number])[], x: number, y: number) => { c.beginPath(); line.forEach(([a, b], i) => i ? c.lineTo(x + a, y - b) : c.moveTo(x + a, y - b)); c.closePath() }
const rounded = (c: C, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r) }
const bow = (c: C, x0: number, x1: number) => { const g = c.createLinearGradient(x0, 0, x1, 0); RAINBOW.forEach((hex, i) => g.addColorStop(i / (RAINBOW.length - 1), hex)); return g }
/** Words with a dark line round them, so that they read on anything. */
function word(c: C, text: string, x: number, y: number, size: number, fill: string | CanvasGradient, line = size * 0.2, wide?: number) { c.font = `900 ${size}px ${FACE}`; c.lineJoin = 'round'; c.lineWidth = line; c.strokeStyle = INK; c.strokeText(text, x, y, wide); c.fillStyle = fill; c.fillText(text, x, y, wide) }

const GO: Record<Stage, string> = { ready: 'Launch', flying: 'Restart', freed: 'Fly again', downed: 'Try again' }
function goal(l: DeskLook): string {
  if (l.stage === 'ready') return l.best ?? 'Free the Pearl Seahorse'
  if (l.stage === 'freed') return 'Everybody is free!'
  if (l.stage === 'downed') return 'Adrift, and all right'
  return l.boss === null ? 'Break the collars' : l.phase === 1 ? 'Shoot the seahorse' : l.phase === 2 ? 'Free the pink pod' : 'Break the gold collar'
}
export function paintDesk(c: C, l: DeskLook) {
  const { wide: W, high: H } = DESK_SIZE, g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#231d40'); g.addColorStop(1, '#100d1f'); c.fillStyle = g; c.fillRect(0, 0, W, H)
  // Dark glass, ruled like a chart.
  c.fillStyle = '#7fe9f012'; for (let y = 32; y < H; y += 32) c.fillRect(0, y, W, 2); for (let x = 32; x < W; x += 32) c.fillRect(x, 0, 2, H)
  c.textBaseline = 'middle'; c.textAlign = 'left'
  // Hearts, then what is saved up, then who is free.
  for (let i = 0; i < l.of; i++) { trace(c, heartLine(24), 46 + i * 54, 46); c.fillStyle = i < l.hearts ? '#ff6a78' : INK; c.fill(); c.lineWidth = 5; c.strokeStyle = i < l.hearts ? CREAM : '#6a6288'; c.stroke() }
  rounded(c, 330, 26, 330, 40, 20); c.fillStyle = INK; c.fill(); if (l.charge > 0.03) { rounded(c, 336, 32, Math.max(28, 318 * l.charge), 28, 14); c.fillStyle = bow(c, 336, 654); c.fill() } c.textAlign = 'center'; word(c, l.charge >= 1 ? 'FULL! LET GO' : 'CHARGE', 495, 47, 23, CREAM, 6)
  c.textAlign = 'left'; const ready = l.shield <= 0; rounded(c, 682, 26, 148, 40, 20); c.fillStyle = ready ? '#2f9aa8' : INK; c.fill(); c.textAlign = 'center'; word(c, ready ? 'SHIELD' : 'shield…', 756, 47, 23, CREAM, 6); c.textAlign = 'right'; word(c, `${l.freed} free`, W - 26, 47, 34, MOON, 8)
  // What to do, or how the seahorse is.
  c.textAlign = 'left'; if (l.boss !== null && l.stage === 'flying') { rounded(c, 26, 84, W - 52, 44, 22); c.fillStyle = INK; c.fill(); rounded(c, 32, 90, Math.max(32, (W - 64) * l.boss), 32, 16); c.fillStyle = bow(c, 32, W - 32); c.fill(); for (const k of [1 / 3, 2 / 3]) { c.fillStyle = INK; c.fillRect(32 + (W - 64) * k - 3, 88, 6, 36) } c.textAlign = 'center'; word(c, goal(l), W / 2, 107, 32, CREAM, 8) } else { c.textAlign = 'center'; word(c, goal(l), W / 2, 107, 42, AMBER, 8) }
  // Who speaks, and what they say.
  rounded(c, 26, 142, W - 52, 146, 26); c.fillStyle = GLASS; c.fill(); c.lineWidth = 5; const who = l.line, color = !who ? CORAL : who.who === 'lilt' ? LILT.color : CREW.find(x => x.id === who.who)!.color; c.strokeStyle = color; c.stroke()
  if (who) { c.textAlign = 'left'; word(c, NAMES[who.who], 50, 172, 32, color, 8); c.font = `700 31px ${FACE}`; c.fillStyle = CREAM; broken(c, who.text, W - 104).slice(0, 2).forEach((row, i) => c.fillText(row, 50, 213 + i * 40, W - 100)) }
  // The buttons.
  for (const b of BUTTONS) {
    const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H, over = l.over === b.id, main = b.id === 'go' && l.stage !== 'flying', on = b.id === 'calm' ? l.calm : b.id === 'sound' ? l.sound : false
    rounded(c, x, y + 8, w, h - 8, 32); c.fillStyle = INK; c.fill(); rounded(c, x, over ? y + 4 : y, w, h - 12, 32); c.fillStyle = main ? CORAL : on ? '#2f9aa8' : b.id === 'leave' ? '#a8642a' : QUIET; c.fill(); c.lineWidth = over ? 11 : 4; c.strokeStyle = over ? CREAM : main ? '#ffc0b8' : '#8b84a6'; c.stroke()
    const mid = x + w / 2, top = y + h / 2 - 6 + (over ? 4 : 0); c.textAlign = 'center'
    if (b.id === 'go') word(c, l.sure === 'go' ? 'Sure?' : GO[l.stage], mid, top + 2, main ? 64 : 46, CREAM, 10, w - 30)
    else { word(c, b.id === 'calm' ? 'Gentle' : b.id === 'sound' ? 'Sound' : l.sure === 'leave' ? 'Sure?' : 'Leave', mid, top - (b.id === 'leave' ? 0 : 20), 38, CREAM, 8, w - 24); if (b.id !== 'leave') word(c, on ? 'on' : 'off', mid, top + 26, 34, on ? CREAM : '#b9b2d0', 7) }
  }
}

/** The gate in the hall: the viewport from behind the chair, with the seahorse in it. */
export function paintBridgeGate(c: C, W: number, H: number, band: number, detail: string) {
  const g = c.createLinearGradient(0, band, 0, H); g.addColorStop(0, '#10122a'); g.addColorStop(0.35, '#3a2a5c'); g.addColorStop(0.64, '#a8709c'); g.addColorStop(0.69, '#d5a7cb'); g.addColorStop(0.7, '#1a2340'); g.addColorStop(1, '#0d0f20'); c.fillStyle = g; c.fillRect(0, 0, W, H)
  const mid = W / 2, sea = band + (H - band) * 0.69, s = W / 768, d = (i: number, n: number) => { const v = Math.sin(i * 91.7 + n * 37.3) * 43758.5; return v - Math.floor(v) }, line = (w: number, hex: string) => { c.lineWidth = w * s; c.strokeStyle = hex; c.lineCap = c.lineJoin = 'round'; c.stroke() }
  for (let i = 0; i < 120; i++) { c.beginPath(); c.arc(d(i, 2) * W, band + d(i, 3) * (sea - band) * 0.75, (0.6 + d(i, 1) ** 4 * 2.6) * s, 0, 7); c.fillStyle = ['#ffeede', '#c4ecff', '#ffd9c4'][i % 3]!; c.globalAlpha = 0.35 + 0.65 * d(i, 5); c.fill() } c.globalAlpha = 1
  // The moon and its ring, and far land.
  const mx = mid - 205 * s, my = band + (sea - band) * 0.34, r = 92 * s, shade = c.createLinearGradient(mx - r, my - r, mx + r, my + r); shade.addColorStop(0, '#b8f4f2'); shade.addColorStop(0.45, '#4fb0bb'); shade.addColorStop(1, '#152f4c')
  const ring = (from: number, to: number) => { for (const [k, hex] of [[1.95, '#9fd8d6'], [1.72, '#d9a2c0'], [1.5, '#5b6f96']] as const) { c.beginPath(); c.ellipse(mx, my, r * k, r * k * 0.24, -0.16, from, to); line(7, hex) } }
  ring(Math.PI, Math.PI * 2); c.beginPath(); c.arc(mx, my, r, 0, 7); c.fillStyle = shade; c.fill(); c.save(); c.clip(); for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(mx, my - r * 0.7 + i * r * 0.36, r * 1.2, r * 0.07, -0.12, 0, 7); c.fillStyle = '#e8fbf633'; c.fill() } c.restore(); ring(0, Math.PI)
  for (const [high, hex] of [[46, '#b77fa6'], [26, '#85507c']] as const) { c.beginPath(); c.moveTo(0, sea); for (let x = 0; x <= 24; x++) c.lineTo(x / 24 * W, sea - (0.25 + 0.75 * d(x, high)) * high * s); c.lineTo(W, sea); c.closePath(); c.fillStyle = hex; c.fill() }
  // Two coral roads over the water, one behind the other.
  const road = (x: number, wide: number, high: number, thick: number, dark: string, lit: string) => { const arch = (off: number) => { c.beginPath(); c.moveTo(x - wide + off, sea + 26 * s); c.bezierCurveTo(x - wide * 0.86 + off, sea - high * 1.28, x + wide * 0.86 + off, sea - high * 1.28, x + wide + off, sea + 26 * s) }; arch(0); line(thick, dark); arch(-thick * 0.14 * s); line(thick * 0.62, lit) }
  road(mid + 190 * s, 150 * s, 170 * s, 24, '#7d4567', '#a8647e'); road(mid + 70 * s, 330 * s, 400 * s, 58, '#6e2f48', '#d9717f')
  const deep = c.createLinearGradient(0, sea, 0, H); deep.addColorStop(0, '#584060'); deep.addColorStop(0.12, '#232848'); deep.addColorStop(1, '#0c0e1e'); c.fillStyle = deep; c.fillRect(0, sea, W, H - sea); for (let i = 0; i < 40; i++) { const y = sea + (4 + i * 7) * s, w = (24 + d(i, 7) * 90) * s, x = i % 2 ? mx + (d(i, 8) - 0.5) * 130 * s : d(i, 9) * W; c.fillStyle = i % 2 ? '#7fe9f070' : '#d5a7cb30'; rounded(c, x - w, y, w * 2, 3 * s, 2 * s); c.fill() }
  // Somebody very large, in a collar: a tail in a coil, a neck, a long face and a crown.
  const coil = () => { c.beginPath(); c.moveTo(mid + 128 * s, sea - 222 * s); c.bezierCurveTo(mid + 190 * s, sea - 130 * s, mid + 70 * s, sea - 70 * s, mid + 128 * s, sea + 6 * s); c.bezierCurveTo(mid + 190 * s, sea + 76 * s, mid + 330 * s, sea + 20 * s, mid + 300 * s, sea - 84 * s); c.bezierCurveTo(mid + 276 * s, sea - 160 * s, mid + 186 * s, sea - 130 * s, mid + 206 * s, sea - 62 * s) }, ringed = (w: number, hex: string, on: number, off: number) => { coil(); c.setLineDash([on * s, off * s]); c.lineWidth = w * s; c.strokeStyle = hex; c.lineCap = 'butt'; c.stroke(); c.setLineDash([]) }
  ringed(98, '#3f8f8a', 7, 11); coil(); line(80, '#7a4a60'); coil(); line(66, '#f0c4bd'); ringed(66, '#7a4a60', 3, 15)
  const head = () => { c.beginPath(); c.moveTo(mid + 140 * s, sea - 236 * s); c.quadraticCurveTo(mid + 80 * s, sea - 250 * s, mid + 20 * s, sea - 204 * s) }; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(mid + (116 + i * 9) * s, sea - 262 * s); c.lineTo(mid + (126 + i * 19) * s, sea - (326 - i * 13) * s); line(9, i % 2 ? '#ff9db4' : '#c8506f') } head(); line(72, '#3c5f6c'); head(); line(56, '#6fa9a8'); c.beginPath(); c.moveTo(mid + 52 * s, sea - 214 * s); c.lineTo(mid + 14 * s, sea - 196 * s); line(30, '#f0c4bd')
  c.beginPath(); c.arc(mid + 102 * s, sea - 246 * s, 15 * s, 0, 7); c.fillStyle = AMBER; c.fill(); line(5, '#2c2438'); c.beginPath(); c.arc(mid + 99 * s, sea - 246 * s, 7 * s, 0, 7); c.fillStyle = '#1a1020'; c.fill(); c.beginPath(); c.arc(mid + 96 * s, sea - 250 * s, 2.6 * s, 0, 7); c.fillStyle = '#fff'; c.fill()
  c.beginPath(); c.ellipse(mid + 140 * s, sea - 150 * s, 50 * s, 15 * s, 0.12, 0, 7); line(20, '#2c2438'); line(13, AMBER)
  // The edge of the desk, and the back of the chair, ears and all.
  c.beginPath(); c.ellipse(mid, H + 46 * s, W * 0.56, 150 * s, 0, 0, 7); c.fillStyle = GLASS; c.fill(); line(16, CORAL); line(3, CREAM)
  for (const k of [-1, 1]) { c.beginPath(); c.moveTo(mid + k * 40 * s, H - 206 * s); c.lineTo(mid + k * 92 * s, H - 296 * s); c.lineTo(mid + k * 130 * s, H - 190 * s); c.closePath(); c.fillStyle = CORAL; c.fill(); line(7, '#6e2f48'); c.beginPath(); c.moveTo(mid + k * 66 * s, H - 212 * s); c.lineTo(mid + k * 92 * s, H - 262 * s); c.lineTo(mid + k * 110 * s, H - 206 * s); c.closePath(); c.fillStyle = '#ffc0b8'; c.fill() }
  rounded(c, mid - 136 * s, H - 226 * s, 272 * s, 300 * s, 54 * s); c.fillStyle = '#a83c5c'; c.fill(); line(12, CORAL); for (let y = 0; y < 3; y++) for (let x = -2; x <= 2; x++) { c.beginPath(); c.arc(mid + (x * 46 + y % 2 * 23 - 11) * s, H - (170 - y * 52) * s, 6 * s, 0, 7); c.fillStyle = '#6e2f48'; c.fill() }
  // Its name, over the beam.
  c.fillStyle = INK; c.fillRect(0, 0, W, band); c.textAlign = 'center'; c.textBaseline = 'middle'; word(c, 'Space Princess VR', mid, band * 0.33, band * 0.38, bow(c, mid - W * 0.42, mid + W * 0.42), band * 0.09, W * 0.94); c.font = `700 ${band * 0.19}px ${FACE}`; c.fillStyle = CREAM; c.fillText(detail, mid, band * 0.66, W * 0.94)
}
