// The rooms as something a ball can bounce off: whatever stops somebody who walks there,
// and the floor. Boxes that stand square are asked as boxes; anything else as it is built.
import { Ray, Vector3, VertexBuffer } from '@babylonjs/core'
import type { AbstractMesh, Scene } from '@babylonjs/core'
import type { Struck, Vec3, World } from '../../../packages/toys/world.ts'

type Wall = { mesh: AbstractMesh; low: Vector3; high: Vector3; square: boolean }
/** Metres round the visitor that are looked at, and how often, in seconds. */
const NEAR = 40, AGAIN = 1.5

export class MeshWorld implements World {
  private walls: Wall[] = []
  private until = 0
  private readonly ray = new Ray(Vector3.Zero(), Vector3.Forward(), 1)
  floor = 0
  constructor(private readonly scene: Scene, private readonly isFloor: (mesh: AbstractMesh) => boolean) {}
  /** What stands round here now. `floor` is where their feet are, for where there is nothing else to fall on. */
  look(eyes: Vector3, floor: number, now: number) {
    this.floor = floor
    if (now < this.until) return
    this.until = now + AGAIN
    this.walls = []
    for (const mesh of this.scene.meshes) {
      if (!mesh.checkCollisions || !mesh.isEnabled() || !mesh.getTotalVertices()) continue
      const { minimumWorld: low, maximumWorld: high } = mesh.getBoundingInfo().boundingBox
      if (low.x > eyes.x + NEAR || high.x < eyes.x - NEAR || low.z > eyes.z + NEAR || high.z < eyes.z - NEAR) continue
      // A flat floor is the plane below; one with a shape of its own is a wall like any other.
      if (this.isFloor(mesh) && high.y - low.y < 0.02) continue
      this.walls.push({ mesh, low, high, square: this.isSquare(mesh) })
    }
  }
  again() { this.until = 0 }
  private isSquare(mesh: AbstractMesh) {
    if (mesh.getTotalIndices() !== 36 || mesh.getTotalVertices() !== 24) return false
    const m = mesh.computeWorldMatrix(true).m, flat = (a: number, b: number, c: number) => Number(Math.abs(a) > 1e-4) + Number(Math.abs(b) > 1e-4) + Number(Math.abs(c) > 1e-4) === 1
    return flat(m[0]!, m[1]!, m[2]!) && flat(m[4]!, m[5]!, m[6]!) && flat(m[8]!, m[9]!, m[10]!) && !!mesh.getVertexBuffer(VertexBuffer.PositionKind)
  }
  trace(from: Vec3, to: Vec3, radius: number): Struck | null {
    const way: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], length = Math.hypot(...way)
    if (length < 1e-7) return null
    let at = Infinity, normal: Vec3 = [0, 1, 0]
    const ground = this.floor + radius
    if (way[1] < 0 && to[1] < ground) at = Math.max(0, (ground - from[1]) / way[1])
    const min = [0, 1, 2].map(i => Math.min(from[i]!, to[i]!) - radius), max = [0, 1, 2].map(i => Math.max(from[i]!, to[i]!) + radius)
    for (const { mesh, low, high, square } of this.walls) {
      if (low.x > max[0]! || high.x < min[0]! || low.y > max[1]! || high.y < min[1]! || low.z > max[2]! || high.z < min[2]!) continue
      if (square) {
        const lows = [low.x, low.y, low.z], highs = [high.x, high.y, high.z]
        let enter = -Infinity, leave = Infinity, axis = 0
        for (let i = 0; i < 3 && enter <= leave; i++) {
          const a = lows[i]! - radius, b = highs[i]! + radius, w = way[i]!
          if (Math.abs(w) < 1e-9) { if (from[i]! < a || from[i]! > b) leave = -Infinity; continue }
          const t0 = ((w > 0 ? a : b) - from[i]!) / w, t1 = ((w > 0 ? b : a) - from[i]!) / w
          if (t0 > enter) { enter = t0; axis = i }
          leave = Math.min(leave, t1)
        }
        if (enter >= 0 && enter <= leave && enter < at && enter <= 1) { at = enter; normal = [0, 0, 0]; normal[axis] = way[axis]! > 0 ? -1 : 1 }
        continue
      }
      const { ray } = this
      ray.origin.copyFromFloats(...from); ray.direction.copyFromFloats(way[0] / length, way[1] / length, way[2] / length); ray.length = length + radius
      const hit = ray.intersectsMesh(mesh), n = hit.hit ? hit.getNormal(true, false) : null
      if (!hit.hit || !n) continue
      let into = -(n.x * ray.direction.x + n.y * ray.direction.y + n.z * ray.direction.z)
      if (into < 0) { n.scaleInPlace(-1); into = -into }
      const t = Math.max(0, hit.distance - radius / Math.max(0.2, into)) / length
      if (into > 1e-3 && t <= 1 && t < at) { at = t; normal = [n.x, n.y, n.z] }
    }
    return at <= 1 ? { at, normal, point: [from[0] + way[0] * at, from[1] + way[1] * at, from[2] + way[2] * at] } : null
  }
  under(x: number, z: number, y: number): number {
    let top = this.floor
    for (const { low, high, square } of this.walls) if (square && x > low.x && x < high.x && z > low.z && z < high.z && high.y <= y + 0.02 && high.y > top) top = high.y
    return top
  }
}
