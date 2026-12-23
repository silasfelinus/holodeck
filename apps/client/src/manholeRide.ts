// The ladder between the city's alley and Slime City: walking onto it is a slow
// ride down or up, the same for a headset and the page. What it looks like and
// how it goes are packages/superfamous/manhole.ts.
import { Mesh, StandardMaterial, Color3, Vector3, VertexData } from '@babylonjs/core'
import type { Scene, TransformNode } from '@babylonjs/core'
import { Climb, MANHOLE, Rim, shaftShape } from '../../../packages/superfamous/manhole.ts'
import type { Side } from '../../../packages/superfamous/manhole.ts'
import { cityPoint, slimeCityPoint } from './spaceLayout'

type Vec3 = [number, number, number]
/** The shaft as one mesh, its street end at the node's own height. */
export function shaftMesh(scene: Scene, where: Side, parent: TransformNode, at: Vec3, yaw: number) {
  const mesh = new Mesh('manhole-' + where, scene), data = new VertexData(), { positions, colors, indices } = shaftShape(where)
  data.positions = positions; data.colors = colors; data.indices = indices; data.applyToMesh(mesh)
  const paint = new StandardMaterial('manhole-' + where, scene)
  paint.disableLighting = true; paint.emissiveColor = Color3.White(); paint.specularColor = Color3.Black(); paint.backFaceCulling = false; paint.fogEnabled = false
  mesh.material = paint; mesh.parent = parent; mesh.position.set(...at); mesh.rotation.y = yaw; mesh.isPickable = false; mesh.metadata = { seenFrom: 45 }
  return mesh
}

export class ManholeRide {
  private climb: Climb | null = null
  private readonly middle: Record<Side, Vec3> = { city: cityPoint([MANHOLE.city[0], 0, MANHOLE.city[1]]), room: slimeCityPoint([MANHOLE.room[0], 0, MANHOLE.room[1]]) }
  private readonly rims: Record<Side, Rim>
  private last: Vec3 = [0, 0, 0]
  constructor() {
    const { rungs, radius, room } = MANHOLE, foot = slimeCityPoint([room[0] + Math.sin(rungs) * (radius - 0.12), 0, room[1] + Math.cos(rungs) * (radius - 0.12)])
    this.rims = { city: new Rim([this.middle.city[0], this.middle.city[2]], MANHOLE.radius), room: new Rim([foot[0], foot[2]], 0.42) }
  }
  get riding() { return !!this.climb }
  /**
   * One frame: moves `eyes`, which are `tall` above their floor. On the page they
   * are put where the ladder has them; a headset is moved by as much, so its
   * wearer can still lean and look. Says whether they were just carried across.
   */
  update(eyes: Vector3, tall: number, where: Side | null, seconds: number, fixed: boolean): boolean {
    if (!this.climb) {
      if (!where) { this.rims.city.leave(); this.rims.room.leave(); return false }
      this.rims[where === 'city' ? 'room' : 'city'].leave()
      if (eyes.y - tall > 0.45 || !this.rims[where].step(eyes.x, eyes.z)) return false
      const [x, , z] = this.middle[where]
      this.climb = new Climb(where === 'city' ? 'down' : 'up', [eyes.x - x, 0, eyes.z - z], tall)
      this.last = [eyes.x, 0, eyes.z]
    }
    const { side, feet, crossed } = this.climb.next(seconds), [x, y, z] = this.middle[side], now: Vec3 = [x + feet[0], y + feet[1], z + feet[2]]
    if (fixed) eyes.set(now[0], now[1] + tall, now[2])
    else { eyes.x += now[0] - this.last[0]; eyes.y += now[1] - this.last[1]; eyes.z += now[2] - this.last[2] }
    this.last = now
    if (this.climb.over) { this.climb = null; if (!fixed) eyes.y = y + tall }
    return crossed
  }
}
