// The Abyssal Symphony (Conductor resonance-worlds t-009): what stands where in the
// sanctuary at the bottom of the sea. A round floor with twelve pillars, one for each note;
// steps to sit on; gardens of coral up the sides of a bowl that is open to the north,
// where the ground ends and there is only blue. Pure numbers: metres round the middle of
// that floor, x east, y up, z north. The client draws it, the tests walk it.
import { clamp, seeded, smooth } from '../space-couch/sculpt.ts'

export type Vec3 = [number, number, number]
const lose = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) }
/** Smooth noise, 0 to 1. */
export function noise(x: number, z: number): number {
  const i = Math.floor(x), k = Math.floor(z), u = x - i, v = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  return (lose(i, k) * (1 - a) + lose(i + 1, k) * a) * (1 - b) + (lose(i, k + 1) * (1 - a) + lose(i + 1, k + 1) * a) * b
}
const rough = (x: number, z: number) => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.29 + noise(x * 4.3, z * 4.3 + 3) * 0.16

/** The round floor, the ring of pillars, and where the way in stands. */
export const FLOOR = { radius: 14.2, pillars: 12.2 }
/** The old temple on the western ridge, and the organ in the eastern wall. */
export const TEMPLE = { at: [-31, 8.4, 6] as Vec3, radius: 5.2 }
export const ORGAN = { at: [30, 3.2, 14] as Vec3, yaw: -2.0 }
export const ARCH = { z: 27, half: 6.2 }
/** The way in: a ring of stone with the city's side of the water standing in it. It looks north. */
export const GATE = { at: [0, 2.35, -35] as Vec3, yaw: 0, half: [2.1, 2.35] as [number, number] }

/** How high the sea floor is. */
export function ground(x: number, z: number): number {
  const r = Math.hypot(x, z), away = Math.abs(Math.atan2(x, z))
  // Open to the north, closed everywhere else, with a lane kept to the way in.
  const wall = smooth(0.62, 1.4, away), lane = z < 0 ? Math.max(smooth(3.6, 13, Math.abs(x)), smooth(38, 45, r)) : 1
  const bumps = rough(x * 0.09 + 3, z * 0.09), ridge = Math.abs(noise(x * 0.07, z * 0.07 + 9) - 0.5) * 2
  let y = smooth(FLOOR.radius - 0.4, 24, r) * (bumps - 0.36) * 2.1 * (0.35 + 0.65 * lane)
  y += smooth(20, 56, r) * (15 + 9 * ridge) * wall * lane + smooth(54, 84, r) * 16 * wall
  // Past the arch the floor falls away.
  y -= smooth(29, 60, z + (bumps - 0.5) * 9) * 40 * (1 - wall)
  // Level ground under the temple.
  const near = Math.hypot(x - TEMPLE.at[0], z - TEMPLE.at[2])
  return y + (TEMPLE.at[1] - y) * (1 - smooth(TEMPLE.radius + 0.5, TEMPLE.radius + 8, near))
}
export function slope(x: number, z: number): Vec3 {
  const d = 0.4, nx = ground(x - d, z) - ground(x + d, z), nz = ground(x, z - d) - ground(x, z + d), long = Math.hypot(nx, 2 * d, nz)
  return [nx / long, 2 * d / long, nz / long]
}

/** How far anybody swims: as high as the light is still a light, and a little way out over the edge. */
export const WATERS = { ceiling: 27, radius: 50, north: 66, deepest: -14 }

/** Something upright to bump into. */
export type Post = { at: [number, number]; radius: number; from: number; to: number }
/** The twelve, C first, clockwise from the north-north-east. How much is left of each. */
const LEFT = [7.4, 7.4, 7.4, 4.4, 7.4, 2.3, 3.1, 7.4, 5.6, 7.4, 7.4, 7.4]
export type Pillar = { note: number; at: Vec3; yaw: number; tall: number; whole: boolean }
export const PILLARS: readonly Pillar[] = LEFT.map((tall, note) => {
  const yaw = (note + 0.5) * Math.PI / 6
  return { note, at: [Math.sin(yaw) * FLOOR.pillars, 0, Math.cos(yaw) * FLOOR.pillars], yaw, tall, whole: tall > 7 }
})
/** Stones that still lie across two of them. */
export const LINTELS: readonly [number, number][] = [[0, 1], [1, 2], [9, 10], [10, 11]]
/** Steps to sit on, round the south, looking over the console at the open water: radius, height, and the lane left through them. */
export const STEPS = { rows: [[6.6, 0.42], [8.1, 0.84], [9.6, 1.26]] as const, deep: 1.5, from: 1.95, to: 2.86 }

/**
 * Places kept for the pieces that are being modelled (resonance-worlds/meshy-pieces.md), each with a plain
 * shape until its model comes. `press`: it answers to a touch.
 */
export type PieceId = 'console' | 'clam' | 'conch' | 'chimes' | 'bell' | 'lantern'
export type Piece = { id: PieceId; name: string; at: Vec3; yaw: number; radius: number; tall: number }
const stood = (x: number, z: number): Vec3 => [x, ground(x, z), z]
export const PIECES: readonly Piece[] = [
  { id: 'console', name: 'The seashell console', at: [0, 0.3, 2.4], yaw: Math.PI, radius: 0.5, tall: 1.55 },
  { id: 'clam', name: 'The giant clam', at: stood(-16.4, -7.5), yaw: 1.15, radius: 1.05, tall: 1.5 },
  { id: 'conch', name: 'The conch', at: [-5, 0, 5.4], yaw: 2.4, radius: 0.42, tall: 1.35 },
  { id: 'chimes', name: 'The singing coral', at: stood(16.8, 1.2), yaw: -1.6, radius: 0.72, tall: 1.4 },
  { id: 'bell', name: 'The drowned bell', at: stood(15.2, -12.6), yaw: -0.88, radius: 0.46, tall: 3.3 },
  { id: 'lantern', name: 'The pearl lantern', at: stood(2.9, -22), yaw: Math.PI, radius: 0.3, tall: 1.2 },
]
/** Where somebody can settle down for an album, and what they look at. The seat itself is a shell. */
export type Seat = { id: string; name: string; at: Vec3; look: Vec3 }
export const SEATS: readonly Seat[] = [
  { id: 'steps', name: 'On the steps', at: [0, 0, -3.4], look: [0, 3.4, 30] },
  { id: 'temple', name: 'In the old temple', at: [-29.6, TEMPLE.at[1] + 0.25, 6.2], look: [0, 3, 9] },
  { id: 'edge', name: 'At the edge', at: stood(-0.6, 25.4), look: [1, 9, 60] },
]
/** Where somebody arrives by the Places list: a few steps in from the ring. */
export const ARRIVAL = { feet: stood(0, -29), look: [0, 3.4, 0] as Vec3 }

/** Serendipity and Sabrina's booth (packages/choreography/booth.ts), on the round floor before the eastern pillars, looking over its dance floor at the steps. */
export const BOOTH = { at: [6.3, 0.045, 6.7] as Vec3, yaw: Math.atan2(-6.3, -7.7) }
/** A place in the booth, in the sanctuary's own metres. */
export function boothPoint([x, y, z]: Vec3): Vec3 { const s = Math.sin(BOOTH.yaw), c = Math.cos(BOOTH.yaw); return [BOOTH.at[0] + x * c + z * s, BOOTH.at[1] + y, BOOTH.at[2] - x * s + z * c] }

export const POSTS: readonly Post[] = [
  // The desk and whoever works it.
  ...[-0.85, 0, 0.85].map(x => { const at = boothPoint([x, 0, 0.1]); return { at: [at[0], at[2]] as [number, number], radius: 0.72, from: -1, to: 2.3 } }),
  ...PILLARS.map(p => ({ at: [p.at[0], p.at[2]] as [number, number], radius: 0.86, from: -1, to: p.tall })),
  ...PIECES.map(p => ({ at: [p.at[0], p.at[2]] as [number, number], radius: p.radius, from: p.at[1] - 1, to: p.at[1] + p.tall })),
  // The bell hangs between two posts, and there is room beside it for whoever rings it.
  ...[-1, 1].map(s => { const { at, yaw } = PIECES[4]!; return { at: [at[0] + s * 1.5 * Math.cos(yaw), at[2] - s * 1.5 * Math.sin(yaw)] as [number, number], radius: 0.55, from: at[1] - 1, to: at[1] + 3.3 } }),
  ...[-1, 1].map(s => ({ at: [s * ARCH.half, ARCH.z] as [number, number], radius: 1.5, from: -8, to: 9 })),
  ...[-1, 1].map(s => ({ at: [s * 3.1, GATE.at[2]] as [number, number], radius: 0.8, from: -1, to: 5.4 })),
  ...Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4; return { at: [TEMPLE.at[0] + Math.sin(a) * 4.1, TEMPLE.at[2] + Math.cos(a) * 4.1] as [number, number], radius: 0.4, from: TEMPLE.at[1], to: TEMPLE.at[1] + 4.4 } }),
]
/** What there is under these feet: the sea floor, or a step if that is no higher than a step. */
export function under(x: number, z: number, feet: number): number {
  let top = ground(x, z)
  const r = Math.hypot(x, z), away = Math.abs(Math.atan2(x, z))
  if (away > STEPS.from - 0.03 && away < STEPS.to + 0.03) for (const [radius, high] of STEPS.rows) if (r > radius - 0.1 && r < radius + STEPS.deep + 0.1 && feet > high - 0.5) top = Math.max(top, high)
  if (Math.hypot(x - PIECES[0]!.at[0], z - PIECES[0]!.at[2]) < 1.9) top = Math.max(top, 0.3)
  if (Math.hypot(x - TEMPLE.at[0], z - TEMPLE.at[2]) < TEMPLE.radius) top = Math.max(top, TEMPLE.at[1] + 0.25)
  return top
}

// ---- What grows there
export const KINDS = ['branch', 'tubes', 'fan', 'brain', 'table', 'anemone', 'lamps', 'grass', 'kelp', 'rock', 'star'] as const
export type Kind = typeof KINDS[number]
/** `tone`: its own colour. `note`: which note lights it. */
export type Growth = { kind: Kind; at: Vec3; yaw: number; lean: Vec3; size: number; tone: Vec3; note: number }
/** How many of each, how large, how close to one another, how steep it may stand, and how far from the middle. */
const RULES: Readonly<Record<Kind, { many: number; size: readonly [number, number]; apart: number; steep: number; from: number; to: number; upright: number }>> = {
  rock: { many: 110, size: [0.5, 2.9], apart: 1.4, steep: 1, from: 16, to: 60, upright: 0.4 },
  kelp: { many: 74, size: [6, 15], apart: 1.1, steep: 0.75, from: 21, to: 48, upright: 1 },
  table: { many: 50, size: [0.6, 1.7], apart: 1.3, steep: 0.8, from: 16, to: 46, upright: 0.8 },
  brain: { many: 66, size: [0.45, 1.5], apart: 0.9, steep: 0.9, from: 15.4, to: 46, upright: 0.3 },
  branch: { many: 76, size: [0.7, 2], apart: 0.9, steep: 0.9, from: 15.4, to: 46, upright: 0.6 },
  tubes: { many: 70, size: [0.6, 1.9], apart: 0.9, steep: 0.9, from: 15.4, to: 48, upright: 0.7 },
  fan: { many: 58, size: [0.8, 2.4], apart: 0.9, steep: 1, from: 15.6, to: 48, upright: 0.6 },
  lamps: { many: 96, size: [0.5, 1.5], apart: 0.8, steep: 1, from: 15.2, to: 50, upright: 0.8 },
  anemone: { many: 60, size: [0.35, 0.95], apart: 0.7, steep: 0.9, from: 15.2, to: 40, upright: 0.3 },
  grass: { many: 300, size: [0.4, 1.3], apart: 0.35, steep: 0.7, from: 14.8, to: 44, upright: 1 },
  star: { many: 34, size: [0.14, 0.34], apart: 0.6, steep: 0.8, from: 14.6, to: 34, upright: 0 },
}
/** Beds of one mood each, so that a garden has a colour and is no confetti. */
const BEDS: readonly (readonly Vec3[])[] = [
  [[0.16, 0.72, 0.74], [0.24, 0.86, 0.72], [0.42, 0.9, 0.9]],
  [[0.52, 0.34, 0.9], [0.74, 0.44, 0.96], [0.36, 0.36, 0.88]],
  [[0.98, 0.42, 0.62], [1, 0.6, 0.56], [0.86, 0.32, 0.72]],
  [[0.96, 0.74, 0.4], [1, 0.86, 0.62], [0.9, 0.56, 0.36]],
]
export const bedAt = (x: number, z: number) => Math.min(BEDS.length - 1, Math.floor(clamp((noise(x * 0.075 + 40, z * 0.075) - 0.16) / 0.68) * BEDS.length))
/** The colours of the bed there. */
export const bedTones = (x: number, z: number) => BEDS[bedAt(x, z)]!
/** The lane, the pieces, the seats and the ruins are kept clear. */
export function taken(x: number, z: number, room: number) {
  if (z < 0 && Math.abs(x) < 2.6 + room * 0.6 && z > -40) return true
  if (z < GATE.at[2] + 5 && Math.abs(x) < 9) return true
  if (Math.hypot(x - TEMPLE.at[0], z - TEMPLE.at[2]) < TEMPLE.radius + room * (x > TEMPLE.at[0] ? 4 : 0.6)) return true
  if (Math.hypot(x - ORGAN.at[0], z - ORGAN.at[2]) < 6) return true
  if (Math.abs(x) < ARCH.half + 2.4 && z > ARCH.z - 3) return true
  for (const { id, at, radius } of PIECES) if (Math.hypot(x - at[0], z - at[2]) < (id === 'bell' ? 1.9 : radius) + 1 + room * 0.5) return true
  for (const { at } of SEATS) if (Math.hypot(x - at[0], z - at[2]) < 2 + room * 0.5) return true
  return false
}
/** Everything that grows, the same every time, the nearest to the middle first in each kind: what is left out first is what is farthest off. */
export function growths(seed = 1977): Growth[] {
  const all: Growth[] = [], big: { x: number; z: number; r: number }[] = []
  for (const kind of ['rock', 'kelp', 'table', 'brain', 'branch', 'tubes', 'fan', 'lamps', 'anemone', 'grass', 'star'] as const) {
    const rule = RULES[kind], random = seeded(seed + kind.charCodeAt(0) * 131 + kind.length), made: Growth[] = []
    for (let tries = 0; made.length < rule.many && tries < rule.many * 60; tries++) {
      const r = rule.from + (rule.to - rule.from) * random() ** 1.35, a = random() * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r, size = rule.size[0] + (rule.size[1] - rule.size[0]) * random() ** 1.7
      const wide = kind === 'kelp' ? 0.5 : size * rule.apart * 0.5
      if (z > 31 || taken(x, z, wide)) continue
      const up = slope(x, z)
      if (1 - up[1] > rule.steep * 0.5) continue
      // Kelp stands together in the south-east and the west; the rest is thickest where a bed is.
      if (kind === 'kelp' && noise(x * 0.06 + 11, z * 0.06 + 5) < 0.56) continue
      if (kind !== 'rock' && kind !== 'kelp' && rough(x * 0.14 + 20, z * 0.14) < 0.34 + random() * 0.14) continue
      if (kind !== 'grass' && kind !== 'star' && big.some(b => Math.hypot(b.x - x, b.z - z) < (b.r + wide) * 0.8)) continue
      if (kind !== 'grass' && kind !== 'star') big.push({ x, z, r: wide })
      const bed = BEDS[bedAt(x, z)]!, tone = bed[Math.floor(random() * bed.length)]!, shade = 0.82 + random() * 0.36, u = rule.upright, lean: Vec3 = [up[0] * (1 - u), up[1] * (1 - u) + u, up[2] * (1 - u)], long = Math.hypot(...lean)
      made.push({ kind, at: [x, ground(x, z) - (kind === 'rock' ? size * 0.22 : 0.03 * size), z], yaw: random() * Math.PI * 2, lean: [lean[0] / long, lean[1] / long, lean[2] / long], size, note: Math.floor(random() * 12),
        tone: kind === 'rock' ? [0.3 * shade, 0.4 * shade, 0.46 * shade] : kind === 'kelp' ? [0.2 * shade, 0.46 * shade, 0.3 * shade] : [tone[0] * shade, tone[1] * shade, tone[2] * shade] })
    }
    all.push(...made.sort((p, q) => Math.hypot(p.at[0], p.at[2]) - Math.hypot(q.at[0], q.at[2])))
  }
  return all
}
