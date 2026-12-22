// The in-room poster wall: where it stands and what a point on it means.
// Pure, so the hit areas and placement are unit tested without a scene.
import type { Pose } from '../../../packages/scene-protocol/index.ts'
import { cinemaScreenPose } from './cinemaLayout.ts'
import type { Grid } from './libraryGrid.ts'
import type { Rect, SurfaceStyle } from './librarySurface.ts'

export const WALL = { width: 1600, height: 1000, metres: [3.84, 2.4] as const }
export type WallButton = 'lib-up' | 'away' | 'lib-stop' | 'lib-toggle' | 'lib-previous' | 'lib-next'
export type { Rect } from './librarySurface.ts'

export const WALL_BUTTONS: Record<WallButton, Rect> = {
  'lib-up': { x: 24, y: 14, width: 210, height: 86 },
  'away': { x: 1336, y: 14, width: 240, height: 86 },
  'lib-previous': { x: 24, y: 902, width: 184, height: 86 },
  'lib-toggle': { x: 220, y: 902, width: 184, height: 86 },
  'lib-next': { x: 416, y: 902, width: 184, height: 86 },
  'lib-stop': { x: 1366, y: 902, width: 210, height: 86 },
}
/** The pictures have everything between the bar and the edge; what is playing takes a strip along the foot. */
export function wallView(playing: boolean): Rect { return { x: 0, y: 112, width: WALL.width, height: (playing ? 888 : 1000) - 112 } }
export const WALL_STYLE: SurfaceStyle = { aim: { poster: 236, square: 290, wide: 500, home: 500 }, gap: 16, pad: 24, track: 84, tallest: 490, strip: 64, slack: 34 }

/** The button at a texture point, or null. */
export function wallButtonAt(x: number, y: number): WallButton | null {
  for (const [action, rect] of Object.entries(WALL_BUTTONS)) if (x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height) return action as WallButton
  return null
}

// The pictures are painted onto a few wide bands that slide, so scrolling
// moves geometry and only a band that comes into view is painted again.
export const BANDS = 5
export const BAND = { width: WALL.width - WALL_STYLE.strip, height: 512 }
/** How many rows of tiles one band carries, and how tall that is. */
export function bandOf(grid: Grid) {
  const rows = Math.max(1, Math.floor(BAND.height / grid.row))
  return { rows, height: rows * grid.row }
}
/** The bands in view now: which stretch of the list each carries, and the part of it that shows (texture pixels of the wall and of the band). */
export function bandsIn(grid: Grid, scroll: number, view: Rect) {
  const { rows, height } = bandOf(grid)
  const shown: { band: number; top: number; from: number; to: number }[] = []
  if (!grid.total) return shown
  const last = Math.ceil(grid.rows / rows) - 1
  for (let band = Math.max(0, Math.floor((scroll - grid.pad) / height)); band <= last; band++) {
    const top = view.y + grid.pad + band * height - scroll
    if (top >= view.y + view.height) break
    const from = Math.max(0, view.y - top), to = Math.min(height, view.y + view.height - top)
    if (to > from) shown.push({ band, top: top + from, from, to })
  }
  return shown
}

/** Called to where someone stands: upright, straight ahead of them, its middle at their eyes but never through the floor. */
export const CALLED = { distance: 2.4, scale: 0.72 }
export function calledPose(head: readonly [number, number, number], ahead: readonly [number, number], floor: number) {
  const length = Math.hypot(ahead[0], ahead[1])
  const x = length > 1e-3 ? ahead[0] / length : 0, z = length > 1e-3 ? ahead[1] / length : 1
  return { position: [head[0] + x * CALLED.distance, Math.max(head[1], floor + WALL.metres[1] * CALLED.scale / 2 + 0.15), head[2] + z * CALLED.distance] as [number, number, number], yaw: Math.atan2(x, z) }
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
