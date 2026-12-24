// What a saved look asks of a sister's own model: which wig, which pictures
// over her face and arm, how far each body slider goes. Pure data, no Babylon.
import { COMPANION_MAKEOVERS } from '../../../packages/scene-protocol/makeover.ts'
import type { Makeover, Makeup } from '../../../packages/scene-protocol/makeover.ts'
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { HeadFeatures } from '../../../packages/scene-protocol/head-features.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'
import { dyesFor } from './sisterDye.ts'
import type { Dye } from './sisterDye.ts'

type Hairstyle = Exclude<HeadFeatures['hairstyle'], 'signature'>
/** The two wigs painted in their owner's colours; the others are pale and take any colour. */
const OWNERS: Partial<Record<Hairstyle, CompanionSlug>> = { wave: 'serendipity', bouffant: 'sabrina' }
const SIGNATURE: Record<CompanionSlug, Hairstyle> = { serendipity: 'wave', sabrina: 'bouffant' }
/** Wigs of separate locks, with cropped hair beneath so no bare scalp shows between them. */
const SHOWS_SCALP: ReadonlySet<string> = new Set(['dreads', 'dreadtail'])
/** Eyelid colours to go with each makeup, as painted by tools/sisters-set/looks.json and each sister's landmarks. */
export const EYESHADOW: Record<Exclude<Makeup, 'signature' | 'none'>, string> = { soft: '#a8765c', rose: '#d6729a', neon: '#18c5bd', noir: '#30273a', gold: '#dda63a' }
const OWN_EYESHADOW: Record<CompanionSlug, string> = { serendipity: '#8a5cb8', sabrina: '#a678c8' }
/** Tallest slider setting makes her this much taller. */
const HEIGHT = .08

export type Studio = {
  /** File hair-NAME.glb, or null for bald and buzz. */
  wig: string | null
  cropped: boolean
  /** Dyes for a painted wig, or one colour for a pale one. */
  hair: { dyes: Dye[] } | { tint: string }
  size: number
  /** Body morphs, -1 to 1. */
  shape: Record<string, number>
  /** Pictures laid over a material's own, lowest first. */
  over: { face: string[]; tattoo: string[] }
  eyeshadow: string | null
  jewelry: boolean
}

export const makeoverOf = (slug: CompanionSlug, look: PlayerAppearance): Makeover => look.makeover ?? COMPANION_MAKEOVERS[slug]

export function studioFor(slug: CompanionSlug, look: PlayerAppearance): Studio {
  const { shape: { height, ...shape }, makeup, freckles, tattoo, jewelry } = makeoverOf(slug, look)
  const asked = look.head?.hairstyle ?? 'signature', style = asked === 'signature' ? SIGNATURE[slug] : asked
  const owner = OWNERS[style]
  return {
    wig: style === 'bald' || style === 'buzz' ? null : style,
    cropped: style === 'buzz' || SHOWS_SCALP.has(style),
    hair: owner ? { dyes: dyesFor(owner, look).get('hair') ?? [] } : { tint: look.hair },
    size: 1 + height / 10 * HEIGHT,
    shape: Object.fromEntries(Object.entries(shape).map(([name, value]) => [name, value / 10])),
    over: {
      face: [...freckles ? [`${slug}-freckles.webp`] : [], ...makeup === 'none' ? [] : [`${slug}-makeup-${makeup}.webp`]],
      tattoo: tattoo ? [`${slug}-tattoo.webp`] : [],
    },
    eyeshadow: makeup === 'none' ? null : makeup === 'signature' ? OWN_EYESHADOW[slug] : EYESHADOW[makeup],
    jewelry,
  }
}

/** Lay a clear picture over opaque pixels, in place, from one pixel up to another. */
export function layOver(pixels: Uint8Array, over: Uint8ClampedArray | Uint8Array, from = 0, to = pixels.length / 4) {
  for (let i = from * 4; i < to * 4; i += 4) {
    const share = over[i + 3]! / 255
    if (!share) continue
    for (let c = i; c < i + 3; c++) pixels[c] = pixels[c]! + (over[c]! - pixels[c]!) * share
  }
}
