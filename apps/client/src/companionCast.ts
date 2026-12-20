// Pure data for the sisters standing in the room (no Babylon), so the cast
// rules can be unit tested without a renderer.
import { COMPANION_DEFAULTS, COMPANION_SLUGS } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionAccount, CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'
import { HUB_SPAWN } from './launchHubLayout.ts'

/** Babylon world metres, just ahead of the spawn, facing it. */
export const COMPANION_SPOTS: Record<CompanionSlug, [number, number, number]> = {
  // 2.6 m ahead of wherever the spawn is, either side of your path to the core.
  serendipity: [HUB_SPAWN.position[0] - 1.3, 0, HUB_SPAWN.position[2] + 2.6],
  sabrina: [HUB_SPAWN.position[0] + 1.3, 0, HUB_SPAWN.position[2] + 2.6],
}

/** Which sisters stand in the room, in which look. Null means signed out. */
export function companionCast(list: readonly CompanionAccount[] | null): { slug: CompanionSlug; appearance: PlayerAppearance }[] {
  if (!list) return [{ slug: 'serendipity', appearance: { ...COMPANION_DEFAULTS.serendipity } }]
  return COMPANION_SLUGS.flatMap(slug => {
    const found = list.find(c => c.slug === slug)
    return found ? [{ slug, appearance: { ...found.appearance } }] : []
  })
}
