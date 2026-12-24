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

/**
 * Both sisters stand in the hall for everyone, signed in or not, each in the
 * look Kind Robots lists for her, or her default one. Who may be talked to or
 * dressed is another matter: that stays with Kind Robots' own list, where
 * Sabrina appears only for accounts that allow mature content.
 */
export function companionCast(list: readonly CompanionAccount[] | null): { slug: CompanionSlug; appearance: PlayerAppearance }[] {
  return COMPANION_SLUGS.map(slug => ({ slug, appearance: { ...(list?.find(c => c.slug === slug)?.appearance ?? COMPANION_DEFAULTS[slug]) } }))
}
