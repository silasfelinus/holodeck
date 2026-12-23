// Everything written or painted for the Space Couch (t-050, t-138): the TV,
// the little screen in the armrest, the cards you answer, and the picture in
// the hub's doorway. Plain canvas drawing; spaceCouchRoom.ts owns the textures.
import { captionLines } from './cinemaLayout.ts'
import { face, red } from '../../../packages/space-couch/casino.ts'
import type { Card } from '../../../packages/space-couch/casino.ts'
import type { Panel } from '../../../packages/space-couch/cosmos.ts'
import { ENCOUNTERS } from '../../../packages/space-couch/encounters.ts'
import type { Trip } from '../../../packages/space-couch/encounters.ts'
import { BELT, WORLDS } from '../../../packages/space-couch/places.ts'
import type { Vec3 } from '../../../packages/space-couch/sculpt.ts'
import type { Flight } from '../../../packages/space-couch/voyage.ts'

type Ctx = CanvasRenderingContext2D
const FONT = '"Trebuchet MS", "Segoe UI", sans-serif'
const spread = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }

function starField(ctx: Ctx, w: number, h: number, count: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#0a0b24'); sky.addColorStop(0.6, '#33175a'); sky.addColorStop(1, '#7c2a5e')
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#ffffff'
  for (let i = 0; i < count; i++) { ctx.globalAlpha = 0.3 + 0.7 * spread(i + 0.3); const s = 1 + 3 * spread(i + 0.6) ** 4; ctx.fillRect(spread(i) * w, spread(i + 0.9) * h, s, s) }
  ctx.globalAlpha = 1
}
/** The red couch in its bubble, `size` pixels wide, middle at x, y. */
function couchArt(ctx: Ctx, x: number, y: number, size: number) {
  const u = size / 10, box = (bx: number, by: number, bw: number, bh: number, r: number, tone: string) => { ctx.fillStyle = tone; ctx.beginPath(); ctx.roundRect(x + bx * u, y + by * u, bw * u, bh * u, r * u); ctx.fill() }
  ctx.fillStyle = 'rgba(150,235,255,0.13)'; ctx.strokeStyle = 'rgba(170,240,255,0.75)'; ctx.lineWidth = Math.max(2, u * 0.12)
  ctx.beginPath(); ctx.ellipse(x, y, 7 * u, 5 * u, 0, 0, 7); ctx.fill(); ctx.stroke()
  box(-4.6, -2.2, 9.2, 4, 0.7, '#8d0f24')
  for (const i of [-1, 0, 1]) { box(-1.35 + i * 2.75, -2, 2.6, 2.4, 0.5, '#c2182f'); box(-1.35 + i * 2.75, 0.3, 2.6, 1.1, 0.4, '#d92340') }
  box(-5.2, -0.6, 1.2, 2.7, 0.5, '#b0142c'); box(4, -0.6, 1.2, 2.7, 0.5, '#b0142c')
  for (const fx of [-4.4, 4]) box(fx, 2.1, 0.4, 0.8, 0.1, '#7a4a2b')
}
function text(ctx: Ctx, words: string, x: number, y: number, size: number, tone: string, align: CanvasTextAlign = 'center', weight = 'bold', wide?: number) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = tone; ctx.textAlign = align; ctx.textBaseline = 'middle'
  ctx.fillText(words, x, y, wide)
}

export type TvPicture = { kind: 'title'; line?: string; note?: string } | { kind: 'count'; left: number }
export function drawTv(ctx: Ctx, w: number, h: number, picture: TvPicture) {
  if (picture.kind === 'count') {
    ctx.fillStyle = '#16060a'; ctx.fillRect(0, 0, w, h)
    for (let i = -h; i < w; i += 96) { ctx.fillStyle = '#ffc21f'; for (const y of [0, h - 46]) { ctx.beginPath(); ctx.moveTo(i, y + 46); ctx.lineTo(i + 46, y); ctx.lineTo(i + 94, y); ctx.lineTo(i + 48, y + 46); ctx.fill() } }
    text(ctx, picture.left > 0 ? String(picture.left) : 'UP', w / 2, h * 0.47, h * 0.5, '#ffefe0')
    text(ctx, 'Please remain seated. It is a couch.', w / 2, h * 0.8, h * 0.062, '#ffb09a', 'center', 'normal')
    return
  }
  starField(ctx, w, h, 260)
  ctx.fillStyle = '#e8a35c'; ctx.beginPath(); ctx.arc(w * 0.86, h * 0.95, h * 0.36, 0, 7); ctx.fill()
  ctx.fillStyle = 'rgba(120,40,60,0.35)'; for (const y of [0.72, 0.84, 0.96]) ctx.fillRect(w * 0.62, h * y, w * 0.4, h * 0.035)
  couchArt(ctx, w * 0.5, h * 0.62, w * 0.26)
  text(ctx, 'SPACE COUCH', w / 2, h * 0.19, h * 0.18, '#ffe9d2')
  text(ctx, 'The final frontier has upholstery.', w / 2, h * 0.325, h * 0.055, '#ffb8d2', 'center', 'normal')
  if (picture.line) text(ctx, picture.line, w * 0.04, h * 0.855, h * 0.062, '#ffdf9e', 'left')
  text(ctx, picture.note ?? 'Have a seat. Please leave the right armrest alone.', w * 0.04, h * 0.93, h * 0.04, '#f4e6ff', 'left', 'normal', w * 0.7)
}
/** What the TV shows while nobody plays: the game's title, and how to start it. */
export function paintCouchTv(ctx: Ctx, card: { line: string; note: string }) {
  const waiting = /to play$/.test(card.line) && !/^Sign in/.test(card.line)
  drawTv(ctx, 1280, 800, { kind: 'title', line: card.line, ...(waiting ? {} : { note: card.note }) })
}

export type DashView =
  | { kind: 'ready' }
  | { kind: 'climb'; label: string; degrees: number }
  | { kind: 'map'; flight: Flight; trip: Trip; auto: boolean; credits: number; marks: readonly Mark[]; goal: Vec3 | null }
/** Something on the armrest map that is not an encounter. */
export type Mark = { at: Vec3; kind: 'bar' | 'camp' | 'quest' | 'springsteel' | 'velvetite' | 'lumenite' | 'lint' | 'creature' | 'visitor' | 'port' | 'bounty' | 'lost' | 'comet' }
const MARKS: Record<Mark['kind'], [tone: string, size: number]> = { bar: ['#ff5fa2', 0.03], camp: ['#ffb35c', 0.024], quest: ['#ffffff', 0.046], bounty: ['#ff5a4a', 0.056], lost: ['#ffb060', 0.016], comet: ['#c9f2ff', 0.02], port: ['#c79bff', 0.022], springsteel: ['#b9cbe0', 0.011], velvetite: ['#ff5fc0', 0.011], lumenite: ['#5ff0ff', 0.011], lint: ['#8d8d98', 0.011], creature: ['#a6ff7a', 0.016], visitor: ['#ff5a4a', 0.024] }
/** The map's middle is the Sun; this many metres reach its edge. */
const MAP_REACH = 292 / 0.45
/** What a spot on the armrest's map is, out there. */
export const mapSpot = (u: number, v: number): [number, number] => [(u - 0.5) * MAP_REACH, (0.5 - v) * MAP_REACH]
export function drawDash(ctx: Ctx, size: number, view: DashView) {
  const s = size
  ctx.fillStyle = '#06151c'; ctx.fillRect(0, 0, s, s)
  ctx.strokeStyle = '#2fd6c4'; ctx.lineWidth = s * 0.012; ctx.strokeRect(s * 0.02, s * 0.02, s * 0.96, s * 0.96)
  if (view.kind === 'ready') {
    text(ctx, 'Red button: the long way up', s / 2, s * 0.13, s * 0.062, '#8ff0e4', 'center', 'normal')
    couchArt(ctx, s / 2, s * 0.4, s * 0.3)
    ctx.fillStyle = '#17606a'; ctx.beginPath(); ctx.roundRect(s * 0.09, s * 0.64, s * 0.82, s * 0.27, s * 0.05); ctx.fill()
    ctx.strokeStyle = '#8ff0e4'; ctx.lineWidth = s * 0.012; ctx.stroke()
    text(ctx, 'QUICK LAUNCH', s / 2, s * 0.745, s * 0.095, '#ffffff')
    text(ctx, 'straight to space', s / 2, s * 0.85, s * 0.06, '#c9fff8', 'center', 'normal')
    return
  }
  if (view.kind === 'climb') {
    const cold = Math.max(0, Math.min(1, (70 - view.degrees) / 146))
    text(ctx, view.label, s / 2, s * 0.15, s * 0.09, '#8ff0e4')
    text(ctx, view.degrees + '°', s / 2 + s * 0.02, s * 0.47, s * 0.32, cold > 0.5 ? '#bfe6ff' : '#ffe9d2')
    ctx.fillStyle = '#14333c'; ctx.fillRect(s * 0.12, s * 0.74, s * 0.76, s * 0.09)
    ctx.fillStyle = cold > 0.5 ? '#7cc8ff' : '#ff9d5c'; ctx.fillRect(s * 0.12, s * 0.74, s * 0.76 * (1 - cold * 0.94), s * 0.09)
    return
  }
  // The chart: the Sun in the middle, the couch as an arrow, someone new as a gold dot.
  const middle = s / 2, k = s / MAP_REACH, x = (v: number) => middle + v * k, y = (v: number) => middle - v * k
  ctx.lineWidth = s * 0.004; ctx.strokeStyle = 'rgba(47,214,196,0.28)'
  for (const w of WORLDS) if (w.id !== 'sun' && w.id !== 'moon') { ctx.beginPath(); ctx.arc(middle, middle, Math.hypot(w.at[0], w.at[2]) * k, 0, 7); ctx.stroke() }
  ctx.strokeStyle = 'rgba(200,170,140,0.35)'; ctx.lineWidth = (BELT.outer - BELT.inner) * k; ctx.beginPath(); ctx.arc(middle, middle, (BELT.outer + BELT.inner) / 2 * k, 0, 7); ctx.stroke()
  const tones: Record<string, string> = { sun: '#ffd45c', mercury: '#a39589', venus: '#e8c483', earth: '#5aa9e8', moon: '#d9d8d4', mars: '#d9683c', jupiter: '#e0b88e', saturn: '#e6cf9a', uranus: '#9fe0e0', neptune: '#4a7de0', pluto: '#c9a588' }
  for (const w of WORLDS) { ctx.fillStyle = tones[w.id]!; ctx.beginPath(); ctx.arc(x(w.at[0]), y(w.at[2]), Math.max(s * 0.011, w.radius * k * 1.5), 0, 7); ctx.fill() }
  for (const e of ENCOUNTERS) {
    const met = view.trip.met.includes(e.id)
    ctx.beginPath(); ctx.arc(x(e.at[0]), y(e.at[2]), s * 0.021, 0, 7)
    if (met) { ctx.strokeStyle = '#7fd35f'; ctx.lineWidth = s * 0.009; ctx.stroke() } else { ctx.fillStyle = '#ffcf40'; ctx.fill(); ctx.strokeStyle = '#06151c'; ctx.lineWidth = s * 0.008; ctx.stroke() }
  }
  for (const mark of view.marks) {
    const [tone, big] = MARKS[mark.kind], mx = x(mark.at[0]), my = y(mark.at[2]), r = s * big
    ctx.beginPath()
    if (mark.kind === 'quest' || mark.kind === 'bounty') { ctx.arc(mx, my, r, 0, 7); ctx.strokeStyle = tone; ctx.lineWidth = s * 0.012; ctx.stroke(); continue }
    if (mark.kind === 'bar') { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, q = i % 2 ? r * 0.45 : r; ctx[i ? 'lineTo' : 'moveTo'](mx + Math.sin(a) * q, my - Math.cos(a) * q) } ctx.closePath() }
    else if (mark.kind === 'camp' || mark.kind === 'port') { ctx.moveTo(mx, my - r); ctx.lineTo(mx + r, my + r * 0.8); ctx.lineTo(mx - r, my + r * 0.8); ctx.closePath() }
    else ctx.arc(mx, my, r, 0, 7)
    ctx.fillStyle = tone; ctx.fill()
  }
  if (view.goal) { ctx.strokeStyle = '#ffcf40'; ctx.lineWidth = s * 0.008; ctx.setLineDash([s * 0.02, s * 0.016]); ctx.beginPath(); ctx.moveTo(x(view.flight.at[0]), y(view.flight.at[2])); ctx.lineTo(x(view.goal[0]), y(view.goal[2])); ctx.stroke(); ctx.setLineDash([]) }
  ctx.save(); ctx.translate(x(view.flight.at[0]), y(view.flight.at[2])); ctx.rotate(view.flight.yaw)
  ctx.fillStyle = '#ff3b55'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = s * 0.009
  ctx.beginPath(); ctx.moveTo(0, -s * 0.05); ctx.lineTo(s * 0.034, s * 0.036); ctx.lineTo(0, s * 0.016); ctx.lineTo(-s * 0.034, s * 0.036); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore()
  text(ctx, view.trip.met.length + ' of ' + ENCOUNTERS.length + ' met', s * 0.05, s * 0.075, s * 0.065, '#ffe9d2', 'left')
  if (view.auto) text(ctx, 'AUTO', s * 0.95, s * 0.075, s * 0.065, '#ffcf40', 'right')
  text(ctx, view.credits + ' cr', s * 0.95, s * 0.93, s * 0.062, '#8ff0e4', 'right')
  text(ctx, 'red: home', s * 0.05, s * 0.93, s * 0.055, '#ff9aa8', 'left', 'normal')
}
export function drawSideButton(ctx: Ctx, w: number, h: number, label: string, lit: boolean) {
  ctx.fillStyle = lit ? '#ffcf40' : '#123a42'; ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = '#2fd6c4'; ctx.lineWidth = h * 0.08; ctx.strokeRect(0, 0, w, h)
  text(ctx, label, w / 2, h * 0.54, h * 0.5, lit ? '#241400' : '#e8fffb', 'center', 'bold', w * 0.92)
}

type Box = readonly [left: number, top: number, right: number, bottom: number]
/** Where a card's rows go, as shares of it, top down: one column up to three, then two. A single row is a button in the middle. */
export function rowBoxes(count: number, list = false): readonly Box[] {
  // A list: long rows from higher up, and the last two side by side.
  if (list && count > 3) return Array.from({ length: count }, (_, i): Box => { const line = Math.min(i, count - 2), top = 0.845 - (count - 2 - line) * 0.145, left = i === count - 1 ? 0.51 : 0.045; return [left, top, i === count - 2 ? 0.49 : 0.955, top + 0.125] })
  if (count === 1) return [[0.3, 0.8, 0.7, 0.945]]
  const columns = count > 3 ? 2 : 1, lines = Math.ceil(count / columns), wide = (0.91 - (columns - 1) * 0.02) / columns
  return Array.from({ length: count }, (_, i): Box => {
    const column = i % columns, top = 0.845 - (lines - 1 - Math.floor(i / columns)) * 0.145, left = 0.045 + column * (wide + 0.02)
    return [left, top, i === count - 1 && column === 0 ? 0.955 : left + wide, top + 0.125]
  })
}
export function rowAt(u: number, v: number, count: number, list = false): number | null {
  const i = rowBoxes(count, list).findIndex(([l, t, r, b]) => u >= l && u <= r && v >= t && v <= b)
  return i < 0 ? null : i
}
function playingCard(ctx: Ctx, x: number, y: number, tall: number, card: Card | null) {
  const wide = tall * 0.7
  ctx.fillStyle = card ? '#fbf7ec' : '#1c3fae'; ctx.beginPath(); ctx.roundRect(x, y, wide, tall, tall * 0.08); ctx.fill()
  ctx.strokeStyle = card ? '#20160a' : '#ffcf66'; ctx.lineWidth = tall * 0.025; ctx.stroke()
  if (!card) { text(ctx, '\u2605', x + wide / 2, y + tall * 0.52, tall * 0.4, '#ffcf66'); return }
  const tone = red(card) ? '#c4182f' : '#15151c'
  const name = face(card)
  text(ctx, name.slice(0, -1), x + wide * 0.34, y + tall * 0.25, tall * 0.32, tone); text(ctx, name.slice(-1), x + wide * 0.6, y + tall * 0.68, tall * 0.42, tone)
}
/** Whatever is being said, and the ways to answer it. */
export function drawPanel(ctx: Ctx, w: number, h: number, panel: Panel, hover: number | null, purse?: string) {
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(9,14,34,0.93)'; ctx.beginPath(); ctx.roundRect(4, 4, w - 8, h - 8, 34); ctx.fill()
  ctx.strokeStyle = '#ffcf66'; ctx.lineWidth = 6; ctx.stroke()
  text(ctx, panel.title, w * 0.05, h * 0.105, h * 0.092, '#ffcf66', 'left', 'bold', w * (purse ? 0.6 : 0.9))
  if (purse) text(ctx, purse, w * 0.95, h * 0.1, h * 0.056, '#8ff0e4', 'right')
  const boxes = rowBoxes(panel.rows.length, panel.list), floor = boxes[0]![1] - 0.02, size = h * 0.062, wrapped = (at: number) => { ctx.font = `normal ${at}px ${FONT}`; return captionLines(panel.text, line => ctx.measureText(line).width, w * 0.9, 8) }
  // Long words get a little smaller rather than run into the answers.
  let use = size, lines = wrapped(use)
  while (!panel.cards && use > h * 0.046 && h * 0.225 + (lines.length - 0.5) * use * 1.25 > floor * h) lines = wrapped(use *= 0.94)
  lines.slice(0, panel.cards ? 1 : 8).forEach((line, i) => text(ctx, line, w * 0.05, h * 0.225 + i * use * 1.25, use, '#f4f1ea', 'left', 'normal'))
  if (panel.cards) {
    const { you, dealer, hidden } = panel.cards, tall = h * (panel.rows.length > 2 ? 0.2 : 0.24), lay = (cards: readonly (Card | null)[], x: number, label: string) => {
      const step = Math.min(tall * 0.76, (w * 0.42 - tall * 0.7) / Math.max(1, cards.length - 1))
      text(ctx, label, x, h * 0.3, h * 0.05, '#c9d4ff', 'left', 'normal'); cards.forEach((card, i) => playingCard(ctx, x + i * step, h * 0.33, tall, card))
    }
    lay(you, w * 0.05, 'You'); lay(dealer.map((card, i) => hidden && i === 1 ? null : card), w * 0.53, 'Dealer')
  }
  panel.rows.forEach((row, i) => {
    const [l, t, r, b] = boxes[i]!, on = hover === i && !row.off, middle = (t + b) / 2 * h + 2, wide = (r - l) * w
    ctx.globalAlpha = row.off ? 0.45 : 1
    ctx.fillStyle = on ? '#ffcf66' : '#23305c'; ctx.beginPath(); ctx.roundRect(l * w, t * h, wide, (b - t) * h, 16); ctx.fill()
    const tone = on ? '#20160a' : '#ffffff'
    if (row.note) { text(ctx, row.note, r * w - w * 0.018, middle, h * 0.045, on ? '#20160a' : '#8ff0e4', 'right', 'normal', wide * 0.38); const note = Math.min(wide * 0.38, ctx.measureText(row.note).width); text(ctx, row.label, l * w + w * 0.02, middle, h * 0.052, tone, 'left', 'bold', wide - note - w * 0.055) }
    else text(ctx, row.label, (l + r) / 2 * w, middle, h * (wide > w * 0.6 ? 0.06 : 0.052), tone, 'center', 'bold', wide * 0.94)
    ctx.globalAlpha = 1
  })
}
/** A line of news where the card would be: what was mined, what is in reach. */
export function drawNote(ctx: Ctx, w: number, h: number, words: string, done: number | null) {
  ctx.clearRect(0, 0, w, h)
  const size = h * 0.068; ctx.font = `normal ${size}px ${FONT}`
  const lines = captionLines(words, line => ctx.measureText(line).width, w * 0.86, 4), tall = lines.length * size * 1.25 + h * (done === null ? 0.08 : 0.15), top = h * 0.96 - tall
  ctx.fillStyle = 'rgba(9,14,34,0.88)'; ctx.beginPath(); ctx.roundRect(w * 0.03, top, w * 0.94, tall, 30); ctx.fill(); ctx.strokeStyle = '#2fd6c4'; ctx.lineWidth = 5; ctx.stroke()
  lines.forEach((line, i) => text(ctx, line, w / 2, top + h * 0.045 + (i + 0.5) * size * 1.25, size, '#f4f1ea', 'center', 'normal'))
  if (done !== null) { ctx.fillStyle = '#14333c'; ctx.fillRect(w * 0.1, top + tall - h * 0.075, w * 0.8, h * 0.035); ctx.fillStyle = '#73ffd9'; ctx.fillRect(w * 0.1, top + tall - h * 0.075, w * 0.8 * done, h * 0.035) }
}
export type FightView = { left: number; boss: number | null; shield: number; most: number; /** Everyone still up, from the couch: right, and ahead, in metres. */ blips: readonly { x: number; z: number; boss: boolean }[]; hurt: boolean; how: string }
/** The dial while the armrests are firing: who is where, and how the bubble is holding. */
export function drawFight(ctx: Ctx, w: number, h: number, view: FightView) {
  ctx.clearRect(0, 0, w, h)
  const cx = w * 0.5, cy = h * 0.62, r = h * 0.33
  ctx.fillStyle = view.hurt ? 'rgba(90,10,20,0.85)' : 'rgba(6,21,28,0.8)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill()
  ctx.strokeStyle = view.hurt ? '#ff5a4a' : '#2fd6c4'; ctx.lineWidth = 5; ctx.stroke(); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r * 0.5, 0, 7); ctx.stroke()
  // What is in front of you.
  ctx.fillStyle = 'rgba(47,214,196,0.16)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); ctx.fill()
  for (const blip of view.blips) { const far = Math.hypot(blip.x, blip.z) || 1, k = Math.min(1, far / 62) * r * 0.93 / far; ctx.fillStyle = '#ff7a4a'; ctx.beginPath(); ctx.arc(cx + blip.x * k, cy - blip.z * k, blip.boss ? 19 : 11, 0, 7); ctx.fill() }
  ctx.fillStyle = '#ff3b55'; ctx.beginPath(); ctx.roundRect(cx - 17, cy - 9, 34, 18, 5); ctx.fill()
  text(ctx, view.boss === null ? view.left + ' left' : 'Boss ' + Math.ceil(view.boss * 100) + '%', w * 0.15, h * 0.52, h * 0.085, '#ffffff', 'center', 'bold', w * 0.27)
  text(ctx, view.how, w * 0.15, h * 0.64, h * 0.05, '#c9fff8', 'center', 'normal', w * 0.27)
  text(ctx, 'Bubble', w * 0.85, h * 0.52, h * 0.06, '#c9fff8', 'center', 'normal')
  for (let i = 0; i < view.most; i++) { ctx.beginPath(); ctx.arc(w * 0.85 + (i % 6 - (Math.min(6, view.most) - 1) / 2) * 34, h * 0.62 + Math.floor(i / 6) * 36, 13, 0, 7); if (i < view.shield) { ctx.fillStyle = '#8ff0e4'; ctx.fill() } else { ctx.strokeStyle = '#5a6a70'; ctx.lineWidth = 3; ctx.stroke() } }
}
export type RaidPicture = { line: string; hint: string; health: number; most: number; stage: number; of: number; boss: number | null; hurt: boolean; /** Clear: on to the next cover. */ go: boolean; /** Asked once already. */ sure: boolean; leave: string }
/** Where the way out is, as shares of the card. */
export const RAID_OUT: Box = [0.72, 0.74, 0.96, 0.95]
/** The little dial on top of whatever you are hiding behind. */
export function drawRaid(ctx: Ctx, w: number, h: number, view: RaidPicture) {
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = view.hurt ? 'rgba(96,12,22,0.95)' : 'rgba(9,14,34,0.93)'; ctx.beginPath(); ctx.roundRect(4, 4, w - 8, h - 8, 40); ctx.fill()
  ctx.strokeStyle = view.go ? '#73ffd9' : '#ffcf66'; ctx.lineWidth = 8; ctx.stroke()
  text(ctx, view.line, w / 2, h * 0.2, h * 0.15, view.go ? '#73ffd9' : '#ffffff', 'center', 'bold', w * 0.92)
  if (view.boss !== null) { ctx.fillStyle = '#3a1420'; ctx.fillRect(w * 0.08, h * 0.35, w * 0.84, h * 0.08); ctx.fillStyle = '#ff7a4a'; ctx.fillRect(w * 0.08, h * 0.35, w * 0.84 * view.boss, h * 0.08) }
  else text(ctx, view.hint, w / 2, h * 0.39, h * 0.078, '#c9d4ff', 'center', 'normal', w * 0.92)
  const gap = Math.min(88, w * 0.86 / view.most)
  for (let i = 0; i < view.most; i++) { const x = w / 2 + (i - (view.most - 1) / 2) * gap, y = h * 0.575, r = 27; ctx.beginPath(); ctx.moveTo(x, y + r); ctx.bezierCurveTo(x - r * 1.9, y - r * 0.2, x - r * 0.9, y - r * 1.5, x, y - r * 0.45); ctx.bezierCurveTo(x + r * 0.9, y - r * 1.5, x + r * 1.9, y - r * 0.2, x, y + r); if (i < view.health) { ctx.fillStyle = '#ff5a7a'; ctx.fill() } else { ctx.strokeStyle = '#6a6f8a'; ctx.lineWidth = 5; ctx.stroke() } }
  text(ctx, 'Cover ' + view.stage + ' of ' + view.of, w * 0.06, h * 0.85, h * 0.095, '#8ff0e4', 'left', 'normal')
  const [l, t, r, b] = RAID_OUT
  ctx.fillStyle = view.sure ? '#ffcf66' : '#23305c'; ctx.beginPath(); ctx.roundRect(l * w, t * h, (r - l) * w, (b - t) * h, 18); ctx.fill()
  text(ctx, view.sure ? 'Really?' : view.leave, (l + r) / 2 * w, (t + b) / 2 * h + 2, h * 0.095, view.sure ? '#20160a' : '#ffffff', 'center', 'bold', (r - l) * w * 0.9)
}
export type RaceView = { hoop: number; of: number; ahead: boolean }
export function drawRace(ctx: Ctx, w: number, h: number, race: RaceView) {
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(9,14,34,0.85)'; ctx.beginPath(); ctx.roundRect(w * 0.2, h * 0.3, w * 0.6, h * 0.4, 34); ctx.fill()
  ctx.strokeStyle = '#73ffd9'; ctx.lineWidth = 6; ctx.stroke()
  text(ctx, 'Hoop ' + Math.min(race.hoop + 1, race.of) + ' of ' + race.of, w / 2, h * 0.43, h * 0.13, '#ffffff')
  text(ctx, race.ahead ? 'You are ahead' : 'They are ahead', w / 2, h * 0.58, h * 0.08, race.ahead ? '#73ffd9' : '#ff9a7c', 'center', 'normal')
}

/** Words on a sign: neon for the bar, chalk for the camp. */
export function drawSign(ctx: Ctx, w: number, h: number, words: string, neon: boolean) {
  ctx.clearRect(0, 0, w, h)
  if (neon) { ctx.shadowColor = '#ff5fa2'; ctx.shadowBlur = h * 0.18; text(ctx, words, w / 2, h * 0.53, h * 0.6, '#ff8fc0', 'center', 'bold', w * 0.94); ctx.shadowBlur = 0; text(ctx, words, w / 2, h * 0.53, h * 0.6, '#ffe3f0', 'center', 'normal', w * 0.94) }
  else text(ctx, words, w / 2, h * 0.54, h * 0.5, '#fff3d6', 'center', 'bold', w * 0.92)
}

/** What the hub's doorway shows: the room beyond it. */
export function drawDoorway(ctx: Ctx, w: number, h: number) {
  const floor = h * 0.72
  ctx.fillStyle = '#245f66'; ctx.fillRect(0, 0, w, floor)
  ctx.fillStyle = 'rgba(239,227,200,0.13)'; for (let y = 0; y < 14; y++) for (let x = 0; x < 9; x++) { ctx.beginPath(); ctx.arc((x + (y % 2) / 2) * w / 8, y * h / 20, w * 0.016, 0, 7); ctx.fill() }
  ctx.fillStyle = '#6b4126'; ctx.fillRect(0, h * 0.53, w, floor - h * 0.53)
  ctx.fillStyle = '#efe3c8'; ctx.fillRect(0, h * 0.52, w, h * 0.012)
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(0, floor, w, h - floor)
  const tv = ctx.createLinearGradient(w * 0.24, 0, w * 0.76, 0); tv.addColorStop(0, '#33175a'); tv.addColorStop(1, '#a03a70')
  ctx.fillStyle = '#101014'; ctx.fillRect(w * 0.2, h * 0.27, w * 0.6, h * 0.2); ctx.fillStyle = tv; ctx.fillRect(w * 0.22, h * 0.28, w * 0.56, h * 0.18)
  text(ctx, 'SPACE COUCH', w / 2, h * 0.37, w * 0.072, '#ffe9d2')
  ctx.fillStyle = '#c98d3f'; ctx.beginPath(); ctx.ellipse(w / 2, h * 0.86, w * 0.46, h * 0.075, 0, 0, 7); ctx.fill()
  ctx.fillStyle = '#8f2f2a'; ctx.beginPath(); ctx.ellipse(w / 2, h * 0.86, w * 0.36, h * 0.057, 0, 0, 7); ctx.fill()
  // The back of the couch, from the door.
  ctx.fillStyle = '#a81229'; ctx.beginPath(); ctx.roundRect(w * 0.17, h * 0.6, w * 0.66, h * 0.23, 18); ctx.fill()
  ctx.fillStyle = '#c4182f'; for (const i of [0, 1, 2]) { ctx.beginPath(); ctx.roundRect(w * (0.2 + i * 0.205), h * 0.575, w * 0.19, h * 0.06, 14); ctx.fill() }
  const glow = ctx.createRadialGradient(w * 0.12, h * 0.42, 0, w * 0.12, h * 0.42, w * 0.55); glow.addColorStop(0, 'rgba(255,205,120,0.6)'); glow.addColorStop(1, 'rgba(255,205,120,0)')
  ctx.fillStyle = '#d6a24a'; ctx.fillRect(w * 0.105, h * 0.44, w * 0.014, h * 0.36)
  ctx.fillStyle = '#ffe0a0'; ctx.beginPath(); ctx.moveTo(w * 0.07, h * 0.36); ctx.lineTo(w * 0.155, h * 0.36); ctx.lineTo(w * 0.19, h * 0.45); ctx.lineTo(w * 0.035, h * 0.45); ctx.fill()
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h)
}
