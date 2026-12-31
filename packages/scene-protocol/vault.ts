// Unreal vault on the tablet: the packs downloaded to the host's Fab vault
// that are not in Holodeck yet, and the one request a client may make about
// them. Pure, so both sides validate the same way. A client only ever names a
// pack by the canonical 16-hex id the host listed: no path, program name or
// argument crosses this file. Private admin host metadata, never a public catalog.

export const MAX_VAULT_PACKS = 2000
export const MAX_VAULT_BATCH = 10
export const MAX_VAULT_TEXT = 160

export type VaultPack = {
  id: string
  name: string
  /** One line for the tablet: imported, queued, held and why, or not imported yet. */
  label: string
  /** The converter would take it: a Fab pack that needs Unreal and is not queued or done. */
  canQueue: boolean
  queued: boolean
  imported: boolean
  delivered: number
}
export type VaultList = { packs: VaultPack[]; imported: number; queued: number; total: number }

const invalid = (): never => { throw new Error('Invalid vault message') }
function fields(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length ||
      keys.some(key => !Object.hasOwn(value, key))) invalid()
  return value as Record<string, unknown>
}
const count = (value: unknown) => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 10_000_000) invalid()
  return value as number
}
const flag = (value: unknown) => typeof value === 'boolean' ? value : invalid()

/** A canonical pack id as a client may send it. */
export function vaultPackId(value: unknown): string {
  return typeof value === 'string' && /^[a-f0-9]{16}$/.test(value) ? value : invalid()
}
/** One line of text for a screen: no control or direction-override characters. */
export function vaultText(value: unknown): string {
  if (typeof value !== 'string') return invalid()
  const text = value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_VAULT_TEXT)
  return text || invalid()
}

export function parseVaultPack(value: unknown): VaultPack {
  const row = fields(value, ['id', 'name', 'label', 'canQueue', 'queued', 'imported', 'delivered'])
  return { id: vaultPackId(row.id), name: vaultText(row.name), label: vaultText(row.label),
    canQueue: flag(row.canQueue), queued: flag(row.queued), imported: flag(row.imported), delivered: count(row.delivered) }
}
export function parseVaultList(value: unknown): VaultList {
  const body = fields(value, ['packs', 'imported', 'queued', 'total'])
  if (!Array.isArray(body.packs) || body.packs.length > MAX_VAULT_PACKS) invalid()
  return { packs: (body.packs as unknown[]).map(parseVaultPack), imported: count(body.imported), queued: count(body.queued), total: count(body.total) }
}
export function parseVaultQueueRequest(value: unknown): { packId: string } {
  return { packId: vaultPackId(fields(value, ['packId']).packId) }
}

export function parseVaultBatchQueueRequest(value: unknown): { packIds: string[] } {
  const { packIds } = fields(value, ['packIds'])
  if (!Array.isArray(packIds) || packIds.length < 1 || packIds.length > MAX_VAULT_BATCH) return invalid()
  const ids = Array.from(packIds, vaultPackId)
  if (new Set(ids).size !== ids.length) return invalid()
  return { packIds: ids }
}

export type VaultFilter = 'unimported' | 'queued' | 'all'
export const VAULT_FILTERS: VaultFilter[] = ['unimported', 'queued', 'all']
export const VAULT_FILTER_LABEL: Record<VaultFilter, string> = { unimported: 'Not imported', queued: 'Queued', all: 'All packs' }

/** The packs a filter and search show, in name order. Search matches every word. */
export function vaultShelf(packs: VaultPack[], filter: VaultFilter, query: string): VaultPack[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return packs.filter(pack => (filter === 'all' || (filter === 'queued' ? pack.queued && !pack.imported : !pack.imported)) &&
    words.every(word => pack.name.toLowerCase().includes(word)))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
}
