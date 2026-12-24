// The sisters in the hall dance to whatever is playing (Conductor
// resonance-worlds t-013). The choreography is packages/choreography; this
// mounts it beside the other music effects, on the same ears, and hands each
// sister's pose to her own model. With no steady tempo, or with sound effects
// off or reduced, they idle as they always did.
import { SISTERS_DANCE, Troupe } from '../../../packages/choreography/index.ts'
import type { DanceSettings } from '../../../packages/choreography/index.ts'
import type { EffectRack } from '../../../packages/resonance/index.ts'
import type { CompanionFigures } from './companionFigures.ts'

export type SistersDance = {
  /** A person's own intensity, 0 (none) to 1; a saved profile sets it here. */
  settings: DanceSettings
  dispose(): void
}
export function mountSistersDance(rack: EffectRack, figures: CompanionFigures, canvas: HTMLCanvasElement): SistersDance {
  const troupe = new Troupe()
  let shown = ''
  const unmount = rack.mount(SISTERS_DANCE, ({ sound, profile, deltaMs }) => {
    troupe.update(sound, profile.reacting, deltaMs)
    const now = troupe.dancing > 0.5 ? 'dancing' : 'idle'
    if (now !== shown) { shown = now; canvas.dataset.sisters = now }
  })
  figures.danceWith(troupe)
  return {
    get settings() { return troupe.settings }, set settings(next) { troupe.settings = { ...next } },
    dispose() { unmount(); figures.danceWith(null) },
  }
}
