// Static, self-contained, explicitly curated public models only. No URLs or plug-in extensions.
export const MAX_PUBLIC_GLB = 2 * 1024 * 1024
export const MAX_PUBLIC_MODEL_TRIANGLES = 20000

export function publicGlb(bytes: Uint8Array) {
  try {
    if (bytes.length < 32 || bytes.length > MAX_PUBLIC_GLB) return false
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const json = view.getUint32(12, true)
    const bin = 20 + json
    if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== bytes.length ||
        view.getUint32(16, true) !== 0x4e4f534a || json > 128 * 1024 || json % 4 || bin + 8 > bytes.length) return false
    if (view.getUint32(bin, true) !== bytes.length - bin - 8 || view.getUint32(bin + 4, true) !== 0x004e4942) return false
    const g = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(20, bin)))
    const bounded = (value: unknown, max: number): boolean => Array.isArray(value) && value.length <= max
    const uint = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max
    const clean = (value: unknown, depth = 0): boolean => {
      if (depth > 20) return false
      if (!value || typeof value !== 'object') return typeof value !== 'number' || Number.isFinite(value)
      return Object.entries(value).every(([key, item]) => !['uri', 'extensions', 'extras', 'weights', 'targets', 'skin', 'camera', 'sparse'].includes(key) && clean(item, depth + 1))
    }
    if (!g || g.asset?.version !== '2.0' || !clean(g) ||
      ['extensionsUsed','extensionsRequired','animations','skins','cameras','images','textures','samplers'].some(k => Object.hasOwn(g,k)) ||
      !bounded(g.buffers, 1) || g.buffers.length !== 1 || !bounded(g.bufferViews, 64) ||
      !bounded(g.accessors, 64) || !bounded(g.meshes, 8) || !g.meshes.length ||
      !bounded(g.nodes, 24) || !g.nodes.length || !bounded(g.scenes, 1) || g.scenes.length !== 1 ||
      (g.materials !== undefined && !bounded(g.materials, 8))) return false
    const limit = bytes.length - bin - 8
    if (!uint(g.buffers[0]?.byteLength, limit) || limit - g.buffers[0].byteLength > 3) return false
    for (const b of g.bufferViews) {
      if (b?.buffer !== 0 || !uint(b.byteOffset ?? 0, limit) || !uint(b.byteLength, limit) ||
        (b.byteOffset ?? 0) + b.byteLength > g.buffers[0].byteLength ||
        (b.byteStride !== undefined && (!uint(b.byteStride, 252) || b.byteStride < 4))) return false
    }
    for (const a of g.accessors) {
      if (!a || !uint(a.bufferView, g.bufferViews.length - 1) || !uint(a.byteOffset ?? 0, limit) ||
          !uint(a.count, MAX_PUBLIC_MODEL_TRIANGLES * 3) || !a.count) return false
      const components = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as Record<string, number>)[a.type]
      const width = ({ 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 } as Record<string, number>)[a.componentType]
      if (typeof components !== 'number' || typeof width !== 'number') return false
      const stride = g.bufferViews[a.bufferView].byteStride ?? width * components
      if (stride < width * components || (a.byteOffset ?? 0) + (a.count - 1) * stride + width * components > g.bufferViews[a.bufferView].byteLength) return false
    }
    let triangles = 0
    const meshTriangles: number[] = g.meshes.map((mesh: any) => {
      if (!bounded(mesh?.primitives, 8) || !mesh.primitives.length) throw Error('primitives')
      return (mesh.primitives as any[]).reduce((n, p) => {
        if (!p?.attributes || !uint(p.attributes.POSITION, g.accessors.length - 1) || (p.mode !== undefined && p.mode !== 4) ||
          Object.entries(p.attributes).some(([name, id]) => !['POSITION', 'NORMAL', 'TANGENT', 'TEXCOORD_0', 'COLOR_0'].includes(name) || !uint(id, g.accessors.length - 1))) throw Error('attributes')
        const pos = g.accessors[p.attributes.POSITION]
        if (pos.type !== 'VEC3' || pos.componentType !== 5126 || ![pos.min,pos.max].every(v => Array.isArray(v) && v.length === 3 && v.every(x => typeof x === 'number' && Math.abs(x) <= 100))) throw Error('position')
        const pv = g.bufferViews[pos.bufferView]
        const start = bin + 8 + (pv.byteOffset ?? 0) + (pos.byteOffset ?? 0)
        for (let i = 0; i < pos.count; i++) for (let k = 0; k < 3; k++) {
          const xyz = view.getFloat32(start + i * (pv.byteStride ?? 12) + k * 4, true)
          if (!Number.isFinite(xyz) || Math.abs(xyz) > 100) throw Error('position data')
        }
        let count = pos.count
        if (p.indices !== undefined) {
          const index = g.accessors[p.indices]
          if (!uint(p.indices, g.accessors.length - 1) || index.type !== 'SCALAR' || ![5121,5123,5125].includes(index.componentType)) throw Error('indices')
          const bv = g.bufferViews[index.bufferView]
          const first = bin + 8 + (bv.byteOffset ?? 0) + (index.byteOffset ?? 0)
          const width = index.componentType === 5121 ? 1 : index.componentType === 5123 ? 2 : 4
          if (bv.byteStride !== undefined) throw Error('index stride')
          for (let i = 0; i < index.count; i++) {
            const offset = first + width * i
            const value = width === 1 ? view.getUint8(offset) : width === 2 ? view.getUint16(offset,true) : view.getUint32(offset,true)
            if (value >= pos.count) throw Error('index out of bounds')
          }
          count = index.count
        }
        if (count % 3 || !count) throw Error('triangle count')
        return n + count / 3
      }, 0)
    })
    const seen = new Set<number>()
    const walk = (id: unknown): boolean => {
      if (!uint(id, g.nodes.length - 1) || seen.has(id)) return false
      seen.add(id)
      const node = g.nodes[id]
      if (!node || ['matrix','translation','rotation','scale'].some(key => node[key] !== undefined &&
          (!bounded(node[key], 16) || node[key].some((v: unknown) => typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 100))) ||
          (node.mesh !== undefined && !uint(node.mesh, meshTriangles.length - 1))) return false
      if (node.mesh !== undefined) triangles += meshTriangles[node.mesh]!
      return node.children === undefined || (bounded(node.children, 24) && node.children.every(walk))
    }
    const root = g.scenes[0]?.nodes
    return bounded(root, 24) && root.every(walk) && seen.size === g.nodes.length && triangles > 0 && triangles <= MAX_PUBLIC_MODEL_TRIANGLES
  } catch { return false }
}
