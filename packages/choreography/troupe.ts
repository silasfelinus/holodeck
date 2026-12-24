// Both sisters on one count (Conductor resonance-worlds t-013). Each dances
// her own way; now and then they fall into step, one the mirror of the other,
// or one answers what the other just did.
import type { Resonance } from '../resonance/engine.ts'
import { DanceClock } from './clock.ts'
import { Dancer, chance, mirrored } from './dancer.ts'
import type { Slug } from './moves.ts'
import type { Pose } from './pose.ts'

/** A person's own setting, for a saved profile to keep. */
export type DanceSettings = {
  /** How big and how wild, 0 to 1; 0 is no dancing at all. */
  intensity: number
}
export const DANCE_DEFAULTS: DanceSettings = { intensity: 0.75 }

/** The chance that a phrase is danced together. */
const TOGETHER = 0.4

export class Troupe {
  settings: DanceSettings = { ...DANCE_DEFAULTS }
  readonly clock = new DanceClock()
  readonly dancers: Record<Slug, Dancer>
  /** They are in step for this phrase. */
  together = false
  private readonly random: () => number
  private level = 0.4
  private lift = 0
  private build = 0
  private allowed = 0
  private marked = -Infinity

  constructor(seed = Math.floor(Math.random() * 2 ** 31)) {
    this.random = chance(seed)
    this.dancers = { serendipity: new Dancer('serendipity', seed ^ 0x5e4e), sabrina: new Dancer('sabrina', seed ^ 0x5ab4) }
  }
  /** How much of their movement is dancing, 0 to 1; the rest is what they do anyway. */
  get dancing() { const t = this.clock.dancing * this.allowed; return t * t * (3 - 2 * t) }
  /** How big the dancing is now, 0 to 1. */
  get size() { return this.level }
  pose(slug: Slug): Pose { return this.dancers[slug].pose }

  /** Once a frame. `reacting` is false when sound effects are off or reduced. */
  update(sound: Resonance, reacting: boolean, deltaMs: number) {
    const delta = Math.max(0, Math.min(250, Number.isFinite(deltaMs) ? deltaMs : 0)), { clock } = this
    const intensity = Math.max(0, Math.min(1, Number.isFinite(this.settings.intensity) ? this.settings.intensity : DANCE_DEFAULTS.intensity))
    this.allowed = Math.max(0, Math.min(1, this.allowed + (reacting && intensity > 0 ? delta : -delta) / 700))
    clock.update(sound, delta)
    if (!this.dancing) { if (!clock.dancing) for (const d of Object.values(this.dancers)) d.rest(); return }
    this.lift = Math.max(0, this.lift - delta / 16000)
    const want = Math.max(0, Math.min(1, (0.12 + 0.88 * sound.intensity + 0.3 * this.lift) * (0.3 + 0.95 * intensity)))
    this.level += (want - this.level) * (1 - Math.exp(-delta / (want > this.level ? 900 : 2600)))
    const { count } = clock, { serendipity, sabrina } = this.dancers
    const dropped = sound.events.includes('drop'), moved = sound.events.includes('section')
    if ((dropped || moved) && clock.dancing > 0.6) {
      // A drop is as big as it gets, whatever came just before it.
      if (dropped) { this.lift = 1; this.level = Math.max(this.level, 0.8 * Math.min(1, 0.3 + 0.95 * intensity)) }
      const beat = Math.round(count), start = Math.max(beat, count)
      if (dropped) clock.mark()
      // A drop is also a new part of the song a moment later: that is one event, not two.
      if (beat - this.marked >= 8) {
        this.marked = beat
        for (const d of [serendipity, sabrina]) d.refresh(beat, this.level)
        // The mark of the moment comes at once; the new moves with the next bar, under it.
        this.plan(Math.round(count + (clock.toBar < 0.6 ? clock.toBar + 4 : clock.toBar)))
        if (!dropped) {
          const moment = serendipity.flourish(start, this.level)
          // In step, both; otherwise she waits, and answers.
          if (this.together) sabrina.flourish(start, this.level, moment.moment, !moment.flip); else sabrina.flourish(start + (this.random() < 0.5 ? 4 : 0), this.level)
        }
      }
      if (dropped) for (const d of [serendipity, sabrina]) d.drop(start)
    } else if (count > serendipity.until - 1.05) this.plan(serendipity.until > count - 4 ? serendipity.until : Math.floor(count))
    const build = Math.max(0, Math.min(1, (sound.build - 0.2) / 0.7))
    this.build += (build - this.build) * (1 - Math.exp(-delta / 260))
    for (const d of [serendipity, sabrina]) d.update(count, this.level, this.build, sound.hitMid)
  }
  private plan(start: number) {
    const { dancers: { serendipity, sabrina }, clock } = this
    const mine = serendipity.compose(start, this.level)
    // Seldom twice running: it is worth seeing because it passes.
    this.together = this.random() < (this.together ? TOGETHER / 5 : TOGETHER)
    const hers = this.together ? mirrored(mine) : sabrina.compose(start, this.level)
    if (this.together) sabrina.note(mine, start)
    const extra = this.toBarFrom(start)
    serendipity.dance(mine, start, extra, clock.pace); sabrina.dance(hers, start, extra, clock.pace)
  }
  /** Where the bar turns out to begin elsewhere, the last eight makes up the difference. */
  private toBarFrom(start: number) {
    const bar = this.clock.count + this.clock.toBar
    return Math.round(((bar - start) % 4 + 4) % 4) % 4
  }
}
