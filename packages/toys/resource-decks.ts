import { MAX_CARDS, type Card, type Deck } from './decks.ts'

export type ResourceKind = 'character' | 'facet'
export type ResourceCard = Card & Readonly<{ resource: { kind: ResourceKind; sourceId: number; taxonomy?: string } }>

export function projectResourceCards(input: unknown, kind: ResourceKind, ownerId: number | null): ResourceCard[] {
  const response = input as { success?: unknown; data?: unknown } | null
  if (response?.success !== true || !Array.isArray(response.data)) throw new Error('Invalid catalog response')
  const cards = new Map<string, ResourceCard>()
  for (const row of response.data) {
    if (!row || typeof row !== 'object' || row.isMature !== false || row.isActive !== true ||
      (row.isPublic !== true && !(ownerId !== null && row.userId === ownerId)) ||
      !Number.isSafeInteger(row.id) || row.id < 1) continue
    const name = kind === 'character' ? row.name : row.title
    if (typeof name !== 'string' || !name.trim()) continue
    const taxonomy = kind === 'facet' ? row.taxonomy : undefined
    if (kind === 'facet' && (typeof taxonomy !== 'string' || !/^[A-Z][A-Z_]{0,47}$/.test(taxonomy))) continue
    const id = 'kind-robots:' + kind + ':' + row.id
    if (!cards.has(id)) cards.set(id, { id, label: name.trim().slice(0, 100), resource: { kind, sourceId: row.id, ...(taxonomy ? { taxonomy } : {}) } })
  }
  return [...cards.values()]
}

export function resourceDeck(cards: readonly ResourceCard[], kind: ResourceKind, taxonomy?: string, volume = 0): Deck | undefined {
  if (!Number.isSafeInteger(volume) || volume < 0 || (taxonomy && kind !== 'facet')) return
  const eligible = cards.filter(card => card.resource.kind === kind && (!taxonomy || card.resource.taxonomy === taxonomy))
  const page = eligible.slice(volume * MAX_CARDS, (volume + 1) * MAX_CARDS)
  if (!page.length) return
  const name = kind === 'character' ? 'Characters' : taxonomy ? taxonomy.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase()) + ' Facets' : 'All Facets'
  const volumes = Math.ceil(eligible.length / MAX_CARDS)
  return {
    id: ['resource', kind, taxonomy ?? 'all', volume + 1].join(':'),
    name: volumes === 1 ? name : name + ' ' + (volume + 1) + '/' + volumes,
    cards: page,
  }
}
