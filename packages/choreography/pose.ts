// One held or passing dance pose, as numbers that any humanoid rig can take
// (Conductor resonance-worlds t-013). Sides are her own: +x is her left, +y up,
// +z where she faces. Everything about a side is written outward from the body,
// so a move is mirrored by swapping sides.

/** The body, then each side's arm and foot. */
const BODY = [
  // Pelvis: metres from where she stands, and its turn, lean forward and lean to her left.
  'px', 'py', 'pz', 'pYaw', 'pPitch', 'pRoll',
  // Chest and head, each against the way her whole body faces, so a head stays level over busy hips.
  'cYaw', 'cPitch', 'cRoll', 'hYaw', 'hPitch', 'hRoll',
  // The whole body turned on the spot, and lifted off the floor.
  'turn', 'air',
  // Her face, 0 to 1.
  'smile', 'brow',
] as const
const SIDE = [
  // Hand from the shoulder, in arm lengths: out, up, forward. Then which way the elbow points.
  'hx', 'hy', 'hz', 'ex', 'ey', 'ez',
  // Wrist bent back, forearm turned, shoulder raised.
  'wrist', 'twist', 'shrug',
  // Foot from where it stands at ease, in metres: out, forward, up; toes turned out; heel raised (or toes, below zero).
  'fx', 'fz', 'fy', 'fYaw', 'fPitch',
] as const
type BodyChannel = typeof BODY[number]
type SideChannel = typeof SIDE[number]

export type Pose = Float64Array
export const LEFT = 0
export const RIGHT = 1
export type Side = 0 | 1
export const POSE_SIZE = BODY.length + 2 * SIDE.length

const at = Object.fromEntries(BODY.map((name, i) => [name, i])) as Record<BodyChannel, number>
const sideAt = Object.fromEntries(SIDE.map((name, i) => [name, BODY.length + i])) as Record<SideChannel, number>
/** Where a channel of the body is kept. */
export const B: Readonly<Record<BodyChannel, number>> = at
/** Where a channel of one side is kept. */
export const S = (name: SideChannel, side: Side) => sideAt[name] + side * SIDE.length

/** Sideways, and turned or leaning to one side: these change sign in a mirror. */
const HANDED = (['px', 'pYaw', 'pRoll', 'cYaw', 'cRoll', 'hYaw', 'hRoll', 'turn'] as const).map(name => at[name])
export const HEAD = [at.hYaw, at.hPitch, at.hRoll]
/** What trails a little behind the rest of her. */
export const TRAILING = [...HEAD, S('wrist', LEFT), S('wrist', RIGHT), S('twist', LEFT), S('twist', RIGHT)]
/** What the lower half of a dance decides; the rest belongs to the upper half. */
export const LOWER = [at.px, at.py, at.pz, at.pYaw, at.pPitch, at.pRoll, at.turn, at.air,
  ...([LEFT, RIGHT] as const).flatMap(side => (['fx', 'fz', 'fy', 'fYaw', 'fPitch'] as const).map(name => S(name, side)))]
export const UPPER = Array.from({ length: POSE_SIZE }, (_, i) => i).filter(i => !LOWER.includes(i))

export type Triple = readonly [number, number, number]

export function body(pose: Pose, values: Partial<Record<BodyChannel, number>>) {
  for (const name in values) pose[at[name as BodyChannel]] = values[name as BodyChannel]!
}
export function arm(pose: Pose, side: Side, hand: Triple, elbow: Triple = [0.7, -0.6, -0.5], wrist = 0, twist = 0, shrug = 0) {
  const from = S('hx', side)
  pose[from] = hand[0]; pose[from + 1] = hand[1]; pose[from + 2] = hand[2]
  pose[from + 3] = elbow[0]; pose[from + 4] = elbow[1]; pose[from + 5] = elbow[2]
  pose[from + 6] = wrist; pose[from + 7] = twist; pose[from + 8] = shrug
}
export function foot(pose: Pose, side: Side, out: number, forward = 0, lift = 0, yaw = 0, pitch = 0) {
  const from = S('fx', side)
  pose[from] = out; pose[from + 1] = forward; pose[from + 2] = lift; pose[from + 3] = yaw; pose[from + 4] = pitch
}

/** Standing at ease: what every move starts from and what a small intensity stays near. */
export function atEase(pose: Pose = new Float64Array(POSE_SIZE)): Pose {
  pose.fill(0)
  for (const side of [LEFT, RIGHT] as const) arm(pose, side, [0.2, -0.88, 0.16], [0.45, -0.2, -0.85])
  pose[at.py] = -0.012
  pose[at.smile] = 0.35
  return pose
}

export function mirror(pose: Pose, out: Pose): Pose {
  out.set(pose)
  for (const i of HANDED) out[i] = -pose[i]!
  for (let i = 0; i < SIDE.length; i++) {
    out[BODY.length + i] = pose[BODY.length + SIDE.length + i]!
    out[BODY.length + SIDE.length + i] = pose[BODY.length + i]!
  }
  return out
}
/** `into` moves toward `other`; `amount` 0 leaves it, 1 becomes it. */
export function blend(into: Pose, other: Pose, amount: number, channels?: readonly number[]): Pose {
  if (!amount) return into
  if (channels) for (const i of channels) into[i]! += (other[i]! - into[i]!) * amount
  else for (let i = 0; i < POSE_SIZE; i++) into[i]! += (other[i]! - into[i]!) * amount
  return into
}
