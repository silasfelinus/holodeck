import { MAX_CARDS, type Card, type Deck } from './decks.ts'

export const RESOURCE_NAMES = {
  character: 'Characters',
  bot: 'Bots',
  facet: 'Facets',
  'dream-location': 'Dream Locations',
  scenario: 'Scenarios',
} as const
export type ResourceKind = keyof typeof RESOURCE_NAMES
type LegacyResourceKind = 'character' | 'facet'
export const NARROW_RESOURCE_TOPICS = {
  bot: 'bots',
  'dream-location': 'dream-locations',
  scenario: 'scenarios',
} as const
export type NarrowResourceKind = keyof typeof NARROW_RESOURCE_TOPICS

export const isResourceKind = (value: unknown): value is ResourceKind =>
  typeof value === 'string' && Object.hasOwn(RESOURCE_NAMES, value)
export const isNarrowResourceKind = (kind: ResourceKind): kind is NarrowResourceKind =>
  Object.hasOwn(NARROW_RESOURCE_TOPICS, kind)
export type ResourceCard = Card & Readonly<{ resource: { kind: ResourceKind; sourceId: number; taxonomy?: string } }>

export function projectResourceCards(input: unknown, kind: LegacyResourceKind, ownerId: number | null): ResourceCard[] {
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

export function projectNarrowPage(input: unknown, kind: NarrowResourceKind, actorId: number | null, after: number) {
  const envelope = input as { success?: unknown; data?: { source?: unknown; actorId?: unknown; next?: unknown; cards?: unknown } } | null
  const page = envelope?.data
  if (envelope?.success !== true || !page || page.source !== NARROW_RESOURCE_TOPICS[kind] || page.actorId !== actorId ||
    !Array.isArray(page.cards) || page.cards.length > 128 ||
    (page.next !== null && (typeof page.next !== 'number' || !Number.isSafeInteger(page.next) || page.next <= after || page.next > 2_147_483_647)))
    throw new Error('Invalid resource catalog receipt')
  let previous = after
  const cards: ResourceCard[] = page.cards.map(row => {
    if (!row || !Number.isSafeInteger(row.id) || row.id <= previous || row.id > 2_147_483_647 ||
      typeof row.label !== 'string' || !row.label.trim() || row.label.length > 100) throw new Error('Invalid card')
    previous = row.id
    return { id: 'kind-robots:' + kind + ':' + row.id, label: row.label, resource: { kind, sourceId: row.id } }
  })
  if (page.next !== null && page.next < previous) throw new Error('Invalid resource cursor')
  return { cards, next: page.next }
}

export function resourceDeck(cards: readonly ResourceCard[], kind: ResourceKind, taxonomy?: string, volume = 0): Deck | undefined {
  if (!Number.isSafeInteger(volume) || volume < 0 || (taxonomy && kind !== 'facet')) return
  const eligible = cards.filter(card => card.resource.kind === kind && (!taxonomy || card.resource.taxonomy === taxonomy))
  const page = eligible.slice(volume * MAX_CARDS, (volume + 1) * MAX_CARDS)
  if (!page.length) return
  const name = kind !== 'facet' ? RESOURCE_NAMES[kind] : taxonomy ? taxonomy.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase()) + ' Facets' : 'All Facets'
  const volumes = Math.ceil(eligible.length / MAX_CARDS)
  return {
    id: ['resource', kind, taxonomy ?? 'all', volume + 1].join(':'),
    name: volumes === 1 ? name : name + ' ' + (volume + 1) + '/' + volumes,
    cards: page,
  }
}
