// This manifest is separately reviewed for public use. It is never built from
// the authenticated filesystem/ARR index, whose paths and titles stay private.
export const MAX_GUEST_ROWS = 1000
export const guestId = /^[a-z0-9][a-z0-9-]{0,63}$/
const kinds = ['video', 'audio', 'image', 'model'] as const
export type GuestRow = { visibility: 'public'; maturity: 'general'; id: string; shelf: string; title: string; kind: typeof kinds[number]; play?: 'art' | 'classic'; preview?: 'model'; sha256?: string; rights?: string; format?: 'mp4' | 'webm' }
export type GuestManifest = { version: 1; entries: GuestRow[] }
export function parseGuestManifest(value: unknown): GuestManifest {
  const doc = value as { version?: unknown; entries?: unknown[] } | null
  if (doc?.version !== 1 || !Array.isArray(doc.entries) || doc.entries.length > MAX_GUEST_ROWS) throw Error('Invalid guest media manifest')
  const ids = new Set<string>()
  const entries = doc.entries.map(value => {
    const row = value as (GuestRow & { visibility?: unknown; maturity?: unknown }) | null
    const label = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v)
    if (!row || row.visibility !== 'public' || row.maturity !== 'general' || typeof row.id !== 'string' || !guestId.test(row.id) || ids.has(row.id) ||
        !label(row.shelf, 48) || !label(row.title, 160) || !kinds.includes(row.kind))
      throw Error('Invalid guest media entry')
    if (row.preview !== undefined && (row.preview !== 'model' || row.kind !== 'model' || row.play !== undefined || row.format !== undefined || typeof row.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(row.sha256)))
      throw Error('Invalid public model preview')
    if (row.play !== undefined) {
      if (!(row.play === 'art' && row.shelf === 'Public Art' && row.kind === 'image') &&
          !(row.play === 'classic' && row.shelf === 'Classic' && row.kind === 'video')) throw Error('Guest item is not playable')
      if (row.format !== undefined && (row.play !== 'classic' || !['mp4', 'webm'].includes(row.format))) throw Error('Invalid format')
    }
    if (row.play || row.preview) {
      if (!label(row.rights, 500)) throw Error('Missing rights evidence')
      const rights = new URL(row.rights)
      if (rights.protocol !== 'https:' || rights.username || rights.password) throw Error('Invalid rights evidence')
    }
    ids.add(row.id)
    return { visibility: 'public' as const, maturity: 'general' as const, id: row.id, shelf: row.shelf, title: row.title, kind: row.kind,
      ...(row.play ? { play: row.play, rights: row.rights, ...(row.format ? { format: row.format } : {}) } : {}),
      ...(row.preview ? { preview: row.preview, sha256: row.sha256, rights: row.rights } : {}) }
  })
  return { version: 1, entries }
}

export function nextClassic(entries: readonly GuestRow[], current?: string, random = Math.random) {
  const films = entries.filter(row => row.play === 'classic')
  const pool = films.length > 1 ? films.filter(row => row.id !== current) : films
  return pool[Math.floor(random() * pool.length)]
}
