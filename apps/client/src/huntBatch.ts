// Every copy of one mesh, drawn at once. A copy is written only when something has
// happened to it, so three hundred ducks that lie still cost nothing but their
// drawing. One that is gone gives its place to the last in the row.
import type { Matrix, Mesh } from '@babylonjs/core'

export class Batch {
  readonly mesh: Mesh
  private readonly matrices: Float32Array; private readonly paint: Float32Array; private readonly skin: Float32Array | null
  private readonly ids: number[] = []
  private readonly slots = new Map<number, number>()
  private dirty = true
  constructor(mesh: Mesh, most: number, skinned = false) {
    this.mesh = mesh; this.matrices = new Float32Array(16 * most); this.paint = new Float32Array(4 * most); this.skin = skinned ? new Float32Array(2 * most) : null
    mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false); mesh.thinInstanceSetBuffer('paint', this.paint, 4, false); if (this.skin) mesh.thinInstanceSetBuffer('skin', this.skin, 2, false)
    mesh.alwaysSelectAsActiveMesh = true; mesh.thinInstanceCount = 0; mesh.setEnabled(false)
  }
  get count() { return this.ids.length }
  put(id: number, at: Matrix, tint: readonly [number, number, number], lit: boolean, coat = 0, face = 0) {
    let slot = this.slots.get(id)
    if (slot === undefined) { slot = this.ids.length; this.ids.push(id); this.slots.set(id, slot) }
    at.copyToArray(this.matrices, slot * 16)
    const p = slot * 4; this.paint[p] = tint[0]; this.paint[p + 1] = tint[1]; this.paint[p + 2] = tint[2]; this.paint[p + 3] = lit ? 1 : 0
    if (this.skin) { this.skin[slot * 2] = coat; this.skin[slot * 2 + 1] = face }
    this.dirty = true
  }
  drop(id: number) {
    const slot = this.slots.get(id)
    if (slot === undefined) return
    const last = this.ids.length - 1, moved = this.ids[last]!
    if (slot !== last) { this.matrices.copyWithin(slot * 16, last * 16, last * 16 + 16); this.paint.copyWithin(slot * 4, last * 4, last * 4 + 4); this.skin?.copyWithin(slot * 2, last * 2, last * 2 + 2); this.ids[slot] = moved; this.slots.set(moved, slot) }
    this.ids.pop(); this.slots.delete(id); this.dirty = true
  }
  flush() {
    if (!this.dirty) return
    this.dirty = false
    const n = this.ids.length, { mesh } = this
    mesh.thinInstanceCount = n; if (mesh.isEnabled(false) !== n > 0) mesh.setEnabled(n > 0)
    if (n) { mesh.thinInstanceBufferUpdated('matrix'); mesh.thinInstanceBufferUpdated('paint'); if (this.skin) mesh.thinInstanceBufferUpdated('skin') }
  }
}
