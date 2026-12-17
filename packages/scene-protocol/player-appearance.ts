// Strict mirror of Kind Robots' public-safe v1 procedural appearance.
// Only these fields may cross the room boundary; account/revision metadata stays private.
export type PlayerAppearance = {
  body: 'default'; skin: string; hair: string; outfit: string; gloves: string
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
  const row = exact(value, ['body', 'skin', 'hair', 'outfit', 'gloves'])
  if (row.body !== 'default') throw Error('Unsupported player body')
  return { body: 'default', skin: color(row.skin), hair: color(row.hair),
    outfit: color(row.outfit), gloves: color(row.gloves) }
}
export function parseAccountAppearance(value: unknown): PlayerAppearance {
  const row = exact(value, ['version', 'revision', 'appearance'])
  if (row.version !== 1 || typeof row.revision !== 'number' || !Number.isSafeInteger(row.revision) ||
      row.revision < 0 || row.revision > 2147483647) throw Error('Invalid avatar receipt')
  return parsePlayerAppearance(row.appearance)
}
