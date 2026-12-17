import type { SceneObject, Snapshot, Vec3 } from '../../../packages/scene-protocol/index.ts'

// Cosmetic only: the authoritative collision/pick root always snaps to the
// committed transform. Never extrapolate, infer an action, or move physics.
export const PREVIEW_MOTION_MS = 220
export type PreviewMotion = { from: Vec3; to: Vec3; elapsed: number }
const same = (a: readonly number[], b: readonly number[]) => a.every((v, i) => v === b[i])
const horizontal = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2])
function eligible(a: SceneObject, b: SceneObject) {
  return a.kind === 'character' && b.kind === 'character' &&
    a.characterId !== null && a.characterId === b.characterId &&
    a.interaction === 'move' && b.interaction === 'move' &&
    a.collision && b.collision && same(a.transform.scale, b.transform.scale) &&
    a.asset?.id === b.asset?.id && a.asset?.revision === b.asset?.revision
}
export function planPreviewMotion(previous: Snapshot | null, next: Snapshot,
    object: SceneObject, rendered: Vec3 | undefined): PreviewMotion | null {
  if (!previous || previous.roomId !== next.roomId || previous.locationId !== next.locationId ||
      next.parentRevision !== previous.revision || next.revision !== previous.revision + 1 || !rendered)
    return null
  const old = previous.scene.objects.find(o => o.id === object.id)
  if (!old || !eligible(old, object)) return null
  const from = old.transform.position, to = object.transform.position
  if (![...from, ...to, ...rendered].every(Number.isFinite) ||
      from[1] !== to[1] || rendered[1] !== to[1]) return null
  const step = horizontal(from, to), lag = horizontal(rendered, to)
  if (step < 0.001 || step > 1.001 || lag < 0.001 || lag > 1.001) return null
  return { from: [...rendered], to: [...to], elapsed: 0 }
}
export function advancePreviewMotion(motion: PreviewMotion, delta: number): { position: Vec3; active: boolean } {
  // Invalid clock readings and background/long frames snap rather than linger.
  motion.elapsed = Number.isFinite(delta) && delta >= 0
    ? Math.min(PREVIEW_MOTION_MS, motion.elapsed + delta) : PREVIEW_MOTION_MS
  const t = motion.elapsed / PREVIEW_MOTION_MS
  const eased = t * t * (3 - 2 * t)
  const p = motion.from.map((v, i) => v + (motion.to[i]! - v) * eased) as Vec3
  return { position: t === 1 ? [...motion.to] : p, active: t < 1 }
}
