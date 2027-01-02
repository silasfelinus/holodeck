// What Debbie is wearing besides her costume. Purely cosmetic: nothing that
// moves her, scores her or stops her ever reads this.
import type { Coat } from './machine-piece.ts'

export type MessState = {
  mud: number; slime: number; soap: number; wet: number
  /** Blow-dried hair, 1 is enormous. */
  puff: number
}
export type MessWord = 'muddy' | 'slimy' | 'soapy' | 'wet' | 'enormous hair'
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const amountOf = (n: number) => Number.isFinite(n) ? clamp(n) : 0
// Seconds for a full coat to go by itself.
const FADE = { soap: 7, wet: 26, puff: 20 }

export class DebbieMess {
  private now: MessState = { mud: 0, slime: 0, soap: 0, wet: 0, puff: 0 }
  get state(): Readonly<MessState> { return this.now }
  /** True when there is nothing to draw. */
  get clean() { return Object.values(this.now).every(n => n < .005) }

  /** One helping. Dirt builds up in layers; water takes layers off. */
  add(coat: Coat, amount = .35) {
    const m = this.now, n = amountOf(amount)
    if (coat === 'water') {
      m.mud = clamp(m.mud - n); m.slime = clamp(m.slime - n)
      m.soap = clamp(m.soap - n * 1.6)
      m.wet = clamp(m.wet + n * 1.5)
      m.puff = clamp(m.puff - n * 2)
      return
    }
    m[coat] = clamp(m[coat] + n)
    if (coat === 'soap') m.puff = clamp(m.puff - n)
  }
  /** Whatever a machine just did to her. */
  take({ what, amount }: { what: Coat | 'scrub' | 'dry'; amount: number }) {
    if (what === 'scrub') this.scrub(amount)
    else if (what === 'dry') this.dry(amount)
    else this.add(what, amount)
  }
  /** Brushes loosen dirt but never finish the job: that takes water. */
  scrub(amount: number) {
    const n = amountOf(amount)
    for (const dirt of ['mud', 'slime'] as const) if (this.now[dirt] > .25) this.now[dirt] = Math.max(.25, this.now[dirt] - n)
  }
  /** A blow dryer. Wetness goes first, and what it does to her hair is not subtle. */
  dry(amount: number) {
    const m = this.now, n = amountOf(amount), before = m.wet
    m.wet = clamp(m.wet - n)
    m.soap = clamp(m.soap - n * .5)
    m.puff = clamp(m.puff + (before - m.wet) * .5 + (m.wet < .5 ? n * .9 : 0))
  }
  step(seconds: number) {
    const dt = Number.isFinite(seconds) ? Math.min(.25, Math.max(0, seconds)) : 0
    for (const key of ['soap', 'wet', 'puff'] as const) this.now[key] = clamp(this.now[key] - dt / FADE[key])
  }
  reset() { this.now = { mud: 0, slime: 0, soap: 0, wet: 0, puff: 0 } }

  /** The same state in words, for the status line and for reduced effects. */
  get words(): MessWord[] {
    const { mud, slime, soap, wet, puff } = this.now
    const words: [number, MessWord][] = [[mud, 'muddy'], [slime, 'slimy'], [soap, 'soapy'], [wet, 'wet'], [puff, 'enormous hair']]
    return words.filter(([n]) => n > .12).map(([, word]) => word)
  }
}

type Point = readonly [x: number, y: number, z: number]
/** Only the water counts. Standing on, or leaning against, the glass does not. */
export function inBowlWater(at: Point, bowl: { center: Point; inner: number; surface: number }): boolean {
  const [x, y, z] = [at[0] - bowl.center[0], at[1] - bowl.center[1], at[2] - bowl.center[2]]
  return Math.hypot(x, y, z) < bowl.inner && at[1] < bowl.surface
}
