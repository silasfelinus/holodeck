// A session-local collision world for virtual toys, not player locomotion.
import { add, dot, sub, unit, type Vec3, type World } from '../toys/world.ts'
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

  /** A small projected cartoon mark. Reject the whole motif at the edge, rather than spill past it. */
  markLines(at: Vec3, normal: Vec3): Vec3[][] | undefined {
    const wall = this.room.surfaces[0], floor = this.floor
    if (!wall || floor === undefined || !at.every(Number.isFinite) || !normal.every(Number.isFinite)) return
    const center = add(wall.center, [0,1,0], floor)
    const relative = sub(at, center), depth = dot(relative, wall.normal)
    const side = dot(normal, wall.normal)
    // A direct toy impact must be on the wall's face, not the floor, side, or swept edge.
    if (Math.abs(side) < .99 || Math.abs(depth) > .014) return
    const u = unit(sub(wall.vertices[1]!, wall.vertices[0]!))
    const v = unit(sub(wall.vertices[3]!, wall.vertices[0]!))
    const r = .095 * this.scale
    if (Math.abs(dot(relative, u)) + r > wall.width / 2 ||
      Math.abs(dot(relative, v)) + r > wall.height / 2) return
    const base = add(at, wall.normal, -depth + Math.sign(side) * .003 * this.scale)
    const shape = [
      [[-.93,.51],[-.34,.24],[-.12,-.09],[.28,.08],[.78,-.69]],
      [[-.34,.24],[-.45,.72],[-.33,.98]],
      [[-.12,-.09],[-.26,-.60],[-.60,-.77]],
      [[.28,.08],[.61,.29],[.95,.19]],
      [[.31,.60],[.45,.73]],
    ]
    return shape.map(path => path.map(([x,y]) => add(add(base, u, x!*r), v, y!*r)))
  }

  under() { return this.floor ?? NaN }
}
