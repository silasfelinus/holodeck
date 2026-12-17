import { SceneError } from './index.ts'
import type { SceneObject, Snapshot, Vec3, Quaternion } from './index.ts'
import { moveTarget } from './interactions.ts'

// Explicit editor movement only: no LLM, free-running timers or pathfinding.
// Use the same conservative proxy radii as existing object placement.
const radius = (object: SceneObject) => Math.hypot(...object.transform.scale) *
  (object.kind === 'character' ? 0.8 : 0.3)

export function characterStep(snapshot: Snapshot, actor: number, objectId: unknown, position: unknown) {
  const { object, position: target } = moveTarget(snapshot, actor, objectId, position)
  if (object.kind !== 'character' || object.characterId === null || !object.collision)
    throw new SceneError('forbidden', 'Collidable movable character required')
  const start = object.transform.position
  const delta = target.map((value, i) => value - start[i]!) as Vec3
  const length = Math.hypot(...delta)
  if (delta[1] !== 0 || length < 0.001 || length > 1)
    throw new SceneError('invalid', 'A horizontal character step must be within one metre')
  // Swept segment versus conservative collidable sphere, not just endpoint.
  for (const other of snapshot.scene.objects) {
    if (other.id === object.id || !other.collision) continue
    const offset = other.transform.position.map((value, i) => value - start[i]!) as Vec3
    const along = Math.max(0, Math.min(1, offset.reduce((sum, value, i) => sum + value * delta[i]!, 0) / (length * length)))
    const separation = Math.hypot(...offset.map((value, i) => value - along * delta[i]!))
    if (separation < radius(object) + radius(other))
      throw new SceneError('conflict', 'Character step crosses collidable object')
  }
  // RH room convention: forward is -Z; Babylon reflects Z on import.
  const yaw = Math.atan2(-delta[0], -delta[2])
  const rotation: Quaternion = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
  return { object, position: target, rotation }
}
