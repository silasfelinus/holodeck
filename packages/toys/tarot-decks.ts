import type { Deck } from './decks.ts'

export const PUBLIC_TAROT_PATH = '/games/free-play/tarot'
const variants = new Set(['superkate', 'kind-robots', 'zuzu'])
const label = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 120 && v.trim() === v && !/[\x00-\x1f\x7f]/.test(v)
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Only the three specifically published decks, using the public reader's current card order. */
export function publicTarotDecks(payload: unknown): Deck[] {
  if (!record(payload) || payload.success !== true || !Array.isArray(payload.data) || payload.data.length > 64) return []
  const seen = new Set<string>()
  const out: Deck[] = []
  for (const row of payload.data) {
    if (!record(row) || typeof row.slug !== 'string' || !variants.has(row.slug) || seen.has(row.slug) || !label(row.title) || !Array.isArray(row.cards) || row.cards.length !== 78) continue
    const id = 'tarot:' + row.slug
    const cards: Deck['cards'][number][] = []
    for (const card of row.cards) {
      if (!record(card) || typeof card.key !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(card.key) || !label(card.title)) break
      // Do not carry even an approved art URL until an anonymous image transport is verified.
      cards.push({id:id+':'+card.key,label:card.title})
    }
    if (cards.length !== row.cards.length) continue
    seen.add(row.slug)
    out.push({id,name:row.title,cards})
  }
  return out
}

/** Client verification of the already minimized room-service response. */
export function tarotDeckReply(payload: unknown): Deck[] {
  if (!record(payload) || !Array.isArray(payload.decks) || payload.decks.length > variants.size) return []
  return publicTarotDecks({success:true,data:payload.decks.map(deck=>{
    if (!record(deck) || typeof deck.id !== 'string' || !deck.id.startsWith('tarot:') || !Array.isArray(deck.cards)) return null
    const id=deck.id, prefix=id+':'
    return {slug:id.slice(6),title:deck.name,cards:deck.cards.map(card=>record(card) && typeof card.id === 'string' && card.id.startsWith(prefix)
      ? {key:card.id.slice(prefix.length),title:card.label} : null)}
  })})
}
