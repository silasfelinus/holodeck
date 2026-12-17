// Non-authoritative visual preview. Coordinates are relative to the authored
// character transform, not a command to move or rotate the shared object.
const LIMIT = 65 * Math.PI / 180
export function characterGazeTarget(x: number, z: number, worldDistance: number): number {
  if (![x, z, worldDistance].every(Number.isFinite) || worldDistance < 0.25 ||
      worldDistance > 6 || Math.hypot(x, z) < 0.001 || z <= 0) return 0
  return Math.max(-LIMIT, Math.min(LIMIT, Math.atan2(x, z)))
}
export function stepCharacterGaze(current: number, target: number, deltaMs: number): number {
  if (![current, target, deltaMs].every(Number.isFinite) || deltaMs < 0) return 0
  const clamp = (value: number) => Math.max(-LIMIT, Math.min(LIMIT, value))
  const from = clamp(current), to = clamp(target)
  const maxStep = Math.min(deltaMs, 100) * Math.PI / 180 / 10
  return from + Math.max(-maxStep, Math.min(maxStep, to - from))
}
