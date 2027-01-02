// What comes out of the top hat, shaped in code (Conductor holodeck/t-245). Each stands
// about its own middle and looks ahead along z. Paint, light, rope, balls and cards stay
// like this. The rest are stand-ins: an approved model goes in their place as soon as there
// is one (SURPRISES in hatSurprises.ts says which are which).
import { Clay, ball, box, lathe, rod } from './clay.ts'
import type { Lump } from './clay.ts'
import type { Vec3 } from './world.ts'

const TAU = Math.PI * 2, INK = '#2a1d33', CREAM = '#f9ead4', GOLD = '#e6bc53', PINK = '#ef78a1', RED = '#d83a4c'
const UP: Vec3 = [-Math.PI / 2, 0, 0]
/** Turned on a lathe that stands up. */
const pot = (line: readonly (readonly [number, number])[], round = 16) => lathe(line, round)
const arc = (many: number, from: number, to: number, at: (a: number) => Vec3) => Array.from({ length: many + 1 }, (_, i) => at(from + (to - from) * i / many))
const ring = (radius: number, thick: number, seg = 16, side = 6) => rod(arc(seg, 0, TAU, a => [Math.sin(a) * radius, 0, Math.cos(a) * radius]), thick, side)

function rabbit() {
  const c = new Clay(), fur = CREAM, shade = '#e6cfae'
  c.add(ball(14, 10), fur, { at: [0, -0.035, -0.02], size: [0.068, 0.07, 0.078] })
  c.add(ball(12, 8), '#fff6e8', { at: [0, -0.03, 0.022], size: [0.046, 0.054, 0.046] })
  c.add(ball(14, 10), fur, { at: [0, 0.05, 0.03], size: [0.052, 0.049, 0.052] })
  for (const s of [-1, 1]) {
    c.add(ball(8, 6), '#fff6e8', { at: [s * 0.018, 0.034, 0.072], size: [0.022, 0.018, 0.018] })
    // One ear has been up too long.
    const bend = s > 0 ? 0.035 : 0, ear: Vec3[] = [[s * 0.022, 0.085, 0.015], [s * 0.034, 0.125, 0.004], [s * (0.04 + bend * 0.6), 0.16 - bend * 0.3, 0.002], [s * (0.042 + bend * 1.3), 0.184 - bend, 0.012 + bend * 0.7]]
    c.add(rod(ear, [0.013, 0.0175, 0.0165, 0.007], 9), fur)
    c.add(rod(ear.map(([x, y, z]): Vec3 => [x, y, z + 0.0095]), [0.006, 0.0105, 0.0095, 0.002], 7), PINK)
    c.add(ball(9, 7), INK, { at: [s * 0.033, 0.06, 0.066], size: [0.0105, 0.0135, 0.0085], look: 'shine' }).add(ball(6, 4), '#ffffff', { at: [s * 0.031, 0.0655, 0.0745], size: 0.0035, look: 'glow' })
    c.add(ball(9, 6), shade, { at: [s * 0.055, -0.06, -0.012], size: [0.03, 0.042, 0.05] })
    c.add(ball(9, 6), fur, { at: [s * 0.045, -0.098, 0.035], size: [0.02, 0.012, 0.044] })
    c.add(ball(8, 6), fur, { at: [s * 0.03, -0.05, 0.062], size: [0.014, 0.03, 0.015], turn: [-0.3, 0, 0] })
    for (const k of [-1, 0, 1]) c.add(rod([[s * 0.026, 0.036 + k * 0.004, 0.083], [s * 0.068, 0.038 + k * 0.014, 0.078]], 0.0009, 4), '#8d7b6a')
  }
  c.add(ball(8, 5), PINK, { at: [0, 0.045, 0.09], size: [0.0095, 0.007, 0.006], look: 'shine' })
  for (const s of [-1, 1]) c.add(box(0.2), '#ffffff', { at: [s * 0.0052, 0.014, 0.082], size: [0.0046, 0.0095, 0.003] })
  c.add(ball(9, 7), '#ffffff', { at: [0, -0.06, -0.098], size: 0.026 })
  // He came dressed for it.
  for (const s of [-1, 1]) c.add(ball(8, 6), '#45babb', { at: [s * 0.02, 0.004, 0.066], size: [0.021, 0.015, 0.01], turn: [0, 0, s * 0.35], look: 'shine' })
  c.add(ball(7, 5), GOLD, { at: [0, 0.004, 0.074], size: 0.0085, look: 'shine' })
  return c.lump
}
/** Half of it in the dark: turned, it goes through its phases. The lit side looks ahead. */
function moon() {
  const c = new Clay(), R = 0.085, half = (to: number) => arc(9, 0, to, a => [Math.sin(a), 0, Math.cos(a)]).map(([r, , z]) => [r * R, z * R] as const)
  const lit = half(Math.PI / 2).reverse(), dark = half(-Math.PI / 2).map(([r, z]) => [-r, -z] as const)
  c.add(lathe(lit, 26), '#f7e3a1', { look: 'glow' }).add(lathe(dark, 26), '#4a4568')
  const crater = (a: number, b: number, size: number) => { const way: Vec3 = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)], lit = way[2] > 0; c.add(ball(10, 6), lit ? '#dfc06f' : '#393450', { at: [way[0] * R * 0.962, way[1] * R * 0.962, way[2] * R * 0.962], size: [size, size, size * 0.36], turn: [-b, a, 0], look: lit ? 'glow' : 'dull' }) }
  for (const [a, b, s] of [[0.55, 0.5, 0.021], [-0.7, 0.35, 0.015], [0.15, -0.72, 0.018], [0.85, -0.2, 0.012], [-0.95, -0.35, 0.017], [2.5, 0.3, 0.02], [3.5, -0.4, 0.024], [4, 0.5, 0.014]] as const) crater(a, b, s)
  // Asleep, and quite happy about it.
  for (const s of [-1, 1]) c.add(rod(arc(6, -1.1, 1.1, a => [s * 0.026 + Math.sin(a) * 0.012, 0.012 - Math.cos(a) * 0.009, 0]).map(([x, y]): Vec3 => [x, y, Math.sqrt(R * R - x * x - y * y) + 0.0005]), 0.0022, 5), '#6b5230')
  c.add(rod(arc(7, -1, 1, a => [Math.sin(a) * 0.019, -0.012 - Math.cos(a) * 0.012, 0]).map(([x, y]): Vec3 => [x, y, Math.sqrt(R * R - x * x - y * y) + 0.0005]), 0.0022, 5), '#6b5230')
  return c.lump
}
function flowers() {
  const c = new Clay(), heads: [Vec3, string, string][] = [[[-0.05, 0.085, 0.005], '#ef5d8f', '#ffd75e'], [[0.01, 0.125, 0.012], '#fff3e0', '#ffb02e'], [[0.058, 0.082, -0.008], '#9a6bff', '#ffe27a'], [[-0.012, 0.072, 0.045], '#ff8a4c', '#7a3b1e'], [[0.01, 0.08, -0.045], '#58c9d6', '#fff0b0']]
  for (const [[x, y, z], petal, heart] of heads) {
    c.add(rod([[x * 0.1, -0.1, z * 0.1], [x * 0.45, 0, z * 0.45], [x, y, z]], 0.0042, 6), '#2b965c')
    const tip = -z * 6, side = x * 5
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.add(ball(7, 5), petal, { at: [x + Math.cos(a) * 0.024, y + 0.006 - side * Math.cos(a) * 0.02, z + Math.sin(a) * 0.024 + 0.002], size: [0.0155, 0.0055, 0.0105], turn: [tip * 0.2, -a, -side * 0.5] }) }
    c.add(ball(9, 6), heart, { at: [x, y + 0.011, z], size: [0.0125, 0.0085, 0.0125] })
    c.add(ball(7, 4), '#3fb36f', { at: [x * 0.55 + 0.014, 0.01, z * 0.5], size: [0.02, 0.004, 0.009], turn: [0, x * 20, 0.5] })
  }
  // Paper, and a bow that took three goes.
  c.add(pot([[0.006, -0.1], [0.024, -0.06], [0.046, 0.0], [0.066, 0.04], [0.061, 0.038], [0.042, 0.0], [0.018, -0.06]], 9), '#f8e9cf', { turn: UP })
  c.add(pot([[0.03, -0.052], [0.036, -0.047], [0.036, -0.037], [0.031, -0.032]], 14), RED, { turn: UP, look: 'shine' })
  for (const s of [-1, 1]) c.add(ball(8, 6), RED, { at: [s * 0.021, -0.041, 0.039], size: [0.02, 0.011, 0.008], turn: [0, 0, s * 0.4], look: 'shine' })
  return c.lump
}
/** One silk, from its knot to the next one: as long as 1 along z, to be drawn to length. */
function silk() {
  const c = new Clay(), line: [number, number][] = [[0.006, 0], [0.011, 0.04], [0.007, 0.1], [0.017, 0.26], [0.026, 0.5], [0.018, 0.75], [0.007, 0.91], [0.011, 0.97], [0.006, 1]]
  const soup = lathe(line, 9)
  c.add(soup, '#ffffff', { size: [1, 0.42, 1] })
  for (const s of [-1, 1]) c.add(ball(6, 4), '#ffffff', { at: [s * 0.014, 0.003, 0.03], size: [0.013, 0.005, 0.045], turn: [0, s * 0.5, 0] })
  return c.lump
}
function duck() {
  const c = new Clay(), y = '#ffc629'
  c.add(ball(14, 10), y, { at: [0, -0.025, -0.005], size: [0.05, 0.045, 0.068], look: 'shine' }).add(ball(12, 9), y, { at: [0, 0.035, 0.025], size: 0.037, look: 'shine' })
  c.add(ball(9, 6), y, { at: [0, 0.005, -0.068], size: [0.022, 0.016, 0.022], turn: [0.7, 0, 0], look: 'shine' }).add(ball(9, 5), '#ff7a2f', { at: [0, 0.026, 0.063], size: [0.018, 0.008, 0.017], look: 'shine' })
  for (const s of [-1, 1]) c.add(ball(7, 5), INK, { at: [s * 0.017, 0.047, 0.055], size: 0.0055, look: 'shine' }).add(ball(9, 6), '#f0ae12', { at: [s * 0.047, -0.016, -0.012], size: [0.01, 0.022, 0.036], turn: [0.25, 0, 0], look: 'shine' })
  return c.lump
}
/** Hangs by the neck, as they do. */
function chicken() {
  const c = new Clay(), skin = '#f6c33a', comb = '#e0362f'
  c.add(ball(12, 9), skin, { at: [0, -0.07, 0], size: [0.046, 0.062, 0.043], look: 'shine' })
  c.add(rod([[0, -0.03, 0], [0.004, 0.02, 0.004], [-0.003, 0.07, 0.002], [0, 0.115, 0.008]], [0.031, 0.019, 0.0165, 0.018], 10), skin, { look: 'shine' })
  c.add(ball(12, 8), skin, { at: [0, 0.133, 0.014], size: [0.025, 0.027, 0.028], look: 'shine' })
  c.add(ball(9, 5), '#ff8b2c', { at: [0, 0.137, 0.047], size: [0.012, 0.0075, 0.022], turn: [-0.35, 0, 0], look: 'shine' }).add(ball(9, 5), '#e8741d', { at: [0, 0.119, 0.042], size: [0.011, 0.006, 0.018], turn: [0.4, 0, 0], look: 'shine' }).add(ball(7, 5), '#7a1630', { at: [0, 0.128, 0.036], size: [0.01, 0.008, 0.013] })
  for (const [y, z, s] of [[0.161, 0.024, 0.0095], [0.166, 0.01, 0.012], [0.16, -0.006, 0.0095]] as const) c.add(ball(8, 6), comb, { at: [0, y, z], size: [0.0055, s, s], look: 'shine' })
  for (const s of [-1, 1]) {
    c.add(ball(7, 6), comb, { at: [s * 0.006, 0.102, 0.033], size: [0.0055, 0.0125, 0.0065], look: 'shine' })
    c.add(ball(8, 6), '#ffffff', { at: [s * 0.0175, 0.143, 0.027], size: 0.0095, look: 'shine' }).add(ball(6, 5), INK, { at: [s * (0.021), 0.1435 + s * 0.002, 0.034], size: 0.0042 })
    // Wings, for what they are worth, and legs that go everywhere.
    c.add(ball(9, 6), '#eab12a', { at: [s * 0.047, -0.062, -0.002], size: [0.0105, 0.037, 0.024], turn: [0, 0, s * 0.42], look: 'shine' })
    c.add(rod([[s * 0.021, -0.12, 0], [s * 0.026, -0.155, 0.004], [s * 0.022, -0.196, 0.002]], [0.012, 0.0075, 0.006], 8), '#ff9a2e', { look: 'shine' })
    for (const k of [-1, 0, 1]) c.add(rod([[s * 0.022, -0.194, 0.002], [s * 0.022 + k * 0.014, -0.204, 0.026]], [0.005, 0.0032], 6), '#ff9a2e', { look: 'shine' })
  }
  return c.lump
}
function cloud() {
  const c = new Clay()
  for (const [x, y, z, s] of [[0, 0, 0, 0.088], [-0.088, -0.014, 0.01, 0.064], [0.09, -0.01, -0.006, 0.066], [-0.04, 0.05, -0.012, 0.064], [0.046, 0.046, 0.01, 0.058], [-0.142, -0.03, 0, 0.038], [0.146, -0.028, 0.004, 0.04], [0.01, -0.012, 0.055, 0.06], [-0.01, -0.01, -0.055, 0.058]] as const) c.add(ball(12, 9), y > 0.02 ? '#f4f8ff' : '#d5e2f2', { at: [x, y, z], size: [s, s * 0.82, s * 0.9] })
  for (const [x, z, s] of [[-0.07, 0.01, 0.05], [0.03, 0.02, 0.06], [0.09, -0.01, 0.045]] as const) c.add(ball(10, 6), '#9db2cf', { at: [x, -0.05, z], size: [s, s * 0.45, s * 0.8] })
  return c.lump
}
/** A stiff lead with nobody at the end of it: the loop for a hand, a length to be drawn out, and the collar. */
function lead() {
  const loop = new Clay(), line = new Clay(), collar = new Clay()
  loop.add(rod(arc(16, 0, TAU, a => [0, Math.sin(a) * 0.045, Math.cos(a) * 0.03 - 0.03]), 0.0068, 7), RED, { look: 'shine' }).add(ball(8, 6), GOLD, { at: [0, 0, 0.004], size: 0.0115, look: 'shine' })
  line.add(rod([[0, 0, 0], [0, 0, 1]], 0.0055, 7), RED, { look: 'shine' })
  collar.add(ring(0.052, 0.0092, 22, 7), '#3b63c9', { look: 'shine' })
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; collar.add(ball(6, 4), GOLD, { at: [Math.sin(a) * 0.061, 0, Math.cos(a) * 0.061], size: 0.0052, look: 'shine' }) }
  // His name is on it. Nobody can read it, because it is the back.
  collar.add(ring(0.0085, 0.0018, 10, 5), GOLD, { at: [0, -0.014, 0.06], turn: [Math.PI / 2, 0, 0], look: 'shine' }).add(ball(12, 6), GOLD, { at: [0, -0.036, 0.061], size: [0.018, 0.018, 0.0035], look: 'shine' })
  return { loop: loop.lump, line: line.lump, collar: collar.lump }
}
function pointedHat() {
  const c = new Clay(), felt = '#7d3fa6'
  c.add(pot([[0, -0.07], [0.1, -0.07], [0.104, -0.064], [0.1, -0.058], [0.06, -0.054], [0.053, -0.02], [0.035, 0.03], [0.02, 0.06]], 18), felt, { turn: UP })
  c.add(rod([[0, 0.055, 0], [0.006, 0.075, 0.004], [0.022, 0.086, 0.012], [0.04, 0.08, 0.02]], [0.0215, 0.016, 0.011, 0.005], 10), felt).add(pot([[0.061, -0.054], [0.0615, -0.05], [0.0575, -0.034], [0.055, -0.03]], 18), '#3fc1c9', { turn: UP })
  return c.lump
}
/** A right hand in white cotton, palm ahead. The left is the same one in a mirror. */
function glove() {
  const c = new Clay(), W = '#fdfbff'
  c.add(ball(12, 9), W, { at: [0, 0, 0], size: [0.043, 0.046, 0.021] })
  for (const [x, lean, long, thick] of [[-0.03, -0.24, 0.05, 0.0118], [-0.0105, -0.07, 0.062, 0.0125], [0.0105, 0.07, 0.059, 0.0125], [0.03, 0.24, 0.045, 0.011]] as const) c.add(rod([[x, 0.03, 0], [x + lean * long * 0.5, 0.036 + long * 0.55, 0.003], [x + lean * long, 0.03 + long, 0.007]], [thick, thick * 1.02, thick * 0.9], 9), W).add(ball(9, 6), W, { at: [x + lean * long, 0.03 + long, 0.007], size: thick * 0.92 })
  c.add(rod([[-0.032, -0.014, 0.004], [-0.056, 0.006, 0.012], [-0.066, 0.026, 0.015]], [0.0165, 0.0135, 0.012], 9), W).add(ball(9, 6), W, { at: [-0.066, 0.026, 0.015], size: 0.0122 })
  for (const x of [-0.015, 0, 0.015]) c.add(rod([[x, 0.014, -0.021], [x * 0.85, -0.014, -0.02]], 0.0017, 5), '#9a90ad')
  // A cuff, rolled, with one good button.
  c.add(pot([[0.03, -0.083], [0.037, -0.081], [0.038, -0.066], [0.034, -0.06], [0.031, -0.045], [0.033, -0.035]], 16), W, { turn: UP, size: [1, 0.72, 1] }).add(ball(8, 5), GOLD, { at: [0, -0.071, -0.0285], size: [0.0065, 0.0065, 0.003], look: 'shine' })
  return c.lump
}
/** A playing card as tall as a hand is long. */
function card(suit: 'heart' | 'spade' | 'club' | 'diamond' | 'joker') {
  const c = new Clay(), red = suit === 'heart' || suit === 'diamond', tone = suit === 'joker' ? '#8c4bff' : red ? '#d5263c' : '#231a2c'
  c.add(box(0.12), '#fbf7ec', { size: [0.063, 0.092, 0.0016] }).add(box(0.12), '#7a2fa0', { at: [0, 0, -0.0012], size: [0.056, 0.085, 0.0012] })
  for (let i = -2; i <= 2; i++) for (let j = -3; j <= 3; j++) c.add(box(0), (i + j) % 2 ? '#d79bf0' : '#a55fd0', { at: [i * 0.0215, j * 0.0235, -0.0024], size: [0.0062, 0.0062, 0.0004], turn: [0, 0, Math.PI / 4] })
  const pip = (x: number, y: number, k: number, turn = 0) => {
    const put = (px: number, py: number, sx: number, sy: number, spin = 0, color = tone) => { const q = turn ? -1 : 1; c.add(ball(12, 6), color, { at: [x + px * k * q, y + py * k * q, 0.0016], size: [sx * k, sy * k, 0.0012], turn: [0, 0, spin + turn] }) }
    if (suit === 'diamond') c.add(box(0.1), tone, { at: [x, y, 0.0016], size: [0.72 * k, 0.72 * k, 0.0008], turn: [0, 0, Math.PI / 4] })
    else if (suit === 'heart') { put(-0.42, 0.25, 0.5, 0.5); put(0.42, 0.25, 0.5, 0.5); put(-0.24, -0.26, 0.42, 0.86, 0.66); put(0.24, -0.26, 0.42, 0.86, -0.66) }
    else if (suit === 'spade') { put(-0.42, -0.12, 0.5, 0.48); put(0.42, -0.12, 0.5, 0.48); put(-0.22, 0.36, 0.38, 0.8, -0.62); put(0.22, 0.36, 0.38, 0.8, 0.62); put(0, -0.68, 0.16, 0.48); put(0, -1.02, 0.42, 0.12) }
    else if (suit === 'club') { put(0, 0.46, 0.46, 0.46); put(-0.48, -0.2, 0.46, 0.46); put(0.48, -0.2, 0.46, 0.46); put(0, 0.02, 0.3, 0.3); put(0, -0.62, 0.15, 0.5); put(0, -1, 0.42, 0.12) }
    else for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; put(Math.sin(a) * 0.55, Math.cos(a) * 0.55, 0.24, 0.62, -a, ['#8c4bff', '#e0529c', '#ffb02e', '#27b6a6', '#3f9be8'][i]!) }
  }
  pip(0, 0, 0.033); pip(-0.047, 0.07, 0.0085); pip(0.047, -0.07, 0.0085, Math.PI)
  return c.lump
}
/** As long as 1, nose ahead. */
function whale() {
  const c = new Clay(), B = '#4f86b8', P = '#e7f0f4'
  c.add(lathe([[0, -0.13], [0.014, -0.115], [0.034, -0.05], [0.049, 0.02], [0.05, 0.07], [0.036, 0.115], [0, 0.135]], 16), B, { size: [1, 0.85, 1], look: 'shine' }).add(ball(12, 8), P, { at: [0, -0.016, 0.055], size: [0.041, 0.031, 0.072] })
  for (const s of [-1, 1]) c.add(ball(9, 6), B, { at: [s * 0.03, 0.004, -0.14], size: [0.034, 0.0055, 0.016], turn: [0, s * 0.5, 0] }).add(ball(9, 6), B, { at: [s * 0.062, -0.022, 0.035], size: [0.034, 0.0055, 0.014], turn: [0, s * -0.5, s * 0.5] }).add(ball(7, 5), INK, { at: [s * 0.043, -0.001, 0.085], size: 0.0052, look: 'shine' })
  return c.lump
}
function bear() {
  const c = new Clay(), F = '#a86b3c'
  c.add(pot([[0, -0.19], [0.075, -0.19], [0.082, -0.18], [0.082, -0.168], [0.07, -0.16], [0, -0.16]], 18), RED, { turn: UP }).add(ball(14, 10), '#3fc1c9', { at: [0, -0.1, 0], size: 0.062, look: 'shine' })
  c.add(ball(12, 9), F, { at: [0, 0.03, 0], size: [0.06, 0.075, 0.055] }).add(ball(12, 9), F, { at: [0, 0.13, 0.01], size: 0.047 }).add(ball(9, 6), '#e2bd8f', { at: [0, 0.118, 0.05], size: [0.022, 0.017, 0.018] }).add(ball(7, 5), INK, { at: [0, 0.126, 0.067], size: 0.0065, look: 'shine' })
  for (const s of [-1, 1]) c.add(ball(8, 6), F, { at: [s * 0.035, 0.172, 0.005], size: 0.017 }).add(rod([[s * 0.05, 0.065, 0], [s * 0.1, 0.08, 0.02]], [0.021, 0.017], 8), F).add(ball(8, 6), F, { at: [s * 0.032, -0.036, 0.018], size: [0.024, 0.03, 0.03] }).add(ball(6, 5), INK, { at: [s * 0.018, 0.143, 0.051], size: 0.0055, look: 'shine' })
  return c.lump
}
/** Flat on the floor, looking up: the rim, and nothing at all in it. A metre across, to be drawn to size. */
function hole() {
  const c = new Clay()
  c.add(pot([[0, 0.0015], [0.2, 0.0015], [0.36, 0.001], [0.47, 0.003]], 30), '#07030d', { turn: UP })
  for (const [r, k, tone] of [[0.475, 0.016, '#3a2150'], [0.43, 0.004, '#4b2a6b'], [0.36, 0.003, '#2c1740'], [0.27, 0.002, '#1c0e2b']] as const) c.add(ring(r, k, 34, 5), tone, { size: [1, 0.5, 1] })
  return c.lump
}
function star() {
  const c = new Clay(), points = 5, R = 0.075, r = 0.034, D = 0.026
  const edge = Array.from({ length: points * 2 }, (_, i): Vec3 => { const a = i / (points * 2) * TAU, k = i % 2 ? r : R; return [Math.sin(a) * k, Math.cos(a) * k, 0] })
  const positions: number[] = [], normals: number[] = [], indices: number[] = []
  for (const z of [D, -D]) for (let i = 0; i < edge.length; i++) {
    const a = edge[i]!, b = edge[(i + 1) % edge.length]!, tip: Vec3 = [0, 0, z], tri = z > 0 ? [tip, a, b] : [tip, b, a], from = positions.length / 3
    const u = [tri[1]![0] - tri[0]![0], tri[1]![1] - tri[0]![1], tri[1]![2] - tri[0]![2]], v = [tri[2]![0] - tri[0]![0], tri[2]![1] - tri[0]![1], tri[2]![2] - tri[0]![2]]
    let n: Vec3 = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
    if (n[2] * z < 0) n = [-n[0], -n[1], -n[2]]
    for (const p of tri) { positions.push(...p); normals.push(...n) }
    indices.push(from, from + 1, from + 2)
  }
  c.add({ positions, normals, indices }, '#ffe15c', { look: 'shine' })
  for (const s of [-1, 1]) c.add(ball(7, 5), INK, { at: [s * 0.0125, 0.006, 0.0215], size: [0.0042, 0.0062, 0.003], look: 'shine' }).add(ball(7, 4), '#ff9a76', { at: [s * 0.0225, -0.005, 0.016], size: [0.0055, 0.0035, 0.0025] })
  c.add(rod(arc(6, -1, 1, a => [Math.sin(a) * 0.0075, -0.002 - Math.cos(a) * 0.0055, 0.0228]), 0.0014, 5), INK)
  return c.lump
}
function snowball() {
  const c = new Clay()
  c.add(ball(16, 11), '#f2f9ff', { size: 0.05 })
  for (let i = 0; i < 16; i++) { const y = 1 - (i + 0.5) / 8, a = i * 2.4, r = Math.sqrt(1 - y * y); c.add(ball(7, 5), i % 3 ? '#ffffff' : '#cfe4f5', { at: [Math.cos(a) * r * 0.041, y * 0.041, Math.sin(a) * r * 0.041], size: 0.0145 }) }
  return c.lump
}
/** Shut, and open: the same handle either way. Held by the crook, its point up. */
function umbrella() {
  const shut = new Clay(), open = new Clay(), TONES = ['#e0529c', '#fff1de', '#e0529c', '#fff1de', '#e0529c', '#fff1de', '#e0529c', '#fff1de']
  for (const c of [shut, open]) {
    c.add(rod([[0, 0.02, 0], [0, 0.56, 0]], 0.005, 7), '#6b4327').add(rod(arc(8, 0, Math.PI, a => [0, -0.03 - Math.sin(a) * 0.032, 0.032 - Math.cos(a) * 0.032]), 0.0085, 8), '#e6a13c', { look: 'shine' }).add(rod([[0, -0.03, 0], [0, 0.035, 0]], 0.0085, 8), '#e6a13c', { look: 'shine' })
    c.add(ball(8, 6), GOLD, { at: [0, 0.572, 0], size: [0.006, 0.016, 0.006], look: 'shine' })
  }
  shut.add(pot([[0.006, 0.12], [0.026, 0.15], [0.033, 0.26], [0.022, 0.42], [0.008, 0.54]], 8), '#e0529c', { turn: UP }).add(pot([[0.033, 0.245], [0.0355, 0.25], [0.0355, 0.262], [0.032, 0.267]], 10), '#fff1de', { turn: UP })
  // Eight panels, each bulging between its ribs.
  const R = 0.36, rise = (k: number) => 0.55 - 0.2 * k * k
  for (let i = 0; i < 8; i++) {
    const positions: number[] = [], normals: number[] = [], indices: number[] = [], a0 = i / 8 * TAU, step = TAU / 8, U = 6, V = 5
    for (const side of [1, -1]) {
      const from = positions.length / 3
      for (let u = 0; u <= U; u++) for (let v = 0; v <= V; v++) {
        const k = 0.015 + u / U * 0.985, w = v / V, a = a0 + w * step, sag = Math.sin(w * Math.PI), r = R * k * (1 - 0.1 * sag * k), y = rise(k) + 0.022 * sag * k - (side < 0 ? 0.002 : 0)
        positions.push(Math.sin(a) * r, y, Math.cos(a) * r)
        const tilt = 1.1 * k, n: Vec3 = [Math.sin(a) * tilt, 1, Math.cos(a) * tilt], l = Math.hypot(...n); normals.push(n[0] / l * side, n[1] / l * side, n[2] / l * side)
      }
      for (let u = 0; u < U; u++) for (let v = 0; v < V; v++) { const q = from + u * (V + 1) + v, b = q + V + 1; if (side > 0) indices.push(q, q + 1, b, q + 1, b + 1, b); else indices.push(q, b, q + 1, q + 1, b, b + 1) }
    }
    open.add({ positions, normals, indices }, TONES[i]!)
    open.add(rod([[0, rise(0) - 0.006, 0], [Math.sin(a0) * R * 0.5, rise(0.5) - 0.006, Math.cos(a0) * R * 0.5], [Math.sin(a0) * R, rise(1) - 0.004, Math.cos(a0) * R]], 0.0022, 5), '#8f8798').add(ball(6, 4), GOLD, { at: [Math.sin(a0) * R, rise(1) - 0.004, Math.cos(a0) * R], size: 0.0065, look: 'shine' })
  }
  return { shut: shut.lump, open: open.lump }
}
function beachball() {
  const c = new Clay(), R = 0.19, tones = ['#ff5d5d', '#fff6e6', '#ffc629', '#fff6e6', '#35b6e8', '#fff6e6']
  tones.forEach((tone, i) => {
    const positions: number[] = [], indices: number[] = [], U = 5, V = 14
    for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) { const a = (i + u / U) / 6 * TAU, b = v / V * Math.PI; positions.push(Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b)) }
    for (let v = 0; v < V; v++) for (let u = 0; u < U; u++) { const q = v * (U + 1) + u, b = q + U + 1; indices.push(q, q + 1, b, q + 1, b + 1, b) }
    c.add({ positions, normals: [...positions], indices }, tone, { size: R, look: 'shine' })
  })
  for (const s of [-1, 1]) c.add(ball(14, 6), '#ffffff', { at: [0, s * R * 0.985, 0], size: [0.035, 0.007, 0.035], look: 'shine' })
  c.add(pot([[0.011, 0], [0.011, 0.009], [0.007, 0.012], [0, 0.012]], 10), '#dfe7ee', { at: [0, R * 0.985, 0], turn: UP })
  return c.lump
}
function pumpkin() {
  const top = new Clay(), foot = new Clay(), O = '#f5831f', D = '#d9661a'
  // Two halves, so that it can open its mouth: each rib is a bean round the middle.
  for (const [c, s] of [[top, 1], [foot, -1]] as const) for (let i = 0; i < 10; i++) {
    const a = i / 10 * TAU, line = arc(7, 0, Math.PI / 2, b => { const r = 0.028 + Math.cos(b) * 0.074; return [Math.sin(a) * r, s * (0.004 + Math.sin(b) * 0.082), Math.cos(a) * r] })
    c.add(rod(line, [0.034, 0.035, 0.035, 0.034, 0.032, 0.029, 0.025, 0.02], 9), i % 2 ? O : D)
  }
  top.add(rod([[0, 0.085, 0], [0.004, 0.11, 0.003], [0.018, 0.13, 0.006]], [0.016, 0.0115, 0.0125], 8), '#5b8a3a').add(ball(8, 5), '#6fa548', { at: [0.034, 0.094, 0.012], size: [0.03, 0.004, 0.017], turn: [0, 0.4, -0.25] })
  for (const s of [-1, 1]) {
    top.add(ball(10, 7), '#ffe36a', { at: [s * 0.043, 0.048, 0.101], size: [0.021, 0.024, 0.012], turn: [-0.35, s * 0.4, 0], look: 'glow' }).add(ball(7, 5), INK, { at: [s * 0.039, 0.046, 0.112], size: [0.0078, 0.011, 0.005] })
    top.add(rod([[s * 0.022, 0.07, 0.11], [s * 0.066, 0.082, 0.087]], [0.005, 0.0035], 6), INK)
  }
  for (const [c, s, many] of [[top, 1, 5], [foot, -1, 4]] as const) {
    c.add(pot([[0, 0], [0.108, 0]], 20), '#ffb52e', { at: [0, s * 0.004, 0], turn: s > 0 ? [Math.PI / 2, 0, 0] : UP, look: 'glow' })
    for (let i = 0; i < many; i++) { const a = (i - (many - 1) / 2) * 0.34; c.add(box(0.3), '#fff3cf', { at: [Math.sin(a) * 0.116, s * -0.004, Math.cos(a) * 0.116], size: [0.0125, 0.0135, 0.007], turn: [0, a, 0] }) }
  }
  return { top: top.lump, foot: foot.lump }
}
function owl() {
  const body = new Clay(), head = new Clay(), F = '#8f6a47', L = '#e9d3ad', DARK = '#5d4230'
  body.add(ball(14, 10), F, { at: [0, -0.035, 0], size: [0.07, 0.082, 0.062] }).add(ball(12, 9), L, { at: [0, -0.038, 0.02], size: [0.052, 0.066, 0.05] })
  for (let row = 0; row < 4; row++) for (let i = -2; i <= 2; i++) { const a = (i + (row % 2) * 0.5) * 0.42, y = 0.0 - row * 0.025; if (Math.abs(a) < 0.95) body.add(ball(6, 4), '#b98d5f', { at: [Math.sin(a) * 0.05, y, 0.022 + Math.cos(a) * 0.046], size: [0.0078, 0.01, 0.0045], turn: [0, a, 0] }) }
  for (const s of [-1, 1]) {
    body.add(ball(11, 8), DARK, { at: [s * 0.066, -0.035, -0.006], size: [0.0165, 0.066, 0.042], turn: [0.18, 0, s * 0.1] })
    for (const k of [-1, 0, 1]) body.add(ball(7, 5), '#f2a33a', { at: [s * 0.026 + k * 0.012, -0.113, 0.034], size: [0.0055, 0.0065, 0.014], look: 'shine' })
    head.add(ball(14, 9), L, { at: [s * 0.0285, 0.005, 0.046], size: [0.0335, 0.035, 0.014], turn: [0, s * 0.3, 0] })
    head.add(ball(12, 9), '#ffc832', { at: [s * 0.0285, 0.006, 0.055], size: [0.0205, 0.0215, 0.0125], look: 'shine' }).add(ball(9, 7), INK, { at: [s * 0.0275, 0.006, 0.0645], size: [0.0108, 0.0118, 0.006], look: 'shine' }).add(ball(6, 4), '#ffffff', { at: [s * 0.0275 + 0.004, 0.0115, 0.07], size: 0.0032, look: 'glow' })
    head.add(rod([[s * 0.03, 0.037, 0.024], [s * 0.047, 0.062, 0.014], [s * 0.054, 0.079, 0.008]], [0.0155, 0.0098, 0.0025], 8), DARK)
    head.add(rod([[s * 0.007, 0.024, 0.061], [s * 0.032, 0.0345, 0.056], [s * 0.056, 0.038, 0.04]], [0.0055, 0.0065, 0.003], 7), DARK)
  }
  head.add(ball(14, 10), F, { size: [0.064, 0.054, 0.053] }).add(ball(8, 6), '#f2a33a', { at: [0, -0.008, 0.066], size: [0.0085, 0.0135, 0.0095], turn: [0.3, 0, 0], look: 'shine' })
  return { body: body.lump, head: head.lump }
}
function chest() {
  const c = new Clay(), B = '#2f62c4'
  c.add(box(0.1), B, { at: [0, -0.035, 0], size: [0.09, 0.05, 0.06] }).add(lathe([[0, -0.09], [0.06, -0.09], [0.06, 0.09], [0, 0.09]], 20), B, { at: [0, 0.018, 0], turn: [0, Math.PI / 2, 0], size: [1, 1, 1] })
  for (const x of [-0.072, 0.072]) c.add(box(0.2), '#c8792f', { at: [x, -0.035, 0], size: [0.012, 0.054, 0.064], look: 'shine' }).add(lathe([[0.063, -0.012], [0.066, -0.01], [0.066, 0.01], [0.063, 0.012]], 20), '#c8792f', { at: [x, 0.018, 0], turn: [0, Math.PI / 2, 0], look: 'shine' })
  c.add(box(0.35), GOLD, { at: [0, 0.012, 0.064], size: [0.017, 0.021, 0.006], look: 'shine' }).add(ball(7, 5), INK, { at: [0, 0.008, 0.071], size: [0.0045, 0.007, 0.002] })
  return c.lump
}
function robot() {
  const c = new Clay(), W = '#efe6d2', T = '#2f6f63'
  c.add(ball(14, 10), W, { at: [0, 0.066, 0], size: [0.056, 0.052, 0.048], look: 'shine' }).add(ball(12, 8), '#1f2530', { at: [0, 0.064, 0.024], size: [0.042, 0.031, 0.028], look: 'shine' }).add(ball(12, 9), W, { at: [0, -0.015, 0], size: [0.04, 0.045, 0.034], look: 'shine' })
  for (const s of [-1, 1]) c.add(ball(7, 6), '#7dfff2', { at: [s * 0.016, 0.066, 0.049], size: [0.0065, 0.01, 0.004], look: 'glow' }).add(ball(9, 6), T, { at: [s * 0.056, 0.066, 0], size: [0.009, 0.019, 0.019] }).add(rod([[s * 0.042, 0.01, 0], [s * 0.066, -0.03, 0.008]], [0.012, 0.0145], 8), W).add(ball(8, 6), T, { at: [s * 0.068, -0.044, 0.01], size: 0.014 }).add(rod([[s * 0.021, -0.05, 0], [s * 0.026, -0.1, 0.004]], [0.013, 0.021], 9), W).add(ball(9, 6), T, { at: [s * 0.027, -0.118, 0.01], size: [0.025, 0.012, 0.033] })
  return c.lump
}

/** The same thing in a mirror. */
function mirrored({ positions, normals, colors, indices }: Lump): Lump {
  const other = (list: readonly number[]) => list.map((v, i) => i % 3 ? v : -v), turned: number[] = []
  for (let i = 0; i < indices.length; i += 3) turned.push(indices[i]!, indices[i + 2]!, indices[i + 1]!)
  return { positions: other(positions), normals: other(normals), colors: [...colors], indices: turned }
}
function heart() {
  const c = new Clay()
  for (const s of [-1, 1]) c.add(ball(9, 7), '#ff4f7b', { at: [s * 0.36, 0.28, 0], size: [0.5, 0.5, 0.32], look: 'shine' }).add(ball(9, 7), '#ff4f7b', { at: [s * 0.2, -0.22, 0], size: [0.36, 0.72, 0.28], turn: [0, 0, s * -0.64], look: 'shine' })
  return c.lump
}
function note() { const c = new Clay(); c.add(ball(9, 6), '#2a1d33', { at: [-0.3, -0.6, 0], size: [0.4, 0.3, 0.2], turn: [0, 0, 0.35] }).add(rod([[0.04, -0.5, 0], [0.04, 0.7, 0]], 0.08, 6), '#2a1d33').add(rod([[0.04, 0.7, 0], [0.3, 0.45, 0], [0.48, 0.1, 0]], [0.13, 0.11, 0.03], 6), '#2a1d33'); return c.lump }

export type HatShape = 'hat-rabbit' | 'hat-moon' | 'hat-flowers' | 'hat-silk' | 'hat-duck' | 'hat-chicken' | 'hat-cloud' | 'hat-loop' | 'hat-line' | 'hat-collar' | 'hat-pointed-hat' | 'hat-glove' | 'hat-glove-left' | 'hat-heart' | 'hat-note' |
  'hat-card-heart' | 'hat-card-spade' | 'hat-card-club' | 'hat-card-diamond' | 'hat-card-joker' | 'hat-whale' | 'hat-bear' | 'hat-hole' | 'hat-star' | 'hat-snowball' | 'hat-umbrella' | 'hat-umbrella-open' | 'hat-beachball' |
  'hat-pumpkin' | 'hat-pumpkin-foot' | 'hat-owl' | 'hat-owl-head' | 'hat-chest' | 'hat-robot'
export function hatShapes(): Record<HatShape, Lump> {
  const dog = lead(), shade = umbrella(), mouth = pumpkin(), bird = owl(), hand = glove()
  return {
    'hat-rabbit': rabbit(), 'hat-moon': moon(), 'hat-flowers': flowers(), 'hat-silk': silk(), 'hat-duck': duck(), 'hat-chicken': chicken(), 'hat-cloud': cloud(), 'hat-loop': dog.loop, 'hat-line': dog.line, 'hat-collar': dog.collar,
    'hat-pointed-hat': pointedHat(), 'hat-glove': hand, 'hat-glove-left': mirrored(hand), 'hat-heart': heart(), 'hat-note': note(), 'hat-card-heart': card('heart'), 'hat-card-spade': card('spade'), 'hat-card-club': card('club'), 'hat-card-diamond': card('diamond'), 'hat-card-joker': card('joker'),
    'hat-whale': whale(), 'hat-bear': bear(), 'hat-hole': hole(), 'hat-star': star(), 'hat-snowball': snowball(), 'hat-umbrella': shade.shut, 'hat-umbrella-open': shade.open, 'hat-beachball': beachball(),
    'hat-pumpkin': mouth.top, 'hat-pumpkin-foot': mouth.foot, 'hat-owl': bird.body, 'hat-owl-head': bird.head, 'hat-chest': chest(), 'hat-robot': robot(),
  }
}
