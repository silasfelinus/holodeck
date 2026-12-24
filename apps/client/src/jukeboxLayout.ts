// The jukebox: the plain body of the music player that stands in a joined room, in the
// old hall (Conductor resonance-worlds t-005). Where it stands and what it is built from;
// what it does is worldPlayer.ts's. Pure, unit tested.
import type { Pose, Vec3 } from '../../../packages/scene-protocol/index.ts'
import type { PlayerBody } from './worldPlayerBody.ts'

export type JukeboxPart = { shape: 'box' | 'cylinder'; size: Vec3; position: Vec3; rotation?: Vec3; material: 'body' | 'trim' | 'glow' | 'grille' }
// Local metres, origin on the floor under the cabinet, front toward -z.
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
  { shape: 'box', size: [1.06, 0.5, 0.04], position: [0, 0.4, -0.31], material: 'grille' },
  // the frame of the face
  { shape: 'box', size: [1.1, 0.84, 0.04], position: [0, 1.32, -0.3], material: 'trim' },
  // the ring the record lies in
  { shape: 'cylinder', size: [0.56, 0.04, 0.56], position: [0, 2.06, -0.31], rotation: [QUARTER, 0, 0], material: 'trim' },
]
export const JUKEBOX_COLORS = { body: '#3a1746', trim: '#d9a441', glow: '#49e6d4', grille: '#120c1a' }

/** The three brass buttons under the face, which go in as they are pressed. */
export const JUKEBOX_BUTTON = { radius: 0.05, deep: 0.06, in: 0.025 }
export const JUKEBOX: PlayerBody = {
  face: { at: [0, 1.32, -0.325], width: 1.04, look: {
    ground: ['#2b1238', '#0a0812'], rim: '#d9a441', corner: 10, title: '#ffd98a', text: '#d8c7a6', soft: '#a894b8',
    key: '#3a2b52', off: '#1b1626', lit: '#49e6d4', mark: '#eafffb', litMark: '#06221f', bar: '#49e6d4', barBack: '#3b3049',
    font: 'system-ui, sans-serif', titleFont: 'Georgia, serif' } },
  knobs: (['previous', 'toggle', 'next'] as const).map((does, i) => ({ does, at: [(i - 1) * 0.2, 0.775, -0.33], radius: 0.07 })),
  cover: { at: [0, 2.06, -0.335], radius: 0.255, record: true },
}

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
