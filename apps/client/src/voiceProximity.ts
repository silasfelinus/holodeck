import type { Vec3 } from '../../../packages/scene-protocol/index.ts'

// Local listening preference, never an authorization boundary.
export function proximityVolume(listener: Vec3 | null, source: Vec3 | null): number {
  if (!listener || !source) return 0
  const distance = Math.hypot(source[0] - listener[0], source[1] - listener[1], source[2] - listener[2])
  if (!Number.isFinite(distance)) return 0
  const t = Math.max(0, Math.min(1, (distance - 2) / 10))
  return 1 - t * t * (3 - 2 * t)
}
