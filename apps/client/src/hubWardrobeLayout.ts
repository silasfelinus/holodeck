import { HUB_SPAWN } from './launchHubLayout.ts'

// Visible from arrival, off the central walking route and away from the sisters,
// and left of the lines to the Infinite Gallery's gate and right of Alchemy Lab's so it hides neither.
export const WARDROBE_MIRROR = {
  position: [-2.21, 1.45, HUB_SPAWN.position[2] + 4.9] as [number, number, number],
  width: 1.18,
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

/**
 * One eye's view into the dressing mirror, the way VR mirrors are usually
 * drawn (owner direction 2026-12-21: "Isn't there a common process for vr
 * mirrors?"): a camera at that eye's reflection behind the glass, facing back
 * into the room (Babylon yaw pi), with an off-centre frustum whose edges are
 * exactly the glass and whose near plane is the glass. Drawn into its own
 * texture and laid on the glass with plain texture coordinates (the glass
 * mesh mirrored in x), it shows that eye precisely what a mirror would, with
 * nothing behind the glass. Each eye gets its own; both together give depth.
 * `glass` is the centre of the mirror face; the face's normal points to -Z,
 * toward the room. The projection is a row-major Babylon matrix (row vectors,
 * left-handed, depth -1..1 or 0..1 with `halfZ`).
 */
export function mirrorEye(eye: Vec3, glass: Vec3, width: number, height: number, far = 30, halfZ = false) {
  const position: [number, number, number] = [eye[0], eye[1], 2 * glass[2] - eye[2]]
  const n = position[2] - glass[2]
  if (!(n > 1e-3)) return undefined
  // Camera space after a half turn: x is -world x, y is world y, z is -world z.
  const left = -(glass[0] + width / 2 - position[0]), right = -(glass[0] - width / 2 - position[0])
  const bottom = glass[1] - height / 2 - position[1], top = glass[1] + height / 2 - position[1]
  const f = Math.max(far, n + 1)
  const c = halfZ ? f / (f - n) : (f + n) / (f - n)
  const d = halfZ ? -f * n / (f - n) : -2 * f * n / (f - n)
  const projection = [
    2 * n / (right - left), 0, 0, 0,
    0, 2 * n / (top - bottom), 0, 0,
    -(right + left) / (right - left), -(top + bottom) / (top - bottom), c, 1,
    0, 0, d, 0,
  ]
  return { position, near: n, far: f, projection }
}

export type Follow = { yaw: number; scale: number }
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/**
 * Your reflected body, steadied: it still stands under your head with its
 * eyes at yours, but its size settles slowly (leaning in or nodding no longer
 * makes it grow and shrink) and the body turns after the head the way a
 * person's does, the head bone taking up the difference (up to a neck's
 * worth). `previous` is the last frame's result, or null to start fresh.
 */
export function followViewer(previous: Follow | null, head: Vec3, forward: Vec3, modelEyes: number, seconds: number, eyeForward = .11) {
  const target = bodyForViewer(head, forward, modelEyes, eyeForward)
  const dt = Math.max(0, Math.min(Number.isFinite(seconds) ? seconds : 0, .25))
  const flat = Math.hypot(forward[0], forward[2])
  let yaw = previous?.yaw ?? target.yaw, scale = previous?.scale ?? target.scale
  // Looking nearly straight up or down has no bearing: keep the body's.
  if (flat > .15) yaw = wrapAngle(yaw + wrapAngle(target.yaw - yaw) * (1 - Math.exp(-dt / .45)))
  scale += (target.scale - scale) * (1 - Math.exp(-dt / 2.5))
  let headYaw = flat > .15 ? wrapAngle(target.yaw - yaw) : 0
  if (Math.abs(headYaw) > .9) { yaw = wrapAngle(yaw + headYaw - Math.sign(headYaw) * .9); headYaw = Math.sign(headYaw) * .9 }
  const ahead = eyeForward * scale
  return {
    position: [head[0] - Math.sin(target.yaw) * ahead, head[1] - modelEyes * scale, head[2] - Math.cos(target.yaw) * ahead] as [number, number, number],
    yaw, headYaw, pitch: target.pitch, scale,
  }
}
