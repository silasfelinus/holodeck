import { HUB_SPAWN } from './launchHubLayout.ts'

// Where the dressing mirror stands and how the player's reflected body
// follows them. Pure data and math (no Babylon), so it is unit tested.
// Babylon world metres, placed from the spawn (which looks toward +z).
export const MIRROR = {
  /** Centre of the glass's bottom edge, a few steps to the spawn's left. */
  base: [HUB_SPAWN.position[0] - 2.9, 0.05, HUB_SPAWN.position[2] + 1.4] as [number, number, number],
  width: 1.1,
  height: 2.0,
  /** Texture size: 512 keeps one extra low-cost pass on Quest 2. */
  resolution: 512,
  /** Beyond this distance the reflection is not drawn at all. */
  reach: 7,
}
/** Babylon yaw that turns a plane's front (its -z face) toward the spawn. */
export function mirrorYaw(base = MIRROR.base, toward: [number, number] = [HUB_SPAWN.position[0], HUB_SPAWN.position[2]]) {
  const dx = toward[0] - base[0], dz = toward[1] - base[2]
  return Math.atan2(-dx, -dz)
}
/** The reflected body: feet under the viewer's head, facing where they look, sized to their eye height. */
export function bodyForViewer(head: { x: number; y: number; z: number }, forward: { x: number; y: number; z: number }, modelEyes: number) {
  const scale = Math.max(0.85, Math.min(1.2, head.y / modelEyes))
  const flat = Math.hypot(forward.x, forward.z)
  return {
    position: { x: head.x, y: Math.max(0, head.y - modelEyes * scale), z: head.z },
    yaw: flat > 1e-4 ? Math.atan2(forward.x, forward.z) : 0,
    // Positive pitch looks down (head bone); level gaze is 0.
    pitch: Math.asin(Math.max(-1, Math.min(1, -forward.y))),
    scale,
  }
}
