// Map the existing 3 m stunt stage onto an explicitly confirmed, finite
// tabletop (or other horizontal surface). The layout stays stage-local:
// no device poses or room coordinates enter saved/exported levels.
import type { Vec3 } from '../toys/world.ts'
import type { RoomModel } from './room-model.ts'
import { isMachine, machineOf } from './machine-piece.ts'
import { parseLevel, PIECES } from './stunt-layout.ts'
import type { Level, Piece } from './stunt-layout.ts'

const EDGE_MARGIN = .03
const STAGE_WIDTH = 3
const MIN_SCALE = .15
const MAX_SCALE = 1
const HIT_TOLERANCE = .025
const finite = (p: Vec3) => p.length === 3 && p.every(Number.isFinite)
const heading = (a: Vec3, b: Vec3): Vec3 => {
  const dx = b[0] - a[0], dz = b[2] - a[2]
  const length = Math.hypot(dx, dz)
  return [dx / length, 0, dz / length]
}

export type TabletopStage = Readonly<{
  surfaceId: string
  origin: Vec3
  scale: number
  yaw: number
  toWorld: (point: Vec3) => Vec3
  toLocal: (point: Vec3) => Vec3
  projectPiece: (piece: Piece) => { position: Vec3; yaw: number; size: Vec3 }
}>

export function bindTabletopStage(room: RoomModel, confirmedSurfaceId: string): TabletopStage | null {
  const matches = room.surfaces.filter(surface => surface.id === confirmedSurfaceId)
  const support = matches[0]
  if (matches.length !== 1 || !support || support.source === 'scan' || support.vertices.length !== 4 ||
      support.normal[1] < .999999 || !support.vertices.every(finite)) return null
  // Deliberately refuse sloping surfaces rather than rendering a level that
  // only touches its support at the centre.
  if (support.vertices.some(p => Math.abs(p[1] - support.center[1]) > .001)) return null
  const [a, b, , d] = support.vertices
  if (!a || !b || !d) return null
  const width = Math.hypot(b[0] - a[0], b[2] - a[2])
  const depth = Math.hypot(d[0] - a[0], d[2] - a[2])
  const scale = Math.min(MAX_SCALE, (Math.min(width, depth) - 2 * EDGE_MARGIN) / STAGE_WIDTH)
  if (!Number.isFinite(scale) || scale < MIN_SCALE) return null

  const origin: Vec3 = [...support.center]
  const [rx, , rz] = heading(a, b)
  const yaw = Math.atan2(-rz, rx)
  const toWorld = ([x, y, z]: Vec3): Vec3 => [
    origin[0] + scale * (rx * x - rz * z),
    origin[1] + scale * y,
    origin[2] + scale * (rz * x + rx * z),
  ]
  const toLocal = ([x, y, z]: Vec3): Vec3 => [
    ((x - origin[0]) * rx + (z - origin[2]) * rz) / scale,
    (y - origin[1]) / scale,
    (-(x - origin[0]) * rz + (z - origin[2]) * rx) / scale,
  ]
  return {
    surfaceId: support.id, origin: [...origin], scale, yaw, toWorld, toLocal,
    projectPiece: piece => {
      const { kind, set } = piece
      const [x, y, z] = isMachine(kind) ? machineOf({ kind, set }).size : PIECES[kind].size
      return { position: toWorld([piece.x, piece.y, piece.z]), yaw: yaw + piece.turn * Math.PI / 2,
        size: [x * scale, y * scale, z * scale] }
    },
  }
}

// Only accept a hit identified as the confirmed surface, close to its plane.
// parseLevel also checks rotated footprints, capacity and duplicate IDs.
export function placeTabletopPiece(level: Level, stage: TabletopStage, hit: { surfaceId: string; position: Vec3 },
  piece: Pick<Piece, 'id' | 'kind' | 'turn'>,
): Level | null {
  if (hit.surfaceId !== stage.surfaceId || !finite(hit.position) ||
      Math.abs(hit.position[1] - stage.origin[1]) > HIT_TOLERANCE) return null
  const [x, , z] = stage.toLocal(hit.position)
  try {
    return parseLevel({ ...level, pieces: [...level.pieces, { ...piece, x, y: 0, z }] })
  } catch {
    return null
  }
}
