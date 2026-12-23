// The painted people of False Front Alley, by the lowest bidder: seven of them side
// by side, with a weapon in the upper row and with the shopping in the lower. Same
// face, same coat: only what is in the hand tells. Drawn here, once, in poster paint.
import { CUTOUT, PAINTED } from '../../../packages/wasteland/gallery.ts'
import type { Painted } from '../../../packages/wasteland/gallery.ts'

type Ctx = CanvasRenderingContext2D
export const CUTOUT_SHEET = { width: 1652, height: 1024, cell: 236 }
/** Where one is on the sheet: x, y, width, height. */
export const cutoutCell = (who: Painted, crooked: boolean): [number, number, number, number] => [PAINTED.indexOf(who) * CUTOUT_SHEET.cell, crooked ? 0 : 512, CUTOUT_SHEET.cell, 512]
const INK = '#1b1214', METRE = 512 / CUTOUT.high
type Dress = { fur: string; pale: string; coat: string; shirt: string; legs: string; scarf: string }
const DRESS: Readonly<Record<Painted, Dress>> = {
  dog: { fur: '#b5733a', pale: '#e8c896', coat: '#5a6a3c', shirt: '#d8c094', legs: '#4a3a34', scarf: '#b03a24' },
  cat: { fur: '#8a8f98', pale: '#e4e0d4', coat: '#7a2342', shirt: '#e8d8b0', legs: '#33303c', scarf: '#e0a83a' },
  lizard: { fur: '#6f9a48', pale: '#cfd890', coat: '#8a5a34', shirt: '#c8b48c', legs: '#3c4650', scarf: '#d8662a' },
  crow: { fur: '#2a2c3a', pale: '#5a6078', coat: '#a5482a', shirt: '#dcc89c', legs: '#4e4438', scarf: '#3f7a80' },
  hare: { fur: '#d8c4a0', pale: '#f4e8cc', coat: '#33586a', shirt: '#e8d4a4', legs: '#5a3a2c', scarf: '#c23a2a' },
  pig: { fur: '#e0998a', pale: '#f2c0ac', coat: '#3a3440', shirt: '#e4d2a8', legs: '#6a4a34', scarf: '#5f8a3a' },
  koala: { fur: '#8f98a4', pale: '#dfe2e0', coat: '#c2662a', shirt: '#e8a83c', legs: '#6a4a34', scarf: '#e0862c' },
}

/** `c` in metres from between the feet, y up. */
function figure(c: Ctx, who: Painted, crooked: boolean) {
  const d = DRESS[who], line = 0.017
  const shape = (color: string, draw: () => void, ink = line) => { c.beginPath(); draw(); c.fillStyle = color; c.fill(); if (ink) { c.lineWidth = ink; c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round'; c.stroke() } }
  const poly = (color: string, points: readonly (readonly [number, number])[], ink = line) => shape(color, () => { points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath() }, ink)
  const oval = (color: string, x: number, y: number, w: number, h: number, turn = 0, ink = line) => shape(color, () => c.ellipse(x, y, w, h, turn, 0, 7), ink)
  const stroke = (points: readonly (readonly [number, number])[], wide = line, color = INK) => { c.beginPath(); points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.lineWidth = wide; c.strokeStyle = color; c.lineCap = 'round'; c.stroke() }
  const limb = (color: string, points: readonly (readonly [number, number])[], wide: number) => { stroke(points, wide + line * 2); stroke(points, wide, color) }
  // Behind: a tail, for whoever has one to show.
  if (who === 'dog' || who === 'cat') limb(d.fur, who === 'dog' ? [[0.1, 0.62], [0.27, 0.66], [0.33, 0.8]] : [[0.1, 0.55], [0.3, 0.5], [0.34, 0.72], [0.29, 0.82]], 0.055)
  if (who === 'lizard') limb(d.fur, [[0.08, 0.5], [0.24, 0.3], [0.31, 0.14]], 0.085)
  if (who === 'crow') for (const s of [-1, 1]) poly(d.fur, [[s * 0.14, 1.18], [s * 0.34, 1.02], [s * 0.36, 0.72], [s * 0.3, 0.8], [s * 0.28, 0.62], [s * 0.2, 0.74], [s * 0.12, 0.6]])
  // Legs, boots, and a skirt of a coat.
  const wide = who === 'pig' || who === 'koala' ? 1.22 : 1
  for (const s of [-1, 1]) { poly(d.legs, [[s * 0.03, 0.62], [s * 0.17 * wide, 0.62], [s * 0.15 * wide, 0.12], [s * 0.05, 0.12]]); poly('#3a2620', [[s * 0.035, 0.2], [s * 0.15 * wide, 0.2], [s * 0.16 * wide, 0.05], [s * 0.24 * wide, 0.03], [s * 0.24 * wide, 0], [s * 0.035, 0]]) }
  poly(d.coat, [[-0.15 * wide, 1.24], [0.15 * wide, 1.24], [0.22 * wide, 1.12], [0.2 * wide, 0.78], [0.25 * wide, 0.42], [0.09, 0.46], [0.03, 0.72], [-0.03, 0.72], [-0.09, 0.44], [-0.25 * wide, 0.4], [-0.2 * wide, 0.78], [-0.22 * wide, 1.12]])
  poly(d.shirt, [[-0.075 * wide, 1.24], [0.075 * wide, 1.24], [0.06 * wide, 0.78], [-0.06 * wide, 0.78]]); poly('#4a2e20', [[-0.2 * wide, 0.8], [0.2 * wide, 0.8], [0.2 * wide, 0.74], [-0.2 * wide, 0.74]]); poly('#d8a840', [[-0.035, 0.81], [0.035, 0.81], [0.035, 0.73], [-0.035, 0.73]])
  for (let i = 0; i < 3; i++) oval('#d8a840', 0, 1.13 - i * 0.1, 0.012, 0.012, 0, 0.008)
  // The brush was dry in places.
  for (const [x, y] of [[-0.17, 1], [-0.19, 0.6], [0.16, 0.95], [0.19, 0.62]] as const) stroke([[x * wide, y], [x * wide * 1.02, y - 0.1]], 0.008)
  // One arm down.
  limb(d.coat, [[-0.19 * wide, 1.14], [-0.3 * wide, 0.95], [-0.22 * wide, 0.8]], 0.095); oval(who === 'crow' ? d.pale : d.fur, -0.205 * wide, 0.79, 0.045, 0.045)
  head(c, who, d, { shape, poly, oval, stroke, limb })
  // The other holds something out in front, and that is what you look at.
  limb(d.coat, [[0.19 * wide, 1.14], [0.29 * wide, 0.96], [0.16, 0.9]], 0.095)
  c.save(); c.translate(0.1, 0.95)
  if (crooked) weapon(who, { poly, oval, stroke, limb }); else shopping(who, { poly, oval, stroke, limb })
  c.restore()
  oval(who === 'crow' ? d.pale : d.fur, 0.13, 0.9, 0.055, 0.05)
  for (const k of [-1, 0, 1]) stroke([[0.12 + k * 0.025, 0.93], [0.115 + k * 0.025, 0.885]], 0.009)
}
type Pens = { poly(color: string, points: readonly (readonly [number, number])[], ink?: number): void; oval(color: string, x: number, y: number, w: number, h: number, turn?: number, ink?: number): void; stroke(points: readonly (readonly [number, number])[], wide?: number, color?: string): void; limb(color: string, points: readonly (readonly [number, number])[], wide: number): void }

function head(c: Ctx, who: Painted, d: Dress, { shape, poly, oval, stroke, limb }: Pens & { shape(color: string, draw: () => void, ink?: number): void }) {
  const y = 1.46, hat = (color: string, band: string, brim: number, high = 0.16, up = 0.13) => { shape(color, () => { c.moveTo(-0.13, y + up); c.quadraticCurveTo(-0.14, y + up + high, -0.05, y + up + high * 0.92); c.quadraticCurveTo(0, y + up + high * 0.7, 0.05, y + up + high * 0.92); c.quadraticCurveTo(0.14, y + up + high, 0.13, y + up); c.closePath() }); poly(band, [[-0.13, y + up + 0.035], [0.13, y + up + 0.035], [0.13, y + up], [-0.13, y + up]]); shape(color, () => { c.moveTo(-brim, y + up + 0.045); c.quadraticCurveTo(0, y + up - 0.07, brim, y + up + 0.045); c.quadraticCurveTo(0, y + up + 0.05, -brim, y + up + 0.045) }) }
  const eyes = (up: number, apart: number, size = 0.034, white = '#fbf0d2') => { for (const s of [-1, 1]) { oval(white, s * apart, y + up, size, size * 1.15); oval(INK, s * apart + 0.006, y + up - 0.004, size * 0.42, size * 0.5, 0, 0); stroke([[s * (apart - size * 1.2), y + up + size * 0.85], [s * (apart + size * 1.3), y + up + size * 1.35]], 0.02) } }
  limb(d.fur, [[0, 1.2], [0, 1.34]], 0.11)
  if (who === 'dog') { for (const s of [-1, 1]) poly('#7d4a24', [[s * 0.1, y + 0.12], [s * 0.21, y + 0.08], [s * 0.22, y - 0.12], [s * 0.13, y - 0.05]]); oval(d.fur, 0, y, 0.145, 0.165); oval(d.pale, 0, y - 0.07, 0.085, 0.075); oval(INK, 0, y - 0.03, 0.036, 0.025); stroke([[0, y - 0.05], [0, y - 0.09], [-0.045, y - 0.115]]); stroke([[0, y - 0.09], [0.045, y - 0.115]]); eyes(0.05, 0.06); hat('#4a3426', '#b03a24', 0.25) }
  if (who === 'cat') { for (const s of [-1, 1]) poly(d.fur, [[s * 0.06, y + 0.12], [s * 0.17, y + 0.26], [s * 0.155, y + 0.05]]); oval(d.fur, 0, y, 0.16, 0.145); oval(d.pale, 0, y - 0.06, 0.07, 0.055); poly('#c8605a', [[-0.022, y - 0.025], [0.022, y - 0.025], [0, y - 0.05]]); stroke([[-0.04, y - 0.085], [0, y - 0.065], [0.04, y - 0.085]]); for (const s of [-1, 1]) for (const k of [0, 1]) stroke([[s * 0.07, y - 0.05 - k * 0.022], [s * 0.21, y - 0.03 - k * 0.05]], 0.007); eyes(0.035, 0.065, 0.036, '#e8d24a'); oval('#26222c', 0, y + 0.13, 0.11, 0.03); poly('#26222c', [[-0.075, y + 0.13], [0.075, y + 0.13], [0.07, y + 0.29], [-0.07, y + 0.29]]) }
  if (who === 'lizard') { oval(d.fur, 0, y + 0.01, 0.12, 0.16); for (const s of [-1, 1]) oval(d.fur, s * 0.085, y + 0.09, 0.055, 0.055); oval(d.pale, 0, y - 0.075, 0.105, 0.065); stroke([[-0.09, y - 0.07], [0, y - 0.095], [0.09, y - 0.07]]); for (const s of [-1, 1]) { oval('#f0c83a', s * 0.085, y + 0.09, 0.032, 0.034); poly(INK, [[s * 0.085, y + 0.12], [s * 0.085 + 0.009, y + 0.09], [s * 0.085, y + 0.06], [s * 0.085 - 0.009, y + 0.09]], 0.004); oval(INK, s * 0.02, y - 0.03, 0.008, 0.008, 0, 0) } limb('#c2342a', [[0.03, y - 0.1], [0.05, y - 0.16], [0.075, y - 0.165]], 0.014); hat('#a5835f', '#4a2e20', 0.24, 0.13, 0.15) }
  if (who === 'crow') { oval(d.fur, 0, y, 0.14, 0.155); poly(d.fur, [[-0.1, y + 0.11], [-0.13, y + 0.23], [-0.05, y + 0.15], [-0.03, y + 0.25], [0.03, y + 0.15], [0.08, y + 0.22], [0.09, y + 0.1]]); poly('#d89a34', [[-0.05, y + 0.01], [0.05, y + 0.01], [0.012, y - 0.2], [-0.012, y - 0.19]]); stroke([[0, y - 0.01], [0.002, y - 0.17]], 0.01); eyes(0.05, 0.062, 0.036, '#f4e4b0'); poly('#c2342a', [[-0.145, y + 0.13], [0.145, y + 0.13], [0.145, y + 0.095], [-0.145, y + 0.095]]) }
  if (who === 'hare') { for (const s of [-1, 1]) { poly(d.fur, [[s * 0.025, y + 0.11], [s * 0.05, y + 0.38], [s * 0.12, y + 0.36], [s * 0.115, y + 0.08]]); poly('#dc9a8a', [[s * 0.05, y + 0.14], [s * 0.066, y + 0.33], [s * 0.1, y + 0.32], [s * 0.095, y + 0.12]], 0.006) } oval(d.fur, 0, y, 0.13, 0.15); for (const s of [-1, 1]) oval(d.pale, s * 0.045, y - 0.07, 0.055, 0.045); poly('#c8605a', [[-0.02, y - 0.03], [0.02, y - 0.03], [0, y - 0.052]]); poly('#fbf0d2', [[-0.025, y - 0.1], [0.025, y - 0.1], [0.022, y - 0.155], [-0.022, y - 0.155]]); stroke([[0, y - 0.1], [0, y - 0.15]], 0.007); eyes(0.045, 0.066, 0.036) }
  if (who === 'pig') { for (const s of [-1, 1]) poly(d.fur, [[s * 0.07, y + 0.13], [s * 0.2, y + 0.2], [s * 0.17, y + 0.03]]); oval(d.fur, 0, y - 0.01, 0.17, 0.16); oval(d.pale, 0, y - 0.045, 0.075, 0.055); for (const s of [-1, 1]) oval(INK, s * 0.028, y - 0.045, 0.013, 0.02, 0, 0); stroke([[-0.07, y - 0.12], [0, y - 0.135], [0.07, y - 0.12]]); eyes(0.045, 0.07, 0.03); hat('#2a262c', '#d8a840', 0.2, 0.12, 0.125) }
  if (who === 'koala') { for (const s of [-1, 1]) { oval(d.fur, s * 0.18, y + 0.05, 0.085, 0.085); oval(d.pale, s * 0.18, y + 0.045, 0.045, 0.05, 0, 0.006) } oval(d.fur, 0, y, 0.165, 0.155); oval(INK, 0, y - 0.03, 0.04, 0.062); stroke([[-0.035, y - 0.115], [0.035, y - 0.115]]); eyes(0.035, 0.085, 0.024); shape('#dcb469', () => { c.moveTo(-0.33, y + 0.09); c.lineTo(-0.05, y + 0.24); c.lineTo(0.05, y + 0.24); c.lineTo(0.33, y + 0.09); c.quadraticCurveTo(0, y + 0.14, -0.33, y + 0.09) }); for (const k of [-0.2, -0.1, 0, 0.1, 0.2]) stroke([[k * 0.25, y + 0.23], [k, y + 0.125]], 0.007) }
  poly(d.scarf, [[-0.13, 1.33], [0, 1.27], [0.13, 1.33], [0.1, 1.22], [0.03, 1.12], [-0.02, 1.16], [-0.1, 1.23]])
}
function weapon(who: Painted, { poly, oval, stroke, limb }: Pens) {
  const STEEL = '#8d93a0'
  if (who === 'hare' || who === 'lizard') {
    // Dynamite, lit. / A blade as long as an arm.
    if (who === 'hare') { for (const k of [-1, 0, 1]) poly('#c8321e', [[-0.04 + k * 0.05, -0.1], [0.005 + k * 0.05, -0.1], [0.005 + k * 0.05, 0.16], [-0.04 + k * 0.05, 0.16]]); poly('#e8d8b0', [[-0.095, 0.05], [0.06, 0.05], [0.06, 0], [-0.095, 0]]); limb('#e8d8b0', [[-0.02, 0.16], [0.02, 0.24], [-0.04, 0.29]], 0.012); poly('#ffd23a', [[-0.05, 0.38], [-0.03, 0.31], [0.04, 0.32], [-0.01, 0.28], [0.01, 0.22], [-0.05, 0.27], [-0.11, 0.23], [-0.08, 0.29], [-0.13, 0.33], [-0.07, 0.32]]) }
    else { poly('#e4e8ee', [[-0.02, 0.02], [0.05, 0.03], [0.04, 0.4], [-0.03, 0.5], [-0.05, 0.38]]); stroke([[0.018, 0.05], [0.005, 0.4]], 0.01, STEEL); poly('#d8a840', [[-0.07, 0.03], [0.09, 0.05], [0.09, 0], [-0.07, -0.02]]) }
    return
  }
  if (who === 'cat' || who === 'pig') {
    // Both barrels, and you are looking down them.
    poly('#6a3a24', [[0.04, -0.06], [0.23, -0.24], [0.27, -0.16], [0.1, 0.03]]); poly(STEEL, [[-0.12, 0.13], [-0.02, 0.18], [0.12, 0.02], [0.02, -0.06]]); oval(STEEL, -0.115, 0.115, 0.068, 0.068); oval(STEEL, -0.03, 0.175, 0.068, 0.068); oval('#0d0a0c', -0.115, 0.115, 0.042, 0.042, 0, 0.006); oval('#0d0a0c', -0.03, 0.175, 0.042, 0.042, 0, 0.006)
    return
  }
  // A six-shooter, held up to the light so that nobody misses it.
  poly('#6a3a24', [[0.02, -0.02], [0.1, 0], [0.12, -0.14], [0.03, -0.15]]); poly(STEEL, [[-0.3, 0.09], [-0.3, 0.145], [0.1, 0.145], [0.13, 0.06], [0.03, 0.01], [-0.04, 0.05]]); oval(STEEL, -0.005, 0.085, 0.05, 0.042); for (const k of [-1, 0, 1]) stroke([[-0.03 + k * 0.012, 0.085 + k * 0.022], [0.025, 0.085 + k * 0.022]], 0.008); poly(STEEL, [[0.09, 0.14], [0.14, 0.2], [0.15, 0.15], [0.12, 0.1]]); poly(INK, [[-0.28, 0.145], [-0.26, 0.175], [-0.24, 0.145]], 0.004)
  if (who === 'crow') oval('#fff0b4', -0.32, 0.118, 0.03, 0.03)
}
function shopping(who: Painted, { poly, oval, stroke, limb }: Pens) {
  if (who === 'dog') { for (const [x, y, k] of [[-0.12, 0.2, '#e84a6a'], [-0.02, 0.28, '#ffd23a'], [0.08, 0.2, '#ffffff'], [-0.06, 0.12, '#e84a6a'], [0.03, 0.14, '#c46bff']] as const) { stroke([[0, -0.06], [x, y]], 0.018, '#4a7a34'); for (let i = 0; i < 5; i++) oval(k, x + Math.sin(i * 1.257) * 0.035, y + Math.cos(i * 1.257) * 0.035, 0.026, 0.026, 0, 0.007); oval('#7a4a24', x, y, 0.018, 0.018, 0, 0.006) } poly('#f4e8cc', [[-0.09, 0.08], [0.09, 0.08], [0.03, -0.12], [-0.02, -0.12]]) }
  else if (who === 'cat') { poly('#eef4f4', [[-0.07, -0.08], [0.07, -0.08], [0.07, 0.17], [0.035, 0.24], [0.035, 0.32], [-0.035, 0.32], [-0.035, 0.24], [-0.07, 0.17]]); poly('#3f7a80', [[-0.045, 0.32], [0.045, 0.32], [0.045, 0.355], [-0.045, 0.355]]); stroke([[-0.04, 0], [-0.04, 0.15]], 0.014, '#ffffff'); poly('#e8c84a', [[-0.05, 0.04], [0.05, 0.04], [0.05, 0.12], [-0.05, 0.12]], 0.008) }
  else if (who === 'lizard') { poly('#f8ecd0', [[-0.2, 0.02], [0.13, 0.06], [0.1, 0.28], [-0.23, 0.24]]); stroke([[-0.23, 0.24], [-0.05, 0.12], [0.1, 0.28]], 0.012); oval('#c8321e', -0.055, 0.125, 0.034, 0.034) }
  else if (who === 'crow') { poly('#b88a5a', [[-0.2, 0.08], [0.18, 0.08], [0.13, -0.02], [-0.15, -0.02]]); for (let i = 0; i < 7; i++) oval('#e0a850', -0.17 + i * 0.053, 0.09, 0.032, 0.026); oval('#e8b860', -0.01, 0.13, 0.15, 0.05); for (const k of [-1, 0, 1]) { stroke([[k * 0.06 - 0.02, 0.15], [k * 0.06, 0.13]], 0.012); limb('#ffffff', [[k * 0.08, 0.2], [k * 0.08 + 0.02, 0.25], [k * 0.08 - 0.01, 0.31]], 0.01) } }
  else if (who === 'hare') { for (const [a, x] of [[-0.25, -0.05], [0, 0.01], [0.25, 0.06]] as const) { const s = Math.sin(a), k = Math.cos(a); poly('#e8822a', [[x - 0.035 * k, 0.1], [x + 0.035 * k, 0.1], [x - s * 0.24, -0.14]]); for (const t of [-1, 0, 1]) limb('#5f9a3a', [[x, 0.1], [x + t * 0.035 + s * 0.05, 0.22 + 0.03 * k]], 0.014) } }
  else if (who === 'pig') { poly('#3f7a80', [[-0.18, -0.02], [0.12, 0.02], [0.09, 0.26], [-0.21, 0.22]]); poly('#f8ecd0', [[0.12, 0.02], [0.145, 0.035], [0.115, 0.265], [0.09, 0.26]]); stroke([[-0.15, 0.16], [0.04, 0.185]], 0.018, '#e8c84a'); stroke([[-0.14, 0.11], [-0.02, 0.125]], 0.012, '#e8c84a') }
  else { poly('#f4e8cc', [[-0.11, 0.15], [0.09, 0.15], [0.06, 0.02], [-0.08, 0.02]]); stroke([[0.09, 0.12], [0.14, 0.1], [0.075, 0.05]], 0.02, '#f4e8cc'); oval('#8a9a3a', -0.01, 0.15, 0.1, 0.02); for (const k of [-1, 1]) limb('#ffffff', [[k * 0.03, 0.2], [k * 0.03 + 0.02, 0.26], [k * 0.03 - 0.01, 0.32]], 0.01) }
}

/** The whole sheet, one of them at a step. `scratch` is a canvas of a cell's size to draw one on. */
export function* paintCutouts(c: Ctx, scratch: { canvas: CanvasImageSource; context: Ctx }): Generator<void> {
  const { cell } = CUTOUT_SHEET, { context: s, canvas } = scratch
  c.clearRect(0, 0, CUTOUT_SHEET.width, CUTOUT_SHEET.height)
  for (const who of PAINTED) for (const crooked of [true, false]) {
    if (who === 'koala' && crooked) continue
    const [x, y] = cutoutCell(who, crooked)
    s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, cell, 512)
    s.setTransform(METRE * 0.92, 0, 0, -METRE * 0.92, cell / 2, 508); figure(s, who, crooked)
    // Sawn out of a plank a little outside the paint: the same shape, all round, in bare wood.
    for (const [r, color] of [[11, INK], [8, '#d8b482']] as const) {
      c.save(); c.beginPath(); c.rect(x, y, cell, 512); c.clip()
      const wood = tinted(scratch, color); for (let i = 0; i < 20; i++) c.drawImage(wood, x + Math.sin(i / 20 * 6.283) * r, y + Math.cos(i / 20 * 6.283) * r); c.restore()
      s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, cell, 512); s.setTransform(METRE * 0.92, 0, 0, -METRE * 0.92, cell / 2, 508); figure(s, who, crooked)
    }
    c.drawImage(canvas, x, y)
    yield
  }
}
function tinted({ canvas, context }: { canvas: CanvasImageSource; context: Ctx }, color: string) { context.save(); context.setTransform(1, 0, 0, 1, 0, 0); context.globalCompositeOperation = 'source-in'; context.fillStyle = color; context.fillRect(0, 0, CUTOUT_SHEET.cell, 512); context.restore(); return canvas }
