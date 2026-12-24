// Strict mirror of Kind Robots' public-safe v1 procedural appearance.
// Only these fields may cross the room boundary; account/revision metadata stays private.
import { parseHeadFeatures, type HeadFeatures } from './head-features.ts'
import { parseMakeover, type Makeover } from './makeover.ts'
import { parseStarterPieces, type StarterPieces } from './starter-costume.ts'

export type PlayerAppearance = {
  body: 'default'; skin: string; hair: string; outfit: string; gloves: string; pieces?: StarterPieces; head?: HeadFeatures; makeover?: Makeover
}
function exact(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k)))
    throw Error('Invalid player appearance')
  return value as Record<string, unknown>
}
function color(value: unknown): string {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) throw Error('Invalid player color')
  return value.toLowerCase()
}
export function parsePlayerAppearance(value: unknown): PlayerAppearance {
  const keys = ['body', 'skin', 'hair', 'outfit', 'gloves']
  if (value && typeof value === 'object' && Object.hasOwn(value, 'pieces')) keys.push('pieces')
  if (value && typeof value === 'object' && Object.hasOwn(value, 'head')) keys.push('head')
  if (value && typeof value === 'object' && Object.hasOwn(value, 'makeover')) keys.push('makeover')
  const row = exact(value, keys)
  if (row.body !== 'default') throw Error('Unsupported player body')
  return { body: 'default', skin: color(row.skin), hair: color(row.hair),
    outfit: color(row.outfit), gloves: color(row.gloves),
    ...(Object.hasOwn(row, 'pieces') ? { pieces: parseStarterPieces(row.pieces) } : {}),
    ...(Object.hasOwn(row, 'head') ? { head: parseHeadFeatures(row.head) } : {}),
    ...(Object.hasOwn(row, 'makeover') ? { makeover: parseMakeover(row.makeover) } : {}) }
}
// Account-only receipt and update. Neither revision nor reset instruction
// belongs in presence; only parseAccountAppearance's projection is public.
export type AvatarAccount = { version: 1; revision: number; appearance: PlayerAppearance }
export type AvatarUpdate = { baseRevision: number; appearance: PlayerAppearance | null }
function revision(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) ||
      value < 0 || value > 2147483647) throw Error('Invalid avatar revision')
  return value
}
export function parseAvatarAccount(value: unknown): AvatarAccount {
  const row = exact(value, ['version', 'revision', 'appearance'])
  if (row.version !== 1) throw Error('Invalid avatar receipt')
  return { version: 1, revision: revision(row.revision), appearance: parsePlayerAppearance(row.appearance) }
}
export function parseAvatarUpdate(value: unknown): AvatarUpdate {
  const row = exact(value, ['baseRevision', 'appearance'])
  const baseRevision = revision(row.baseRevision)
  if (baseRevision === 2147483647) throw Error('Avatar revision exhausted')
  return { baseRevision, appearance: row.appearance === null ? null : parsePlayerAppearance(row.appearance) }
}
export function parseAccountAppearance(value: unknown): PlayerAppearance {
  // The strict parser allows only public-safe colors and built-in costume IDs.
  // Account identity and revision never travel with room presence.
  return parseAvatarAccount(value).appearance
}
