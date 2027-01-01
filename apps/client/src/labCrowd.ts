// Many of one mesh, in one call, and where each of them stands.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import type { Mesh } from '@babylonjs/core'
import type { Turn } from '../../../packages/alchemy-lab/globes.ts'
import type { Vec3 } from '../../../packages/alchemy-lab/plan.ts'

/** Many of one mesh, written anew whenever something about them has changed. */
export class Crowd {
  readonly mesh: Mesh; private readonly matrices: Float32Array; private readonly rows: { name: string; data: Float32Array }[]; private n = 0
  constructor(mesh: Mesh, most: number, names: readonly string[]) {
    this.mesh = mesh; this.matrices = new Float32Array(16 * most); this.rows = names.map(name => ({ name, data: new Float32Array(4 * most) }))
    mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false); for (const r of this.rows) { mesh.thinInstanceRegisterAttribute(r.name, 4); mesh.thinInstanceSetBuffer(r.name, r.data, 4, false) } mesh.thinInstanceCount = 0; mesh.setEnabled(false)
  }
  get most() { return this.matrices.length / 16 }
  get count() { return this.n }
  begin() { this.n = 0 }
  add(matrix: ArrayLike<number>, from: number, ...rows: ArrayLike<number>[]) { const { n } = this; if (n >= this.most) return; for (let i = 0; i < 16; i++) this.matrices[n * 16 + i] = matrix[from + i]!; rows.forEach((row, r) => { const { data } = this.rows[r]!; for (let i = 0; i < 4; i++) data[n * 4 + i] = row[i]! }); this.n++ }
  end() { const { n, mesh } = this; mesh.thinInstanceCount = n; if (mesh.isEnabled(false) !== n > 0) mesh.setEnabled(n > 0); if (n) { mesh.thinInstanceBufferUpdated('matrix'); for (const r of this.rows) mesh.thinInstanceBufferUpdated(r.name) } }
}

const M = new Matrix(), S = new Vector3(), Q = new Quaternion(), P = new Vector3()
/** Where the last one was put, for whoever does not keep it. */
export const OUT = new Float32Array(16)
export function placed(at: Vec3, turn: Turn, size: number | Vec3, into: Float32Array = OUT): Float32Array { if (typeof size === 'number') S.set(size, size, size); else S.set(...size); Q.set(...turn); P.set(...at); Matrix.ComposeToRef(S, Q, P, M); M.copyToArray(into); return into }
