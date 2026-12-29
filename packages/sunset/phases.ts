// Atmospheric mood is a slow layer over the selected cabana palette, not
// another audio analyser or a replacement for the rare-event director.
import { mixLight } from './isotopes.ts'
import type { Light } from './isotopes.ts'
import type { Resonance } from '../resonance/engine.ts'

export const PHASES = {
  'golden-hour': { bands: [[1, .84, .49], [1, .60, .25], [.96, .39, .30], [.61, .23, .48], [.19, .27, .52]], sun: [1, .86, .60], shade: [.78, .55, .57] },
  'critical-mass': { bands: [[1, .55, .14], [1, .25, .12], [.89, .08, .27], [.48, .09, .48], [.14, .10, .31]], sun: [1, .54, .21], shade: [.72, .36, .62] },
  'half-life': { bands: [[.76, .94, .41], [.42, .70, .36], [.12, .53, .52], [.18, .26, .54], [.24, .10, .38]], sun: [.90, .95, .45], shade: [.46, .64, .72] },
  transfiguration: { bands: [[1, .90, .80], [1, .65, .79], [.66, .40, .94], [.36, .59, .91], [.25, .77, .79]], sun: [1, .89, .94], shade: [.70, .60, .93] },
  afterglow: { bands: [[.60, .39, .45], [.42, .24, .46], [.25, .18, .43], [.13, .14, .34], [.12, .21, .37]], sun: [.74, .53, .55], shade: [.40, .37, .65] },
  'beautiful-catastrophe': { bands: [[1, .80, .42], [1, .41, .62], [.88, .22, .87], [.45, .24, .73], [.35, .77, .68]], sun: [1, .81, .82], shade: [.68, .52, .87] },
} satisfies Record<string, Light>
export type PhaseId = keyof typeof PHASES
type Signal = Pick<Resonance, 'active' | 'intensity' | 'build' | 'noteSure' | 'height' | 'events'>

export class SunsetPhases {
  phase: PhaseId = 'golden-hour'
  private candidate: PhaseId = this.phase
  private held = 0
  private spectacle = 0
  private cooldown = 0
  private previousMusic = false
  private tint: Light = PHASES['golden-hour']
  private weight = 0
  private elapsed = 0

  /** Only a sustained passage changes phase; a rise at high energy can hold
   * Beautiful Catastrophe briefly, with a full minute before it can recur.
   */
  step(sound: Signal, dt: number, reacting: boolean, reduced: boolean, strength = 1) {
    dt = Math.max(0, Math.min(0.25, dt))
    const active = reacting && sound.active > 0.5
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.spectacle = Math.max(0, this.spectacle - dt)
    if (!reacting || reduced) this.spectacle = 0
    if (active) this.previousMusic = true
    if (active && !reduced && !this.cooldown && sound.intensity >= .72 &&
        sound.events.some(e => e === 'crescendo' || e === 'drop')) {
      this.spectacle = 12; this.cooldown = 72
    }
    const target: PhaseId = !active
      ? this.previousMusic ? 'afterglow' : 'golden-hour'
      : this.spectacle > 0 ? 'beautiful-catastrophe'
      : sound.intensity > .72 || sound.build > .70 ? 'critical-mass'
      : sound.noteSure > .65 && sound.height > .55 ? 'transfiguration'
      : sound.intensity < .35 ? 'half-life' : 'golden-hour'
    if (target !== this.candidate) { this.candidate = target; this.held = 0 }
    else this.held += dt
    if (this.held >= 3) this.phase = this.candidate
    this.elapsed += dt
    if (this.elapsed < .2) return
    const blend = 1 - Math.exp(-this.elapsed / 5); this.elapsed = 0
    this.tint = mixLight(this.tint, PHASES[this.phase], blend)
    // A maximum 18% per-channel difference from the original cabana light.
    // The same gentle ease is used when reducing intensity or switching off.
    const level = reacting && !reduced ? Math.max(0, Math.min(1, strength)) : 0
    const targetWeight = this.previousMusic ? .18 * level : 0
    this.weight += (targetWeight - this.weight) * blend
  }

  light(base: Light): Light { return mixLight(base, this.tint, this.weight) }
}
