import { HUB_SPAWN } from './launchHubLayout.ts'

// Visible from arrival, off the central walking route and away from the sisters.
export const WARDROBE_MIRROR = {
  position: [-2, 1.45, HUB_SPAWN.position[2] + 4.2] as [number, number, number],
  width: 1.65,
  height: 2.45,
}

type Vec3 = readonly [number, number, number]
/**
 * Where your own rig body stands so the dressing mirror reflects you: feet
 * under your head, turned the way you face, scaled so its eyes meet yours
 * (within a believable range), head tipped by how far you look up or down.
 * Pitch is Babylon's: positive looks down.
 */
export function bodyForViewer(head: Vec3, forward: Vec3, modelEyes: number, eyeForward = .11) {
  const [fx, fy, fz] = forward
  const yaw = Math.atan2(fx, fz)
  const pitch = Math.asin(Math.max(-1, Math.min(1, -fy)))
  const scale = Math.max(.85, Math.min(1.2, head[1] / modelEyes))
  const ahead = eyeForward * scale
  return {
    position: [head[0] - Math.sin(yaw) * ahead, head[1] - modelEyes * scale, head[2] - Math.cos(yaw) * ahead] as [number, number, number],
    yaw, pitch, scale,
  }
}

/**
 * How often the reflection redraws for a viewer: every frame up close, every
 * third frame across the hall, and not at all from far away, behind the glass
 * or facing elsewhere (it keeps its last picture). Keeps Quest 2 at 72 FPS.
 */
export function mirrorRefresh(head: Vec3, forward: Vec3, face = WARDROBE_MIRROR.position) {
  const dx = face[0] - head[0], dy = face[1] - head[1], dz = face[2] - head[2]
  const distance = Math.hypot(dx, dy, dz)
  if (dz <= .05 || distance > 9) return 0
  const facing = (dx * forward[0] + dy * forward[1] + dz * forward[2]) / Math.max(distance, 1e-6)
  if (facing < .1) return 0
  return distance < 3.5 ? 1 : 3
}
