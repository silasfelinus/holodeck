// Point a rig body's arms at tracked hands: each wrist goes where the
// player's glove (or a remote player's controller) is, the elbow bends
// naturally, and an arm with no tracked hand eases back to its rest pose.
import { Matrix, Quaternion, Space, Vector3 } from '@babylonjs/core'
import { reachArm } from './armReach.ts'
import type { ArmRest, V3 } from './armReach.ts'
import { companionJoints } from './companionMesh.ts'
import type { RigBody } from './rigBody.ts'

const at = (name: string) => companionJoints.find(joint => joint.name === name)!.at
const index = (name: string) => companionJoints.findIndex(joint => joint.name === name)
const ARMS = {
  left: { side: -1 as const, upper: index('upperArmL'), fore: index('forearmL'),
    rest: { shoulder: at('upperArmL'), elbow: at('forearmL'), wrist: at('handL') } satisfies ArmRest },
  right: { side: 1 as const, upper: index('upperArmR'), fore: index('forearmR'),
    rest: { shoulder: at('upperArmR'), elbow: at('forearmR'), wrist: at('handR') } satisfies ArmRest },
}
// The slight inward ease rigBody gives arms at rest.
const REST_UPPER = { left: Quaternion.FromEulerAngles(0, 0, -.06), right: Quaternion.FromEulerAngles(0, 0, .06) }

const inverse = new Matrix(), local = new Vector3(), turn = new Quaternion()
export type Wrists = { left?: Vector3 | null; right?: Vector3 | null }

/** Reach both arms of `body` for these world-space wrists; returns how many arms are reaching. */
export function reachArms(body: RigBody, wrists: Wrists): number {
  body.root.computeWorldMatrix(true)
  body.root.getWorldMatrix().invertToRef(inverse)
  let reaching = 0
  for (const side of ['left', 'right'] as const) {
    const arm = ARMS[side], upper = body.bones[arm.upper]!, fore = body.bones[arm.fore]!
    const wrist = wrists[side]
    if (!wrist) {
      upper.setRotationQuaternion(REST_UPPER[side], Space.LOCAL)
      fore.setRotationQuaternion(Quaternion.Identity(), Space.LOCAL)
      continue
    }
    Vector3.TransformCoordinatesToRef(wrist, inverse, local)
    const reach = reachArm(arm.rest, [local.x, local.y, local.z] as V3, arm.side)
    upper.setRotationQuaternion(turn.set(...reach.upper), Space.LOCAL)
    fore.setRotationQuaternion(turn.set(...reach.fore), Space.LOCAL)
    reaching++
  }
  return reaching
}
