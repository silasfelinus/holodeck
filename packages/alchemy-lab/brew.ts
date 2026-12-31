// The cauldron. It takes exactly two globes and gives one answer, always the same one. What was
// made is written down the moment the second globe goes in, so leaving, falling asleep or taking
// the headset off in the middle of the show never costs anybody a discovery.
import type { MixResult } from './rules/engine.ts'

/** Seconds from the second splash to the answer, and how long the answer stays. */
export const BREWING = 1.7, SHOWING = 7
export type Brew = { stage: 'empty' } | { stage: 'one'; first: string; t: number } | { stage: 'brewing' | 'showing'; first: string; second: string; result: MixResult; t: number }
export type BrewNews = 'answer' | 'done'

export class Cauldron {
  now: Brew = { stage: 'empty' }
  /** Whether a globe that comes in now is taken. While two are boiling a third is not. */
  get open() { return this.now.stage !== 'brewing' }
  /** A globe has gone in. False: it was not taken, and nothing about the brew has changed. */
  add(element: string, mix: (first: string, second: string) => MixResult): boolean {
    const { now } = this
    if (now.stage === 'brewing') return false
    if (now.stage !== 'one') { this.now = { stage: 'one', first: element, t: 0 }; return true }
    this.now = { stage: 'brewing', first: now.first, second: element, result: mix(now.first, element), t: 0 }
    return true
  }
  /** Thinks better of the first one. */
  takeBack(): string | null { if (this.now.stage !== 'one') return null; const { first } = this.now; this.now = { stage: 'empty' }; return first }
  update(seconds: number): BrewNews | null {
    const { now } = this
    if (now.stage === 'empty') return null
    now.t += seconds
    if (now.stage === 'brewing' && now.t >= BREWING) { this.now = { ...now, stage: 'showing', t: 0 }; return 'answer' }
    if (now.stage === 'showing' && now.t >= SHOWING) { this.now = { stage: 'empty' }; return 'done' }
    return null
  }
  /** 0 to 1 while two are boiling. */
  get heat() { return this.now.stage === 'brewing' ? Math.min(1, this.now.t / BREWING) : 0 }
}
