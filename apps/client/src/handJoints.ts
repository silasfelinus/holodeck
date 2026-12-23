// A tracked hand's joints as WebXR names them, the bones between them, and
// where a drumstick held in one runs. Pure, unit tested; trackedHands.ts draws it.
const FINGERS = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'] as const
/** Each finger's joints from the palm out; the thumb has one fewer. */
const JOINTS: readonly (readonly string[])[] = FINGERS.map(f => [f + '-metacarpal', f + '-phalanx-proximal', ...(f === 'thumb' ? [] : [f + '-phalanx-intermediate']), f + '-phalanx-distal', f + '-tip'])
/** Bones as joint pairs: along every finger, and from the wrist to each finger's root. */
export const HAND_BONES: readonly (readonly [string, string])[] = [
  ...JOINTS.flatMap(list => list.slice(1).map((joint, i) => [list[i]!, joint] as const)), ...JOINTS.map(list => ['wrist', list[0]!] as const),
]
export const HAND_JOINTS = ['wrist', ...JOINTS.flat()]
/** Real sticks are about 40 cm; this much of one is ahead of the hand. */
export const STICK = { ahead: 0.29, behind: 0.09, wide: 0.0145 }

export type P3 = { x: number; y: number; z: number }
const gap = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
/**
 * Where a drumstick in this hand runs, from its butt to its tip: it leaves
 * the fist between the thumb and the first finger and passes under the heel
 * of the hand. Undefined while the hand is open; one that already `holds` a
 * stick has to open wider to let go, so a loose grip does not drop it.
 */
export function stickInHand(at: (joint: string) => P3 | undefined, holds = false): { butt: P3; tip: P3 } | undefined {
  const [thumb, finger, heel, palm, fingertip] = ['thumb-tip', 'index-finger-phalanx-intermediate', 'pinky-finger-metacarpal', 'middle-finger-metacarpal', 'middle-finger-tip'].map(at)
  if (!thumb || !finger || !heel || !palm || !fingertip || gap(fingertip, palm) > (holds ? 0.115 : 0.095)) return undefined
  const grip = { x: (thumb.x + finger.x) / 2, y: (thumb.y + finger.y) / 2, z: (thumb.z + finger.z) / 2 }
  const length = gap(grip, heel)
  if (length < 0.02) return undefined
  const along = { x: (grip.x - heel.x) / length, y: (grip.y - heel.y) / length, z: (grip.z - heel.z) / length }
  const out = (by: number): P3 => ({ x: grip.x + along.x * by, y: grip.y + along.y * by, z: grip.z + along.z * by })
  return { butt: out(-STICK.behind), tip: out(STICK.ahead) }
}
