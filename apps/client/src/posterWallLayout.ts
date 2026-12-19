// The in-room poster wall: where it stands and what a point on it means.
// Pure, so the hit areas and placement are unit tested without a scene.
import type { Pose } from '../../../packages/scene-protocol/index.ts'
import { cinemaScreenPose } from './cinemaLayout.ts'

export const WALL = { width: 1600, height: 1000, metres: [3.84, 2.4] as const, columns: 5, rows: 2 }
export const WALL_TILES = WALL.columns * WALL.rows
export type WallButton = 'lib-library-prev' | 'lib-library-next' | 'lib-up' | 'lib-page-prev' | 'lib-page-next' | 'lib-stop' | 'lib-toggle' | 'lib-previous' | 'lib-next'
export type WallAction = WallButton | number
export type Rect = { x: number; y: number; width: number; height: number }

export const WALL_BUTTONS: Record<WallButton, Rect> = {
  'lib-library-prev': { x: 24, y: 18, width: 150, height: 92 },
  'lib-library-next': { x: 1426, y: 18, width: 150, height: 92 },
  'lib-up': { x: 40, y: 890, width: 220, height: 88 },
  'lib-page-prev': { x: 280, y: 890, width: 220, height: 88 },
  'lib-page-next': { x: 520, y: 890, width: 220, height: 88 },
  'lib-previous': { x: 40, y: 800, width: 200, height: 86 },
  'lib-toggle': { x: 260, y: 800, width: 200, height: 86 },
  'lib-next': { x: 480, y: 800, width: 200, height: 86 },
  'lib-stop': { x: 1340, y: 890, width: 220, height: 88 },
}

export function wallTileRect(index: number): Rect {
  const column = index % WALL.columns, row = Math.floor(index / WALL.columns)
  return { x: 52 + column * 304, y: 136 + row * 329, width: 280, height: 317 }
}

/** The action at a texture point, or null in the margins and gaps. */
export function wallActionAt(x: number, y: number): WallAction | null {
  const inside = (rect: Rect) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
  for (const [action, rect] of Object.entries(WALL_BUTTONS)) if (inside(rect)) return action as WallButton
  for (let index = 0; index < WALL_TILES; index++) if (inside(wallTileRect(index))) return index
  return null
}

/**
 * Idle, the wall stands where the cinema picture goes, straight ahead of the
 * entrance. While something is on the screen it docks to the right of it,
 * turned to face the entrance, so both can be seen and used.
 */
export function posterWallPose(spawn: Pose, docked: boolean): Pose {
  const screen = cinemaScreenPose(spawn)
  const [x, y, z, w] = spawn.rotation
  const forward = [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))]
  const right = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)]
  if (!docked) return { position: [screen.position[0] - forward[0]! * 0.06, screen.position[1] - forward[1]! * 0.06, screen.position[2] - forward[2]! * 0.06], rotation: [...spawn.rotation] }
  const half = -Math.PI * 50 / 360, sin = Math.sin(half), cos = Math.cos(half)
  return {
    position: [0, 1, 2].map(i => spawn.position[i]! + forward[i]! * 2.6 + right[i]! * 3.2) as [number, number, number],
    // the spawn rotation followed by a yaw toward the entrance
    rotation: [x * cos - z * sin, y * cos + w * sin, z * cos + x * sin, w * cos - y * sin],
  }
}
