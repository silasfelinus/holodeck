// Where the squad shooters happen, and who is in them (owner direction
// 2026-12-22): the oasis's back beach, the zoo after closing, the long room
// at the Velvet Nebula, and a terrace of the casino on Ione's shoulder.
// People stand on the floor facing -z; places run away along +z, laid out by
// skirmish.ts so what looks solid is. Pure.
import { GOLD, Glowing, INK, STEEL, eyes, person } from './figures.ts'
import { palm } from './fleet.ts'
import { COVER, arena } from './skirmish.ts'
import type { ArenaId } from './skirmish.ts'
import { clamp, fbm, hex, mix, noise, seeded, times } from './sculpt.ts'
import type { MeshData, Paint, Rgb, Sculpt, Vec3 } from './sculpt.ts'

const WHITE: Rgb = [0.95, 0.95, 0.93], steps = (n: number, a = 0, b = 1) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1))
const shade = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k]
const grain = (a: string, b: string, k: number, seed = 0): Paint => p => mix(hex(a), hex(b), noise(times(p, k), seed))
const planks = (a: string, b: string): Paint => p => mix(hex(a), hex(b), noise([p[0] * 2, p[1] * 16, p[2] * 2], 3))

// ----- People -----
/** Something that looks alarming and only makes you sleepy. */
const napper = (g: Glowing, at: Vec3) => { const s = g.s; s.within({ at }, () => { s.box([0.07, 0.09, 0.26], [0, 0, 0], hex('#5a4a6a'), { round: 0.025 }).box([0.045, 0.12, 0.05], [0, -0.09, 0.07], INK, { round: 0.015 }).within({ at: [0, 0.01, -0.2], pitch: Math.PI / 2 }, () => s.cylinder(0.05, 0.028, 0.16, [0, 0, 0], STEEL, 10)); g.glow(() => s.ball(0.03, [0, 0.01, -0.29], [1, 0.55, 0.3], 5, 8)) }) }
const HANDS: readonly [Vec3, Vec3] = [[-0.25, 1.24, -0.34], [-0.12, 1.2, -0.42]]
const FOES: Readonly<Record<ArenaId, (g: Glowing, boss: boolean) => void>> = {
  // Water raiders: raincoats, goggles, and a tank they mean to fill.
  oasis(g, boss) {
    const s = g.s, coat = hex(boss ? '#c4822a' : '#8a7a3a'), hip = person(s, { skin: hex('#c98f6a'), top: coat, legs: hex('#4a3f2a'), hair: hex('#3a2a1a'), arms: HANDS })
    s.lathe([[0.34, -0.5], [0.24, 0.05], [0.17, 0.12]], [0, hip, 0], coat, 14).box([0.3, 0.44, 0.17], [0, hip + 0.28, 0.24], hex('#4f8fa8'), { round: 0.07 }).tube([[0.1, hip + 0.45, 0.26], [0.26, hip + 0.5, 0.1], [0.12, hip + 0.6, -0.1]], 0.022, INK, 6)
    s.box([0.25, 0.09, 0.07], [0, hip + 0.7, -0.115], INK, { round: 0.03 }); g.glow(() => { for (const x of [-0.055, 0.055]) s.ball([0.042, 0.036, 0.02], [x, hip + 0.7, -0.152], [0.35, 0.9, 1], 6, 9) })
    if (boss) { s.cylinder(0.3, 0.3, 0.02, [0, hip + 0.82, 0.01], hex('#2f4a6a'), 20).cylinder(0.15, 0.13, 0.15, [0, hip + 0.9, 0.01], hex('#2f4a6a'), 16); s.ball(0.035, [0, hip + 0.9, -0.14], GOLD, 6, 8) } else s.ball([0.135, 0.09, 0.14], [0, hip + 0.79, 0.02], coat, 7, 12)
  },
  // Poachers: khaki, a hat, and a moustache each.
  zoo(g, boss) {
    const s = g.s, hip = person(s, { skin: hex('#e0ac8c'), top: hex(boss ? '#8c4a2a' : '#b59a62'), legs: hex('#8a744a'), hair: hex('#6b4a2a'), arms: HANDS }), hat = hex(boss ? '#5a2f1f' : '#d9c79a')
    s.cylinder(0.25, 0.22, 0.03, [0, hip + 0.79, 0], hat, 20).ball([0.16, 0.14, 0.17], [0, hip + 0.8, 0.01], hat, 8, 14)
    for (const x of [-1, 1]) s.tube([[0, hip + 0.645, -0.13], [x * 0.06, hip + 0.64, -0.135], [x * 0.11, hip + 0.665, -0.1]], t => 0.022 - 0.014 * t, hex(boss ? '#e9e3d2' : '#5a3a1f'), 6)
    for (const x of [-0.1, 0.1]) s.box([0.09, 0.09, 0.02], [x, hip + 0.32, -0.165], hex('#8a744a'), { round: 0.01 })
    s.tube([[0.18, hip - 0.1, 0.18], [0.24, hip + 0.95, 0.2]], 0.014, hex('#6b4522'), 5).within({ at: [0.24, hip + 1.08, 0.2], pitch: Math.PI / 2 }, () => s.torus(0.13, 0.012, [0, 0, 0], STEEL, 16, 5)); if (boss) s.box([0.05, 0.3, 0.02], [0, hip + 0.36, -0.19], hex('#c4203c'), { round: 0.01 })
  },
  // Hired necks. The head is an afterthought.
  velvet(g, boss) {
    const s = g.s, suit = hex(boss ? '#5a1f3a' : '#23232e'), skin = hex('#b98a9a')
    for (const x of [-1, 1]) { s.tube([[x * 0.12, 0.8, 0], [x * 0.14, 0.42, -0.02], [x * 0.14, 0.06, 0]], 0.1, suit, 8).box([0.13, 0.09, 0.27], [x * 0.14, 0.05, -0.05], INK, { round: 0.03 }); const hand: Vec3 = x < 0 ? [-0.27, 1.16, -0.38] : [0.02, 1.12, -0.42]; s.tube([[x * 0.32, 1.28, 0], [x * 0.42, 1.02, -0.06], hand], t => 0.1 - 0.035 * t, suit, 8).ball(0.065, hand, skin, 6, 9) }
    s.lathe([[0.2, 0], [0.25, 0.18], [0.38, 0.44], [0.3, 0.58], [0.16, 0.62]], [0, 0.78, 0], suit, 18).ball([0.21, 0.21, 0.19], [0, 1.4, 0], skin, 9, 14).ball([0.12, 0.13, 0.12], [0, 1.57, -0.03], skin, 8, 12).box([0.09, 0.3, 0.02], [0, 1.18, -0.29], hex(boss ? '#ffcf66' : '#c4325f'), { round: 0.01 })
    s.box([0.23, 0.05, 0.05], [0, 1.595, -0.13], INK, { round: 0.015 }); for (const x of [-1, 1]) s.ball(0.03, [x * 0.125, 1.57, -0.02], skin, 5, 7)
    if (boss) { s.torus(0.23, 0.018, [0, 1.28, -0.04], GOLD, 24, 6).ball(0.05, [0, 1.22, -0.27], GOLD, 7, 10); s.ball([0.13, 0.05, 0.13], [0, 1.68, 0], hex('#2a1a1a'), 6, 12) } else s.box([0.05, 0.02, 0.05], [0, 1.7, 0], INK)
  },
  // Loan sharks.
  casino(g, boss) {
    const s = g.s, suit = hex(boss ? '#e9e3d2' : '#2f3f6a'), hip = 0.86, skin: Paint = (_p, n) => mix(hex('#e6ecf0'), hex('#5f7485'), clamp(0.55 + n[1] * 0.9))
    for (const x of [-1, 1]) { s.tube([[x * 0.1, hip, 0], [x * 0.12, 0.44, -0.02], [x * 0.12, 0.06, 0]], 0.085, suit, 8).box([0.11, 0.08, 0.25], [x * 0.12, 0.05, -0.05], INK, { round: 0.03 }); const hand = HANDS[x < 0 ? 0 : 1]!; s.tube([[x * 0.21, hip + 0.42, 0], [x * 0.31, hip + 0.2, 0.02], hand], 0.062, suit, 8).ball([0.06, 0.035, 0.075], hand, hex('#5f7485'), 6, 8) }
    s.lathe([[0.17, 0], [0.19, 0.2], [0.23, 0.42], [0.12, 0.52]], [0, hip, 0], suit, 16).box([0.06, 0.28, 0.02], [0, hip + 0.3, -0.19], hex('#ffcf40'), { round: 0.008 })
    s.ball([0.16, 0.17, 0.3], [0, hip + 0.7, -0.05], skin, 12, 18).within({ at: [0, hip + 0.9, 0.07], pitch: 0.45 }, () => s.lathe([[0.09, -0.08], [0.05, 0.08], [0, 0.17]], [0, 0, 0], hex('#5f7485'), 10))
    s.ball([0.11, 0.045, 0.11], [0, hip + 0.62, -0.2], hex('#6b1f2a'), 6, 12); for (let i = 0; i < 9; i++) { const a = -1.1 + i * 0.275; s.within({ at: [Math.sin(a) * 0.115, hip + 0.645, -0.2 - Math.cos(a) * 0.115], roll: Math.PI }, () => s.lathe([[0.016, 0], [0, 0.045]], [0, 0, 0], WHITE, 5)) }
    for (const x of [-1, 1]) s.ball(0.028, [x * 0.135, hip + 0.755, -0.14], WHITE, 6, 8).ball(0.017, [x * 0.152, hip + 0.755, -0.152], INK, 5, 7)
    if (boss) { s.cylinder(0.2, 0.2, 0.02, [0, hip + 0.87, -0.06], INK, 18).cylinder(0.12, 0.13, 0.22, [0, hip + 0.98, -0.06], INK, 16).cylinder(0.133, 0.133, 0.04, [0, hip + 0.9, -0.06], hex('#c4203c'), 16) }
  },
}
export function foeMesh(id: ArenaId, boss = false): MeshData { const g = new Glowing(); FOES[id](g, boss); napper(g, id === 'velvet' ? [-0.27, 1.2, -0.44] : [-0.25, 1.28, -0.4]); return g.s.mesh }
/** Who comes with you: Marjoram, who cooks, in a colander; and Bix, who is mostly a filing cabinet. */
export function mateMesh(which: 0 | 1): MeshData {
  const g = new Glowing(), s = g.s
  if (which === 0) {
    const hip = person(s, { skin: hex('#8a5a3c'), top: hex('#e9e3d2'), legs: hex('#3a4a6a'), hair: hex('#d9d4cc'), arms: HANDS })
    s.sheet(steps(9), steps(7), (u, v) => { const a = -Math.PI * (0.12 + 0.76 * u); return [Math.cos(a) * (0.215 + 0.05 * v), hip + 0.34 - v * 0.62, Math.sin(a) * (0.215 + 0.05 * v)] }, hex('#d9425f'), { out: p => [p[0], 0, p[2]] })
    s.ball([0.165, 0.125, 0.17], [0, hip + 0.79, 0.01], p => (Math.floor((p[0] + 1) * 26) + Math.floor((p[2] + 1) * 26)) % 2 ? shade(STEEL, 1.1) : shade(STEEL, 0.55), 16, 30); s.torus(0.165, 0.013, [0, hip + 0.775, 0.01], STEEL, 24, 5)
  } else {
    s.box([0.44, 0.92, 0.4], [0, 0.88, 0], hex('#4f8f7a'), { round: 0.03 }); for (const y of [0.62, 0.9, 1.18]) s.box([0.38, 0.23, 0.02], [0, y, -0.2], hex('#6bb39a'), { round: 0.012 }).box([0.12, 0.025, 0.03], [0, y + 0.03, -0.22], STEEL, { round: 0.008 }); s.box([0.38, 0.23, 0.03], [0, 0.9, 0.2], WHITE, { round: 0.012 })
    s.tube([[0, 0.44, 0], [0, 0.22, 0]], 0.05, STEEL, 7).within({ at: [0, 0.17, 0], roll: Math.PI / 2 }, () => s.torus(0.12, 0.05, [0, 0, 0], INK, 20, 8)).tube([[0, 1.34, 0], [0, 1.46, 0]], 0.04, STEEL, 6).box([0.32, 0.2, 0.24], [0, 1.54, 0], hex('#6bb39a'), { round: 0.05 })
    g.glow(() => { for (const x of [-0.07, 0.07]) s.ball(0.035, [x, 1.55, -0.12], hex('#fff0a0'), 6, 8); s.ball(0.03, [0.1, 1.74, 0], [1, 0.4, 0.3], 5, 7) }); s.tube([[0.1, 1.62, 0], [0.1, 1.72, 0]], 0.01, STEEL, 4)
    for (const x of [-1, 1]) s.tube([[x * 0.22, 1.2, 0], [x * 0.36, 1.05, -0.05], x < 0 ? [-0.25, 1.24, -0.34] : [0.3, 1, -0.3]], 0.035, STEEL, 6)
  }
  napper(g, [-0.25, 1.28, -0.4])
  return s.mesh
}
/** What sleeping looks like from across the room. */
export function snoreMesh(): MeshData { const g = new Glowing(), s = g.s; g.glow(() => { for (const [x, y, k] of [[0, 0, 0.6], [0.16, 0.24, 0.85], [0.38, 0.55, 1.15]] as const) s.within({ at: [x, y, 0], scale: k }, () => { for (const side of [-1, 1]) s.box([0.22, 0.045, 0.03], [0, side * 0.1, 0], [0.75, 0.9, 1]); s.within({ at: [0, 0, 0], roll: 0.74 }, () => s.box([0.25, 0.045, 0.03], [0, 0, 0], [0.75, 0.9, 1])) }) }); return s.mesh }

// ----- Places -----
/** Where your cover's top is, and a spot's: anything built on one stays inside this. */
type Cover = (g: Glowing, wide: number, tall: number, deep: number, i: number) => void
function solids(g: Glowing, id: ArenaId, own: Cover, theirs: Cover) { arena(id).blocks.forEach((b, i) => g.s.within({ at: [b.at[0], 0, b.at[2]] }, () => (b.size[1] === COVER.height ? own : theirs)(g, b.size[0], b.size[1], b.size[2], i))) }
const FLOOR_Z = [-5, 43] as const
function floor(s: Sculpt, half: number, paint: Paint, rise: (x: number, z: number) => number = () => 0, nx = 33, nz = 73) { s.sheet(steps(nx, -half, half), steps(nz, ...FLOOR_Z), (x, z) => [x, rise(x, z), z], paint, { out: () => [0, 1, 0] }) }
const pebble = (s: Sculpt, at: Vec3, r: number, tone: Rgb, seed: number) => s.ball([r, r * 0.7, r * 0.9], at, p => shade(tone, 0.75 + 0.5 * noise(times(p, 2.2), seed)), 9, 14, { bump: d => 0.22 * noise(times(d, 2.4), seed) - 0.1 })

const PLACES: Readonly<Record<ArenaId, (g: Glowing) => void>> = {
  oasis(g) {
    const s = g.s, random = seeded(5), dune = (x: number, z: number) => { const side = Math.max(0, Math.abs(x) - 7.6), end = Math.max(0, z - 38) + Math.max(0, -2.5 - z); return 0.055 * side * side * (0.8 + 0.5 * noise([z * 0.16, x > 0 ? 4 : 9, 0], 1)) + 0.05 * end * end }
    floor(s, 17, (p, n) => mix(hex('#a8814f'), hex('#f0d29a'), clamp(0.3 + 0.35 * noise([p[0] * 0.8, 0, p[2] * 0.8], 2) + 0.25 * Math.sin(p[2] * 5 + 3 * noise([p[0] * 0.5, 0, p[2] * 0.5], 3)) * 0.4 + 0.25 * n[1])), dune, 43, 97)
    // A stream they would like to own.
    g.glow(() => s.sheet(steps(81, -5, 38), steps(5, -1, 1), (z, v) => [4.2 * Math.sin(z * 0.17 + 0.8) + v * (0.75 + 0.2 * Math.sin(z * 0.6)), 0.018, z], p => mix(hex('#1787a0'), hex('#9ffcf2'), clamp(fbm([p[0] * 1.5, 0, p[2] * 1.1], 2) * 1.3 - 0.15)), { flat: [0, 1, 0] }))
    for (let i = 0; i < 17; i++) { const side = i % 2 ? 1 : -1, z = -2 + i * 2.55; palm(s, [side * (8.3 + random() * 1.6), 0.1, z], 3.6 + random() * 1.9, side * -(0.3 + random() * 0.7)) }
    for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1; pebble(s, [side * (7.3 + random() * 1.6), 0.1, -2 + random() * 41], 0.2 + random() * 0.5, hex('#c79a66'), i) }
    const towels = [hex('#ff5fa2'), hex('#ffcf40'), hex('#3a8f9c'), WHITE]
    solids(g, 'oasis', (_g, w, h, d, i) => { for (let row = 0; row < 4; row++) for (let k = 0; k < 4 - row % 2; k++) { const wide = w / 4; s.ball([wide * 0.56, h / 7.2, d * 0.54], [(k - (3 - row % 2) / 2) * wide, h * (row + 0.5) / 4, 0], p => shade(hex('#c9ab78'), 0.7 + 0.45 * noise(times(p, 5), row)), 7, 12) } s.box([0.62, 0.03, d * 1.05], [0.3 * (i % 3 - 1), h + 0.005, 0], towels[i % 4]!, { round: 0.01 }).box([0.62, 0.55, 0.025], [0.3 * (i % 3 - 1), h - 0.27, -d * 0.55], towels[i % 4]!, { round: 0.01 }) },
      (_g, w, h, d, i) => { if (i % 2) for (const x of [-1, 0, 1]) { s.cylinder(w * 0.17, w * 0.17, h, [x * w * 0.34, h / 2, 0], [hex('#3f7f9a'), hex('#c4602a'), hex('#5f8f4a')][(i + x + 3) % 3]!, 16); for (const y of [0.25, 0.75]) s.torus(w * 0.172, 0.018, [x * w * 0.34, h * y, 0], STEEL, 18, 5) } else s.box([w, h * 0.5, d], [0, h * 0.25, 0], planks('#7a4f2a', '#b5814a'), { round: 0.02 }).box([w * 0.8, h * 0.48, d * 0.9], [0.1, h * 0.75, 0], planks('#6b4522', '#a5713f'), { round: 0.02 }).box([w * 0.3, 0.16, 0.01], [0, h * 0.28, -d / 2 - 0.005], hex('#9ffcf2')) })
    // The tanker, with its hose already in.
    s.within({ at: [1, 0, 39.5], yaw: -0.18 }, () => { s.within({ at: [0, 2.3, 0], roll: Math.PI / 2 }, () => { s.cylinder(1.6, 1.6, 9, [0, 0, 0], (_p, n) => mix(shade(STEEL, 0.55), WHITE, clamp(0.4 + n[1] * 0.6)), 28); for (const y of [-3, 0, 3]) s.torus(1.62, 0.07, [0, y, 0], STEEL, 28, 6) }); s.box([2, 2.3, 2.4], [-6, 1.7, 0], hex('#c4602a'), { round: 0.2 }).box([0.1, 0.8, 1.9], [-6.98, 2.2, 0], hex('#2f4a6a')); for (const x of [-6, -3, 2, 3.6]) for (const z of [-1.3, 1.3]) s.within({ at: [x, 0.6, z], pitch: Math.PI / 2 }, () => s.torus(0.45, 0.2, [0, 0, 0], INK, 20, 8)); s.tube([[0, 1.2, -1.5], [-1, 0.4, -2.4], [-2.4, 0.15, -3.2], [-3, 0.05, -4.6]], 0.14, hex('#2f5a3a'), 9) })
    g.glow(() => { for (let i = 0; i < 22; i++) for (const side of [-1, 1]) s.ball(0.055, [side * (6.9 + 0.35 * Math.sin(i * 2)), 2.6 - 0.35 * Math.sin((i % 4) / 4 * Math.PI), i * 1.85 - 2], [GOLD, hex('#ff5fa2'), hex('#9ffcf2')][i % 3]!, 4, 6) })
  },
  zoo(g) {
    const s = g.s, random = seeded(8), leaf: Paint = (p, n) => mix(hex('#1f4a2f'), hex('#6fae5a'), clamp(0.2 + 0.4 * n[1] + 0.5 * noise(times(p, 3.4), 2)))
    floor(s, 13, p => { const x = Math.abs(p[0]), path = x < 6.9; return path ? mix(hex('#a8946b'), hex('#d9c79a'), clamp(0.7 * noise([p[0] * 1.2, 0, p[2] * 1.2], 2) + (Math.abs(p[0] % 1.6) < 0.09 || Math.abs((p[2] + 20) % 1.6) < 0.09 ? -0.25 : 0.2))) : mix(hex('#2f5a34'), hex('#5f8f4a'), noise(times(p, 1.5), 4)) }, undefined, 66, 121)
    // Hedges, and the enclosures over them.
    for (const side of [-1, 1]) for (let i = 0; i < 16; i++) s.ball([0.95, 1 + random() * 0.5, 1.7], [side * (7.9 + random() * 0.3), 0.75, -3 + i * 2.9], leaf, 9, 14, { bump: d => 0.16 * noise(times(d, 5), i) })
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1, x = side * 11.4, z = 1 + i * 5, r = 2.5, tone = [hex('#d98a4a'), hex('#8f7fd9'), hex('#5fae8c'), hex('#d9627f')][i % 4]!, fur: Paint = p => mix(shade(tone, 0.65), tone, noise(times(p, 3), 2))
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI; s.tube(steps(13).map((t): Vec3 => { const b = Math.PI * t; return [x + Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r * 1.35, z + Math.sin(a) * Math.cos(b) * r] }), 0.035, STEEL, 5) }
      g.glow(() => s.disc(r * 0.95, [x, 0.03, z], shade(tone, 0.5), { segments: 20 }))
      s.within({ at: [x, 0, z], yaw: side * 1.2 }, () => { if (i % 2) { s.ball([0.7, 0.62, 1], [0, 1.5, 0.2], fur, 10, 14).tube([[0, 1.7, -0.5], [0, 2.6, -0.9], [0, 3, -1.1]], t => 0.24 - 0.08 * t, fur, 9).ball([0.2, 0.2, 0.36], [0, 3.1, -1.3], fur, 8, 12); eyes(s, 3.2, -1.45, 0.14, 0.07); for (const a of [-0.35, 0.35]) for (const b of [-0.4, 0.8]) s.tube([[a, 1.2, b], [a, 0, b]], 0.12, shade(tone, 0.6), 7) } else { s.lathe([[1, 0], [1.15, 0.6], [0.8, 1.5], [0.3, 1.9], [0, 1.95]], [0, 0, 0], fur, 20); eyes(s, 1.35, -0.85, 0.28, 0.17); s.tube([[-0.25, 0.95, -1.02], [0, 0.88, -1.08], [0.25, 0.95, -1.02]], 0.03, INK, 5) } })
    }
    solids(g, 'zoo', (_g, w, h, d, i) => { s.box([w, h * 0.68, d], [0, h * 0.34, 0], grain('#8f8a80', '#c9c2b2', 3, i), { round: 0.05 }).box([w + 0.06, 0.08, d + 0.06], [0, h * 0.68, 0], hex('#d9d2c0'), { round: 0.03 }); for (let k = 0; k < 6; k++) s.ball([w * 0.12, h * 0.19, d * 0.42], [(k - 2.5) * w * 0.155, h * 0.82, 0.02 * (k % 2)], leaf, 7, 11); for (let k = 0; k < 4; k++) s.ball(0.05, [(k - 1.5) * w * 0.22, h * 0.95, -d * 0.24], [hex('#ff8fc0'), hex('#ffcf40'), WHITE][(k + i) % 3]!, 5, 7) },
      (_g, w, h, d, i) => { s.box([w, h, d], [0, h / 2, 0], planks('#6b4a26', '#a37a48'), { round: 0.02 }); for (const x of [-1, 1]) s.box([0.09, h * 1.005, d + 0.05], [x * w * 0.42, h / 2, 0], hex('#4f3518'), { round: 0.01 }); s.box([w * 0.46, h * 0.36, 0.015], [0, h * 0.56, -d / 2 - 0.01], [hex('#c4203c'), hex('#e9e3d2')][i % 2]!); for (const y of [0.5, 0.63]) s.box([w * 0.32, 0.03, 0.01], [0, h * y, -d / 2 - 0.022], i % 2 ? hex('#c4203c') : WHITE) })
    // The cage they brought. It is empty, and will be going home that way.
    s.within({ at: [0, 0, 39.5] }, () => { s.box([9, 0.5, 3.4], [0, 0.9, 0], hex('#6b5a2a'), { round: 0.08 }).box([9, 0.25, 3.4], [0, 4.2, 0], hex('#6b5a2a'), { round: 0.08 }); for (let i = 0; i < 25; i++) for (const z of [-1.55, 1.55]) s.cylinder(0.05, 0.05, 3.2, [-4.32 + i * 0.36, 2.6, z], STEEL, 7); for (const x of [-3.4, 3.4]) for (const z of [-1.5, 1.5]) s.within({ at: [x, 0.55, z], pitch: Math.PI / 2 }, () => s.torus(0.4, 0.17, [0, 0, 0], INK, 18, 8)) })
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++) { s.tube([[side * 7, 0, 2 + i * 7], [side * 7, 2.7, 2 + i * 7]], 0.05, INK, 6); g.glow(() => s.ball(0.2, [side * 7, 2.85, 2 + i * 7], [1, 0.88, 0.55], 7, 10)) }
  },
  velvet(g) {
    const s = g.s, plum = hex('#3a1430'), rose = hex('#c4325f')
    floor(s, 9.2, p => { const u = Math.abs(((p[0] + 40) * 0.5 + p[2] * 0.5) % 1 - 0.5), v = Math.abs(((p[0] + 40) * 0.5 - p[2] * 0.5 + 60) % 1 - 0.5), runner = Math.abs(p[0]) < 2.2; return runner ? (Math.abs(Math.abs(p[0]) - 1.95) < 0.12 ? hex('#d6a24a') : mix(hex('#7a1230'), hex('#a81f42'), noise(times(p, 3), 1))) : mix(hex('#2a1026'), hex('#5a2048'), clamp(2.4 * Math.min(u, v))) }, undefined, 74, 145)
    // Curtains all the way down, and boxes to be listened to in.
    for (const side of [-1, 1]) {
      s.sheet(steps(241, FLOOR_Z[0], FLOOR_Z[1]), [0, 0.5, 1], (z, v) => [side * (8.7 + 0.2 * Math.sin(z * 5.2) * (0.6 + 0.4 * v)), 5.2 * (1 - v), z], (p, n) => mix(hex('#4a0a20'), hex('#d93a5f'), clamp(0.35 - side * n[0] * 0.1 + n[2] * 0.42 + 0.06 * p[1])), { out: () => [-side, 0, 0] })
      s.box([0.5, 0.35, 48], [side * 8.75, 5.25, 19], hex('#c98b2f'), { round: 0.1 })
      for (let i = 0; i < 7; i++) { s.tube([[side * 8.4, 2.7, 1 + i * 6], [side * 7.95, 2.6, 1 + i * 6], [side * 7.9, 2.85, 1 + i * 6]], 0.035, GOLD, 6); g.glow(() => s.ball([0.15, 0.2, 0.15], [side * 7.9, 3.02, 1 + i * 6], [1, 0.76, 0.48], 7, 10)) }
      for (let i = 0; i < 4; i++) s.within({ at: [side * 7.6, 0, 5.5 + i * 9], yaw: side * Math.PI / 2 }, () => s.box([1.9, 0.45, 0.8], [0, 0.28, 0], hex(i % 2 ? '#7a3fa0' : '#2f6a7a'), { round: 0.16 }).box([1.9, 0.9, 0.3], [0, 0.7, 0.35], hex(i % 2 ? '#7a3fa0' : '#2f6a7a'), { round: 0.13 }))
    }
    for (let i = 0; i < 4; i++) { const z = 4 + i * 10; s.tube([[0, 7.5, z], [0, 5.6, z]], 0.03, GOLD, 5).torus(1, 0.05, [0, 5.5, z], GOLD, 26, 6).torus(0.55, 0.04, [0, 5.1, z], GOLD, 20, 6); g.glow(() => { for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; s.ball([0.06, 0.11, 0.06], [Math.cos(a), 5.65, z + Math.sin(a)], [1, 0.86, 0.6], 5, 7) } }) }
    solids(g, 'velvet', (_g, w, h, d, i) => { const tone = hex(['#c4325f', '#7a3fa0', '#2f7a7a'][i % 3]!), nap: Paint = (_p, n) => mix(shade(tone, 0.55), tone, clamp(0.5 + 0.5 * n[1] - 0.25 * n[2])); s.box([w, h * 0.92, d * 0.6], [0, h * 0.52, d * 0.18], nap, { round: 0.13 }).box([w * 0.94, h * 0.42, d * 0.7], [0, h * 0.3, -d * 0.14], nap, { round: 0.1 }).tube([[-w * 0.46, h * 0.95, d * 0.18], [0, h * 0.985, d * 0.18], [w * 0.46, h * 0.95, d * 0.18]], 0.03, GOLD, 6); for (let k = 0; k < 10; k++) s.ball(0.022, [(k % 5 - 2) * w * 0.18, h * (0.68 + 0.14 * Math.floor(k / 5)), -d * 0.13], GOLD, 5, 7) },
      (_g, w, h, d, i) => { if (i % 2) { s.within({ at: [0, h * 0.5, 0], pitch: -Math.PI / 2 }, () => s.cylinder(w * 0.5, w * 0.5, 0.12, [0, 0, 0], planks('#4a2416', '#7a3f24'), 26).torus(w * 0.5, 0.03, [0, 0, 0], GOLD, 28, 6)); s.tube([[0, h * 0.5, 0], [0, h * 0.45, d]], 0.05, GOLD, 7) } else s.box([w, h * 0.96, d], [0, h * 0.48, 0], (_p, n) => mix(plum, rose, clamp(0.3 + 0.4 * n[1] - 0.25 * n[2])), { round: 0.14, puff: 0.02 }) })
    // The stage, a heart in lights, and a piano that has seen worse.
    s.box([15, 0.7, 4], [0, 0.35, 40], hex('#6b2438'), { round: 0.08 }).box([15.2, 0.1, 0.2], [0, 0.72, 38], GOLD, { round: 0.03 })
    s.sheet(steps(121, -8.6, 8.6), [0, 1], (x, v) => [x, 6.5 - 5.8 * v, 42 + 0.16 * Math.sin(x * 6)], (_p, n) => mix(hex('#6b0f2a'), hex('#ff5a7a'), clamp(0.45 + 0.45 * n[0])), { out: () => [0, 0, -1] })
    g.glow(() => { const heart = steps(41).map((t): Vec3 => { const a = t * 6.283; return [16 * Math.sin(a) ** 3 * 0.115, 4 + (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.115, 41.6] }); s.tube(heart, 0.07, hex('#ff8fc0'), 6); for (let i = 0; i < 15; i++) s.ball(0.1, [-7 + i, 0.78, 37.85], [1, 0.9, 0.65], 5, 7) })
    s.within({ at: [4.6, 0.7, 40], yaw: 0.5 }, () => { s.box([2, 0.35, 1.5], [0, 0.85, 0], INK, { round: 0.06 }).box([1.8, 0.05, 0.3], [0, 0.95, -0.85], WHITE, { round: 0.01 }); for (const [x, z] of [[-0.8, -0.5], [0.8, -0.5], [0, 0.6]] as const) s.cylinder(0.05, 0.08, 0.7, [x, 0.35, z], INK, 8); s.within({ at: [0, 1.4, 0.45], pitch: -0.85 }, () => s.box([2, 0.05, 1.3], [0, 0, 0], INK, { round: 0.02 })) })
  },
  casino(g) {
    const s = g.s, skin: Paint = (p, n) => shade(mix(hex('#23407f'), hex('#5f8fe0'), clamp(0.35 + 0.4 * n[1] + 0.4 * (fbm(times(p, 0.35), 3) - 0.4))), 1)
    // Carpet laid on a shoulder, and the rest of the shoulder.
    floor(s, 8.6, p => { const near = (v: number) => Math.abs(((v + 48.05) % 2.4) - 1.2), r = near(p[0] - 0.05) + near(p[2] - 0.05); return r < 0.35 ? hex('#ffcf40') : r < 0.95 ? hex('#a81f5f') : r < 1.25 ? hex('#160f3a') : mix(hex('#241a5a'), hex('#3a2a8a'), noise(times(p, 2), 1)) }, undefined, 58, 161)
    for (const side of [-1, 1]) {
      s.sheet(steps(41, -9, 46), steps(9), (z, v) => [side * (8.5 + v * 26), -0.1 - (side > 0 ? v * v * 9 : -v * v * 7) + 0.3 * Math.sin(z * 0.2 + v * 4) * v, z], skin, { out: () => [0, 1, 0] })
      s.tube([[side * 8.4, 1.05, -5], [side * 8.4, 1.05, 43]], 0.06, GOLD, 8); for (let i = 0; i < 25; i++) s.cylinder(0.04, 0.04, 1.05, [side * 8.4, 0.52, -5 + i * 2], GOLD, 7)
      // A row of machines that would like a word.
      for (let i = 0; i < 9; i++) s.within({ at: [side * 7.7, 0, 1 + i * 4.3], yaw: side * Math.PI / 2 }, () => { const tone = [hex('#c4203c'), hex('#2f7a7a'), hex('#7a3fa0')][i % 3]!; s.box([0.8, 1.75, 0.6], [0, 0.88, 0], tone, { round: 0.08 }).box([0.86, 0.1, 0.4], [0, 0.78, -0.32], STEEL, { round: 0.03 }); g.glow(() => { s.box([0.6, 0.34, 0.02], [0, 1.18, -0.31], [1, 0.97, 0.88]); for (const x of [-0.19, 0, 0.19]) s.ball([0.07, 0.09, 0.02], [x, 1.18, -0.325], [hex('#c4203c'), hex('#ff9a2a'), hex('#3a9f4a')][(i + Math.round(x * 6) + 3) % 3]!, 6, 9); s.lathe([[0.32, 0], [0.24, 0.16], [0, 0.24]], [0, 1.75, 0], [GOLD, hex('#ff5fa2'), hex('#8ff0e4')][i % 3]!, 12) }) })
    }
    solids(g, 'casino', (_g, w, h, d) => {
      // A card table on its edge: green side to them, which is only polite.
      s.box([w, h * 0.96, d * 0.32], [0, h * 0.48, d * 0.1], grain('#1f6b45', '#2f8f5f', 6, 2), { round: 0.04 }).tube([[-w * 0.49, 0.04, 0.05], [-w * 0.49, h * 0.96, 0.05], [w * 0.49, h * 0.96, 0.05], [w * 0.49, 0.04, 0.05]], 0.045, hex('#6b3a1f'), 7).box([w * 0.9, h * 0.8, d * 0.2], [0, h * 0.45, -d * 0.16], planks('#5a2f18', '#8a4f2a'), { round: 0.03 }); for (const x of [-1, 1]) s.box([0.12, 0.12, d * 0.4], [x * w * 0.36, h * 0.72, -d * 0.32], hex('#4a2614'), { round: 0.03 }).box([0.12, 0.12, d * 0.4], [x * w * 0.36, h * 0.2, -d * 0.32], hex('#4a2614'), { round: 0.03 })
    }, (_g, w, h, d, i) => { if (i % 2) for (const x of [-1, 1]) s.box([w * 0.48, h * 0.94, d], [x * w * 0.25, h * 0.47, 0], [hex('#c4203c'), hex('#2f5fae'), hex('#7a3fa0')][(i + x + 1) % 3]!, { round: 0.06 }).box([w * 0.36, h * 0.28, 0.02], [x * w * 0.25, h * 0.64, -d / 2 - 0.005], WHITE, { round: 0.01 }); else { s.box([w, h * 0.7, d], [0, h * 0.35, 0], hex('#3a1f5a'), { round: 0.06 }); for (let k = 0; k < 7; k++) { const tall = 2 + (k * 5 + i) % 4; for (let c = 0; c < tall; c++) s.cylinder(0.085, 0.085, 0.05, [(k - 3) * 0.2, h * 0.7 + 0.03 + c * 0.055, 0.05 * (k % 2)], c % 2 ? WHITE : [hex('#c4203c'), hex('#2f8f5f'), INK][k % 3]!, 12) } } })
    // The big wheel, and Ione's neck going up past it.
    s.within({ at: [0, 4.2, 40.5], pitch: -Math.PI / 2 }, () => { s.disc(3.6, [0, 0, 0], p => { const a = Math.floor((Math.atan2(p[2], p[0]) / 6.2832 + 1) * 18) % 18; return Math.hypot(p[0], p[2]) < 0.9 ? hex('#c98b2f') : a === 0 ? hex('#2f8f5f') : a % 2 ? hex('#c4203c') : INK }, { rings: 6, segments: 72 }).torus(3.65, 0.16, [0, 0, 0], GOLD, 48, 8); g.glow(() => { for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; s.ball(0.11, [Math.cos(a) * 3.65, 0.16, Math.sin(a) * 3.65], i % 2 ? [1, 0.95, 0.75] : hex('#ff5fa2'), 5, 7) } }) })
    for (const x of [-3.2, 3.2]) s.box([0.5, 4.4, 0.6], [x, 2.1, 41], hex('#3a1f5a'), { round: 0.08 })
    s.ball([15, 26, 11], [-20, 5, 52], skin, 22, 32); s.within({ at: [0, 0, 0] }, () => s.sheet(steps(9, -9, 9), steps(7, 43, 60), (x, z) => [x, 0.0 + 0.02 * (z - 43) ** 2, z], skin, { out: () => [0, 1, 0] }))
  },
}
export function arenaMesh(id: ArenaId): MeshData { const g = new Glowing(); PLACES[id](g); return g.s.mesh }
export const ARENA_IDS = ['oasis', 'zoo', 'velvet', 'casino'] as const
/** By name, for the worker: only the place being visited is ever modelled. */
export const arenaMakers = (id: ArenaId): Readonly<Record<string, () => MeshData>> => ({ place: () => arenaMesh(id), foe: () => foeMesh(id), boss: () => foeMesh(id, true), marjoram: () => mateMesh(0), bix: () => mateMesh(1), snore: snoreMesh })
