// The water that stands in the Sluice in Slime City and in the ring on the sea floor: one
// skin with two sides, a place to each. Whoever walks in through one walks out of the other,
// still walking (`through` in packages/wasteland/rift.ts does the sum; main.ts carries them).
import { MeshBuilder } from '@babylonjs/core'
import type { Mesh, Scene, ShaderMaterial, TransformNode } from '@babylonjs/core'
import type { Tear } from '../../../packages/wasteland/rift.ts'
import { gateSkin, gateWaves } from './abyssShaders'

export class AbyssGate {
  private readonly mesh: Mesh
  private readonly paint: ShaderMaterial
  private readonly tear: Tear
  private touch = 0
  /** `side` 0 stands in the street and shows the sea; 1 stands in the sea and shows the street. */
  constructor(scene: Scene, side: 0 | 1, tear: Tear, parent: TransformNode) {
    this.tear = tear; this.paint = gateSkin(scene, side, tear.yaw)
    this.mesh = MeshBuilder.CreateDisc('abyss-gate-' + side, { radius: 2.52, tessellation: 48 }, scene)
    this.mesh.material = this.paint; this.mesh.parent = parent; this.mesh.position.set(...tear.at); this.mesh.rotation.y = tear.yaw + Math.PI; this.mesh.isPickable = false; this.mesh.metadata = { seenFrom: 200 }
    this.paint.setTexture('waves', gateWaves(scene))
  }
  /** `feet`: where somebody is, in the same metres as the gate. It stirs as they come up to it. */
  update(seconds: number, feet: readonly number[] | null) {
    const near = feet ? Math.max(0, 1 - Math.hypot(feet[0]! - this.tear.at[0], feet[2]! - this.tear.at[2]) / 3.2) : 0
    this.touch += (near - this.touch) * 0.08
    this.paint.setFloat('time', seconds % 3600); this.paint.setFloat('touch', this.touch)
  }
  dispose() { this.mesh.dispose(); this.paint.dispose() }
}
