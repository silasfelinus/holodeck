// What is painted on a rubber duck: eight coats for its body and eight faces for its
// head, on one sheet, so that hundreds of different ducks are one mesh, one picture and
// one draw. Large eyes and thick brows, as in the cartoons this
// game is drawn after: a mood has to be read across a bathtub.
import type { HuntItem, SkinPart } from '../../../packages/finders-keepers/contract.ts'

/** Pixels a side, and cells a side. */
export const SKINS = { size: 1024, across: 4 } as const
type Ctx = CanvasRenderingContext2D
const INK = '#1c1026', WHITE = '#fffaf0', CREAM = '#fff1cf', RED = '#e0453a', CELL = SKINS.size / SKINS.across, M = CELL / 2

type Eye = { x: number; y?: number; wide?: number; tall?: number; /** Where it looks, and how large the pupil is. */ look?: [number, number, number]; /** How far down the lid is at its inner and outer end, 0 to 1. */ lid?: [number, number] }
function eye(c: Ctx, { x, y = 92, wide = 31, tall = 45, look = [0, 6, 15], lid }: Eye) {
  const side = Math.sign(x - M)
  c.save(); c.beginPath(); c.ellipse(x, y, wide, tall, side * 0.06, 0, 7); c.save(); c.clip()
  c.fillStyle = WHITE; c.fillRect(x - 60, y - 70, 120, 140)
  c.fillStyle = INK; c.beginPath(); c.ellipse(x + look[0], y + look[1], look[2], look[2] * 1.3, 0, 0, 7); c.fill()
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x + look[0] - look[2] * 0.36, y + look[1] - look[2] * 0.5, look[2] * 0.34, 0, 7); c.fill()
  if (lid) {
    // A lid is the duck's own colour: nothing is painted there but its edge.
    const inner = y - tall + tall * 2 * lid[0], outer = y - tall + tall * 2 * lid[1], a = x - side * 60, b = x + side * 60
    c.beginPath(); c.moveTo(a, y - 80); c.lineTo(a, inner); c.lineTo(b, outer); c.lineTo(b, y - 80); c.closePath(); c.globalCompositeOperation = 'destination-out'; c.fill(); c.globalCompositeOperation = 'source-over'
    c.strokeStyle = INK; c.lineWidth = 11; c.beginPath(); c.moveTo(a, inner); c.lineTo(b, outer); c.stroke()
  }
  c.restore(); c.strokeStyle = INK; c.lineWidth = 8; c.stroke(); c.restore()
}
/** A brow from its inner to its outer end, thickest in the middle. */
function brow(c: Ctx, side: 1 | -1, inner: [number, number], outer: [number, number], bend: number, thick = 15) {
  const a = M + side * inner[0], b = M + side * outer[0], m = (a + b) / 2, y = (inner[1] + outer[1]) / 2
  c.fillStyle = INK; c.beginPath(); c.moveTo(a, inner[1]); c.quadraticCurveTo(m, y - bend, b, outer[1]); c.quadraticCurveTo(m, y - bend + thick * 1.7, a, inner[1] + thick * 0.5); c.closePath(); c.fill()
}
const cheeks = (c: Ctx, color = 'rgba(255,96,96,.5)') => { c.fillStyle = color; for (const k of [-1, 1]) { c.beginPath(); c.ellipse(M + k * 82, 156, 18, 13, 0, 0, 7); c.fill() } }
function heart(c: Ctx, x: number, y: number, r: number) { c.beginPath(); c.moveTo(x, y + r * 1.05); c.bezierCurveTo(x - r * 1.9, y - r * 0.2, x - r * 0.9, y - r * 1.5, x, y - r * 0.5); c.bezierCurveTo(x + r * 0.9, y - r * 1.5, x + r * 1.9, y - r * 0.2, x, y + r * 1.05); c.closePath() }
const BOTH = [-1, 1] as const
const FACES: readonly ((c: Ctx) => void)[] = [
  // Cheerful, and ordinary.
  c => { for (const k of BOTH) { eye(c, { x: M + k * 36 }); brow(c, k, [22, 34], [66, 40], 12, 10) } cheeks(c) },
  // Furious.
  c => { for (const k of BOTH) { eye(c, { x: M + k * 38, y: 96, look: [-k * 8, 8, 10], lid: [0.5, 0.12] }); brow(c, k, [4, 78], [84, 28], 4, 24) } c.strokeStyle = RED; c.lineWidth = 7; c.lineCap = 'round'; for (const [a, b] of [[196, 26], [214, 38]] as const) { c.beginPath(); c.moveTo(a, b); c.lineTo(a - 10, b + 20); c.stroke() } },
  // Sleepy.
  c => { for (const k of BOTH) { eye(c, { x: M + k * 37, y: 98, tall: 40, look: [0, 24, 13], lid: [0.64, 0.7] }); brow(c, k, [18, 52], [70, 62], 5, 8); c.strokeStyle = INK; c.lineWidth = 4; for (const d of [10, 19]) { c.beginPath(); c.arc(M + k * 37, 122, 24 + d, 0.9, 2.2); c.stroke() } } },
  // Alarmed.
  c => { for (const k of BOTH) { eye(c, { x: M + k * 39, y: 90, wide: 37, tall: 53, look: [0, 0, 7] }); brow(c, k, [24, 10], [62, 20], 14, 9) } },
  // Smug.
  c => { eye(c, { x: M - 37, y: 98, look: [14, 4, 14], lid: [0.5, 0.42] }); eye(c, { x: M + 37, y: 98, look: [14, 4, 14], lid: [0.42, 0.34] }); brow(c, -1, [16, 62], [72, 56], 2, 14); brow(c, 1, [16, 40], [74, 22], 22, 14); cheeks(c, 'rgba(255,120,90,.35)') },
  // Weeping.
  c => {
    for (const k of BOTH) {
      c.fillStyle = '#8fdcf5'; c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.moveTo(M + k * 26, 128); c.lineTo(M + k * 52, 128); c.quadraticCurveTo(M + k * 74, 190, M + k * 66, 236); c.quadraticCurveTo(M + k * 50, 250, M + k * 40, 226); c.quadraticCurveTo(M + k * 50, 176, M + k * 26, 128); c.closePath(); c.fill(); c.stroke()
      eye(c, { x: M + k * 37, look: [0, 2, 21] }); c.fillStyle = '#8fdcf5'; c.beginPath(); c.ellipse(M + k * 37, 128, 20, 7, 0, 0, 7); c.fill(); brow(c, k, [14, 22], [74, 58], 4, 13)
    }
  },
  // Lovestruck.
  c => { for (const k of BOTH) { c.fillStyle = '#ff3f6e'; c.strokeStyle = INK; c.lineWidth = 8; heart(c, M + k * 41, 94, 34); c.fill(); c.stroke(); c.fillStyle = '#ffd3dd'; c.beginPath(); c.ellipse(M + k * 41 - 15, 76, 8, 6, -0.6, 0, 7); c.fill(); brow(c, k, [24, 32], [70, 38], 14, 9) } cheeks(c, 'rgba(255,70,120,.6)') },
  // Dizzy.
  c => { for (const k of BOTH) { const x = M + k * 39, y = 92, r = k > 0 ? 42 : 34; c.fillStyle = WHITE; c.strokeStyle = INK; c.lineWidth = 8; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); c.lineWidth = 6; c.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 5, d = (r - 8) * i / 60; c.lineTo(x + Math.cos(a * k) * d, y + Math.sin(a * k) * d) } c.stroke() } brow(c, -1, [16, 36], [66, 54], 10, 11); brow(c, 1, [22, 34], [72, 20], 10, 11) },
]

/** The front of the duck is to the right, its back at the top. */
const wing = (c: Ctx) => { c.beginPath(); c.moveTo(150, 104); c.bezierCurveTo(166, 150, 130, 178, 84, 166); c.quadraticCurveTo(60, 158, 40, 122); c.quadraticCurveTo(66, 134, 78, 126); c.quadraticCurveTo(60, 114, 58, 94); c.quadraticCurveTo(84, 110, 100, 104); c.quadraticCurveTo(126, 88, 150, 104); c.closePath() }
const outlined = (c: Ctx, fill: string, line = 6) => { c.lineWidth = line; c.strokeStyle = INK; c.fillStyle = fill; c.fill(); c.stroke() }
const star = (c: Ctx, x: number, y: number, r: number, turn: number) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = turn + i * Math.PI / 5, d = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d) } c.closePath() }
const SPOTS = [[40, 74, 21], [96, 58, 23], [158, 60, 21], [214, 88, 22], [186, 128, 19], [228, 146, 17], [28, 142, 19], [196, 186, 21], [126, 208, 21], [62, 200, 19]] as const
const COATS: readonly ((c: Ctx) => void)[] = [
  () => {},
  c => { for (const [x, y, r] of SPOTS) { c.beginPath(); c.arc(x, y, r, 0, 7); outlined(c, CREAM) } },
  c => { for (let i = 0; i < 5; i++) { c.beginPath(); c.rect(20 + i * 50, -20, 24, CELL + 40); outlined(c, CREAM) } },
  c => { const s = 32; for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? CREAM : '#33203f'; c.fillRect(i * s, k * s, s + 1, s + 1) } },
  c => { for (const [i, [x, y, r]] of SPOTS.entries()) { star(c, x, y, r * 1.42, i * 0.5); outlined(c, CREAM) } },
  c => { for (const [i, [x, y, r]] of SPOTS.entries()) { c.beginPath(); for (let k = 0; k <= 60; k++) { const a = k / 60 * Math.PI * 2, d = r * (1.02 + 0.32 * Math.cos(a * 5 + i)); c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d) } c.closePath(); outlined(c, '#ff8fc0', 5); c.beginPath(); c.arc(x, y, r * 0.42, 0, 7); outlined(c, '#ffd84f', 4) } },
  () => {},
  c => { for (const y of [34, 106, 178, 250]) { const path = () => { c.beginPath(); for (let i = -1; i < 9; i++) c.lineTo(i * 34, y + (i % 2 ? 22 : -22)) }; c.lineJoin = 'miter'; path(); c.strokeStyle = INK; c.lineWidth = 34; c.stroke(); path(); c.strokeStyle = CREAM; c.lineWidth = 21; c.stroke() } },
]
export function paintSkins(c: Ctx) {
  c.clearRect(0, 0, SKINS.size, SKINS.size)
  ;[...COATS, ...FACES].forEach((paint, i) => {
    c.save(); c.translate(i % SKINS.across * CELL, Math.floor(i / SKINS.across) * CELL); c.beginPath(); c.rect(2, 2, CELL - 4, CELL - 4); c.clip(); c.lineJoin = 'round'
    paint(c)
    if (i < COATS.length) {
      // Every one has its wings, whatever it is painted with.
      if (i === 6) { c.save(); wing(c); c.clip(); for (const [k, color] of ['#e0453a', '#ff8a2a', '#ffd42e', '#4fb04a', '#3f8fe0', '#8a5cc4'].entries()) { c.fillStyle = color; c.beginPath(); c.arc(98, 214, 128 - k * 15, 0, 7); c.fill() } c.restore() }
      else if (i) { c.save(); wing(c); c.clip(); c.clearRect(0, 0, CELL, CELL); c.restore() }
      wing(c); c.strokeStyle = INK; c.lineWidth = i === 6 ? 8 : 6; c.stroke()
    }
    c.restore()
  })
}

/** Where a point of a model falls on its picture: 0 to 1 across and up, or null where nothing is laid. The shader does the same (huntShaders.ts). */
export function skinAt(item: HuntItem, part: SkinPart, [x, y, z]: readonly [number, number, number]): [number, number] | null {
  const { at, size } = item.skin![part], dx = (x - at[0]) / size[0] * 2, dy = (y - at[1]) / size[1] * 2, dz = (z - at[2]) / size[2] * 2
  return part === 'coat' ? [0.5 + dz * 0.48, 0.5 + dy * 0.48] : dz < 0.02 ? null : [0.5 - dx * 0.49, 0.5 + dy * 0.49]
}
