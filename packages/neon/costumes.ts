// What Serendipity and Sabrina wear at their booth in Neon Neko Underground (Conductor
// resonance-worlds t-022). The owner's design of 2026-12-24 asks for "elaborate cyberpunk
// DJ outfits". Serendipity built hers: circuits that run down a dark violet suit, a short
// pleated skirt of the stuff that holograms are made of, headphones with a cat's ears, a
// tail, and a small equalizer on each shoulder. Sabrina is the black cat of the place: a
// long lopsided coat-tail with gold in its seams, ears edged in gold, a visor pushed up
// into her hair, and a tail with rings. Purple and teal stay Serendipity's, burgundy and
// gold Sabrina's; hair, face and ink are their own.
import { Maker } from '../abyssal/shapes.ts'
import { band, fin, sheet } from '../costumes/index.ts'
import type { Body, Costume, Limb, Medium, Outfit, Paint, Pattern, Seat, Tailor, Tube, Vec3 } from '../costumes/index.ts'
import { COMPANION_DEFAULTS } from '../scene-protocol/companion-appearance.ts'

const TAU = Math.PI * 2
const AIR: Medium = { weight: 6, drag: 1.4, drift: 0.1 }
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const blend = (a: Paint, b: Paint, t: number): Paint => [0, 1, 2, 3].map(i => a[i]! + (b[i]! - a[i]!) * t) as unknown as Paint
const rest = (x: number) => x - Math.floor(x), lose = (a: number, b: number) => rest(Math.sin(a * 127.1 + b * 311.7) * 43758.5453)
const BOTH = [['Left', 1], ['Right', -1]] as const
const armOf = (side: 'Left' | 'Right') => (side + 'Arm') as Seat, foreOf = (side: 'Left' | 'Right') => (side + 'ForeArm') as Seat
const limbOf = (t: Tailor, side: 'Left' | 'Right', what: 'Arm' | 'Forearm'): Tube => t.body.limbs[(side.toLowerCase() + what) as Limb]
const round = ({ girth }: Body, angle: number, y: number, off: number): Vec3 => girth.point((y - girth.from[1]) / girth.long, angle, off)

// ---- What both have
/** A way that a trace on a circuit board takes: down, aside at 45 degrees, and down again. Answers how far aside it is at a height. */
function trace(y: number, k: number, step: number, wide: number) { const i = Math.floor(y / step), u = rest(y / step), side = (n: number) => (lose(n, k) - 0.5) * 2 * wide, a = side(i), b = side(i + 1), run = Math.abs(b - a) / step; return a + (b - a) * Math.min(1, Math.max(0, (u - 0.5 + run / 2) / Math.max(0.001, run))) }
/** Light in lines on dark cloth, `at` which turns round her; with a pad where a trace bends. */
function circuits(ink: { r: number; g: number; b: number; glow: number }, y: number, turn: number, out: number, at: readonly number[], thin: number, step: number, wide: number, tone: (k: number, y: number) => readonly [number, number, number]) {
  at.forEach((from, k) => {
    const off = Math.abs((turn - from) * out - trace(y, k + (out > 0.2 ? 7 : 0), step, wide)), pad = Math.hypot((turn - from) * out - trace((Math.floor(y / step) + 0.98) * step, k + (out > 0.2 ? 7 : 0), step, wide), y - (Math.floor(y / step) + 0.98) * step), lit = Math.max(smooth(thin, thin * 0.55, off), smooth(thin * 2.5, thin * 2, pad)), halo = 0.24 * smooth(thin * 5, thin, off)
    if (halo <= 0 && lit <= 0) return
    const [r, g, b] = tone(k, y), more = Math.max(lit, halo); ink.r += (r - ink.r) * more; ink.g += (g - ink.g) * more; ink.b += (b - ink.b) * more; ink.glow = Math.max(ink.glow, 235 * lit, 100 * halo)
  })
}
/** Two ears of a cat that stand on her hair, with light round their edges. */
function catEars(t: Tailor, { x, z, high, wide, out, skin, inside, edge }: { x: number; z: number; high: number; wide: number; out: number; skin: Paint; inside: Paint; edge: Paint }) {
  for (const [, s] of BOTH) {
    const foot: Vec3 = [s * x, t.body.crown(s * x, z) - 0.02, z], columns = 10, rows = 6
    // Round from the outside of the ear over its back to the inside, and open in front.
    t.wear('Head', sheet({ columns, rows, closed: true, at: (c, r) => { const k = r / (rows - 1), a = c / columns * TAU, w = wide * (1 - k) ** 0.75 + 0.0015, ahead = Math.cos(a), hollow = ahead > 0 ? 0.85 * (1 - Math.sin(a) ** 2) * smooth(0, 0.3, k) : 0; return [foot[0] + s * out * high * k + Math.sin(a) * w, foot[1] + high * k, foot[2] + ahead * w * 0.42 * (1 - 1.6 * hollow) - 0.012 * k] }, paint: (c, r) => { const front = Math.cos(c / columns * TAU) > 0.4, rim = c === 2 || c === 3 || c === 7 || c === 8 || r === rows - 1; return rim && Math.abs(Math.sin(c / columns * TAU)) > 0.9 ? edge : front ? blend(inside, edge, 0.25 * r / rows) : skin } }))
  }
}
/** A tail: thick enough to be seen from everywhere, and light enough to swing. `line` in metres from her belt behind: aside, up and back. */
function tail(t: Tailor, line: readonly Vec3[], thick: (k: number) => number, hold: (k: number) => number, paint: (k: number) => Paint) {
  const columns = 5, rows = 11, foot = round(t.body, Math.PI, t.body.belt - 0.03, -0.004)
  const spine = (k: number): Vec3 => { const u = k * (line.length - 1), i = Math.min(line.length - 2, Math.floor(u)), f = u - i, [a, b, c, d] = [line[Math.max(0, i - 1)]!, line[i]!, line[i + 1]!, line[Math.min(line.length - 1, i + 2)]!]; return [0, 1, 2].map(n => 0.5 * (2 * b[n]! + (c[n]! - a[n]!) * f + (2 * a[n]! - 5 * b[n]! + 4 * c[n]! - d[n]!) * f * f + (3 * b[n]! - a[n]! - 3 * c[n]! + d[n]!) * f ** 3)) as Vec3 }
  t.drape({ seat: 'Belt', columns, rows, closed: true,
    at: (c, r) => { const k = r / (rows - 1), p = spine(k), q = spine(Math.min(1, k + 0.02)), o = spine(Math.max(0, k - 0.02)), way = [q[1] - o[1], q[2] - o[2]], long = Math.hypot(way[0]!, way[1]!) || 1, a = c / columns * TAU, w = thick(k); return [foot[0] + p[0] + Math.sin(a) * w, foot[1] + p[1] - Math.cos(a) * w * way[1]! / long, foot[2] + p[2] + Math.cos(a) * w * way[0]! / long] },
    hold: r => hold(r / (rows - 1)), paint: (_c, r) => paint(r / (rows - 1)) })
}

// ---- Serendipity
const NIGHT: Paint = [0.20, 0.12, 0.34, 0.04], VIOLET: Paint = [0.50, 0.30, 0.78, 0.16], TEAL: Paint = [0.23, 0.66, 0.66, 0.1], AQUA: Paint = [0.40, 0.98, 0.93, 0.9], PINK: Paint = [1, 0.42, 0.80, 0.8]
/** What a hologram does as it is turned: a colour for every way that it faces. */
const holo = (h: number, glow: number): Paint => [0.60 + 0.30 * Math.cos(TAU * h), 0.58 + 0.30 * Math.cos(TAU * (h - 0.42)), 0.88 + 0.12 * Math.cos(TAU * (h - 0.7)), glow]
const netrunner: Pattern = ({ p, leg, turn, out, boot }, ink) => {
  if (boot) { ink.r = 95; ink.g = 53; ink.b = 119; ink.glow = 0; return }
  // Dark at her hips and lighter toward her shoulders and her boots, with a weave of small hexagons in it.
  const y = p[1], deep = smooth(0.45, 0.75, y) * smooth(1.25, 0.95, y), u = turn * out / 0.017, v = y / 0.0147, row = Math.floor(v), cell = Math.hypot(rest(u + (row & 1 ? 0.5 : 0)) - 0.5, (rest(v) - 0.5) * 0.86), weave = smooth(0.47, 0.40, cell)
  ink.r = 88 - 26 * deep + 7 * weave; ink.g = 48 - 16 * deep + 6 * weave; ink.b = 122 - 24 * deep + 12 * weave; ink.glow = 0
  circuits(ink, y, turn, out, leg ? [0.12, 0.62, 1.1, 1.8, 2.6] : [0.75, 1.35, 2.3], 0.0030, 0.088, 0.016, (k, h) => { const f = 0.5 + 0.5 * Math.sin(h * 7 + k * 1.9); return [70 + 175 * f, 235 - 125 * f, 230 - 10 * f] })
  // A line of arrows down the outside of each leg.
  if (leg) { const across = Math.abs(turn - 1.45) * out, step = 0.05, lit = smooth(0.0045, 0.0025, Math.abs(rest((y + across * 0.9) / step) - 0.5) * step) * smooth(0.021, 0.018, across); ink.r += (90 - ink.r) * lit; ink.g += (245 - ink.g) * lit; ink.b += (235 - ink.b) * lit; ink.glow = Math.max(ink.glow, 225 * lit) }
}
const serendipity: Outfit = {
  name: 'The netrunner', suit: COMPANION_DEFAULTS.serendipity.outfit, trim: COMPANION_DEFAULTS.serendipity.gloves, pattern: netrunner, gloves: { color: '#4b2a72', up: 0.5 }, medium: AIR,
  cut(t) {
    const { body } = t, { belt } = body, top = belt - 0.026, columns = 40, rows = 5, LONG = 0.205
    // Pleats: every other fold lies further in, and each is a colour further round.
    t.drape({ seat: 'Belt', columns, rows, closed: true,
      at: (c, r) => { const k = r / (rows - 1), angle = c / columns * TAU, behind = 0.5 - 0.5 * Math.cos(angle); return round(body, angle, top - LONG * (1 + 0.16 * behind) * k, 0.011 + (0.045 + 0.022 * Math.abs(Math.cos(angle)) + 0.035 * behind) * k ** 0.8 + (c % 2 ? 0.011 : -0.005) * smooth(0, 0.4, k)) },
      hold: r => [0, 24, 15, 10, 8][r]!,
      paint: (c, r) => r === 0 ? TEAL : r === rows - 1 ? blend(AQUA, PINK, 0.5 - 0.5 * Math.cos(c / columns * TAU * 3)) : blend(holo(c / columns * 3 + r * 0.14, c % 2 ? 0.42 : 0.1), VIOLET, c % 2 ? 0 : 0.45),
      solid: (_c, r) => [1, 0.94, 0.86, 0.82, 0.96][r]! })
    tail(t, [[0, 0, 0], [0, -0.05, -0.10], [0.02, -0.12, -0.22], [0.06, -0.06, -0.33], [0.09, 0.09, -0.36], [0.10, 0.22, -0.30], [0.13, 0.31, -0.33]], k => 0.021 - 0.006 * k, k => 30 - 21 * k, k => k > 0.8 ? AQUA : k > 0.72 ? VIOLET : [0.27, 0.16, 0.42, 0.05])
    // The stone in her buckle is a paw.
    const buckle = round(body, 0, belt, 0.015), m = new Maker(); m.at().ball([buckle[0], buckle[1] - 0.005, buckle[2]], [0.015, 0.012, 0.007], 10, 6, () => AQUA, () => [1, 0])
    for (const [x, y] of [[-0.016, 0.009], [-0.006, 0.017], [0.006, 0.017], [0.016, 0.009]]) m.ball([buckle[0] + x!, buckle[1] + y!, buckle[2]], [0.0052, 0.0062, 0.005], 7, 5, () => AQUA, () => [1, 0])
    t.wear('Belt', m.s)
    // A collar with a bell.
    const { neck } = body.limbs, drop = neck.point(0.2, 0, 0.012), bell = new Maker(); t.wear('neck', band(neck, 0.16, 0.34, 0.005, r => r === 2 || r === 3 ? VIOLET : AQUA, 16))
    bell.at().ball([drop[0], drop[1] - 0.014, drop[2] + 0.002], [0.0145, 0.0145, 0.0135], 12, 8, up => Math.abs(up + 0.1) < 0.2 ? [0.12, 0.3, 0.34, 0] : [0.62, 0.95, 0.95, 0.4], () => [1, 0]); t.wear('neck', bell.s)
    for (const [side, s] of BOTH) {
      const arm = limbOf(t, side, 'Arm'), fore = limbOf(t, side, 'Forearm'), cap = arm.point(0.06, 0, 0), high = Math.max(arm.from[1], cap[1])
      // On each shoulder a small equalizer: five bars, higher toward the middle.
      const bars = new Maker(); bars.at()
      for (let i = 0; i < 5; i++) { const z = (i - 2) * 0.021, tall = [0.030, 0.050, 0.066, 0.046, 0.028][i]!, x = arm.from[0] + s * 0.052; for (let k = 0; k * 0.0125 < tall; k++) bars.block([0.026, 0.0095, 0.016], [x, high + 0.032 + k * 0.0125, arm.from[2] + z], () => blend(AQUA, PINK, k * 0.0125 / 0.066), [1, k / 6]) }
      bars.block([0.052, 0.012, 0.118], [arm.from[0] + s * 0.052, high + 0.020, arm.from[2]], () => [0.20, 0.13, 0.32, 0.04], [1, 0]); t.wear(armOf(side), bars.s)
      t.wear(armOf(side), band(arm, 0.46, 0.55, 0.005, r => r === 2 || r === 3 ? TEAL : AQUA)); t.wear(foreOf(side), band(fore, 0.62, 0.93, 0.008, r => r === 1 || r === 4 ? AQUA : r === 2 || r === 3 ? NIGHT : TEAL))
      // On the back of each cuff, keys to play on.
      const keys = new Maker(); keys.at(); for (let i = 0; i < 8; i++) keys.ball(fore.point(0.70 + 0.05 * (i >> 1), (i & 1 ? 0.16 : -0.16) + 1.55 * s, 0.009), [0.0062, 0.0062, 0.0062], 6, 4, () => i % 3 ? AQUA : PINK, () => [1, i / 8]); t.wear(foreOf(side), keys.s)
    }
    // Headphones over all of her curls: an arch that follows them, a cup on either side, and a cat's ears on top.
    const z = -0.005, reach = headphones(body, z), arch: Vec3[] = Array.from({ length: 15 }, (_, i) => { const u = i / 14 * 2 - 1, x = Math.sin(u * Math.PI / 2) * reach; return [x, body.crown(x * 0.96, z) + 0.008 - 0.055 * Math.abs(u) ** 6, z] })
    arch.unshift([-reach - 0.004, arch[0]![1] - 0.032, z]); arch.push([reach + 0.004, arch[arch.length - 1]![1] - 0.032, z])
    const phones = new Maker(); phones.at().tube(arch, () => 0.0095, 6, k => Math.abs(k - 0.5) < 0.46 ? TEAL : AQUA, () => [1, 0], false)
    for (const s of [-1, 1]) { const at: Vec3 = [s * (reach + 0.006), arch[0]![1] - 0.012, z]; phones.at(at, 0, s * Math.PI / 2).lathe([[0.004, -0.018], [0.040, -0.014], [0.044, 0], [0.040, 0.014], [0.030, 0.019], [0.027, 0.0165], [0.004, 0.0165]], 16, r => r === 4 || r === 3 ? AQUA : r > 4 ? PINK : VIOLET, r => [1, r / 6]) }
    phones.at(); t.wear('Head', phones.s)
    catEars(t, { x: 0.068, z, high: 0.102, wide: 0.042, out: 0.22, skin: [0.32, 0.19, 0.52, 0.06], inside: [0.95, 0.45, 0.82, 0.5], edge: AQUA })
  },
}
/** How far out over her hair headphones reach: to where it falls away, and not further than a head and a lot of curls. */
function headphones(body: Body, z: number): number { const top = body.crown(0, z); let x = 0.085; while (x < 0.15 && body.crown(x + 0.008, z) > top - 0.13 && body.crown(-x - 0.008, z) > top - 0.13) x += 0.008; return Math.min(x, 0.142) }

// ---- Sabrina
const COAL: Paint = [0.13, 0.035, 0.06, 0.01], WINE: Paint = [0.46, 0.09, 0.16, 0.03], CRIMSON: Paint = [0.84, 0.13, 0.25, 0.3], GOLD: Paint = [0.93, 0.66, 0.26, 0.22], FIRE: Paint = [1, 0.79, 0.42, 0.9]
const afterHours: Pattern = ({ p, leg, turn, out, boot }, ink) => {
  if (boot) { ink.r = 123; ink.g = 33; ink.b = 45; ink.glow = 0; return }
  // Wine at her shoulders that goes to nearly black at her boots, and a sheen that lies in slanting folds.
  const y = p[1], dark = smooth(1.2, 0.42, y), sheen = 0.5 + 0.5 * Math.sin(y * 34 + turn * 5)
  ink.r = 118 - 62 * dark + 10 * sheen; ink.g = 28 - 12 * dark + 3 * sheen; ink.b = 44 - 14 * dark + 5 * sheen; ink.glow = 0
  circuits(ink, y, turn, out, leg ? [0.7, 2.2] : [0.85, 1.7, 2.6], 0.0026, 0.125, 0.012, () => [244, 184, 88])
  // Fans, one over another, up the outside of each leg, as on the front of an old cinema.
  if (leg) {
    const tall = 0.074, wide = 0.040, x = (turn - 1.45) * out, i = Math.floor(y / tall), d = Math.hypot(x, y - i * tall) , here = smooth(wide, wide - 0.004, Math.abs(x))
    const ring = [0.016, 0.027, 0.038].reduce((m, r) => Math.min(m, Math.abs(d - r)), 9), lit = here * smooth(0.0023, 0.0012, ring) * (d < 0.041 ? 1 : 0)
    ink.r += (250 - ink.r) * lit; ink.g += (190 - ink.g) * lit; ink.b += (92 - ink.b) * lit; ink.glow = Math.max(ink.glow, 190 * lit)
  }
}
const sabrina: Outfit = {
  name: 'The black cat', suit: COMPANION_DEFAULTS.sabrina.outfit, trim: COMPANION_DEFAULTS.sabrina.gloves, pattern: afterHours, gloves: { color: '#36101a', up: 0.62 }, medium: { ...AIR, drag: 1.6 },
  cut(t) {
    const { body } = t, { belt } = body, top = belt - 0.026, columns = 29, rows = 9, from = 0.95
    // The coat-tail: open in front, short on her right, and down to her left calf in one long slant.
    const angle = (c: number) => from + (TAU - 2 * from) * c / (columns - 1), behind = (c: number) => smooth(0, 1, 1 - Math.abs(angle(c) - Math.PI) / (Math.PI - from)), seam = (c: number) => c % 7 === 0
    const long = (c: number) => { const k = c / (columns - 1); return Math.min(0.23 + 0.56 * behind(c) ** 0.85 * (1.08 - 0.5 * k), belt - 0.026 - body.boots * 0.55) }
    t.drape({ seat: 'Belt', columns, rows,
      at: (c, r) => { const k = r / (rows - 1), y = top - long(c) * k, p = round(body, angle(c), Math.max(y, body.girth.from[1] + 0.1), 0.012 + (0.012 + 0.15 * behind(c) ** 1.4) * k ** 1.15 + (c % 2 ? 0.007 : -0.003) * k); return [p[0], y, p[2]] },
      hold: r => [0, 26, 18, 12, 8, 6, 4.6, 3.8, 3.2][r]!,
      paint: (c, r) => { const k = r / (rows - 1), edge = c === 0 || c === columns - 1; return r === rows - 1 ? FIRE : edge || seam(c) ? blend(GOLD, FIRE, 0.25 + 0.6 * k) : r === rows - 2 ? GOLD : blend(blend(COAL, WINE, 0.5 + 0.5 * Math.cos(c * 0.9)), CRIMSON, 0.45 * smooth(0.45, 0.9, k)) } })
    tail(t, [[0, 0, 0], [-0.02, -0.02, -0.12], [-0.07, -0.08, -0.25], [-0.15, -0.07, -0.36], [-0.21, 0.07, -0.40], [-0.20, 0.21, -0.36], [-0.14, 0.28, -0.38]], k => 0.0175 - 0.005 * k, k => 32 - 22 * k, k => k > 0.9 ? FIRE : Math.abs(k - 0.7) < 0.04 || Math.abs(k - 0.5) < 0.04 ? GOLD : COAL)
    // A cat's head in gold for a clasp, with eyes that shine.
    const clasp = round(body, 0, belt, 0.014), m = new Maker(); m.at().ball(clasp, [0.026, 0.021, 0.008], 14, 8, () => GOLD, () => [1, 0])
    for (const s of [-1, 1]) m.tube([[clasp[0] + s * 0.014, clasp[1] + 0.012, clasp[2]], [clasp[0] + s * 0.021, clasp[1] + 0.034, clasp[2]]], k => 0.0085 * (1 - 0.92 * k), 6, () => GOLD, () => [1, 0], false).ball([clasp[0] + s * 0.010, clasp[1] + 0.002, clasp[2] + 0.0065], [0.0052, 0.0036, 0.003], 7, 5, () => [1, 0.2, 0.3, 1], () => [1, 0])
    t.wear('Belt', m.s)
    // A choker with a drop.
    const { neck } = body.limbs, drop = neck.point(0.2, 0, 0.010), jewel = new Maker(); t.wear('neck', band(neck, 0.16, 0.40, 0.004, r => r === 2 || r === 3 ? COAL : GOLD, 16)); jewel.at().ball([drop[0], drop[1] - 0.016, drop[2] + 0.002], [0.0095, 0.016, 0.0085], 8, 6, () => [1, 0.22, 0.32, 0.8], () => [1, 0]); t.wear('neck', jewel.s)
    for (const [side, s] of BOTH) {
      const arm = limbOf(t, side, 'Arm'), fore = limbOf(t, side, 'Forearm')
      t.wear(armOf(side), band(arm, 0.60, 0.70, 0.005, r => r === 2 || r === 3 ? GOLD : FIRE))
      for (const [a, b] of [[0.30, 0.34], [0.52, 0.56], [0.70, 0.74], [0.88, 0.93]]) t.wear(foreOf(side), band(fore, a!, b!, 0.0045, r => r === 2 || r === 3 ? FIRE : GOLD, 14))
    }
    // On one shoulder only: a fan of blades that open as an old cinema's front does, with light along each.
    const arm = body.limbs.leftArm, cap: Vec3 = [arm.from[0] + 0.012, Math.max(arm.from[1], arm.point(0.06, 0, 0)[1]) + 0.004, arm.from[2] - 0.004]
    for (const [rise, size] of [[0.12, 1], [0.55, 0.78]] as const) t.wear('LeftArm', fin({ rays: 7, rows: 4, base: u => [cap[0] + 0.030, cap[1] + 0.012 * rise, cap[2] + (u - 0.5) * 0.085], way: u => [Math.cos(rise), Math.sin(rise), (u - 0.5) * 1.9], long: () => 0.118 * size, between: 0.86, paint: (k, ray) => ray ? blend(GOLD, FIRE, k) : blend(COAL, WINE, k) }))
    // A visor that she has pushed up into her hair: a bowed pane of ember light, with a line of gold round it.
    const brow = body.crown(0, 0), front = (h: number) => { let z = 0.02; while (z < 0.17 && Math.min(body.crown(0.02, z + 0.006), body.crown(-0.02, z + 0.006)) > h) z += 0.006; return z }
    const lens = (x: number, k: number): Vec3 => { const bow = (x / 0.1) ** 2, h = brow - 0.054 + 0.066 * (k - 0.5) * (1 - 0.55 * bow * bow); return [x * 1.12, h - 0.012 * bow, front(h) + 0.014 - 0.045 * bow] }
    t.wear('Head', sheet({ columns: 13, rows: 5, at: (c, r) => lens((c / 12 - 0.5) * 0.2, r / 4), paint: (c, r) => c === 0 || c === 12 || r === 0 || r === 4 ? GOLD : blend([0.5, 0.05, 0.12, 0.35], [1, 0.45, 0.28, 0.6], smooth(0.25, 0, Math.abs((c + r * 1.4) / 13 - 0.55))), solid: (c, r) => c === 0 || c === 12 || r === 0 || r === 4 ? 1 : 0.86 }))
    catEars(t, { x: 0.072, z: -0.03, high: 0.115, wide: 0.043, out: 0.16, skin: COAL, inside: [0.62, 0.12, 0.20, 0.25], edge: FIRE })
  },
}

/** For `ResidentDjs`: what each of them wears here. */
export const NEON_COSTUME: Costume = { serendipity, sabrina }
