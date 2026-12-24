// The six pieces as they were made for this world (Kind Robots, public/holodeck/sets/
// abyssal-symphony): plain meshes in named parts, one picture to a file. This reads just
// that much of a .glb, and turns it round for Babylon: what was on somebody's left as they
// faced it still is. Anything else, and the piece stays as it is built in code.
import type { Vec3 } from './plan.ts'

export type ModelPart = { /** What it turns about. */ at: Vec3; positions: Float32Array; normals: Float32Array; uvs: Float32Array; indices: Uint32Array }
export type Model = { parts: ReadonlyMap<string, ModelPart>; /** Named places without a mesh. */ points: ReadonlyMap<string, Vec3>; /** Its colours, as a picture file. */ picture: Uint8Array; type: string }
type Gltf = {
  nodes: { name?: string; mesh?: number; translation?: number[]; rotation?: number[]; scale?: number[]; children?: number[] }[]
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material?: number }[] }[]
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }[]
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[]
  materials: { pbrMetallicRoughness?: { baseColorTexture?: { index: number } } }[]
  textures: { source?: number; extensions?: { EXT_texture_webp?: { source: number } } }[]
  images: { bufferView: number; mimeType: string }[]
}
const WIDE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3 }
const MOST = 60_000

export function readModel(data: ArrayBuffer): Model | null {
  try {
    const head = new DataView(data), text = head.getUint32(12, true)
    if (head.getUint32(0, true) !== 0x46546c67) return null
    const file = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, text))) as Gltf, start = 28 + text
    const read = (index: number, type: string): Float32Array | Uint32Array => {
      const a = file.accessors[index]!, view = file.bufferViews[a.bufferView]!, wide = WIDE[type]!, each = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 0
      if (a.type !== type || !each || a.count > MOST * 3) throw Error('Not one of these')
      const out = a.componentType === 5126 ? new Float32Array(a.count * wide) : new Uint32Array(a.count * wide), at = start + (view.byteOffset ?? 0) + (a.byteOffset ?? 0), step = view.byteStride ?? each * wide
      for (let i = 0; i < a.count; i++) for (let k = 0; k < wide; k++) { const o = at + i * step + k * each; out[i * wide + k] = a.componentType === 5126 ? head.getFloat32(o, true) : each === 4 ? head.getUint32(o, true) : head.getUint16(o, true) }
      return out
    }
    const parts = new Map<string, ModelPart>(), points = new Map<string, Vec3>()
    for (const node of file.nodes) {
      const [x, y, z] = node.translation ?? [0, 0, 0], at: Vec3 = [-x!, y!, z!]
      if (node.children || !node.name) continue
      if (node.mesh === undefined) { points.set(node.name, at); continue }
      const { attributes, indices } = file.meshes[node.mesh]!.primitives[0]!, positions = read(attributes.POSITION!, 'VEC3') as Float32Array, normals = read(attributes.NORMAL!, 'VEC3') as Float32Array, uvs = read(attributes.TEXCOORD_0!, 'VEC2') as Float32Array, order = read(indices, 'SCALAR') as Uint32Array
      // Mirrored across x, the corners go round the other way, which is the way Babylon wants them.
      for (let i = 0; i < positions.length; i += 3) { positions[i] = -positions[i]!; normals[i] = -normals[i]! }
      if (order.some(i => i >= positions.length / 3) || !positions.every(Number.isFinite)) return null
      parts.set(node.name, { at, positions, normals, uvs, indices: order })
    }
    const texture = file.textures[file.materials[0]!.pbrMetallicRoughness!.baseColorTexture!.index]!, image = file.images[texture.extensions?.EXT_texture_webp?.source ?? texture.source!]!, view = file.bufferViews[image.bufferView]!
    if (!/^image\/(webp|png|jpeg)$/.test(image.mimeType)) return null
    return parts.size ? { parts, points, picture: new Uint8Array(data.slice(start + (view.byteOffset ?? 0), start + (view.byteOffset ?? 0) + view.byteLength)), type: image.mimeType } : null
  } catch { return null }
}
