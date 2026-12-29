// The bones of whoever dances on this beach. Each is one mesh, and every point of it hangs on one
// bone, or somewhere between two that follow each other: that is enough for a tentacle, a hula
// skirt or a neck six metres long. The poses are worked out here, in plain numbers, and the
// graphics chip bends the mesh (sunsetShaders.ts).
import type { Vec3 } from './plan.ts'

/** The most bones one of them can have. */
export const BONES = 40
export type Bone = { /** Which one it hangs on: always one before it, or -1. */ on: number; /** Where it turns, at rest, in the body's own metres. */ at: Vec3 }
/** What one bone does now: turned about x, then z, then y; moved; and stretched. */
export type Bend = { x?: number; y?: number; z?: number; by?: Vec3; size?: number | Vec3 }

export class Rig {
  readonly bones: readonly Bone[]
  /** Twelve numbers for each: three rows, each with a place to add at its end. */
  readonly out = new Float32Array(BONES * 12)
  private readonly bends: Bend[]
  constructor(bones: readonly Bone[]) {
    if (bones.length > BONES) throw new Error('A body here has at most ' + BONES + ' bones, not ' + bones.length)
    bones.forEach((b, i) => { if (b.on >= i) throw new Error('Bone ' + i + ' hangs on one that comes after it') })
    this.bones = bones; this.bends = bones.map(() => ({}))
    for (let i = 0; i < BONES; i++) this.out.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], i * 12)
  }
  bend(bone: number, bend: Bend) { this.bends[bone] = bend }
  /** Add a bounded puppeteer's controls to this frame's ambient dance. */
  nudge(bone: number, bend: Bend) {
    const own = this.bends[bone]
    if (!own) return
    const before = own.by ?? [0, 0, 0], by = bend.by ?? [0, 0, 0]
    this.bends[bone] = { ...own, x: (own.x ?? 0) + (bend.x ?? 0), y: (own.y ?? 0) + (bend.y ?? 0), z: (own.z ?? 0) + (bend.z ?? 0),
      by: [before[0] + by[0], before[1] + by[1], before[2] + by[2]] }
  }
  /** Works out where every bone is, from the first on. */
  pose(): Float32Array {
    const { bones, bends, out } = this
    for (let i = 0; i < bones.length; i++) {
      const { on, at } = bones[i]!, { x = 0, y = 0, z = 0, by, size = 1 } = bends[i]!, [u, v, w] = typeof size === 'number' ? [size, size, size] : size
      const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z)
      // Y * Z * X, each column then stretched.
      const m00 = cy * cz * u, m01 = (-cy * sz * cx + sy * sx) * v, m02 = (cy * sz * sx + sy * cx) * w, m10 = sz * u, m11 = cz * cx * v, m12 = -cz * sx * w, m20 = -sy * cz * u, m21 = (sy * sz * cx + cy * sx) * v, m22 = (-sy * sz * sx + cy * cx) * w
      const tx = at[0] + (by?.[0] ?? 0) - (m00 * at[0] + m01 * at[1] + m02 * at[2]), ty = at[1] + (by?.[1] ?? 0) - (m10 * at[0] + m11 * at[1] + m12 * at[2]), tz = at[2] + (by?.[2] ?? 0) - (m20 * at[0] + m21 * at[1] + m22 * at[2]), o = i * 12
      if (on < 0) { out[o] = m00; out[o + 1] = m01; out[o + 2] = m02; out[o + 3] = tx; out[o + 4] = m10; out[o + 5] = m11; out[o + 6] = m12; out[o + 7] = ty; out[o + 8] = m20; out[o + 9] = m21; out[o + 10] = m22; out[o + 11] = tz; continue }
      const p = on * 12
      for (let r = 0; r < 3; r++) { const a = out[p + r * 4]!, b = out[p + r * 4 + 1]!, c = out[p + r * 4 + 2]!, d = out[p + r * 4 + 3]!; out[o + r * 4] = a * m00 + b * m10 + c * m20; out[o + r * 4 + 1] = a * m01 + b * m11 + c * m21; out[o + r * 4 + 2] = a * m02 + b * m12 + c * m22; out[o + r * 4 + 3] = a * tx + b * ty + c * tz + d }
    }
    return out
  }
  /** Where a place on a bone is now. */
  where(bone: number, [x, y, z]: Vec3): Vec3 { const o = bone * 12, m = this.out; return [m[o]! * x + m[o + 1]! * y + m[o + 2]! * z + m[o + 3]!, m[o + 4]! * x + m[o + 5]! * y + m[o + 6]! * z + m[o + 7]!, m[o + 8]! * x + m[o + 9]! * y + m[o + 10]! * z + m[o + 11]!] }
}
/** Bones in a row, each on the last: the first hangs on `on`. Gives back the number of the first. */
export function chain(bones: Bone[], on: number, path: readonly Vec3[]): number { const first = bones.length; path.forEach((at, i) => bones.push({ on: i ? first + i - 1 : on, at })); return first }
