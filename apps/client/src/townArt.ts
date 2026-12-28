// What the town's three sheets show: every place's picture, its name in lights, and
// its sign in the ring round the crossing. One pen for all of them, as everywhere in
// the streets.
import { AVENUES, PLACES } from '../../../packages/superfamous/town.ts'
import type { Avenue, TownPlace } from '../../../packages/superfamous/town.ts'
import { BODY, DISPLAY, INK } from './streetArt.ts'
import type { Cell, Ctx, Picture } from './streetArt.ts'

export { BODY, DISPLAY }
export const DARK = INK
/** One sheet each for the fronts' pictures, the names and the ring's signs: a cell is `w` by `h`, `across` of them to a row. */
const SHEETS = {
  scenes: { w: 256, h: 160, across: 8, extra: 0 },
  names: { w: 512, h: 113, across: 4, extra: 4 },
  ring: { w: 341, h: 196, across: 6, extra: 0 },
} as const
export type SheetName = keyof typeof SHEETS
export const sizeOf = (name: SheetName) => { const { w, h, across, extra } = SHEETS[name]; return { width: w * across, height: h * Math.ceil((PLACES.length + extra) / across) } }
export const cellOf = (name: SheetName, i: number): Cell => { const { w, h, across } = SHEETS[name]; return [i % across * w, Math.floor(i / across) * h, w, h] }

export const AVENUE_ORDER = Object.keys(AVENUES) as Avenue[]

/** Fills a cell with a picture, its middle kept. */
export function cover(c: Ctx, image: Picture, [x, y, w, h]: Cell) {
  const k = Math.max(w / image.width, h / image.height), sw = w / k, sh = h / k
  c.drawImage(image, (image.width - sw) / 2, (image.height - sh) * 0.4, sw, sh, x, y, w, h)
}
/** Letters that are never wider than this. */
export function fitted(c: Ctx, text: string, size: number, width: number, weight = '900', face = DISPLAY) {
  c.font = `${weight} ${size}px ${face}`
  const wide = c.measureText(text).width
  if (wide > width) c.font = `${weight} ${Math.floor(size * width / wide)}px ${face}`
}
export function wash(c: Ctx, color: string, [x, y, w, h]: Cell) {
  c.fillStyle = DARK; c.fillRect(x, y, w, h)
  const g = c.createLinearGradient(x, y, x + w, y + h)
  g.addColorStop(0, color + 'cc'); g.addColorStop(1, color + '22'); c.fillStyle = g; c.fillRect(x, y, w, h)
  // Rays, as on a comic's cover.
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#ffffff14'
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(x + w / 2, y + h * 0.55); c.arc(x + w / 2, y + h * 0.55, w, a, a + Math.PI / 12); c.fill() }
  c.restore()
}

/** A look into a room that has no picture of its own: a corridor of its colour, with what it is for at the end. */
function vista(c: Ctx, place: TownPlace, cell: Cell) {
  if (place.id === 'dream-theatre') { picturePalace(c, cell); return }
  wash(c, place.color, cell)
  const [x, y, w, h] = cell, cx = x + w / 2, cy = y + h * 0.46
  c.strokeStyle = place.color; c.lineWidth = Math.max(1, h / 90)
  for (const k of [1, 0.72, 0.52, 0.38]) c.strokeRect(cx - h * 0.62 * k, cy - h * 0.56 * k, h * 1.24 * k, h * 1.1 * k)
  const box = (dx: number, dy: number, size: number, color: string, wide = 1) => { c.fillStyle = color; c.fillRect(cx + dx * h - size * wide * h / 2, cy + dy * h - size * h / 2, size * wide * h, size * h) }
  if (place.id === 'media-room') { box(0, -0.04, 0.24, '#fff6e8', 1.6); c.fillStyle = place.color; c.beginPath(); c.moveTo(cx - h * 0.045, cy - h * 0.11); c.lineTo(cx + h * 0.075, cy - h * 0.04); c.lineTo(cx - h * 0.045, cy + h * 0.03); c.fill() }
  else if (place.id === 'cube-world') for (const [dx, dy, size, color] of [[-0.13, 0.1, 0.15, '#5fe0e6'], [0.12, 0.12, 0.13, '#ffd23f'], [0, -0.09, 0.14, '#ff7a59'], [0.17, -0.16, 0.08, '#fff6e8'], [-0.18, -0.2, 0.07, '#fff6e8']] as const) box(dx, dy, size, color)
  else for (let i = 0; i < 9; i++) box((i % 3 - 1) * 0.14, (Math.floor(i / 3) - 1) * 0.13 - 0.04, 0.1, ['#ffdca3', '#5fe0e6', '#ff5fa2', '#b06cff'][i * 5 % 4]!, 1.2)
}

/** The Dream Theatre from its doors: velvet, a moon in a nightcap, and clouds for a floor. */
function picturePalace(c: Ctx, [x, y, w, h]: Cell) {
  const at = (u: number, v: number): [number, number] => [x + u * w, y + v * h], sky = c.createLinearGradient(x, y, x, y + h)
  sky.addColorStop(0, '#1c1a4e'); sky.addColorStop(0.55, '#6a3f86'); sky.addColorStop(1, '#ff9d7a'); c.fillStyle = sky; c.fillRect(x, y, w, h)
  c.fillStyle = '#ffe9c4'; for (let i = 0; i < 26; i++) { const [px, py] = at((i * 0.381966) % 1, (i * 0.2360679) % 0.55); c.fillRect(px, py, h * 0.012 * (1 + i % 3), h * 0.012 * (1 + i % 3)) }
  const cx = x + w / 2, cy = y + h * 0.4, r = h * 0.25
  c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = h * 0.022
  c.beginPath(); c.arc(cx, cy, r, -1.05, 1.05, true); c.quadraticCurveTo(cx - r * 0.35, cy, cx + r * 0.5, cy - r * 0.87); c.closePath(); c.fillStyle = '#ffd98a'; c.stroke(); c.fill()
  c.beginPath(); c.arc(cx - r * 0.42, cy, r * 0.17, 0.3, 2.8); c.stroke()
  c.beginPath(); c.moveTo(cx + r * 0.5, cy - r * 0.9); c.quadraticCurveTo(cx - r * 0.7, cy - r * 1.65, cx - r * 1.25, cy - r * 0.3); c.quadraticCurveTo(cx - r * 0.6, cy - r * 0.95, cx + r * 0.5, cy - r * 0.9); c.closePath(); c.fillStyle = '#a8284e'; c.stroke(); c.fill()
  for (const [row, color] of [[0, '#e59ab0'], [1, '#ffd2c0'], [2, '#fff1dc']] as const) for (let i = 0; i < 8; i++) { const [px, py] = at((i + (row % 2) / 2) / 7, 0.8 + row * 0.09); c.beginPath(); c.arc(px, py, h * (0.13 + 0.03 * ((i * 5 + row) % 3)), 0, 7); c.fillStyle = color; c.fill() }
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) { const edge = cx + k * (w / 2 - i * h * 0.075), tie = cx + k * (w / 2 - i * h * 0.028); c.beginPath(); c.moveTo(edge, y); c.quadraticCurveTo(edge, y + h * 0.4, tie, y + h * 0.62); c.quadraticCurveTo(edge, y + h * 0.8, edge, y + h); c.lineTo(edge - k * h * 0.09, y + h); c.quadraticCurveTo(edge - k * h * 0.09, y + h * 0.8, tie - k * h * 0.035, y + h * 0.62); c.quadraticCurveTo(edge - k * h * 0.09, y + h * 0.4, edge - k * h * 0.09, y); c.closePath(); c.fillStyle = i % 2 ? '#7c1838' : '#b52c50'; c.fill() }
  c.fillStyle = '#b52c50'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(x + (i + 0.5) / 6 * w, y, w / 11, 0, Math.PI); c.fill() } c.fillStyle = '#f0b04a'; c.fillRect(x, y, w, h * 0.035)
}

/** A duck in a hat, up to its middle in foam. */
function bath(c: Ctx, [x, y, w, h]: Cell) {
  const sky = c.createLinearGradient(x, y, x, y + h); sky.addColorStop(0, '#1f5a78'); sky.addColorStop(1, '#4fc0b6'); c.fillStyle = sky; c.fillRect(x, y, w, h)
  const m = x + w * 0.5, blob = (color: string, dx: number, dy: number, rx: number, ry: number, turn = 0) => { c.beginPath(); c.ellipse(m + dx * h, y + dy * h, rx * h, ry * h, turn, 0, 7); c.fillStyle = color; c.stroke(); c.fill() }
  c.save(); c.translate(m - h * 0.2, y + h * 0.07); c.rotate(-0.14); c.fillStyle = '#6a3a94'; c.beginPath(); c.rect(-h * 0.1, -h * 0.12, h * 0.2, h * 0.15); c.stroke(); c.fill(); c.beginPath(); c.ellipse(0, h * 0.04, h * 0.19, h * 0.035, 0, 0, 7); c.stroke(); c.fill(); c.restore()
  blob('#ffd42e', 0.1, 0.56, 0.36, 0.2); blob('#ffd42e', -0.18, 0.28, 0.21, 0.19); blob('#ff8a2a', -0.4, 0.33, 0.11, 0.05, 0.12); blob('#ffffff', -0.24, 0.23, 0.055, 0.07); blob('#ffffff', -0.11, 0.24, 0.045, 0.058); c.fillStyle = INK; for (const dx of [-0.255, -0.12]) { c.beginPath(); c.arc(m + dx * h, y + 0.245 * h, h * 0.024, 0, 7); c.fill() }
  blob('#f2b01e', 0.16, 0.55, 0.16, 0.09, -0.2)
  for (let i = 0; i < 15; i++) blob(i % 2 ? '#ffffff' : '#e6dcff', (i / 14 - 0.5) * w / h * 1.06, 0.68 + (i * 7 % 5) * 0.012, 0.1 + (i * 3 % 4) * 0.012, 0.09)
}
/** A house with its hat on crooked, and somebody in at both windows. */
function haunted(c: Ctx, [x, y, w, h]: Cell) {
  const m = x + w * 0.5, at = (dx: number, dy: number): [number, number] => [m + dx * h, y + dy * h], shape = (color: string, points: readonly (readonly [number, number])[]) => { c.beginPath(); for (const [a, b] of points) c.lineTo(...at(a, b)); c.closePath(); c.fillStyle = color; c.stroke(); c.fill() }
  const sky = c.createLinearGradient(x, y, x, y + h); sky.addColorStop(0, '#1d1240'); sky.addColorStop(1, '#7a4a94'); c.fillStyle = sky; c.fillRect(x, y, w, h); c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(...at(0.62, 0.22), h * 0.13, 0, 7); c.stroke(); c.fill(); c.fillStyle = '#33244a'; c.fillRect(x, y + h * 0.74, w, h * 0.26)
  shape('#6b4a8c', [[-0.52, 0.76], [-0.5, 0.26], [-0.28, 0.26], [-0.28, 0.76]]); shape('#432a5c', [[-0.6, 0.29], [-0.34, -0.04], [-0.22, 0.29]]); shape('#5b3a7c', [[-0.32, 0.76], [-0.32, 0.5], [0.36, 0.5], [0.36, 0.76]]); shape('#2f7f7c', [[-0.36, 0.5], [-0.38, 0.27], [0.4, 0.23], [0.4, 0.5]]); shape('#432a5c', [[-0.46, 0.29], [-0.16, 0.12], [0.02, -0.02], [0.24, 0.06], [0.16, 0.12], [0.5, 0.24]])
  for (const [dx, r] of [[-0.17, 0.075], [0.17, 0.09]] as const) { for (const [k, color] of [[1, '#fff4e2'], [0.56, '#9be04a'], [0.26, INK]] as const) { c.beginPath(); c.arc(...at(dx + (1 - k) * 0.02, 0.37), h * r * k, 0, 7); c.fillStyle = color; if (k === 1) c.stroke(); c.fill() } }
  shape('#c04a5a', [[-0.13, 0.78], [-0.14, 0.62], [-0.08, 0.55], [0.08, 0.55], [0.14, 0.62], [0.13, 0.78]]); c.fillStyle = '#120a18'; c.beginPath(); c.ellipse(...at(0, 0.7), h * 0.09, h * 0.11, 0, 0, 7); c.fill(); c.fillStyle = '#f2e4c4'; for (const dx of [-0.05, 0, 0.05]) { c.beginPath(); c.moveTo(...at(dx - 0.022, 0.6)); c.lineTo(...at(dx + 0.022, 0.6)); c.lineTo(...at(dx, 0.66)); c.fill() }
  shape('#c9344a', [[-0.06, 0.8], [0.06, 0.8], [0.16, 1.02], [-0.16, 1.02]])
}
/** A telescope the wrong way round, and what is at the end of it. */
function stargazer(c: Ctx, [x, y, w, h]: Cell) {
  const m = x + w * 0.5, at = (dx: number, dy: number): [number, number] => [m + dx * h, y + dy * h]
  const sky = c.createLinearGradient(x, y, x, y + h); sky.addColorStop(0, '#120f36'); sky.addColorStop(1, '#4a3a8c'); c.fillStyle = sky; c.fillRect(x, y, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = '#cfd8ffaa'; c.beginPath(); c.arc(x + i * 173 % w, y + i * 61 % (h * 0.8), h * 0.006 * (1 + i % 3), 0, 7); c.fill() } c.fillStyle = '#1f1c4c'; c.fillRect(x, y + h * 0.8, w, h * 0.2)
  const pan = [[-0.62, 0.2], [-0.42, 0.12], [-0.24, 0.2], [-0.05, 0.17], [-0.02, 0.36], [0.2, 0.36]] as const; c.strokeStyle = '#cfd8ff'; c.lineWidth = h * 0.012; c.beginPath(); for (const [dx, dy] of pan) c.lineTo(...at(dx, dy)); c.stroke()
  c.strokeStyle = INK; c.lineWidth = h * 0.03; c.lineJoin = 'round'
  pan.forEach(([dx, dy], i) => { c.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, r = k % 2 ? 0.022 : 0.05; c.lineTo(...at(dx + Math.cos(a) * r, dy + Math.sin(a) * r)) } c.closePath(); c.fillStyle = i === 0 ? '#ff6a5a' : i === 5 ? '#4fe0d0' : '#ffd65a'; c.stroke(); c.fill() })
  c.save(); c.translate(...at(-0.3, 0.68)); c.rotate(-0.3); for (const [from, long, wide, color] of [[0.66, 0.24, 0.11, '#dba63a'], [0.36, 0.32, 0.15, '#e8bd58'], [0, 0.38, 0.2, '#dba63a'], [-0.06, 0.12, 0.24, '#c04a5a']] as const) { c.beginPath(); c.rect(from * h, -wide * h, long * h, wide * 2 * h); c.fillStyle = color; c.stroke(); c.fill() } c.beginPath(); c.ellipse(-0.05 * h, 0, h * 0.09, h * 0.24, 0, 0, 7); c.fillStyle = '#120a18'; c.stroke(); c.fill()
  c.beginPath(); c.arc(1.0 * h, 0, h * 0.14, 0, 7); c.fillStyle = '#fff4e2'; c.stroke(); c.fill(); c.beginPath(); c.arc(0.95 * h, 0, h * 0.075, 0, 7); c.fillStyle = '#9be04a'; c.fill(); c.beginPath(); c.arc(0.935 * h, 0, h * 0.036, 0, 7); c.fillStyle = INK; c.fill(); c.restore()
}
/** The farm, the wood, the pond, the curio shop and the observatory have no picture on the site: what is there, seen through the gate. */
function country(c: Ctx, place: TownPlace, cell: Cell) {
  const [x, y, w, h] = cell, farm = place.id === 'farm', at = (u: number, v: number): [number, number] => [x + u * w, y + v * h]
  const sky = c.createLinearGradient(x, y, x, y + h); sky.addColorStop(0, '#2a1450'); sky.addColorStop(1, farm ? '#c0507a' : '#1f6a6a'); c.fillStyle = sky; c.fillRect(x, y, w, h); c.fillStyle = farm ? '#5a3a30' : '#173f36'; c.fillRect(x, y + h * 0.6, w, h * 0.4)
  c.strokeStyle = INK; c.lineWidth = h * 0.03; c.lineJoin = 'round'
  if (place.id === 'pond') { bath(c, cell); return }
  if (place.id === 'curio') { haunted(c, cell); return }
  if (place.id === 'observatory') { stargazer(c, cell); return }
  const draw = (color: string, path: () => void) => { c.beginPath(); path(); c.closePath(); c.fillStyle = color; c.stroke(); c.fill() }
  if (farm) {
    draw('#b02a3c', () => { c.moveTo(...at(0.08, 0.66)); c.lineTo(...at(0.08, 0.42)); c.lineTo(...at(0.19, 0.28)); c.lineTo(...at(0.3, 0.42)); c.lineTo(...at(0.3, 0.66)) })
    for (const [top, wide, color] of [[0.34, 0.27, '#d8982e'], [0.18, 0.23, '#e8b640'], [0.05, 0.15, '#ffd868']] as const) draw(color, () => { c.moveTo(...at(0.6 - wide, top + 0.34)); c.quadraticCurveTo(...at(0.6 - wide * 0.8, top), ...at(0.6, top)); c.quadraticCurveTo(...at(0.6 + wide * 0.8, top), ...at(0.6 + wide, top + 0.34)) })
  } else for (const [u, v, r, color] of [[0.22, 0.3, 0.17, '#2a7ac0'], [0.76, 0.24, 0.2, '#d8307e'], [0.5, 0.42, 0.12, '#e0702a']] as const) {
    draw('#e6d2c0', () => c.rect(x + (u - 0.022) * w, y + v * h, 0.044 * w, (0.68 - v) * h)); draw(color, () => { c.moveTo(...at(u - r, v + 0.06)); c.bezierCurveTo(...at(u - r, v - 0.3), ...at(u + r, v - 0.3), ...at(u + r, v + 0.06)) })
    c.fillStyle = '#fff6e8'; for (const [a, b] of [[-0.5, -0.02], [0.1, -0.1], [0.55, 0]] as const) { c.beginPath(); c.arc(x + (u + a * r) * w, y + (v + b) * h, h * 0.03, 0, 7); c.fill() }
  }
}

const inked = (c: Ctx, text: string, x: number, y: number, color: string, pen: number) => { c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = pen; c.strokeText(text, x, y); c.fillStyle = color; c.fillText(text, x, y) }
/** Slime hanging into a cell from its top edge, no two alike. */
function ooze(c: Ctx, [x, y, w]: Cell, from: number, wide: number, long: number, seed: number) {
  const n = Math.max(2, Math.round(wide / 26))
  c.beginPath(); c.moveTo(x + from * w, y - 4)
  for (let i = 0; i < n; i++) { const a = x + from * w + i * wide / n, b = a + wide / n, m = (a + b) / 2, k = y + long * (0.35 + 0.65 * Math.abs(Math.sin(seed * 7.7 + i * 2.9))); c.lineTo(a + 2, y + 5); c.quadraticCurveTo(a + 3, k, m, k); c.quadraticCurveTo(b - 3, k, b - 2, y + 5) }
  c.lineTo(x + from * w + wide, y - 4); c.closePath(); c.fillStyle = '#b4ec1e'; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.5; c.stroke()
}
/** One place's cell of one sheet, with its picture once that has come. */
export function paintTown(c: Ctx, name: SheetName, i: number, image: Picture | null, metres: number) {
  const place = PLACES[i]!, cell = cellOf(name, i), [x, y, w, h] = cell
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip()
  c.textAlign = 'center'; c.textBaseline = 'middle'
  if (name === 'names') {
    c.fillStyle = DARK; c.fillRect(x, y, w, h); c.fillStyle = place.color + '26'; for (let k = 0; k < 12; k++) c.fillRect(x, y + k * 10, w, 4)
    if (image) { const k = Math.min((w - 12) / image.width, (h - 8) / image.height); c.drawImage(image, x + (w - image.width * k) / 2, y + (h - image.height * k) / 2, image.width * k, image.height * k) }
    else { fitted(c, place.name, 88, w - 44); c.fillStyle = place.color; c.fillText(place.name, x + w / 2 + 5, y + h / 2 + 9); inked(c, place.name, x + w / 2, y + h / 2 + 4, '#fff6e8', 9) }
    c.strokeStyle = place.color; c.lineWidth = 5; c.strokeRect(x + 5, y + 5, w - 10, h - 10)
    if (i % 3 === 1) ooze(c, cell, (i * 0.37) % 0.6, 90 + i % 4 * 30, 46, i)
    c.restore(); return
  }
  if (image) cover(c, image, cell); else if (place.door.kind === 'room') vista(c, place, cell); else if (place.door.kind === 'edge') country(c, place, cell); else wash(c, place.color, cell)
  if (name === 'scenes') {
    if (!image && place.door.kind !== 'room') { fitted(c, place.name, 44, w - 24); inked(c, place.name, x + w / 2, y + h * 0.5, '#ffffff', 7) }
    c.restore(); return
  }
  // A torn strip of the place's own colour carries its name.
  c.fillStyle = DARK; c.beginPath(); c.moveTo(x, y + h * 0.63); c.lineTo(x + w, y + h * 0.57); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.fill()
  c.fillStyle = place.color; c.beginPath(); c.moveTo(x, y + h * 0.6); c.lineTo(x + w, y + h * 0.54); c.lineTo(x + w, y + h * 0.59); c.lineTo(x, y + h * 0.65); c.fill()
  fitted(c, place.name, 54, w - 24); inked(c, place.name, x + w / 2, y + h - 34, '#ffffff', 6)
  const far = `${metres} m`
  c.font = `900 25px ${BODY}`; const wide = c.measureText(far).width + 20
  c.fillStyle = DARK; c.fillRect(x + w - wide - 4, y, wide + 4, 40); c.fillStyle = place.color; c.fillRect(x + w - wide, y, wide, 36); c.fillStyle = DARK; c.fillText(far, x + w - wide / 2, y + 19)
  if (i % 4 === 2) ooze(c, cell, (i * 0.23) % 0.45, 70 + i % 3 * 26, 52, i)
  c.strokeStyle = DARK; c.lineWidth = 5; c.strokeRect(x + 1, y + 1, w - 2, h - 2)
  c.restore()
}
/** The four streets' own plates. */
export function paintAvenues(c: Ctx) {
  AVENUE_ORDER.forEach((avenue, i) => {
    const [x, y, w, h] = cellOf('names', PLACES.length + i), { name: said, color } = AVENUES[avenue]
    c.fillStyle = color; c.fillRect(x, y, w, h); c.strokeStyle = DARK; c.lineWidth = 6; c.strokeRect(x + 7, y + 7, w - 14, h - 14)
    c.textAlign = 'center'; c.textBaseline = 'middle'; fitted(c, said, 84, w - 52); c.fillStyle = DARK; c.fillText(said, x + w / 2, y + h / 2 + 5)
  })
}
