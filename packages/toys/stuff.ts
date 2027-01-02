// What each toy is made of: how heavy it is, how well it bounces, how it grips the floor
// and what it sounds like when it is knocked. Something that is not listed is middling
// plastic, so a new toy works before anybody has thought about it. Pure numbers; metres,
// kilograms, seconds.
import type { ItemId } from './items.ts'

export type Voice = 'rubber' | 'wood' | 'plastic' | 'metal' | 'soft'
export type Stuff = {
  weight: number
  /** How much of a knock comes back, 0 to 1. */
  springs: number
  /** How fast the floor stops it, as a share of its speed each second. */
  grip: number
  /** The steepest slope it lies still on, as rise over run. */
  holds: number
  /** Slower than this on the floor and it has stopped. */
  still: number
  voice: Voice
  /** Round enough to roll, and to be turned by the floor under it. */
  rolls?: true
}
export const PLAIN: Stuff = { weight: 1, springs: 0.46, grip: 7, holds: 1.34, still: 0.35, voice: 'plastic' }
/** Superballs are always on their way somewhere; balls.ts has the rest of them. */
export const RUBBER = { weight: 0.045, springs: 0.92, big: 5 }
export const CAT = { weight: 3.5, springs: 0.35 }

const MADE: Partial<Record<string, Partial<Stuff>>> = {
  superball: { weight: 1.4 }, laser: { weight: 1.1, voice: 'metal' }, cat: { weight: 2.6, voice: 'metal' },
  trampoline: { weight: 4, springs: 0.6 }, dancefloor: { weight: 2.2 }, plunger: { weight: 0.6 },
  deck: { weight: 0.1, springs: 0.12, voice: 'soft' },
  'juggling-ball': { weight: 0.16, springs: 0.42, grip: 3, holds: 0.03, still: 0.07, voice: 'soft', rolls: true },
  'juggling-club': { weight: 0.24, springs: 0.5, grip: 2.4, holds: 0.3, still: 0.1, voice: 'wood' },
  'juggling-torch': { weight: 0.3, springs: 0.4, grip: 2.8, holds: 0.35, still: 0.1, voice: 'metal' },
  'magic-hat': { weight: 0.35, springs: 0.3, voice: 'soft' }, 'stage-puffer': { weight: 0.3, voice: 'metal' },
  sparkler: { weight: 0.12, voice: 'metal' }, rainbow: { weight: 0.18, voice: 'wood' }, poi: { weight: 0.3, voice: 'soft' },
  confetti: { weight: 0.9 }, bubbles: { weight: 0.3 }, 'bubble-gun': { weight: 0.3 }, butterfly: { weight: 0.25, voice: 'metal' }, boomerang: { weight: 0.14, voice: 'wood' },
} satisfies Partial<Record<ItemId, Partial<Stuff>>>
const made = new Map<string, Stuff>()
export function stuffOf(id: string): Stuff {
  let one = made.get(id)
  if (!one) made.set(id, one = { ...PLAIN, ...MADE[id] })
  return one
}
