import type { Vec3 } from '../../../packages/scene-protocol/index.ts'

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
