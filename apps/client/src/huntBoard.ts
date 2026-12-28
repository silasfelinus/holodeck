// The clerk's board and everything else in Finders Keepers that is written down:
// paper, stamps and buttons on a canvas. It only paints and says where its buttons
// are; huntRoom.ts decides what they do.
import type { Classification, HuntItem, Medal, Outcome, SkinPart, Vec3 } from '../../../packages/finders-keepers/contract.ts'
import { PROFILES } from '../../../packages/finders-keepers/contract.ts'
import { DEPARTMENT, RANKS } from '../../../packages/finders-keepers/words.ts'
import { build } from '../../../packages/finders-keepers/shape.ts'
import type { Shape } from '../../../packages/finders-keepers/contract.ts'
import type { Stance } from '../../../packages/finders-keepers/space.ts'
import type { BoardKind, RecordRow } from '../../../packages/finders-keepers/records.ts'
import type { Lists } from '../../../packages/finders-keepers/wire.ts'
import { SKINS, paintSkins, skinAt } from './huntSkins'
import type { Figure } from '../../../packages/finders-keepers/figures.ts'
import { drawFigure } from './huntSky'

export const BOARD = { width: 1024, height: 1152, /** Metres across. */ wide: 0.8 } as const
export const BUBBLE = { width: 768, height: 400, wide: 0.92 } as const
export const CARD = { width: 640, height: 352, wide: 0.34 } as const
export const TAG = { width: 384, height: 88, wide: 0.4 } as const
export const INVITE = { width: 1024, height: 384 } as const
export const CLOCK = { width: 512, height: 128, wide: 0.36 } as const
type Ctx = CanvasRenderingContext2D
export type Button = { id: string; x: number; y: number; w: number; h: number }
export type Row = { id: string; name: string; line: string; classification: Classification; medal: Medal | null; best: number | null; window: number | null }
/** `tint` -1: any colour will do. */
export type OrderView = { item: HuntItem; tint: number; traits: readonly number[]; name: string; /** What it may be any of. */ note: string; /** A riddle that stands there instead of a picture and a name. */ clue: string | null; count: number; found: number; /** Whose ticks they are, in a hunt for two: 0 red, 1 teal. */ by: readonly number[] }
export type Settings = { size: number; stance: Stance; crouch: boolean; sound: boolean; music: boolean }
/** A constellation that is asked for. */
export type ChartView = { figure: Figure; marks: readonly [number, number]; found: boolean; /** Whose tick it is. */ by: number }
export type BoardView = { /** Lines between stars are what counts here, and nothing is sent back. */ sky: boolean; charts: readonly ChartView[]; /** The sky stands otherwise than it was. */ turned: boolean; settings: Settings; floor: string; leave: string; /** What this location calls things that were in the way. */ cleared: string; /** Whoever hunts along, when somebody does. */ partner: string | null } & (
  | { page: 'bureau'; name: string; sites: readonly { id: string; name: string; on: boolean }[]; rows: readonly Row[] }
  | { page: 'floor'; sizes: readonly { size: number; fits: boolean }[]; headset: boolean }
  | { page: 'memo'; row: Row; incident: string; text: string; order: string; orders: readonly OrderView[]; mistakes: number | null }
  | { page: 'manifest'; /** Something is being seen to before the clock starts, and this is whether it can be passed over. */ show: 'wait' | 'skip' | null; row: Row; orders: readonly OrderView[]; wrong: number; chances: number | null; gone: number; paused: boolean }
  | { page: 'report'; row: Row; incident: string; outcome: Outcome; medal: Medal | null; record: boolean; found: number; wanted: number; wrong: number; gone: number; seconds: number; longest: number; remark: string; next: string | null; points: number | null; /** Where that stands among the records, or why nowhere. */ filed: string }
  | { page: 'crew'; name: string; /** What stands in the way of hunting together, when something does. */ hitch: { text: string; again: boolean } | null; people: readonly { name: string; kit: number; you: boolean; here: boolean }[] | null; lists: Lists; /** Whether this job has more than one list to give out. */ splits: boolean; tables: readonly { id: string; host: string; job: string; full: boolean }[] }
  | { page: 'records'; name: string; board: BoardKind; /** Null while they are being fetched. */ rows: readonly RecordRow[] | null; of: number; listed: boolean; hitch: string | null; /** Whether a room can be played from here. */ plays: boolean }
)
export const BOARD_NAMES: Readonly<Record<BoardKind, string>> = { headset: 'Headset', page: 'Page', pair: 'Pairs' }
const INK = '#1c1026', PAPER = '#fff1cf', RED = '#d8402f', TEAL = '#2f9f98', GOLD = '#e8a92e', FADED = '#7a5f6e'
export const MEDAL_COLORS: Readonly<Record<Medal, string>> = { bronze: '#c87a3f', silver: '#b9c2d6', gold: '#f2bd2e', platinum: '#a9e6e4' }
const FAT = '900 {}px "Cooper Black", "Souvenir", Georgia, "Noto Serif", serif', TYPE = '700 {}px "Courier New", "Cutive Mono", "Noto Sans Mono", monospace'
const font = (face: string, size: number) => face.replace('{}', String(Math.round(size)))
export const minutes = (seconds: number) => { const s = Math.max(0, Math.ceil(seconds)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }

export function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = []
  for (const part of text.split('\n')) { let line = ''; for (const word of part.split(' ')) { const next = line ? line + ' ' + word : word; if (line && ctx.measureText(next).width > width) { lines.push(line); line = word } else line = next } lines.push(line) }
  return lines
}
/** Text in a box, as large as fits. Answers how far down it went. */
export function fit(ctx: Ctx, text: string, face: string, [x, y, w, h]: readonly [number, number, number, number], most: number, align: 'left' | 'center' = 'left', least = 18): number {
  let size = most, lines: string[] = []
  for (; size > least; size -= 2) { ctx.font = font(face, size); lines = wrap(ctx, text, w); if (lines.length * size * 1.2 <= h && lines.every(line => ctx.measureText(line).width <= w)) break }
  ctx.textAlign = align; ctx.textBaseline = 'top'
  const top = align === 'center' ? y + (h - lines.length * size * 1.2) / 2 : y
  lines.forEach((line, i) => ctx.fillText(line, align === 'center' ? x + w / 2 : x, top + i * size * 1.2))
  return top + lines.length * size * 1.2
}
export const rounded = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r) }

type Face = { points: [number, number][]; z: number; fill: string; /** What is painted on it: a cell of the sheet, and where on it each corner is. */ on?: { cell: number; at: [number, number][] } }
const pictures = new Map<string, { faces: Face[]; size: number }>(), stills = new Map<string, HTMLCanvasElement>(), STILL = 320
const sheets = new Map<string, HTMLCanvasElement>()
const canvas = (width: number, height: number) => { const c = document.createElement('canvas'); c.width = width; c.height = height; return c }
function skins(which = '') { let sheet = sheets.get(which); if (!sheet) { sheets.set(which, sheet = canvas(SKINS.size, SKINS.size)); paintSkins(sheet.getContext('2d')!, which || undefined) } return sheet }
/** A thing drawn from its own model, seen from a little above. `tint` -1 is any colour; `traits` as they are on a copy of it. */
export function drawItem(ctx: Ctx, item: HuntItem, tint: number, cx: number, cy: number, size: number, tilt = 0, traits: readonly number[] = []) {
  if (!Array.isArray(item.model)) return
  const key = [item.id, tint, ...traits].join('/')
  if (item.skin) {
    // One with something painted on it takes a while: it is drawn once, and copied from then on.
    let still = stills.get(key)
    if (!still) { still = canvas(STILL, STILL); drawFaces(still.getContext('2d')!, item, tint, STILL / 2, STILL / 2, STILL * 0.9, 0, traits, key); stills.set(key, still) }
    const k = size / 0.9; ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt * 0.3); ctx.drawImage(still, -k / 2, -k / 2, k, k); ctx.restore()
  } else drawFaces(ctx, item, tint, cx, cy, size, tilt, traits, key)
}
function drawFaces(ctx: Ctx, item: HuntItem, tint: number, cx: number, cy: number, size: number, tilt: number, traits: readonly number[], key: string) {
  let made = pictures.get(key)
  if (!made) {
    const worn = (item.traits ?? []).flatMap((t, i) => t.options[traits[i] ?? 0]?.model ?? []), cell = (part: SkinPart) => item.traits?.map((t, i) => [t.id, t.options[traits[i] ?? 0]?.cell] as const).find(([id]) => id === part)?.[1] ?? 0
    const g = build([...(item.model as Shape[]), ...worn], undefined, undefined, false), color = item.tints?.[tint]?.color ?? (item.tints ? '#e6dccb' : '#ffffff'), own = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255), yaw = item.skin ? -0.5 : 0.55, pitch = item.skin ? 0.2 : 0.32
    const raw = (i: number): Vec3 => [g.positions[i * 3]!, g.positions[i * 3 + 1]!, g.positions[i * 3 + 2]!]
    const put = (i: number): Vec3 => { const [x, y, z] = raw(i), a = x * Math.cos(yaw) - z * Math.sin(yaw), b = x * Math.sin(yaw) + z * Math.cos(yaw); return [-a, y * Math.cos(pitch) - b * Math.sin(pitch), y * Math.sin(pitch) + b * Math.cos(pitch)] }
    const faces: Face[] = []
    let most = 0
    for (let i = 0; i < g.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => put(g.indices[i + k]!)) as [Vec3, Vec3, Vec3], turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
      for (const p of [a, b, c]) most = Math.max(most, Math.abs(p[0]), Math.abs(p[1]))
      if (turn < 0) continue
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const, n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const, light = (n[1] * 0.75 - n[0] * 0.4 + n[2] * 0.5) / (Math.hypot(...n) || 1), k = light > 0.42 ? 1 : light > 0 ? 0.82 : 0.6, at = g.indices[i]! * 4, code = g.colors[at + 3]!
      const face: Face = { points: [a, b, c].map(p => [p[0], p[1]] as [number, number]), z: a[2] + b[2] + c[2], fill: 'rgb(' + [0, 1, 2].map(j => Math.round(255 * k * (code < 0.75 ? own[j]! : g.colors[at + j]!))).join() + ')' }
      const part: SkinPart | null = code > 0.75 || g.colors[at + 2]! > 0.5 ? null : g.colors[at]! > 0.5 ? 'coat' : 'face'
      if (part && item.skin) { const on = [0, 1, 2].map(j => skinAt(item, part, raw(g.indices[i + j]!))); if (on.every(p => p)) face.on = { cell: cell(part), at: on as [number, number][] } }
      faces.push(face)
    }
    faces.sort((a, b) => a.z - b.z); made = { faces, size: most }; pictures.set(key, made)
  }
  const k = size / 2 / made.size
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt); ctx.lineJoin = 'round'
  const each = (draw: (path: [number, number][], fill: string, on: Face['on']) => void) => { for (const f of made!.faces) draw(f.points, f.fill, f.on) }
  const path = (points: [number, number][]) => { ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x * k, -y * k) : ctx.moveTo(x * k, -y * k)); ctx.closePath() }
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(5, size * 0.05); each(points => { path(points); ctx.stroke() })
  ctx.lineWidth = 1; each((points, fill, on) => { path(points); ctx.fillStyle = ctx.strokeStyle = fill; ctx.fill(); ctx.stroke(); if (on) laid(ctx, points.map(([x, y]) => [x * k, -y * k]), on, skins(item.sheet)) })
  ctx.restore()
}
/** A corner of the sheet, pulled over three points. */
function laid(ctx: Ctx, points: number[][], { cell, at }: NonNullable<Face['on']>, sheet: HTMLCanvasElement) {
  const one = SKINS.size / SKINS.across, [a, b, c] = at.map(([u, v]) => [(cell % SKINS.across + u) * one, (Math.floor(cell / SKINS.across) + 1 - v) * one]) as [number[], number[], number[]], [p, q, r] = points as [number[], number[], number[]]
  const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, vx = c[0]! - a[0]!, vy = c[1]! - a[1]!, det = ux * vy - vx * uy
  if (Math.abs(det) < 1e-6) return
  const m = [0, 1].map(j => { const s = q[j]! - p[j]!, t = r[j]! - p[j]!, x = (s * vy - t * uy) / det, y = (t * ux - s * vx) / det; return [x, y, p[j]! - x * a[0]! - y * a[1]!] }) as [number[], number[]]
  ctx.save()
  // A hair wider than the face, or its neighbours would show between them.
  const mx = (p[0]! + q[0]! + r[0]!) / 3, my = (p[1]! + q[1]! + r[1]!) / 3; ctx.beginPath(); for (const [x, y] of points) { const d = Math.hypot(x! - mx, y! - my) || 1; ctx.lineTo(x! + (x! - mx) / d * 0.9, y! + (y! - my) / d * 0.9) } ctx.closePath(); ctx.clip()
  ctx.transform(m[0][0]!, m[1][0]!, m[0][1]!, m[1][1]!, m[0][2]!, m[1][2]!); ctx.drawImage(sheet, cell % SKINS.across * one, Math.floor(cell / SKINS.across) * one, one, one, cell % SKINS.across * one, Math.floor(cell / SKINS.across) * one, one, one); ctx.restore()
}
/** What an order looks like: the thing itself, or, for a riddle, that nobody has said. */
function drawOrder(ctx: Ctx, o: OrderView, x: number, y: number, size: number, tilt: number) {
  if (o.clue === null) { drawItem(ctx, o.item, o.tint, x, y, size, tilt, o.traits); return }
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.1); ctx.font = font(FAT, size * 0.86); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = size * 0.1; ctx.strokeText('?', 0, size * 0.04); ctx.fillStyle = GOLD; ctx.fillText('?', 0, size * 0.04); ctx.restore()
}
export function drawMedal(ctx: Ctx, medal: Medal | null, x: number, y: number, r: number) {
  ctx.save(); ctx.translate(x, y); ctx.lineWidth = r * 0.12; ctx.strokeStyle = INK
  if (!medal) { ctx.setLineDash([r * 0.2, r * 0.16]); ctx.strokeStyle = FADED; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, 7); ctx.stroke(); ctx.restore(); return }
  for (const k of [-1, 1]) { ctx.fillStyle = k < 0 ? RED : TEAL; ctx.beginPath(); ctx.moveTo(k * r * 0.1, r * 0.4); ctx.lineTo(k * r * 0.75, r * 1.65); ctx.lineTo(k * r * 0.35, r * 1.5); ctx.lineTo(k * r * 0.05, r * 1.75); ctx.closePath(); ctx.fill(); ctx.stroke() }
  ctx.fillStyle = MEDAL_COLORS[medal]; ctx.beginPath(); for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, d = r * (i % 2 ? 0.9 : 1.04); ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d) } ctx.closePath(); ctx.fill(); ctx.stroke()
  // Its face, which has seen the paperwork.
  ctx.fillStyle = PAPER; for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(k * r * 0.27, -r * 0.14, r * 0.2, r * 0.27, 0, 0, 7); ctx.fill(); ctx.stroke() }
  ctx.fillStyle = INK; for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(k * r * 0.27 + r * 0.05, -r * 0.08, r * 0.09, 0, 7); ctx.fill() }
  ctx.beginPath(); ctx.arc(0, r * 0.22, r * 0.36, medal === 'bronze' ? 0.3 : 0.1, Math.PI - (medal === 'bronze' ? 0.3 : 0.1)); ctx.stroke()
  ctx.restore()
}
function paper(ctx: Ctx, w: number, h: number) {
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(200,120,60,.07)'; for (let i = 0; i < 60; i++) { const a = Math.sin(i * 91.7) * 0.5 + 0.5, b = Math.sin(i * 47.3 + 2) * 0.5 + 0.5; ctx.beginPath(); ctx.arc(a * w, b * h, 6 + a * b * 60, 0, 7); ctx.fill() }
  ctx.strokeStyle = 'rgba(150,80,40,.35)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(w * 0.86, h * 0.9, 62, 0.4, 6.1); ctx.stroke()
}

/** Paints a page; answers with its buttons, in canvas pixels. `hot` is the one pointed at. */
export function paintBoard(ctx: Ctx, view: BoardView, hot: string | null): Button[] {
  const { width: W, height: H } = BOARD, buttons: Button[] = [], M = 56
  const button = (id: string, text: string, x: number, y: number, w: number, h: number, fill = TEAL, ink = PAPER) => {
    const on = hot === id; buttons.push({ id, x, y, w, h })
    ctx.fillStyle = INK; rounded(ctx, x + 4, y + 7, w, h, 20); ctx.fill()
    ctx.fillStyle = on ? '#ffe27a' : fill; rounded(ctx, x, on ? y + 3 : y, w, h, 20); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke()
    ctx.fillStyle = on ? INK : ink; fit(ctx, text, FAT, [x + 14, y + 6 + (on ? 3 : 0), w - 28, h - 10], h > 90 ? 46 : 34, 'center')
  }
  const title = (text: string, small: string) => {
    ctx.fillStyle = INK; ctx.fillRect(0, 0, W, 128); ctx.fillStyle = GOLD; ctx.fillRect(0, 128, W, 8)
    ctx.fillStyle = PAPER; fit(ctx, text, FAT, [M, 22, W - M * 2, 62], 56); ctx.fillStyle = GOLD; fit(ctx, small, TYPE, [M, 86, W - M * 2, 34], 25)
  }
  const stamp = (text: string, x: number, y: number, color: string, tilt = -0.12, size = 46) => { ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.font = font(FAT, size); const w = ctx.measureText(text).width + 44; ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 7; ctx.globalAlpha = 0.86; rounded(ctx, -w / 2, -size * 0.8, w, size * 1.6, 10); ctx.stroke(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 3); ctx.restore() }
  const say = (text: string, y: number, size = 30, color = INK, face = TYPE, h = 400) => { ctx.fillStyle = color; return fit(ctx, text, face, [M, y, W - M * 2, h], size) }
  ctx.save(); paper(ctx, W, H); ctx.lineCap = 'round'

  if (view.page === 'bureau') {
    title(DEPARTMENT.bureau, DEPARTMENT.name + '. ' + 'Site: ' + view.name)
    // As many rows as the location has jobs, over a row of its neighbours.
    const from = 156, pitch = Math.min(158, 640 / view.rows.length), high = pitch - 14, k = high / 144
    view.rows.forEach((row, i) => {
      const y = from + i * pitch, on = hot === 'open:' + row.id
      buttons.push({ id: 'open:' + row.id, x: M - 16, y, w: W - M * 2 + 32, h: high })
      ctx.fillStyle = INK; rounded(ctx, M - 12, y + 7, W - M * 2 + 32, high, 18); ctx.fill(); ctx.fillStyle = on ? '#ffe27a' : '#ffe3a8'; rounded(ctx, M - 16, y, W - M * 2 + 32, high, 18); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke()
      ctx.fillStyle = INK; fit(ctx, row.name, FAT, [M + 8, y + 12 * k, 700, 50 * k], 42 * k); ctx.fillStyle = FADED; fit(ctx, row.line, TYPE, [M + 8, y + 62 * k, 700, 31 * k], 25 * k, 'left', 16)
      ctx.fillStyle = RED; fit(ctx, PROFILES[row.classification].label + (row.window ? ', ' + minutes(row.window) : ', no hurry') + (row.best !== null ? '. Best ' + minutes(row.best) : ''), TYPE, [M + 8, y + 101 * k, 700, 32 * k], 27 * k)
      drawMedal(ctx, row.medal, W - M - 66, y + 56 * k, 37 * k)
    })
    const wide = (W - M * 2 + 32 - 16 * (view.sites.length - 1)) / view.sites.length
    view.sites.forEach((site, i) => button('site:' + site.id, site.name, M - 16 + i * (wide + 16), 806, wide, 72, site.on ? RED : '#c9a27a', site.on ? PAPER : INK))
    // A page has no floor to measure.
    const own = [['records:', DEPARTMENT.records, GOLD], ['crew', view.partner ? 'With ' + view.partner : 'Hunt with someone', TEAL], ...(view.floor ? [['floor', 'Floor: ' + view.floor, '#8a5cc4']] : [])] as const, part = (W - M * 2 + 32 - 16 * (own.length - 1)) / own.length
    own.forEach(([id, text, fill], i) => button(id, text, M - 16 + i * (part + 16), 902, part, 74, fill, fill === GOLD ? INK : PAPER))
  } else if (view.page === 'floor') {
    title(DEPARTMENT.space, 'Form 2x2-B: how much of the room is yours?')
    const row = (label: string, y: number, options: readonly { id: string; text: string; on: boolean; off?: boolean }[]) => {
      ctx.fillStyle = INK; fit(ctx, label, FAT, [M, y, W - M * 2, 44], 34)
      const w = (W - M * 2 - 20 * (options.length - 1)) / options.length
      options.forEach((o, i) => { if (o.off) { ctx.globalAlpha = 0.35; ctx.fillStyle = INK; fit(ctx, o.text, TYPE, [M + i * (w + 20), y + 54, w, 84], 28, 'center'); ctx.globalAlpha = 1 } else button(o.id, o.text, M + i * (w + 20), y + 52, w, 86, o.on ? RED : '#c9a27a', o.on ? PAPER : INK) })
    }
    const walk = view.settings.stance === 'walk'
    row('How will you be working?', 166, [{ id: 'stance:walk', text: 'Walking about', on: walk }, { id: 'stance:stand', text: 'Standing still', on: view.settings.stance === 'stand' }, { id: 'stance:sit', text: 'Sitting', on: view.settings.stance === 'sit' }])
    if (walk) {
      row('Clear floor', 336, view.sizes.map(({ size, fits }) => ({ id: 'size:' + size, text: size + ' x ' + size + ' m', on: view.settings.size === size, off: !fits })))
      row('Knees', 506, [{ id: 'crouch:on', text: 'Can crouch', on: view.settings.crouch }, { id: 'crouch:off', text: 'Nothing on the floor, please', on: !view.settings.crouch }])
    } else { ctx.fillStyle = INK; fit(ctx, 'Everything comes to you. Point at a thing and squeeze: it flies to your hand. The right stick turns you.', TYPE, [M, 350, W - M * 2, 250], 34) }
    if (view.headset) { ctx.fillStyle = FADED; fit(ctx, 'Stand in the middle of your clear floor, face the way you like, then press this:', TYPE, [M, 690, W - M * 2, 74], 28); button('centre', 'I am in the middle', M, 772, W - M * 2, 92, '#8a5cc4') }
    button('done', 'File it', M, 892, W - M * 2, 74)
  } else if (view.page === 'memo') {
    title('MEMO', DEPARTMENT.motto)
    ctx.fillStyle = RED; fit(ctx, view.incident, TYPE, [M, 160, 560, 40], 34); stamp(PROFILES[view.row.classification].label.toUpperCase(), W - 230, 196, RED, 0.08, 38)
    ctx.fillStyle = INK; fit(ctx, view.row.name, FAT, [M, 212, 610, 96], 44)
    const y = say(view.text, 322, 34, INK, TYPE, 250)
    say(view.order, y + 18, 34, RED, TYPE, 86)
    if (view.sky) {
      // Who is missing. Which of their stars count is on the chart, and that is handed out at the start.
      const n = view.charts.length, across = n > 5 ? Math.ceil(n / 2) : n, rows = Math.ceil(n / across), w = (W - M * 2) / across, h = 250 / rows
      view.charts.forEach((c, i) => { const x = M + w * (i % across + 0.5), y = 640 + h * Math.floor(i / across), size = Math.min(w * 0.62, h - 38); ctx.fillStyle = '#cfe0ec'; ctx.beginPath(); ctx.ellipse(x, y + size * 0.5, Math.min(w * 0.47, size * 0.72), size * 0.52, 0, 0, 7); ctx.fill(); ctx.save(); ctx.translate(x, y + size * 0.5); ctx.scale(size / 215, size / 215); drawFigure(ctx, c.figure); ctx.restore(); ctx.fillStyle = INK; fit(ctx, c.figure.name, TYPE, [x - w / 2 + 6, y + size + 4, w - 12, h - size - 6], 22, 'center', 11) })
    }
    const shown = view.orders.slice(0, 5), wide = (W - M * 2) / shown.length
    shown.forEach((o, i) => { const x = M + wide * (i + 0.5); ctx.fillStyle = '#ffe3a8'; ctx.beginPath(); ctx.ellipse(x, 730, Math.min(150, wide * 0.46), 112, 0, 0, 7); ctx.fill(); drawOrder(ctx, o, x, 722, Math.min(200, wide * 1.05), 0.5); ctx.fillStyle = INK; fit(ctx, o.count + ' x ' + (o.name || 'riddle'), TYPE, [x - wide / 2 + 5, shown.length > 2 ? 826 : 846, wide - 10, shown.length > 2 ? 62 : 34], 27, 'center', 12) })
    ctx.fillStyle = FADED; fit(ctx, (view.row.window ? minutes(view.row.window) + ' on the clock' : 'Take all the time you like') + (view.mistakes ? '. ' + view.mistakes + (view.sky ? ' wrong lines and it is over' : ' mistakes and CHOMP walks out') : ''), TYPE, [M, 160, 560, 40].map((v, i) => i === 1 ? 880 : i === 2 ? W - M * 2 : v) as unknown as [number, number, number, number], 24, 'center')
    button('start', 'Start', M, 916, 262, 100, RED); button('crew', view.partner ? 'With ' + view.partner : 'Hunt with someone', M + 280, 916, 226, 100, TEAL); button('again', 'Another one', M + 524, 916, 186, 100, '#c9a27a', INK); button('bureau', 'All jobs', M + 728, 916, W - M * 2 - 728, 100, '#c9a27a', INK)
  } else if (view.page === 'manifest') {
    title(DEPARTMENT.manifest, view.row.name + '. ' + (view.partner ? 'With ' + view.partner : PROFILES[view.row.classification].label))
    const tick = (o: OrderView, k: number) => view.partner && o.by[k] ? TEAL : RED
    if (view.sky && view.show) {
      stamp('IN THE WAY', W / 2, 330, RED, -0.1, 104); say('Object: Earth (1). The Department has it in hand. Kindly stand on the lawn.', 480, 40, INK, TYPE, 200)
      if (view.show === 'skip') button('skip', 'Seen it. Carry on', M + 120, 700, W - M * 2 - 240, 110, RED)
    } else if (view.sky) {
      // Everybody on the list, lit once they are where they belong.
      const n = view.charts.length, across = n > 4 ? 3 : n > 1 ? 2 : 1, rows = Math.ceil(n / across), w = (W - M * 2 + 16) / across, h = 670 / rows
      view.charts.forEach((c, i) => {
        const x = M + w * (i % across), y = 160 + h * Math.floor(i / across), id = 'chart:' + i, on = hot === id, size = Math.min(w - 40, h - 84)
        if (!c.found) buttons.push({ id, x, y, w: w - 16, h: h - 14 })
        ctx.fillStyle = on ? '#ffe27a' : c.found ? '#cfe0b0' : '#cfe0ec'; rounded(ctx, x, y, w - 16, h - 14, 20); ctx.fill(); if (on) { ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke() }
        ctx.save(); ctx.globalAlpha = c.found ? 1 : 0.42; ctx.translate(x + w / 2 - 8, y + 12 + size / 2); ctx.scale(size / 220, size / 220); drawFigure(ctx, c.figure); ctx.restore()
        ctx.fillStyle = INK; fit(ctx, c.figure.name, FAT, [x + 10, y + h - 74, w - 36, 56], 30, 'center', 13)
        if (c.found) { const tx = x + w - 56, ty = y + 40; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(tx, ty, 24, 0, 7); ctx.fill(); ctx.stroke(); ctx.strokeStyle = view.partner && c.by ? TEAL : RED; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(tx - 13, ty); ctx.lineTo(tx - 2, ty + 13); ctx.lineTo(tx + 20, ty - 19); ctx.stroke() }
      })
    }
    const many = Math.max(1, view.orders.length), high = Math.min(300, 560 / many)
    view.orders.slice(0, 6).forEach((o, i) => {
      const y = 270 + i * high
      if (many > 2) {
        // Several sorts: what each is may take two lines, and what has been found is ticked off at the right.
        const top = 166 + i * 660 / many, tall = 660 / many - 8, done = o.found >= o.count
        ctx.fillStyle = done ? '#cfe0b0' : '#ffe3a8'; rounded(ctx, M - 14, top, W - M * 2 + 28, tall, 20); ctx.fill(); drawOrder(ctx, o, M + 66, top + tall / 2, Math.min(150, tall * 0.98), 0)
        ctx.fillStyle = INK; const low = fit(ctx, o.name || o.clue!, o.name ? FAT : TYPE, [M + 150, top + 10, 560, tall - (o.note ? 42 : 18)], 40); ctx.fillStyle = FADED; if (o.note) fit(ctx, o.note, TYPE, [M + 150, Math.min(low + 1, top + tall - 32), 560, 28], 23, 'left', 14)
        for (let k = 0; k < o.count; k++) { const x = W - M - 24 - (o.count - 1 - k) * 46, cy = top + tall / 2; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.fillStyle = k < o.found ? GOLD : '#fff8e6'; ctx.beginPath(); ctx.arc(x, cy, 18, 0, 7); ctx.fill(); ctx.stroke(); if (k < o.found) { ctx.strokeStyle = tick(o, k); ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(x - 11, cy); ctx.lineTo(x - 2, cy + 11); ctx.lineTo(x + 16, cy - 16); ctx.stroke() } }
        return
      }
      ctx.fillStyle = '#ffe3a8'; ctx.beginPath(); ctx.ellipse(M + 120, y + high / 2, 122, high * 0.42, 0, 0, 7); ctx.fill(); drawOrder(ctx, o, M + 120, y + high / 2, Math.min(230, high * 0.86), 0.5)
      ctx.fillStyle = INK; fit(ctx, o.name, FAT, [M + 270, y + high * 0.12, W - M * 2 - 270, 54], 46); if (o.note) { ctx.fillStyle = FADED; fit(ctx, o.note, TYPE, [M, y + high + 14, W - M * 2, 150], 36, 'center') }
      const gap = Math.min(62, (W - M * 2 - 290) / Math.max(1, o.count))
      for (let k = 0; k < o.count; k++) { const x = M + 300 + k * gap, cy = y + high * 0.62; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.fillStyle = k < o.found ? GOLD : '#fff8e6'; ctx.beginPath(); ctx.arc(x, cy, 22, 0, 7); ctx.fill(); ctx.stroke(); if (k < o.found) { ctx.strokeStyle = tick(o, k); ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(x - 14, cy); ctx.lineTo(x - 3, cy + 14); ctx.lineTo(x + 20, cy - 20); ctx.stroke() } }
    })
    ctx.fillStyle = INK; fit(ctx, (view.sky ? 'Wrong lines: ' : 'Sent back: ') + view.wrong + (view.chances !== null ? ' (' + view.chances + ' left)' : ''), TYPE, [M, 846, 470, 40], 30); ctx.fillStyle = FADED; if (view.cleared) fit(ctx, view.cleared + ': ' + view.gone, TYPE, [M + 490, 846, W - M * 2 - 490, 40], 30)
    if (view.sky && view.turned && !view.show) button('level', 'Put the sky back', M + 490, 838, W - M * 2 - 490, 60, '#c9a27a', INK)
    if (view.paused) stamp('ON HOLD', W / 2, 560, RED, -0.16, 110)
    if (!view.show) button('pause', view.paused ? 'Carry on' : 'Hold, please', M, 916, 440, 100, view.paused ? RED : '#8a5cc4'); button('quit', 'File as unsolved', M + 464, 916, W - M * 2 - 464, 100, '#c9a27a', INK)
  } else if (view.page === 'crew') {
    title(DEPARTMENT.crew, 'Form 2-B, to be filled in by both of you')
    if (view.people) {
      const alone = view.people.length < 2
      view.people.forEach((p, i) => {
        const y = 166 + i * 118; ctx.fillStyle = '#ffe3a8'; rounded(ctx, M, y, W - M * 2, 102, 20); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke()
        ctx.fillStyle = p.kit ? TEAL : RED; ctx.beginPath(); ctx.arc(M + 58, y + 51, 30, 0, 7); ctx.fill(); ctx.stroke()
        ctx.fillStyle = INK; fit(ctx, p.name, FAT, [M + 112, y + 12, W - M * 2 - 140, 48], 40); ctx.fillStyle = FADED; fit(ctx, p.you ? 'That is you' : p.here ? 'On the job' : 'Has stepped out. Their place is kept', TYPE, [M + 112, y + 62, W - M * 2 - 140, 30], 24)
      })
      if (alone) { ctx.save(); ctx.strokeStyle = FADED; ctx.lineWidth = 4; ctx.setLineDash([16, 12]); rounded(ctx, M, 284, W - M * 2, 102, 20); ctx.stroke(); ctx.restore(); ctx.fillStyle = FADED; fit(ctx, 'Position open. Everybody in your Holodeck room has been asked.', TYPE, [M + 30, 296, W - M * 2 - 60, 78], 30, 'center') }
      ctx.fillStyle = INK; fit(ctx, 'Who looks for what?', FAT, [M, 424, W - M * 2, 44], 34)
      const half = (W - M * 2 - 20) / 2, pick = (id: string, text: string, x: number, on: boolean) => button(id, text, x, 476, half, 86, on ? RED : '#c9a27a', on ? PAPER : INK)
      if (view.splits) { pick('lists:one', 'One list for both', M, view.lists === 'one'); pick('lists:each', 'A list each', M + half + 20, view.lists === 'each') }
      say(!view.splits ? 'This job has one list. You share it, and whoever is quicker gets the tick.' : view.lists === 'one' ? 'You both see everything there is to find.' : 'You only see your own half. The other half is on their board, so talk to each other. Either of you can hand in anything.', view.splits ? 590 : 480, 32, INK, TYPE, 150)
      say('Anything can be taken out of a colleague\'s hand. The Department calls this teamwork.', 760, 28, FADED, TYPE, 80)
      button('job', alone ? 'To the memo' : 'To the job', M, 876, half, 100, RED); button('apart', alone ? 'Never mind' : 'Go it alone', M + half + 20, 876, half, 100, '#c9a27a', INK)
    } else {
      const open = view.tables.slice(0, 4)
      if (view.hitch) { say(view.hitch.text, 190, 38, INK, TYPE, 420); if (view.hitch.again) button('retry', 'Try again', M, 640, W - M * 2, 100, TEAL) }
      else {
        say(open.length ? 'Somebody could use a hand:' : 'Two people, one room, four hands. Whoever is in your Holodeck room gets word and can walk straight in, on a headset or on the page.', 170, 34, INK, TYPE, 220)
        open.forEach((t, i) => button('join:' + t.id, t.full ? t.host + ' has help already' : 'Join ' + t.host + ': ' + t.job, M, 226 + i * 112, W - M * 2, 96, t.full ? '#c9a27a' : TEAL, t.full ? INK : PAPER))
        button('together', 'Ask for a colleague: ' + view.name, M, 700, W - M * 2, 110, RED)
      }
      button('job', 'To the memo', M, 892, W - M * 2, 84, '#c9a27a', INK)
    }
  } else if (view.page === 'records') {
    title(DEPARTMENT.records, view.name)
    const tab = (W - M * 2 - 40) / 3; (['headset', 'page', 'pair'] as const).forEach((kind, i) => button('board:' + kind, BOARD_NAMES[kind], M + i * (tab + 20), 156, tab, 72, view.board === kind ? RED : '#c9a27a', view.board === kind ? PAPER : INK))
    if (view.hitch) say(view.hitch, 290, 38, INK, TYPE, 420)
    else if (!view.rows) say('Fetching the file. It was under another file.', 290, 34, FADED)
    else if (!view.rows.length) { say('Nobody yet. The Department has kept the first line free, and is looking at you.', 290, 38, INK, TYPE, 240); say('200 points for each ' + (view.sky ? 'constellation, 10 for each second left, 50 off for each wrong line.' : 'thing found, 10 for each second left, 50 off for each thing sent back.'), 560, 28, FADED, TYPE, 100) }
    else view.rows.forEach((row, i) => {
      const y = 246 + i * 74, id = 'seed:' + i, on = hot === id
      if (view.plays) buttons.push({ id, x: M - 16, y, w: W - M * 2 + 32, h: 68 })
      ctx.fillStyle = on ? '#ffe27a' : row.mine ? '#cfe0b0' : i % 2 ? '#ffe9bd' : '#ffe3a8'; rounded(ctx, M - 16, y, W - M * 2 + 32, 68, 14); ctx.fill(); if (on || row.mine) { ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke() }
      ctx.fillStyle = row.rank === 1 ? RED : INK; fit(ctx, String(row.rank), FAT, [M - 4, y + 12, 64, 46], 40, 'center')
      ctx.fillStyle = INK; fit(ctx, row.names.join(' & '), FAT, [M + 74, y + 8, 440, 34], 32, 'left', 15); ctx.fillStyle = FADED; fit(ctx, row.found + ' found in ' + minutes(row.seconds) + (row.wrong ? ', ' + row.wrong : ', none') + (view.sky ? ' wrong' : ' sent back') + (row.stance === 'walk' ? '' : row.stance === 'sit' ? ', sitting' : ', standing'), TYPE, [M + 74, y + 41, 440, 24], 20, 'left', 13)
      drawMedal(ctx, row.medal, M + 566, y + 26, 18); ctx.fillStyle = INK; fit(ctx, row.points.toLocaleString('en-US'), FAT, [M + 610, y + 14, 176, 42], 38); ctx.fillStyle = FADED; if (view.plays) fit(ctx, 'play it', TYPE, [M + 796, y + 24, 118, 24], 20)
    })
    if (view.rows && !view.listed) { ctx.fillStyle = RED; fit(ctx, 'Your name is on no board, and new jobs are not filed.', TYPE, [M, 848, W - M * 2, 34], 25, 'center') }
    else if (view.rows?.length) { ctx.fillStyle = FADED; fit(ctx, '200 a find, 10 a second left, 50 off for each ' + (view.sky ? 'wrong line.' : 'sent back.') + (view.of > view.rows.length ? ' ' + view.of + ' on file.' : ''), TYPE, [M, 848, W - M * 2, 34], 23, 'center') }
    button('job', 'To the job', M, 892, 250, 84, RED); button('turn', 'Next job', M + 270, 892, 260, 84, TEAL); if (!view.hitch) button('listed:' + (view.listed ? 'off' : 'on'), view.listed ? 'Take my name off' : 'Put my name on', M + 550, 892, W - M * 2 - 550, 84, '#c9a27a', INK)
  } else {
    title(DEPARTMENT.report, view.incident + '. ' + view.row.name)
    ctx.fillStyle = INK; const good = view.outcome === 'complete'
    fit(ctx, good ? view.sky ? 'Sky in order' : 'All relocated' : view.outcome === 'expired' ? 'Out of time' : view.outcome === 'struck-out' ? view.sky ? 'Struck off' : 'CHOMP walked out' : 'Unsolved', FAT, [M, 164, 560, 76], 62)
    if (view.record) stamp('PERSONAL BEST', W - 250, 210, TEAL, 0.1, 36)
    drawMedal(ctx, view.medal, W - 220, 420, 118)
    ctx.fillStyle = view.medal ? RED : FADED; fit(ctx, view.medal ? RANKS[view.medal] : 'No medal. There is a leaflet.', FAT, [W - 390, 660, 340, 76], 30, 'center')
    const rows: [string, string][] = [...(view.points === null ? [] : [['Points', view.points.toLocaleString('en-US')] as [string, string]]), [view.sky ? 'Joined up' : 'Recovered', view.found + ' of ' + view.wanted], [view.sky ? 'Wrong lines' : 'Sent back', String(view.wrong)], ['Time', minutes(view.seconds)], ['Best run', view.longest > 1 ? view.longest + ' in a row' : 'One at a time'], ...(view.cleared ? [[view.cleared, String(view.gone)] as [string, string]] : [])]
    const pitch = rows.length > 5 ? 70 : 82; rows.forEach(([a, b], i) => { const y = 262 + i * pitch; ctx.fillStyle = FADED; fit(ctx, a, TYPE, [M, y, 320, 26], 23); ctx.fillStyle = INK; fit(ctx, b, FAT, [M, y + 24, 500, 44], 37) })
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.setLineDash([14, 10]); ctx.beginPath(); ctx.moveTo(M, 752); ctx.lineTo(W - M, 752); ctx.stroke(); ctx.setLineDash([])
    say(view.remark, 768, 32, INK, TYPE, 92)
    if (view.filed) say(view.filed, 866, 27, RED, TYPE, 36)
    const again = view.next ? 246 : 0
    if (view.next) button('next', 'Next job', M, 916, 228, 100, RED); button('again', view.next ? 'Same again' : 'Again', M + again, 916, view.next ? 214 : 460, 100, view.next ? '#c9a27a' : RED, view.next ? INK : PAPER)
    if (view.points !== null) button('records:', 'Records', M + 478, 916, 210, 100, GOLD, INK); button('bureau', 'All jobs', M + (view.points === null ? 478 : 706), 916, W - M * 2 - (view.points === null ? 478 : 706), 100, '#c9a27a', INK)
  }
  const third = (W - M * 2 - 40) / 3
  button('sound', view.settings.sound ? 'Sound: on' : 'Sound: off', M, 1046, third, 74, '#3f78b8'); button('music', view.settings.music ? 'Music: on' : 'Music: off', M + third + 20, 1046, third, 74, '#3f78b8'); button('leave', view.leave, M + (third + 20) * 2, 1046, third, 74, INK)
  ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.strokeRect(5, 5, W - 10, H - 10)
  ctx.restore()
  return buttons
}
export const under = (buttons: readonly Button[], x: number, y: number) => buttons.find(b => x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y - 6 && y <= b.y + b.h + 6)?.id ?? null

/** Over a colleague's head, in the color of their coat. */
export function paintTag(ctx: Ctx, name: string, color: string) {
  const { width: W, height: H } = TAG
  ctx.clearRect(0, 0, W, H); ctx.save(); ctx.fillStyle = PAPER; rounded(ctx, 8, 8, W - 16, H - 16, 22); ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 9; ctx.stroke(); ctx.fillStyle = INK; fit(ctx, name, FAT, [28, 14, W - 56, H - 28], 44, 'center'); ctx.restore()
}
/** The card that asks somebody elsewhere in the room along. */
export function paintAsk(ctx: Ctx, host: string, place: string) {
  const { width: W, height: H } = INVITE
  ctx.clearRect(0, 0, W, H); ctx.save(); ctx.fillStyle = PAPER; rounded(ctx, 14, 14, W - 28, H - 28, 34); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 14; ctx.stroke(); ctx.save(); ctx.clip(); ctx.fillStyle = RED; ctx.fillRect(0, 0, W, 116); ctx.restore(); ctx.stroke()
  ctx.fillStyle = PAPER; fit(ctx, 'FINDERS KEEPERS', FAT, [50, 30, W - 100, 78], 66, 'center'); ctx.fillStyle = INK; fit(ctx, host + ' could use a hand in ' + place, FAT, [50, 132, W - 100, 120], 50, 'center'); ctx.fillStyle = RED; fit(ctx, 'Point here and pull to join', TYPE, [50, 272, W - 100, 60], 42, 'center'); ctx.restore()
}
/** `right`: whoever talks stands to its right. */
export function paintBubble(ctx: Ctx, text: string, right = true) {
  const { width: W, height: H } = BUBBLE
  ctx.clearRect(0, 0, W, H); ctx.save(); ctx.lineJoin = 'round'
  const tail = () => { const k = right ? 1 : -1, x = right ? W - 170 : 170; ctx.moveTo(x - k * 50, H - 104); ctx.quadraticCurveTo(x + k * 10, H - 40, x + k * 128, H - 12); ctx.quadraticCurveTo(x + k * 50, H - 60, x + k * 44, H - 108); ctx.closePath() }
  for (const [color, grow] of [[INK, 11], ['#fff8e6', 0]] as const) { ctx.fillStyle = ctx.strokeStyle = color; ctx.lineWidth = grow * 2 + 1; ctx.beginPath(); ctx.roundRect(24, 22, W - 48, H - 122, 92); ctx.fill(); if (grow) ctx.stroke(); ctx.beginPath(); tail(); ctx.fill(); if (grow) ctx.stroke() }
  ctx.fillStyle = INK; fit(ctx, text, FAT, [68, 44, W - 136, H - 168], 62, 'center', 22)
  ctx.restore()
}
/** What is printed on a thing, on a parcel label. */
export function paintCard(ctx: Ctx, name: string, label: string) {
  const { width: W, height: H } = CARD
  ctx.clearRect(0, 0, W, H); ctx.save()
  ctx.fillStyle = PAPER; rounded(ctx, 8, 8, W - 16, H - 16, 30); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.stroke(); ctx.save(); ctx.clip(); ctx.fillStyle = RED; ctx.fillRect(0, 0, W, 86); ctx.restore(); ctx.stroke()
  ctx.fillStyle = PAPER; fit(ctx, name, FAT, [40, 22, W - 80, 58], 46); ctx.fillStyle = INK; fit(ctx, label, TYPE, [40, 108, W - 80, H - 132], 40)
  ctx.restore()
}
export function paintClock(ctx: Ctx, left: number | null, paused: boolean) {
  const { width: W, height: H } = CLOCK, late = left !== null && left <= 30
  ctx.clearRect(0, 0, W, H); ctx.save(); ctx.fillStyle = late ? RED : INK; rounded(ctx, 6, 6, W - 12, H - 12, 26); ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 8; ctx.stroke()
  ctx.fillStyle = GOLD; fit(ctx, DEPARTMENT.window, TYPE, [24, 14, W - 48, 28], 23, 'center'); ctx.fillStyle = PAPER; fit(ctx, paused ? 'on hold' : left === null ? 'no hurry' : minutes(left), FAT, [24, 42, W - 48, 78], 66, 'center'); ctx.restore()
}
export const SIGNS = { width: 1024, height: 768, cell: [512, 256] as const }
/** Six signs to a sheet. */
export function paintSigns(ctx: Ctx, notices: readonly string[]) {
  const [w, h] = SIGNS.cell; ctx.clearRect(0, 0, SIGNS.width, SIGNS.height)
  notices.slice(0, 6).forEach((text, i) => { const x = i % 2 * w, y = Math.floor(i / 2) * h; ctx.save(); ctx.translate(x, y); ctx.fillStyle = [PAPER, '#ffd84f', '#f6a5a0', PAPER, '#a8dcd4', PAPER][i]!; ctx.beginPath(); ctx.moveTo(12, 20); ctx.lineTo(w - 16, 10); ctx.lineTo(w - 10, h - 18); ctx.lineTo(18, h - 10); ctx.closePath(); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke(); ctx.fillStyle = INK; fit(ctx, text, FAT, [38, 24, w - 76, h - 52], 58, 'center', 20); for (const k of [34, w - 34]) { ctx.beginPath(); ctx.arc(k, 32, 7, 0, 7); ctx.fill() } ctx.restore() })
}
export const MAT = 1024
/** What the player stands on. Text reads from its middle, looking ahead. */
export function paintMat(ctx: Ctx, walk: boolean, size: number, scenery = 'farm') {
  const bath = scenery === 'bath', shop = scenery === 'shop', night = scenery === 'night', ground = night ? '#8a3f5c' : bath ? '#ffb545' : shop ? '#c98a5a' : '#d9a468'
  ctx.clearRect(0, 0, MAT, MAT); ctx.save()
  const edge = walk ? 46 : 0, band = (x: number, y: number, w: number, h: number) => { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = '#ffd23f'; ctx.fillRect(x, y, w, h); ctx.fillStyle = INK; for (let i = -MAT; i < MAT * 2; i += 74) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 37, 0); ctx.lineTo(i + 37 - MAT, MAT); ctx.lineTo(i - MAT, MAT); ctx.fill() } ctx.restore() }
  if (walk) {
    ctx.fillStyle = ground; ctx.fillRect(0, 0, MAT, MAT)
    if (bath) { for (let i = 0; i < 80; i++) { const x = (Math.sin(i * 78.2) * 0.5 + 0.5) * MAT, y = (Math.sin(i * 31.4 + 1) * 0.5 + 0.5) * MAT; ctx.fillStyle = i % 3 ? '#e8932e' : '#d97b22'; ctx.beginPath(); ctx.ellipse(x, y, 12 + i % 5 * 6, 9 + i % 4 * 5, i, 0, 7); ctx.fill() } } else if (night) {
      // A blanket, for lying on one's back and being wrong about bears.
      for (const [color, from, wide] of [['rgba(255,241,207,.42)', 0, 34], ['rgba(28,16,38,.30)', 74, 74]] as const) { ctx.fillStyle = color; for (let i = from; i < MAT; i += 212) { ctx.fillRect(i, 0, wide, MAT); ctx.fillRect(0, i, MAT, wide) } }
    } else if (shop) {
      // A doormat, and what has been over it since it was last looked at.
      ctx.strokeStyle = 'rgba(90,40,40,.2)'; ctx.lineWidth = 4; for (let y = 60; y < MAT; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(MAT, y); ctx.stroke() }
      ctx.fillStyle = 'rgba(60,24,40,.34)'; for (let i = 0; i < 9; i++) { const x = 120 + i * 96, y = 250 + Math.sin(i * 0.8) * 70 + (i % 2) * 44; ctx.beginPath(); ctx.ellipse(x, y, 13, 11, 0, 0, 7); ctx.fill(); for (const a of [-0.75, -0.25, 0.25, 0.75]) { ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 20, y + Math.sin(a) * 20, 5, 4, a, 0, 7); ctx.fill() } }
    } else {
    ctx.strokeStyle = 'rgba(90,40,40,.28)'; ctx.lineWidth = 5; for (let i = 0; i < 90; i++) { const x = (Math.sin(i * 78.2) * 0.5 + 0.5) * MAT, y = (Math.sin(i * 31.4 + 1) * 0.5 + 0.5) * MAT, a = i * 1.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26); ctx.stroke() } }
    band(0, 0, MAT, edge); band(0, MAT - edge, MAT, edge); band(0, 0, edge, MAT); band(MAT - edge, 0, edge, MAT)
  } else { ctx.fillStyle = ground; ctx.beginPath(); ctx.arc(MAT / 2, MAT / 2, MAT * 0.49, 0, 7); ctx.fill(); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 60; ctx.beginPath(); ctx.arc(MAT / 2, MAT / 2, MAT * 0.44, 0, 7); ctx.stroke(); ctx.strokeStyle = INK; ctx.setLineDash([60, 60]); ctx.stroke(); ctx.setLineDash([]) }
  ctx.fillStyle = 'rgba(60,24,40,.62)'
  for (const k of [-1, 1]) { ctx.save(); ctx.translate(MAT / 2 + k * 62, MAT / 2); ctx.rotate(k * 0.14); ctx.beginPath(); ctx.ellipse(0, -34, 36, 60, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(0, 58, 27, 30, 0, 0, 7); ctx.fill(); ctx.restore() }
  fit(ctx, DEPARTMENT.space.toUpperCase(), FAT, [MAT * 0.2, MAT * 0.63, MAT * 0.6, 60], 44, 'center'); fit(ctx, walk ? size + ' x ' + size + ' m. Do not pace outside it.' : 'Pacing suspended.', TYPE, [MAT * 0.2, MAT * 0.7, MAT * 0.6, 40], 30, 'center')
  ctx.restore()
}
