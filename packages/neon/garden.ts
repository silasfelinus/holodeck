// What grows and stands on the roof of Neon Neko Underground since its owner's first visit
// (Conductor resonance-worlds t-030), all of it made here: cherry trees of light, planters, vines,
// paper lanterns, neon signs, the beat machine, the paw drum, fog cannons, drones and an airship.
// A point's colour has its own light as its fourth number. `own` says how it moves and what
// lights it: a number of its own, and one of KINDS.
import { Maker, faced } from '../abyssal/shapes.ts'
import type { Shape } from '../abyssal/shapes.ts'
import type { Vec3 } from './blob.ts'
import { BEANS, BOARDS, CANNONS, CANNON_HIGH, DRONES, GRID, LANTERNS, PADS, PAW, RAIL, ROOF, SIGNS, TREES, onPaw, padAt, placed, railPoint } from './plan.ts'
import type { SignPicture } from './plan.ts'

/** 0 stands (own.x: the note that lights it, or -1), 1 always lit, 2 blossom of tree own.x, 3 a leaf own.x of the way out, 4 a bulb on vine floor(own.x), 5 sign, 6 lantern, 7 pad, 8 bean, 9 rail, 10 drone, 11 a cannon's button, 12 hangs from the roof of light. */
export const KINDS = { stands: 0, lit: 1, blossom: 2, leaf: 3, bulb: 4, sign: 5, lantern: 6, pad: 7, bean: 8, rail: 9, drone: 10, button: 11, hangs: 12 } as const
type Paint = readonly [number, number, number, number]
const TAU = Math.PI * 2, BOTH = [-1, 1] as const
const INK: Vec3 = [0.1, 0.075, 0.19], PLUM: Vec3 = [0.27, 0.12, 0.36], STEEL: Vec3 = [0.3, 0.3, 0.46], PINK: Vec3 = [1, 0.4, 0.74], CYAN: Vec3 = [0.36, 0.92, 0.98], GOLD: Vec3 = [1, 0.78, 0.36], WHITE: Vec3 = [0.95, 0.92, 1], VIOLET: Vec3 = [0.62, 0.42, 1], LEAF: Vec3 = [0.1, 0.5, 0.46], RED: Vec3 = [1, 0.3, 0.36]
const paint = (c: Readonly<Vec3>, glow = 0, k = 1): Paint => [c[0] * k, c[1] * k, c[2] * k, glow]
const none = [-1, 0] as const, lit = [-1, 1] as const
const lose = (n: number) => { const s = Math.sin(n * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s) }

/** Trees in tubs. `sides` cuts them for one mesh to each side, so that what nobody looks at is not drawn. */
export function trees(list: readonly number[]): Shape {
  const m = new Maker()
  for (const n of list) {
    const { at, size, crown } = TREES[n]!, r = (k: number) => lose(n * 17 + k), put = (p: Vec3): Vec3 => [at[0] + p[0] * size, p[1] * size, at[2] + p[2] * size]
    m.at(at).lathe([[0.62, 0], [0.7, 0.5], [0.66, 0.56], [0.58, 0.5]], 8, k => paint(INK, 0, k > 1 ? 1.8 : 1.3), () => none).lathe([[0.01, 0.47], [0.6, 0.47]], 8, () => paint(PLUM, 0, 0.5), () => none).lathe([[0.695, 0.36], [0.72, 0.4], [0.705, 0.44]], 8, () => paint(PINK, 0.95), () => [TREES[n]!.note, 0])
    const lean = (r(1) - 0.5) * 0.5, fork: Vec3 = [lean * 0.6, 1.5, (r(2) - 0.5) * 0.4], bark = (t: number): Paint => paint([0.24, 0.13, 0.27], 0, 0.8 + 0.5 * t)
    m.at().tube([put([0, 0.42 / size, 0]), put([-lean * 0.3, 0.95, 0.05]), put(fork)], t => (0.14 - 0.045 * t) * size, 7, bark, () => none, false)
    // A crown of clouds, each on its own branch, and the lowest hang.
    const clouds = 8
    for (let i = 0; i < clouds; i++) {
      const a = i / clouds * TAU * 2.4 + r(3), out = i === 0 ? 0.12 : 0.5 + 0.42 * r(i + 4), y = (i === 0 ? 0.62 : -0.38 + 0.9 * r(i + 20)), c: Vec3 = [Math.sin(a) * out, 2.75 + y, Math.cos(a) * out], w = 0.5 + 0.24 * r(i + 40)
      m.tube([put(fork), put([(fork[0] + c[0]) / 2 + 0.06, (fork[1] + c[1]) / 2 + 0.12, (fork[2] + c[2]) / 2]), put(c)], t => (0.065 - 0.045 * t) * size, 5, bark, () => none, false)
      m.ball(put(c), [w * size, w * 0.74 * size, w * size], 11, 8, up => paint(i % 3 === 1 ? [1, 0.7, 0.9] : [1, 0.52, 0.78], 0.5 + 0.3 * up), () => [n, KINDS.blossom], d => 1 + 0.16 * Math.sin(d[0] * 7 + i * 2) * Math.cos(d[2] * 6 + d[1] * 5 + i))
    }
  }
  return faced(m.s)
}

/** The low wall along one side, with its rail of light, planters before it and what grows in them. 0 left, 1 front, 2 right, 3 back. */
export function edge(side: 0 | 1 | 2 | 3): Shape {
  const m = new Maker(), deep = ROOF.front - ROOF.back, wide = ROOF.x * 2, long = side % 2 ? wide : deep, start = [0, deep, deep + wide, deep * 2 + wide][side]!, mid = railPoint(start + long / 2), yaw = [Math.PI / 2, Math.PI, -Math.PI / 2, 0][side]!
  // In its own metres it runs along x, and its front, toward the club, is +z.
  m.at([mid[0], 0, mid[2]], yaw).block([long + 0.3, ROOF.high - 0.06, 0.3], [0, (ROOF.high - 0.06) / 2, -0.16], n => paint(INK, 0, n[1] > 0 ? 1.9 : 1.2))
  const at = (x: number, y: number, z: number): Vec3 => placed([mid[0], 0, mid[2]], yaw, [x, y, z])
  const steps = Math.round(long / 0.7); m.at().tube(Array.from({ length: steps + 1 }, (_, i): Vec3 => { const p = railPoint(start + 0.001 + (long - 0.002) * i / steps); return [p[0], p[1] + 0.02, p[2]] }), () => 0.034, 5, () => paint(WHITE, 1), t => [(start + long * t) % RAIL, KINDS.rail], false)
  m.at([mid[0], 0, mid[2]], yaw); for (let i = 0; i < Math.floor(long / 1.9); i++) m.block([1.1, 0.035, 0.02], [(i - (Math.floor(long / 1.9) - 1) / 2) * 1.9, 0.62, 0.0], () => paint(i % 2 ? PINK : CYAN, 0.8), [(i * 5) % 12, 0])
  // A trough, and leaves out of it: blades that light up toward their ends, and broad ones between them.
  const trough = side === 1 ? 0 : 0.36
  if (trough) m.block([long - 1.2, trough, 0.5], [0, trough / 2, 0.27], n => paint(PLUM, 0, n[1] > 0 ? 0.35 : 0.62), [-1, 0]).block([long - 1.2, 0.03, 0.02], [0, trough - 0.05, 0.525], () => paint(VIOLET, 0.75), [-1, 1])
  if (trough) for (let i = 0; i < Math.floor((long - 1.4) / 0.36); i++) {
    const x = -long / 2 + 0.85 + i * 0.36 + 0.14 * (lose(i * 3 + side) - 0.5), z = 0.27 + 0.2 * (lose(i * 5 + side) - 0.5), broad = lose(i * 7 + side * 3) > 0.62, blades = broad ? 4 : 5, tone: Vec3 = broad ? [0.12, 0.42, 0.55] : lose(i * 11) > 0.5 ? LEAF : [0.36, 0.2, 0.6]
    for (let b = 0; b < blades; b++) {
      const a = b / blades * TAU + lose(i * 13 + b) * 1.2, tall = (broad ? 0.56 : 0.66) + 0.6 * lose(i * 19 + b), reach = (broad ? 0.44 : 0.26) + 0.16 * lose(i * 23 + b), w = broad ? 0.105 : 0.034, s = Math.sin(a), c = Math.cos(a), rows = 3, ids: [number, number][] = []
      for (let k = 0; k <= rows; k++) { const t = k / rows, half = w * (broad ? Math.sin(Math.PI * (0.12 + 0.86 * t)) : 1 - 0.85 * t), y = trough - 0.02 + tall * (t - 0.32 * t * t), out = reach * t * t; ids.push([-1, 1].map(e => m.at().point(at(x + s * out + c * half * e, y, z + (c * out - s * half * e) * 0.6), side % 2 ? [0, 0.6, 0.8] : [0, 1, 0.2], paint(tone, 0.95 * t * t, 0.8 + 1.0 * t), [t, KINDS.leaf])) as [number, number]) }
      for (let k = 0; k < rows; k++) { m.face(ids[k]![0], ids[k]![1], ids[k + 1]![1], ids[k + 1]![0]) }
    }
  }
  return m.s
}

/** Lines that a sign is bent from: about two units across, from the middle. */
type Line = { tone: Vec3; points: readonly (readonly [number, number])[] }
const arc = (x: number, y: number, rx: number, ry: number, from = 0, to = TAU, steps = 16): [number, number][] => Array.from({ length: steps + 1 }, (_, i) => { const a = from + (to - from) * i / steps; return [x + Math.sin(a) * rx, y + Math.cos(a) * ry] })
export const SIGN_LINES: Readonly<Record<SignPicture, readonly Line[]>> = {
  moon: [{ tone: GOLD, points: [...arc(0, 0, 0.88, 0.88, 0.75, 5.5, 18), ...arc(0.34, 0.12, 0.62, 0.66, 5.1, 1.5, 12)] }, { tone: CYAN, points: [[0.55, 0.62], [0.62, 0.42], [0.82, 0.36], [0.62, 0.28], [0.55, 0.08], [0.48, 0.28], [0.28, 0.36], [0.48, 0.42], [0.55, 0.62]] }],
  cloud: [{ tone: CYAN, points: [[-0.72, -0.12], ...arc(-0.6, 0.12, 0.3, 0.28, 3.6, 6.4, 6), ...arc(-0.12, 0.4, 0.42, 0.4, 4.9, 7.4, 8), ...arc(0.52, 0.18, 0.36, 0.32, 5.8, 9.0, 8), [-0.72, -0.12]] }, ...[-0.5, 0, 0.5].map((x): Line => ({ tone: PINK, points: [[x + 0.1, -0.32], [x - 0.08, -0.74]] }))],
  paw: [{ tone: PINK, points: arc(0, -0.34, 0.54, 0.42) }, ...[[-0.76, 0.24], [-0.27, 0.64], [0.27, 0.64], [0.76, 0.24]].map(([x, y]): Line => ({ tone: CYAN, points: arc(x!, y!, 0.18, 0.25, 0, TAU, 10) }))],
  crown: [{ tone: GOLD, points: [[-0.86, -0.5], [-0.96, 0.42], [-0.44, 0.02], [0, 0.72], [0.44, 0.02], [0.96, 0.42], [0.86, -0.5], [-0.86, -0.5]] }, { tone: PINK, points: [[-0.8, -0.7], [0.8, -0.7]] }],
  fish: [{ tone: CYAN, points: [[-0.46, 0], [-0.1, 0.4], [0.42, 0.42], [0.94, 0.02], [0.42, -0.38], [-0.1, -0.36], [-0.46, 0], [-0.98, 0.4], [-0.84, 0], [-0.98, -0.4], [-0.46, 0]] }, { tone: PINK, points: arc(0.52, 0.08, 0.07, 0.07, 0, TAU, 8) }, ...[0.16, -0.06].map((x): Line => ({ tone: GOLD, points: arc(x, 0, 0.12, 0.2, 0.5, 2.6, 6) }))],
  boba: [{ tone: PINK, points: [[-0.52, 0.42], [-0.36, -0.86], [0.36, -0.86], [0.52, 0.42]] }, { tone: CYAN, points: [...arc(0, 0.42, 0.56, 0.36, -Math.PI / 2, Math.PI / 2, 10), [-0.56, 0.42]] }, { tone: GOLD, points: [[0.02, 0.36], [0.24, 1.0]] }, ...[[-0.18, -0.66], [0.04, -0.72], [0.2, -0.56], [-0.04, -0.48]].map(([x, y]): Line => ({ tone: VIOLET, points: arc(x!, y!, 0.075, 0.075, 0, TAU, 7) }))],
  ramen: [{ tone: RED, points: [[-0.86, 0.02], [0.86, 0.02], [0.6, -0.5], [0.34, -0.66], [-0.34, -0.66], [-0.6, -0.5], [-0.86, 0.02]] }, ...[-0.4, -0.05, 0.3].map((x, i): Line => ({ tone: i % 2 ? WHITE : CYAN, points: Array.from({ length: 7 }, (_, k): [number, number] => [x + 0.08 * Math.sin(k * 1.4 + i), 0.2 + k * 0.1]) })), { tone: GOLD, points: [[0.42, 0.12], [0.98, 0.86]] }, { tone: GOLD, points: [[0.56, 0.12], [1.08, 0.74]] }],
  heart: [{ tone: PINK, points: Array.from({ length: 25 }, (_, i) => { const a = i / 24 * TAU; return [0.92 * Math.sin(a) ** 3, 0.08 + (0.74 * Math.cos(a) - 0.28 * Math.cos(2 * a) - 0.11 * Math.cos(3 * a) - 0.05 * Math.cos(4 * a))] as const }) }, { tone: CYAN, points: [[-1.0, -0.52], [-0.36, -0.12]] }, { tone: CYAN, points: [[0.42, 0.34], [0.98, 0.7], [0.74, 0.72]] }],
}
export function signs(): Shape {
  const m = new Maker()
  SIGNS.forEach(({ picture, at, yaw, size }, i) => {
    // A dark plate on a mast, and glass bent before it. Whoever faces it has its +x at their left.
    const first = SIGN_LINES[picture][0]!.tone; m.at(at, yaw).block([size * 2.36, size * 2.2, 0.07], [0, 0, -0.1], n => n[2] > 0 ? paint(first, 0.17, 0.32) : paint(INK, 0, 1.4), [i, KINDS.sign]); m.block([0.09, at[1] - size * 1.18, 0.09], [0, -(at[1] + size * 1.18) / 2, -0.12], () => paint(STEEL, 0, 0.7))
    for (const s of BOTH) { m.block([0.035, size * 2.24, 0.1], [s * size * 1.19, 0, -0.09], () => paint(first, 0.55), [i, KINDS.sign]); m.block([size * 2.4, 0.035, 0.1], [0, s * size * 1.11, -0.09], () => paint(first, 0.55), [i, KINDS.sign]) }
    for (const { tone, points } of SIGN_LINES[picture]) m.tube(points.map(([x, y]): Vec3 => [-x * size * 0.94, y * size * 0.94, 0.03]), () => 0.036, 5, () => paint(tone, 1), () => [i, KINDS.sign], false)
  })
  return faced(m.s)
}

export function lanterns(): Shape {
  const m = new Maker()
  LANTERNS.forEach(({ at }, i) => {
    const own = (): readonly [number, number] => [i, KINDS.lantern], tone: Vec3 = i % 3 === 0 ? CYAN : i % 3 === 1 ? PINK : GOLD
    // Its own middle hangs a little under the string; the shader swings all of it about `at`.
    m.at(at).tube([[0, 0, 0], [0, -0.12, 0]], () => 0.008, 3, () => paint(WHITE, 0.2), own, false).ball([0, -0.31, 0], [0.22, 0.19, 0.22], 12, 8, up => paint(tone, 0.62 - 0.2 * Math.abs(up)), own, d => 1 + 0.035 * Math.cos(d[1] * 22))
    for (const e of BOTH) m.tube([[e * 0.11, -0.17, 0], [e * 0.155, -0.05, 0]], t => 0.055 * (1 - 0.94 * t), 5, () => paint(tone, 0.6), own, false)
    // A face, on both sides, for whoever comes from either way.
    for (const z of BOTH) { for (const e of BOTH) m.ball([e * 0.075, -0.29, z * 0.205], [0.02, 0.03, 0.012], 6, 4, () => paint(INK), own); m.tube([[-0.035, -0.355, z * 0.212], [-0.016, -0.368, z * 0.215], [0, -0.352, z * 0.216], [0.016, -0.368, z * 0.215], [0.035, -0.355, z * 0.212]], () => 0.006, 3, () => paint(INK), own, false) }
    m.tube([[0, -0.49, 0], [0, -0.66, 0]], t => 0.012 + 0.014 * t, 5, () => paint(tone, 0.5), own, false)
  })
  // The strings themselves, between the lines of the roof.
  for (const z of new Set(LANTERNS.map(l => l.at[2]))) m.at().tube(Array.from({ length: 21 }, (_, i): Vec3 => { const x = (i / 10 - 1) * 7.6; return [x, 4.72 - 0.62 * (1 - (x / 7.6) ** 2) + (Math.abs(x) > 7.5 ? 0.6 : 0), z] }), () => 0.011, 3, () => paint(VIOLET, 0.3), () => none, false)
  return faced(m.s)
}
/** Vines that hang from the roof of light and over the wall behind the booth, with a bulb at every leaf. */
export const VINES = 30
export function vines(): Shape {
  const m = new Maker()
  for (let i = 0; i < VINES; i++) {
    const s = i % 2 ? 1 : -1, z = -9.2 + (i >> 1) * 0.86 + 0.2 * lose(i), top: Vec3 = [s * 7.6, 5.4, z], long = 0.8 + 1.5 * lose(i * 3 + 1), way = lose(i * 7) * TAU, at = (t: number): Vec3 => [top[0] + 0.1 * Math.sin(t * 5 + way) * t, top[1] - long * t, top[2] + 0.1 * Math.cos(t * 4 + way) * t], own = (t: number): readonly [number, number] => [i + t * 0.98, KINDS.hangs]
    m.at().tube([0, 0.33, 0.66, 1].map(at), () => 0.012, 3, () => paint([0.12, 0.34, 0.32]), own, false)
    for (let k = 1; k <= Math.round(long / 0.16); k++) {
      const t = k / Math.round(long / 0.16), p = at(t), a = k * 2.4 + way, d: Vec3 = [Math.sin(a), 0, Math.cos(a)], l = 0.13, w = 0.05, tone = paint(k % 3 ? LEAF : [0.3, 0.2, 0.55], 0.1, 0.9), n: Vec3 = [d[0] * 0.5, 0.8, d[2] * 0.5], id = [[0, 0], [0.5, 1], [1, 0], [0.5, -1]].map(([u, v]) => m.point([p[0] + d[0] * l * u! + d[2] * w * v!, p[1] - l * u! * 0.6, p[2] + d[2] * l * u! - d[0] * w * v!], n, tone, own(t))); m.face(...id)
      if (k % 2) m.ball([p[0], p[1] - 0.03, p[2]], [0.022, 0.028, 0.022], 5, 3, () => paint(WHITE, 1), () => [i + t * 0.98, KINDS.bulb])
    }
  }
  return m.s
}

/** The beat machine: a tall case with a cat's ears, forty pads, and marks for the four beats. */
const ROW_TONES: readonly Vec3[] = [PINK, GOLD, CYAN, [0.6, 1, 0.6], VIOLET]
export function beatMachine(): Shape {
  const m = new Maker(), { at, yaw, steps, rows, pitch, low, face } = GRID, wide = steps * pitch, high = rows * pitch, mid = low + (rows - 1) * pitch / 2
  m.at(at, yaw).block([wide + 0.34, high + 0.3, 0.2], [0, mid, face - 0.14], n => paint(INK, 0, n[1] > 0 ? 1.9 : n[2] > 0 ? 0.75 : 1.3)); for (const s of BOTH) m.block([0.14, mid - high / 2, 0.34], [s * (wide / 2 - 0.1), (mid - high / 2 - 0.1) / 2, face - 0.14], () => paint(PLUM, 0, 0.9)); m.block([wide, 0.06, 0.6], [0, 0.03, face - 0.14], () => paint(PLUM, 0, 0.8))
  const y0 = mid - high / 2 - 0.13, y1 = mid + high / 2 + 0.13, x = wide / 2 + 0.15; for (const [a, b] of [[[-x, y0, 0], [x, y0, 0]], [[-x, y1, 0], [x, y1, 0]], [[-x, y0, 0], [-x, y1, 0]], [[x, y0, 0], [x, y1, 0]]] as [Vec3, Vec3][]) m.tube([a, b].map(p => [p[0], p[1], face - 0.03] as Vec3), () => 0.018, 4, () => paint(PINK, 1), () => lit, false)
  for (let i = 0; i < PADS; i++) m.block([pitch * 0.82, pitch * 0.82, 0.05], padAt(i), n => paint(ROW_TONES[Math.floor(i / steps)]!, n[2] > 0 ? 1 : 0.5), [i, KINDS.pad])
  for (let i = 0; i < steps; i += 2) m.block([pitch * 1.86, 0.03, 0.02], [((steps - 2) / 2 - i) * pitch, low - pitch / 2 - 0.045, face - 0.02], () => paint(i % 4 ? CYAN : WHITE, 0.85), [-1, 1])
  // Its ears are two more buttons: one wipes it clean, one deals another beat.
  for (const e of [0, 1]) { const [ex, ey] = padAt(PADS + e), s = Math.sign(ex); const own = [PADS + e, KINDS.pad] as const, tri = (z: number, k: number, tone: Paint) => [[-0.25, -0.26], [0.25, -0.26], [s * 0.12, 0.3]].map(([u, v]) => m.point([ex + u! * k, ey + v! * k, z], [0, 0, 1], tone, own)); m.face(...tri(face - 0.04, 1.12, paint(PLUM, 0.1))); m.face(...tri(face + 0.004, 0.84, paint(e ? CYAN : RED, 1))) }
  return faced(m.s)
}

/** A flat pad on the drum's slope, a little higher in the middle. */
export function pawDrum(): Shape {
  const m = new Maker(), { at, yaw, high, lean } = PAW, up: Vec3 = [0, Math.cos(lean), Math.sin(lean)]
  m.at(at, yaw).lathe([[0.42, 0], [0.4, 0.08], [0.13, 0.14], [0.12, high - 0.2]], 10, () => paint(PLUM, 0, 0.9), () => none).lathe([[0.43, 0.05], [0.445, 0.075], [0.43, 0.1]], 16, () => paint(CYAN, 0.95), () => lit)
  const slab = (ring: readonly (readonly [number, number])[], out: number, n: Vec3, tone: Paint, own: readonly [number, number], dome = 0) => { const c = ring.reduce((a, p) => [a[0]! + p[0] / ring.length, a[1]! + p[1] / ring.length], [0, 0]), middle = m.point(onPaw(c[0]!, c[1]!, out + dome), n, tone, own), ids = ring.map(([u, v]) => m.point(onPaw(u, v, out), n, tone, own)); ids.forEach((id, i) => m.face(middle, id, ids[(i + 1) % ids.length]!)) }
  const plate = arc(0, 0.06, 0.82, 0.62, 0, TAU, 28).slice(0, -1); slab(plate, -0.02, up, paint(INK, 0, 1.3), none); slab(plate, -0.1, [-up[0], -up[1], -up[2]], paint(INK, 0, 0.8), none)
  m.tube([...plate, plate[0]!, plate[1]!].map(([u, v]) => onPaw(u, v, -0.05)), () => 0.045, 5, () => paint(PLUM, 0, 1.3), () => none, false); m.tube([...plate, plate[0]!, plate[1]!].map(([u, v]) => onPaw(u * 1.02, v * 1.02, -0.01)), () => 0.016, 4, () => paint(CYAN, 1), () => lit, false)
  BEANS.forEach(({ u, v, ru, rv }, i) => { const own = [i, KINDS.bean] as const, ring = (k: number) => arc(u, v, ru * k, rv * k, 0, TAU, i ? 14 : 22).slice(0, -1), low = ring(1), top = ring(0.88); slab(top, 0.05, up, paint(PINK, 0.95), own, 0.02); const a = low.map(([x, y]) => m.point(onPaw(x, y, -0.01), [0, 0.5, 0.8], paint(PINK, 0.5, 0.7), own)), b = top.map(([x, y]) => m.point(onPaw(x, y, 0.05), [0, 0.8, 0.5], paint(PINK, 0.8), own)); a.forEach((id, k) => { const n = (k + 1) % a.length; m.face(id, a[n]!, b[n]!, b[k]!) }) })
  return faced(m.s)
}

export function cannons(): Shape {
  const m = new Maker()
  CANNONS.forEach((at, i) => {
    m.at(at).lathe([[0.2, 0], [0.2, 0.05], [0.13, 0.1], [0.13, CANNON_HIGH - 0.2], [0.17, CANNON_HIGH - 0.12], [0.17, CANNON_HIGH - 0.05]], 12, k => paint(STEEL, 0, k % 2 ? 0.8 : 0.55), () => none).lathe([[0.135, 0.42], [0.15, 0.45], [0.135, 0.48]], 12, () => paint(i % 2 ? PINK : CYAN, 0.95), () => [i * 3, 0]).ball([0, CANNON_HIGH - 0.05, 0], [0.135, 0.075, 0.135], 12, 6, () => paint(i % 2 ? PINK : CYAN, 1), () => [i, KINDS.button])
  })
  return faced(m.s)
}
/** One mesh for all of the drones: each is put where it flies by the shader. */
export function drones(): Shape {
  const m = new Maker()
  for (let i = 0; i < DRONES; i++) {
    const own = (): readonly [number, number] => [i, KINDS.drone], tone: Vec3 = [CYAN, PINK, GOLD, VIOLET, CYAN][i]!
    m.at().ball([0, 0, 0], [0.17, 0.12, 0.19], 10, 7, () => paint(WHITE, 0.08, 0.7), own).ball([0, -0.13, 0.03], [0.06, 0.05, 0.06], 7, 5, () => paint(tone, 1), own)
    for (const e of BOTH) { m.tube([[e * 0.085, 0.07, 0.05], [e * 0.115, 0.2, 0.03]], t => 0.045 * (1 - 0.92 * t), 5, () => paint(tone, 0.5), own, false).ball([e * 0.065, 0.02, 0.172], [0.026, 0.036, 0.016], 6, 5, () => paint(tone, 1), own)
      for (const z of BOTH) { const c: Vec3 = [e * 0.33, 0.05, z * 0.29]; m.tube([[e * 0.1, 0, z * 0.1], c], () => 0.016, 4, () => paint(STEEL, 0, 0.9), own, false).tube(arc(0, 0, 0.13, 0.13, 0, TAU, 12).map(([x, y]): Vec3 => [c[0] + x, c[1] + 0.02, c[2] + y]), () => 0.012, 4, () => paint(tone, 0.7), own, false) } }
  }
  return faced(m.s)
}
/** A cat that is an airship, eleven metres long; its nose is at +z. */
export function airship(): Shape {
  const m = new Maker(), FUR: Vec3 = [0.42, 0.26, 0.6]
  m.at().ball([0, 0, 0], [2.1, 1.95, 5.2], 20, 14, up => paint(FUR, 0.05, 0.75 + 0.35 * up), () => none, d => 1 - 0.18 * Math.max(0, -d[2]) ** 2).ball([0, 0.35, 4.4], [1.75, 1.55, 1.6], 18, 12, () => paint(FUR, 0.06, 1.15), () => none)
  for (const e of BOTH) {
    m.tube([[e * 0.95, 1.45, 4.3], [e * 1.35, 2.75, 4.1]], t => 0.62 * (1 - 0.94 * t), 8, () => paint(FUR, 0.1, 1.2), () => none).tube([[e * 0.95, 1.6, 4.62], [e * 1.28, 2.4, 4.4]], t => 0.34 * (1 - 0.94 * t), 6, () => paint(PINK, 0.8), () => lit)
    m.ball([e * 0.72, 0.62, 5.72], [0.34, 0.44, 0.2], 12, 8, () => paint(CYAN, 1), () => lit).ball([e * 0.72, 0.62, 5.9], [0.12, 0.34, 0.08], 8, 6, () => paint(INK), () => none)
    for (const u of [0, 1, 2]) m.tube([[e * 0.95, 0.1 - u * 0.12, 5.6], [e * 2.7, 0.35 - u * 0.42, 5.3]], () => 0.03, 4, () => paint(WHITE, 0.9), () => lit, false)
    // Fins, and the notes in a row along its flank.
    m.face(...([[e * 0.5, 0.4, -3.6], [e * 2.4, 0.9, -5.6], [e * 2.3, 0.3, -5.7], [e * 0.6, -0.4, -4.4]] as Vec3[]).map(p => m.point(p, [0, 1, 0], paint(PINK, 0.5), lit)))
    for (let n = 0; n < 12; n++) { const z = 3.1 - n * 0.52, r = Math.sqrt(1 - (z / 5.2) ** 2) * (1 - 0.18 * Math.max(0, -z / 5.2) ** 2); m.block([0.08, 0.72, 0.36], [e * (2.1 * r * 0.985), -0.1, z], () => paint(WHITE, 1), [n, 0]) }
  }
  m.ball([0, 0.22, 5.98], [0.14, 0.1, 0.1], 8, 6, () => paint(PINK, 1), () => lit).tube([[-0.42, -0.12, 5.86], [-0.2, -0.28, 5.92], [0, -0.05, 5.96], [0.2, -0.28, 5.92], [0.42, -0.12, 5.86]], () => 0.04, 4, () => paint(WHITE, 0.9), () => lit, false)
  m.block([1, 0.62, 2.6], [0, -2.15, 0.6], n => paint(INK, 0, n[1] < 0 ? 0.8 : 1.6)); for (let i = 0; i < 5; i++) for (const e of BOTH) m.block([0.02, 0.26, 0.3], [e * 0.505, -2.1, 1.5 - i * 0.46], () => paint(GOLD, 0.95), [-1, 1])
  m.tube([[0, 0.3, -4.9], [0, 1.3, -6.2], [0, 2.8, -6.5], [0.2, 3.7, -5.9]], t => 0.32 - 0.14 * t, 8, () => paint(FUR, 0.08, 1.1), () => none).ball([0.2, 3.7, -5.9], [0.26, 0.26, 0.26], 9, 7, () => paint(PINK, 0.9), () => lit)
  return faced(m.s)
}
/** What the great screens hang on: masts from the street, and a dark frame. */
export function masts(): Shape {
  const m = new Maker()
  for (const { at, yaw, half: [w, h] } of BOARDS) { m.at(at, yaw).block([w * 2 + 0.5, h * 2 + 0.5, 0.4], [0, 0, -0.26], n => paint(INK, 0, n[2] > 0 ? 0.6 : 1.3)); for (const s of BOTH) { m.block([0.4, 34, 0.4], [s * w * 0.6, -h - 17, -0.3], () => paint(STEEL, 0, 0.5)); m.block([0.1, h * 2 + 0.5, 0.1], [s * (w + 0.25), 0, -0.05], () => paint(s > 0 ? PINK : CYAN, 0.95), [-1, 1]) } }
  return faced(m.s)
}
