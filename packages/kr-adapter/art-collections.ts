// Bounded metadata-only projection of the existing KR ArtCollection authority.
// Deliberately excludes private/mature collections, paths, prompts and bytes.
export type ArtCollectionChoice = { id: number; label: string }
export const ART_COLLECTION_LIMIT = 64
export const ART_COLLECTION_PATH = '/api/art/collection?summary=true&includeImages=false&counts=false&privacy=public&maturity=safe'
export async function readArtCollections(response: Response): Promise<ArtCollectionChoice[]> {
  if (!response.ok || !response.body) throw Error('Artwork catalog unavailable')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 1024 * 1024) throw Error('Artwork catalog unavailable')
      chunks.push(value)
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
  const raw = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { raw.set(chunk, offset); offset += chunk.byteLength }
  const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw))
  if (body?.success !== true || !Array.isArray(body.data)) throw Error('Artwork catalog unavailable')
  const result: ArtCollectionChoice[] = []
  const seen = new Set<number>()
  for (const row of body.data) {
    if (row?.isPublic !== true || row?.isActive !== true || row?.isMature !== false ||
        !Number.isSafeInteger(row.id) || row.id < 1 || typeof row.label !== 'string') continue
    const label = row.label.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120)
    if (!label || seen.has(row.id)) continue
    seen.add(row.id)
    result.push({ id: row.id, label })
    if (result.length === ART_COLLECTION_LIMIT) break
  }
  return result
}
