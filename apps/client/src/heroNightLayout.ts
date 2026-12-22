// Triangle Hero: Nam Edition around the player. Night-local metres: x to their
// right, y up from the floor, z ahead, from where their head was as the night
// began. Pure data and body tests, unit tested.
import type { BodyMove, NamPlace, Pose } from '../../../packages/hero/nam/night.ts'
import type { Lamp } from '../../../packages/hero/nam/scenes.ts'

type Vec3 = [number, number, number]

/** How far the head has to go: about a hand's width to the side, a hand's length down. */
export const LEAN = 0.17
export const DUCK = 0.24
/** Once a move is made, it takes this much less to keep it. */
const HOLD = 0.05

/** What the body is doing, from the head alone. `standing` is how high the eyes were at the start. */
export function headPose(head: { x: number; y: number }, standing: number, before: Pose = { lean: 0, low: false }): Pose {
  const side = head.x < 0 ? -1 : 1
  const lean = Math.abs(head.x) > LEAN - (before.lean === side ? HOLD : 0) ? side : 0
  return { lean: lean as Pose['lean'], low: head.y < standing - DUCK + (before.low ? HOLD : 0) }
}

/** Where the triangle hangs: at the chest, or over the head in the marsh. */
export function triangleAt(place: NamPlace, standing: number): Vec3 {
  return place === 'marsh' ? [0, standing + 0.06, 0.44] : [0, standing * 0.73, 0.52]
}
/** The marsh comes up to the neck, so that a bend of the knees goes under it. */
export const waterLevel = (standing: number) => standing - DUCK + 0.05

/** How far off a note starts, and the way in. */
export const FLIGHT = 9
export const flight = (along: number) => FLIGHT * along * (0.55 + 0.45 * along)

/** The rounds of one volley, where they cross the player. */
export function volley(move: BodyMove, standing: number): Vec3[] {
  if (move === 'under') return []
  if (move === 'duck') return [-0.5, -0.16, 0.2, 0.55].map((x, i) => [x, standing - 0.02 + (i % 2) * 0.09, 0])
  // Leaning left leaves them the middle and the right.
  const side = move === 'left' ? 1 : -1
  return [0.02, 0.24, 0.5].map((x, i) => [side * x, standing - 0.05 - i * 0.16, 0])
}
export const VOLLEY_SECONDS = 0.55
export const MOVE_WORDS: Record<BodyMove, string> = { left: 'Lean left', right: 'Lean right', duck: 'Get down', under: 'Go under' }

/** The one small light when the rest are down. The exit sign is in line with the hall's own, and becomes the moon without moving. */
export const LAMPS: Record<Lamp, { at: Vec3; color: string }> = {
  standby: { at: [-1.7, 0.5, 4.2], color: '#ff4a36' },
  exit: { at: [-3.65, 3.04, 9], color: '#5dff9b' },
  moon: { at: [-3.65, 3.04, 9], color: '#e6f0ff' },
  road: { at: [0.9, -0.5, 9], color: '#ff9a3c' },
  bulb: { at: [1.3, 0.25, 3.6], color: '#ffe2ae' },
}

/** Boards the player reads: what Sully says, the move, and the score. */
export const NIGHT_BOARDS = {
  words: { at: (standing: number): Vec3 => [0, standing - 0.62, 2.1], width: 1.7, height: 0.2, pixels: [1088, 128] as [number, number] },
  move: { at: (standing: number, move: BodyMove): Vec3 => [move === 'left' ? -0.72 : move === 'right' ? 0.72 : 0, standing + (move === 'duck' || move === 'under' ? -0.3 : 0), 1.9], width: 0.62, height: 0.31, pixels: [512, 256] as [number, number] },
  lamp: { at: (standing: number, lamp: Lamp): Vec3 => { const [x, y, z] = LAMPS[lamp].at; return [x, standing + y, z] }, width: 1.3, height: 1.3, pixels: [256, 256] as [number, number] },
  /** The act's painting, off to the left while its name is up. */
  poster: { at: (standing: number): Vec3 => [-1.35, standing + 0.1, 2.3], width: 0.8, height: 1.2, pixels: [512, 768] as [number, number] },
  score: { at: (standing: number): Vec3 => [0, standing + 0.86, 3.2], width: 1.9, height: 0.36, pixels: [1024, 192] as [number, number] },
} as const
