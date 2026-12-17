import type { Pose, Vec3 } from '../../../packages/scene-protocol/index.ts'

// Local listening preference, never an authorization boundary.
export function proximityVolume(listener: Vec3 | null, source: Vec3 | null): number {
  if (!listener || !source) return 0
  const distance = Math.hypot(source[0] - listener[0], source[1] - listener[1], source[2] - listener[2])
  if (!Number.isFinite(distance)) return 0
  const t = Math.max(0, Math.min(1, (distance - 2) / 10))
  return 1 - t * t * (3 - 2 * t)
}

// Babylon's left-handed world uses local +X for the listener's right ear.
// Project the direction onto the rotated right axis. No position or pose
// data leaves the client through this mixer.
export function directionalPan(listener: Pose | null, source: Vec3 | null): number {
  if (!listener || !source) return 0
  const delta = source.map((value, i) => value - listener.position[i])
  const distance = Math.hypot(...delta)
  const [x, y, z, w] = listener.rotation
  const norm = Math.hypot(x, y, z, w)
  if (!Number.isFinite(distance) || distance < 0.001 ||
      !Number.isFinite(norm) || Math.abs(norm - 1) > 0.001) return 0
  const right = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)]
  const pan = delta.reduce((sum, value, i) => sum + value * right[i], 0) / distance
  return Math.max(-1, Math.min(1, pan))
}
