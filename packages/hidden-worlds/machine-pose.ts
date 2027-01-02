// How Debbie looks while a machine has her. Cosmetic: the run owns the body.
import { blendMotion, HERO_HEIGHT, JOINTS, sampleMotion } from './plumber-motion.ts'
import type { Pose, V3 } from './plumber-motion.ts'
import type { Body } from './machine-run.ts'

/** Her hips sit this far above her feet; every tumble turns about them. */
const HIPS = HERO_HEIGHT * .551
const at = (x = 0, y = 0, z = 0): V3 => [x, y, z]
const limbs = (angles: Partial<Pose['angles']>): Pose => ({
  offset: at(), angles: Object.fromEntries(JOINTS.map(j => [j, angles[j] ?? at()])) as Pose['angles'],
})
/** Elbows and knees in, limbs paddling: small enough to go anywhere a ball goes. */
function bundle(seconds: number): Pose {
  const kick = Math.sin(seconds * 15), paddle = Math.sin(seconds * 19 + 1)
  return limbs({
    chest: at(24, 8 * paddle), head: at(14, -12 * kick, 6 * paddle),
    leftLeg: at(-96 + 20 * kick, 0, -10), rightLeg: at(-96 - 20 * kick, 0, 10),
    leftShin: at(112 - 18 * kick), rightShin: at(112 + 18 * kick),
    leftArm: at(-58 + 34 * paddle, 0, -26), rightArm: at(-58 - 34 * paddle, 0, 26),
    leftForearm: at(-82), rightForearm: at(-82),
  })
}

export function machinePose(body: Body, seconds: number): { position: V3; yaw: number; pose: Pose } {
  const pace = Math.hypot(...body.v)
  // 0 is on her feet, 1 is a full tumble.
  const curl = body.held ? .8 : Math.min(1, Math.max(0, (pace - .2) / .6))
  const pose = blendMotion(sampleMotion('crouch', seconds), bundle(seconds), curl)
  pose.offset = at()
  const turn = body.roll * 180 / Math.PI
  pose.angles.hips = at(pose.angles.hips[0] * (1 - curl) + turn, 0, 0)
  const drop = HIPS * curl + (body.r + .055) * (1 - curl)
  return { position: [body.p[0], body.p[1] - drop, body.p[2]], yaw: body.yaw, pose }
}
