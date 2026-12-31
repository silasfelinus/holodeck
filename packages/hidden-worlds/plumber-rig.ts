import { CLIPS, GALLERY, HERO_HEIGHT, blendMotion, sampleMotion } from './plumber-motion.ts'
import type { Joint, Motion, Pose, V3 } from './plumber-motion.ts'

type Mat = [V3, V3, V3]
const identity: Mat = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
const plus = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const transform = (m: Mat, v: V3): V3 => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
]
const multiply = (a: Mat, b: Mat): Mat => a.map(r =>
  [0, 1, 2].map(c => r[0] * b[0][c] + r[1] * b[1][c] + r[2] * b[2][c]),
) as Mat
function rotation(degrees: V3): Mat {
  const [x, y, z] = degrees.map(v => v * Math.PI / 180)
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)]
  return multiply(multiply([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], [[1, 0, 0], [0, cx, -sx], [0, sx, cx]]), [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
}
type Bone = { id: Joint; parent: Joint | null; offset: V3; tip: V3; radius: number }
// Offsets relative to parent, normalized to character height. These authored
// proportions are a replaceable stand-in, not the final character art.
export const BONES: readonly Bone[] = [
  { id: 'hips', parent: null, offset: [0, .46, 0], tip: [0, .09, 0], radius: .115 },
  { id: 'chest', parent: 'hips', offset: [0, .09, 0], tip: [0, .22, 0], radius: .105 },
  { id: 'head', parent: 'chest', offset: [0, .24, 0], tip: [0, .105, 0], radius: .105 },
  { id: 'leftArm', parent: 'chest', offset: [-.12, .19, 0], tip: [0, -.17, 0], radius: .043 },
  { id: 'leftForearm', parent: 'leftArm', offset: [0, -.17, 0], tip: [0, -.16, 0], radius: .036 },
  { id: 'rightArm', parent: 'chest', offset: [.12, .19, 0], tip: [0, -.17, 0], radius: .043 },
  { id: 'rightForearm', parent: 'rightArm', offset: [0, -.17, 0], tip: [0, -.16, 0], radius: .036 },
  { id: 'leftLeg', parent: 'hips', offset: [-.07, 0, 0], tip: [0, -.23, 0], radius: .065 },
  { id: 'leftShin', parent: 'leftLeg', offset: [0, -.23, 0], tip: [0, -.23, 0], radius: .046 },
  { id: 'rightLeg', parent: 'hips', offset: [.07, 0, 0], tip: [0, -.23, 0], radius: .065 },
  { id: 'rightShin', parent: 'rightLeg', offset: [0, -.23, 0], tip: [0, -.23, 0], radius: .046 },
]
export type Segment = { id: Joint; start: V3; end: V3; radius: number }
// The renderer can draw these segments or retarget the named channels to a
// glTF skeleton. Neither option changes the player's collision origin.
export function rigSegments(pose: Pose, origin: V3 = [0, 0, 0], yaw = 0, height = HERO_HEIGHT): Segment[] {
  const size = Number.isFinite(height) && height > 0 ? height : HERO_HEIGHT
  const root = rotation([0, yaw * 180 / Math.PI, 0])
  const frames = new Map<Joint, { position: V3; matrix: Mat }>()
  const base = plus(origin, transform(root, scale(pose.offset, size)))
  return BONES.map(bone => {
    const parent = bone.parent ? frames.get(bone.parent)! : { position: base, matrix: root ?? identity }
    const position = plus(parent.position, transform(parent.matrix, scale(bone.offset, size)))
    const matrix = multiply(parent.matrix, rotation(pose.angles[bone.id]))
    frames.set(bone.id, { position, matrix })
    return { id: bone.id, start: position, end: plus(position, transform(matrix, scale(bone.tip, size))), radius: bone.radius * size }
  })
}
// Repeatable timeline, with one clip's final pose crossfaded into the next.
// A controller may use the same sample/blend functions for live transitions.
export const GALLERY_SECONDS = GALLERY.reduce((sum, id) => sum + CLIPS[id].seconds, 0)
export function galleryAt(elapsed: number): { motion: Motion; pose: Pose } {
  let t = Math.max(0, Number.isFinite(elapsed) ? elapsed : 0) % GALLERY_SECONDS
  for (let i = 0; i < GALLERY.length; i++) {
    const motion = GALLERY[i], duration = CLIPS[motion].seconds
    if (t < duration || i === GALLERY.length - 1) {
      const pose = sampleMotion(motion, t)
      const prior = GALLERY[(i + GALLERY.length - 1) % GALLERY.length]
      const previousPose = sampleMotion(prior, CLIPS[prior].seconds)
      return { motion, pose: t < .12 ? blendMotion(previousPose, pose, t / .12) : pose }
    }
    t -= duration
  }
  return { motion: 'idle', pose: sampleMotion('idle', 0) }
}
