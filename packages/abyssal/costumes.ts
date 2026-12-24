// What Serendipity and Sabrina wear at their booth in the Abyssal Symphony (Conductor
// resonance-worlds t-015). Serendipity is a medusa of her own making: the bell of a
// jellyfish for a skirt, the rainbow lights of a comb jelly down her sides, and a small
// one that has moved in on her curls. Sabrina is the siren of the place: scales edged in
// gold, the long fins of a fighting fish for a train, and a crown of coral. Purple and
// teal stay Serendipity's, burgundy and gold Sabrina's; hair, face and ink are their own.
import { band, fin } from '../costumes/index.ts'
import type { Costume, Limb, Medium, Outfit, Paint, Pattern, Seat, Tailor, Tube, Vec3 } from '../costumes/index.ts'
import { COMPANION_DEFAULTS } from '../scene-protocol/companion-appearance.ts'
import { Maker } from './shapes.ts'

const TAU = Math.PI * 2
/** Water: it all but floats, soon stops, and is never quite still. */
const SEA: Medium = { weight: 0.9, drag: 2.6, drift: 0.34 }
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const blend = (a: Paint, b: Paint, t: number): Paint => [0, 1, 2, 3].map(i => a[i]! + (b[i]! - a[i]!) * t) as unknown as Paint
const rest = (x: number) => x - Math.floor(x)
/** Two of them, one for each side of her. */
const BOTH = [['Left', 1], ['Right', -1]] as const
const armOf = (side: 'Left' | 'Right') => (side + 'Arm') as Seat, foreOf = (side: 'Left' | 'Right') => (side + 'ForeArm') as Seat
const limbOf = (t: Tailor, side: 'Left' | 'Right', what: 'Arm' | 'Forearm'): Tube => t.body.limbs[(side.toLowerCase() + what) as Limb]

/** The suits keep the colours they were painted in: what changes is drawn on them. */
const COMPANION_COLORS = { serendipity: { suit: COMPANION_DEFAULTS.serendipity.outfit, trim: COMPANION_DEFAULTS.serendipity.gloves }, sabrina: { suit: COMPANION_DEFAULTS.sabrina.outfit, trim: COMPANION_DEFAULTS.sabrina.gloves } }

// ---- Serendipity
const VIOLET: Paint = [0.50, 0.30, 0.74, 0.12], AQUA: Paint = [0.46, 0.94, 0.90, 0.85], ROSE: Paint = [0.93, 0.60, 0.90, 0.5], TEAL: Paint = [0.23, 0.66, 0.66, 0.08], PEARL: Paint = [0.80, 0.92, 0.95, 0.42]
/** The colours of a comb jelly's lights, round and round. */
const rainbow = (h: number) => [0, 1, 2].map(i => 255 * (0.56 + 0.44 * Math.cos(TAU * (h - i / 3))))
const combs: Pattern = ({ p, leg, turn, out, boot }, ink) => {
  // Where a fold of the suit shows through her boot it is as purple as the boot.
  if (boot) { ink.r = 95; ink.g = 53; ink.b = 119; ink.glow = 0; return }
  // Violet at her shoulders, indigo at her hips, and the blue of deep water where her boots begin.
  const y = p[1], a = smooth(1.12, 0.78, y), b = smooth(0.8, 0.4, y)
  ink.r = 104 - 34 * a - 42 * b; ink.g = 58 - 4 * a + 62 * b; ink.b = 146 + 22 * a - 6 * b; ink.glow = 0
  // Rows of little bars that run down her, two on the outside of each leg and two on each side of her body.
  for (const at of leg ? [0.95, 1.95] : [1.0, 2.1]) {
    const across = Math.abs(turn - at) * out, wide = 0.0135 * (0.6 + 0.4 * smooth(0.36, 0.7, y)), step = 0.0165, bar = Math.abs(rest(y / step) - 0.5) * step, lit = smooth(0.0052, 0.0036, bar) * smooth(wide, wide - 0.003, across)
    if (across < wide * 2.6) { const halo = 0.16 * smooth(wide * 2.6, wide, across); ink.r += 60 * halo; ink.g += 150 * halo; ink.b += 190 * halo; ink.glow = Math.max(ink.glow, 90 * halo) }
    if (lit) { const [r, g, bl] = rainbow(y * 2.6 + at * 0.35); ink.r += (r! - ink.r) * lit; ink.g += (g! - ink.g) * lit; ink.b += (bl! - ink.b) * lit; ink.glow = Math.max(ink.glow, 235 * lit) }
  }
  // And specks of light, scattered.
  const u = turn * out / 0.034, v = y / 0.034, i = Math.floor(u), k = Math.floor(v), lose = (n: number) => rest(Math.sin(i * 127.1 + k * 311.7 + n * 74.7) * 43758.5453)
  if (lose(0) > 0.62) { const far = Math.hypot(u - i - 0.25 - 0.5 * lose(1), v - k - 0.25 - 0.5 * lose(2)) * 0.034, big = 0.0022 + 0.0026 * lose(3), lit = smooth(big, big * 0.5, far); ink.r += (150 - ink.r) * lit; ink.g += (240 - ink.g) * lit; ink.b += (235 - ink.b) * lit; ink.glow = Math.max(ink.glow, 200 * lit) }
  ink.r = Math.min(255, ink.r); ink.g = Math.min(255, ink.g); ink.b = Math.min(255, ink.b)
}
/** The bell of a small jellyfish that rides on her: its middle, how it leans, how wide. */
function jelly(at: Vec3, lean: number, wide: number, high: number): Maker {
  const m = new Maker(), rings = [[1, 0], [1.03, 0.1], [0.97, 0.36], [0.76, 0.68], [0.42, 0.92], [0.02, 1]] as const
  m.at(at, 0, lean).lathe(rings.map(([r, y]) => [r * wide, y * high] as const), 18, r => blend(blend(AQUA, ROSE, Math.min(1, r / 2.2)), VIOLET, Math.max(0, (r - 2) / 4)), r => [r ? 0.86 : 0.95, r / 5], { bump: (t, r) => r < 2 ? 1 + 0.07 * Math.cos(t * 9) : 1 })
  return m
}
const serendipity: Outfit = {
  name: 'The medusa', ...COMPANION_COLORS.serendipity, pattern: combs, medium: SEA,
  cut(t) {
    const { body } = t, { girth, belt } = body, top = belt - 0.024, y0 = girth.from[1], lobes = 12, columns = 36, rows = 6, DEEP = 0.235
    const at = (angle: number, y: number, off: number): Vec3 => girth.point((y - y0) / girth.long, angle, off)
    // A bell that swells at once and turns in a little at the rim, which hangs in lobes.
    const lobe = (c: number) => 0.5 + 0.5 * Math.cos(c / columns * lobes * TAU)
    const bell = t.drape({ seat: 'Belt', columns, rows, closed: true,
      at: (c, r) => { const k = r / (rows - 1), angle = c / columns * TAU, behind = 0.5 - 0.5 * Math.cos(angle); return at(angle, top - DEEP * k ** 1.15 - (r === rows - 1 ? 0.03 * lobe(c) : 0), 0.012 + (0.05 + 0.03 * Math.abs(Math.cos(angle)) + 0.05 * behind) * Math.sin(Math.min(1, k * 1.25) * Math.PI / 2) - (r === rows - 1 ? 0.012 : 0)) },
      hold: r => [0, 26, 17, 11, 7.5, 6][r]!,
      paint: (c, r) => { const k = r / (rows - 1), rib = c % 3 === 0; return blend(blend(VIOLET, rib ? ROSE : [0.40, 0.55, 0.88, 0.2], smooth(0, 0.8, k)), AQUA, r === rows - 1 ? 1 : 0.4 * k ** 3) },
      solid: (c, r) => [0.96, 0.86, 0.74, 0.66, 0.66, 0.92][r]! + (c % 3 ? 0 : 0.04) })
    const middle = girth.from
    const hang = (from: number, c: number, r: number, long: number, n: number, wide: number, paint: (t: number) => Paint, wave = 0) => { const a = c / columns * TAU, p = at(a, top - DEEP * (r / (rows - 1)) ** 1.15, 0.09); t.strand({ from, seat: 'Belt', points: Array.from({ length: n }, (_, i) => { const k = (i + 1) / n; return [p[0] + (p[0] - middle[0]) * 0.1 * k, p[1] - 0.03 - long * k, p[2] + (p[2] - middle[2]) * 0.1 * k] as Vec3 }), hold: 1.1, wide: k => wide * (1 - 0.62 * k) * (1 + wave * Math.cos(k * n * Math.PI)), paint, solid: () => 0.95 }) }
    for (let i = 0; i < lobes; i++) hang(bell(i * 3, rows - 1), i * 3, rows - 1, 0.27 + 0.08 * Math.sin(i * 2.4), 5, 0.013, k => blend(AQUA, [0.62, 0.42, 0.95, 0.9], k))
    // The frilled arms that a jellyfish trails, behind and beside her.
    for (const c of [10, 14, 18, 22, 26]) hang(bell(c, 3), c, 3, 0.4 + 0.07 * Math.cos(c), 6, 0.046, k => blend([0.80, 0.48, 0.86, 0.22], [0.98, 0.78, 0.95, 0.55], k), 0.3)
    // The stone in her buckle is awake.
    const buckle = at(0, belt, 0.016), m = new Maker()
    m.at().ball(buckle, [0.021, 0.021, 0.009], 12, 6, () => [0.45, 0.95, 0.9, 0.6], () => [1, 0]); t.wear('Belt', m.s)
    for (const [side, s] of BOTH) {
      const arm = limbOf(t, side, 'Arm'), fore = limbOf(t, side, 'Forearm'), out = arm.point(0.1, 0, 0), cap: Vec3 = [arm.from[0] + s * 0.022, Math.max(arm.from[1], out[1]) + 0.012, arm.from[2]]
      t.wear(armOf(side), jelly(cap, s * 0.82, 0.076, 0.062).s)
      for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 2.5, rim: Vec3 = [cap[0] + s * Math.cos(a) * 0.055, cap[1] - Math.cos(a) * 0.05, cap[2] + Math.sin(a) * 0.075]; t.strand({ from: { seat: armOf(side), at: rim }, seat: armOf(side), points: [1, 2, 3].map(k => [rim[0] + s * 0.012 * k, rim[1] - 0.032 * k, rim[2] + Math.sin(a) * 0.004 * k] as Vec3), hold: 5, wide: k => 0.008 * (1 - 0.5 * k), paint: k => blend(ROSE, AQUA, k), solid: () => 1 }) }
      t.wear(foreOf(side), band(fore, 0.66, 0.92, 0.007, r => r === 2 || r === 3 ? TEAL : AQUA))
      const beads = new Maker(); beads.at(); for (let i = 0; i < 6; i++) beads.ball(fore.point(0.79, i / 6 * TAU, 0.008), [0.0085, 0.0085, 0.0085], 7, 5, () => PEARL, () => [1, i / 6]); t.wear(foreOf(side), beads.s)
    }
    // Somebody small has moved in, a little to her left, where the silver streak does not go.
    const hx = 0.05, hz = 0.015, perch: Vec3 = [hx, body.crown(hx, hz) - 0.012, hz], tilt = 0.3, pet = jelly(perch, tilt, 0.082, 0.078)
    for (const s of [-1, 1]) pet.at(perch, 0, tilt).ball([s * 0.026, 0.026, 0.074], [0.0075, 0.0105, 0.005], 7, 5, () => [0.05, 0.03, 0.12, 0], () => [1, 0]).ball([s * 0.026 + 0.002, 0.03, 0.0785], [0.0025, 0.003, 0.002], 5, 4, () => [1, 1, 1, 1], () => [1, 0])
    t.wear('Head', pet.s)
    for (let i = 0; i < 7; i++) { const a = (i + 0.5) / 7 * TAU, c = Math.cos(tilt), s = Math.sin(tilt), x = Math.sin(a) * 0.072, rim: Vec3 = [perch[0] + x * c, perch[1] - x * s, perch[2] + Math.cos(a) * 0.072]; t.strand({ from: { seat: 'Head', at: rim }, seat: 'Head', points: [1, 2, 3].map(k => [rim[0] + Math.sin(a) * 0.02 * k, rim[1] - 0.026 * k, rim[2] + Math.cos(a) * 0.02 * k] as Vec3), hold: 5, wide: k => 0.0085 * (1 - 0.5 * k), paint: k => blend(ROSE, AQUA, k) }) }
  },
}

// ---- Sabrina
const WINE: Paint = [0.46, 0.09, 0.16, 0.02], CRIMSON: Paint = [0.80, 0.15, 0.24, 0.16], GOLD: Paint = [0.93, 0.66, 0.26, 0.2], FIRE: Paint = [1, 0.79, 0.42, 0.85]
const scales: Pattern = ({ p, leg, turn, boot }, ink) => {
  if (boot) { ink.r = 123; ink.g = 33; ink.b = 45; ink.glow = 0; return }
  // Overlapping scales, a whole number of them round each leg, that thin out above her belt.
  const y = p[1], many = leg ? 24 : 34, tall = 0.021, wide = TAU / many, row = Math.floor(y / tall)
  let deep = 0, edge = 1, which = 0
  // The one from the row above lies on top, as far down as its rounded end comes.
  for (const r of [row + 1, row]) {
    const u = turn / wide + (r & 1 ? 0.5 : 0), c = Math.floor(u), x = (u - c - 0.5) * 2, down = (r + 1) * tall - y, reach = tall * (1.02 + 0.94 * Math.sqrt(Math.max(0, 1 - x * x)))
    if (down < reach) { deep = down / reach; edge = (reach - down) / tall; which = rest(Math.sin(c * 91.7 + r * 47.3) * 43758.5453); break }
  }
  const shine = 0.86 + 0.3 * which, shade = 0.62 + 0.62 * deep, there = leg ? 1 : smooth(1.32, 1.06, y + 0.09 * which)
  const r = 123 * shine * shade, g = 30 * shine * shade, b = 46 * shine * shade, rim = smooth(0.2, 0.1, edge) * there * (0.5 + 0.4 * smooth(0.35, 0.95, y)), lit = which > 0.9 ? 0.45 * there * deep : 0
  ink.r = 123 + (r - 123) * there; ink.g = 33 + (g - 33) * there; ink.b = 45 + (b - 45) * there
  ink.r += (236 - ink.r) * Math.max(rim, lit * 0.6); ink.g += (176 - ink.g) * Math.max(rim, lit * 0.45); ink.b += (84 - ink.b) * Math.max(rim, lit * 0.3)
  ink.glow = Math.max(70 * rim, 150 * lit)
}
const finPaint = (t: number, ray: boolean): Paint => ray ? blend(GOLD, FIRE, t) : blend(WINE, CRIMSON, smooth(0, 0.9, t))
const sabrina: Outfit = {
  name: 'The siren', ...COMPANION_COLORS.sabrina, pattern: scales, gloves: { color: '#7b212d', up: 0.62 }, medium: { ...SEA, weight: 1.3, drag: 2.2 },
  cut(t) {
    const { body } = t, { girth, belt } = body, top = belt - 0.026, y0 = girth.from[1], columns = 31, rows = 8, from = 0.92
    const at = (angle: number, y: number, off: number): Vec3 => girth.point((y - y0) / girth.long, angle, off)
    // A train of fins, open in front: short at her hips, down to her calves behind, longer on every ray.
    const angle = (c: number) => from + (TAU - 2 * from) * c / (columns - 1), ray = (c: number) => c % 3 === 0, behind = (c: number) => smooth(0, 1, 1 - Math.abs(angle(c) - Math.PI) / (Math.PI - from))
    t.drape({ seat: 'Belt', columns, rows,
      at: (c, r) => { const k = r / (rows - 1), long = (0.3 + 0.42 * behind(c)) * (ray(c) ? 1.06 : 0.9 + 0.04 * k), y = top - long * k; return at(angle(c), Math.max(y, y0 + 0.12), 0.012 + (0.02 + 0.2 * behind(c)) * k ** 1.2 + (ray(c) ? 0.012 : -0.004) * k).map((v, i) => i === 1 ? y : v) as Vec3 },
      hold: r => [0, 24, 14, 8, 5, 3.4, 2.6, 2.2][r]!,
      paint: (c, r) => { const k = r / (rows - 1); return ray(c) ? blend(GOLD, FIRE, k ** 1.4) : blend(blend(WINE, CRIMSON, smooth(0.05, 0.7, k)), FIRE, 0.75 * smooth(0.72, 1, k)) },
      solid: (c, r) => ray(c) ? 1 : 1 - 0.26 * smooth(0.25, 0.8, r / (rows - 1)) })
    // A scallop for a clasp.
    const clasp = at(0, belt, 0.012)
    t.wear('Belt', fin({ rays: 7, rows: 3, base: u => [clasp[0] + (u - 0.5) * 0.02, clasp[1] - 0.034, clasp[2]], way: u => [Math.sin((u - 0.5) * 2.7), Math.cos((u - 0.5) * 2.7), 0.16], long: u => 0.07 - 0.014 * Math.abs(u - 0.5) * 2, between: 0.9, paint: (k, r) => blend(r ? FIRE : GOLD, [1, 0.9, 0.7, 0.5], k * 0.5) }))
    // A choker, and a pearl on it.
    const { neck } = body.limbs, beads = new Maker()
    t.wear('neck', band(neck, 0.18, 0.4, 0.004, () => GOLD, 16))
    const drop = neck.point(0.2, 0, 0.012); beads.at().ball([drop[0], drop[1] - 0.012, drop[2]], [0.013, 0.015, 0.012], 10, 7, () => PEARL, () => [1, 0]); t.wear('neck', beads.s)
    for (const [side, s] of BOTH) {
      const arm = limbOf(t, side, 'Arm'), fore = limbOf(t, side, 'Forearm')
      t.wear(armOf(side), band(arm, 0.6, 0.71, 0.005, r => r === 2 || r === 3 ? GOLD : FIRE)); t.wear(foreOf(side), band(fore, 0.86, 0.93, 0.005, () => GOLD))
      // Fins on the outside of her forearms, swept back toward the elbow.
      const out = 1.9 * s
      t.wear(foreOf(side), fin({ rays: 5, base: u => fore.point(0.16 + 0.6 * u, out, -0.004), way: u => { const a = fore.point(0.5, out, 0), b = fore.point(0.5, out, 0.1), k = 0.75 - 0.35 * u; return [0, 1, 2].map(i => (b[i]! - a[i]!) * 10 - fore.along[i]! * k) as Vec3 }, long: u => 0.105 * (0.62 + 0.5 * Math.sin(Math.PI * (0.15 + 0.7 * u))), paint: finPaint, solid: (k, r) => r ? 1 : 1 - 0.22 * k }))
    }
    // Her crown: spines of coral with a pearl on each, and skin between them, behind the band in her hair.
    const wide = 0.098, back = -0.03, foot = (u: number): Vec3 => { const x = (u - 0.5) * 2 * wide; return [x, body.crown(x, back) - 0.022, back] }, way = (u: number): Vec3 => [Math.sin((u - 0.5) * 1.5), Math.cos((u - 0.5) * 1.5), -0.22], long = (u: number) => 0.1 + 0.075 * Math.cos((u - 0.5) * Math.PI) ** 1.5
    t.wear('Head', fin({ rays: 7, rows: 4, base: foot, way, long: u => long(u) * 0.86, between: 0.6, paint: (k, r) => r ? blend(CRIMSON, GOLD, k) : blend(WINE, CRIMSON, k), solid: (k, r) => r ? 1 : 1 - 0.25 * k }))
    const crown = new Maker(); crown.at()
    for (let i = 0; i < 7; i++) { const u = i / 6, b = foot(u), w = way(u), l = long(u) / Math.hypot(...w), tip = (k: number): Vec3 => [b[0] + w[0] * l * k, b[1] + w[1] * l * k, b[2] + w[2] * l * k]; crown.tube([tip(0), tip(0.5), tip(1)], k => 0.0068 * (1 - 0.55 * k), 6, k => blend(GOLD, FIRE, k), k => [1, k], false).ball(tip(1.04), [0.0115, 0.0115, 0.0115], 8, 6, () => PEARL, () => [1, 1]) }
    t.wear('Head', crown.s)
  },
}

/** For `ResidentDjs`: what each of them wears here. */
export const SEA_COSTUME: Costume = { serendipity, sabrina }
