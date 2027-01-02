// The faces and backs of the cards (Conductor holodeck/t-205), painted on a canvas when a deck
// is first called up: no picture is loaded or kept. Everything is drawn in a card's own 256 by
// 356 points, so the same painting serves the card in a hand and the little one on the tablet.
// Named Tarot and Kind Robots cards use title-forward faces; catalog images are not loaded here.
import type { Card, Deck } from '../../../packages/toys/decks.ts'

export const FACE = { w: 256, h: 356 }
type C = CanvasRenderingContext2D
type Theme = { paper: string; paper2: string; line: string; black: string; red: string; ink: string }
const CLASSIC: Theme = { paper: '#fffaf0', paper2: '#f6ecd8', line: '#d9c6a0', black: '#1d2233', red: '#c0262d', ink: '#1d2233' }
const ROBOTS: Theme = { paper: '#1d3a42', paper2: '#10242c', line: '#d9a85a', black: '#ffd88c', red: '#ff8f78', ink: '#0b181d' }
const themeOf = (card: Card) => card.theme === 'robots' ? ROBOTS : CLASSIC
const SUITS = ['♠', '♥', '♣', '♦']

// ----- small help -----
function path(c: C, fill: string | CanvasGradient | null, draw: () => void, stroke?: string, wide = 3) {
  c.beginPath(); draw()
  if (fill) { c.fillStyle = fill; c.fill() }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = wide; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke() }
}
const disc = (c: C, x: number, y: number, r: number, fill: string, stroke?: string, wide = 3) => path(c, fill, () => c.arc(x, y, r, 0, Math.PI * 2), stroke, wide)
const oval = (c: C, x: number, y: number, rx: number, ry: number, fill: string, stroke?: string, wide = 3) => path(c, fill, () => c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2), stroke, wide)
const plate = (c: C, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient | null, stroke?: string, wide = 3) => path(c, fill, () => c.roundRect(x, y, w, h, r), stroke, wide)
const shape = (c: C, points: readonly (readonly [number, number])[], fill: string | null, stroke?: string, wide = 3) => path(c, fill, () => { points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath() }, stroke, wide)
const line = (c: C, points: readonly (readonly [number, number])[], stroke: string, wide = 3) => path(c, null, () => points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)), stroke, wide)

/** A suit's own sign, its middle here and this high. */
export function pip(c: C, suit: string, x: number, y: number, size: number, color: string) {
  c.save(); c.translate(x, y); c.scale(size / 100, size / 100); c.fillStyle = color; c.beginPath()
  const heart = (top: number, tip: number) => { c.moveTo(0, tip); c.bezierCurveTo(-18, tip - (tip - top) * 0.34, -48, top + (tip - top) * 0.44, -46, top + (tip - top) * 0.2); c.bezierCurveTo(-44, top - (tip - top) * 0.1, -8, top - (tip - top) * 0.1, 0, top + (tip - top) * 0.2); c.bezierCurveTo(8, top - (tip - top) * 0.1, 44, top - (tip - top) * 0.1, 46, top + (tip - top) * 0.2); c.bezierCurveTo(48, top + (tip - top) * 0.44, 18, tip - (tip - top) * 0.34, 0, tip) }
  const foot = () => { c.moveTo(0, 6); c.bezierCurveTo(-2, 32, -10, 44, -23, 50); c.lineTo(23, 50); c.bezierCurveTo(10, 44, 2, 32, 0, 6) }
  if (suit === '♥') heart(-44, 50)
  else if (suit === '♦') { c.moveTo(0, -52); c.quadraticCurveTo(13, -20, 39, 0); c.quadraticCurveTo(13, 20, 0, 52); c.quadraticCurveTo(-13, 20, -39, 0); c.quadraticCurveTo(-13, -20, 0, -52) }
  else if (suit === '♠') { heart(30, -52); foot() }
  else if (suit === '♣') { for (const [a, b] of [[0, -26], [-24, 9], [24, 9]] as const) { c.moveTo(a + 22.5, b); c.arc(a, b, 22.5, 0, Math.PI * 2) } c.moveTo(9, -8); c.rect(-9, -12, 18, 26); foot() }
  else { for (let i = 0; i < 10; i++) { const r = i % 2 ? 21 : 52, a = -Math.PI / 2 + i * Math.PI / 5; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) } c.closePath() }
  c.fill(); c.restore()
}
/** Drawn, and once more standing on its head: cards have no wrong way up. */
function twice(c: C, draw: () => void) {
  for (const turned of [false, true]) { c.save(); if (turned) { c.translate(FACE.w, FACE.h); c.rotate(Math.PI) } draw(); c.restore() }
}
const SPOTS: Record<string, readonly (readonly [number, number])[]> = (() => {
  const l = 90, m = 128, r = 166, t = 76, b = 280, mid = 178, at = (k: number) => t + (b - t) * k
  const pair = (y: number) => [[l, y], [r, y]] as const
  return {
    A: [[m, mid]], 2: [[m, t], [m, b]], 3: [[m, t], [m, mid], [m, b]], 4: [...pair(t), ...pair(b)], 5: [...pair(t), [m, mid], ...pair(b)], 6: [...pair(t), ...pair(mid), ...pair(b)],
    7: [...pair(t), [m, at(0.25)], ...pair(mid), ...pair(b)], 8: [...pair(t), [m, at(0.25)], ...pair(mid), [m, at(0.75)], ...pair(b)],
    9: [...pair(t), ...pair(at(1 / 3)), [m, mid], ...pair(at(2 / 3)), ...pair(b)], 10: [...pair(t), [m, at(1 / 6)], ...pair(at(1 / 3)), ...pair(at(2 / 3)), [m, at(5 / 6)], ...pair(b)],
  }
})()

// ----- people -----
// Four courts, each its own family: skin, hair, and the two colors of its robes.
const COURTS = [
  { skin: '#8a5a3c', shade: '#6d442c', hair: '#1c1520', robe: '#26407c', trim: '#c0262d' },
  { skin: '#f0c39b', shade: '#d69f75', hair: '#a8481f', robe: '#c0262d', trim: '#26407c' },
  { skin: '#5b3a29', shade: '#43291c', hair: '#14101a', robe: '#1f6b57', trim: '#c0262d' },
  { skin: '#d8a06b', shade: '#b97f4d', hair: '#2b1c1a', robe: '#b6462a', trim: '#1f6b57' },
] as const
const GOLD = '#e8b53c', DARK = '#1d2233'
function person(c: C, rank: string, family: number, suit: string, color: string) {
  const { skin, shade, hair, robe, trim } = COURTS[family]!, pen = 2.6
  // Shoulders and robe, down to the middle of the card.
  path(c, robe, () => { c.moveTo(48, 180); c.lineTo(48, 158); c.bezierCurveTo(56, 134, 96, 132, 128, 132); c.bezierCurveTo(160, 132, 200, 134, 208, 158); c.lineTo(208, 180); c.closePath() }, DARK, pen)
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = 128 + s * (34 + i * 11); shape(c, [[x, 148 + i * 1.5], [x + 4.5, 156 + i * 1.5], [x, 164 + i * 1.5], [x - 4.5, 156 + i * 1.5]], GOLD) }
  shape(c, [[104, 133], [152, 133], [143, 180], [113, 180]], trim, DARK, pen)
  for (let y = 144; y < 180; y += 12) disc(c, 128, y, 3.6, GOLD, DARK, 1.2)
  // Hair behind the head.
  if (rank === 'Q') path(c, hair, () => { c.moveTo(94, 84); c.bezierCurveTo(84, 112, 78, 138, 92, 152); c.bezierCurveTo(104, 150, 104, 134, 106, 118); c.lineTo(150, 118); c.bezierCurveTo(152, 134, 152, 150, 164, 152); c.bezierCurveTo(178, 138, 172, 112, 162, 84); c.closePath() }, DARK, pen)
  else path(c, hair, () => { c.moveTo(95, 82); c.bezierCurveTo(86, 104, 86, 118, 96, 126); c.lineTo(160, 126); c.bezierCurveTo(170, 118, 170, 104, 161, 82); c.closePath() }, DARK, pen)
  // Neck, collar, face.
  plate(c, 117, 112, 22, 26, 6, shade)
  path(c, '#fffaf0', () => { c.moveTo(100, 140); c.quadraticCurveTo(128, 122, 156, 140); c.lineTo(147, 150); c.quadraticCurveTo(128, 138, 109, 150); c.closePath() }, DARK, 2)
  path(c, skin, () => { c.moveTo(101, 82); if (rank === 'Q') { c.lineTo(108, 66); c.lineTo(148, 66); c.lineTo(155, 82); c.lineTo(101, 82) } c.bezierCurveTo(99, 108, 110, 129, 128, 130); c.bezierCurveTo(146, 129, 157, 108, 155, 82); c.closePath() }, DARK, pen)
  // Eyes that look a little aside, brows, nose and mouth.
  for (const s of [-1, 1]) {
    path(c, '#fffaf0', () => { c.moveTo(128 + s * 6, 97); c.quadraticCurveTo(128 + s * 13, 90, 128 + s * 20, 97); c.quadraticCurveTo(128 + s * 13, 102, 128 + s * 6, 97) }, DARK, 1.6)
    disc(c, 128 + s * 13 + 1.5, 96.6, 3, DARK)
    line(c, [[128 + s * 6, 88 - (rank === 'J' ? 1 : 0)], [128 + s * 14, 85.5], [128 + s * 21, 88]], hair === '#1c1520' || hair === '#14101a' ? '#120d16' : hair, rank === 'Q' ? 2 : 3.4)
    if (rank !== 'K') oval(c, 128 + s * 17, 108, 5, 3, 'rgba(208, 60, 60, 0.28)')
  }
  path(c, null, () => { c.moveTo(127, 97); c.quadraticCurveTo(121, 109, 128, 110) }, shade, 2.4)
  if (rank === 'K') {
    path(c, hair, () => { c.moveTo(101, 101); c.bezierCurveTo(104, 112, 112, 112, 128, 112); c.bezierCurveTo(144, 112, 152, 112, 155, 101); c.bezierCurveTo(157, 128, 148, 148, 128, 156); c.bezierCurveTo(108, 148, 99, 128, 101, 101) }, DARK, pen)
    oval(c, 128, 119.5, 8.5, 3, '#b5433f')
    for (const s of [-1, 0, 1]) line(c, [[128 + s * 11, 130], [128 + s * 8, 143]], 'rgba(255, 250, 240, 0.28)', 1.8)
  } else path(c, rank === 'Q' ? '#b3303a' : '#a4514a', () => { c.moveTo(120, 117); c.quadraticCurveTo(124, 114, 128, 116); c.quadraticCurveTo(132, 114, 136, 117); c.quadraticCurveTo(128, rank === 'Q' ? 124 : 121, 120, 117) })
  // On the head.
  if (rank === 'K') {
    shape(c, [[95, 82], [88, 48], [108, 63], [118, 42], [128, 60], [138, 42], [148, 63], [168, 48], [161, 82]], GOLD, DARK, pen)
    plate(c, 94, 74, 68, 11, 3, trim, DARK, 2)
    for (const [x, y] of [[88, 47], [118, 41], [138, 41], [168, 47]] as const) disc(c, x, y, 4.2, '#fffaf0', DARK, 1.6)
    for (const x of [106, 128, 150]) disc(c, x, 79.5, 2.8, GOLD)
  } else if (rank === 'Q') {
    path(c, hair, () => { c.moveTo(99, 90); c.bezierCurveTo(98, 66, 114, 60, 128, 62); c.bezierCurveTo(142, 60, 158, 66, 157, 90); c.bezierCurveTo(150, 78, 138, 74, 128, 76); c.bezierCurveTo(118, 74, 106, 78, 99, 90) }, DARK, 2)
    shape(c, [[101, 70], [98, 50], [111, 60], [119, 46], [128, 58], [137, 46], [145, 60], [158, 50], [155, 70]], GOLD, DARK, pen)
    for (const [x, y] of [[98, 49], [119, 45], [137, 45], [158, 49]] as const) disc(c, x, y, 3.4, color, DARK, 1.4)
    for (const s of [-1, 1]) disc(c, 128 + s * 29, 114, 3.6, GOLD, DARK, 1.2)
  } else {
    path(c, trim, () => { c.moveTo(94, 84); c.bezierCurveTo(88, 58, 112, 48, 136, 52); c.bezierCurveTo(160, 54, 170, 68, 162, 84); c.closePath() }, DARK, pen)
    plate(c, 91, 78, 74, 10, 5, GOLD, DARK, 2)
    path(c, '#fffaf0', () => { c.moveTo(158, 76); c.bezierCurveTo(180, 70, 186, 50, 172, 40); c.bezierCurveTo(172, 54, 160, 58, 152, 70); c.closePath() }, DARK, 2)
  }
  // What they hold: the sign of their house.
  const x = 64
  if (rank === 'K') { line(c, [[x, 176], [x, 92]], DARK, 8); line(c, [[x, 176], [x, 92]], GOLD, 4); disc(c, x, 84, 13, '#fffaf0', DARK, 2.2); pip(c, suit, x, 84, 17, color) }
  else if (rank === 'Q') { line(c, [[x + 4, 172], [x - 2, 126]], '#2d7a4f', 4); for (let i = 0; i < 6; i++) disc(c, x - 2 + Math.cos(i * 1.047) * 10, 116 + Math.sin(i * 1.047) * 10, 7, '#fffaf0', DARK, 1.6); disc(c, x - 2, 116, 9, GOLD, DARK, 1.6); pip(c, suit, x - 2, 116, 11, color) }
  else { shape(c, [[x - 15, 112], [x + 15, 112], [x + 15, 134], [x, 150], [x - 15, 134]], '#fffaf0', DARK, 2.4); pip(c, suit, x, 127, 20, color) }
  disc(c, x + 2, 168, 9, skin, DARK, 2.2)
}

// ----- robots -----
const BOTS = [
  { shell: '#5f86a8', dark: '#35536e', light: '#8fe3ff' },
  { shell: '#e07a68', dark: '#a84a41', light: '#ffe3a1' },
  { shell: '#58a98b', dark: '#2f6c59', light: '#c8ffd9' },
  { shell: '#b58ad0', dark: '#76529a', light: '#ffc9ef' },
] as const
function robot(c: C, rank: string, family: number, suit: string, color: string) {
  const { shell, dark, light } = BOTS[family]!, ink = '#08151a', pen = 3, gold = '#f2c063'
  const glow = (x: number, y: number, r: number, k = 0.5) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, light); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = k; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = 1 }
  glow(128, 100, 92, 0.3)
  // Chest and shoulders.
  for (const s of [-1, 1]) { disc(c, 128 + s * 63, 164, 20, dark, ink, pen); disc(c, 128 + s * 63, 164, 9, gold, ink, 2) }
  path(c, shell, () => { c.moveTo(72, 182); c.lineTo(78, 152); c.quadraticCurveTo(82, 140, 98, 140); c.lineTo(158, 140); c.quadraticCurveTo(174, 140, 178, 152); c.lineTo(184, 182); c.closePath() }, ink, pen)
  disc(c, 128, 163, 14, ink); glow(128, 163, 24, 0.7); pip(c, suit, 128, 163, 19, color)
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line(c, [[128 + s * 24, 153 + i * 9], [128 + s * 40, 153 + i * 9]], dark, 3.4)
  // Neck.
  for (let i = 0; i < 3; i++) plate(c, 112 + i * 1.5, 126 + i * 5, 32 - i * 3, 6, 3, '#9fb3b8', ink, 1.8)
  // Ears, then the head: each house has its own.
  for (const s of [-1, 1]) { plate(c, 128 + s * 45 - 8, 88, 16, 26, 6, dark, ink, pen); line(c, [[128 + s * 54, 95], [128 + s * 54, 107]], gold, 3) }
  const head = () => {
    if (family === 0) c.roundRect(88, 62, 80, 66, [34, 34, 18, 18])
    else if (family === 1) c.ellipse(128, 95, 43, 35, 0, 0, Math.PI * 2)
    else if (family === 2) c.roundRect(86, 63, 84, 64, 15)
    else { c.moveTo(106, 60); c.lineTo(150, 60); c.lineTo(171, 94); c.lineTo(152, 128); c.lineTo(104, 128); c.lineTo(85, 94); c.closePath() }
  }
  path(c, shell, head, ink, pen)
  c.save(); c.beginPath(); head(); c.clip(); c.globalAlpha = 0.26; oval(c, 110, 66, 34, 16, '#ffffff'); c.globalAlpha = 0.32; oval(c, 128, 138, 60, 19, dark); c.globalAlpha = 1; c.restore()
  // The face is a dark screen with lit eyes.
  plate(c, 96, 78, 64, 36, 16, ink)
  for (const s of [-1, 1]) {
    const x = 128 + s * 15
    glow(x, 94, 17, 0.75)
    if (rank === 'Q') { path(c, null, () => c.arc(x, 97, 8, Math.PI * 1.1, Math.PI * 1.9), light, 5); for (const k of [-1, 0, 1]) line(c, [[x + k * 5, 88 + Math.abs(k)], [x + k * 8, 82.5 + Math.abs(k) * 1.5]], light, 2) }
    else if (rank === 'K') { plate(c, x - 8, 89, 16, 9, 4, light); line(c, [[x - s * 10, 86], [x + s * 9, 82.5]], light, 3) }
    else { disc(c, x, 93, 7.4, light); disc(c, x + 2.3, 90.6, 2.3, '#ffffff') }
  }
  if (rank === 'K') { for (let i = 0; i < 6; i++) { const x = 107 + i * 7, long = 12 - Math.abs(i - 2.5) * 2.4; plate(c, x, 117, 5.4, 9 + long, 2.4, gold, ink, 1.6) } }
  else path(c, null, () => c.arc(128, 98, 10, Math.PI * 0.2, Math.PI * 0.8), light, 3)
  for (const s of [-1, 1]) if (rank !== 'K') oval(c, 128 + s * 27, 105, 4.6, 2.8, 'rgba(255, 120, 130, 0.75)')
  // On the head.
  if (rank === 'K') { shape(c, [[92, 68], [86, 36], [107, 51], [117, 30], [128, 47], [139, 30], [149, 51], [170, 36], [164, 68]], gold, ink, pen); for (const [x, y] of [[86, 35], [117, 29], [139, 29], [170, 35]] as const) disc(c, x, y, 4.6, light, ink, 1.8); pip(c, suit, 128, 58, 14, ink) }
  else if (rank === 'Q') { path(c, gold, () => { c.moveTo(94, 72); c.quadraticCurveTo(128, 50, 162, 72); c.lineTo(156, 54); c.lineTo(143, 55); c.lineTo(128, 33); c.lineTo(113, 55); c.lineTo(100, 54); c.closePath() }, ink, pen); disc(c, 128, 48, 5.4, light, ink, 1.8); for (const s of [-1, 1]) { disc(c, 128 + s * 29, 53, 3.4, light, ink, 1.6); disc(c, 128 + s * 46, 121, 5, gold, ink, 1.8) } }
  else { line(c, [[128, 63], [128, 42]], ink, 7); line(c, [[128, 63], [128, 42]], '#9fb3b8', 3); glow(128, 36, 21, 0.9); disc(c, 128, 36, 8, light, ink, 2.4); path(c, gold, () => { c.moveTo(103, 67); c.quadraticCurveTo(128, 50, 153, 67); c.closePath() }, ink, 2.4) }
}
function jester(c: C, color: string, family: number) {
  robot(c, 'J', family, '★', color)
  const ink = '#08151a', gold = '#f2c063', two = family === 1 ? '#3f7f9a' : '#d85f74'
  // Three points, three bells, in two colors.
  path(c, color, () => { c.moveTo(92, 74); c.bezierCurveTo(88, 48, 62, 40, 48, 58); c.bezierCurveTo(66, 32, 106, 32, 122, 66); c.closePath() }, ink, 3)
  path(c, two, () => { c.moveTo(164, 74); c.bezierCurveTo(168, 48, 194, 40, 208, 58); c.bezierCurveTo(190, 32, 150, 32, 134, 66); c.closePath() }, ink, 3)
  path(c, gold, () => { c.moveTo(106, 68); c.quadraticCurveTo(114, 40, 128, 24); c.quadraticCurveTo(142, 40, 150, 68); c.closePath() }, ink, 3)
  path(c, color, () => { c.moveTo(90, 74); c.quadraticCurveTo(128, 54, 166, 74); c.lineTo(164, 82); c.quadraticCurveTo(128, 62, 92, 82); c.closePath() }, ink, 2.6)
  for (const [x, y] of [[48, 61], [208, 61], [128, 23]] as const) { disc(c, x, y, 7.5, gold, ink, 2.4); line(c, [[x - 4, y + 2], [x + 4, y + 2]], ink, 2) }
}

// ----- whole cards -----
function paper(c: C, t: Theme, edge: string) {
  const g = c.createLinearGradient(0, 0, FACE.w, FACE.h); g.addColorStop(0, t.paper); g.addColorStop(1, t.paper2); c.fillStyle = g; c.fillRect(0, 0, FACE.w, FACE.h)
  // A rim that tells one card from the next in a fan.
  plate(c, 2, 2, FACE.w - 4, FACE.h - 4, 17, null, t === ROBOTS ? edge : '#a8936c', t === ROBOTS ? 5 : 3)
  if (t !== ROBOTS) plate(c, 9, 9, FACE.w - 18, FACE.h - 18, 12, null, edge, 1.5)
}
const INDEX = 'Georgia, "Times New Roman", serif', ROUND = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif'
function corner(c: C, t: Theme, rank: string, suit: string, color: string) {
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = color
  c.font = `bold ${t === ROBOTS ? 41 : 45}px ${t === ROBOTS ? ROUND : INDEX}`; c.fillText(rank, 32, 53, 36)
  pip(c, suit, 32, 76, 27, color)
}
/** One card's face, in its own points. */
export function paintFace(c: C, card: Card) {
  const t = themeOf(card), bots = t === ROBOTS, color = card.red ? t.red : t.black, { rank, suit } = card
  c.save()
  paper(c, t, t.line)
  if (!rank || !suit) { named(c, card); c.restore(); return }
  if (bots) for (const turned of [0, 1]) { c.save(); if (turned) { c.translate(FACE.w, FACE.h); c.rotate(Math.PI) } c.globalAlpha = 0.5; line(c, [[FACE.w - 8, 120], [FACE.w - 22, 106], [FACE.w - 22, 40], [FACE.w - 42, 20], [FACE.w - 92, 20]], t.line, 2); disc(c, FACE.w - 95, 20, 3.6, t.line); c.restore() }
  if (rank === 'Joker') {
    frame(c, t, () => twice(c, () => { clipTop(c); jester(c, color, card.red ? 1 : 2) }))
    twice(c, () => { c.fillStyle = color; c.font = `bold 21px ${ROUND}`; c.textAlign = 'center'; c.textBaseline = 'middle'; [...'JOKER'].forEach((letter, i) => c.fillText(letter, 25, 34 + i * 21)) })
  } else {
    const family = Math.max(0, SUITS.indexOf(suit)), court = rank === 'J' || rank === 'Q' || rank === 'K'
    if (court) frame(c, t, () => twice(c, () => { clipTop(c); (bots ? robot : person)(c, rank, family, suit, color) }))
    else {
      for (const [x, y] of SPOTS[rank] ?? []) { c.save(); c.translate(x, y); if (y > FACE.h / 2 + 2) c.rotate(Math.PI); pip(c, suit, 0, 0, rank === 'A' ? suit === '♠' ? 168 : 124 : 44, color); c.restore() }
      if (rank === 'A' && suit === '♠') { disc(c, 128, 168, 26, t.paper); if (bots) { line(c, [[116, 164], [116, 168]], color, 7); line(c, [[140, 164], [140, 168]], color, 7); path(c, null, () => c.arc(128, 169, 11, 0.5, Math.PI - 0.5), color, 4) } else { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(c, [[128 + Math.cos(a) * 7, 168 + Math.sin(a) * 7], [128 + Math.cos(a) * 19, 168 + Math.sin(a) * 19]], color, 3.4) } disc(c, 128, 168, 5, GOLD) } }
      else if (rank === 'A') disc(c, 128, 178, 7, t.line)
    }
    twice(c, () => corner(c, t, rank, suit, color))
  }
  c.restore()
}
const WINDOW = { x: 57, y: 24, w: 142, h: 308 }
function clipTop(c: C) { c.beginPath(); c.rect(WINDOW.x - 8, 0, WINDOW.w + 16, FACE.h / 2); c.clip() }
function frame(c: C, t: Theme, inside: () => void) {
  const bots = t === ROBOTS, { x, y, w, h } = WINDOW
  c.save(); plate(c, x, y, w, h, 10, bots ? '#0e1f27' : '#fbeecb')
  c.beginPath(); c.roundRect(x, y, w, h, 10); c.clip()
  // Rays from the middle of the card.
  c.globalAlpha = bots ? 0.5 : 0.75
  for (let i = 0; i < 32; i += 2) { const a = i / 32 * Math.PI * 2, b = (i + 1) / 32 * Math.PI * 2; shape(c, [[128, 178], [128 + Math.cos(a) * 240, 178 + Math.sin(a) * 240], [128 + Math.cos(b) * 240, 178 + Math.sin(b) * 240]], bots ? '#1a3a44' : '#f6dfa6') }
  c.globalAlpha = 1
  inside(); c.restore()
  c.save(); line(c, [[x, 178], [x + w, 178]], t === ROBOTS ? t.line : DARK, 3.4); plate(c, x, y, w, h, 10, null, bots ? t.line : DARK, 3); c.restore()
}
/** Named decks carry no approved image URLs. Make the title the face, not a placeholder. */
function named(c: C, card: Card) {
  const { w, h } = FACE
  const [source, variant] = card.id.split(':')
  const tarot = source === 'tarot'
  const colors: Readonly<Record<string, readonly [string, string, string]>> = {
    superkate: ['#531742', '#ffe7e8', 'SUPERKATE TAROT'],
    'kind-robots': ['#123e45', '#e9fff8', 'KIND ROBOTS TAROT'],
    zuzu: ['#472c17', '#fff2cb', 'ZUZU TAROT'],
  }
  const [ink, panel, header] = tarot
    ? colors[variant ?? ''] ?? ['#47316e', '#f2eaff', 'TAROT']
    : source === 'kind-robots' && variant === 'character' ? ['#254762', '#edf8ff', 'CHARACTER']
    : source === 'kind-robots' && variant === 'facet' ? ['#285035', '#f0fff2', 'FACET']
    : ['#47316e', '#f2eaff', 'CATALOG CARD']
  plate(c, 15, 15, w - 30, h - 30, 12, panel, ink, 3)
  plate(c, 22, 22, w - 44, 51, 8, ink)
  c.textAlign = 'center'; c.textBaseline = 'middle'
  c.font = `bold 15px ${ROUND}`; c.fillStyle = panel
  c.fillText(header, w / 2, 48, w - 62)
  line(c, [[49, 96], [w - 49, 96]], ink, 2)
  line(c, [[49, 261], [w - 49, 261]], ink, 2)
  // Wrap words first, then fit long runs or dense names rather than clipping them.
  const label = card.label.trim()
  let lines: string[] = [], size = 43
  for (; size > 15; size -= 2) {
    c.font = `bold ${size}px ${INDEX}`
    lines = []
    for (const word of label.split(/\s+/)) {
      const i = lines.length - 1
      const joined = i >= 0 ? lines[i] + ' ' + word : word
      if (i >= 0 && c.measureText(joined).width <= w - 66) lines[i] = joined
      else lines.push(word)
    }
    if (lines.length * (size + 4) <= 148 && lines.every(line => c.measureText(line).width <= w - 66)) break
  }
  if (lines.length * (size + 4) > 148) lines = [label]
  c.font = `bold ${size}px ${INDEX}`; c.fillStyle = ink
  lines.forEach((text, i) => c.fillText(text, w / 2, 178 + (i - (lines.length - 1) / 2) * (size + 4), w - 66))
  // Distinct small source marks leave the center clear for the name.
  if (tarot) {
    path(c, ink, () => { c.arc(128, 299, 19, 0.8, 5.48); c.quadraticCurveTo(125, 299, 141.2, 312.6) })
  } else if (variant === 'character') {
    disc(c, 128, 290, 10, ink)
    plate(c, 112, 303, 32, 16, 8, ink)
  } else {
    pip(c, '♦', 128, 299, 41, ink)
  }
}
/** The back. All of a deck have the same one, whatever it is made up of. */
export function paintBack(c: C, bots: boolean) {
  const { w, h } = FACE, base = bots ? '#12444c' : '#8f1d2c', deep = bots ? '#0b2b33' : '#651120', light = bots ? '#63d6c2' : '#f0c9a0', gold = bots ? '#f2c063' : '#f3dca6'
  c.save()
  c.fillStyle = bots ? '#e9f3ec' : '#fffaf0'; c.fillRect(0, 0, w, h)
  plate(c, 12, 12, w - 24, h - 24, 12, base)
  c.save(); c.beginPath(); c.roundRect(12, 12, w - 24, h - 24, 12); c.clip()
  // A lattice, with something small in every second opening.
  for (let j = -1; j < 18; j++) for (let i = -1; i < 13; i++) {
    const x = 128 + (i - 6) * 22 + (j % 2 ? 11 : 0), y = 178 + (j - 8) * 20
    shape(c, [[x, y - 17], [x + 9.4, y], [x, y + 17], [x - 9.4, y]], deep)
    if (bots) disc(c, x, y, 2.6, light); else pip(c, SUITS[(i + j + 40) % 4]!, x, y, 9, '#b8404a')
  }
  c.restore()
  plate(c, 22, 22, w - 44, h - 44, 8, null, gold, 3)
  // The medal in the middle reads the same from either end.
  disc(c, 128, 178, 66, deep, gold, 4); disc(c, 128, 178, 56, base, light, 2)
  twice(c, () => {
    c.save(); c.beginPath(); c.rect(0, 0, w, h / 2); c.clip()
    if (bots) {
      line(c, [[128, 150], [128, 136]], gold, 4); disc(c, 128, 133, 5.4, light)
      plate(c, 96, 148, 64, 60, 18, light, deep, 3); plate(c, 103, 158, 50, 40, 12, deep)
      for (const s of [-1, 1]) pip(c, '♥', 128 + s * 12, 170, 15, '#ff8f78')
    } else {
      for (let i = 0; i < 9; i++) { const a = Math.PI + (i + 0.5) / 9 * Math.PI; line(c, [[128 + Math.cos(a) * 20, 178 + Math.sin(a) * 20], [128 + Math.cos(a) * (i % 2 ? 44 : 50), 178 + Math.sin(a) * (i % 2 ? 44 : 50)]], i % 2 ? light : gold, i % 2 ? 3 : 5) }
      disc(c, 128, 178, 15, gold, deep, 3)
    }
    c.restore()
  })
  if (bots) line(c, [[104, 178], [152, 178]], light, 2)
  c.restore()
}

/** What the cards lie on beside the page's own picture. */
function paintFelt(c: C, bots: boolean) {
  const { w, h } = FACE, g = c.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, h * 0.62)
  g.addColorStop(0, bots ? '#3b3160' : '#2c6b4f'); g.addColorStop(1, bots ? '#221a3d' : '#17402f'); c.fillStyle = g; c.fillRect(0, 0, w, h)
  plate(c, 3, 3, w - 6, h - 6, 15, null, '#7a4a26', 8); plate(c, 13, 13, w - 26, h - 26, 9, null, bots ? '#8f7bd0' : '#d9b86a', 1.6)
}

// ----- all of a deck on one sheet -----
export type Sheet = { across: number; down: number; width: number; height: number; /** Which opening a card has; the back and the felt have the last two. */ cell: ReadonlyMap<Card, number>; back: number; felt: number }
/** Small enough for a Quest 2 whatever is in the deck: more cards, smaller ones. */
export function planSheet(deck: Deck): Sheet {
  const cards = [...new Set(deck.cards)], many = cards.length + 2, high = (across: number) => Math.round(Math.floor(2048 / across) * FACE.h / FACE.w)
  let across = 8
  while (Math.ceil(many / across) * high(across) > 2600) across++
  const down = Math.ceil(many / across)
  return { across, down, width: Math.floor(2048 / across) * across, height: high(across) * down, cell: new Map(cards.map((card, i) => [card, i])), back: many - 2, felt: many - 1 }
}
export function paintSheet(deck: Deck, { across, down, cell, back, felt }: Sheet, c: CanvasRenderingContext2D) {
  const wide = c.canvas.width / across, high = c.canvas.height / down
  const at = (i: number, paint: () => void) => { c.save(); c.translate(i % across * wide, Math.floor(i / across) * high); c.beginPath(); c.rect(0, 0, wide, high); c.clip(); c.scale(wide / FACE.w, high / FACE.h); paint(); c.restore() }
  for (const [card, i] of cell) at(i, () => paintFace(c, card))
  // A mixed deck has the robots' back on every card, or the backs would give the cards away.
  const bots = deck.cards.some(card => card.theme === 'robots')
  at(back, () => paintBack(c, bots)); at(felt, () => paintFelt(c, bots))
}
/** The toy on its own card of the tablet: the back of a deck, and three cards of it in front. */
export function deckPicture(c: C, x: number, y: number, high: number) {
  const k = high / FACE.h, one = (dx: number, turn: number, paint: () => void) => { c.save(); c.translate(x + dx * high, y); c.rotate(turn); c.scale(k, k); c.translate(-FACE.w / 2, -FACE.h / 2); c.shadowColor = 'rgba(8, 4, 16, 0.55)'; c.shadowBlur = 12; plate(c, 0, 0, FACE.w, FACE.h, 17, '#111'); c.shadowBlur = 0; c.beginPath(); c.roundRect(0, 0, FACE.w, FACE.h, 17); c.clip(); paint(); c.restore() }
  const card = (rank: string, suit: string, theme?: 'robots'): Card => ({ id: rank + suit, label: rank, rank, suit, red: suit === '♥' || suit === '♦', theme })
  one(-0.78, -0.3, () => paintBack(c, false)); one(-0.26, -0.1, () => paintFace(c, card('A', '♠'))); one(0.26, 0.08, () => paintFace(c, card('Q', '♥'))); one(0.78, 0.28, () => paintFace(c, card('K', '♦', 'robots')))
}
const small = new WeakMap<Card, HTMLCanvasElement>()
/** One card for the tablet, painted when it is first shown. */
export function cardPicture(card: Card): HTMLCanvasElement {
  let canvas = small.get(card)
  if (!canvas) {
    canvas = document.createElement('canvas'); canvas.width = FACE.w / 2; canvas.height = FACE.h / 2
    const c = canvas.getContext('2d')
    if (c) { c.scale(0.5, 0.5); paintFace(c, card) }
    small.set(card, canvas)
  }
  return canvas
}
