// The jukebox: where it stands, what it is built from and what a point on its
// display means. Pure, so placement and hit areas are unit tested.
import type { Pose, Vec3 } from '../../../packages/scene-protocol/index.ts'

export const JUKEBOX_DISPLAY = { width: 800, height: 600, metres: [1, 0.75] as const, centre: 1.32 }
export type JukeboxAction = 'previous' | 'toggle' | 'next' | 'stop' | 'browse' | 'shuffle'
export type JukeboxRect = { x: number; y: number; width: number; height: number }
export const JUKEBOX_BUTTONS: Record<JukeboxAction, JukeboxRect> = {
  previous: { x: 24, y: 300, width: 176, height: 140 },
  toggle: { x: 216, y: 300, width: 176, height: 140 },
  next: { x: 408, y: 300, width: 176, height: 140 },
  stop: { x: 600, y: 300, width: 176, height: 140 },
  browse: { x: 24, y: 460, width: 368, height: 116 },
  shuffle: { x: 408, y: 460, width: 368, height: 116 },
}
export function jukeboxActionAt(x: number, y: number): JukeboxAction | null {
  for (const [action, rect] of Object.entries(JUKEBOX_BUTTONS)) {
    if (x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height) return action as JukeboxAction
  }
  return null
}

// Local metres, origin on the floor under the cabinet, front toward -z.
export type JukeboxPart = { shape: 'box' | 'cylinder'; size: Vec3; position: Vec3; rotation?: Vec3; material: 'body' | 'trim' | 'glow' | 'grille' }
const QUARTER = Math.PI / 2
export const JUKEBOX_PARTS: JukeboxPart[] = [
  { shape: 'box', size: [1.3, 1.75, 0.6], position: [0, 0.875, 0], material: 'body' },
  // the arched crown: a drum lying front to back
  { shape: 'cylinder', size: [1.3, 0.6, 1.3], position: [0, 1.75, 0], rotation: [QUARTER, 0, 0], material: 'body' },
  // a glowing rim: a slightly wider, shallower drum behind the crown's face
  { shape: 'cylinder', size: [1.42, 0.4, 1.42], position: [0, 1.75, 0], rotation: [QUARTER, 0, 0], material: 'glow' },
  { shape: 'box', size: [0.09, 1.75, 0.09], position: [-0.66, 0.875, -0.29], material: 'glow' },
  { shape: 'box', size: [0.09, 1.75, 0.09], position: [0.66, 0.875, -0.29], material: 'glow' },
  { shape: 'box', size: [1.4, 0.12, 0.7], position: [0, 0.06, 0], material: 'trim' },
  { shape: 'box', size: [1.06, 0.62, 0.04], position: [0, 0.5, -0.31], material: 'grille' },
  { shape: 'box', size: [1.1, 0.85, 0.04], position: [0, JUKEBOX_DISPLAY.centre, -0.3], material: 'trim' },
]
export const JUKEBOX_COLORS = { body: '#3a1746', trim: '#d9a441', glow: '#49e6d4', grille: '#120c1a' }

/** To the left of the entrance, short of the screen, turned to face the entrance. Its origin is on the floor. */
export function jukeboxPose(spawn: Pose, eyeHeight = spawn.position[1]): Pose {
  const [x, y, z, w] = spawn.rotation
  const forward = [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))]
  const right = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)]
  const up = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)]
  const half = Math.PI * 50 / 360, sin = Math.sin(half), cos = Math.cos(half)
  return {
    position: [0, 1, 2].map(i => spawn.position[i]! + forward[i]! * 2.6 - right[i]! * 3.2 - up[i]! * eyeHeight) as Vec3,
    rotation: [x * cos - z * sin, y * cos + w * sin, z * cos + x * sin, w * cos - y * sin],
  }
}

/** Where the sound comes from: the middle of the cabinet. */
export function jukeboxSpeaker(spawn: Pose, eyeHeight = spawn.position[1]): Vec3 {
  const pose = jukeboxPose(spawn, eyeHeight)
  const [x, y, z, w] = spawn.rotation
  const up = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)]
  return [0, 1, 2].map(i => pose.position[i]! + up[i]!) as Vec3
}
