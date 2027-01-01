// The two pictures of the bridge that are written rather than modelled: what is on the desk, and
// what is seen through its gate in the hall.
import { BUTTONS, CREW, LILT, NAMES } from '../../../packages/space-princess/plan.ts'
import type { ButtonId } from '../../../packages/space-princess/plan.ts'
import type { Stage } from '../../../packages/space-princess/flight.ts'
import type { Line } from '../../../packages/space-princess/lines.ts'
import { RAINBOW, heartLine, starLine } from '../../../packages/space-princess/shapes.ts'
import { broken } from './labPaint'

type C = CanvasRenderingContext2D
export const DESK_SIZE = { wide: 1024, high: 512 } as const
export type DeskLook = { stage: Stage; hearts: number; of: number; charge: number; freed: number; boss: number | null; phase: number; line: Line | null; over: ButtonId | null; calm: boolean; sound: boolean; shield: number; worn: boolean; best: string | null; sure: ButtonId | null }
const INK = '#150a33', FACE = '"Trebuchet MS", ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'
const trace = (c: C, line: readonly (readonly [number, number])[], x: number, y: number) => { c.beginPath(); line.forEach(([a, b], i) => i ? c.lineTo(x + a, y - b) : c.moveTo(x + a, y - b)); c.closePath() }
const rounded = (c: C, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r) }
const bow = (c: C, x0: number, x1: number) => { const g = c.createLinearGradient(x0, 0, x1, 0); RAINBOW.forEach((hex, i) => g.addColorStop(i / (RAINBOW.length - 1), hex)); return g }
/** Words with an ink line round them, as on a sticker. */
function word(c: C, text: string, x: number, y: number, size: number, fill: string | CanvasGradient, line = size * 0.2, wide?: number) { c.font = `900 ${size}px ${FACE}`; c.lineJoin = 'round'; c.lineWidth = line; c.strokeStyle = INK; c.strokeText(text, x, y, wide); c.fillStyle = fill; c.fillText(text, x, y, wide) }

const GO: Record<Stage, string> = { ready: 'Launch', flying: 'Restart', freed: 'Fly again', downed: 'Try again' }
function goal(l: DeskLook): string {
  if (l.stage === 'ready') return l.best ?? 'Free the Pearl Seahorse'
  if (l.stage === 'freed') return 'Everybody is free!'
  if (l.stage === 'downed') return 'Adrift, and all right'
  return l.boss === null ? 'Break the collars' : l.phase === 1 ? 'Shoot the seahorse' : l.phase === 2 ? 'Free the pink pod' : 'Break the gold collar'
}
export function paintDesk(c: C, l: DeskLook) {
  const { wide: W, high: H } = DESK_SIZE, g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#2b0f6e'); g.addColorStop(0.5, '#4a1c9e'); g.addColorStop(1, '#8a1f92'); c.fillStyle = g; c.fillRect(0, 0, W, H)
  c.fillStyle = '#ffffff10'; for (let y = 0; y < H; y += 26) for (let x = y / 26 % 2 * 13; x < W; x += 26) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill() }
  c.textBaseline = 'middle'; c.textAlign = 'left'
  // Hearts, then what is saved up, then who is free.
  for (let i = 0; i < l.of; i++) { trace(c, heartLine(24), 46 + i * 54, 46); c.fillStyle = i < l.hearts ? '#ff3d7f' : '#1b0b45'; c.fill(); c.lineWidth = 6; c.strokeStyle = i < l.hearts ? '#fff0fb' : '#7c55c9'; c.stroke() }
  rounded(c, 330, 26, 330, 40, 20); c.fillStyle = INK; c.fill(); if (l.charge > 0.03) { rounded(c, 336, 32, Math.max(28, 318 * l.charge), 28, 14); c.fillStyle = bow(c, 336, 654); c.fill() } c.textAlign = 'center'; word(c, l.charge >= 1 ? 'FULL! LET GO' : 'CHARGE', 495, 47, 23, '#fff', 6)
  c.textAlign = 'left'; const ready = l.shield <= 0; rounded(c, 682, 26, 148, 40, 20); c.fillStyle = ready ? '#35e0ff' : INK; c.fill(); c.textAlign = 'center'; word(c, ready ? 'SHIELD' : 'shield…', 756, 47, 23, '#fff', 6); c.textAlign = 'right'; word(c, `${l.freed} free`, W - 26, 47, 34, '#a6ff4d', 8)
  // What to do, or how the seahorse is.
  c.textAlign = 'left'; if (l.boss !== null && l.stage === 'flying') { rounded(c, 26, 84, W - 52, 44, 22); c.fillStyle = INK; c.fill(); rounded(c, 32, 90, Math.max(32, (W - 64) * l.boss), 32, 16); c.fillStyle = bow(c, 32, W - 32); c.fill(); for (const k of [1 / 3, 2 / 3]) { c.fillStyle = INK; c.fillRect(32 + (W - 64) * k - 3, 88, 6, 36) } c.textAlign = 'center'; word(c, goal(l), W / 2, 107, 32, '#fff', 8) } else { c.textAlign = 'center'; word(c, goal(l), W / 2, 107, 42, '#ffe23d', 10) }
  // Who speaks, and what they say.
  rounded(c, 26, 142, W - 52, 146, 26); c.fillStyle = '#fff4fd'; c.fill(); c.lineWidth = 7; const who = l.line, color = !who ? '#ff8fd0' : who.who === 'lilt' ? LILT.color : CREW.find(x => x.id === who.who)!.color; c.strokeStyle = color; c.stroke()
  if (who) { c.textAlign = 'left'; word(c, NAMES[who.who], 50, 172, 32, color, 8); c.font = `700 31px ${FACE}`; c.fillStyle = INK; broken(c, who.text, W - 104).slice(0, 2).forEach((row, i) => c.fillText(row, 50, 213 + i * 40, W - 100)) }
  // The buttons.
  for (const b of BUTTONS) {
    const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H, over = l.over === b.id, main = b.id === 'go' && l.stage !== 'flying', on = b.id === 'calm' ? l.calm : b.id === 'sound' ? l.sound : false
    rounded(c, x, y + 8, w, h - 8, 32); c.fillStyle = INK; c.fill(); rounded(c, x, over ? y + 4 : y, w, h - 12, 32); c.fillStyle = main ? '#ff3da8' : on ? '#35d8ff' : b.id === 'leave' ? '#ff9a2e' : '#7b46d6'; c.fill(); c.lineWidth = over ? 11 : 6; c.strokeStyle = over ? '#ffffff' : '#ffd0ef'; c.stroke()
    const mid = x + w / 2, top = y + h / 2 - 6 + (over ? 4 : 0); c.textAlign = 'center'
    if (b.id === 'go') word(c, l.sure === 'go' ? 'Sure?' : GO[l.stage], mid, top + 2, main ? 64 : 46, '#fff', 14, w - 30)
    else { word(c, b.id === 'calm' ? 'Gentle' : b.id === 'sound' ? 'Sound' : l.sure === 'leave' ? 'Sure?' : 'Leave', mid, top - (b.id === 'leave' ? 0 : 20), 38, '#fff', 10, w - 24); if (b.id !== 'leave') word(c, on ? 'on' : 'off', mid, top + 26, 34, on ? '#fff' : '#d9c2ff', 8) }
  }
}

/** The gate in the hall: the viewport from behind the chair, with the seahorse in it. */
export function paintBridgeGate(c: C, W: number, H: number, band: number, detail: string) {
  const g = c.createLinearGradient(0, band, 0, H); g.addColorStop(0, '#150742'); g.addColorStop(0.4, '#5b1ba3'); g.addColorStop(0.68, '#ff5c93'); g.addColorStop(0.7, '#2a1a90'); g.addColorStop(1, '#140a4a'); c.fillStyle = g; c.fillRect(0, 0, W, H)
  const mid = W / 2, sea = band + (H - band) * 0.69
  for (let i = 0; i < 70; i++) { const d = (n: number) => { const s = Math.sin(i * 91.7 + n * 37.3) * 43758.5; return s - Math.floor(s) }; trace(c, starLine(4 + d(1) * 11, 4, 0.26), d(2) * W, band + d(3) * (sea - band) * 0.7); c.fillStyle = ['#fff', '#8ff0ff', '#ffc4f0'][i % 3]!; c.fill() }
  c.save(); c.beginPath(); c.rect(0, band, W, sea - band); c.clip(); RAINBOW.forEach((hex, i) => { c.beginPath(); c.arc(mid, sea + 40, W * 0.47 - i * W * 0.026, 0, 7); c.lineWidth = W * 0.028; c.strokeStyle = hex; c.stroke() }); c.restore()
  // Somebody very large, looking in.
  const s = W / 768, line = (w: number, hex: string) => { c.lineWidth = w * s; c.strokeStyle = hex; c.lineCap = c.lineJoin = 'round'; c.stroke() }, neck = () => { c.beginPath(); c.moveTo(mid + 250 * s, sea + 60 * s); c.bezierCurveTo(mid + 330 * s, sea - 130 * s, mid + 60 * s, sea - 60 * s, mid + 90 * s, sea - 210 * s); c.quadraticCurveTo(mid + 100 * s, sea - 290 * s, mid - 10 * s, sea - 285 * s) }
  for (let i = 0; i < 9; i++) { const a = -0.5 + i * 0.24; c.beginPath(); c.moveTo(mid + (40 + i * 7) * s, sea - (300 - i * 9) * s); c.lineTo(mid + (40 + i * 7 + Math.sin(a) * 100) * s, sea - (300 - i * 9 + Math.cos(a) * 92) * s); line(34, INK); line(20, ['#ffe23d', '#ff62d2'][i % 2]!) }
  neck(); line(122, INK); neck(); line(104, '#8f4dff'); neck(); line(46, '#d9a0ff')
  const head = () => { c.beginPath(); c.moveTo(mid + 40 * s, sea - 268 * s); c.lineTo(mid - 120 * s, sea - 232 * s) }; head(); line(118, INK); head(); line(100, '#8f4dff'); c.beginPath(); c.moveTo(mid - 60 * s, sea - 222 * s); c.lineTo(mid - 128 * s, sea - 210 * s); line(38, '#ffb7ec')
  c.beginPath(); c.ellipse(mid - 6 * s, sea - 284 * s, 30 * s, 34 * s, 0, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 8 * s; c.strokeStyle = INK; c.stroke(); c.beginPath(); c.ellipse(mid - 15 * s, sea - 282 * s, 15 * s, 21 * s, 0, 0, 7); c.fillStyle = INK; c.fill(); c.beginPath(); c.arc(mid - 20 * s, sea - 291 * s, 6 * s, 0, 7); c.fillStyle = '#fff'; c.fill()
  c.beginPath(); c.ellipse(mid + 78 * s, sea - 176 * s, 74 * s, 24 * s, 0.1, 0, 7); c.lineWidth = 30 * s; c.strokeStyle = INK; c.stroke(); c.lineWidth = 17 * s; c.strokeStyle = '#ffd23a'; c.stroke()
  c.fillStyle = '#2a1a90'; c.fillRect(0, sea, W, H - sea); for (let i = 0; i < 26; i++) { c.fillStyle = RAINBOW[i % 7]! + 'b0'; const y = sea + 10 * s + i * 11 * s, w = (40 + (i * 53) % 120) * s; rounded(c, mid - w + ((i * 97) % 160 - 80) * s, y, w * 2, 5 * s, 3 * s); c.fill() }
  // The back of the chair, ears and all, and the desk.
  c.beginPath(); c.ellipse(mid, H + 20 * s, W * 0.52, 150 * s, 0, 0, 7); c.fillStyle = INK; c.fill(); c.lineWidth = 12 * s; c.strokeStyle = bow(c, 0, W); c.stroke()
  for (const k of [-1, 1]) { c.beginPath(); c.moveTo(mid + k * 40 * s, H - 230 * s); c.lineTo(mid + k * 92 * s, H - 322 * s); c.lineTo(mid + k * 132 * s, H - 214 * s); c.closePath(); c.fillStyle = '#ff5db4'; c.fill(); line(10, INK) } rounded(c, mid - 138 * s, H - 250 * s, 276 * s, 300 * s, 60 * s); c.fillStyle = '#ff5db4'; c.fill(); line(10, INK); trace(c, heartLine(62 * s), mid, H - 120 * s); c.fillStyle = '#ffe23d'; c.fill(); line(8, INK)
  // Its name, over the beam.
  c.fillStyle = '#1b0b45'; c.fillRect(0, 0, W, band); c.textAlign = 'center'; c.textBaseline = 'middle'; word(c, 'Space Princess VR', mid, band * 0.33, band * 0.38, bow(c, mid - W * 0.42, mid + W * 0.42), band * 0.09, W * 0.94); c.font = `700 ${band * 0.19}px ${FACE}`; c.fillStyle = '#ffe3f8'; c.fillText(detail, mid, band * 0.66, W * 0.94)
}
