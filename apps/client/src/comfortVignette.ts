// Closes the corners of a headset's view while the visitor flies, and opens them
// again when they hang still: the usual kindness to a stomach that sees motion it
// does not feel. One ring in front of the eyes; nothing at all while standing.
import { Mesh, VertexData } from '@babylonjs/core'
import type { Node, Scene, ShaderMaterial } from '@babylonjs/core'
import { edgeMaterial } from './cityShaders'

export class ComfortVignette {
  private readonly mesh: Mesh
  private readonly material: ShaderMaterial
  private level = 0
  enabled = true
  constructor(scene: Scene) {
    const around = 40, data = new VertexData(), positions: number[] = [], indices: number[] = []
    for (let i = 0; i <= around; i++) for (const r of [0.7, 4]) positions.push(Math.sin(i / around * Math.PI * 2) * r, Math.cos(i / around * Math.PI * 2) * r, 0)
    for (let i = 0; i < around; i++) indices.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2)
    data.positions = positions; data.indices = indices
    this.mesh = new Mesh('comfort-vignette', scene)
    data.applyToMesh(this.mesh)
    this.material = edgeMaterial(scene)
    this.mesh.material = this.material
    this.mesh.isPickable = false; this.mesh.alwaysSelectAsActiveMesh = true
    this.mesh.renderingGroupId = 3
    this.mesh.position.z = 1
    this.mesh.setEnabled(false)
  }
  /** `want` is how far to close, 0 to 1; `head` is the camera it rides on. */
  update(head: Node | null, want: number, seconds: number) {
    const target = this.enabled && head ? want : 0
    this.level += (target - this.level) * (1 - Math.exp(-seconds / (target > this.level ? 0.12 : 0.3)))
    const on = this.level > 0.02
    if (this.mesh.isEnabled(false) !== on) this.mesh.setEnabled(on)
    if (!on) return
    if (this.mesh.parent !== head) this.mesh.parent = head
    this.material.setFloat('close', this.level)
  }
  dispose() { this.mesh.dispose(false, true) }
}
