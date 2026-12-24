// The sisters in the hall dance to whatever is playing (Conductor
// resonance-worlds t-013). The choreography is packages/choreography; this
// mounts it beside the other music effects, on the same ears, and hands each
// sister's pose to her own model. With no steady tempo, or with sound effects
// off or reduced, they idle as they always did.
import { SISTERS_DANCE, Troupe } from '../../../packages/choreography/index.ts'
import type { EffectRack } from '../../../packages/resonance/index.ts'
import type { CompanionFigures } from './companionFigures.ts'

export type SistersDance = {
  /** How big they dance, 0 (not at all) to 1; null follows the strength each person sets for all music effects. */
  intensity: number | null
  /** The dancing itself, for a booth to build on (residentDjs.ts). */
  readonly troupe: Troupe
  dispose(): void
}
export function mountSistersDance(rack: EffectRack, figures: CompanionFigures, canvas: HTMLCanvasElement): SistersDance {
  const troupe = new Troupe()
  let shown = '', own: number | null = null
  const unmount = rack.mount(SISTERS_DANCE, ({ sound, profile, deltaMs }) => {
    troupe.settings.intensity = own ?? profile.strength
    troupe.update(sound, profile.reacting, deltaMs)
    const now = troupe.dancing > 0.5 ? 'dancing' : 'idle'
    if (now !== shown) { shown = now; canvas.dataset.sisters = now }
  })
  figures.danceWith(troupe)
  return {
    troupe,
    get intensity() { return own }, set intensity(next) { own = next },
    dispose() { unmount(); figures.danceWith(null) },
  }
}
