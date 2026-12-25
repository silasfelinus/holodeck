// How often rare events come, as somebody chooses it (Conductor resonance-worlds t-023).
// Apart from the director (rare.ts), because the settings (profiles.ts) know these words too.
export const RARITIES = ['never', 'seldom', 'sometimes', 'often'] as const
export type Rarity = typeof RARITIES[number]
export const RARITY_LABELS: Readonly<Record<Rarity, string>> = { never: 'never', seldom: 'seldom', sometimes: 'now and then', often: 'often' }
/** `luck`: how much likelier a moment is to be the one. `wait`: how long cooldowns and the rest between two events are, against what an event declares. */
export const RARITY: Readonly<Record<Rarity, { luck: number; wait: number }>> = {
  never: { luck: 0, wait: 1 }, seldom: { luck: 0.4, wait: 2 }, sometimes: { luck: 1, wait: 1 }, often: { luck: 2.2, wait: 0.45 },
}
/** It is for a person and not for a place, so that what several places say is one answer: the rarest that somebody chose, or the usual. */
export function rarityOf(said: Iterable<Rarity>): Rarity { const all = new Set(said); return RARITIES.find(r => r !== 'sometimes' && all.has(r)) ?? 'sometimes' }
