import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera'
import { walkSteps } from './walkSteps'

/**
 * The page's eyes. Babylon moves them once a frame, however long that frame
 * took: after a second's stall one step could climb a planter, clear the
 * hall's wall and pass a doorway without it ever answering. Here a long step
 * is walked in short ones, and is never longer than a doorway is deep.
 */
export class WalkingCamera extends UniversalCamera {
  /** @internal */
  override _collideWithWorld(displacement: Parameters<UniversalCamera['_collideWithWorld']>[0]) {
    const { count, scale } = walkSteps(displacement.length())
    const step = displacement.scale(scale)
    for (let i = 0; i < count; i++) super._collideWithWorld(step)
  }
}
