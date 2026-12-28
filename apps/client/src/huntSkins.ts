// What is painted on things that differ in it. A rubber duck: eight coats for its body and eight faces for its
// head, on one sheet, so that hundreds of different ducks are one mesh, one picture and
// one draw. Large eyes and thick brows, as in the cartoons this
// game is drawn after: a mood has to be read across a bathtub. Other kinds have a sheet of their own.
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
// ---- The curio shop's: porcelain cats, laid on from the front, and dolls.

const line = (c: Ctx, color: string, wide: number, points: readonly (readonly [number, number])[]) => { c.strokeStyle = color; c.lineWidth = wide; c.beginPath(); for (const [x, y] of points) c.lineTo(x, y); c.stroke() }
const arc = (c: Ctx, x: number, y: number, r: number, from: number, to: number, wide: number, color = INK) => { c.strokeStyle = color; c.lineWidth = wide; c.beginPath(); c.arc(x, y, r, from, to); c.stroke() }
/** A cat's eye: almond, with a slit in it. `slit`: how wide, and which way it looks. */
function slit(c: Ctx, k: 1 | -1, y: number, tall: number, iris: string, look: [number, number] = [0, 0], wide = 7, lid = 0) {
  const x = M + k * 44, shape = () => { c.beginPath(); c.moveTo(x - 36, y + k * 3); c.quadraticCurveTo(x, y - tall, x + 36, y - k * 3); c.quadraticCurveTo(x, y + tall * 0.9, x - 36, y + k * 3); c.closePath() }
  c.save(); shape(); c.fillStyle = iris; c.fill(); c.clip(); c.fillStyle = INK; c.beginPath(); c.ellipse(x + look[0], y + look[1], wide, tall * 0.62, 0, 0, 7); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x + look[0] - 9, y + look[1] - 9, 5, 0, 7); c.fill()
  if (lid) { c.globalCompositeOperation = 'destination-out'; c.fillRect(x - 60, y - tall - 20, 120, tall + 20 - tall * (1 - lid) * 0.5); c.globalCompositeOperation = 'source-over'; line(c, INK, 9, [[x - 40, y - tall * (1 - lid) * 0.5], [x + 40, y - tall * (1 - lid) * 0.5]]) }
  c.restore(); shape(); c.strokeStyle = INK; c.lineWidth = 8; c.stroke()
}
/** Nose, whiskers, and a mouth that says it. */
function muzzle(c: Ctx, mouth: 'down' | 'flat' | 'up' | 'open' | 'teeth') {
  for (const k of BOTH) for (const [a, b] of [[158, 150], [170, 174], [181, 198]] as const) line(c, INK, 4, [[M + k * 34, a], [M + k * 92, b]])
  c.fillStyle = '#ef7f9b'; c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.moveTo(M - 14, 142); c.lineTo(M + 14, 142); c.lineTo(M, 157); c.closePath(); c.fill(); c.stroke()
  if (mouth === 'open') { c.fillStyle = '#5a1f36'; c.beginPath(); c.ellipse(M, 188, 17, 24, 0, 0, 7); c.fill(); c.lineWidth = 7; c.stroke(); return }
  line(c, INK, 7, [[M, 158], [M, 169]])
  if (mouth === 'down') { arc(c, M, 197, 27, Math.PI * 1.15, Math.PI * 1.85, 8); return }
  if (mouth === 'flat') { line(c, INK, 8, [[M - 26, 176], [M + 26, 176]]); return }
  for (const k of BOTH) arc(c, M + k * 15, 168, 15, 0.1, Math.PI - 0.1, 8)
  if (mouth === 'teeth') { c.fillStyle = WHITE; for (const k of BOTH) { c.beginPath(); c.moveTo(M + k * 10, 180); c.lineTo(M + k * 22, 180); c.lineTo(M + k * 16, 198); c.closePath(); c.fill(); c.lineWidth = 5; c.stroke() } }
}
const CAT_FACES: readonly ((c: Ctx) => void)[] = [
  // Disapproving, as they come.
  c => { for (const k of BOTH) { slit(c, k, 104, 38, '#f4d35e', [0, 6], 7, 0.42); brow(c, k, [16, 76], [78, 62], 0, 13) } muzzle(c, 'down') },
  // Appalled.
  c => { for (const k of BOTH) { eye(c, { x: M + k * 44, y: 98, wide: 36, tall: 42, look: [0, 0, 7] }); brow(c, k, [26, 30], [70, 40], 16, 11) } muzzle(c, 'open') },
  // Smug.
  c => { for (const k of BOTH) { slit(c, k, 106, 36, '#8fd06a', [12, 2], 8, 0.5) } brow(c, -1, [18, 74], [78, 66], 4, 12); brow(c, 1, [18, 58], [80, 36], 18, 12); muzzle(c, 'up'); cheeks(c, 'rgba(255,120,90,.4)') },
  // Asleep, or saying so.
  c => { for (const k of BOTH) { arc(c, M + k * 44, 92, 30, 0.35, Math.PI - 0.35, 11); for (const a of [0.7, 1.57, 2.44]) line(c, INK, 5, [[M + k * 44 + Math.cos(a) * 32, 92 + Math.sin(a) * 32], [M + k * 44 + Math.cos(a) * 43, 92 + Math.sin(a) * 43]]) } muzzle(c, 'flat') },
  // Winking.
  c => { slit(c, -1, 100, 44, '#7fc7e6', [4, 0], 9); brow(c, -1, [20, 44], [76, 46], 14, 11); line(c, INK, 12, [[M + 16, 90], [M + 68, 106], [M + 16, 120]]); muzzle(c, 'up') },
  // Furious.
  c => { for (const k of BOTH) { slit(c, k, 106, 36, '#ff7a4a', [-k * 8, 4], 5, 0.3); brow(c, k, [4, 86], [90, 40], 2, 25) } muzzle(c, 'teeth') },
  // Cross-eyed.
  c => { eye(c, { x: M - 42, y: 100, wide: 35, tall: 40, look: [19, 12, 12] }); eye(c, { x: M + 42, y: 98, wide: 35, tall: 40, look: [-20, 14, 12] }); brow(c, -1, [22, 42], [70, 52], 12, 10); brow(c, 1, [22, 48], [74, 38], 10, 10); muzzle(c, 'flat') },
  // Heartbroken.
  c => { for (const k of BOTH) { eye(c, { x: M + k * 43, y: 100, wide: 33, tall: 40, look: [0, 4, 20] }); brow(c, k, [12, 34], [78, 72], 2, 13); c.fillStyle = '#8fdcf5'; c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.moveTo(M + k * 58, 132); c.quadraticCurveTo(M + k * 82, 176, M + k * 62, 186); c.quadraticCurveTo(M + k * 42, 180, M + k * 58, 132); c.closePath(); c.fill(); c.stroke() } muzzle(c, 'down') },
]
const none = () => {}
const rose = (c: Ctx, x: number, y: number, r: number, color: string) => { for (const a of [0.6, 2.7, 4.6]) { c.fillStyle = '#5f9e5a'; c.beginPath(); c.ellipse(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, r * 0.6, r * 0.32, a, 0, 7); outlined(c, '#5f9e5a', 4) } c.beginPath(); c.arc(x, y, r, 0, 7); outlined(c, color, 5); arc(c, x, y, r * 0.55, 0.4, 4.6, 4); arc(c, x + 1, y, r * 0.22, 2, 6.6, 4) }
const CAT_COATS: readonly ((c: Ctx) => void)[] = [
  none,
  c => { for (const [x, y, r] of SPOTS) { c.beginPath(); c.arc(x, y, r * 0.9, 0, 7); outlined(c, '#4a2a66') } },
  c => { for (const [i, y] of [18, 66, 114, 162, 210].entries()) { c.beginPath(); c.moveTo(-10, y + (i % 2) * 8); c.quadraticCurveTo(M, y + 52, 266, y + (i % 2) * 8); c.lineTo(266, y + 22); c.quadraticCurveTo(M, y + 74, -10, y + 22); c.closePath(); outlined(c, '#8a4a2c') } },
  c => { for (const [x, y, r, color] of [[66, 70, 25, '#e0453a'], [186, 84, 24, '#ff8fb0'], [122, 142, 28, '#e0453a'], [52, 178, 22, '#ff8fb0'], [204, 184, 25, '#e0453a'], [128, 222, 18, '#ffd84f'], [128, 44, 16, '#ffd84f']] as const) rose(c, x, y, r, color) },
  // Broken once, and put together again with gold.
  c => { const cracks: readonly (readonly (readonly [number, number])[])[] = [[[30, 0], [74, 62], [58, 104], [118, 150], [104, 206], [132, 256]], [[256, 44], [190, 78], [204, 124], [118, 150]], [[0, 172], [46, 158], [104, 206]], [[204, 124], [256, 162]], [[190, 78], [160, 30], [172, 0]]]; for (const wide of [17, 9]) for (const path of cracks) line(c, wide > 10 ? INK : '#ffd042', wide, path) },
  none, none, none,
]
const SKIN = '#ffe2cc'
/** A doll's face is china all over, whatever she is wearing; `paint` is what somebody put on it. */
const china = (paint: (c: Ctx) => void, blush = true) => (c: Ctx) => { c.fillStyle = SKIN; c.fillRect(0, 0, CELL, CELL); if (blush) { c.fillStyle = 'rgba(255,92,92,.55)'; for (const k of BOTH) { c.beginPath(); c.arc(M + k * 66, 164, 20, 0, 7); c.fill() } } paint(c) }
/** Round, and open. Painted lashes, which is worse. */
const stare = (c: Ctx, k: 1 | -1, iris: string, look: [number, number] = [0, 0], r = 33) => { const x = M + k * 43, y = 118; c.beginPath(); c.arc(x, y, r, 0, 7); outlined(c, WHITE, 8); c.beginPath(); c.arc(x + look[0], y + look[1], r * 0.62, 0, 7); outlined(c, iris, 4); c.fillStyle = INK; c.beginPath(); c.arc(x + look[0], y + look[1], r * 0.32, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + look[0] - 7, y + look[1] - 9, 5, 0, 7); c.fill(); for (const a of [-2.3, -1.57, -0.84]) line(c, INK, 6, [[x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(a) * (r + 14), y + Math.sin(a) * (r + 14)]]) }
const lips = (c: Ctx, up = 1) => { c.beginPath(); c.moveTo(M - 22, 184); c.quadraticCurveTo(M, 184 + up * 26, M + 22, 184); c.quadraticCurveTo(M + 10, 184 - 6, M, 184); c.quadraticCurveTo(M - 10, 184 - 6, M - 22, 184); c.closePath(); outlined(c, '#e0453a', 5) }
const DOLL_FACES: readonly ((c: Ctx) => void)[] = [
  china(c => { for (const k of BOTH) stare(c, k, '#4f86cf'); lips(c) }),
  // Buttons, sewn on.
  china(c => { for (const k of BOTH) { const x = M + k * 43, y = 118; c.beginPath(); c.arc(x, y, 36, 0, 7); outlined(c, k > 0 ? '#3a2a4a' : '#8a4a2c', 8); arc(c, x, y, 26, 0, 7, 4, 'rgba(255,255,255,.4)'); c.fillStyle = WHITE; for (const [a, b] of [[-8, -8], [8, -8], [-8, 8], [8, 8]] as const) { c.beginPath(); c.arc(x + a, y + b, 5, 0, 7); c.fill() } line(c, '#e0453a', 5, [[x - 8, y - 8], [x + 8, y + 8]]); line(c, '#e0453a', 5, [[x + 8, y - 8], [x - 8, y + 8]]) } lips(c) }),
  china(none, false),
  // The stairs.
  china(c => { stare(c, -1, '#5f9e5a'); c.beginPath(); c.moveTo(150, 92); c.lineTo(196, 78); c.lineTo(214, 118); c.lineTo(188, 146); c.lineTo(152, 134); c.closePath(); outlined(c, '#1c1026', 6); for (const path of [[[150, 92], [128, 58], [142, 30], [120, 0]], [[214, 118], [256, 130]], [[188, 146], [200, 190], [180, 222], [196, 256]], [[152, 134], [128, 152], [132, 170]]] as const) line(c, INK, 6, path); lips(c) }),
  china(c => { for (const k of BOTH) { c.fillStyle = 'rgba(40,24,70,.85)'; c.beginPath(); c.moveTo(M + k * 28, 146); c.lineTo(M + k * 56, 146); c.lineTo(M + k * 50, 236); c.quadraticCurveTo(M + k * 42, 250, M + k * 38, 232); c.closePath(); c.fill(); stare(c, k, '#8a5cc4', [0, -6]) } lips(c, -1) }),
  china(c => { for (const k of BOTH) { stare(c, k, '#c9502c', [-k * 8, 4]); brow(c, k, [6, 96], [88, 54], 2, 26) } line(c, INK, 9, [[M - 22, 194], [M, 184], [M + 22, 194]]) }),
  // Teeth.
  china(c => { for (const k of BOTH) stare(c, k, '#4f86cf', [0, 0], 29); c.beginPath(); c.moveTo(M - 74, 164); c.quadraticCurveTo(M, 186, M + 74, 164); c.quadraticCurveTo(M + 52, 238, M, 238); c.quadraticCurveTo(M - 52, 238, M - 74, 164); c.closePath(); outlined(c, WHITE, 8); for (const x of [-48, -30, -12, 6, 24, 42]) line(c, INK, 5, [[M + x, 172], [M + x * 0.86, 234]]); line(c, INK, 5, [[M - 62, 200], [M, 208], [M + 62, 200]]) }, false),
  // Told to keep quiet.
  china(c => { for (const k of BOTH) { stare(c, k, '#b8752e', [k * 8, -4]); brow(c, k, [18, 58], [72, 72], 6, 11) } line(c, INK, 8, [[M - 40, 190], [M + 40, 190]]); for (const x of [-32, -16, 0, 16, 32]) line(c, INK, 6, [[M + x - 4, 178], [M + x + 4, 202]]) }),
]
const SHEETS: Readonly<Record<string, readonly ((c: Ctx) => void)[]>> = { cats: [...CAT_COATS, ...CAT_FACES], dolls: [...Array.from({ length: 8 }, () => none), ...DOLL_FACES] }

/** A sheet of eight coats and eight faces by its name; the ducks' own without one. */
export function paintSkins(c: Ctx, which?: string) {
  c.clearRect(0, 0, SKINS.size, SKINS.size)
  const own = which ? SHEETS[which] : undefined
  if (own) { own.forEach((paint, i) => { c.save(); c.translate(i % SKINS.across * CELL, Math.floor(i / SKINS.across) * CELL); c.beginPath(); c.rect(2, 2, CELL - 4, CELL - 4); c.clip(); c.lineJoin = c.lineCap = 'round'; paint(c); c.restore() }); return }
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
  return part === 'coat' && !item.skin!.coat.front ? [0.5 + dz * 0.48, 0.5 + dy * 0.48] : dz < 0.02 ? null : [0.5 - dx * 0.49, 0.5 + dy * 0.49]
}
