// Only reviewed public headset-runtime meshes are eligible for room placement.
export type MeshChoice = { id: number; title: string; bytes: number; sha256: string; triangles: number }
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
        items.some(item => item.id === row.id)) throw Error('Invalid mesh choice')
    items.push({ id: row.id, title: row.title, bytes: row.bytes, sha256: row.sha256, triangles: row.triangles })
  }
  return items
}
export function meshChoicesFromPublicCatalog(value: unknown): MeshChoice[] {
  const body = value as { success?: boolean; data?: unknown[] }
  if (!body || body.success !== true || !Array.isArray(body.data) || body.data.length > 48) throw Error('Invalid mesh catalogue')
  return parseMeshChoices(body.data.flatMap(raw => {
    const row = raw as { id: number; title: string; runtime?: { bytes: number; sha256: string; triangles: number } }
    if (!row?.runtime || row.runtime.bytes > MAX_MESH_BYTES || row.runtime.triangles > 10000) return []
    return [{ id: row.id, title: row.title, bytes: row.runtime.bytes, sha256: row.runtime.sha256, triangles: row.runtime.triangles }]
  }))
}
export function meshReference(choice: MeshChoice) {
  return { id: 'mesh-' + choice.id + '-' + choice.sha256, revision: 1 }
}
export function parseMeshReference(ref: { id: string; revision: number }) {
  const match = /^mesh-([1-9][0-9]{0,9})-([a-f0-9]{64})$/.exec(ref.id)
  return match && ref.revision === 1 ? { id: Number(match[1]), sha256: match[2]! } : null
}
