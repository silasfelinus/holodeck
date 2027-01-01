// A session-local collision world for virtual toys, not player locomotion.
import { sub, type Vec3, type World } from '../toys/world.ts'
import { createRoomModel, type RoomSurface } from './room-model.ts'

const floorOnly = createRoomModel()

export class ArToyWorld implements World {
  private room = floorOnly
  private wall?: RoomSurface
  private scale = 1
  private flipZ = false
  floor: number | undefined

  /** The local-floor collision model and only the current confirmed face. */
  plungerSurfaces() { return { room: this.room, wall: this.room.surfaces[0]?.id } }

  get hasWall() { return this.room.surfaces.length > 0 }

  track(floor: number | undefined, wall?: RoomSurface, scale = 1, flipZ = false) {
    if (floor === undefined || !Number.isFinite(floor) || !Number.isFinite(scale) || scale <= 0) {
      this.floor = this.wall = undefined
      this.room = floorOnly
      return
    }
    if (this.floor !== undefined && Math.abs(floor - this.floor) < .001 &&
      wall === this.wall && scale === this.scale && flipZ === this.flipZ) return
    this.floor = floor
    this.wall = wall
    this.scale = scale
    this.flipZ = flipZ
    // This face comes only from the current explicit tablet confirmation.
    // Preserve its finite edges and the same handedness/scale as its outline.
    this.room = floorOnly
    if (wall?.source !== 'plane' || wall.vertices.length !== 4 || Math.abs(wall.normal[1]) > .01) return
    const change = ([x,y,z]: Vec3, k: number): Vec3 => [x*k, y*k, z*k*(flipZ ? -1 : 1)]
    const center = change(wall.center, scale)
    center[1] -= floor
    this.room = createRoomModel({ planes: [{
      id: wall.id, label: 'wall', center,
      normal: change(wall.normal, 1), width: wall.width*scale, height: wall.height*scale,
      u: change(sub(wall.vertices[1]!, wall.vertices[0]!), 1),
    }] })
  }

  trace(from: Vec3, to: Vec3, radius: number) {
    const floor = this.floor
    if (floor === undefined) return null
    const local = ([x,y,z]: Vec3): Vec3 => [x, y-floor, z]
    const hit = this.room.traceContact(local(from), local(to), radius)
    if (!hit) return null
    const [x,y,z] = hit.point
    return { at: hit.at, normal: hit.normal, point: [x, floor + (hit.surfaceId === null ? Math.max(y, radius) : y), z] as Vec3 }
  }

  under() { return this.floor ?? NaN }
}
