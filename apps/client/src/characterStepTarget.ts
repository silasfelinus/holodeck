import type { Snapshot, Vec3 } from '../../../packages/scene-protocol/index.ts'

// UI convenience only. The authoritative server still validates the lease,
// membership, horizontal bound and swept collision for every step.
export function boundedCharacterStep(start: Vec3, target: Vec3): Vec3 | null {
  if (![...start, ...target].every(Number.isFinite)) return null
  const dx = target[0] - start[0]
  const dz = target[2] - start[2]
  const distance = Math.hypot(dx, dz)
  if (!Number.isFinite(distance) || distance < 0.001) return null
  if (distance <= 1) return [target[0], start[1], target[2]]
  // Leave a little numerical headroom for the server's strict one metre bound.
  const fraction = 0.999 / distance
  return [start[0] + dx * fraction, start[1], start[2] + dz * fraction]
}

export const MAX_WALK_STEPS = 8

// Fixed destinations and local-player follow share the same bounded step planner.
export function nextWalkStep(snapshot: Snapshot, objectId: string, target: Vec3, remaining: number):
  { kind: 'step'; position: Vec3 } | { kind: 'arrived' | 'limit' | 'invalid' } {
  const object = snapshot.scene.objects.find(candidate => candidate.id === objectId)
  if (!object || object.kind !== 'character' || object.characterId === null ||
      !object.collision || object.interaction !== 'move' ||
      target.some(value => !Number.isFinite(value) || Math.abs(value) > 1000)) return { kind: 'invalid' }
  const start = object.transform.position
  if (start[1] !== target[1]) return { kind: 'invalid' }
  if (Math.hypot(target[0] - start[0], target[2] - start[2]) < 0.001) return { kind: 'arrived' }
  if (remaining <= 0) return { kind: 'limit' }
  const step = boundedCharacterStep(start, target)
  return step ? { kind: 'step', position: step } : { kind: 'invalid' }
}

export function nextFollowStep(snapshot: Snapshot, objectId: string, player: Vec3 | null, remaining: number):
  ReturnType<typeof nextWalkStep> {
  const object = snapshot.scene.objects.find(candidate => candidate.id === objectId)
  if (!object || object.kind !== 'character' || object.characterId === null ||
      !object.collision || object.interaction !== 'move' || !player ||
      player.some(value => !Number.isFinite(value) || Math.abs(value) > 1000)) return { kind: 'invalid' }
  const start = object.transform.position
  // Leave room for the conservative collision proxy and the human player.
  const separation = Math.max(2, Math.hypot(...object.transform.scale) * 0.8 + 0.7)
  const dx = player[0] - start[0]
  const dz = player[2] - start[2]
  const distance = Math.hypot(dx, dz)
  if (distance <= separation + 0.05) return { kind: 'arrived' }
  const fraction = (distance - separation) / distance
  return nextWalkStep(snapshot, objectId,
    [start[0] + dx * fraction, start[1], start[2] + dz * fraction], remaining)
}
