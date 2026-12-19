// One continuous space (owner direction 2026-12-19): the launch hub and the
// rooms that are built stand side by side, joined by open doorways. Nothing
// is swapped in or out and nobody is moved when a room connects; a room's
// rules apply while the visitor stands inside its walls.
//
// The Media Room wing stands north of the hub, straight ahead of the spawn. A
// joined private room keeps its own coordinates: the wing is built around the
// place a default room's spawn, screen, jukebox and poster wall already
// occupy, so nothing about a joined room moves. Pure data, unit tested;
// launchHub.ts merges these parts with the hall's own.
import { HUB } from './launchHubLayout.ts'
import type { HubPart } from './launchHubLayout.ts'

type Vec3 = [number, number, number]

/** The outer face of the hub's north wall, which is the wing's inner south face. */
const SOUTH = Math.round((HUB.center[2] + HUB.apothem + HUB.wallThickness) * 1000) / 1000

export const MEDIA_WING = {
  /** Interior, Babylon world metres. */
  minX: -6.5, maxX: 6.5, minZ: SOUTH, maxZ: Math.round((SOUTH + 7.6) * 1000) / 1000,
  wallHeight: HUB.wallHeight,
  wallThickness: HUB.wallThickness,
}
/**
 * Where a default room's spawn stands (room-service `defaultRoomDraft`:
 * protocol [0, 1.65, 4], facing the screen at the origin): two metres inside
 * the doorway. Protocol coordinates are right-handed, so z is negated here.
 */
export const MEDIA_ENTRY_POSE = { position: [0, 1.65, 4] as Vec3, rotation: [0, 0, 0, 1] as [number, number, number, number] }
/** Private 3D playback stands to the right of the entrance, clear of the docked poster wall. */
export const MEDIA_MODEL_SPOT: Vec3 = [4.4, 0, Math.round((SOUTH + 1.7) * 1000) / 1000]
/** Hub furniture, placed from the hall's centre. */
export const HUB_THRONE_SPOT: Vec3 = [HUB.center[0] + 2.7, 0, HUB.center[2] + 0.9]
export const HUB_LAMP_SPOT: Vec3 = [HUB.center[0], 3, HUB.center[2] + 3.5]

export type SpaceZone = 'hub' | 'media-room'

/** Which room's rules apply at a position: the Media Room past the doorway, the hub everywhere else. */
export function spaceZone(position: Vec3): SpaceZone {
  const [x, , z] = position
  const w = MEDIA_WING
  return z > w.minZ && z <= w.maxZ + w.wallThickness && x >= w.minX - w.wallThickness && x <= w.maxX + w.wallThickness
    ? 'media-room' : 'hub'
}

export type WingLayout = {
  parts: HubPart[]
  /** One flat walkable floor that meets the hall's floor under the doorway. */
  floor: { center: Vec3; width: number; depth: number }
  /** The sign shown in place of the screen until a private room is joined. */
  sign: { position: Vec3; size: [number, number] }
}

const round = (n: number) => Math.round(n * 1000) / 1000

export function mediaWingLayout(): WingLayout {
  const { minX, maxX, minZ, maxZ, wallHeight: H, wallThickness: T } = MEDIA_WING
  const parts: HubPart[] = []
  const midX = (minX + maxX) / 2, midZ = (minZ + maxZ) / 2
  const width = maxX - minX, depth = maxZ - minZ
  const wall = (size: Vec3, position: Vec3) => {
    parts.push({ shape: 'box', size, position, material: 'wall', collision: true })
    // The same trim band that tops the hall's walls.
    parts.push({ shape: 'box', size: [size[0] + (size[0] > size[2] ? 0 : 0.2), 0.16, size[2] + (size[0] > size[2] ? 0.2 : 0)],
      position: [position[0], round(H - 0.08), position[2]], material: 'trim', collision: false })
  }
  // The hub's north wall, with its open doorway, is the middle of the south
  // side; these two returns close the rest of it.
  const hubHalf = (HUB.apothem + T) * Math.tan(Math.PI / HUB.sides)
  for (const side of [-1, 1]) {
    const from = hubHalf - 0.15, to = maxX + T
    wall([round(to - from), H, T], [round(midX + side * (from + to) / 2), H / 2, round(minZ - T / 2)])
  }
  wall([T, H, round(depth + 2 * T)], [round(minX - T / 2), H / 2, round(midZ)])
  wall([T, H, round(depth + 2 * T)], [round(maxX + T / 2), H / 2, round(midZ)])
  wall([round(width + 2 * T), H, T], [round(midX), H / 2, round(maxZ + T / 2)])
  // A lit threshold in the Media Room's colour, and a low band around the room.
  parts.push({ shape: 'box', size: [HUB.doorWidth, 0.02, round(T + 0.5)], position: [HUB.center[0], 0.012, round(minZ - T / 2)], material: 'accent-media-room', collision: false })
  parts.push({ shape: 'box', size: [round(width - 1), 0.08, 0.06], position: [round(midX), 1.1, round(maxZ - 0.03)], material: 'glow', collision: false })
  return {
    parts,
    floor: { center: [round(midX), 0, round(midZ)], width: round(width + 2 * T), depth: round(depth + 2 * T) },
    sign: { position: [round(midX), MEDIA_ENTRY_POSE.position[1], -0.06], size: [3.4, 1.7] },
  }
}
