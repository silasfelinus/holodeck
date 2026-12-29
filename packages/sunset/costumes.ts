// What Serendipity and Sabrina wear with The Half-Lifes on Nuclear Sunset's beach (Conductor
// resonance-worlds t-033). Serendipity came to swim: a full skirt with atoms on it over a
// petticoat that glows, a scarf tied over her curls, and a swimming ring that is a duck with two
// heads and an opinion in each. Sabrina came to be seen: a sarong as long as the credits, a hat
// with its own shade, pearls from an oyster that had seen things. Purple and teal stay
// Serendipity's, burgundy and gold Sabrina's; hair, face and ink are their own.
import { band, sheet } from '../costumes/index.ts'
import type { Costume, Limb, Medium, Outfit, Paint, Pattern, Seat, Tailor, Tube, Vec3 } from '../costumes/index.ts'
import { COMPANION_DEFAULTS } from '../scene-protocol/companion-appearance.ts'
import { Maker } from '../abyssal/shapes.ts'
import { smooth } from '../space-couch/sculpt.ts'

const TAU = Math.PI * 2
/** A breeze off the water that never quite stops. */
const AIR: Medium = { weight: 5.6, drag: 1.2, drift: 0.20 }
const blend = (a: Paint, b: Paint, t: number): Paint => [0, 1, 2, 3].map(i => a[i]! + (b[i]! - a[i]!) * t) as unknown as Paint
const rest = (x: number) => x - Math.floor(x)
const BOTH = [['Left', 1], ['Right', -1]] as const
const armOf = (side: 'Left' | 'Right') => (side + 'Arm') as Seat, foreOf = (side: 'Left' | 'Right') => (side + 'ForeArm') as Seat
const limbOf = (t: Tailor, side: 'Left' | 'Right', what: 'Arm' | 'Forearm'): Tube => t.body.limbs[(side.toLowerCase() + what) as Limb]
const COLOURS = { serendipity: { suit: COMPANION_DEFAULTS.serendipity.outfit, trim: COMPANION_DEFAULTS.serendipity.gloves }, sabrina: { suit: COMPANION_DEFAULTS.sabrina.outfit, trim: COMPANION_DEFAULTS.sabrina.gloves } }
type Ink = Parameters<Pattern>[1]
const lay = (ink: Ink, k: number, r: number, g: number, b: number, glow = 0) => { if (k <= 0) return; ink.r += (r - ink.r) * k; ink.g += (g - ink.g) * k; ink.b += (b - ink.b) * k; ink.glow = Math.max(ink.glow, glow * k) }
/** A flat piece from `at` along `way`, wide side to side, its face to `out`: a petal of cloth, a loop of a bow, a feather. */
function petal(at: Vec3, way: Vec3, out: Vec3, long: number, wide: number, paint: (t: number, rib: boolean) => Paint, sharp = 0.8, curl = 0.18) {
  const l = Math.hypot(...way) || 1, w = way.map(v => v / l) as Vec3, side: Vec3 = [w[1] * out[2] - w[2] * out[1], w[2] * out[0] - w[0] * out[2], w[0] * out[1] - w[1] * out[0]], s = Math.hypot(...side) || 1, rows = 5
  return sheet({ columns: 3, rows, at: (c, r) => { const t = r / (rows - 1), half = wide / 2 * Math.sin(Math.PI * Math.min(1, 0.10 + t * 0.86)) ** sharp, k = (c - 1) * half / s, lift = (c === 1 ? 0.10 : -0.03) * wide + curl * long * t * t; return [0, 1, 2].map(i => at[i]! + w[i]! * long * t + side[i]! * k + out[i]! * lift) as Vec3 }, paint: (c, r) => paint(r / (rows - 1), c === 1) })
}

// ---- Serendipity
const TEAL: Paint = [0.08, 0.56, 0.58, 0.08], MINT: Paint = [0.62, 1, 0.80, 0.9], GRAPE: Paint = [0.42, 0.18, 0.62, 0.08], LILAC: Paint = [0.78, 0.56, 1, 0.35], CREAM: Paint = [1, 0.95, 0.82, 0.3], DUCK: Paint = [1, 0.82, 0.18, 0.22], BILL: Paint = [1, 0.45, 0.12, 0.25], INKY: Paint = [0.08, 0.05, 0.14, 0]
/** Atoms as a kitchen counter had them in 1955: three hoops and a heart, and stars with too many points in between. */
const atoms: Pattern = ({ p, turn, out, side, boot }, ink) => {
  if (boot) { ink.r = 88; ink.g = 44; ink.b = 128; ink.glow = 0; return }
  ink.r = 92; ink.g = 44; ink.b = 138; ink.glow = 0
  const u = turn * out / 0.074, v = p[1] / 0.080 + (Math.floor(u) & 1) * 0.5, c = Math.floor(u), k = Math.floor(v), lose = rest(Math.sin(c * 127.1 + k * 311.7 + side * 9.1) * 43758.5453), x = (u - c - 0.5) * 0.074, y = (v - k - 0.5) * 0.080, r = Math.hypot(x, y)
  if (lose > 0.45) { let near = 9; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + lose * 3, q = x * Math.cos(a) + y * Math.sin(a), w = (y * Math.cos(a) - x * Math.sin(a)) * 2.7; near = Math.min(near, Math.abs(Math.hypot(q, w) - 0.026)) } lay(ink, smooth(0.0036, 0.0016, near) * smooth(0.034, 0.029, r), 120, 246, 214, 190); lay(ink, smooth(0.0068, 0.0048, r), 255, 236, 150, 220) }
  else { const a = Math.atan2(y, x), long = 0.007 + 0.016 * Math.abs(Math.cos(a * 4)) ** 7 * (0.6 + 0.4 * Math.abs(Math.cos(a * 2))); lay(ink, smooth(long, long - 0.0026, r), 255, 214, 244, 150) }
  // A belt of mint under the ribs, where two pieces would part.
  lay(ink, smooth(0.0055, 0.003, Math.abs(p[1] - 1.14)), 150, 255, 214, 200)
}
/** The head of a duck that has been in the water off Pool Nine, on a neck, looking where it likes. */
function duck(m: Maker, at: Vec3, yaw: number, size: number, eyes: number) {
  m.at(at, yaw, 0, size).tube([[0, 0, 0], [0, 0.55, 0.12], [0, 0.95, 0.10]], k => 0.42 - 0.10 * k, 8, () => DUCK, k => [1, k]); m.ball([0, 1.25, 0.16], [0.50, 0.46, 0.50], 11, 8, () => DUCK, () => [1, 1]); m.ball([0, 1.16, 0.66], [0.28, 0.10, 0.28], 8, 5, () => BILL, () => [1, 1])
  for (let i = 0; i < eyes; i++) { const a = (i - (eyes - 1) / 2) * 0.62, e: Vec3 = [Math.sin(a) * 0.44, 1.42 + (eyes === 3 && i === 1 ? 0.12 : 0), 0.16 + Math.cos(a) * 0.42]; m.ball(e, [0.13, 0.13, 0.11], 7, 5, () => [1, 1, 1, 0.5], () => [1, 1]); m.ball([e[0] + Math.sin(a) * 0.07, e[1], e[2] + 0.08], [0.06, 0.065, 0.045], 6, 4, () => INKY, () => [1, 1]) }
}
const serendipity: Outfit = {
  name: 'The swimmer', ...COLOURS.serendipity, pattern: atoms, medium: AIR,
  cut(t) {
    const { body } = t, { girth, belt } = body, top = belt - 0.020, y0 = girth.from[1], columns = 36, DEEP = 0.27
    const at = (angle: number, y: number, off: number): Vec3 => girth.point((y - y0) / girth.long, angle, off)
    // The skirt stands out on its petticoat and folds twelve times on the way round.
    const fold = (c: number) => Math.cos(c / 3 * TAU), wide = (angle: number) => 0.036 + 0.026 * Math.abs(Math.cos(angle)) + 0.075 * (0.5 - 0.5 * Math.cos(angle))
    t.drape({ seat: 'Belt', columns, rows: 6, closed: true,
      at: (c, r) => { const k = r / 5, angle = c / columns * TAU; return at(angle, top - DEEP * k ** 1.1, 0.010 + wide(angle) * Math.sin(Math.min(1, k * 1.2) * Math.PI / 2) + 0.013 * fold(c) * k) },
      hold: r => [0, 26, 20, 15, 12, 10][r]!, paint: (c, r) => r === 5 ? MINT : r === 4 ? CREAM : blend(TEAL, (Math.floor(c / 3) + r) % 2 ? CREAM : TEAL, (Math.floor(c / 3) + r) % 2 && c % 3 === 1 ? 0.9 : 0), solid: () => 1 })
    t.drape({ seat: 'Belt', columns: 24, rows: 3, closed: true, at: (c, r) => { const k = r / 2, angle = c / 24 * TAU; return at(angle, top - 0.10 - 0.205 * k, 0.012 + wide(angle) * (0.62 + 0.30 * k) + 0.012 * (c % 2) * k) }, hold: r => [40, 18, 11][r]!, paint: (_c, r) => blend(LILAC, MINT, r / 2), solid: (_c, r) => [1, 0.8, 0.55][r]! })
    // The ring, and the two who live on it: one looks ahead, one looks at whoever is dancing badly.
    const ring = new Maker(), n = 28, circle = (i: number): Vec3 => at(i / n * TAU, belt + 0.030, 0.052); ring.at().tube(Array.from({ length: n + 1 }, (_, i) => circle(i)), () => 0.043, 8, (k: number) => Math.floor(k * 14) % 2 ? DUCK : CREAM, k => [1, k], false); t.wear('Belt', ring.s)
    for (const [i, a, eyes] of [[0, 0.62, 2], [1, -0.58, 3]] as const) { const m = new Maker(), p = at(a, belt + 0.050, 0.075); duck(m, p, a * 1.5, 0.062, eyes); t.wear('Belt', m.s); void i } { const p = at(Math.PI, belt + 0.05, 0.07); for (const d of [-0.5, 0, 0.5]) t.wear('Belt', petal([p[0], p[1], p[2]], [d, 0.9, -0.7], [0, 0.6, 0.8], 0.10, 0.05, () => DUCK)) }
    // A halter that ties behind her neck, a bangle or three, and small gloves with a button of light.
    for (const [side, s] of BOTH) {
      const arm = limbOf(t, side, 'Arm'), fore = limbOf(t, side, 'Forearm'); t.wear(armOf(side), band(arm, 0.02, 0.20, 0.010, r => r === 1 ? MINT : TEAL)); for (const [i, k] of [0.60, 0.68, 0.76].entries()) t.wear(foreOf(side), band(fore, k, k + 0.045, 0.008, () => [MINT, LILAC, DUCK][i]!, 14)); t.wear(foreOf(side), band(fore, 0.86, 0.985, 0.005, r => r === 0 ? MINT : TEAL))
      const p = arm.point(0.02, s * 0.9, 0.012); for (const d of [-1, 1]) t.wear(armOf(side), petal(p, [s * 0.4, 0.55, d * 0.9], [s, 0.6, 0], 0.070, 0.050, k => blend(TEAL, MINT, k * 0.6)))
    }
    // The scarf: over the crown from ear to ear, and a bow on top with ends that nobody could tie twice.
    const foot = (u: number, z: number): Vec3 => { const x = (u - 0.5) * 0.225; return [x, body.crown(x, z) - 0.004 - 0.03 * (2 * u - 1) ** 2, z] }
    t.wear('Head', sheet({ columns: 11, rows: 4, at: (c, r) => foot(c / 10, -0.040 + 0.055 * r / 3), paint: (c, r) => (c + r) % 3 === 0 ? CREAM : GRAPE })); const knot = foot(0.56, -0.01), bow = new Maker(); bow.at().ball([knot[0], knot[1] + 0.012, knot[2]], [0.017, 0.015, 0.017], 8, 5, () => MINT, () => [1, 1]); t.wear('Head', bow.s)
    for (const [x, y, z, long] of [[1, 0.75, 0.1, 0.095], [-1, 0.75, 0.1, 0.095], [1, 0.15, 0.55, 0.075], [-1, 0.2, 0.5, 0.075]] as const) t.wear('Head', petal([knot[0], knot[1] + 0.010, knot[2]], [x, y, z], [0, 0.35, 1], long, 0.058, (k, rib) => rib ? LILAC : blend(GRAPE, k > 0.8 ? MINT : GRAPE, 1), 0.55))
    // And her glasses, up there where glasses go when it gets dark: two cat's eyes with a star at the corner of each.
    for (const s of [-1, 1]) { const y = body.crown(s * 0.045, 0.045) + 0.004, m = new Maker(), rim = Array.from({ length: 13 }, (_, i): Vec3 => { const a = i / 12 * TAU, flick = Math.max(0, Math.cos(a - 0.7)) ** 6 * 0.020; return [s * (0.045 + Math.cos(a) * (0.030 + flick)), y + 0.014 + Math.sin(a) * 0.018 + flick * 0.8, 0.052] }); m.at().tube(rim, () => 0.0046, 5, () => LILAC, k => [1, k], false); m.ball([s * 0.045, y + 0.014, 0.050], [0.028, 0.017, 0.004], 9, 5, () => INKY, () => [1, 1]); m.ball([s * 0.088, y + 0.042, 0.053], [0.007, 0.007, 0.006], 6, 4, () => MINT, () => [1, 1]); t.wear('Head', m.s) }
  },
}

// ---- Sabrina
const WINE: Paint = [0.42, 0.05, 0.14, 0.04], ROSE: Paint = [0.86, 0.12, 0.28, 0.16], GOLD: Paint = [0.98, 0.72, 0.28, 0.25], FLAME: Paint = [1, 0.46, 0.16, 0.36], PEARL: Paint = [0.95, 1, 0.80, 0.9], SHINE: Paint = [1, 0.88, 0.52, 0.85]
/** Sequins, one over the next as scales are, and a spray of gold that climbs from the hem of her hip. */
const sequins: Pattern = ({ p, leg, turn, out, boot }, ink) => {
  if (boot) { ink.r = 116; ink.g = 24; ink.b = 44; ink.glow = 0; return }
  const row = p[1] / 0.0165, k = Math.floor(row), u = turn * out / 0.0185 + (k & 1) * 0.5, x = rest(u) - 0.5, y = rest(row), edge = Math.hypot(x, y - 1) * 1.05, lose = rest(Math.sin(Math.floor(u) * 91.7 + k * 47.3) * 43758.5453), up = smooth(1.30, 0.86, p[1]) * (leg ? 0.7 : 1)
  ink.r = 104; ink.g = 14; ink.b = 36; ink.glow = 0; lay(ink, smooth(1.02, 0.55, edge) * 0.55, 190, 34, 66, 20); if (lose > 0.80 - 0.34 * up) lay(ink, smooth(0.92, 0.35, edge), 255, 190 + 50 * lose, 96, 60 + 130 * (lose > 0.95 ? 1 : 0.3))
  const wave = 1.02 + 0.055 * Math.sin(turn * 3 + 0.6) + 0.02 * Math.sin(turn * 7); if (!leg) for (const [n, w] of [[0, 0.007], [0.026, 0.004], [0.046, 0.0025]] as const) lay(ink, smooth(w, w * 0.5, Math.abs(p[1] - wave - n)), 255, 206, 110, 170)
}
const sabrina: Outfit = {
  name: 'The star of the picture', ...COLOURS.sabrina, pattern: sequins, gloves: { color: '#7a1430', up: 0.66 }, medium: AIR,
  cut(t) {
    const { body } = t, { girth, belt } = body, top = belt - 0.016, y0 = girth.from[1], columns = 29, rows = 7, from = 0.74
    const at = (angle: number, y: number, off: number): Vec3 => girth.point((y - y0) / girth.long, angle, off)
    // The sarong opens at her left hip and is longest behind; the sunset is painted on it, right down to the water.
    const angle = (c: number) => from + (TAU - 1.42) * c / (columns - 1), behind = (c: number) => 0.5 - 0.5 * Math.cos(angle(c)), long = (c: number) => (0.33 + 0.34 * behind(c)) * (0.55 + 0.45 * smooth(0, 0.34, c / (columns - 1))) * (0.66 + 0.34 * smooth(1, 0.8, c / (columns - 1)))
    const wrap = t.drape({ seat: 'Belt', columns, rows,
      at: (c, r) => { const k = r / (rows - 1), y = top - long(c) * k; return at(angle(c), Math.max(y, y0 + 0.10), 0.012 + (0.026 + 0.150 * behind(c)) * k ** 1.2 + 0.008 * Math.cos(c * TAU / 7) * k).map((v, i) => i === 1 ? y : v) as Vec3 },
      hold: r => [0, 36, 26, 19, 14, 11, 9, 8][r]!,
      paint: (c, r) => { const k = r / (rows - 1), sun = Math.hypot((c - 14) / 4.2, (k - 0.52) * 4.4); if (r === rows - 1) return SHINE; if (sun < 1) return blend(SHINE, FLAME, smooth(0.3, 1, sun)); return k > 0.72 ? blend(WINE, GOLD, (r + c) % 2 ? 0.55 : 0.15) : blend(WINE, blend(ROSE, FLAME, smooth(0.35, 0.7, k)), smooth(0.05, 0.4, k)) }, solid: (_c, r) => r === rows - 1 ? 0.72 : r === rows - 2 ? 0.9 : 1 })
    // Where it is tied: a knot, two ends, and a hibiscus that opened in the wrong light.
    const knot = at(from - 0.05, belt - 0.004, 0.018), side: Vec3 = [Math.sin(from), 0, Math.cos(from)]; for (const [d, l] of [[-0.35, 0.19], [0.25, 0.15]] as const) t.wear('Belt', petal(knot, [side[0] * 0.25 + d * side[2], -1, side[2] * 0.25 - d * side[0]], side, l, 0.060, k => blend(ROSE, SHINE, smooth(0.6, 1, k)), 0.6))
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; t.wear('Belt', petal([knot[0] + side[0] * 0.012, knot[1], knot[2] + side[2] * 0.012], [Math.sin(a) * side[2] + side[0] * 0.35, Math.cos(a), -Math.sin(a) * side[0] + side[2] * 0.35], side, 0.060, 0.050, (k, rib) => blend(FLAME, rib ? GOLD : ROSE, k), 0.6)) } { const m = new Maker(); m.at().tube([knot, [knot[0] + side[0] * 0.055, knot[1] + 0.012, knot[2] + side[2] * 0.055]], () => 0.005, 5, () => PEARL, k => [1, k]); t.wear('Belt', m.s) }
    for (const c of [11, 14, 17]) { const y = top - long(c), p = at(angle(c), Math.max(y0 + 0.10, y), 0.15); t.strand({ from: wrap(c, rows - 1), seat: 'Belt', points: [1, 2, 3].map(k => [p[0], y - 0.050 * k, p[2] - 0.008 * k] as Vec3), hold: 3, wide: k => k > 0.8 ? 0.016 : 0.004, paint: k => blend(GOLD, PEARL, k) }) }
    // Pearls, twice round, and they have never needed a lamp.
    const { neck } = body.limbs, beads = new Maker(); beads.at(); for (const [k, off, many, size] of [[0.30, 0.010, 14, 0.0075], [0.06, 0.020, 18, 0.0085]] as const) for (let i = 0; i < many; i++) beads.ball(neck.point(k, i / many * TAU, off), [size, size, size], 6, 4, () => PEARL, () => [1, i / many]); t.wear('neck', beads.s)
    for (const [which] of BOTH) { const arm = limbOf(t, which, 'Arm'), fore = limbOf(t, which, 'Forearm'); t.wear(armOf(which), band(arm, 0.58, 0.67, 0.006, r => r === 2 ? SHINE : GOLD)); for (const k of [0.80, 0.90]) t.wear(foreOf(which), band(fore, k, k + 0.05, 0.007, () => k > 0.85 ? PEARL : GOLD, 16)) }
    // Off her shoulders hangs what a feather boa would be if a kelp bed had made it.
    for (const [which, s] of BOTH) { const arm = limbOf(t, which, 'Arm'); for (let i = 0; i < 9; i++) { const a = -1.9 + i * 0.475, q = (Math.PI / 2 - a) * s, p = arm.point(0.05 + 0.04 * (i % 2), q, 0.008), o = arm.point(0.05, q, 0.108), out = [0, 1, 2].map(n => (o[n]! - arm.point(0.05, q, 0.008)[n]!) * 10) as Vec3; t.wear(armOf(which), petal(p, [0, 1, 2].map(n => out[n]! * 0.8 + arm.along[n]! * (i % 2 ? 0.55 : 0.15)) as Vec3, [0, 1, 0.2], 0.105 + 0.02 * (i % 3), 0.036, (k, rib) => rib ? blend(GOLD, SHINE, k) : blend(WINE, i % 2 ? FLAME : ROSE, k), 0.6, 0.02)) } }
    // The hat. Nobody has seen a wider one, and nobody who sat behind her has seen the film.
    const y = body.crown(0, -0.02) - 0.022, hat = new Maker(), wave = (turn: number, r: number) => r > 1 && r < 5 ? 1 + 0.05 * Math.cos(turn * 3 + 0.7) : 1
    hat.at([0.012, y, -0.022], 0, 0).lathe([[0.100, -0.004], [0.118, 0.004], [0.205, -0.010], [0.268, -0.030], [0.205, 0.002], [0.122, 0.016], [0.112, 0.050], [0.094, 0.088], [0.055, 0.100], [0.002, 0.098]], 26, r => r < 3 ? blend(FLAME, GOLD, r / 3) : r === 3 ? SHINE : r === 5 ? GOLD : r === 6 ? GOLD : blend(WINE, ROSE, 0.35), r => [1, r / 9], { bump: wave }); t.wear('Head', hat.s)
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; t.wear('Head', petal([0.112, y + 0.034, 0.045], [Math.cos(a) * 0.35 + 0.2, Math.sin(a), -Math.cos(a) * 0.9], [0.9, 0.2, 0.4], 0.052, 0.044, (k, rib) => blend(SHINE, rib ? FLAME : ROSE, k), 0.6)) }
  },
}

/** For `ResidentDjs`: what each of them wears here. */
export const SUNSET_COSTUME: Costume = { serendipity, sabrina }
