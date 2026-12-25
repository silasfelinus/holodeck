// What Serendipity and Sabrina wear at their booth in the Faerie Frequency (Conductor
// resonance-worlds t-017). Serendipity is the bellflower that got up and walked: petals for a
// skirt, a vine that lights its way up her, wings of gossamer and a garland in her curls.
// Sabrina is the queen of the autumn court: a train of leaves that have turned, damask with
// gold in it, and antlers. Purple and teal stay Serendipity's, burgundy and gold Sabrina's;
// hair, face and ink are their own.
import { band, fin, sheet } from '../costumes/index.ts'
import type { Costume, Limb, Medium, Outfit, Paint, Pattern, Seat, Tailor, Tube, Vec3 } from '../costumes/index.ts'
import { COMPANION_DEFAULTS } from '../scene-protocol/companion-appearance.ts'
import { Maker } from '../abyssal/shapes.ts'
import { smooth } from '../space-couch/sculpt.ts'

const TAU = Math.PI * 2
/** Evening air: cloth falls, and swings a little longer than it would by day. */
const AIR: Medium = { weight: 5, drag: 1.3, drift: 0.14 }
const blend = (a: Paint, b: Paint, t: number): Paint => [0, 1, 2, 3].map(i => a[i]! + (b[i]! - a[i]!) * t) as unknown as Paint
const rest = (x: number) => x - Math.floor(x)
const BOTH = [['Left', 1], ['Right', -1]] as const
const armOf = (side: 'Left' | 'Right') => (side + 'Arm') as Seat, foreOf = (side: 'Left' | 'Right') => (side + 'ForeArm') as Seat
const limbOf = (t: Tailor, side: 'Left' | 'Right', what: 'Arm' | 'Forearm'): Tube => t.body.limbs[(side.toLowerCase() + what) as Limb]
const COLOURS = { serendipity: { suit: COMPANION_DEFAULTS.serendipity.outfit, trim: COMPANION_DEFAULTS.serendipity.gloves }, sabrina: { suit: COMPANION_DEFAULTS.sabrina.outfit, trim: COMPANION_DEFAULTS.sabrina.gloves } }
/** One leaf of `long` metres from `at`, along `way`, its flat side to `out`. Three points across, bent along the rib. */
function leaf(at: Vec3, way: Vec3, out: Vec3, long: number, wide: number, paint: (t: number, rib: boolean) => Paint, lobes = 0) {
  const l = Math.hypot(...way), w = way.map(v => v / l) as Vec3, side: Vec3 = [w[1] * out[2] - w[2] * out[1], w[2] * out[0] - w[0] * out[2], w[0] * out[1] - w[1] * out[0]], s = Math.hypot(...side) || 1, rows = lobes ? 7 : 5
  return sheet({ columns: 3, rows, at: (c, r) => { const t = r / (rows - 1), half = wide / 2 * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)) ** 0.8 * (lobes && r % 2 === 0 ? 0.62 : 1), k = (c - 1) * half / s, lift = (c === 1 ? -0.12 : 0.04) * wide + 0.18 * long * t * t; return [0, 1, 2].map(i => at[i]! + w[i]! * long * t + side[i]! * k + out[i]! * lift) as Vec3 }, paint: (c, r) => paint(r / (rows - 1), c === 1) })
}

// ---- Serendipity
const PLUM: Paint = [0.40, 0.21, 0.58, 0.06], LILAC: Paint = [0.72, 0.52, 0.95, 0.3], MINT: Paint = [0.62, 1, 0.86, 0.85], TEAL: Paint = [0.18, 0.60, 0.58, 0.05], MOON: Paint = [0.86, 0.96, 1, 0.7], LEAF: Paint = [0.24, 0.62, 0.44, 0.10], ROSE: Paint = [1, 0.74, 0.92, 0.5]
const vine: Pattern = ({ p, leg, turn, out, side, boot }, ink) => {
  if (boot) { ink.r = 95; ink.g = 53; ink.b = 119; ink.glow = 0; return }
  // Plum above, and by her boots the blue-green of a wood at night.
  const y = p[1], deep = smooth(1.0, 0.4, y); ink.r = 100 - 62 * deep; ink.g = 56 + 34 * deep; ink.b = 140 - 26 * deep; ink.glow = 0
  // One stem winds up the outside of each leg and on up her side; a leaf to the left, a leaf to the right.
  const stem = (leg ? 1.45 : 1.5) + 0.42 * Math.sin(y * 13 + side), across = (turn - stem) * out, far = Math.abs(across), lit = smooth(0.0042, 0.0022, far)
  const step = 0.052, i = Math.floor(y / step), up = (rest(y / step) - 0.5) * step, way = i & 1 ? 1 : -1, lx = across * way, long = 0.034, a = (lx * 0.84 + up * 0.54) / long, b = (up * 0.84 - lx * 0.54), half = 0.0105 * Math.sin(Math.PI * Math.max(0, Math.min(1, a))) ** 0.7
  const on = a > 0 && a < 1 ? smooth(half, half - 0.0025, Math.abs(b)) : 0, rib = on * smooth(0.0016, 0.0007, Math.abs(b))
  if (far < 0.05) { const halo = 0.22 * smooth(0.05, 0, far); ink.r += 40 * halo; ink.g += 170 * halo; ink.b += 130 * halo; ink.glow = 70 * halo }
  if (on) { ink.r += (70 - ink.r) * on; ink.g += (196 - ink.g) * on; ink.b += (150 - ink.b) * on; ink.glow = Math.max(ink.glow, (95 + 110 * rib) * on) }
  if (lit) { ink.r += (150 - ink.r) * lit; ink.g += (255 - ink.g) * lit; ink.b += (214 - ink.b) * lit; ink.glow = Math.max(ink.glow, 225 * lit) }
  // And small stars that have come to look.
  const u = turn * out / 0.041, v = y / 0.041, c = Math.floor(u), k = Math.floor(v), lose = (n: number) => rest(Math.sin(c * 127.1 + k * 311.7 + side * 9.1 + n * 74.7) * 43758.5453)
  if (lose(0) > 0.70 && !on) { const dx = (u - c - 0.3 - 0.4 * lose(1)) * 0.041, dy = (v - k - 0.3 - 0.4 * lose(2)) * 0.041, r = Math.hypot(dx, dy), big = (0.0034 + 0.0026 * lose(3)) * (0.62 + 0.38 * Math.cos(5 * Math.atan2(dy, dx) + 6 * lose(4))), star = smooth(big, big * 0.55, r); ink.r += (255 - ink.r) * star; ink.g += (214 - ink.g) * star; ink.b += (250 - ink.b) * star; ink.glow = Math.max(ink.glow, 210 * star) }
  ink.r = Math.min(255, ink.r); ink.g = Math.min(255, ink.g); ink.b = Math.min(255, ink.b)
}
/** A bellflower that hangs from its stalk, for hair, belt and shoulders. */
function bell(m: Maker, at: Vec3, yaw: number, lean: number, size: number, tone: Paint) {
  m.at(at, yaw, lean, size).lathe([[0.10, 0.02], [0.42, -0.10], [0.52, -0.5], [0.66, -0.82], [0.98, -1]], 10, r => r < 1 ? LEAF : blend(tone, r === 4 ? MOON : tone, 0.6), r => [1, r / 4], { bump: (t, r) => r > 2 ? 1 + 0.13 * Math.cos(t * 5) * (r - 2) : 1 })
  m.ball([0, -0.72, 0], [0.16, 0.24, 0.16], 5, 4, () => [1, 0.94, 0.66, 1], () => [1, 1])
}
/** Where something sits on the round of a shoulder, `a` from her side toward ahead, and which way is out there. */
function shoulder(arm: Tube, s: number, a: number): [at: Vec3, out: Vec3] { const angle = (Math.PI / 2 - a) * s, p = arm.point(0.03, angle, 0.010), q = arm.point(0.03, angle, 0.110); return [p, [0, 1, 2].map(i => (q[i]! - p[i]!) * 10) as Vec3] }
const serendipity: Outfit = {
  name: 'The bellflower', ...COLOURS.serendipity, pattern: vine, medium: AIR,
  cut(t) {
    const { body } = t, { girth, belt } = body, top = belt - 0.022, y0 = girth.from[1], petals = 9, columns = petals * 4, rows = 6, DEEP = 0.25
    const at = (angle: number, y: number, off: number): Vec3 => girth.point((y - y0) / girth.long, angle, off)
    // Nine petals grown together, each with a point that turns up; they stand further out behind her than before the desk.
    const tip = (c: number) => (0.5 + 0.5 * Math.cos(c / 4 * TAU)) ** 1.5, spread = (angle: number) => 0.045 + 0.034 * Math.abs(Math.cos(angle)) + 0.055 * (0.5 - 0.5 * Math.cos(angle))
    const skirt = t.drape({ seat: 'Belt', columns, rows, closed: true,
      at: (c, r) => { const k = r / (rows - 1), angle = c / columns * TAU; return at(angle, top - DEEP * k ** 0.95 * (0.80 + 0.20 * tip(c)) + (r === rows - 1 ? 0.012 * tip(c) : 0), 0.012 + spread(angle) * Math.sin(Math.min(1, k * 1.3) * Math.PI / 2) + 0.022 * tip(c) * k ** 3 - (c % 4 === 2 ? 0.014 * k : 0)) },
      hold: r => [0, 24, 18, 13, 10, 8][r]!,
      paint: (c, r) => { const k = r / (rows - 1), rib = c % 4 === 0; return blend(blend(PLUM, LILAC, smooth(0.1, 0.9, k)), rib ? MINT : LILAC, rib ? 0.25 + 0.65 * k : 0.2) },
      solid: (c, r) => c % 4 === 0 ? 1 : [1, 1, 0.93, 0.86, 0.80, 0.84][r]! })
    // Five sepals over it, and dew that hangs from every point.
    for (let i = 0; i < petals; i++) { const c = i * 4, a = c / columns * TAU, p = at(a, top - DEEP, 0.1), down: Vec3[] = [1, 2, 3].map(k => [p[0], p[1] - 0.034 * k, p[2]]); t.strand({ from: skirt(c, rows - 1), seat: 'Belt', points: down, hold: 2.4, wide: k => k > 0.9 ? 0.017 : k > 0.6 ? 0.012 : 0.0035, paint: k => blend(MINT, MOON, k) }) }
    for (let i = 0; i < petals; i++) { const a = (i + 0.5) / petals * TAU, p = at(a, belt - 0.010, 0.016), q = at(a, belt - 0.10, 0.085), out: Vec3 = [Math.sin(a), 0, Math.cos(a)]; t.wear('Belt', leaf(p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], out, 0.115, 0.062, (k, rib) => blend(LEAF, MINT, rib ? 0.75 : 0.35 * k))) }
    const clasp = new Maker(); bell(clasp, at(0, belt + 0.026, 0.026), 0, 0, 0.042, ROSE); t.wear('Belt', clasp.s)
    // Gossamer: four wings from between her shoulders, wide of her hair. They are sewn on along her back and give with every step.
    const back = body.at.Spine ?? body.at.Spine02 ?? girth.from, high = body.limbs.leftArm.from[1], z = body.at.neck ? body.at.neck[2] - 0.115 : back[2] - 0.115
    for (const [, s] of BOTH) for (const [n, w] of ([{ up: 0.04, far: 0.50, rise: 0.40, wide: 0.34 }, { up: -0.10, far: 0.46, rise: -0.20, wide: 0.24 }] as const).entries()) {
      const ribs = 5, long = 6, root: Vec3 = [s * 0.035, high + w.up - 0.06, z]
      t.drape({ seat: 'Spine', columns: ribs, rows: long,
        at: (c, r) => { const k = r / (long - 1), v = c / (ribs - 1) * 2 - 1, belly = Math.sin(Math.PI * Math.min(1, 0.10 + 0.86 * k)) ** 0.7, bow = v * w.wide * 0.5 * belly; return [root[0] + s * (w.far * k - bow * (n ? 0.5 : 0.35)), root[1] + w.rise * k ** 0.85 + bow - (r ? 0 : -v * 0.012), root[2] - 0.05 * Math.sin(k * Math.PI) - 0.10 * k] },
        hold: r => [0, 50, 32, 20, 14, 10][r]!,
        paint: (c, r) => { const edge = c === 0 || c === ribs - 1 || r === long - 1; return edge ? blend(MINT, MOON, 0.4) : c === 2 ? LILAC : blend(LILAC, MINT, r / long) },
        solid: (c, r) => c === 0 || c === ribs - 1 ? 0.92 : r === 0 ? 0.9 : c === 2 ? 0.72 : 0.36 })
    }
    // A vine round each forearm with its leaves out, a cuff at the wrist, and two bells on each shoulder.
    for (const [side, s] of BOTH) {
      const arm = limbOf(t, side, 'Arm'), fore = limbOf(t, side, 'Forearm'), m = new Maker()
      m.at().tube(Array.from({ length: 15 }, (_, i) => fore.point(0.12 + 0.56 * i / 14, i / 14 * TAU * 1.6 * s, 0.006)), () => 0.0052, 4, () => blend(LEAF, MINT, 0.4), k => [1, k], false); t.wear(foreOf(side), m.s)
      for (let i = 0; i < 5; i++) { const k = (i + 0.6) / 5, a = k * TAU * 1.6 * s, p = fore.point(0.12 + 0.56 * k, a, 0.006), q = fore.point(0.12 + 0.56 * k, a, 0.1), out = [0, 1, 2].map(n => (q[n]! - p[n]!) / 0.094) as Vec3; t.wear(foreOf(side), leaf(p, [0, 1, 2].map(n => -fore.along[n]! + out[n]! * 0.22 + fore.aside[n]! * (i % 2 ? 0.5 : -0.5)) as Vec3, out, 0.056, 0.030, (f, rib) => blend(LEAF, MINT, rib ? 0.7 : 0.3 * f))) }
      t.wear(foreOf(side), band(fore, 0.76, 0.93, 0.006, r => r === 2 || r === 3 ? TEAL : MINT))
      // Petals over the round of her shoulder, one over the next, and a bell that hangs in front.
      for (const [n, a] of [-1.5, 1.5, -0.75, 0.75, 0].entries()) { const [p, out] = shoulder(arm, s, a); t.wear(armOf(side), leaf(p, [0, 1, 2].map(k => arm.along[k]! + out[k]! * (n < 4 ? 0.42 : 0.34)) as Vec3, out, n < 4 ? 0.125 : 0.14, 0.088, (k, rib) => blend(n % 2 ? PLUM : LILAC, rib ? MINT : MOON, rib ? 0.5 + 0.4 * k : 0.55 * k ** 2))) }
      const flowers = new Maker(), [f] = shoulder(arm, s, 1.1); bell(flowers, [f[0] + s * 0.012, f[1] + 0.018, f[2] + 0.028], 0.3 * s, s * 0.35, 0.046, ROSE); t.wear(armOf(side), flowers.s)
    }
    // A garland over her curls, from ear to ear, and one moth that has mistaken it for the real thing.
    const wide = 0.115, foot = (u: number): Vec3 => { const x = (u - 0.5) * 2 * wide; return [x, body.crown(x, -0.015) - 0.014 - 0.03 * (2 * u - 1) ** 2, -0.015] }
    const garland = new Maker(); garland.at().tube(Array.from({ length: 11 }, (_, i) => foot(i / 10)), () => 0.0075, 5, () => LEAF, k => [1, k], false); t.wear('Head', garland.s)
    for (let i = 0; i < 7; i++) {
      const u = (i + 0.5) / 7, f = foot(u), m = new Maker(); bell(m, [f[0], f[1] + 0.034, f[2] + (i % 2 ? 0.012 : -0.008)], i * 1.7, -(u - 0.5) * 2.4, i === 3 ? 0.040 : 0.032, [LILAC, MOON, ROSE][i % 3]!); t.wear('Head', m.s)
      for (const d of [-1, 1]) t.wear('Head', leaf([f[0], f[1], f[2]], [(u - 0.5) * 2 + d * 0.5, 0.75, d * 0.55 - 0.2], [0, 0.6, d], 0.048, 0.024, (k, rib) => blend(LEAF, MINT, rib ? 0.6 : 0.35 * k)))
    }
    const sat = foot(0.80), moth: Vec3 = [sat[0] + 0.012, sat[1] + 0.056, sat[2]]
    for (const d of [-1, 1]) t.wear('Head', leaf(moth, [d * 0.55 + 0.2, 0.9, -0.35 * d], [0.2, 0.2, 1], 0.062, 0.05, (k, rib) => blend(MOON, MINT, rib ? 0 : k)))
  },
}

// ---- Sabrina
const WINE: Paint = [0.44, 0.08, 0.14, 0.02], CRIMSON: Paint = [0.78, 0.16, 0.16, 0.14], EMBER: Paint = [0.98, 0.46, 0.14, 0.34], GOLD: Paint = [0.95, 0.69, 0.28, 0.22], FIRE: Paint = [1, 0.84, 0.46, 0.8], GARNET: Paint = [0.90, 0.10, 0.20, 0.55]
const damask: Pattern = ({ p, leg, turn, boot }, ink) => {
  if (boot) { ink.r = 123; ink.g = 33; ink.b = 45; ink.glow = 0; return }
  // A net of gold as brocade has, a whole number of meshes round each leg, with a leaf in each; it thins out above her belt.
  const y = p[1], many = leg ? 7 : 11, u = turn / TAU * many, v = y / 0.088, g = Math.cos(TAU * u) + Math.cos(TAU * v), there = leg ? 1 : smooth(1.30, 1.04, y)
  const line = smooth(0.13, 0.05, Math.abs(g)), second = 0.5 * smooth(0.05, 0.02, Math.abs(Math.abs(g) - 0.30)), a = g > 0 ? rest(u + 0.5) - 0.5 : rest(u) - 0.5, b = g > 0 ? rest(v + 0.5) - 0.5 : rest(v) - 0.5, r = Math.hypot(a, b), turned = Math.atan2(a, b)
  const edge = 0.125 + 0.10 * Math.abs(Math.cos(turned * 2.5)) ** 0.7 + 0.03 * Math.cos(turned), on = smooth(edge, edge - 0.03, r), rib = on * smooth(0.18, 0.05, Math.abs(Math.sin(turned * 2.5))) * smooth(0.02, 0.05, r), warm = 0.5 + 0.5 * Math.sin(Math.floor(u + 0.5) * 2.1 + Math.floor(v + 0.5) * 3.7)
  ink.r = 123 - 22 * there; ink.g = 33 - 9 * there; ink.b = 45 - 8 * there; ink.glow = 0
  const lay = (k: number, r_: number, g_: number, b_: number, glow: number) => { ink.r += (r_ - ink.r) * k; ink.g += (g_ - ink.g) * k; ink.b += (b_ - ink.b) * k; ink.glow = Math.max(ink.glow, glow * k) }
  lay(on * there, 176 + 50 * warm, 52 + 62 * warm, 34, 30 + 45 * warm); lay(Math.max(line, second) * there * 0.85, 232, 172, 84, 62); lay(rib * there, 255, 212, 120, 150)
}
const turnedLeaf = (which: number) => (k: number, rib: boolean): Paint => rib ? blend(GOLD, FIRE, k) : blend([WINE, CRIMSON, EMBER][which % 3]!, [CRIMSON, EMBER, FIRE][which % 3]!, k)
const sabrina: Outfit = {
  name: 'The autumn queen', ...COLOURS.sabrina, pattern: damask, gloves: { color: '#7b212d', up: 0.62 }, medium: AIR,
  cut(t) {
    const { body } = t, { girth, belt } = body, top = belt - 0.026, y0 = girth.from[1], columns = 31, rows = 8, from = 0.92
    const at = (angle: number, y: number, off: number): Vec3 => girth.point((y - y0) / girth.long, angle, off)
    // Her train is one leaf after another: gold ribs, and between them an edge that is cut in, as a maple's is.
    const angle = (c: number) => from + (TAU - 2 * from) * c / (columns - 1), ray = (c: number) => c % 5 === 0, behind = (c: number) => smooth(0, 1, 1 - Math.abs(angle(c) - Math.PI) / (Math.PI - from)), cut = (c: number) => [1.08, 0.86, 0.97, 0.88, 0.94][c % 5]!
    const train = t.drape({ seat: 'Belt', columns, rows,
      at: (c, r) => { const k = r / (rows - 1), long = (0.28 + 0.40 * behind(c)) * (1 + (cut(c) - 1) * k), y = top - long * k; return at(angle(c), Math.max(y, y0 + 0.12), 0.012 + (0.02 + 0.19 * behind(c)) * k ** 1.2 + (ray(c) ? 0.012 : c % 5 === 2 || c % 5 === 3 ? -0.006 : 0) * k).map((v, i) => i === 1 ? y : v) as Vec3 },
      hold: r => [0, 26, 16, 10, 7, 5, 4, 3.6][r]!,
      paint: (c, r) => { const k = r / (rows - 1), which = Math.floor(c / 5); return ray(c) ? blend(GOLD, FIRE, k) : r === rows - 1 ? FIRE : blend(blend(WINE, CRIMSON, smooth(0, 0.5, k)), which % 2 ? EMBER : GOLD, (which % 2 ? 0.85 : 0.55) * smooth(0.35, 1, k)) },
      solid: (c, r) => ray(c) ? 1 : 1 - 0.16 * smooth(0.3, 0.9, r / (rows - 1)) })
    // Loose ones that have only just let go.
    for (const [i, c] of [2, 7, 12, 15, 18, 23, 28].entries()) { const a = angle(c), k0 = 5 / (rows - 1), p = at(a, Math.max(y0 + 0.12, top - (0.28 + 0.4 * behind(c)) * k0), 0.05 + 0.12 * behind(c)), y = top - (0.28 + 0.4 * behind(c)) * k0; t.strand({ from: train(c, 5), seat: 'Belt', points: [1, 2, 3, 4, 5].map(k => [p[0] + (p[0] - girth.from[0]) * 0.05 * k, y - 0.05 * k, p[2] + (p[2] - girth.from[2]) * 0.05 * k] as Vec3), hold: 1.6, wide: k => [0.004, 0.004, 0.012, 0.062, 0.046, 0.002][Math.round(k * 5)]!, paint: k => blend(GOLD, [EMBER, CRIMSON, FIRE][i % 3]!, smooth(0.3, 0.6, k)) }) }
    // At her hips a row of whole ones, one over the next, and a clasp of three round a garnet.
    for (let i = 0; i < 12; i++) { const a = from - 0.12 + (TAU - 2 * from + 0.24) * i / 11, p = at(a, belt - 0.008, 0.012), q = at(a, belt - 0.12, 0.05), tilt = 0.3 * Math.sin(i * 2.3), out: Vec3 = [Math.sin(a), 0.15, Math.cos(a)]; t.wear('Belt', leaf(p, [q[0] - p[0] + tilt * Math.cos(a) * 0.1, q[1] - p[1], q[2] - p[2] - tilt * Math.sin(a) * 0.1], out, 0.125, 0.088, turnedLeaf(i), 1)) }
    const clasp = at(0, belt, 0.014), stone = new Maker(); for (const d of [-0.95, 0, 0.95]) t.wear('Belt', leaf(clasp, [Math.sin(d), Math.cos(d) * (d ? 0.75 : 1), 0], [0, 0, 1], 0.062, 0.044, (k, rib) => rib ? FIRE : blend(GOLD, EMBER, k * 0.4), 1))
    stone.at().ball([clasp[0], clasp[1], clasp[2] + 0.008], [0.015, 0.018, 0.010], 10, 6, () => GARNET, () => [1, 0]); t.wear('Belt', stone.s)
    // A choker with an acorn on it.
    const { neck } = body.limbs, acorn = new Maker(), drop = neck.point(0.2, 0, 0.014); t.wear('neck', band(neck, 0.18, 0.4, 0.004, () => GOLD, 16))
    acorn.at([drop[0], drop[1] - 0.018, drop[2]]).ball([0, 0, 0], [0.0105, 0.015, 0.0105], 9, 6, () => [0.98, 0.78, 0.42, 0.5], () => [1, 0]).lathe([[0.0135, 0.003], [0.0125, 0.010], [0.006, 0.0155], [0.001, 0.021]], 9, () => [0.52, 0.27, 0.15, 0], () => [1, 0]); t.wear('neck', acorn.s)
    for (const [side, s] of BOTH) {
      const arm = limbOf(t, side, 'Arm'), fore = limbOf(t, side, 'Forearm')
      t.wear(armOf(side), band(arm, 0.6, 0.70, 0.005, r => r === 2 || r === 3 ? GOLD : FIRE)); t.wear(foreOf(side), band(fore, 0.86, 0.93, 0.005, () => GOLD))
      // Leaves for a mantle on her shoulders, one over the next, and three down the outside of each glove.
      for (const [i, a] of [-1.7, 1.7, -0.95, 0.95, -0.3, 0.42].entries()) { const [p, out] = shoulder(arm, s, a); t.wear(armOf(side), leaf(p, [0, 1, 2].map(k => arm.along[k]! + out[k]! * (0.38 + 0.05 * (i % 2))) as Vec3, out, 0.128 + 0.012 * (i % 3), 0.100, turnedLeaf(i + 1), 1)) }
      for (let i = 0; i < 3; i++) { const p = fore.point(0.22 + 0.2 * i, 1.9 * s, 0.004), q = fore.point(0.22 + 0.2 * i, 1.9 * s, 0.1), out = [0, 1, 2].map(n => (q[n]! - p[n]!) / 0.096) as Vec3; t.wear(foreOf(side), leaf(p, [0, 1, 2].map(n => -fore.along[n]! + out[n]! * 0.28) as Vec3, out, 0.125 - 0.014 * i, 0.086 - 0.008 * i, turnedLeaf(i + 1), 1)) }
    }
    // Antlers, gilded, with a few leaves that would not leave her and garnets where they fork.
    const foot = (s: number): Vec3 => [s * 0.062, body.crown(s * 0.062, -0.03) - 0.024, -0.03], crown = new Maker(); crown.at()
    for (const s of [-1, 1]) {
      const f = foot(s), beam = [[0, 0, 0], [0.022, 0.055, -0.012], [0.062, 0.105, -0.022], [0.098, 0.165, -0.016], [0.104, 0.235, 0.004]].map(([a, b, c]) => [f[0] + s * a!, f[1] + b!, f[2] + c!] as Vec3), gilt = (k: number): Paint => blend(GOLD, FIRE, k ** 1.5)
      crown.tube(beam, k => 0.0108 * (1 - 0.72 * k), 6, gilt, k => [1, k])
      for (const [i, a, b, c, l] of [[1, -0.10, 0.92, 0.36, 0.075], [2, 0.95, 0.42, 0.05, 0.080], [2, -0.42, 0.95, -0.1, 0.085], [3, 0.90, 0.60, -0.1, 0.066], [3, -0.5, 0.9, 0.2, 0.06]] as const) { const o = beam[i]!, w = [s * a, b, c] as const, tine = (k: number): Vec3 => [o[0] + w[0] * l * k, o[1] + w[1] * l * k + 0.12 * l * k * k, o[2] + w[2] * l * k]; crown.tube([tine(0), tine(0.55), tine(1)], k => 0.0066 * (1 - 0.7 * k), 5, gilt, k => [1, k], false) }
      for (const i of [1, 3]) crown.ball(beam[i]!, [0.0115, 0.0115, 0.0115], 7, 5, () => GARNET, () => [1, 1])
      for (const [i, w, n] of [[1, [s * 0.9, 0.2, 0.5], 0], [2, [-s * 0.4, 0.3, 0.9], 1], [3, [s * 0.6, -0.4, 0.6], 2]] as const) t.wear('Head', leaf(beam[i]!, [...w], [0.2 * s, 0.4, 1], 0.056, 0.042, turnedLeaf(n), 1))
    }
    t.wear('Head', crown.s)
    // Under them a wreath, so that nobody sees where they begin.
    for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9 * 2 - 1, x = u * 0.105, f: Vec3 = [x, body.crown(x, -0.028) - 0.02 - 0.02 * u * u, -0.028]; t.wear('Head', leaf(f, [u * 1.1, 0.72, i % 2 ? 0.55 : -0.25], [0, 0.3, i % 2 ? 1 : -1], 0.06, 0.046, turnedLeaf(i), 1)) }
    t.wear('Head', fin({ rays: 5, rows: 3, base: u => [(u - 0.5) * 0.09, body.crown((u - 0.5) * 0.09, -0.02) - 0.02, -0.02], way: u => [(u - 0.5) * 1.3, 1, 0], long: u => 0.05 + 0.03 * Math.cos((u - 0.5) * Math.PI), between: 0.55, paint: (k, r) => blend(GOLD, r ? FIRE : EMBER, k) }))
  },
}

/** For `ResidentDjs`: what each of them wears here. */
export const FAERIE_COSTUME: Costume = { serendipity, sabrina }
