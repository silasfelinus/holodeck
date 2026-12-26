// Where everything that swims is, at any second: the same for the same second, with nothing
// kept between two frames, so that nothing drifts away while nobody looks. The fish work out
// their own places in the shader from `SCHOOLS`; schoolAt is the same sum, for the tests.
import { ground } from './plan.ts'
import type { Vec3 } from './plan.ts'

const TAU = Math.PI * 2
/** A round that somebody swims: its middle, how wide each way, how much it rises, and how many seconds it takes. */
export type Round = { at: Vec3; wide: readonly [number, number]; rise: number; seconds: number; phase: number; size: number }
export function roundAt({ at, wide, rise, seconds, phase }: Round, now: number): Vec3 {
  const t = (now / seconds + phase) * TAU
  return [at[0] + Math.sin(t) * wide[0] + Math.sin(t * 2 + 1) * wide[0] * 0.12, at[1] + Math.sin(t * 3 + phase * 9) * rise, at[2] + Math.cos(t) * wide[1] + Math.cos(t * 3) * wide[1] * 0.07]
}
export type Pose = { at: Vec3; yaw: number; pitch: number; roll: number }
/** Where it is and how it lies in its turn. */
export function poseAt(round: Round, now: number): Pose {
  const a = roundAt(round, now), b = roundAt(round, now + 0.35), c = roundAt(round, now + 0.7), yaw = Math.atan2(b[0] - a[0], b[2] - a[2]), next = Math.atan2(c[0] - b[0], c[2] - b[2]), turn = Math.atan2(Math.sin(next - yaw), Math.cos(next - yaw))
  return { at: a, yaw, pitch: -Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])), roll: Math.max(-0.7, Math.min(0.7, -turn * 5)) }
}
/** Seconds that a loop takes. */
export const LOOPS = 4.2
/** The same, but part of the way round a loop, 0 to 1: up, over on its back and down to where it was. */
export function loopAt(pose: Pose, turn: number, size: number): Pose {
  if (!turn) return pose
  const a = turn * TAU, r = 1.9 * size, ahead = Math.sin(a) * r
  return { at: [pose.at[0] + Math.sin(pose.yaw) * ahead, pose.at[1] + (1 - Math.cos(a)) * r, pose.at[2] + Math.cos(pose.yaw) * ahead], yaw: pose.yaw, pitch: pose.pitch - a, roll: pose.roll * (1 - Math.sin(turn * Math.PI)) }
}
export const MANTAS: readonly Round[] = [
  { at: [2, 13.5, 8], wide: [24, 27], rise: 2.2, seconds: 96, phase: 0.1, size: 1.35 },
  { at: [-4, 18, 22], wide: [30, 26], rise: 2.6, seconds: -118, phase: 0.42, size: 1.7 },
  { at: [6, 10.5, 34], wide: [22, 17], rise: 2, seconds: 84, phase: 0.77, size: 1 },
]
export const TURTLES: readonly Round[] = [
  { at: [0, 6.4, 1], wide: [17.6, 17], rise: 1, seconds: 150, phase: 0.3, size: 1.1 },
  { at: [-14, 12.6, 4], wide: [19, 16], rise: 1.4, seconds: -190, phase: 0.8, size: 0.8 },
]
/** Fish, by school: how many swim in it, and how far they spread across, up and along. */
export type School = Round & { many: number; spread: Vec3; tone: Vec3 }
export const SCHOOLS: readonly School[] = [
  { at: [0, 5.6, 4], wide: [18.4, 18.6], rise: 1.6, seconds: 74, phase: 0, size: 0.24, many: 170, spread: [1.5, 1.1, 5.4], tone: [0.45, 0.95, 1] },
  { at: [4, 11.6, 25], wide: [19, 14], rise: 2.6, seconds: -62, phase: 0.35, size: 0.34, many: 150, spread: [2.4, 1.8, 7], tone: [1, 0.72, 0.5] },
  { at: [-9, 7.6, -9], wide: [15.5, 13.5], rise: 1.3, seconds: 58, phase: 0.62, size: 0.17, many: 110, spread: [1.1, 0.9, 3.4], tone: [0.86, 0.6, 1] },
]
/** The figures a school can swim (resonance-worlds t-010); the ribbon carries the tune. With no music they swim their rounds in a long line. */
export const FIGURES = ['ribbon', 'ring', 'ball', 'spiral', 'star', 'eight'] as const
/** Which figure a note is: always the same one, and another for the notes a fifth away, which follow it most often. */
export const figureOf = (note: number) => (note * 7 % 12) % FIGURES.length
/** How large a school's figures are. */
export const figureSize = (s: School) => s.spread[2] * 0.62
/** Where each of them performs, seen from the steps: between two pillars in the west, framed by the arch over the open water, and over the shell. */
export const STAGES: readonly Vec3[] = [[-8.4, 5.7, 17], [0.3, 7.8, 32], [0, 5.9, 3.4]]
/** Where in its figure a fish is: across, up and toward the hall; the ribbon rises and falls with the tune besides. `u` and `v` are its own, 0 to 1. The shader does the same sum. */
export function figureAt(figure: number, u: number, v: number, now: number): Vec3 {
  if (figure === 0) return [(u * 2 - 1) * 1.45, 0, Math.sin(u * 7 + now * 0.5) * 0.14]
  if (figure === 1) { const a = u * TAU + now * 0.42; return [Math.cos(a), Math.sin(a), 0] }
  if (figure === 2) { const y = 1 - 2 * v, r = Math.sqrt(Math.max(0, 1 - y * y)), a = u * TAU + now * 0.9; return [r * Math.cos(a) * 0.72, y * 0.72, r * Math.sin(a) * 0.72] }
  if (figure === 3) { const h = u * 2 - 1, a = h * 5 + Math.floor(v * 2) * Math.PI + now * 0.9; return [Math.cos(a) * 0.45, h, Math.sin(a) * 0.45] }
  if (figure === 4) { const a = u * TAU + now * 0.3, r = 0.68 + 0.36 * Math.sin(a * 5); return [Math.cos(a) * r, Math.sin(a) * r, 0] }
  const a = u * TAU + now * 0.45; return [Math.sin(a) * 1.3, Math.sin(a * 2) * 0.55, Math.cos(a) * 0.25]
}
/** Jellyfish hang where they are, more or less, and climb with every beat of the bell. The first are as large as rooms. */
export type Drifter = { at: Vec3; size: number; seconds: number; phase: number; tone: Vec3; note: number }
const TONES: readonly Vec3[] = [[0.42, 0.78, 1], [0.78, 0.52, 1], [1, 0.56, 0.78], [0.4, 1, 0.86]]
export const GIANTS: readonly Drifter[] = [
  { at: [-10, 15.5, 33], size: 6.4, seconds: 5.2, phase: 0.1, tone: TONES[1]!, note: 0 },
  { at: [13, 19, 38], size: 5.2, seconds: 4.6, phase: 0.5, tone: TONES[0]!, note: 4 },
  { at: [2, 21, 52], size: 9.5, seconds: 6.4, phase: 0.3, tone: TONES[2]!, note: 7 },
  { at: [-25, 21, 21], size: 3.8, seconds: 4, phase: 0.75, tone: TONES[3]!, note: 9 },
  { at: [24, 19, -8], size: 4.2, seconds: 4.2, phase: 0.6, tone: TONES[1]!, note: 2 },
]
/** The small ones: clouds of them, in three places. The nearest to the middle come first. */
export const SMALL: readonly Drifter[] = Array.from({ length: 36 }, (_, i) => {
  const [x, y, z, w] = ([[-7, 6.4, 13, 7], [11, 9, 6, 8], [-13, 11, -12, 8]] as const)[i % 3]!, a = i * 2.399, r = w * Math.sqrt((i + 1) / 36)
  return { at: [x + Math.sin(a) * r, y + ((i * 0.618) % 1 - 0.5) * 6, z + Math.cos(a) * r] as Vec3, size: 0.42 + (i * 0.38 % 1) * 0.55, seconds: 2.4 + (i * 0.7 % 1) * 1.4, phase: i * 0.37 % 1, tone: TONES[i % 4]!, note: i % 12 }
})
/** Where a jellyfish hangs now: it goes round slowly, and up and down a little with its own stroke, 0 to 1. */
export function drift(d: Drifter, now: number, stroke: number): Vec3 {
  const slow = now * 0.05 / Math.sqrt(d.size) + d.phase * TAU, wide = 0.9 + d.size * 0.5
  return [d.at[0] + Math.sin(slow) * wide, d.at[1] + Math.sin(slow * 0.7 + d.phase * 5) * wide * 0.7 + Math.sin((stroke - 0.3) * TAU) * d.size * 0.055, d.at[2] + Math.cos(slow * 0.9) * wide]
}
/** The lowest a round comes over the ground, all the way round. */
export function clearance(round: Round, steps = 240): number {
  let least = Infinity
  for (let i = 0; i < steps; i++) { const [x, y, z] = roundAt(round, Math.abs(round.seconds) * i / steps); least = Math.min(least, y - ground(x, z)) }
  return least
}
