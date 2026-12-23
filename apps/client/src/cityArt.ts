// The rest of what is painted in the city: the news in lights, the streets and the
// night, the game signs and the places' boards. Signs, windows, bills and ads are in
// streetArt.ts. Drawn in code when someone first walks in; no pictures are kept here.
import { TICKER } from '../../../packages/superfamous/brands.ts'
import { BLOCKS, CITY, dice, mix } from '../../../packages/superfamous/plan.ts'
import { TURFS, turfAt } from '../../../packages/superfamous/turf.ts'
import { DISPLAY, INK, SHEET, burst, fillOval, fit, lots, oval, shape, star, wrap } from './streetArt.ts'
import type { Cell, Ctx } from './streetArt.ts'

const TAU = Math.PI * 2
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

/** One long strip of news, read from left to right, that meets itself at the ends. */
export const TICKER_SIZE = { width: 4096, height: 64 }
export function paintTicker(c: Ctx) {
  const { width, height } = TICKER_SIZE, text = TICKER.join('   ★   ') + '   ★   '
  c.fillStyle = '#0c0618'; c.fillRect(0, 0, width, height)
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#ffd23f'
  c.font = `900 ${height * 0.72}px ${DISPLAY}`
  c.save(); c.scale(width / c.measureText(text).width, 1); c.fillText(text, 0, height * 0.54); c.restore()
}

/** The streets from above, north at the top: SHEET pixels for the whole city. Only paint: what the ground is made of, the kerbs and the slime are the shader's. */
export const GROUND = CITY.half * 2
export function paintGround(c: Ctx) {
  const px = SHEET / GROUND, X = (x: number) => (x + CITY.half) * px, Y = (z: number) => (CITY.half - z) * px
  const rect = (x0: number, z0: number, x1: number, z1: number, color: string) => { c.fillStyle = color; c.fillRect(X(x0), Y(z1), (x1 - x0) * px, (z1 - z0) * px) }
  const roll = dice(44)
  c.fillStyle = '#57486c'; c.fillRect(0, 0, SHEET, SHEET)
  for (let i = 0; i < 1500; i++) { c.fillStyle = ['#ffffff0b', '#170f1e22', '#7a3f8a22'][Math.floor(roll() * 3)]!; oval(c, roll() * SHEET, roll() * SHEET, 6 + roll() * 46, 4 + roll() * 20, roll() * 3); c.fill() }
  // Lane lines, painted by the lowest bid, then the blocks with their paving.
  const lanes = [-77, -41, 0, 41, 77]
  for (const lane of lanes) for (let t = -CITY.half; t < CITY.half; t += 5) {
    if (lanes.some(o => Math.abs(t + 1.4 - o) < (o ? 7 : 12))) continue
    for (const w of lane === 0 ? [-0.35, 0.35] : [0]) { const off = (roll() - 0.5) * 0.3; if (roll() < 0.12) continue; rect(lane + w - 0.12 + off, t, lane + w + 0.12 + off, t + (lane ? 2.6 : 5), '#ffd23f'); rect(t, lane + w - 0.12 + off, t + (lane ? 2.6 : 5), lane + w + 0.12 + off, '#ffd23f') }
  }
  // Every crew's side of the street has its own stone.
  BLOCKS.forEach(([x0, x1], col) => BLOCKS.forEach(([z0, z1], row) => rect(x0, z0, x1, z1, mix('#a894b4', TURFS[turfAt(col, row)].walls[0]!, 0.42))))
  const stripes = (x: number, z: number, wide: number, deep: number, count: number, turn: number) => {
    c.save(); c.translate(X(x), Y(z)); c.rotate(turn); c.fillStyle = '#f6e8c8'
    for (let i = 0; i < count; i++) if (i % 7 !== 4) c.fillRect((-wide / 2 + (i + 0.2) * wide / count) * px, (-deep / 2 + roll() * 0.3) * px, wide / count * 0.55 * px, deep * px * (0.86 + roll() * 0.14))
    c.restore()
  }
  for (const s of [-1, 1]) { stripes(0, s * 12.4, 19, 3.6, 14, 0); stripes(s * 12.4, 0, 19, 3.6, 14, Math.PI / 2) }
  stripes(0, 0, 25, 4, 18, Math.PI / 4); stripes(0, 0, 25, 4, 18, -Math.PI / 4)
  // The mark of the Pitworks in the middle of the crossing, as big as a house: a manhole that is all mouth.
  const m = X(0), n = Y(0); fillOval(c, INK, m, n, 5.4 * px); fillOval(c, '#ff299e', m, n, 5.1 * px); fillOval(c, INK, m, n, 4.1 * px)
  for (let i = 0; i < 18; i++) { const a = i * TAU / 18, b = a + TAU / 18, mid = (a + b) / 2, at = (r: number, t: number) => [m + Math.cos(t) * r * px, n + Math.sin(t) * r * px] as const; c.fillStyle = i % 6 === 2 ? '#ffc83a' : '#f6e8c8'; shape(c, [at(4.15, a), at(4.15, b), at(2.7 - (i % 3) * 0.3, mid)]); c.fill() }
  // Feet of every sort leave it: paws, claws and something with suckers.
  const step = (x: number, z: number, color: string, kind: number) => { if (kind === 2) { for (const r of [0.24, 0.16, 0.1]) fillOval(c, r === 0.16 ? '#57486c' : color, X(x), Y(z), r * px) } else { fillOval(c, color, X(x), Y(z), 0.24 * px, 0.2 * px); for (const d of [-0.24, 0, 0.24]) fillOval(c, color, X(x + 0.26), Y(z + d), (kind ? 0.13 : 0.09) * px, (kind ? 0.05 : 0.09) * px) } }
  for (let i = 0; i < 130; i++) { step(-100 + i * 0.68, -41 + Math.sin(i * 0.16) * 2.6 + i % 2 * 0.9, '#ff8a2a', 1); step(8 + i * 0.7, 41 + Math.sin(i * 0.12) * 2.2 + i % 2 * 0.8, '#ff5fb0', 0); step(-41 + Math.sin(i * 0.1) * 2, -100 + i * 0.44, '#5fe0e6', 2) }
  // Words for whoever flies: what the council calls its lanes, and what everybody else calls the council.
  const say = (text: string, x: number, z: number, turn: number, long: number, tall: number, color: string) => { c.save(); c.translate(X(x), Y(z)); c.rotate(turn); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; fit(c, text, 0, 0, long * px, tall * px); c.restore() }
  say('KEEP LEAN', -5, 62, -Math.PI / 2, 13, 3.2, '#f6e8c8'); say('BUS (IMAGINARY)', 5, -64, Math.PI / 2, 15, 2.6, '#f6e8c8'); say('NO LAUGHING', 62, 5, 0, 14, 2.8, '#f6e8c8'); say('UNION ROAD', -62, -5, Math.PI, 13, 3, '#ff8a2a')
  // The lungs' own grass, the bar's tiles, the big top's carpet.
  const [px0, px1] = BLOCKS[1]!, [pz0, pz1] = BLOCKS[4]!
  rect(px0 + 1.5, pz0 + 1.5, px1 - 1.5, pz1 - 1.5, '#7a5a8a'); fillOval(c, '#a9cdb4', X(-59), Y(59), 6 * px); fillOval(c, INK, X(-52.5), Y(52), 4.4 * px, 3.2 * px); fillOval(c, '#a6dd18', X(-52.5), Y(52), 4.2 * px, 3 * px); fillOval(c, '#e2ff7a', X(-53), Y(52.6), 1.9 * px, 0.8 * px)
  for (let i = 0; i < 300; i++) { c.strokeStyle = i % 3 ? '#e8708c' : '#c8f040'; c.lineWidth = 1.5; const x = X(-71 + roll() * 24), y = Y(47 + roll() * 24); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 4 * (roll() - 0.5), y - 5, x + 8 * (roll() - 0.5), y - 9); c.stroke() }
  for (let i = 0; i < 17; i++) for (let k = 0; k < 17; k++) if (i > 6 || k > 6) { const x = 10.6 + i * 1.5, z = -36 + k * 1.5; rect(x, z, x + 1.5, z + 1.5, (i + k) % 2 ? '#d8c8a8' : '#7a2a5a') }
  rect(38, -61, 46.6, -57, '#c0203a'); rect(36, -61.4, 46.6, -61, '#ffd86a'); rect(36, -57, 46.6, -56.6, '#ffd86a')
}

/** The night all the way round: `width` is the compass from north through east, `height` from just under the horizon to straight up. */
export const DUSK = { width: 2048, height: 1024, low: -0.12 }
export function paintDusk(c: Ctx) {
  const { width: w, height: h, low } = DUSK, roll = lots(9), Y = (e: number) => h * (1 - (e - low) / (1 - low))
  // Flat bands with torn edges, as the cards have them: slime light at the foot, magenta, violet, and soot overhead.
  const bands: readonly (readonly [number, string])[] = [[low, '#8fae2a'], [0.015, '#a8569a'], [0.075, '#c0408a'], [0.15, '#98308c'], [0.25, '#742a88'], [0.38, '#552478'], [0.54, '#3a1c60'], [0.74, '#26144a']]
  bands.forEach(([e, color], i) => {
    c.fillStyle = color
    if (!i) { c.fillRect(0, 0, w, h); return }
    const wave = (x: number) => Y(e) + (Math.sin(x / w * TAU * 5 + i * 2) * 9 + Math.sin(x / w * TAU * 13 + i) * 5 + Math.sin(x / w * TAU * 29 + i * 3) * 2.4) * (0.5 + i * 0.3)
    c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); for (let x = w; x >= 0; x -= 8) c.lineTo(x, wave(x)); c.closePath(); c.fill()
  })
  // Dots where one band gives way to the next.
  bands.forEach(([e, color], i) => { if (!i) return; c.fillStyle = color; const step = 12; for (let r = 0; r < 4; r++) for (let x = 0; x < w + step; x += step) { oval(c, x + r % 2 * step / 2, Y(e) + 14 + i * 4 + r * step * 0.8, step * 0.42 * (1 - r / 4)); c.fill() } })
  // A moon with something wrong with it, in the west-north-west.
  const mx = w * 0.8, my = Y(0.44), mr = 86
  c.globalAlpha = 0.28; fillOval(c, '#d8e86a', mx, my, mr * 1.7); c.globalAlpha = 0.3; fillOval(c, '#d8e86a', mx, my, mr * 1.32); c.globalAlpha = 1
  fillOval(c, INK, mx, my, mr + 5); fillOval(c, '#e2ec9a', mx, my, mr); fillOval(c, '#c0cf5a', mx - 14, my + 12, mr * 0.84); fillOval(c, '#e2ec9a', mx + 6, my - 6, mr * 0.82)
  for (const [dx, dy, r] of [[-34, -26, 15], [22, -40, 9], [36, 18, 19], [-16, 34, 11], [4, 4, 7]] as const) { fillOval(c, INK, mx + dx, my + dy, r + 2); fillOval(c, '#a8b84a', mx + dx, my + dy, r); fillOval(c, '#c8d870', mx + dx + r * 0.2, my + dy + r * 0.24, r * 0.72) }
  c.fillStyle = '#a6dd18'; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(mx - 60, my + 58); c.quadraticCurveTo(mx, my + 96, mx + 56, my + 60); c.quadraticCurveTo(mx + 48, my + 120, mx + 40, my + 82); c.quadraticCurveTo(mx + 26, my + 170, mx + 12, my + 90); c.quadraticCurveTo(mx - 6, my + 130, mx - 18, my + 88); c.quadraticCurveTo(mx - 38, my + 150, mx - 60, my + 58); c.fill(); c.stroke()
  // Smoke: heaps with an ink edge below, lit green by what makes it. Drawn thrice so that it meets behind you.
  for (let i = 0; i < 26; i++) {
    const x = roll() * w, e = 0.05 + roll() ** 1.5 * 0.5, long = 90 + roll() * 230, tone = e < 0.16 ? ['#7a9a2a', '#a8cf3a'] : e < 0.3 ? ['#6a2a78', '#b04a98'] : ['#2e1850', '#5a2f86']
    const lumps = Array.from({ length: 9 }, (_, k) => [x + (k / 8 - 0.5) * long * 1.6 + (roll() - 0.5) * 20, Y(e) + (roll() - 0.5) * 12, (10 + roll() * 30) * (1.1 - Math.abs(k / 4 - 1))] as const)
    for (const wrapX of [-w, 0, w]) { for (const [px, py, r] of lumps) fillOval(c, INK, px + wrapX, py + 2, r * 1.7 + 3, r * 0.62 + 3); for (const [px, py, r] of lumps) fillOval(c, tone[0]!, px + wrapX, py, r * 1.7, r * 0.62); for (const [px, py, r] of lumps) fillOval(c, tone[1]!, px + wrapX + r * 0.2, py - r * 0.16, r * 1.3, r * 0.3) }
  }
  // Gold comes down through one hole in it, from the people who live over the hole.
  const gx = -14 / TAU / 200 * w
  for (const wrapX of [0, w]) { c.save(); c.globalAlpha = 0.16; c.fillStyle = '#ffd86a'; for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.055 * w; shape(c, [[gx + wrapX + a * 0.32 - 5, 0], [gx + wrapX + a * 0.32 + 12, 0], [gx + wrapX + a * 0.8 + 40, Y(0.05)], [gx + wrapX + a * 0.8 - 26, Y(0.05)]]); c.fill() } c.restore() }
  // More of the same city, all the way to the edge: leaning, lit, and wired together.
  for (const [shade, tall, light] of [['#5f2a78', 0.13, '#ff8fd8'], ['#3d1c5c', 0.085, '#d8ff6a']] as const) for (let x = 0; x < w;) {
    const wide = 12 + roll() * 32, e = tall * (0.35 + roll() * 0.8), lean = (roll() - 0.5) * 10, top = Y(e)
    c.fillStyle = shade; c.strokeStyle = INK; c.lineWidth = 2; shape(c, [[x, Y(low)], [x + lean, top], [x + lean + wide, top + (roll() - 0.5) * 8], [x + wide, Y(low)]]); c.fill(); c.stroke()
    const kind = roll(); if (kind < 0.16) { fillOval(c, INK, x + lean + wide / 2, top, wide * 0.5 + 2); fillOval(c, '#a6dd18', x + lean + wide / 2, top, wide * 0.5) } else if (kind < 0.36) { c.beginPath(); c.moveTo(x + lean + wide / 2, top); c.lineTo(x + lean + wide / 2, top - 14 - roll() * 18); c.stroke() }
    for (let i = 0; i < wide * (e + 0.1) * 6; i++) { c.fillStyle = roll() < 0.6 ? light : '#ffc04a'; c.fillRect(x + 3 + lean * 0.5 + roll() * (wide - 7), top + 6 + roll() * (Y(low) - top - 6), 2.4, 3) }
    x += wide + roll() * 5
  }
}
