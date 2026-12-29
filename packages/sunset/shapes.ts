// Everything on the beach that stands still, as plain numbers: sand and sea, the cliffs, the rocks
// and the stacks off them, and what people have brought down here since 1955. What dances is in
// puppets.ts. A point has a colour, whose fourth number is how much it glows, whose light that is
// (kit.ts, LIT), and how far it gives in the wind.
import { seeded, smooth } from '../space-couch/sculpt.ts'
import { ALWAYS, Kit, LIT, NONE, TAU, TONES, blend, paint } from './kit.ts'
import type { Kitted, Own, Paint } from './kit.ts'
import { BINGO, BLANKETS, BOARDS, CABANA, CABANAS, CASTLE, CLIFF, DRAIN, DRUM, DRUMS, FIRE, GRILL, POOLS, RADIO, RIVER, ROCKS, SEA, STACKS, TELEVISIONS, TOWER, UMBRELLAS, WAGON, ground, noise } from './plan.ts'
import type { Television, Vec3 } from './plan.ts'

const T = TONES, still: Own = [0, 0]
/** Lines of a grid: close together where somebody stands, further apart where nobody does. */
const lines = (...runs: readonly (readonly [from: number, to: number, step: number])[]) => { const all: number[] = []; for (const [from, to, step] of runs) for (let v = from; v < to - step * 0.3; v += step) all.push(v); all.push(runs.at(-1)![1]); return all }
function sheet(m: Kit, xs: readonly number[], zs: readonly number[], at: (x: number, z: number) => { y: number; colour: Paint; own?: Own } | null) {
  const ids = zs.map(z => xs.map(x => { const p = at(x, z); if (!p) return -1; const e = 0.3, up = (a: number, b: number) => at(a, b)?.y ?? p.y, n: Vec3 = [up(x - e, z) - up(x + e, z), 2 * e, up(x, z - e) - up(x, z + e)]; return m.point([x, p.y, z], n, p.colour, p.own ?? NONE) }))
  for (let k = 0; k < zs.length - 1; k++) for (let i = 0; i < xs.length - 1; i++) { const q = [ids[k]![i]!, ids[k]![i + 1]!, ids[k + 1]![i + 1]!, ids[k + 1]![i]!]; if (q.every(v => v >= 0)) m.face(...q) }
}

const SAND_XS = lines([-260, -110, 22], [-110, -62, 8], [-62, -34, 2.5], [-34, 30, 1.35], [30, 62, 4])
const SAND_ZS = lines([-38, -20, 3], [-20, 24, 1.35], [24, 40, 4])

/** The sand, out to the low dunes in the south and a little way under the sea. */
export function sand(): Kitted {
  const m = new Kit(), xs = SAND_XS, zs = SAND_ZS
  sheet(m, xs, zs, (x, z) => {
    const wet = smooth(13.5, 19, z), dune = smooth(-60, -130, x)
    let c = blend(T.sand, [0.90, 0.62, 0.50], 0.5 * noise(x * 0.12, z * 0.12)); c = blend(c, [0.58, 0.44, 0.44], wet); c = blend(c, [0.60, 0.62, 0.34], dune * noise(x * 0.09, z * 0.3 + 5))
    return { y: ground(x, z), colour: paint(c) }
  })
  return m.done()
}
/** The first ocean row and last river row meet here, without overlapping triangles. */
export const RIVER_MOUTH_Z = 14
/** The sea, to where it meets the sky, and the river that comes down to it. \`more\`: how far out it is that a wave can lift it, and 1 for the river. */
export function sea(): Kitted {
  const m = new Kit(), out = lines([RIVER_MOUTH_Z, 34, 0.8], [34, 60, 1.6], [60, 120, 6], [120, 260, 28], [260, 700, 110]), xs = lines([-600, -200, 100], [-200, -80, 24], [-80, -40, 5], [-40, 40, 1.9], [40, 80, 5], [80, 200, 24], [200, 600, 100])
  m.tag = at => [smooth(SEA.line - 2, SEA.line + 14, at[2]), 0]
  sheet(m, xs, out, (x, z) => x > 48 && z < 30 ? null : { y: SEA.level, colour: paint(T.white) })
  m.tag = [0, 1]
  sheet(m, [-1, -0.5, 0, 0.5, 1], lines([-34, RIVER_MOUTH_Z, 2]), (k, z) => ({ y: SEA.level + 0.04 * smooth(RIVER_MOUTH_Z, RIVER_MOUTH_Z - 6, z) + 0.004 * (RIVER_MOUTH_Z - z), colour: paint(T.white) }))
  // The river's points were laid straight: here they are taken to its bed.
  const { positions } = m.s; for (let v = 0; v < m.more.length / 2; v++) if (m.more[v * 2 + 1]) positions[v * 3] = RIVER.at(positions[v * 3 + 2]!) + positions[v * 3]! * (RIVER.half + 1.6 + 2.5 * smooth(6, 22, positions[v * 3 + 2]!))
  return m.done()
}

/** One great stone: strata at a slant, weather over it, mussels at its foot. */
function rock(m: Kit, at: Vec3, size: Vec3, seed: number, sides = 20, rows = 12) {
  const a = seed * 3.1, first = m.s.positions.length / 3
  m.at(at, a).ball([0, 0, 0], size, sides, rows, () => paint(T.stone), () => NONE, d => 0.80 + 0.34 * noise(d[0] * 1.9 + d[1] * 1.6 + seed * 7, d[2] * 1.9 - d[1] * 1.2 + seed) + 0.16 * noise(d[0] * 5 + seed, d[2] * 5 + d[1] * 4) + 0.10 * Math.max(0, d[1]))
  const { positions: p, colors: c, normals: n } = m.s; for (let v = first; v < p.length / 3; v++) m.more[v * 2 + 1] = Math.max(0.6, size[1] / 7)
  for (let v = first; v < p.length / 3; v++) {
    const x = p[v * 3]!, y = p[v * 3 + 1]!, z = p[v * 3 + 2]!, slant = noise(x * 0.22 / Math.max(1, size[1] / 9) + seed, (y * 1.5 + x * 0.6 + z * 0.4) / Math.max(1, size[1] / 9))
    let tone = blend(T.stone, T.slate, smooth(0.35, 0.7, slant)); tone = blend(tone, [0.62, 0.74, 0.62], 0.5 * smooth(0.72, 0.8, slant)); tone = blend(tone, T.moss, 0.7 * smooth(0.55, 0.95, n[v * 3 + 1]!) * smooth(0.35, 0.6, noise(x * 0.5, z * 0.5)) * smooth(2, 4, y))
    tone = blend(tone, [0.14, 0.13, 0.24], 0.75 * smooth(0.75, 0.1, y - 0.25 * noise(x * 2, z * 2)))
    for (let i = 0; i < 3; i++) c[v * 4 + i] = tone[i]! * (0.82 + 0.3 * noise(x * 1.3 + y, z * 1.3 - y))
  }
}
/** A spruce of this coast, blown inland. */
function spruce(m: Kit, at: Vec3, high: number, seed: number) {
  const bend = 0.10 + 0.08 * Math.sin(seed * 3)
  m.at(at, seed, 0).tag = [0.02 * high, seed]
  for (let i = 0; i < 4; i++) { const y = high * (0.18 + i * 0.2), r = high * (0.24 - i * 0.047); m.lathe([[r * (0.9 + 0.2 * Math.sin(seed + i * 2)), y], [r * 0.45, y + high * 0.14], [0.02, y + high * 0.34]], 7, k => paint(blend([0.10, 0.34, 0.32], [0.26, 0.20, 0.50], k / 2 * 0.6), 0, 0.8 + 0.12 * k), () => NONE, { bump: (t, k) => k ? 1 : 1 + 0.16 * Math.cos(t * 5 + seed) + bend }) }
  m.tag = still; m.lathe([[high * 0.03, -1], [high * 0.02, high * 0.3]], 5, () => paint([0.30, 0.20, 0.24]), () => NONE)
}
export function rocks(): Kitted { const m = new Kit(); for (const r of ROCKS) rock(m, r.at, r.size, r.seed, r.size[1] > 3 ? 26 : 16, r.size[1] > 3 ? 16 : 10); return m.done() }

const along = (u: number) => { const k = Math.max(0, Math.min(CLIFF.length - 1.0001, u * (CLIFF.length - 1))), i = Math.floor(k), t = k - i, a = CLIFF[Math.max(0, i - 1)]!, b = CLIFF[i]!, c = CLIFF[i + 1]!, d = CLIFF[Math.min(CLIFF.length - 1, i + 2)]!, curve = (n: 0 | 1 | 2) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t); return [curve(0), curve(1), curve(2)] as const }
/** The cliff all round the back of the beach, the drain through it, and what stands on top. */
export function cliff(): Kitted {
  const m = new Kit(), us: number[] = [], rows = 15, any = seeded(33)
  for (let i = 0; i <= 118; i++) us.push(i / 118)
  const ids = us.map(u => {
    const [x, z, high] = along(u), [x2, z2] = along(Math.min(1, u + 0.004)), [x1, z1] = along(Math.max(0, u - 0.004)), long = Math.hypot(x2 - x1, z2 - z1), nx = -(z2 - z1) / long, nz = (x2 - x1) / long
    return Array.from({ length: rows + 6 }, (_, k) => {
      const v = Math.min(1, k / rows), beyond = Math.max(0, k - rows), y = -0.6 + v * (high + 0.6) + beyond * (1.1 - beyond * 0.12) + (k >= rows ? 1.4 * noise(x * 0.2, k) : 0)
      const ledge = 2.4 * smooth(0.55, 0.0, v) * (0.4 + 0.9 * noise(x * 0.16 + 3, z * 0.16)) + 1.7 * (noise(x * 0.30 + y * 0.10, y * 0.42 + z * 0.3) - 0.5) + 0.7 * (noise(x * 0.9, y * 1.1 + z * 0.9) - 0.5), door = smooth(4.2, 2.3, Math.abs(x)) * smooth(-10, -16, z) * smooth(4.6, 2.6, y), out = ledge * (1 - door) - v * 1.6 - beyond * 4.2
      const p: Vec3 = [x + nx * out, y, z + nz * out], slant = noise(p[0] * 0.10 + 4, y * 0.62 + p[0] * 0.16)
      let c = blend(T.stone, T.slate, smooth(0.32, 0.68, slant)); c = blend(c, [0.78, 0.52, 0.44], 0.55 * smooth(0.60, 0.72, noise(p[0] * 0.07 + 20, y * 0.35 + 3))); c = blend(c, T.moss, Math.max(smooth(0.74, 0.98, v + 0.2 * noise(x, y)), 0.8 * smooth(0.60, 0.74, noise(x * 0.35 + 50, y * 0.28)) * v)); if (k > rows) c = blend(T.moss, [0.66, 0.60, 0.26], noise(x * 0.3, k * 1.7))
      return m.point(p, [nx * (1 - v * 0.2) + 1.1 * (noise(p[0] * 0.8, y * 0.7) - 0.5), k >= rows ? 1.4 : 0.12 + 1.2 * (noise(p[0] * 0.6 + 9, y * 0.9) - 0.4), nz * (1 - v * 0.2) + 0.7 * (noise(p[0] * 0.7 + 30, y * 0.7) - 0.5)], paint(c, 0, 0.76 + 0.40 * noise(p[0] * 0.7 + y * 0.3, y * 1.4) + 0.12 * v), NONE)
    })
  })
  for (let v = 0; v < m.more.length / 2; v++) m.more[v * 2 + 1] = 1
  const at = m.s.positions, open = (i: number) => { const x = at[i * 3]!, y = at[i * 3 + 1]!, z = at[i * 3 + 2]!; return Math.abs(x) < DRAIN.half + 0.2 && y < DRAIN.high + 0.1 && z < -14 }
  for (let i = 0; i < us.length - 1; i++) for (let k = 0; k < rows + 5; k++) { const q = [ids[i]![k]!, ids[i + 1]![k]!, ids[i + 1]![k + 1]!, ids[i]![k + 1]!]; if (!q.some(open)) m.face(...q) }
  // The drain: a ring of old concrete, stencilled, and rings of light that lead in.
  const arch = (r: number, up: number) => Array.from({ length: 15 }, (_, i): [number, number] => { const a = -0.32 + (Math.PI + 0.64) * i / 14; return [Math.cos(a) * r, up + Math.sin(a) * r] }), R = DRAIN.half, inner = arch(R, 0.72), outer = arch(R + 0.95, 0.72), face = DRAIN.at[2] + 1.55, back = face - DRAIN.deep - 1.9
  m.at()
  for (let i = 0; i < 14; i++) {
    const [a, b, c, d] = [inner[i]!, inner[i + 1]!, outer[i + 1]!, outer[i]!], n: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.72, 0], k = 0.80 + 0.22 * noise(i * 1.7, 3)
    m.plate([[a[0], a[1], face], [b[0], b[1], face], [c[0], c[1], face], [d[0], d[1], face]], [0, 0, 1], paint(T.concrete, 0, k)); m.plate([[d[0], d[1], face], [c[0], c[1], face], [c[0], c[1], face - 1.5], [d[0], d[1], face - 1.5]], n, paint(T.concrete, 0, k * 0.9))
    for (let j = 0; j < 6; j++) { const z0 = face + (back - face) * j / 6, z1 = face + (back - face) * (j + 1) / 6; m.plate([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], [-n[0], -n[1], 0], paint(blend([0.52, 0.50, 0.56], [0.28, 0.42, 0.30], j / 6), 0, k * (0.9 - 0.06 * j))) }
    for (const [j, tone] of [T.tangerine, T.hot, T.toxic].entries()) { const z = face - 0.7 - j * 1.5, s = 0.985, w = 0.10; m.plate([[a[0] * s, 0.72 + (a[1] - 0.72) * s, z], [b[0] * s, 0.72 + (b[1] - 0.72) * s, z], [b[0] * s, 0.72 + (b[1] - 0.72) * s, z - w], [a[0] * s, 0.72 + (a[1] - 0.72) * s, z - w]], [-n[0], -n[1], 0], paint(tone, 0.95), [LIT.graph + ((j * 4 + (i >> 2)) % 12), 0]) }
  }
  m.plate([[-R, 0.012, face + 0.5], [R, 0.012, face + 0.5], [R, 0.012, back], [-R, 0.012, back]], [0, 1, 0], paint([0.56, 0.50, 0.50], 0, 0.8))
  // A trickle down the middle of it that shines by itself.
  for (let j = 0; j < 9; j++) { const z0 = back + (face + 2.6 - back) * j / 9, z1 = back + (face + 2.6 - back) * (j + 1) / 9, x0 = 0.7 + 0.16 * Math.sin(z0 * 1.7), x1 = 0.7 + 0.16 * Math.sin(z1 * 1.7), w = 0.13; m.plate([[x0 - w, 0.020, z0], [x0 + w, 0.020, z0], [x1 + w, 0.020, z1], [x1 - w, 0.020, z1]], [0, 1, 0], paint(T.toxic, 0.7), ALWAYS) }
  // Trees along the edge, and lamps on the coast road.
  for (let i = 0; i < 40; i++) { const u = 0.10 + 0.86 * (i + 0.6 * any()) / 40, [x, z, high] = along(u); if (x > -32 && x < -8) continue; const back_ = 6 + 7 * any(), [x2, z2] = along(Math.min(1, u + 0.01)), long = Math.hypot(x2 - x, z2 - z) || 1; spruce(m, [x + (z2 - z) / long * back_, high + 1.2, z - (x2 - x) / long * back_], 5 + 6 * any(), i) }
  for (let i = 0; i < 9; i++) { const [x, z, high] = along(0.24 + i * 0.055), k: Vec3 = [x, high + 0.8, z - 4.4]; m.at(k).tag = still; m.rod([0, 0, 0], [0, 3.4, 0], 0.07, 5, paint(T.dark)); m.rod([0, 3.4, 0], [0, 3.7, 0.9], 0.05, 5, paint(T.dark)); m.ball([0, 3.62, 1.0], [0.26, 0.15, 0.34], 7, 4, () => paint(T.mint, 1), () => [(i * 7) % 12, 0]) }
  return m.done()
}
/** The Glowing Clam, on the edge above the beach, with its lights on. */
export function grill(): Kitted {
  const m = new Kit(), W = 12, D = 6; m.at(GRILL.at, GRILL.yaw)
  m.block([W, 0.5, D + 2.4], [0, 0.1, 0.8], () => paint(T.wood, 0, 0.7)); m.block([W - 1, 2.9, D], [0, 1.8, 0], n => paint(n[2] > 0 ? T.teal : T.plum, 0, 0.9))
  for (let i = 0; i < 12; i++) m.plate([[-5.2 + i * 0.88, 0.9, D / 2 + 0.02], [-4.44 + i * 0.88, 0.9, D / 2 + 0.02], [-4.44 + i * 0.88, 2.7, D / 2 + 0.02], [-5.2 + i * 0.88, 2.7, D / 2 + 0.02]], [0, 0, 1], paint(blend(T.sunny, T.tangerine, (i * 0.37) % 1), 0.95), i % 3 ? [LIT.fire, 0] : [LIT.graph + i, 0])
  // A roof that would rather be somewhere else: one swoop, up at both ends.
  const roof = (x: number) => 3.35 + 1.7 * (x / 7) ** 2, xs = Array.from({ length: 13 }, (_, i) => -7 + i * 14 / 12)
  xs.slice(0, -1).forEach((x, i) => { const b = xs[i + 1]!; for (const [k, way] of [[0.22, 1], [0, -1]] as const) m.plate([[x, roof(x) + k, 4.4], [b, roof(b) + k, 4.4], [b, roof(b) + k, -3.6], [x, roof(x) + k, -3.6]], [-(roof(b) - roof(x)) * way, (b - x) * way, 0], paint(way > 0 ? T.tangerine : T.cream)); m.plate([[x, roof(x), 4.42], [b, roof(b), 4.42], [b, roof(b) + 0.22, 4.42], [x, roof(x) + 0.22, 4.42]], [0, 0, 1], paint(T.hot, 0.95), [LIT.neon, 0]) })
  for (let i = 0; i < 26; i++) { const x = -6 + i * 0.48; m.rod([x, 0.3, 4.1], [x, 1.2, 4.1], 0.03, 4, paint(T.cream)) } m.rod([-6.1, 1.2, 4.1], [6.1, 1.2, 4.1], 0.06, 5, paint(T.cream))
  // The clam herself, in neon, on a pole.
  m.rod([4.6, 3, 1.4], [4.6, 7.2, 1.4], 0.14, 6, paint(T.chrome))
  for (let i = 0; i < 9; i++) { const a = -1.25 + i * 0.3125, b = a + 0.24, R = 2.0; m.plate([[4.6 + Math.sin(a) * 0.25, 6.9 + Math.cos(a) * 0.25, 1.62], [4.6 + Math.sin(a) * R, 6.9 + Math.cos(a) * R, 1.62], [4.6 + Math.sin((a + b) / 2) * R * 1.09, 6.9 + Math.cos((a + b) / 2) * R * 1.09, 1.62], [4.6 + Math.sin(b) * R, 6.9 + Math.cos(b) * R, 1.62], [4.6 + Math.sin(b) * 0.25, 6.9 + Math.cos(b) * 0.25, 1.62]], [0, 0, 1], paint(i % 2 ? T.hot : T.pink, 0.96), [i % 12, 0]) }
  m.ball([4.6, 6.75, 1.7], [0.34, 0.34, 0.2], 10, 6, () => paint(T.toxic, 1), () => ALWAYS)
  return m.done()
}
/** Off the coast, and behind the hills: the stacks, and the towers of Slime City, which keep time with whatever plays. */
export function far(): Kitted {
  const m = new Kit(), any = seeded(8)
  for (const s of STACKS) { rock(m, s.at, s.size, s.seed, 22, 13); for (let i = 0; i < (s.trees ?? 0); i++) { const a = i * 2.4, r = 0.4 * ((i * 0.618) % 1); spruce(m, [s.at[0] + Math.sin(a) * r * s.size[0], s.at[1] + s.size[1] * (0.86 - 0.3 * r), s.at[2] + Math.cos(a) * r * s.size[2]], s.size[1] * 0.28, s.seed + i) } }
  // Birds have been at it.
  for (let i = 0; i < 46; i++) {
    const x = -190 + i * 8 + 5 * any(), z = -96 - 70 * any(), high = 26 + 46 * any() ** 1.4 * (1 - Math.abs(x) / 330), w = 6 + 6 * any(), tone = [T.toxic, T.hot, T.teal, T.lilac, T.sunny][i % 5]!, rowsOf = 7
    m.at([x, 0, z], 0.2 * (any() - 0.5)).block([w, high, w], [0, high / 2, 0], n => paint([0.20, 0.15, 0.36], 0, n[2] > 0 ? 1 : 0.8))
    for (let r = 0; r < rowsOf; r++) for (const s of [-1, 1]) { const y = high * (0.32 + 0.62 * r / rowsOf), h = high * 0.045, x0 = s * w * 0.22, ww = w * 0.17; m.plate([[x0 - ww, y, w / 2 + 0.05], [x0 + ww, y, w / 2 + 0.05], [x0 + ww, y + h, w / 2 + 0.05], [x0 - ww, y + h, w / 2 + 0.05]], [0, 0, 1], paint(tone, 0.95), [i % 3 ? LIT.graph + (i % 12) : LIT.bands + (i % 4), r / rowsOf]) }
    if (i % 3 === 0) { m.rod([0, high, 0], [0, high + 7, 0], 0.18, 4, paint(T.dark)); m.ball([0, high + 7.2, 0], [0.5, 0.5, 0.5], 6, 4, () => paint(T.red, 1), () => [LIT.beacon, 0]) }
    if (i % 4 === 1) m.ball([0, high, 0], [w * 0.42, w * 0.34, w * 0.42], 12, 6, () => paint(T.toxic, 0.55), () => [LIT.bands + 1, 0.3])
  }
  return m.done()
}

/** What one surfboard looks like: which two colours, and which stripes. */
const PAINTS: readonly (readonly [Vec3, Vec3, Vec3])[] = [[T.hot, T.cream, T.sunny], [T.teal, T.cream, T.tangerine], [T.sunny, T.hot, T.cream], [T.navy, T.mint, T.cream], [T.tangerine, T.cream, T.teal], [T.mint, T.plum, T.sunny], [T.cream, T.red, T.navy], [T.plum, T.pink, T.cream], [T.toxic, T.navy, T.cream], [T.pink, T.teal, T.cream], [T.red, T.sunny, T.cream], [T.lilac, T.cream, T.hot]]
function surfboard(m: Kit, note: number, high = 2.45) {
  const [a, b, c] = PAINTS[note]!, rows = 16, half = (t: number) => 0.31 * Math.min(1, Math.sin(Math.PI * Math.min(1, 0.10 + t * 0.90)) ** 0.62 * 1.04), y0 = -0.18
  const colour = (t: number, u: number): Paint => { const kind = note % 4, band = kind === 0 ? Math.abs(u) < 0.22 : kind === 1 ? Math.abs(t - 0.62) < 0.10 || Math.abs(t - 0.30) < 0.05 : kind === 2 ? u > (t - 0.5) * 2.4 : t > 0.66 + 0.10 * u; return paint(band ? b : a, 0, 0.92 + 0.08 * u) }
  for (const way of [-1, 1]) {
    const ids = Array.from({ length: rows + 1 }, (_, r) => { const t = r / rows, w = half(t), y = y0 + t * high, bow = 0.055 * (2 * t - 1) ** 2 + (t > 0.8 ? (t - 0.8) ** 2 * 1.6 : 0); return [-1, -0.7, -0.23, 0.23, 0.7, 1].map(u => m.point([u * w, y, bow + way * 0.034 * Math.sqrt(Math.max(0, 1 - u * u * 0.92))], [u * 0.5, 0, way], colour(t, u), NONE)) })
    for (let r = 0; r < rows; r++) for (let k = 0; k < 5; k++) m.face(ids[r]![k]!, ids[r]![k + 1]!, ids[r + 1]![k + 1]!, ids[r + 1]![k]!)
  }
  // Its light: a sun on the nose, with as many rays as it takes, and a line that fills from the foot up.
  for (const way of [-1, 1]) {
    const z = 0.075 * way + (way > 0 ? 0.03 : -0.004)
    for (let r = 0; r < 9; r++) { const y = 0.16 + r * 0.135; m.plate([[-0.05, y, z * 0.62 + (way > 0 ? 0.01 : 0)], [0.05, y, z * 0.62 + (way > 0 ? 0.01 : 0)], [0.05, y + 0.105, z * 0.62 + (way > 0 ? 0.01 : 0)], [-0.05, y + 0.105, z * 0.62 + (way > 0 ? 0.01 : 0)]], [0, 0, way], paint(c, 0.95), [LIT.graph + note, r / 9]) }
    const y = 1.66, zz = way > 0 ? 0.062 : -0.045, disc = Array.from({ length: 14 }, (_, i): Vec3 => [Math.sin(i / 14 * TAU) * 0.105, y + Math.cos(i / 14 * TAU) * 0.105, zz]); m.plate(disc, [0, 0, way], paint(c, 1), [LIT.board + note, 0])
    for (let i = 0; i < 9; i++) { const q = i / 9 * TAU, s = Math.sin, k = Math.cos; m.plate([[s(q - 0.13) * 0.135, y + k(q - 0.13) * 0.135, zz], [s(q) * 0.225, y + k(q) * 0.225, zz], [s(q + 0.13) * 0.135, y + k(q + 0.13) * 0.135, zz]], [0, 0, way], paint(c, 0.9), [LIT.board + note, 0.4]) }
  }
}
export function boards(): Kitted { const m = new Kit(); for (const b of BOARDS) { m.tag = [0.012, b.note]; m.at(b.at, b.yaw, b.lean); surfboard(m, b.note) } return m.done() }

const stripes = (a: Vec3, b: Vec3, i: number) => i % 2 ? a : b
const AWNINGS: readonly (readonly [Vec3, Vec3])[] = [[T.tangerine, T.cream], [T.teal, T.cream], [T.toxic, T.plum], [T.red, T.cream], [T.hot, T.navy]]
/** What people have brought: the radio, drums, cabanas, the lifeguard's chair, umbrellas, blankets, a car, a fire, a castle. */
export function things(): Kitted {
  const m = new Kit(), any = seeded(5)
  // --- the radio
  m.at(RADIO.at, RADIO.yaw, 0.045); const W = 2.45, H = 2.55
  const outline = (g: number): [number, number][] => { const w = W / 2 + g, h = H / 2 + g, r = 0.24 + g; return ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).flatMap(([sx, sy], q) => Array.from({ length: 5 }, (_, i): [number, number] => { const a = (q + i / 4) * Math.PI / 2; return [sx * (w - r) + Math.cos(a) * r, sy * (h - r) + Math.sin(a) * r + H / 2 - 0.22] })) }
  m.cut(outline(0), -0.20, 0.34, paint(T.teal), paint(T.cream)); m.cut(outline(-0.07), -0.225, -0.20, paint(T.cream), paint(T.chrome))
  // Its loudspeaker, behind a grille of rings.
  for (const x of [-0.62, 0.62]) { for (let i = 0; i < 6; i++) { const r = 0.08 + i * 0.075, ring = 22; for (let k = 0; k < ring; k++) { const a = k / ring * TAU, b = (k + 1) / ring * TAU, at = (q: number, w: number): Vec3 => [x + Math.cos(q) * (r + w), 0.47 + Math.sin(q) * (r + w), -0.232 - 0.004 * i]; m.plate([at(a, 0), at(b, 0), at(b, 0.042), at(a, 0.042)], [0, 0, -1], paint(blend(T.tangerine, T.hot, i / 5), 0.9), [LIT.bands + 1, i / 6.5]) } } }
  // The dial, with the whole spectrum on it, two knobs that were never the volume, a handle and an aerial.
  for (let i = 0; i < 24; i++) { const x = -0.98 + i * 0.083, h = i % 4 ? 0.055 : 0.10; m.plate([[x, 2.10, -0.232], [x + 0.03, 2.10, -0.232], [x + 0.03, 2.10 + h, -0.232], [x, 2.10 + h, -0.232]], [0, 0, -1], paint(T.sunny, 0.95), [LIT.graph + (i >> 1), 0.05]) }
  // The tuning glass, where the player's own face opens (worldPlayer.ts): stations, half-lives, and a needle.
  { const flat = (x: number, y: number, w: number, h: number, z: number, c: ReturnType<typeof paint>, more?: readonly [number, number]) => m.plate([[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]], [0, 0, -1], c, more)
    flat(0, 1.56, 1.98, 0.84, -0.242, paint(T.tangerine)); flat(0, 1.56, 1.86, 0.72, -0.254, paint([0.05, 0.16, 0.22], 0.35)); for (const y of [1.36, 1.56, 1.76]) flat(0, y, 1.62, 0.012, -0.264, paint(T.mint, 0.8))
    for (let i = 0; i < 25; i++) for (const [row, y] of [1.36, 1.56, 1.76].entries()) if ((i * (row + 2)) % 3) flat(-0.8 + i / 15, y + 0.03, 0.010, i % 5 ? 0.04 : 0.085, -0.264, paint(row === 1 ? T.sunny : T.mint, 0.9), [LIT.graph + ((i + row * 4) % 12), 0.05])
    flat(0.27, 1.56, 0.022, 0.62, -0.272, paint(T.hot, 1)) }
  m.tube(Array.from({ length: 9 }, (_, i): Vec3 => { const a = Math.PI * i / 8; return [Math.cos(a) * 0.85, H - 0.24 + Math.sin(a) * 0.34, 0.08] }), () => 0.045, 7, () => paint(T.chrome), () => NONE); m.rod([1.0, H - 0.3, 0.2], [1.9, H + 1.9, 0.5], 0.022, 6, paint(T.chrome), NONE, 0.010); m.ball([1.92, H + 1.95, 0.51], [0.075, 0.075, 0.075], 9, 6, () => paint(T.hot, 1), () => [LIT.beacon, 0])
  // --- steel drums
  for (const [i, d] of DRUMS.entries()) {
    const r = DRUM.radius, h = DRUM.high; m.at(d.at, i * 1.3, 0.05 * Math.sin(i * 3))
    m.lathe([[r * 0.98, -0.1], [r, 0.03], [r, h * 0.33], [r * 1.05, h * 0.36], [r, h * 0.39], [r, h * 0.66], [r * 1.05, h * 0.69], [r, h * 0.72], [r, h - 0.03], [r * 1.05, h], [r * 0.95, h + 0.012]], 20, k => paint(k > 2 && k < 7 ? T.sunny : [T.hot, T.teal, T.tangerine, T.plum][i]!, 0, k > 7 ? 1.1 : 0.95), () => NONE)
    m.lathe([[r * 0.95, h + 0.012], [r * 0.80, h - 0.045], [r * 0.45, h - 0.09], [0.01, h - 0.10]], 20, k => paint(blend(T.chrome, T.cream, k / 3), k ? 0.35 : 0), k => [LIT.drum + i, k / 3])
    // The sign for it, three blades and a dot, on the side people see.
    for (const side of [0, Math.PI]) { const on = (a: number, y: number): Vec3 => [Math.sin(side + a) * (r + 0.008), h * 0.525 + y, Math.cos(side + a) * (r + 0.008)], n: Vec3 = [Math.sin(side), 0, Math.cos(side)]; for (let b = 0; b < 3; b++) { const q = b / 3 * TAU, p = (rr: number, a: number) => on(Math.sin(a) * rr / r, Math.cos(a) * rr); m.plate([p(0.035, q - 0.5), p(0.115, q - 0.5), p(0.122, q), p(0.115, q + 0.5), p(0.035, q + 0.5)], n, paint(T.dark)) } }
  }
  // --- cabanas
  CABANAS.forEach((c, i) => {
    const [a, b] = AWNINGS[i]!, { half, high, peak, deep } = CABANA, n = 8; m.at(c.at, c.yaw)
    for (const x of [-half, half]) for (const z of [0, -deep]) m.rod([x, -0.1, z], [x, high, z], 0.035, 6, paint(T.cream))
    for (const side of [-1, 1]) for (let k = 0; k < 6; k++) { const z = -deep * k / 6, y = -deep * (k + 1) / 6; m.plate([[side * half, 0.05, z], [side * half, 0.05, y], [side * half, high, y], [side * half, high, z]], [side, 0, 0], paint(stripes(a, b, k), 0, 0.92)) }
    for (let k = 0; k < n; k++) { const x = -half + k * half * 2 / n, y = x + half * 2 / n; m.plate([[x, 0.05, -deep], [y, 0.05, -deep], [y, high, -deep], [x, high, -deep]], [0, 0, 1], paint(stripes(a, b, k), 0, 0.62)) }
    m.plate([[-half, 0.02, 0], [half, 0.02, 0], [half, 0.02, -deep], [-half, 0.02, -deep]], [0, 1, 0], paint(b, 0, 0.6))
    // The roof goes up to a point, with a ball on it that says which kind of light is in there.
    const rim = Array.from({ length: 16 }, (_, k): Vec3 => { const q = Math.floor(k / 4), t = (k % 4) / 4, p = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const, [x0, z0] = p[q]!, [x1, z1] = p[(q + 1) % 4]!; return [(x0 + (x1 - x0) * t) * (half + 0.13), high, -deep / 2 + (z0 + (z1 - z0) * t) * (deep / 2 + 0.13)] }), top: Vec3 = [0, peak, -deep / 2]
    m.tag = [0.008, i]
    rim.forEach((p, k) => { const q = rim[(k + 1) % 16]!, out: Vec3 = [(p[0] + q[0]) / 2, 0.9, (p[2] + q[2]) / 2 + deep / 2], mid = (f: Vec3): Vec3 => [f[0] * 0.42, high + (peak - high) * 0.46, -deep / 2 + (f[2] + deep / 2) * 0.42]; m.plate([p, q, mid(q), mid(p)], out, paint(stripes(a, b, k))); m.plate([mid(p), mid(q), top], out, paint(stripes(a, b, k), 0, 1.05)); const low = (f: Vec3): Vec3 => [f[0], high - 0.17, f[2]], h: Vec3 = [(p[0] + q[0]) / 2, high - 0.26, (p[2] + q[2]) / 2]; m.plate([p, q, low(q), h, low(p)], [out[0], 0, out[2]], paint(stripes(b, a, k))) })
    m.tag = still; m.ball([0, peak + 0.12, -deep / 2], [0.13, 0.13, 0.13], 10, 7, () => paint([T.tangerine, [0.30, 0.55, 1], T.toxic, T.red, T.hot][i] as Vec3, 1), () => [LIT.cabana + i, 0])
  })
  // --- the lifeguard's tower: four legs, a ladder, a deck with a rail, and shade
  m.at(TOWER.at, 0); const up = TOWER.high, tw = TOWER.half
  for (const x of [-1, 1]) for (const z of [-1, 1]) { m.rod([x * (tw + 0.25), -0.2, z * (tw + 0.1)], [x * (tw - 0.12), up, z * (tw - 0.2)], 0.075, 6, paint(T.cream)); m.rod([x * (tw - 0.12), up, z * (tw - 0.2)], [x * (tw - 0.12), up + 2.15, z * (tw - 0.2)], 0.05, 6, paint(T.cream)) }
  for (const z of [-1, 1]) m.rod([-(tw + 0.05), 0.5, z * tw * 0.98], [tw - 0.05, 1.8, z * tw * 0.92], 0.045, 5, paint(T.red)); for (const x of [-1, 1]) m.rod([x * (tw + 0.08), 0.5, -tw], [x * tw, 1.8, tw], 0.045, 5, paint(T.red))
  for (let k = 0; k < 9; k++) m.block([tw * 2 + 0.2, 0.06, 0.28], [0, up - 0.03, -tw + 0.16 + k * 0.30], () => paint(k % 2 ? T.wood : T.drift, 0, 1.05))
  for (const [x0, z0, x1, z1] of [[-1, 1, 1, 1], [-1, -1, -1, 1], [1, -1, 1, 1]] as const) for (const y of [0.42, 0.86]) m.rod([x0 * (tw - 0.1), up + y, z0 * (tw - 0.18)], [x1 * (tw - 0.1), up + y, z1 * (tw - 0.18)], 0.032, 5, paint(T.red))
  for (let k = 0; k < 8; k++) m.rod([-0.28, 0.14 + k * 0.3, -tw - 0.62 + k * 0.066], [0.28, 0.14 + k * 0.3, -tw - 0.62 + k * 0.066], 0.026, 5, paint(T.wood)); for (const x of [-0.3, 0.3]) m.rod([x, -0.1, -tw - 0.66], [x, up + 0.5, -tw - 0.05], 0.035, 5, paint(T.cream))
  for (let k = 0; k < 10; k++) { const x = -tw - 0.18 + k * (tw * 2 + 0.36) / 10, y = x + (tw * 2 + 0.36) / 10; m.plate([[x, up + 2.12, tw + 0.35], [y, up + 2.12, tw + 0.35], [y, up + 2.36, -tw - 0.05], [x, up + 2.36, -tw - 0.05]], [0, 1, 0.1], paint(stripes(T.red, T.cream, k))); m.plate([[x, up + 2.12, tw + 0.35], [y, up + 2.12, tw + 0.35], [(x + y) / 2, up + 1.94, tw + 0.35]], [0, 0, 1], paint(stripes(T.cream, T.red, k))) }
  m.block([0.62, 0.07, 0.55], [0.55, up + 0.46, 0.05], () => paint(T.red)); m.block([0.62, 0.62, 0.06], [0.55, up + 0.82, -0.24], () => paint(T.red)); for (const x of [0.30, 0.80]) m.rod([x, up, 0.25], [x, up + 0.46, 0.25], 0.03, 5, paint(T.cream))
  m.at([TOWER.at[0], up + 1.1, TOWER.at[2] - tw + 0.06]); for (let k = 0; k < 20; k++) { const a = k / 20 * TAU, b = (k + 1) / 20 * TAU, c = k % 5 < 2 ? T.red : T.cream, p = (q: number, r: number): Vec3 => [-0.6 + Math.sin(q) * r, Math.cos(q) * r - 0.35, -0.10]; m.plate([p(a, 0.19), p(b, 0.19), p(b, 0.34), p(a, 0.34)], [0, 0, -1], paint(c)) }
  m.at([TOWER.at[0], up + 2.45, TOWER.at[2]]).rod([0, 0, 0], [0, 0.5, 0], 0.03, 5, paint(T.chrome)); m.ball([0, 0.62, 0], [0.15, 0.17, 0.15], 10, 7, () => paint(T.tangerine, 1), () => [LIT.beacon, 0])
  // --- umbrellas and blankets
  for (const [i, u] of UMBRELLAS.entries()) {
    const [a, b] = AWNINGS[(u.tone + 3) % 5]!; m.at(u.at, i * 1.1, u.lean).rod([0, -0.2, 0], [0, 2.35, 0], 0.03, 6, paint(T.cream)); m.tag = [0.05, i]
    const n = 12, rim = (k: number, r: number, y: number): Vec3 => [Math.sin(k / n * TAU) * r, y, Math.cos(k / n * TAU) * r]
    for (let k = 0; k < n; k++) { const nn = rim(k + 0.5, 1, 1.4), c = paint(stripes(a, b, k)); m.plate([rim(k, 0.02, 2.42), rim(k, 0.75, 2.24), rim(k + 1, 0.75, 2.24)], nn, c); m.plate([rim(k, 0.75, 2.24), rim(k, 1.32, 1.90), rim(k + 1, 1.32, 1.90), rim(k + 1, 0.75, 2.24)], nn, c); m.plate([rim(k, 1.32, 1.90), rim(k + 0.5, 1.34, 1.74), rim(k + 1, 1.32, 1.90)], rim(k + 0.5, 1, 0), paint(stripes(b, a, k))) }
    m.tag = still
  }
  for (const [i, b] of BLANKETS.entries()) { const [a, c] = AWNINGS[(b.tone + 1) % 5]!, n = 9; m.at(b.at, b.yaw); for (let k = 0; k < n; k++) { const x = -0.85 + k * 1.7 / n, y = x + 1.7 / n, w = (u: number, v: number) => ground(b.at[0] + u * Math.cos(b.yaw) + v * Math.sin(b.yaw), b.at[2] - u * Math.sin(b.yaw) + v * Math.cos(b.yaw)) + 0.065 + 0.014 * Math.sin(u * 5 + v * 3 + i); for (let j = 0; j < 4; j++) { const z = -1 + j / 2, q = z + 0.5; m.plate([[x, w(x, z), z], [y, w(y, z), z], [y, w(y, q), q], [x, w(x, q), q]], [0, 1, 0], paint(k % 3 === 1 ? c : k % 3 ? a : blend(a, T.dark, 0.25), 0, 1)) } } }
  // A hamper, bottles that shine, and a pair of shoes nobody has come back for.
  for (const [x, z, k] of [[2.75, 5.1, 0], [15.7, -0.9, 1], [-21.3, 13.0, 2]] as const) { m.at([x, 0, z], k); m.block([0.62, 0.34, 0.4], [0, 0.18, 0], n => paint(n[1] > 0 ? T.cream : k === 1 ? T.red : T.teal)); for (let i = 0; i < 3; i++) { m.at([x + 0.45 + 0.16 * i, 0, z - 0.4 + 0.13 * i]).lathe([[0.034, 0], [0.036, 0.13], [0.013, 0.19], [0.013, 0.25]], 8, r => paint([T.toxic, T.hot, T.sunny][i]!, r < 2 ? 0.8 : 0.3), () => [(i * 4 + k) % 12, 0]) } }
  // --- bingo: a gingham cloth, with a brass weight on each corner
  m.at(BINGO.at); { const h = BINGO.half + 0.42, n = 18, edge = (i: number) => i < 2 ? -h + i * 0.21 : i > n - 2 ? h - (n - i) * 0.21 : -BINGO.half + (i - 2) * BINGO.half * 2 / (n - 4); for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { if (i > 1 && i < n - 2 && k > 1 && k < n - 2) continue; const x = edge(i), z = edge(k), x1 = edge(i + 1), z1 = edge(k + 1); m.plate([[x, 0.045, z], [x1, 0.045, z], [x1, 0.045, z1], [x, 0.045, z1]], [0, 1, 0], paint(blend(T.cream, T.red, ((i % 2) + (k % 2)) / 2))) } for (const x of [-h, h]) for (const z of [-h, h]) m.ball([x, 0.09, z], [0.13, 0.11, 0.13], 9, 6, () => paint(T.sunny, 0.3), () => [LIT.bingo, 0]) }
  // --- the fire, and logs to sit on
  m.at(FIRE); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, s = Math.sin(a), c = Math.cos(a); m.rod([s * 0.62, 0.02, c * 0.62], [-s * 0.10, 0.62, -c * 0.10], 0.075, 6, paint([0.30, 0.17, 0.16], 0.10), [LIT.fire, 0], 0.05) } for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; m.ball([Math.sin(a) * 0.92, 0.04, Math.cos(a) * 0.92], [0.19, 0.14, 0.16], 7, 5, () => paint(T.slate, 0, 0.8 + 0.04 * (i % 4)), () => NONE) }
  for (const a of [0.55, 2.6, 4.75]) { const x = Math.sin(a) * 2.45, z = Math.cos(a) * 2.45, s = Math.cos(a) * 0.95, c = -Math.sin(a) * 0.95; m.rod([x - s, 0.17, z - c], [x + s, 0.20, z + c], 0.21, 9, paint(T.drift), NONE, 0.17) }
  // --- the castle: walls round a yard, and in the yard whoever lives there
  m.at(CASTLE.at); m.lathe([[1.75, -0.04], [1.55, 0.12], [1.28, 0.15], [1.24, 0.02]], 30, k => paint(T.sand, 0, 0.8 + 0.06 * k), () => NONE)
  for (const t of CASTLE.towers) { const next = CASTLE.towers[(t.note + 1) % 12]!, mid: Vec3 = [(t.at[0] + next.at[0]) / 2, 0.22, (t.at[2] + next.at[2]) / 2]; m.at([CASTLE.at[0] + mid[0], 0, CASTLE.at[2] + mid[2]], Math.atan2(mid[0], mid[2])).block([0.34, 0.34, 0.12], [0, 0.18, 0], () => paint(T.sand, 0, 0.92)); for (const x of [-0.12, 0, 0.12]) m.block([0.065, 0.07, 0.12], [x, 0.385, 0], () => paint(T.sand)) }
  // --- tide pools, rimmed with stones and stars
  for (const [i, p] of POOLS.entries()) { m.at([p.at[0], 0, p.at[2]], i); m.lathe([[p.radius * 1.35, -0.05], [p.radius * 1.2, 0.10], [p.radius * 1.03, 0.09], [p.radius * 0.94, -0.03]], 18, () => paint(T.slate, 0, 0.9), () => NONE, { bump: t => 1 + 0.09 * Math.sin(t * 5 + i) + 0.05 * Math.sin(t * 11) }); m.lathe([[p.radius, 0.022], [p.radius * 0.6, 0.022], [0.01, 0.022]], 18, k => paint(blend(T.teal, T.toxic, 0.35 * k), 0.42 + 0.12 * k), () => [LIT.bands + 2, 0], { bump: t => 1 + 0.09 * Math.sin(t * 5 + i) }); for (let k = 0; k < 4; k++) { const a = k * 1.9 + i, x = Math.sin(a) * p.radius * 1.14, z = Math.cos(a) * p.radius * 1.14, tone = [T.tangerine, T.hot, T.plum, T.sunny][k]!; m.at([p.at[0] + x, 0.115, p.at[2] + z], a); for (let j = 0; j < 5; j++) { const q = j / 5 * TAU; m.plate([[0, 0.03, 0], [Math.sin(q - 0.5) * 0.045, 0.012, Math.cos(q - 0.5) * 0.045], [Math.sin(q) * 0.14, 0.005, Math.cos(q) * 0.14], [Math.sin(q + 0.5) * 0.045, 0.012, Math.cos(q + 0.5) * 0.045]], [0, 1, 0], paint(tone, 0.25), ALWAYS) } } }
  // Kelp, driftwood and shells along the last tide's line.
  for (let i = 0; i < 70; i++) { const x = -30 + 58 * any(), z = 11.5 + 1.6 * Math.sin(x * 0.4) + 1.5 * any(), y = ground(x, z), kind = any(); m.at([x, y, z], any() * TAU); if (kind < 0.35) for (let k = 0; k < 3; k++) { const a = k * 0.8 - 0.8, s = Math.sin(a), c = Math.cos(a), l = 0.35 + 0.4 * any(); m.plate([[0, 0.02, 0], [s * l * 0.5 + c * 0.05, 0.05, c * l * 0.5 - s * 0.05], [s * l, 0.015, c * l], [s * l * 0.5 - c * 0.05, 0.04, c * l * 0.5 + s * 0.05]], [0, 1, 0], paint([0.50, 0.40, 0.10], 0.06)) } else if (kind < 0.7) m.lathe([[0.045, 0], [0.05, 0.012], [0.02, 0.03], [0.002, 0.036]], 7, () => paint([T.pink, T.cream, T.lilac][i % 3]!), () => NONE); else m.rod([-0.3 - 0.4 * any(), 0.03, 0], [0.4, 0.06, 0.1], 0.035, 5, paint(T.drift)) }
  return m.done()
}
/** A woody with boards on its roof, parked where no car could have come down. */
export function wagon(): Kitted {
  const m = new Kit(), side: [number, number][] = [[-2.3, 0.42], [-2.35, 0.95], [-2.22, 1.10], [-1.05, 1.18], [-0.55, 1.78], [1.95, 1.80], [2.25, 1.15], [2.32, 0.42]], w = 0.84
  m.at(WAGON.at, WAGON.yaw)
  const turned = (p: readonly [number, number], z: number): Vec3 => [z, p[1], -p[0]]
  side.forEach((p, i) => { const q = side[(i + 1) % side.length]!, n: Vec3 = [0, (q[0] - p[0]), (q[1] - p[1])], glass = i === 3 || i === 5, tuck = (r: readonly [number, number]) => r[1] > 1.5 ? w - 0.10 : w; m.plate([turned(p, -tuck(p)), turned(q, -tuck(q)), turned(q, tuck(q)), turned(p, tuck(p))], [n[0], -n[1] < 0 ? Math.abs(n[1]) : n[1], n[2]], glass ? paint([0.55, 0.85, 0.95], 0.18) : paint(i === 7 ? T.dark : T.mint, 0, 1), glass ? [LIT.neon, 0] : NONE) })
  for (const s of [-1, 1]) {
    m.plate(side.map(p => turned(p, s * (p[1] > 1.5 ? w - 0.10 : w))), [s, 0, 0], paint(T.mint))
    // Wood behind the doors, windows over it.
    for (const [x0, x1] of [[-0.45, 0.72], [0.80, 2.10]] as const) { m.plate(([[x0, 0.52], [x1, 0.52], [x1, 1.10], [x0, 1.10]] as const).map(p => turned(p, s * (w + 0.012))), [s, 0, 0], paint(T.wood)); for (const x of [x0, (x0 + x1) / 2, x1]) m.plate(([[x - 0.035, 0.50], [x + 0.035, 0.50], [x + 0.035, 1.12], [x - 0.035, 1.12]] as const).map(p => turned(p, s * (w + 0.02))), [s, 0, 0], paint(T.bamboo)); for (const y of [0.52, 0.80, 1.10]) m.plate(([[x0, y - 0.03], [x1, y - 0.03], [x1, y + 0.03], [x0, y + 0.03]] as const).map(p => turned(p, s * (w + 0.02))), [s, 0, 0], paint(T.bamboo)); m.plate(([[x0 + 0.12, 1.20], [x1 - 0.08, 1.20], [x1 - 0.14, 1.70], [x0 + 0.24, 1.70]] as const).map(p => turned(p, s * (w - 0.04))), [s, 0.1, 0], paint([0.42, 0.75, 0.88], 0.2), [LIT.neon, 0]) }
    for (const x of [-1.45, 1.45]) { m.at([0, 0, 0]); const c = Math.cos(WAGON.yaw), k = Math.sin(WAGON.yaw), ring = (r: number, y: number, out: number): Vec3 => { const a: Vec3 = [s * (w + out), 0.36 + Math.sin(y) * r, -x + Math.cos(y) * r]; return [WAGON.at[0] + a[0] * c + a[2] * k, a[1], WAGON.at[2] - a[0] * k + a[2] * c] }, n: Vec3 = [s * c, 0, -s * k]; for (const [r0, r1, tone] of [[0.36, 0.25, T.dark], [0.25, 0.17, T.cream], [0.17, 0.02, T.chrome]] as const) for (let i = 0; i < 16; i++) m.plate([ring(r0, i / 16 * TAU, 0.03), ring(r0, (i + 1) / 16 * TAU, 0.03), ring(r1, (i + 1) / 16 * TAU, 0.035), ring(r1, i / 16 * TAU, 0.035)], n, paint(tone)); m.at(WAGON.at, WAGON.yaw) }
    // Eyes, and a grin of chrome.
    m.ball([s * 0.62, 0.84, 2.33], [0.15, 0.15, 0.07], 12, 7, () => paint(T.cream, 1), () => [LIT.lamps, 0]); m.lathe([[0.001, 0]], 3, () => paint(T.chrome), () => NONE)
  }
  for (let i = 0; i < 7; i++) m.rod([-0.42 + i * 0.14, 0.52, 2.35], [-0.42 + i * 0.14, 0.82, 2.37], 0.032, 5, paint(T.chrome)); for (const z of [2.42, -2.40]) m.rod([-0.86, 0.45, z], [0.86, 0.45, z], 0.075, 7, paint(T.chrome))
  for (const z of [-0.3, 1.2]) m.rod([-0.8, 1.88, -z], [0.8, 1.88, -z], 0.03, 5, paint(T.chrome))
  for (const [k, x] of [-0.38, 0.24].entries()) { const tone = [T.hot, T.sunny][k]!; m.body(Array.from({ length: 11 }, (_, i) => { const t = i / 10; return { at: [x, 1.97 + 0.04 * k, 1.35 - t * 3.0] as Vec3, wide: 0.27 * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)) ** 0.6 + 0.005, deep: 0.035 } }), 8, (r, t) => paint(Math.abs(Math.sin(t)) < 0.3 ? T.cream : tone)) }
  return m.done()
}
/** Sets out what every television is made of, but for its picture, and where that picture goes. */
export function televisions(): Kitted {
  const m = new Kit()
  for (const t of TELEVISIONS) {
    const place = tvPlace(t), put = (p: Vec3) => place(p), dir = (n: Vec3): Vec3 => { const a = place([0, 0, 0]), b = place(n); return [(b[0] - a[0]) / t.size, (b[1] - a[1]) / t.size, (b[2] - a[2]) / t.size] }, shell = [T.wood, T.teal, T.hot][t.kind]!, trim = [T.bamboo, T.cream, T.cream][t.kind]!
    m.at()
    const box = ([w, h, d]: Vec3, [x, y, z]: Vec3, c: Paint, own: Own = NONE, taper = 1) => { for (const [axis, way] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) { const n: Vec3 = [0, 0, 0]; n[axis] = way; const u = (axis + 1) % 3, v = (axis + 2) % 3, half = [w / 2, h / 2, d / 2]; m.plate(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => { const p: Vec3 = [0, 0, 0]; p[axis] = way * half[axis]!; p[u] = a * half[u]!; p[v] = b * half[v]!; const k = p[2] < 0 ? taper : 1; return put([x + p[0] * k, y + p[1] * k, z + p[2]]) }), dir(n), paint([c[0], c[1], c[2]] as unknown as Vec3, c[3], n[1] > 0 ? 1.05 : n[1] < 0 ? 0.6 : 0.92), own) } }
    // A box that narrows to the back, a bright frame, a panel with two knobs, and rabbit ears.
    box([1, 0.80, 0.56], [0, 0.40, -0.28], paint(shell), NONE, 0.82); box([1.02, 0.82, 0.05], [0, 0.40, 0.01], paint(trim)); box([0.20, 0.70, 0.03], [0.375, 0.40, 0.045], paint(shell, 0, 0.7))
    for (const y of [0.60, 0.42]) { const n = 10, mid = put([0.375, y, 0.09]); m.face(...[m.point(mid, dir([0, 0, 1]), paint(T.chrome), NONE)], ...Array.from({ length: n + 1 }, (_, i) => m.point(put([0.375 + Math.cos(i / n * TAU) * 0.055, y + Math.sin(i / n * TAU) * 0.055, 0.075]), dir([0, 0, 1]), paint(T.chrome, 0, 0.8), NONE))) }
    for (let i = 0; i < 4; i++) box([0.12, 0.018, 0.012], [0.375, 0.16 + i * 0.045, 0.065], paint(trim))
    for (const s of [-1, 1]) { m.tube([put([0, 0.80, -0.2]), put([s * 0.34, 1.32, -0.24])], () => 0.011 * t.size, 5, () => paint(T.chrome), () => NONE); const end = put([s * 0.35, 1.335, -0.24]); m.ball(end, [0.028, 0.028, 0.028], 6, 4, () => paint(T.hot, 1), () => [LIT.tube + t.channel % 1, 0]) }
  }
  return m.done()
}
/** From a television's own measures (1 wide, front along +z) to the beach. */
export function tvPlace(t: Television): (p: Vec3) => Vec3 {
  const cy = Math.cos(t.yaw), sy = Math.sin(t.yaw), ct = Math.cos(t.tilt), st = Math.sin(t.tilt), cr = Math.cos(t.roll), sr = Math.sin(t.roll)
  return ([x0, y0, z0]) => { const x = x0 * t.size, y = y0 * t.size, z = z0 * t.size, a = x * cr - y * sr, b = x * sr + y * cr, c = b * ct - z * st, d = b * st + z * ct; return [t.at[0] + a * cy + d * sy, t.at[1] + c, t.at[2] - a * sy + d * cy] }
}
/** How wide and high a picture is on a set one metre wide, and where its middle is. */
export const TUBE = { at: [-0.115, 0.405, 0.05] as Vec3, wide: 0.70, high: 0.56 }
/** The pictures: a bulging pane for each set. \`own\`: across and up, -1 to 1; \`more\`: its channel, and a number of its own. */
export function tubes(): Kitted {
  const m = new Kit(), n = 8
  TELEVISIONS.forEach((t, i) => {
    const place = tvPlace(t), zero = place([0, 0, 0]); m.at().tag = [t.channel, i]
    const ids = Array.from({ length: n + 1 }, (_, r) => Array.from({ length: n + 1 }, (_, k) => { const u = k / n * 2 - 1, v = r / n * 2 - 1, corner = 1 - 0.055 * (u * u * v * v), bulge = 0.055 * (1 - u * u) * (1 - v * v) + 0.012, p = place([TUBE.at[0] + u * TUBE.wide / 2 * corner, TUBE.at[1] + v * TUBE.high / 2 * corner, TUBE.at[2] + bulge]), q = place([u * 0.35, v * 0.35, 1]); return m.point(p, [q[0] - zero[0], q[1] - zero[1], q[2] - zero[2]], paint(T.white, 1), [u, v]) }))
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) m.face(ids[r]![k]!, ids[r]![k + 1]!, ids[r + 1]![k + 1]!, ids[r + 1]![k]!)
  })
  return m.done()
}
/** One tower of the castle, a metre high: drawn twelve times, each stretched to its note. */
export function castleTower(): Kitted {
  const m = new Kit(); m.lathe([[0.165, 0], [0.150, 0.86], [0.18, 0.88], [0.18, 1.0]], 12, k => paint(T.sand, 0, 0.86 + 0.05 * k), () => NONE); m.lathe([[0.18, 1.0], [0.01, 1.32]], 12, k => paint(blend(T.hot, T.sunny, k), 0.75), () => [0, 0]); for (const y of [0.35, 0.62]) for (const a of [0, 2.1, 4.2]) m.plate([[Math.sin(a - 0.2) * 0.162, y, Math.cos(a - 0.2) * 0.162], [Math.sin(a + 0.2) * 0.162, y, Math.cos(a + 0.2) * 0.162], [Math.sin(a + 0.2) * 0.160, y + 0.09, Math.cos(a + 0.2) * 0.160], [Math.sin(a - 0.2) * 0.160, y + 0.09, Math.cos(a - 0.2) * 0.160]], [Math.sin(a), 0, Math.cos(a)], paint(T.sunny, 1), [0, 0])
  return m.done()
}
/** An anemone, shut or open by a number of its own: \`own\` is how far along an arm a point is. */
export function anemone(): Kitted {
  const m = new Kit(); m.lathe([[0.5, 0], [0.42, 0.35], [0.5, 0.55], [0.3, 0.6], [0.02, 0.52]], 12, k => paint(blend(T.plum, T.hot, k / 4), k > 2 ? 0.6 : 0.1), k => [0, k > 2 ? 0.1 : 0])
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, s = Math.sin(a), c = Math.cos(a), r0 = 0.36, path = [0, 0.33, 0.66, 1].map((t): Vec3 => [s * (r0 + 0.55 * t), 0.55 + 0.55 * t - 0.32 * t * t, c * (r0 + 0.55 * t)]); m.tag = at => [Math.max(0, Math.hypot(at[0], at[2]) - r0), i]; m.tube(path, t => 0.075 * (1 - 0.65 * t), 5, t => paint(blend(T.white, T.toxic, t), 0.35 + 0.6 * t), t => [0, t]) }
  return m.done()
}
/** Long shadows, toward the cliff. `own`: across, -1 to 1, and how far along, 0 to 1. */
export function shadows(): Kitted {
  const m = new Kit()
  // Clip each actual terrain triangle against the tapered shadow footprint. Y is
  // interpolated on that same triangle, so the overlay cannot cut through the sand.
  const clip = (poly: Vec3[], distance: (p: Vec3) => number): Vec3[] => {
    const out: Vec3[] = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!, da = distance(a), db = distance(b)
      if (da >= 0) out.push(a)
      if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]) }
    }
    return out
  }
  const cast = ([x, , z]: Vec3, wide: number, high: number) => {
    const long = Math.min(17, high * 3.1), back = Math.max(-19.2, z - long)
    if (back >= z) return
    const t = (p: Vec3) => (z - p[2]) / long, mid = (u: number) => x - long * u * 0.06, width = (u: number) => wide * (1 + 0.25 * u)
    const cut = [(p: Vec3) => z - p[2], (p: Vec3) => p[2] - back, (p: Vec3) => p[0] - mid(t(p)) + width(t(p)), (p: Vec3) => mid(t(p)) + width(t(p)) - p[0]]
    const left = Math.min(x - wide, mid((z - back) / long) - width((z - back) / long)), right = Math.max(x + wide, mid((z - back) / long) + width((z - back) / long))
    const point = (a: number, b: number): Vec3 => [a, ground(a, b) + 0.018, b]
    for (let j = 0; j < SAND_ZS.length - 1; j++) {
      const z0 = SAND_ZS[j]!, z1 = SAND_ZS[j + 1]!; if (z1 < back || z0 > z) continue
      for (let i = 0; i < SAND_XS.length - 1; i++) {
        const x0 = SAND_XS[i]!, x1 = SAND_XS[i + 1]!; if (x1 < left || x0 > right) continue
        const a = point(x0, z0), b = point(x1, z0), c = point(x1, z1), d = point(x0, z1)
        for (const tri of [[a, b, c], [a, c, d]]) {
          const poly = cut.reduce((p, plane) => clip(p, plane), tri)
          // Discard zero-area contacts along clipping boundaries.
          const area = poly.reduce((v, p, k) => { const q = poly[(k + 1) % poly.length]!; return v + p[0] * q[2] - q[0] * p[2] }, 0)
          if (poly.length < 3 || Math.abs(area) < 1e-8) continue
          m.plate(poly, [0, 1, 0], paint(T.white), k => { const p = poly[k]!, u = t(p); return [(p[0] - mid(u)) / width(u), u] })
        }
      }
    }
  }
  for (const b of BOARDS) cast(b.at, 0.26, 2.2); for (const d of DRUMS) cast(d.at, 0.42, 0.88); cast([RADIO.at[0], 0, RADIO.at[2] + 0.2], 1.25, 2.3); for (const c of CABANAS) cast([c.at[0], 0, c.at[2] - 1.6], 1.0, 1.1)
  for (const u of UMBRELLAS) cast([u.at[0], 0, u.at[2] - 4.4], 1.3, 0.75); cast([TOWER.at[0], 0, TOWER.at[2] + 0.5], 1.5, 5); for (const r of ROCKS) if (r.at[2] < 14) cast([r.at[0], 0, r.at[2]], r.size[0] * 0.8, r.size[1]); cast([CASTLE.at[0], 0, CASTLE.at[2]], 1.4, 1.0); cast([WAGON.at[0], 0, WAGON.at[2]], 1.7, 1.7); for (const t of TELEVISIONS) if (t.at[1] < 0.3 && t.at[2] < 14) cast(t.at, 0.5 * t.size, 0.8 * t.size)
  return m.done()
}
