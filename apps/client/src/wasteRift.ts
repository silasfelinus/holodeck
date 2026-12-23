// The tear between the city's laboratory and the desert, one side of it: a card that
// stands up, burning at its edges, with the other place behind it, and what it spits.
import { Mesh, MeshBuilder, Texture, DynamicTexture, TransformNode } from '@babylonjs/core'
import type { InstancedMesh, Scene, ShaderMaterial } from '@babylonjs/core'
import type { Tear } from '../../../packages/wasteland/rift.ts'
import { castThing } from '../../../packages/wasteland/cast.ts'
import type { Cast } from '../../../packages/wasteland/cast.ts'
import { wasteRift } from './wasteMaterials'

const SPARKS = 14
export class WasteRift {
  readonly root: TransformNode
  readonly material: ShaderMaterial
  private readonly card: Mesh
  private readonly sparks: (Mesh | InstancedMesh)[] = []
  private view: DynamicTexture | null = null
  private seconds = 0
  /** `other` is the far side, for how the two lie to one another. `mesh` makes a mesh of a cast in the look of the place it stands in. */
  constructor(private readonly scene: Scene, name: 'lab' | 'waste', private readonly tear: Tear, other: Tear, parent: TransformNode, mesh: (cast: Cast, name: string) => Mesh) {
    this.root = new TransformNode('rift-' + name, scene)
    this.root.parent = parent; this.root.position.set(...tear.at)
    this.material = wasteRift(scene, name, name === 'lab' ? 1 : 0, other.yaw - tear.yaw - Math.PI)
    this.material.backFaceCulling = false
    // Each eye looks through it from where it is, or the far place would be only a picture on a card.
    this.material.onBindObservable.add(() => { const eye = scene.activeCamera?.globalPosition; if (eye) this.material.getEffect()?.setVector3('eye', eye) })
    const { half: [w, h], yaw } = tear
    this.card = MeshBuilder.CreatePlane('rift-card-' + name, { width: w * 2.5, height: h * 2.5 }, scene)
    this.card.rotation.y = yaw + Math.PI; this.card.parent = this.root; this.card.material = this.material; this.card.isPickable = false; this.card.metadata = { seenFrom: 200 }
    const first = mesh(castThing('rift-spark', [{ shape: 'box', at: [0, -0.5, 0], size: [1, 1, 1], color: name === 'lab' ? '#ffb14a' : '#c8ff4a', look: 'glow' }]), 'rift-spark-' + name)
    for (let i = 0; i < SPARKS; i++) { const one = i ? first.createInstance('rift-spark-' + i) : first; one.parent = this.root; one.isPickable = false; one.metadata = { seenFrom: 60 }; this.sparks.push(one) }
  }
  look(picture: ImageBitmap | null) {
    if (!picture || this.view) return
    const view = this.view = new DynamicTexture(this.card.name + '-view', { width: picture.width, height: picture.height }, this.scene, false)
    view.getContext().drawImage(picture, 0, 0); view.update(true); view.wrapU = Texture.WRAP_ADDRESSMODE; view.wrapV = Texture.CLAMP_ADDRESSMODE
    this.material.setTexture('farSide', view); this.material.setFloat('seen', 1)
  }
  update(dt: number) {
    const t = this.seconds += dt, { half: [w, h], yaw } = this.tear, s = Math.sin(yaw), c = Math.cos(yaw)
    this.material.setFloat('now', t % 1000)
    this.sparks.forEach((one, i) => {
      // Thrown out of the edge, in long low curves, over and over.
      const life = (t * (0.5 + i % 5 * 0.09) + i * 0.37) % 1, turn = i * 2.4 + Math.floor(t * (0.5 + i % 5 * 0.09) + i * 0.37) * 1.7, out = life * (0.9 + i % 3 * 0.5), side = Math.cos(turn) * w * (1 + life * 0.35), up = Math.sin(turn) * h * (1 + life * 0.2) + life * 0.7 - life * life * 2.6
      one.position.set(s * out + c * side, Math.max(-this.tear.at[1] + 0.03, up), c * out - s * side)
      one.scaling.set(0.03, 0.03, 0.16 * (1 - life)); one.rotation.set(life * 5 + i, turn, 0)
    })
  }
  dispose() { this.view?.dispose(); this.material.dispose(); this.root.dispose() }
}
