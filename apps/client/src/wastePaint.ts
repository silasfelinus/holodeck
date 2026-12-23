// What is painted on the wasteland's boards and pasted on its walls. Drawn once, into
// one sheet, when somebody first comes; only a canvas is needed, so that a tool can
// look at it without a headset.
import type { Notice, Sign } from '../../../packages/wasteland/plan.ts'
import { setType, typeWidth } from './woodType.ts'

type Canvas = CanvasRenderingContext2D
const INK = '#1b1214', CREAM = '#f0dcae', RED = '#a5281c'
export function roller(seed: number) { let s = seed * 7919 + 17 | 0; return (low = 0, high = 1) => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d); s = Math.imul(s ^ s >>> 12, 0x297a2d39); s ^= s >>> 15; return low + (high - low) * ((s >>> 0) / 4294967296) } }

/** One line as large as fits, in the middle of a box; what is set is drawn twice, a shadow and then the paint. */
function fitted(c: Canvas, text: string, x: number, y: number, w: number, h: number, paint: string, shadow?: string) {
  const natural = typeWidth(text), high = h, squeeze = Math.min(1.25, w / (natural * high)), left = x + (w - natural * high * squeeze) / 2
  if (shadow) { c.fillStyle = shadow; setType(c, text, left + h * 0.05, y + h * 0.055, high, squeeze) }
  c.fillStyle = paint; setType(c, text, left, y, high, squeeze)
}
/** Weather: the colour of the wood comes back through the paint, along the grain. */
function worn(c: Canvas, w: number, h: number, color: string, how: number, roll: ReturnType<typeof roller>) {
  c.fillStyle = color
  for (let i = 0; i < how; i++) { const x = roll(0, w), y = roll(0, h), long = roll(2, 26), thin = roll(0.8, 2.6); c.beginPath(); c.moveTo(x, y); c.lineTo(x + long * 0.5, y - thin); c.lineTo(x + long, y + roll(-1, 1)); c.lineTo(x + long * 0.4, y + thin); c.fill() }
}
function boards(c: Canvas, w: number, h: number, color: string, roll: ReturnType<typeof roller>) {
  c.fillStyle = color; c.fillRect(0, 0, w, h)
  const rows = Math.max(2, Math.round(h / 34))
  for (let i = 0; i < rows; i++) { c.fillStyle = `rgba(20,10,8,${roll(0, 0.16)})`; c.fillRect(0, i * h / rows, w, h / rows); c.fillStyle = INK; if (i) c.fillRect(0, i * h / rows - 1, w, 2.4) }
  c.strokeStyle = 'rgba(27,18,20,0.35)'; c.lineWidth = 1
  for (let i = 0; i < w * h / 2600; i++) { const x = roll(0, w), y = roll(0, h), long = roll(20, 90); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + long / 2, y + roll(-3, 3), x + long, y); c.stroke() }
}

/** Fills 0..w by 0..h. */
export function paintSign(c: Canvas, sign: Sign, w: number, h: number, seed: number) {
  const roll = roller(seed + 3), { kind, text, line } = sign
  if (kind === 'glass') {
    // The lab's own sign, which was not made here, and did not land well.
    c.fillStyle = '#0d3d50'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8fbff'; c.font = `900 ${h * 0.44}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h * 0.42, w * 0.9)
    c.fillStyle = '#b8f43a'; c.font = `bold ${h * 0.17}px Arial, sans-serif`; c.fillText('0 DAYS SINCE THE LAST ONE', w / 2, h * 0.8, w * 0.86)
    c.strokeStyle = INK; c.lineWidth = 3; const x = w * 0.7, y = h * 0.4
    for (let i = 0; i < 9; i++) { const a = i * 0.72; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * w * 0.09, y + Math.sin(a) * h * 0.3 + roll(-8, 8)); c.lineTo(x + Math.cos(a + 0.15) * w * 0.3, y + Math.sin(a + 0.15) * h * 0.8); c.stroke() }
    return
  }
  if (kind === 'stone') { c.fillStyle = '#9b8f88'; c.fillRect(0, 0, w, h); fitted(c, text, w * 0.06, h * 0.26, w * 0.88, h * 0.46, '#2a2224', '#c9bdb4'); worn(c, w, h, '#857a74', w * h / 900, roll); return }
  if (kind === 'crate') { c.fillStyle = '#b08d62'; c.fillRect(0, 0, w, h); fitted(c, text, w * 0.05, h * 0.27, w * 0.9, h * 0.44, INK); worn(c, w, h, '#b08d62', w * h / 700, roll); return }
  const faded = kind === 'faded', wood = faded ? '#7b5f4b' : kind === 'arrow' ? '#a9855c' : pick(['#5b3c2c', '#4a3a30', '#6b2c22', '#3f4a44'], text.length + (line?.length ?? 0))
  boards(c, w, h, wood, roll)
  const dark = kind === 'arrow', paint = dark ? INK : faded ? '#c6ac84' : CREAM
  if (kind === 'board') { c.strokeStyle = '#d3a24a'; c.lineWidth = Math.max(2.5, h * 0.022); c.strokeRect(h * 0.055, h * 0.055, w - h * 0.11, h - h * 0.11); c.fillStyle = '#d3a24a'; for (const x of [h * 0.12, w - h * 0.12]) for (const y of [h * 0.12, h * 0.88]) { c.beginPath(); c.arc(x, y, h * 0.03, 0, 7); c.fill() } }
  const top = line ? 0.17 : 0.25, big = line ? 0.41 : 0.5
  fitted(c, text, h * 0.24, h * top, w - h * 0.48, h * big, paint, dark ? undefined : INK)
  if (line) fitted(c, line, h * 0.32, h * 0.715, w - h * 0.64, h * 0.135, dark ? RED : faded ? '#b39870' : '#e2a94c')
  worn(c, w, h, wood, w * h / (faded ? 260 : 800), roll)
}
const pick = <T>(list: readonly T[], n: number) => list[n % list.length]!

/** Paper: `bust` is one of Kind Robots' own pictures, or null while it is not there. */
export function paintNotice(c: Canvas, notice: Notice, w: number, h: number, seed: number, bust: CanvasImageSource | null) {
  const roll = roller(seed + 11), wanted = notice.head === 'WANTED'
  // Torn all the way round; what is outside stays clear.
  c.clearRect(0, 0, w, h); c.beginPath()
  const edge: [number, number][] = []
  for (let i = 0; i < 9; i++) edge.push([w * (0.03 + 0.94 * i / 9), h * roll(0.008, 0.032)]); for (let i = 0; i < 11; i++) edge.push([w * (1 - roll(0.01, 0.05)), h * (0.03 + 0.94 * i / 11)]); for (let i = 0; i < 9; i++) edge.push([w * (0.97 - 0.94 * i / 9), h * (1 - roll(0.008, 0.035))]); for (let i = 0; i < 11; i++) edge.push([w * roll(0.01, 0.05), h * (0.97 - 0.94 * i / 11)])
  edge.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath()
  c.fillStyle = wanted ? '#dfc28c' : pick(['#d9cba6', '#cdbb94', '#e2d6b4'], seed); c.fill(); c.lineWidth = Math.max(2, w * 0.014); c.strokeStyle = INK; c.stroke()
  c.save(); c.clip()
  for (let i = 0; i < 5; i++) { c.fillStyle = 'rgba(120,70,30,0.12)'; c.beginPath(); c.arc(roll(0, w), roll(0, h), roll(w * 0.06, w * 0.24), 0, 7); c.fill() }
  fitted(c, notice.head, w * 0.1, h * 0.065, w * 0.8, h * (wanted ? 0.13 : 0.15), INK)
  if (bust) { c.fillStyle = 'rgba(60,34,20,0.20)'; c.fillRect(w * 0.12, h * 0.235, w * 0.76, h * 0.54); c.drawImage(bust, w * 0.12, h * 0.235, w * 0.76, h * 0.54); c.strokeStyle = INK; c.lineWidth = Math.max(2, w * 0.012); c.strokeRect(w * 0.12, h * 0.235, w * 0.76, h * 0.54) }
  else if (!wanted) { c.strokeStyle = 'rgba(27,18,20,0.75)'; c.lineWidth = Math.max(1.5, w * 0.014); for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(w * 0.14, h * (0.33 + i * 0.075)); c.lineTo(w * roll(0.6, 0.86), h * (0.33 + i * 0.075)); c.stroke() } }
  const words = notice.foot.split('. ')
  words.forEach((part, i) => fitted(c, part, w * 0.1, h * (wanted ? 0.81 + i * 0.082 : 0.77), w * 0.8, h * (wanted ? 0.055 : 0.09), i ? RED : INK))
  c.fillStyle = INK; for (const [x, y] of [[0.5, 0.035], [0.5, 0.965]] as const) { c.beginPath(); c.arc(w * x, h * y, w * 0.018, 0, 7); c.fill() }
  c.restore()
}

export type Placed = { x: number; y: number; w: number; h: number }
/** Finds each picture a place on one square sheet: rows, tallest first. Sizes come back smaller where they would not fit. */
export function sheetOf(sizes: readonly (readonly [number, number])[], side: number): Placed[] {
  for (let scale = 1; ; scale *= 0.94) {
    const out: Placed[] = Array.from(sizes, () => ({ x: 0, y: 0, w: 0, h: 0 })), order = sizes.map((_, i) => i).sort((a, b) => sizes[b]![1] - sizes[a]![1])
    let x = 2, y = 2, row = 0, fits = true
    for (const i of order) {
      const w = Math.floor(sizes[i]![0] * scale), h = Math.floor(sizes[i]![1] * scale)
      if (x + w + 2 > side) { x = 2; y += row + 4; row = 0 }
      if (x + w + 2 > side || y + h + 2 > side) { fits = false; break }
      out[i] = { x, y, w, h }; x += w + 4; row = Math.max(row, h)
    }
    if (fits) return out
  }
}
