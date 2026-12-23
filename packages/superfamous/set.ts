// Reads the city that Blender built (tools/superfamous-city/): one plain GLB,
// a mesh for each square, with its baked light already in its colours.

import type { CityPlan } from './plan.ts'

export type Square = { name: string; positions: Float32Array; colors: Uint8Array; lights: Uint8Array; faces: Float32Array; rims: Float32Array; indices: Uint32Array }
/** What a street light picture's numbers mean: light is (value times this) squared. */
export const STREET_LIGHT = { metres: 300, scale: 1.6 }

type Accessor = { bufferView: number; componentType: number; count: number; type: string }
/** A short mark of where everything stands, so that a set built from another plan is not used: its walls would not be where the visitor bumps into them. */
export function planMark(plan: CityPlan): string {
  let mark = 0x811c9dc5
  const text = JSON.stringify([plan.parts, plan.sculpts], (_, v: unknown) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)
  for (let i = 0; i < text.length; i++) mark = Math.imul(mark ^ text.charCodeAt(i), 0x01000193)
  return (mark >>> 0).toString(16).padStart(8, '0')
}
/** Every square in the file, or null when it is not such a file, or not of this plan. */
export function readSquares(file: ArrayBuffer, mark?: string): Square[] | null {
  try {
    const head = new DataView(file), long = head.getUint32(12, true), body = 20 + long + 8
    if (head.getUint32(0, true) !== 0x46546c67 || head.getUint32(16, true) !== 0x4e4f534a) return null
    const book = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, long))) as {
      asset?: { extras?: { plan?: string } }
      accessors: Accessor[]; bufferViews: { byteOffset?: number; byteLength: number }[]
      meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[]
    }
    if (mark && book.asset?.extras?.plan !== mark) return null
    const read = (index: number, kind: number, width: number) => {
      const a = book.accessors[index]!, view = book.bufferViews[a.bufferView]!, at = body + (view.byteOffset ?? 0), count = a.count * width
      if (a.componentType !== kind) throw Error('Another kind of number')
      return kind === 5121 ? new Uint8Array(file, at, count) : kind === 5125 ? new Uint32Array(file, at, count) : new Float32Array(file, at, count)
    }
    return book.meshes.map(({ name, primitives: [mesh] }) => {
      const positions = read(mesh!.attributes.POSITION!, 5126, 3) as Float32Array, colors = read(mesh!.attributes.COLOR_0!, 5121, 4) as Uint8Array, lights = read(mesh!.attributes.COLOR_1!, 5121, 4) as Uint8Array
      const on = read(mesh!.attributes.TEXCOORD_0!, 5126, 2), kind = read(mesh!.attributes.TEXCOORD_1!, 5126, 2), rims = read(mesh!.attributes.TEXCOORD_2!, 5126, 2) as Float32Array, indices = read(mesh!.indices, 5125, 1) as Uint32Array
      const points = positions.length / 3, faces = new Float32Array(points * 4)
      for (let i = 0; i < points; i++) { faces[i * 4] = on[i * 2]!; faces[i * 4 + 1] = on[i * 2 + 1]!; faces[i * 4 + 2] = kind[i * 2]!; faces[i * 4 + 3] = kind[i * 2 + 1]! }
      if (!indices.every(i => i < points)) throw Error('A corner that is not there')
      return { name, positions, colors, lights, faces, rims, indices }
    })
  } catch { return null }
}
