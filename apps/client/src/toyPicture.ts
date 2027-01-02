// A picture of an item for its card on the tablet, painted from the item's own shape
// (Conductor resonance-worlds/t-031): far faces first, in the three steps of the toys'
// own paint, with a pen line round it. Painted once, when its card is first shown; a
// picture of Kind Robots' own, where there is one, goes before it.
import { PICTURED, shape } from '../../../packages/toys/shapes.ts'
import { ITEMS } from '../../../packages/toys/items.ts'
import type { ItemId } from '../../../packages/toys/items.ts'
import { deckPicture } from './cardArt.ts'

const WIDE = 348, HIGH = 150, TURN = -0.95, TILT = 0.42
const painted = new Map<ItemId, HTMLCanvasElement | null>()
export function itemPicture(id: ItemId): HTMLCanvasElement | null {
  const kept = painted.get(id)
  if (kept !== undefined) return kept
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), parts = PICTURED[id]
  painted.set(id, null)
  if (!c || (!parts && id !== 'deck')) return null
  canvas.width = WIDE; canvas.height = HIGH
  if (!parts) {
    const ground = c.createRadialGradient(WIDE * 0.5, HIGH * 0.42, 10, WIDE * 0.5, HIGH * 0.5, WIDE * 0.62); ground.addColorStop(0, ITEMS[id].color); ground.addColorStop(1, '#1b1130'); c.fillStyle = ground; c.fillRect(0, 0, WIDE, HIGH)
    deckPicture(c, WIDE / 2, HIGH * 0.42, HIGH * 0.76); painted.set(id, canvas)
    return canvas
  }
  const [cy, sy, cx, sx] = [Math.cos(TURN), Math.sin(TURN), Math.cos(TILT), Math.sin(TILT)], turn = (x: number, y: number, z: number) => { const u = x * cy + z * sy, w = -x * sy + z * cy; return [u, y * cx + w * sx, w * cx - y * sx] as const }
  const faces: { p: number[]; deep: number; ink: string }[] = []
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity
  for (const { shape: name, at = [0, 0, 0], size = 1 } of parts) {
    const { positions: P, normals: N, colors: C, indices: I } = shape(name)
    for (let i = 0; i < I.length; i += 3) {
      const three = [I[i]!, I[i + 1]!, I[i + 2]!], n = three.reduce((sum, k) => { const m = turn(N[k * 3]!, N[k * 3 + 1]!, N[k * 3 + 2]!); return [sum[0]! + m[0] / 3, sum[1]! + m[1] / 3, sum[2]! + m[2] / 3] }, [0, 0, 0])
      // Turned away: nobody sees it.
      if (n[2]! > 0.15) continue
      const at3 = three.map(k => turn(P[k * 3]! * size + at[0], P[k * 3 + 1]! * size + at[1], P[k * 3 + 2]! * size + at[2])), k = three[0]! * 4, glows = C[k + 3]! > 0.75, lit = n[0]! * -0.35 + n[1]! * 0.75 - n[2]! * 0.55, shade = glows ? 1.08 : lit > 0.62 ? 1.06 : lit > 0.05 ? 0.84 : 0.58
      for (const [x, y] of at3) { left = Math.min(left, x); right = Math.max(right, x); low = Math.min(low, y); high = Math.max(high, y) }
      faces.push({ p: at3.flatMap(([x, y]) => [x, y]), deep: at3[0]![2] + at3[1]![2] + at3[2]![2], ink: `rgb(${[0, 1, 2].map(j => Math.min(255, Math.round(C[k + j]! * shade * 255))).join()})` })
    }
  }
  const ground = c.createRadialGradient(WIDE * 0.5, HIGH * 0.42, 10, WIDE * 0.5, HIGH * 0.5, WIDE * 0.62); ground.addColorStop(0, ITEMS[id].color); ground.addColorStop(1, '#1b1130'); c.fillStyle = ground; c.fillRect(0, 0, WIDE, HIGH)
  // Above the name, which has the foot of the card.
  const big = Math.min((WIDE - 40) / (right - left), (HIGH - 54) / (high - low)), ox = WIDE / 2 - (left + right) / 2 * big, oy = (HIGH - 50) / 2 + (low + high) / 2 * big, path = ({ p }: (typeof faces)[number]) => { c.beginPath(); c.moveTo(ox + p[0]! * big, oy - p[1]! * big); c.lineTo(ox + p[2]! * big, oy - p[3]! * big); c.lineTo(ox + p[4]! * big, oy - p[5]! * big); c.closePath() }
  c.lineJoin = 'round'; c.strokeStyle = '#140a1e'; c.lineWidth = 7
  for (const face of faces) { path(face); c.stroke() }
  faces.sort((a, b) => b.deep - a.deep); c.lineWidth = 1
  for (const face of faces) { path(face); c.fillStyle = c.strokeStyle = face.ink; c.fill(); c.stroke() }
  painted.set(id, canvas)
  return canvas
}
