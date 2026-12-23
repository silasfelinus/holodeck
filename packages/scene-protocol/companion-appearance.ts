// The companion sisters' shared Holodeck looks, as Kind Robots stores them:
// one look per sister, dressed by the owner, seen by every account allowed
// to see her. Kind Robots decides visibility (Sabrina only for mature-allowed
// accounts); this module only validates the receipt strictly. Same v1
// procedural appearance as a player avatar.
import { parsePlayerAppearance, parseAvatarUpdate } from './player-appearance.ts'
import type { AvatarUpdate, PlayerAppearance } from './player-appearance.ts'

export const COMPANION_SLUGS = ['serendipity', 'sabrina'] as const
export type CompanionSlug = typeof COMPANION_SLUGS[number]
export type CompanionAccount = {
  slug: CompanionSlug; name: string; editable: boolean
  version: 1; revision: number; appearance: PlayerAppearance
}

/** Kind Robots' defaults, from each sister's full-body design (Conductor's CHARACTER-FOUNDRY.md). Serendipity's is what a signed-out visitor sees. */
export const COMPANION_DEFAULTS: Record<CompanionSlug, PlayerAppearance> = {
  serendipity: { body: 'default', skin: '#f8a860', hair: '#1d1a24', outfit: '#5f3577', gloves: '#3b9898' },
  sabrina: { body: 'default', skin: '#edb48c', hair: '#b5451f', outfit: '#7b212d', gloves: '#781f2c' },
}
export const COMPANION_NAMES: Record<CompanionSlug, string> = { serendipity: 'Serendipity', sabrina: 'Sabrina Casanova' }

export function parseCompanionSlug(value: unknown): CompanionSlug {
  if (typeof value !== 'string' || !(COMPANION_SLUGS as readonly string[]).includes(value)) throw Error('Unknown companion')
  return value as CompanionSlug
}
const KEYS = ['slug', 'name', 'editable', 'version', 'revision', 'appearance']
export function parseCompanionAccount(value: unknown): CompanionAccount {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== KEYS.length || KEYS.some(k => !Object.hasOwn(value, k)))
    throw Error('Invalid companion receipt')
  const row = value as Record<string, unknown>
  const slug = parseCompanionSlug(row.slug)
  if (row.version !== 1 || typeof row.editable !== 'boolean' || row.name !== COMPANION_NAMES[slug] ||
      typeof row.revision !== 'number' || !Number.isSafeInteger(row.revision) ||
      row.revision < 0 || row.revision > 2147483647) throw Error('Invalid companion receipt')
  return { slug, name: COMPANION_NAMES[slug], editable: row.editable, version: 1,
    revision: row.revision, appearance: parsePlayerAppearance(row.appearance) }
}
/** One or both sisters, each at most once, Serendipity first. */
export function parseCompanionList(value: unknown): CompanionAccount[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > COMPANION_SLUGS.length) throw Error('Invalid companion list')
  const list = value.map(parseCompanionAccount)
  if (list[0]!.slug !== 'serendipity' || new Set(list.map(c => c.slug)).size !== list.length) throw Error('Invalid companion list')
  return list
}
export type CompanionSave = { slug: CompanionSlug; update: AvatarUpdate }
export function parseCompanionSave(value: unknown): CompanionSave {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== 2 || !Object.hasOwn(value, 'slug') || !Object.hasOwn(value, 'update'))
    throw Error('Invalid companion save')
  const row = value as Record<string, unknown>
  return { slug: parseCompanionSlug(row.slug), update: parseAvatarUpdate(row.update) }
}
