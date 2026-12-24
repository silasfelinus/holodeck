// The picture on Alien Midwife's gate in the hall: swing doors standing open on the ward, and
// the patient in the middle of it, waving with the arm she has spare.
type Ctx = CanvasRenderingContext2D
const INK = '#1b0e25', PEACH = '#ff9d7a', CORAL = '#ff7468', TEAL = '#2f9d97', MINT = '#a9dccb', CREAM = '#f6ecd2', PLUM = '#5b3a6e', GLOVE = '#ffd02e'

export function paintWardGate(c: Ctx, width: number, height: number, top: number, detail: string) {
  const w = width, h = height, line = (n: number) => { c.strokeStyle = INK; c.lineWidth = n; c.lineJoin = c.lineCap = 'round' }
  const oval = (color: string, x: number, y: number, rx: number, ry = rx, turn = 0, ink = 8) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2); c.fill(); if (ink) { line(ink); c.stroke() } }
  const limb = (color: string, wide: number, p: readonly [number, number][]) => { const path = () => { c.beginPath(); c.moveTo(...p[0]!); c.bezierCurveTo(...p[1]!, ...p[2]!, ...p[3]!) }; line(wide + 16); path(); c.stroke(); c.strokeStyle = color; c.lineWidth = wide; path(); c.stroke() }
  // The ward: tiles, a rail, a floor that goes away from you.
  const rail = top + (h - top) * 0.56, floor = top + (h - top) * 0.76
  c.fillStyle = CREAM; c.fillRect(0, top, w, rail - top); c.fillStyle = MINT; c.fillRect(0, rail, w, floor - rail); c.strokeStyle = '#7fbfae'; c.lineWidth = 4; for (let x = 32; x < w; x += 64) { c.beginPath(); c.moveTo(x, rail); c.lineTo(x, floor); c.stroke() } c.beginPath(); c.moveTo(0, (rail + floor) / 2); c.lineTo(w, (rail + floor) / 2); c.stroke(); c.fillStyle = '#f08a3c'; c.fillRect(0, rail - 10, w, 20)
  for (let r = 0; r < 5; r++) for (let i = -8; i < 8; i++) { const y0 = floor + (h - floor) * (r / 5) ** 1.5, y1 = floor + (h - floor) * ((r + 1) / 5) ** 1.5, s = (y: number) => 52 + (y - floor) * 0.42; c.fillStyle = (i + r) % 2 ? '#4fae9f' : '#efe6d0'; c.beginPath(); c.moveTo(w / 2 + i * s(y0), y0); c.lineTo(w / 2 + (i + 1) * s(y0), y0); c.lineTo(w / 2 + (i + 1) * s(y1), y1); c.lineTo(w / 2 + i * s(y1), y1); c.fill() }
  // Her.
  const x = w / 2, y = top + (h - top) * 0.60, R = w * 0.29
  oval(TEAL, x, y + R * 1.02, R * 1.06, R * 0.26)
  limb(PEACH, 46, [[x + R * 0.75, y - R * 0.35], [x + R * 1.55, y - R * 0.2], [x + R * 1.6, y - R * 1.1], [x + R * 1.18, y - R * 1.5]]); limb(PEACH, 44, [[x - R * 0.75, y - R * 0.3], [x - R * 1.4, y], [x - R * 1.25, y + R * 0.7], [x - R * 0.72, y + R * 0.62]])
  for (const a of [-0.9, -0.35, 0.2, 0.75]) oval(CORAL, x + R * 1.18 + Math.sin(a) * 46, y - R * 1.56 - Math.cos(a) * 46, 15, 27, a, 6); oval(PEACH, x + R * 1.18, y - R * 1.52, 36, 32)
  const flesh = c.createRadialGradient(x - R * 0.3, y - R * 0.4, R * 0.1, x, y, R * 1.15); flesh.addColorStop(0, '#ffd9b0'); flesh.addColorStop(0.45, PEACH); flesh.addColorStop(1, '#c85a7a')
  c.fillStyle = flesh; c.beginPath(); c.ellipse(x, y, R * 1.02, R, 0, 0, Math.PI * 2); c.fill(); line(10); c.stroke()
  for (const [s, k] of [[-1, 0.44], [0, 0.62], [1, 0.44]] as const) limb(PEACH, 26, [[x + s * 60, y - R * 1.35], [x + s * 70, y - R * 1.6], [x + s * 100, y - R * 1.6], [x + s * 118, y - R * (1.35 + k)]])
  oval(PEACH, x, y - R * 1.16, R * 0.62, R * 0.42); for (const [s, k, tone] of [[-1, 0.44, '#2fb8a8'], [0, 0.62, '#f0a020'], [1, 0.44, '#2fb8a8']] as const) { const ex = x + s * 118, ey = y - R * (1.35 + k); oval('#ffffff', ex, ey, 46); oval(tone, ex + 4, ey + 10, 25, 25, 0, 5); oval(INK, ex + 4, ey + 12, 12, 12, 0, 0); oval('#ffffff', ex - 6, ey, 7, 7, 0, 0); c.save(); c.beginPath(); c.rect(ex - 60, ey - 60, 120, 40); c.clip(); oval('#e2708a', ex, ey, 46); c.restore() }
  c.fillStyle = '#4a1030'; c.beginPath(); c.moveTo(x - 74, y - R * 1.14); c.quadraticCurveTo(x, y - R * 1.02, x + 74, y - R * 1.14); c.quadraticCurveTo(x, y - R * 0.72, x - 74, y - R * 1.14); c.fill(); c.strokeStyle = '#d23a6a'; c.lineWidth = 20; c.stroke()
  // Where the work is, and somebody in it who could not wait.
  oval('#7a1f4a', x, y + R * 0.12, R * 0.42); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; oval('#3fd0a0', x + Math.cos(a) * R * 0.49, y + R * 0.12 + Math.sin(a) * R * 0.49, 34, 22, a) }
  oval('#ff8fc0', x, y + R * 0.20, 52, 46); for (const s of [-1, 1]) { limb('#ff8fc0', 9, [[x + s * 20, y + R * 0.05], [x + s * 26, y - R * 0.05], [x + s * 34, y - R * 0.05], [x + s * 36, y - R * 0.09]]); oval('#ffffff', x + s * 21, y + R * 0.17, 19, 21, 0, 6); oval(INK, x + s * 19, y + R * 0.19, 8, 9, 0, 0) } c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.arc(x, y + R * 0.27, 14, 0.2, Math.PI - 0.2); c.stroke()
  // The doors, and the one glove that is yours.
  for (const s of [-1, 1]) { const at = s < 0 ? 0 : w, edge = at - s * w * 0.105; c.fillStyle = '#54beb4'; c.beginPath(); c.moveTo(at, top); c.lineTo(edge, top + 46); c.lineTo(edge, h - 60); c.lineTo(at, h); c.fill(); line(9); c.stroke(); oval('#8fd8e8', at - s * w * 0.052, top + (h - top) * 0.30, 17, 62); c.fillStyle = '#d9a441'; c.fillRect(at - s * w * 0.052 - 12, top + (h - top) * 0.52, 24, 120); c.strokeRect(at - s * w * 0.052 - 12, top + (h - top) * 0.52, 24, 120) }
  limb('#dff4ec', 70, [[w * 0.86, h + 40], [w * 0.80, h - 80], [w * 0.74, h - 90], [w * 0.70, h - 170]]); for (let i = 0; i < 6; i++) { const a = -1.0 + i * 0.36; oval(i % 2 ? '#ffc21a' : GLOVE, w * 0.685 + Math.sin(a) * 52, h - 212 - Math.cos(a) * 54, 13, 30, a, 6) } oval(GLOVE, w * 0.69, h - 200, 44, 40); oval('#e2355a', w * 0.705, h - 158, 44, 15, -0.2)
  // The name over it.
  c.fillStyle = PLUM; c.fillRect(0, 0, w, top); c.fillStyle = '#ffe06a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 104px "Cooper Black", "Arial Rounded MT Bold", ui-rounded, "Trebuchet MS", sans-serif'; line(14); c.strokeText('Alien Midwife', w / 2, top * 0.42, w - 70); c.fillText('Alien Midwife', w / 2, top * 0.42, w - 70); c.fillStyle = '#ffffff'; c.font = '44px sans-serif'; c.fillText(detail, w / 2, top * 0.80, w - 44)
}
