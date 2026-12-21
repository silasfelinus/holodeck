// Pure data for the sisters standing in the room (no Babylon), so the cast
// rules can be unit tested without a renderer.
import { HUB_SPAWN } from './launchHubLayout.ts'
import { COMPANION_DEFAULTS, COMPANION_SLUGS } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionAccount, CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

/** Babylon world metres, between the spawn and the hub dais, facing the spawn. */
export const COMPANION_SPOTS: Record<CompanionSlug, [number, number, number]> = {
  serendipity: [1.15, 0, HUB_SPAWN.position[2] + 3.6],
  sabrina: [2.35, 0, HUB_SPAWN.position[2] + 3.6],
}

/** Which sisters stand in the room, in which look. Null means signed out. */
export function companionCast(list: readonly CompanionAccount[] | null): { slug: CompanionSlug; appearance: PlayerAppearance }[] {
  if (!list) return [{ slug: 'serendipity', appearance: { ...COMPANION_DEFAULTS.serendipity } }]
  return COMPANION_SLUGS.flatMap(slug => {
    const found = list.find(c => c.slug === slug)
    return found ? [{ slug, appearance: { ...found.appearance } }] : []
  })
}
