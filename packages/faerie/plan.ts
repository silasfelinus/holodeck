// The Faerie Frequency's glen (Conductor resonance-worlds t-016, t-017): where everything
// stands, in metres. The middle is the clearing with the altar; +z goes on to the Ancient Oak,
// and whoever steps through the arch of blossom comes in from -z. The ground is level wherever
// anybody walks and climbs into banks under the far trees. Pure numbers.
import { seeded, smooth } from '../space-couch/sculpt.ts'
import type { Vec3 } from '../space-couch/sculpt.ts'

export type { Vec3 } from '../space-couch/sculpt.ts'
const TAU = Math.PI * 2

/** The glen in the scene, and the ring of jade in Overflow Wood that leads here. */
export const GLEN = { origin: [0, 0, 1750] as Vec3, radius: 44, floor: 0, arrival: [0, 1.65, -10.6] as Vec3, altar: [0, 0, 1] as Vec3 } as const
export const WOOD_GATE = { at: [-47, 0, -112] as Vec3, yaw: Math.PI } as const

/** The way in and out: two young trees that have grown together. */
export const ARCH = { at: [0, 0, -13.4] as Vec3, half: 1.7, high: 3.5 } as const
/** The Ancient Oak looks down the glen. `eyes` are the middles of its two eyes on its bark. */
export const OAK = { at: [0, 0, 19] as Vec3, radius: 3, eyes: [[-1.12, 4.55, 16.02], [1.12, 4.55, 16.02]] as readonly Vec3[], tall: 21 } as const
export const POOL = { at: [-10.4, 0, 2.4] as Vec3, wide: 3.7 } as const
/** Serendipity and Sabrina's booth: to one side, turned toward whoever comes in. */
export const BOOTH = { at: [12.6, 0, 3.4] as Vec3, yaw: -1.95 } as const
/** Where moths come to whoever stays still. */
export const MOTHS = [-5.4, 0, 10.6] as Vec3
/** How far anybody walks: past it one is in the wood again. */
export const EDGE = 26
/** Through the arch, or off between the trees. */
export const leaves = (x: number, z: number) => Math.hypot(x, z) > EDGE || (z < ARCH.at[2] - 0.55 && Math.abs(x - ARCH.at[0]) < ARCH.half)

const lose = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }
/** Smooth noise, 0 to 1. */
export function noise(x: number, z: number): number {
  const i = Math.floor(x), k = Math.floor(z), u = x - i, v = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  return (lose(i, k) * (1 - a) + lose(i + 1, k) * a) * (1 - b) + (lose(i, k + 1) * (1 - a) + lose(i + 1, k + 1) * a) * b
}
/** Level out to 17 metres, a hollow under the pool, and banks beyond. */
export function ground(x: number, z: number): number {
  const r = Math.hypot(x, z), pool = Math.hypot(x - POOL.at[0], z - POOL.at[2])
  return smooth(17, 34, r) * (1.4 + 3.2 * noise(x * 0.09 + 5, z * 0.09)) + smooth(30, 60, r) * 7 - smooth(POOL.wide + 0.15, POOL.wide - 1.1, pool) * 0.55
}

/** One mushroom for each note along the way from the arch to the pool, C first; caps are where a hand comes past. */
export type Cap = { note: number; at: Vec3; high: number; wide: number }
export const CAPS: readonly Cap[] = Array.from({ length: 12 }, (_, note) => {
  const t = note / 11, a = -2.72 + t * 1.05, r = 9.6 - 0.9 * Math.sin(t * Math.PI) + (note % 2 ? 0.34 : -0.28)
  return { note, at: [Math.sin(a) * r, 0, Math.cos(a) * r] as Vec3, high: 0.74 + 0.3 * lose(note, 3) + (note % 3 === 0 ? 0.12 : 0), wide: 0.26 + 0.12 * lose(note, 8) }
})
/** Beds of bellflowers: a middle, how wide, and how many grow there. */
export type Bed = { at: Vec3; wide: number; many: number }
export const BEDS: readonly Bed[] = [
  { at: [4.7, 0, -6.4], wide: 2, many: 44 }, { at: [-3.7, 0, -5.2], wide: 1.5, many: 30 }, { at: [-4.6, 0, 5.6], wide: 1.7, many: 38 },
  { at: [4.4, 0, 8.6], wide: 2, many: 44 }, { at: [8.9, 0, -4.6], wide: 1.7, many: 30 }, { at: [-8.6, 0, 9.4], wide: 1.6, many: 28 },
]
/** Puffballs that a drum sets off, left and right by turns. */
export const PUFFS: readonly Vec3[] = [[2.7, 0, 5.2], [-2.8, 0, 3.9], [6.4, 0, -2.6], [-6.4, 0, -1.6], [3.4, 0, 12.2], [-2.6, 0, 12.8]]
/** Lanterns that grow on vines round the clearing, one for each note. */
export type Lantern = { note: number; at: Vec3 }
export const LANTERNS: readonly Lantern[] = Array.from({ length: 12 }, (_, i) => { const a = (i + 0.5) / 12 * TAU, r = 7.4 + 1.3 * Math.sin(i * 2.3); return { note: i * 7 % 12, at: [Math.sin(a) * r, 3.7 + 1.5 * lose(i, 21), Math.cos(a) * r + 1] as Vec3 } })
/** Stepping stones: from the arch to the altar, and from there to the pool, the oak and the dance floor. `along` counts from the altar outward, 0 to 1. */
export type Stone = { at: Vec3; size: number; yaw: number; along: number }
const way = (from: readonly [number, number], to: readonly [number, number], bend: number): Stone[] => {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.round(long / 0.98), side = [(to[1] - from[1]) / long, -(to[0] - from[0]) / long] as const
  return Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n, b = Math.sin(t * Math.PI) * bend + 0.16 * Math.sin(i * 2.6); return { at: [from[0] + (to[0] - from[0]) * t + side[0] * b, 0.012, from[1] + (to[1] - from[1]) * t + side[1] * b] as Vec3, size: 0.36 + 0.1 * lose(i, n), yaw: i * 1.9, along: Math.min(1, t * long / 13) } })
}
export const STONES: readonly Stone[] = [...way([0, -0.9], [0, -12.6], 0.55), ...way([-1.4, 1.2], [-6.6, 2.2], -0.5), ...way([0.2, 2.9], [0, 14.6], -0.7), ...way([1.6, 1.4], [6.6, 1.6], 0.4)]
/** Places to sit: the eyes come down to them, and they look the way that is worth looking. */
export type Seat = { id: string; at: Vec3; look: Vec3 }
export const SEATS: readonly Seat[] = [
  { id: 'log', at: [-2.9, 0, -4.9 + 1.7], look: [1.2, 3.4, 14] },
  { id: 'pool', at: [-6.4, 0, 0.1], look: [-11.2, 1.3, 5.4] },
  { id: 'roots', at: [2.9, 0, 14.4], look: [0.6, 1.9, 0] },
]
// ---- Things to play with (hands.ts says what each does).
/** A harp that a young tree has grown into: twelve strings of light, the longest at its own left. It faces the altar. */
export const HARP = { at: [5.1, 0, 4.7] as Vec3, yaw: -2.42, strings: 12, apart: 0.105, foot: 0.52 } as const
/** Where one string stands, its foot and its top. */
export function harpString(i: number): { foot: Vec3; top: Vec3 } {
  const x = (i - 5.5) * HARP.apart, s = Math.sin(HARP.yaw), c = Math.cos(HARP.yaw), at = (y: number): Vec3 => [HARP.at[0] + x * c, y, HARP.at[2] - x * s]
  return { foot: at(HARP.foot + 0.012 * i), top: at(1.86 - 0.058 * i + 0.10 * Math.sin(i / 11 * Math.PI)) }
}
/** Toadstools at the height of a hand, to be drummed on: the largest is the lowest. */
export type Toadstool = { at: Vec3; high: number; wide: number; tone: Vec3; note: number }
export const DRUMS: readonly Toadstool[] = [
  { at: [-3.45, 0, -0.65], high: 0.74, wide: 0.52, tone: [1, 0.66, 0.62], note: 0 }, { at: [-4.5, 0, -0.95], high: 0.84, wide: 0.42, tone: [1, 0.86, 0.52], note: 7 }, { at: [-4.15, 0, 0.2], high: 0.94, wide: 0.34, tone: [0.84, 0.72, 1.05], note: 4 },
]
/** The height a hand meets a cap at. */
export const drumTop = (i: number): Vec3 => { const d = DRUMS[i]!; return [d.at[0], d.high * 1.14, d.at[2]] }
/** And those that are as tall as houses. */
export const TOADSTOOLS: readonly Toadstool[] = ([[-14.6, 8.6, 5.2, 2.1, [1, 0.62, 0.68], 5], [-16.6, 5.8, 3.4, 1.4, [0.84, 0.66, 1.05], 9], [8.2, 13.6, 4.4, 1.8, [1.05, 0.78, 0.54], 2], [13.4, 12.2, 2.9, 1.1, [1, 0.62, 0.68], 7], [-15.4, -5.4, 3.8, 1.5, [0.74, 0.70, 1.05], 11], [14.2, -8.2, 3.6, 1.5, [1.05, 0.70, 0.52], 0]] as const).map(([x, z, high, wide, tone, note]) => ({ at: [x, ground(x, z) - 0.1, z], high, wide, tone: [...tone], note }))
/** Four frogs on pads of their own, on the side of the pool where somebody sits. */
export type Frog = { at: Vec3; yaw: number; size: number; tone: Vec3; note: number }
export const FROGS: readonly Frog[] = ([[1.15, 2.9, 1, [0.62, 0.95, 0.46], 0], [1.95, 2.75, 1.3, [0.50, 0.86, 0.60], 7], [2.65, 2.95, 0.85, [0.86, 0.92, 0.42], 4], [3.4, 2.5, 1.1, [0.56, 0.80, 0.84], 9]] as const).map(([a, r, size, tone, note]) => { const x = POOL.at[0] + Math.sin(a) * r, z = POOL.at[2] + Math.cos(a) * r; return { at: [x, 0.035, z], yaw: a, size, tone: [...tone], note } })
/** Somebody lives in three of the trees: a round door at the height of a hand, with a step before it. `yaw` is the way it looks. */
export type Door = { at: Vec3; yaw: number; size: number }
export const DOORS: readonly Door[] = ([[-13.1, -10.2, 0.88], [-12.2, 12.9, 1.33], [10.4, -14.8, 1.3]] as const).map(([x, z, size]) => { const yaw = Math.atan2(-x, -z), out = 1.04 * size + 0.05; return { at: [x + Math.sin(yaw) * out, ground(x, z) + 1.12, z + Math.cos(yaw) * out], yaw, size: 1 } })
/** Whether something would grow up through what there is to play with. */
const played = (x: number, z: number, room = 0) => { const near = (at: Vec3, r: number) => Math.hypot(x - at[0], z - at[2]) < r + room; return near(HARP.at, 0.95) || DRUMS.some(d => near(d.at, d.wide)) || DOORS.some(d => near(d.at, 0.9)) }
/** Everything that grows, somewhere of its own. */
export type Grown = { at: Vec3; yaw: number; size: number; tone: Vec3; note: number }
export type Tree = Grown & { far: boolean }
/** Whether something `room` metres wide would stand in somebody's way, or in the way of what they came to look at. */
export function taken(x: number, z: number, room = 0): boolean {
  const near = (at: Vec3, r: number) => Math.hypot(x - at[0], z - at[2]) < r + room
  const s = Math.sin(BOOTH.yaw), c = Math.cos(BOOTH.yaw), dx = x - BOOTH.at[0], dz = z - BOOTH.at[2], bx = dx * c - dz * s, bz = dx * s + dz * c
  return near(GLEN.altar, 1.5) || near(POOL.at, POOL.wide + 0.25) || near(OAK.at, OAK.radius + 1.3) || (Math.abs(bx) < 4.3 + room && bz > -4 - room && bz < 6.2 + room)
    || STONES.some(p => near(p.at, p.size * 0.9)) || CAPS.some(p => near(p.at, 0.2)) || SEATS.some(p => near(p.at, 0.75)) || PUFFS.some(p => near(p, 0.25)) || (Math.abs(x) < 1.6 + room && z < -9 && z > -20)
}
const pick = <T>(list: readonly T[], k: number) => list[Math.min(list.length - 1, Math.floor(k * list.length))]!
/** Petals, by bed: each bed has two colours of its own. */
const PETALS: readonly (readonly [Vec3, Vec3])[] = [[[1, 0.66, 0.78], [1, 0.86, 0.72]], [[0.72, 0.66, 1], [0.94, 0.78, 1]], [[0.60, 0.80, 1], [0.86, 0.94, 1]], [[1, 0.80, 0.52], [1, 0.62, 0.58]], [[0.80, 0.62, 1], [1, 0.70, 0.90]], [[0.62, 0.95, 0.90], [0.80, 0.86, 1]]]
export const FLOWERS: readonly Grown[] = BEDS.flatMap(({ at, wide, many }, bed) => Array.from({ length: many }, (_, i): Grown => {
  const a = i * 2.39996 + bed, r = wide * Math.sqrt((i + 0.6) / many), k = lose(i, bed + 40)
  return { at: [at[0] + Math.sin(a) * r, 0, at[2] + Math.cos(a) * r], yaw: a * 3, size: 0.86 + 0.5 * lose(i, bed + 70) - 0.16 * r / wide, tone: pick(PETALS[bed]!, k), note: (i * 5 + bed * 2) % 12 }
}).filter(f => !taken(f.at[0], f.at[2]) && !played(f.at[0], f.at[2], 0.1)))

function scatter(seed: number, tries: number, inner: number, outer: number, room: number, keep: (x: number, z: number, r: number) => number, make: (x: number, z: number, any: () => number) => Omit<Grown, 'at'>): Grown[] {
  const any = seeded(seed), found: Grown[] = []
  for (let i = 0; i < tries; i++) {
    const a = any() * TAU, r = Math.sqrt(inner * inner + any() * (outer * outer - inner * inner)), x = Math.sin(a) * r, z = Math.cos(a) * r
    if (any() > keep(x, z, r) || taken(x, z, room)) { continue }
    found.push({ at: [x, ground(x, z), z], ...make(x, z, any) })
  }
  return found.filter(g => !played(g.at[0], g.at[2], room))
}
/** Small flowers all over the meadow, in drifts of one colour with some strays among them. */
export const DAISIES: readonly Grown[] = scatter(12, 6500, 1.7, 17.5, -0.1, (x, z, r) => (0.10 + 0.90 * smooth(0.46, 0.62, noise(x * 0.42 + 31, z * 0.42 + 5))) * (1 - 0.6 * smooth(12, 17, r)), (x, z, any) => { const [a, b] = pick(PETALS, Math.max(0, noise(x * 0.13 + 3, z * 0.13 + 60) * 1.6 - 0.3)), k = any(); return { yaw: any() * TAU, size: 0.95 + any() * 0.75, tone: k > 0.86 ? [1, 0.97, 0.90] : k > 0.4 ? a : b, note: Math.floor(any() * 12) } }).slice(0, 1150)
/** Trees stand far enough from one another for something to pass between them. */
export const TREES: readonly Tree[] = (() => {
  const any = seeded(88), list: Tree[] = [], far = (x: number, z: number, least: number) => list.every(t => Math.hypot(t.at[0] - x, t.at[2] - z) > least)
  const put = (count: number, inner: number, outer: number, least: number, isFar: boolean) => { for (let i = 0, n = 0; i < 4000 && n < count; i++) { const a = any() * TAU, r = inner + any() * (outer - inner), x = Math.sin(a) * r, z = Math.cos(a) * r; if (!far(x, z, least) || taken(x, z, 1.7) || (Math.abs(x) < 6 && z > 12)) continue; n++; list.push({ at: [x, ground(x, z) - 0.15, z], yaw: any() * TAU, size: 0.8 + any() * 0.55, tone: [0.9 + any() * 0.2, 0.9 + any() * 0.18, 0.92 + any() * 0.16], note: Math.floor(any() * 12), far: isFar }) } }
  put(15, 16.5, 24, 5, false); put(34, 27, 50, 4.4, true)
  return list
})()
/** Clumps of leaves, as large as rooms: over the trees, and low between them. Open sky is left over the clearing. */
export const LEAVES: readonly Grown[] = (() => {
  const any = seeded(301), list: Grown[] = [], tones: readonly Vec3[] = [[0.42, 0.66, 0.36], [0.34, 0.60, 0.42], [0.52, 0.70, 0.34], [0.30, 0.54, 0.46]]
  const put = (x: number, y: number, z: number, size: number) => list.push({ at: [x, y, z], yaw: any() * TAU, size, tone: pick(tones, any()), note: Math.floor(any() * 12) })
  for (const t of TREES) if (!t.far) for (let i = 0; i < 4; i++) { const a = any() * TAU, r = 1.6 + any() * 3, inward = Math.hypot(t.at[0], t.at[2]), k = 1.13 - 0.10 * any(); put(t.at[0] * k + Math.sin(a) * r, t.at[1] + 9.6 + any() * 4.6 - (inward > 21 ? 1.5 : 0), t.at[2] * k + Math.cos(a) * r, 2.4 + any() * 1.5) }
  // The oak's own crown reaches out over the glen.
  for (let i = 0; i < 26; i++) { const a = i * 2.39996, r = 2 + 9.5 * Math.sqrt(i / 26); put(OAK.at[0] + Math.sin(a) * r, 12.6 + 3 * Math.cos(r * 0.2) + any() * 1.4, OAK.at[2] + Math.cos(a) * r * 0.62 + 1.6, 2.5 + any() * 1.3) }
  return list
})()
/** What the trees further off have over them, so that the wood goes on instead of ending in poles. */
export const CROWNS: readonly Grown[] = TREES.filter(t => t.far).flatMap((t, i) => [0, 1].map((k): Grown => { const a = lose(i, k + 200) * TAU, r = k ? 2.6 : 0.4; return { at: [t.at[0] + Math.sin(a) * r, t.at[1] + 11.4 - k * 2.4 + 2 * lose(i, k + 210), t.at[2] + Math.cos(a) * r], yaw: a * 3, size: 3.6 + 1.5 * lose(i, k + 220) - k * 0.7, tone: ([[0.30, 0.52, 0.42], [0.36, 0.58, 0.38], [0.26, 0.48, 0.46]] as Vec3[])[(i + k) % 3]!, note: (i * 7 + k * 4) % 12 } }))
export const BUSHES: readonly Grown[] = scatter(77, 260, 15.5, 27, 0.9, (x, z) => z > 12 && Math.abs(x) < 6 ? 0 : 0.34, (_x, _z, any) => ({ yaw: any() * TAU, size: 0.7 + any() * 0.9, tone: pick<Vec3>([[0.40, 0.62, 0.38], [0.30, 0.54, 0.42], [0.48, 0.60, 0.32]], any()), note: Math.floor(any() * 12) }))
export const FERNS: readonly Grown[] = scatter(19, 420, 6.5, 24, 0.25, (x, z, r) => (0.12 + 0.5 * smooth(9, 15, r)) * smooth(0.36, 0.62, noise(x * 0.22, z * 0.22)), (_x, _z, any) => ({ yaw: any() * TAU, size: 0.62 + any() * 0.7, tone: pick<Vec3>([[0.38, 0.72, 0.42], [0.30, 0.62, 0.48], [0.54, 0.74, 0.36]], any()), note: Math.floor(any() * 12) }))
/** Nearest the middle first, so that whatever number is drawn begins where people are. */
export const GRASS: readonly Grown[] = scatter(5, 3650, 1.6, 21, -0.12, (x, z, r) => (0.34 + 0.66 * smooth(0.3, 0.62, noise(x * 0.35 + 8, z * 0.35))) * (1 - 0.45 * smooth(11, 20, r)), (x, z, any) => { const k = noise(x * 0.16 + 20, z * 0.16); return { yaw: any() * TAU, size: 0.62 + any() * 0.75, tone: [0.36 + 0.26 * k, 0.62 + 0.14 * any(), 0.30 + 0.12 * (1 - k)], note: any() > 0.86 ? Math.floor(any() * 12) : -1 } }).sort((a, b) => Math.hypot(a.at[0], a.at[2]) - Math.hypot(b.at[0], b.at[2]))

/** Foxgloves, as tall as a child, in stands of a dozen: each a graph of its own note, from the foot up. */
const STANDS: readonly (readonly [number, number, number])[] = [[6.9, -8.3, 1.3], [-6.4, -9.8, 1.1], [4.1, 10.7, 1.2], [-4.4, 9.2, 1.1], [8.0, 8.4, 1.2], [-8.4, 7.9, 1.1], [-11.6, -3.4, 1.4], [6.8, -12.6, 1.2], [-5.6, 14.4, 1.2], [12.6, -7.2, 1.3], [3.4, -8.4, 0.9], [5.6, -11.2, 1.1]]
export const SPIRES: readonly Grown[] = STANDS.flatMap(([mx, mz, wide], stand) => Array.from({ length: 10 }, (_, i): Grown => {
  const a = i * 2.39996 + stand, r = wide * Math.sqrt((i + 0.4) / 10), x = mx + Math.sin(a) * r, z = mz + Math.cos(a) * r
  return { at: [x, ground(x, z), z], yaw: a * 2, size: 1.32 - 0.34 * r / wide + 0.38 * lose(i, stand + 90), tone: pick<Vec3>([[1, 0.62, 0.82], [0.80, 0.66, 1], [1, 0.84, 0.90], [0.66, 0.80, 1]], lose(i, stand + 120)), note: (i * 5 + stand * 3) % 12 }
})).filter(g => !taken(g.at[0], g.at[2], 0.05) && !played(g.at[0], g.at[2], 0.1))
/** Strands of blossom that hang from the leaves, wherever they do not hang before something: `size` is how long. */
export const VINES: readonly Grown[] = (() => {
  const any = seeded(515), list: Grown[] = []
  for (const l of LEAVES) for (let i = 0; i < 2; i++) {
    const a = any() * TAU, r = l.size * (0.25 + 0.5 * any()), x = l.at[0] + Math.sin(a) * r, z = l.at[2] + Math.cos(a) * r, top = l.at[1] - l.size * 0.45, long = Math.min(top - 3.6, 1.6 + any() * 3.2), tone = pick<Vec3>([[0.86, 0.72, 1], [1, 0.76, 0.88], [0.74, 0.84, 1], [1, 0.92, 0.80]], any()), note = Math.floor(any() * 12)
    if (long < 1.2 || (Math.abs(x) < 6.2 && z > 5 && z < 15.6) || (Math.hypot(x, z) > 24)) continue
    list.push({ at: [x, top, z], yaw: any() * TAU, size: long, tone, note })
  }
  return list
})()
/** Low bushes in blossom out where nobody walks, so that the wood goes on and answers from there as well. */
export const SHRUBS: readonly Grown[] = scatter(61, 215, 18, 33, 0.7, (x, z, r) => z > 12 && Math.abs(x) < 6 ? 0 : 0.62 - 0.012 * (r - 18), (_x, _z, any) => ({ yaw: any() * TAU, size: 0.7 + any() * 0.95, tone: pick<Vec3>([[0.36, 0.60, 0.40], [0.30, 0.54, 0.46], [0.46, 0.60, 0.34]], any()), note: Math.floor(any() * 12) }))
/** Small lights that grow on the banks as far as one can see, each with a note. */
export const EMBERS: readonly { at: Vec3; note: number; size: number }[] = Array.from({ length: 170 }, (_, i) => { const a = i * 2.39996 + 0.7, r = 20 + 26 * Math.sqrt(lose(i, 61)), x = Math.sin(a) * r, z = Math.cos(a) * r; return { at: [x, ground(x, z) + 0.15 + 0.5 * lose(i, 62) ** 2, z] as Vec3, note: i * 7 % 12, size: 0.36 + 0.60 * lose(i, 63) ** 2 } })
/** Whether a flower may be planted there. */
export const plantable = (x: number, z: number) => Math.hypot(x, z) < EDGE - 1 && !taken(x, z, -0.15) && !played(x, z)
/** The booth's space to the glen's. */
export function boothPoint([x, y, z]: Vec3): Vec3 { const s = Math.sin(BOOTH.yaw), c = Math.cos(BOOTH.yaw); return [BOOTH.at[0] + x * c + z * s, BOOTH.at[1] + y, BOOTH.at[2] - x * s + z * c] }
