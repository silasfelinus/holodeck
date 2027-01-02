// Everything in the laboratory that is drawn on a canvas or worked out pixel by pixel: the open
// book, the words on brass and stone, the window, the gate in the hall, and what stands inside
// a globe whose painting has not arrived.
import { BOOK } from '../../../packages/alchemy-lab/plan.ts'
import { LEAF } from '../../../packages/alchemy-lab/pages.ts'
import type { Spot } from '../../../packages/alchemy-lab/pages.ts'
import { ELEMENTS } from '../../../packages/alchemy-lab/rules/catalog/index.ts'
import { elementOf } from '../../../packages/alchemy-lab/rules/engine.ts'
import { MOTIONS, lookOf } from '../../../packages/alchemy-lab/rules/looks.ts'

type Ctx = CanvasRenderingContext2D
export type Picture = CanvasImageSource | null
const SERIF = 'Georgia, "Iowan Old Style", "Palatino Linotype", serif'
const INK = '#2b160d', FADED = '#7a5a3c', WINE = '#6d1f2c', PAPER = '#ecdcb6', GOLD = '#b98a3a'
export const rgb = (hex: string): [number, number, number] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]

// ---- What a globe holds until its painting comes
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b }
const step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** How far inside each kind of little thing a point is: over 0 is in it. y goes up. */
const SHAPES: Record<(typeof MOTIONS)[number], (x: number, y: number, s: number) => number> = {
  flame: (x, y) => { const h = (y + 0.55) / 1.15; return h < 0 || h > 1 ? -1 : 0.36 * Math.sqrt(h) * (1 - h) * 2.4 - Math.abs(x + 0.09 * Math.sin(h * 7)) },
  liquid: (x, y) => 0.5 - Math.hypot(x, Math.max(y, 0) * (0.72 - y * 0.25) + Math.min(y, 0) + 0.12),
  mist: (x, y) => Math.max(0.34 - Math.hypot(x + 0.22, y - 0.02), 0.38 - Math.hypot(x - 0.16, y - 0.12), 0.27 - Math.hypot(x - 0.42, y + 0.06), 0.24 - Math.hypot(x + 0.46, y + 0.1)),
  ground: (x, y) => Math.min(0.42 - Math.abs(x) * 0.7 - (y + 0.15) * 0.9 + 0.07 * Math.sin(x * 9), y + 0.52),
  stars: (x, y) => { const a = Math.atan2(x, y), r = Math.hypot(x, y); return 0.2 + 0.34 * Math.pow(Math.abs(Math.cos(a * 2.5)), 1.6) - r },
  growth: (x, y) => Math.max(0.05 - Math.abs(x) - Math.max(0, y - 0.1) - Math.max(0, -0.55 - y), 0.30 - Math.hypot((x - 0.24) * 0.72 + (y - 0.12) * 0.5, (y - 0.12) * 1.25 - (x - 0.24) * 0.8), 0.28 - Math.hypot((x + 0.24) * 0.72 - (y - 0.3) * 0.5, (y - 0.3) * 1.25 + (x + 0.24) * 0.8)),
  pulse: (x, y) => { const u = Math.abs(x) * 1.25, v = y * 1.25 + 0.12; return 0.62 - Math.hypot(u, v - Math.sqrt(u) * 0.62) },
  rays: (x, y) => { const a = Math.atan2(x, y), r = Math.hypot(x, y); return Math.max(0.27 - r, r > 0.33 ? Math.min(0.055 - Math.abs(Math.sin(a * 4)) * r * 0.22, 0.62 - r) : -1) },
  rings: (x, y) => { const r = Math.hypot(x, y); return Math.max(0.055 - Math.abs(r - 0.5), 0.05 - Math.abs(r - 0.3), 0.12 - r) },
  facets: (x, y) => 0.5 - Math.max(Math.abs(x) * 1.25 + Math.max(0, y - 0.12) * 0.85, Math.abs(x) * 0.95 - Math.min(0, y) * 0.9, y * 1.1 + 0.02),
  spiral: (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x); return r > 0.6 ? 0.6 - r : 0.055 + r * 0.06 - Math.abs(((r * 9 - a / Math.PI / 2 * 2) % 1 + 1) % 1 - 0.5) * 0.17 },
  void: (x, y) => { const r = Math.hypot(x, y); return 0.075 - Math.abs(r - 0.46) + 0.04 * Math.sin(Math.atan2(y, x) * 3) },
}
/** A little felt figure of the element's own movement, on a paper backdrop, like the paintings. RGBA from the top row down. */
export function standIn(id: string, size: number): Uint8Array {
  const look = lookOf(id), bright = rgb(look.bright), deep = rgb(look.deep), shape = SHAPES[look.motion], seed = elementOf(id)?.slot ?? 7, out = new Uint8Array(size * size * 4)
  for (let j = 0, k = 0; j < size; j++) for (let i = 0; i < size; i++, k += 4) {
    const x = (i + 0.5) / size * 2 - 1, y = 1 - (j + 0.5) / size * 2, fuzz = (noise(x * 24 + seed, y * 24) - 0.5) * 0.045, at = (u: number, v: number) => shape(u, v, seed), d = at(x, y) + fuzz
    const floor = step(-0.42, -0.62, y), spot = 1 - Math.hypot(x * 0.8, (y - 0.1) * 0.8), grain = 0.94 + 0.12 * noise(i * 0.9, j * 0.9 + seed), cast = step(0.02, -0.22, -at(x * 0.9 - 0.06, (y + 0.60) * 4)) * floor
    const wool = 0.80 + 0.34 * noise(x * 13 + y * 7 + seed, y * 13 - x * 9) , inside = step(-0.012, 0.02, d), thick = step(0, 0.16, d), slope = (at(x - 0.05, y + 0.05) - at(x + 0.05, y - 0.05)) * 3.2
    for (let c = 0; c < 3; c++) {
      const paper = (deep[c]! * 0.62 + 0.05) * (0.55 + 0.62 * Math.max(0, spot)) * grain * (1 + floor * 0.16) * (1 - cast * 0.55), felt = (bright[c]! * (0.62 + 0.3 * thick - Math.max(-0.42, Math.min(0.42, slope)) * -0.5) + deep[c]! * 0.10) * wool
      out[k + c] = Math.max(0, Math.min(255, (paper * (1 - inside) + felt * inside) * 255))
    }
    out[k + 3] = 255
  }
  return out
}
/** A square picture and every smaller one of it, down to `least` across. */
export function shrunk(data: Uint8Array | Uint8ClampedArray, wide: number, high: number, bytes: 1 | 4, levels: number): { data: Uint8Array; wide: number; high: number }[] {
  const out = [{ data: new Uint8Array(data.buffer as ArrayBuffer, data.byteOffset, data.byteLength), wide, high }]
  for (let l = 1; l < levels; l++) {
    const from = out[l - 1]!, w = from.wide >> 1, h = from.high >> 1, to = new Uint8Array(w * h * bytes), row = from.wide * bytes
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) for (let b = 0; b < bytes; b++, k++) { const i = 2 * y * row + 2 * x * bytes + b; to[k] = from.data[i]! + from.data[i + bytes]! + from.data[i + row]! + from.data[i + row + bytes]! + 2 >> 2 }
    out.push({ data: to, wide: w, high: h })
  }
  return out
}

// ---- Words
export function broken(c: Ctx, text: string, wide: number): string[] { const out: string[] = []; let row = ''; for (const word of text.split(' ')) { const more = row ? row + ' ' + word : word; if (row && c.measureText(more).width > wide) { out.push(row); row = word } else row = more } if (row) out.push(row); return out }
/** The largest size at which it fits, and how it breaks there. */
function fitted(c: Ctx, text: string, wide: number, high: number, most: number, least: number, font: (size: number) => string, lead = 1.16) {
  for (let size = most; ; size--) { c.font = font(size); const rows = broken(c, text, wide); if (size <= least || rows.length * size * lead <= high && rows.every(r => c.measureText(r).width <= wide)) return { rows, size, lead: size * lead } }
}
/** One place's words, white on black: its name along the top of the tile, or its riddle over all of it. */
export function paintPlace(c: Ctx, wide: number, high: number, name: number, slot: number, found: boolean) {
  const e = ELEMENTS[slot]!; c.fillStyle = '#000'; c.fillRect(0, 0, wide, high); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'
  if (found) { const { rows, size } = fitted(c, e.name, wide - 12, name, 27, 13, s => `bold ${s}px ${SERIF}`); c.font = `bold ${size}px ${SERIF}`; c.fillText(rows.length > 1 ? e.name : rows[0]!, wide / 2, name / 2 + 1, wide - 10); return }
  const { rows, lead } = fitted(c, e.riddle, wide - 22, high - 22, 25, 12, s => `italic bold ${s}px ${SERIF}`); rows.forEach((row, i) => c.fillText(row, wide / 2, high / 2 + (i - (rows.length - 1) / 2) * lead))
}
export function paintSign(c: Ctx, y: number, wide: number, high: number, name: string, found: number, all: number, turns = false) {
  c.fillStyle = '#000'; c.fillRect(0, y, wide, high); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = `bold ${high * 0.56}px ${SERIF}`; if (turns) { c.fillText('‹', high * 0.34, y + high * 0.48); c.textAlign = 'center'; c.fillText(name + '  ' + found + '/' + all, wide / 2, y + high * 0.53, wide - high * 2.4); c.textAlign = 'right'; c.fillText('›', wide - high * 0.34, y + high * 0.48); return } c.fillText(name, high * 0.42, y + high * 0.53, wide - high * 2.6); c.textAlign = 'right'; c.font = `bold ${high * 0.46}px ${SERIF}`; c.fillText(found + '/' + all, wide - high * 0.36, y + high * 0.54)
}
/** Words in the air: a line, and a smaller one that may run on. Returns how much of the height it took. */
export function paintSaying(c: Ctx, wide: number, high: number, line: string, more: string, grow = 1, boxed = false, strong = false) {
  c.clearRect(0, 0, wide, high); if (!line) return 0
  const pad = boxed ? 40 : 24, first = fitted(c, line, wide - pad * 2, (high - pad * 1.6) * (more ? 0.56 : 1), Math.round(72 * grow), 26, s => `bold ${s}px ${SERIF}`), second = more ? fitted(c, more, wide - pad * 2, high - pad * 1.4 - first.rows.length * first.lead - 14, Math.round(46 * grow), 26, s => `${s}px ${SERIF}`) : null
  // A last word alone on a line of its own reads worse than slightly smaller letters.
  if (!boxed && first.rows.length === 2) { let size = first.size; const { lead } = first, fits = () => { c.font = `bold ${size}px ${SERIF}`; return c.measureText(line).width <= wide - pad * 2 }; while (size > first.size * 0.72 && !fits()) size -= 2; if (fits()) { first.lead = lead * size / first.size; first.size = size; first.rows = [line] } }
  const tall = first.rows.length * first.lead + (second ? 14 + second.rows.length * second.lead : 0) + pad * 1.4, top = boxed ? high - tall : (high - tall) / 2
  if (boxed || strong) { c.fillStyle = strong ? '#000000' : 'rgba(26,13,10,0.93)'; c.strokeStyle = GOLD; c.lineWidth = 5; c.beginPath(); c.roundRect(4, top + 3, wide - 8, tall - 7, 26); c.fill(); c.stroke() }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; let y = top + pad * 0.7
  const say = (rows: string[], size: number, lead: number, color: string, weight: string) => { c.font = `${weight}${size}px ${SERIF}`; for (const row of rows) { y += lead / 2; if (!boxed && !strong) { c.strokeStyle = 'rgba(20,8,6,0.92)'; c.lineWidth = size * 0.24; c.strokeText(row, wide / 2, y) } c.fillStyle = color; c.fillText(row, wide / 2, y); y += lead / 2 } }
  say(first.rows, first.size, first.lead, '#ffe9b8', 'bold '); if (second) { y += 14; say(second.rows, second.size, second.lead, '#f3ead8', '') }
  return tall / high
}

// ---- The open book
export const BOOK_SIZE = { wide: 1440, high: Math.round(1440 * BOOK.height / BOOK.width) } as const
export type BookLook = { grow: number; strong: boolean; over: string | null; picture: (id: string) => Picture }
export function paintBook(c: Ctx, spots: readonly Spot[], look: BookLook) {
  const { wide: W, high: H } = BOOK_SIZE, { strong } = look
  c.fillStyle = strong ? '#fffaf0' : PAPER; c.fillRect(0, 0, W, H)
  if (!strong) {
    const age = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62); age.addColorStop(0, 'rgba(255,248,225,0.5)'); age.addColorStop(1, 'rgba(120,74,30,0.42)'); c.fillStyle = age; c.fillRect(0, 0, W, H)
    for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(110,70,30,${0.02 + hash(i, 3) * 0.05})`; c.beginPath(); c.arc(hash(i, 1) * W, hash(i, 2) * H, 6 + hash(i, 4) * 46, 0, 7); c.fill() }
  }
  const fold = c.createLinearGradient(W * 0.44, 0, W * 0.56, 0); fold.addColorStop(0, 'rgba(60,30,10,0)'); fold.addColorStop(0.5, 'rgba(50,24,8,0.6)'); fold.addColorStop(1, 'rgba(60,30,10,0)'); c.fillStyle = fold; c.fillRect(W * 0.44, 0, W * 0.12, H)
  c.strokeStyle = strong ? INK : GOLD; c.lineWidth = 3; for (const side of [LEAF.left, LEAF.right]) c.strokeRect((side.x - 0.018) * W, 0.030 * H, (side.w + 0.036) * W, 0.94 * H)
  c.textBaseline = 'middle'
  const text = (words: string, x: number, y: number, w: number, h: number, size: number, style: string, color: string, align: CanvasTextAlign = 'left') => { const { rows, size: s, lead } = fitted(c, words, w, h, Math.round(size), 15, n => `${style} ${n}px ${SERIF}`); c.font = `${style} ${s}px ${SERIF}`; c.fillStyle = color; c.textAlign = align; rows.forEach((row, i) => c.fillText(row, align === 'center' ? x + w / 2 : x, y + h / 2 + (i - (rows.length - 1) / 2) * lead, w)) }
  for (const { line, key, x: ux, y: uy, w: uw, h: uh } of spots) {
    const x = ux * W, y = uy * H, w = uw * W, h = uh * H, over = key && !key.off && key.id === look.over
    if (line.t === 'head') text(line.text, x, y, w, h, 46 * look.grow, 'bold', WINE, 'center')
    else if (line.t === 'say') text(line.text, x, y, w, h, (line.look === 'riddle' ? 38 : line.look === 'small' ? 25 : line.look === 'recipe' ? 30 : 31) * look.grow, line.look === 'riddle' ? 'italic' : line.look === 'recipe' ? 'bold' : '', line.look === 'small' && !strong ? FADED : INK, line.look === 'note' ? 'left' : 'center')
    else if (line.t === 'picture') {
      const r = h * 0.47, cx = x + w / 2, cy = y + h / 2, art = line.found ? look.picture(line.element) : null, own = lookOf(line.element)
      c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip(); if (art) c.drawImage(art, cx - r, cy - r, r * 2, r * 2); else { const g = c.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.1, cx, cy, r); g.addColorStop(0, line.found ? own.bright : '#6b5a66'); g.addColorStop(1, line.found ? own.deep : '#1c1420'); c.fillStyle = g; c.fillRect(cx - r, cy - r, r * 2, r * 2); if (!line.found) { c.fillStyle = '#d8c49a'; c.font = `bold ${r}px ${SERIF}`; c.textAlign = 'center'; c.fillText('?', cx, cy + r * 0.06) } } c.restore()
      c.strokeStyle = GOLD; c.lineWidth = 9; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke(); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, r + 5, 0, 7); c.stroke()
    } else if (line.t === 'bar') {
      text(line.label, x, y, w * 0.74, h * 0.42, 28 * look.grow, 'bold', INK); text(line.value + ' of ' + line.of, x + w * 0.74, y, w * 0.26, h * 0.42, 25, '', INK); if (line.detail) text(line.detail, x, y + h * 0.40, w, h * 0.26, 21 * look.grow, '', FADED)
      const top = y + h * (line.detail ? 0.70 : 0.50), tall = h * 0.15; c.fillStyle = 'rgba(80,45,15,0.28)'; c.fillRect(x, top, w, tall); c.fillStyle = line.value >= line.of ? '#3f7a35' : GOLD; c.fillRect(x, top, w * Math.min(1, line.value / line.of), tall)
    } else if (key) {
      if (line.t === 'entry') {
        if (key.on || over) { c.fillStyle = over ? 'rgba(185,138,58,0.45)' : 'rgba(109,31,44,0.20)'; c.beginPath(); c.roundRect(x, y, w, h, 12); c.fill() }
        const art = line.found ? look.picture(line.element) : null, own = lookOf(line.element), r = h * 0.40, cx = x + r + 8, cy = y + h / 2; c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip(); if (art) c.drawImage(art, cx - r, cy - r, r * 2, r * 2); else { c.fillStyle = line.found ? own.bright : '#3a2c3a'; c.fillRect(cx - r, cy - r, r * 2, r * 2) } c.restore(); c.strokeStyle = GOLD; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke()
        text(key.label, x + r * 2 + 24, y, w - r * 2 - 32, h, (line.found ? 33 : 25) * look.grow, line.found ? 'bold' : 'italic', INK); c.strokeStyle = 'rgba(90,55,20,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y + h + 2); c.lineTo(x + w, y + h + 2); c.stroke(); continue
      }
      c.globalAlpha = key.off ? 0.45 : 1; c.fillStyle = over ? '#e8b75a' : key.on ? WINE : strong ? '#ffffff' : 'rgba(255,246,220,0.75)'; c.strokeStyle = key.on ? WINE : '#8a5f2a'; c.lineWidth = 2.5; c.beginPath(); c.roundRect(x, y, w, h, Math.min(14, h / 3)); c.fill(); c.stroke()
      text(key.label, x + 8, y, w - 16, h, (line.across ? 34 : 27) * look.grow, 'bold', over ? INK : key.on ? '#fff3d6' : INK, 'center'); c.globalAlpha = 1
    }
  }
}

// ---- Stained glass
/** The moon over a tower, with the four beginnings round it, in lead and colored glass. */
export function paintWindow(c: Ctx, w: number, h: number) {
  const night = c.createLinearGradient(0, 0, 0, h); night.addColorStop(0, '#1a2a78'); night.addColorStop(0.55, '#4a2f8c'); night.addColorStop(1, '#c2553c'); c.fillStyle = night; c.fillRect(0, 0, w, h)
  const mx = w / 2, my = h * 0.36, r = w * 0.27
  const wedge = (a0: number, a1: number, r0: number, r1: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.arc(mx, my, r1, a0, a1); c.arc(mx, my, r0, a1, a0, true); c.fill(); c.stroke() }
  c.strokeStyle = '#0b070c'; c.lineJoin = 'round'; c.lineWidth = w * 0.012
  for (let ring = 0; ring < 5; ring++) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + ring * 0.2, tone = hash(i, ring); wedge(a, a + Math.PI / 8, r * (1.28 + ring * 0.62), r * (1.28 + (ring + 1) * 0.62), `hsl(${215 + tone * 70 + ring * 14}, ${58 + tone * 20}%, ${26 + hash(ring, i) * 24}%)`) }
  for (let i = 0; i < 24; i++) wedge(i / 24 * Math.PI * 2, (i + 1) / 24 * Math.PI * 2, r, r * 1.28, i % 2 ? '#e9a23a' : '#c4552a')
  const moon = c.createRadialGradient(mx - r * 0.2, my - r * 0.25, r * 0.1, mx, my, r); moon.addColorStop(0, '#fffbe6'); moon.addColorStop(1, '#f3cf7a'); c.fillStyle = moon; c.beginPath(); c.arc(mx, my, r, 0, 7); c.fill(); c.lineWidth = w * 0.018; c.stroke()
  // The tower, small against it.
  c.fillStyle = '#2a1a3c'; c.beginPath(); c.moveTo(mx - w * 0.055, h); c.lineTo(mx - w * 0.045, my + r * 0.1); c.lineTo(mx, my - r * 0.62); c.lineTo(mx + w * 0.045, my + r * 0.1); c.lineTo(mx + w * 0.055, h); c.fill(); c.stroke(); c.fillStyle = '#ffd36a'; for (const y of [0.42, 0.56, 0.7]) { c.beginPath(); c.ellipse(mx, h * y, w * 0.014, w * 0.024, 0, 0, 7); c.fill() }
  // Hills, and the four that everything begins with.
  ;[['#3f6f3a', 0.80, 0.05], ['#2c5230', 0.88, -0.05]].forEach(([tone, y, lean]) => { c.fillStyle = tone as string; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * (Number(y) - Number(lean))); c.quadraticCurveTo(w * 0.35, h * (Number(y) - 0.06), w, h * (Number(y) + Number(lean))); c.lineTo(w, h); c.fill(); c.stroke() })
  ;(['fire', 'water', 'air', 'earth'] as const).forEach((id, i) => { const x = w * (i % 2 ? 0.80 : 0.20), y = h * (i < 2 ? 0.72 : 0.90), s = w * 0.10, own = lookOf(id), g = c.createRadialGradient(x - s * 0.3, y - s * 0.3, s * 0.1, x, y, s); g.addColorStop(0, own.bright); g.addColorStop(1, own.deep); c.fillStyle = g; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill(); c.stroke(); c.lineWidth = w * 0.014; const up = id === 'fire' || id === 'air' ? -1 : 1; c.beginPath(); c.moveTo(x, y + up * s * 0.62); c.lineTo(x + s * 0.58, y - up * s * 0.42); c.lineTo(x - s * 0.58, y - up * s * 0.42); c.closePath(); if (id === 'air' || id === 'earth') { c.moveTo(x - s * 0.42, y + up * s * 0.12); c.lineTo(x + s * 0.42, y + up * s * 0.12) } c.stroke(); c.lineWidth = w * 0.018 })
  // Lead down the middle and across.
  c.lineWidth = w * 0.02; for (const y of [0.18, 0.62]) { c.beginPath(); c.moveTo(0, h * y); c.lineTo(w, h * y); c.stroke() }
}

// ---- The gate in the hall
/** The cauldron between its shelves, the first four globes over it, and a fifth place still dark. */
export function paintLabGate(c: Ctx, width: number, height: number, top: number, detail: string) {
  const w = width, h = height, mid = w / 2
  const wall = c.createLinearGradient(0, top, 0, h); wall.addColorStop(0, '#1b1018'); wall.addColorStop(1, '#3a2018'); c.fillStyle = wall; c.fillRect(0, top, w, h - top)
  // Shelves down both sides, most places dark.
  const tones = ELEMENTS.filter((_, i) => i % 11 === 0).map(e => lookOf(e.id))
  for (const s of [-1, 1]) for (let row = 0; row < 6; row++) {
    const y = top + (h - top) * (0.13 + row * 0.125); c.fillStyle = '#5a3420'; c.fillRect(s < 0 ? 0 : w * 0.72, y, w * 0.28, 15); c.fillStyle = '#c69a4c'; c.fillRect(s < 0 ? 0 : w * 0.72, y, w * 0.28, 4)
    for (let i = 0; i < 3; i++) { const x = s < 0 ? w * (0.05 + i * 0.088) : w * (0.775 + i * 0.088), r = w * 0.036, tone = tones[(row * 6 + i + (s > 0 ? 3 : 0)) % tones.length]!, found = hash(row * 3 + i, s + 5) > 0.42, g = c.createRadialGradient(x - r * 0.3, y - r * 1.5, r * 0.1, x, y - r * 1.15, r); g.addColorStop(0, found ? tone.bright : '#3a2c34'); g.addColorStop(1, found ? tone.deep : '#17101a'); c.fillStyle = g; c.beginPath(); c.arc(x, y - r * 1.15, r, 0, 7); c.fill(); c.strokeStyle = found ? 'rgba(255,240,210,0.75)' : 'rgba(150,120,90,0.35)'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#7a4a22'; c.fillRect(x - r * 0.8, y - 9, r * 1.6, 9) }
  }
  // The window, with the moon in it.
  c.save(); c.beginPath(); const wx = mid - w * 0.17, wy = top + (h - top) * 0.06, ww = w * 0.34, wh = (h - top) * 0.42; c.moveTo(wx, wy + wh); c.lineTo(wx, wy + ww * 0.62); c.quadraticCurveTo(wx, wy + ww * 0.18, mid, wy); c.quadraticCurveTo(wx + ww, wy + ww * 0.18, wx + ww, wy + ww * 0.62); c.lineTo(wx + ww, wy + wh); c.closePath(); c.clip(); c.translate(wx, wy); paintWindow(c, ww, wh); c.restore(); c.strokeStyle = '#7a4a26'; c.lineWidth = 16; c.lineJoin = 'round'; c.stroke()
  // Light out of the pot.
  const py = top + (h - top) * 0.70, pr = w * 0.215, glow = c.createRadialGradient(mid, py, pr * 0.1, mid, py - pr * 0.4, pr * 2.4); glow.addColorStop(0, 'rgba(140,255,130,0.75)'); glow.addColorStop(0.4, 'rgba(90,220,120,0.28)'); glow.addColorStop(1, 'rgba(60,200,120,0)'); c.fillStyle = glow; c.fillRect(0, top, w, h - top)
  c.fillStyle = '#15121a'; c.beginPath(); c.ellipse(mid, py + pr * 0.62, pr * 1.02, pr * 0.86, 0, 0, 7); c.fill(); c.strokeStyle = '#4d4652'; c.lineWidth = 8; c.stroke(); for (const s of [-1, 1]) { c.beginPath(); c.arc(mid + s * pr * 1.0, py + pr * 0.35, pr * 0.16, 0, 7); c.lineWidth = 12; c.stroke() }
  const brew = c.createRadialGradient(mid, py, pr * 0.1, mid, py, pr); brew.addColorStop(0, '#d8ffb0'); brew.addColorStop(0.6, '#5fd06a'); brew.addColorStop(1, '#1f7a48'); c.fillStyle = '#2b2630'; c.beginPath(); c.ellipse(mid, py, pr * 1.06, pr * 0.32, 0, 0, 7); c.fill(); c.fillStyle = brew; c.beginPath(); c.ellipse(mid, py, pr * 0.93, pr * 0.25, 0, 0, 7); c.fill()
  // Four little globes.
  ;(['fire', 'water', 'air', 'earth'] as const).forEach((id, i) => { const a = -0.96 + i * 0.64, x = mid + Math.sin(a) * w * 0.235, y = py - pr * 0.55 - Math.cos(a) * w * 0.12, r = w * 0.058, own = lookOf(id), g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, own.bright); g.addColorStop(1, own.deep); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,244,214,0.9)'; c.lineWidth = 5; c.stroke(); c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(x - r * 0.36, y - r * 0.44, r * 0.2, r * 0.12, -0.7, 0, 7); c.fill() })
  // The name over it.
  c.fillStyle = '#24101c'; c.fillRect(0, 0, w, top); c.fillStyle = '#c69a4c'; c.fillRect(0, top - 8, w, 8); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `bold 104px ${SERIF}`; c.lineJoin = 'round'; c.strokeStyle = '#0d0508'; c.lineWidth = 14; c.strokeText('Alchemy Lab', mid, top * 0.42, w - 70); c.fillStyle = '#ffd889'; c.fillText('Alchemy Lab', mid, top * 0.42, w - 70); c.fillStyle = '#ffffff'; c.font = '44px sans-serif'; c.fillText(detail, mid, top * 0.80, w - 44)
}
