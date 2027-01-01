import { Matrix } from '@babylonjs/core/Maths/math.vector.js'
import type { Side } from '../../../packages/toys/items.ts'

/** Place a matching near-tip grip station inside either controller origin. The
 * free arm rises above the fist instead of lying flat through the palm. */
export function boomerangGrip(side: Side) {
  const sign = side === 'left' ? -1 : 1
  return Matrix.Translation(-sign * 0.146, -0.018, -0.074)
    .multiply(Matrix.RotationYawPitchRoll(-sign * 0.32, 0.24, -sign * 1.37))
}
