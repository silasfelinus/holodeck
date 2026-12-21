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

/**
 * How much bigger you look in the dressing mirror (owner direction
 * 2026-12-21: some magnification, not a lot). Things in the glass grow
 * around the point straight ahead of your eyes, like a gentle make-up mirror.
 */
export const MIRROR_MAGNIFY = 1.25

/**
 * The reflected world's sideways stretch about the line from your eye
 * straight into the glass: x and y (the glass's own directions) grow by
 * `amount` around the eye, depth stays. A row-major Babylon matrix (row
 * vectors), applied before the reflection's view. Because it is fixed to that
 * line and not to where you look, turning your head does not slide the image.
 */
export function magnifyMatrix(eyeX: number, eyeY: number, amount = MIRROR_MAGNIFY): number[] {
  return [
    amount, 0, 0, 0,
    0, amount, 0, 0,
    0, 0, 1, 0,
    eyeX * (1 - amount), eyeY * (1 - amount), 0, 1,
  ]
}

/**
 * How often the reflection texture redraws, counted the way Babylon counts:
 * once per eye. Up close each eye draws its own reflection every frame, so
 * both eyes agree. Further off it redraws every third frame from the same eye
 * each time; never every third eye, which alternated left and right pictures
 * and made the glass shimmer.
 */
export function mirrorRenderRate(frames: number, cameras: number) {
  if (frames <= 0) return 0
  if (frames === 1) return 1
  return frames * Math.max(1, Math.round(cameras))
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
