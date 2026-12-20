// Reviewed headset-runtime meshes; private imports are restricted to owner-only rooms.
export type MeshChoice = { id: number; title: string; bytes: number; sha256: string; triangles: number; private?: true }
export const MAX_MESH_BYTES = 16 * 1024 * 1024
export function parseMeshChoices(value: unknown): MeshChoice[] {
  if (!Array.isArray(value) || value.length > 48) throw Error('Invalid mesh catalogue')
  const items: MeshChoice[] = []
  for (const row of value) {
    if (!row || !Number.isSafeInteger(row.id) || row.id < 1 || row.id > 9999999999 ||
        typeof row.title !== 'string' || !row.title.trim() || row.title.length > 120 ||
        /[\u0000-\u001f\u007f]/.test(row.title) ||
        !Number.isSafeInteger(row.bytes) || row.bytes < 1 || row.bytes > MAX_MESH_BYTES ||
        typeof row.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(row.sha256) ||
        !Number.isSafeInteger(row.triangles) || row.triangles < 1 || row.triangles > 10000 ||
        (row.private !== undefined && row.private !== true) ||
        items.some(item => item.id === row.id)) throw Error('Invalid mesh choice')
    items.push({ id: row.id, title: row.title, bytes: row.bytes, sha256: row.sha256, triangles: row.triangles, ...(row.private === true ? { private: true as const } : {}) })
  }
  return items
}
export function meshChoicesFromPublicCatalog(value: unknown): MeshChoice[] {
  const body = value as { success?: boolean; data?: unknown[] }
  if (!body || body.success !== true || !Array.isArray(body.data) || body.data.length > 48) throw Error('Invalid mesh catalogue')
  return parseMeshChoices(body.data.flatMap(raw => {
    const row = raw as { id: number; title: string; private?: boolean; runtime?: { bytes: number; sha256: string; triangles: number } }
    if (!row?.runtime || row.runtime.bytes > MAX_MESH_BYTES || row.runtime.triangles > 10000) return []
    return [{ id: row.id, title: row.title, bytes: row.runtime.bytes, sha256: row.runtime.sha256, triangles: row.runtime.triangles, ...(row.private === true ? { private: true } : {}) }]
  }))
}
export function meshReference(choice: MeshChoice) {
  return { id: 'mesh-' + choice.id + '-' + choice.sha256, revision: 1 }
}
export function parseMeshReference(ref: { id: string; revision: number }) {
  const match = /^mesh-([1-9][0-9]{0,9})-([a-f0-9]{64})$/.exec(ref.id)
  return match && ref.revision === 1 ? { id: Number(match[1]), sha256: match[2]! } : null
}

export type MeshTransformAction = 'rotate-left' | 'rotate-right' | 'scale-up' | 'scale-down'
export function isMeshTransformAction(value: unknown): value is MeshTransformAction {
  return value === 'rotate-left' || value === 'rotate-right' || value === 'scale-up' || value === 'scale-down'
}
export function editMeshTransform(transform: import('./index.ts').Transform, action: MeshTransformAction): import('./index.ts').Transform {
  if (action === 'scale-up' || action === 'scale-down') {
    const factor = action === 'scale-up' ? 1.25 : 0.8
    return { ...transform, scale: transform.scale.map(n => Math.min(10, Math.max(0.1, n * factor))) as import('./index.ts').Vec3 }
  }
  const half = (action === 'rotate-left' ? -1 : 1) * Math.PI / 24
  const sin = Math.sin(half), cos = Math.cos(half)
  const [x, y, z, w] = transform.rotation
  const q = [cos * x + sin * z, cos * y + sin * w, cos * z - sin * x, cos * w - sin * y]
  const norm = Math.hypot(...q)
  return { ...transform, rotation: q.map(n => n / norm) as import('./index.ts').Quaternion }
}


