// A session-local collision world for virtual toys, not player locomotion.
import { add, dot, sub, unit, type Struck, type Vec3, type World } from '../toys/world.ts'
import { VIRTUAL_WALL_TAG } from './virtual-toy-room.ts'
import { createRoomModel, type RoomPlane, type RoomScan, type RoomSurface } from './room-model.ts'

const floorOnly = createRoomModel()
const upright = (s: RoomSurface) => Math.abs(s.normal[1]) < .05

/** The tracked floor, and whatever of the room somebody has said yes to (toy-room.ts). */
export class ArToyWorld implements World {
  private room = floorOnly
  private faces?: readonly RoomSurface[]
  private fallback?: readonly RoomPlane[]
  private scan?: RoomScan
  private readonly virtualIds=new Set<string>()
  private scale = 1
  private flipZ = false
  floor: number | undefined
  /** Goes up whenever there is another room to lie on, or none. */
  changes = 0

  /** The local-floor collision model and the walls in it. */
  plungerSurfaces() { return { room: this.room, walls: this.room.surfaces.filter(s=>upright(s)&&!this.virtualIds.has(s.id)).map(s => s.id), virtual: [...this.virtualIds] } }
  get virtualWalls(){return this.virtualIds.size}

  get hasWall() { return this.room.surfaces.some(upright) }
  /** How much of the room counts, and a name for this state of it. */
  get known() { return this.room.surfaces.length }
  get state(): object { return this.room }

  /** Each frame. `faces` has to be the same array while nothing about them changes. */
  track(floor: number | undefined, faces?: RoomSurface | readonly RoomSurface[], scale = 1, flipZ = false, fallback?:readonly RoomPlane[], scan?: RoomScan) {
    if (floor === undefined || !Number.isFinite(floor) || !Number.isFinite(scale) || scale <= 0) {
      if (this.room !== floorOnly) this.changes++
      this.floor = this.faces = this.fallback = this.scan = undefined
      this.virtualIds.clear()
      this.room = floorOnly
      return
    }
    const given = faces === undefined ? undefined : 'id' in faces ? this.faces?.[0] === faces && this.faces.length === 1 ? this.faces : [faces] : faces
    const same = given === this.faces && scale === this.scale && flipZ === this.flipZ && fallback === this.fallback && scan === this.scan
    // With more than a floor, a millimetre of drift is not worth another room.
    if (this.floor !== undefined && same && Math.abs(floor - this.floor) < (given?.length ? .008 : .001)) return
    if (fallback?.length || given?.length || scan?.indices.length || this.room !== floorOnly) this.changes++
    this.floor = floor
    this.faces = given; this.fallback=fallback; this.scan=scan; this.virtualIds.clear()
    this.scale = scale
    this.flipZ = flipZ
    this.room = floorOnly
    // These faces come only from the current explicit yes on the tablet.
    // Preserve their finite edges and the same handedness/scale as their outline.
    const change = ([x,y,z]: Vec3, k: number): Vec3 => [x*k, y*k, z*k*(flipZ ? -1 : 1)]
    const planes = (given ?? []).filter(s => s.source === 'plane' && s.vertices.length === 4).map(s => {
      const center = change(s.center, scale)
      center[1] -= floor
      return { id: s.id, label: s.label === 'unclassified' && upright(s) ? 'wall' : s.label, center, normal: change(s.normal, 1),
        width: s.width*scale, height: s.height*scale, u: change(sub(s.vertices[1]!, s.vertices[0]!), 1) }
    })
    const localScan = scan ? { indices: scan.indices, vertices: scan.vertices.map(p=>{const v=change(p,scale);v[1]-=floor;return v}) } : undefined
    const located = planes.length || localScan ? createRoomModel({planes, scan:localScan}) : floorOnly
    const manual=located.surfaces.some(upright)?[]:(fallback??[]).filter(p=>p.tags?.includes(VIRTUAL_WALL_TAG)).slice(0,4).map(p=>({...p,center:[p.center[0],p.center[1]-floor,p.center[2]] as Vec3}))
    this.room = manual.length ? createRoomModel({planes:[...planes,...manual], scan:localScan}) : located
    for(const face of this.room.surfaces)if(face.tags.includes(VIRTUAL_WALL_TAG))this.virtualIds.add(face.id)
  }

  trace(from: Vec3, to: Vec3, radius: number): Struck | null {
    const floor = this.floor
    if (floor === undefined) return null
    const local = ([x,y,z]: Vec3): Vec3 => [x, y-floor, z]
    const hit = this.room.traceContact(local(from), local(to), radius)
    if (!hit) return null
    const [x,y,z] = hit.point, ground = hit.surfaceId === null
    return { at: hit.at, normal: hit.normal, point: [x, floor + (ground ? Math.max(y, radius) : y), z], ...(ground || this.virtualIds.has(hit.surfaceId!) ? {} : { real: true as const }) }
  }

  /** A small projected cartoon mark. Reject the whole motif at the edge, rather than spill past it. */
  markLines(at: Vec3, normal: Vec3): Vec3[][] | undefined {
    if (!at.every(Number.isFinite) || !normal.every(Number.isFinite)) return
    for (const face of this.room.surfaces) { if(this.virtualIds.has(face.id)||face.source==='scan')continue; const lines = this.markOn(face, at, normal); if (lines) return lines }
  }
  private markOn(wall: RoomSurface, at: Vec3, normal: Vec3): Vec3[][] | undefined {
    const center = add(wall.center, [0,1,0], this.floor!)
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

  /** The highest thing to stand on: a table of theirs, or the floor. */
  under(x: number, z: number, y: number) { return this.floor === undefined ? NaN : this.floor + this.room.under(x, z, y - this.floor) }
}
