// Strict private metadata projection: no asset URLs or executable fields.
export type ArtCollectionChoice = { id: number; label: string }
export function parseArtCollectionChoices(value: unknown): ArtCollectionChoice[] {
  if (!Array.isArray(value) || value.length > 64) throw Error('Invalid artwork collections')
  const seen = new Set<number>()
  return value.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        Object.keys(item).length !== 2 || !Object.hasOwn(item, 'id') || !Object.hasOwn(item, 'label') ||
        !Number.isSafeInteger(item.id) || item.id < 1 || seen.has(item.id) ||
        typeof item.label !== 'string' || !item.label.trim() || item.label.length > 120 ||
        /[\u0000-\u001f\u007f]/.test(item.label)) throw Error('Invalid artwork collection')
    seen.add(item.id)
    return { id: item.id, label: item.label }
  })
}
