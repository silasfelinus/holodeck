// Both sisters on one count (Conductor resonance-worlds t-013). Each dances
// her own way; now and then they fall into step, one the mirror of the other,
// or one answers what the other just did.
import type { Resonance } from '../resonance/engine.ts'
import { DanceClock } from './clock.ts'
import { Dancer, chance, mirrored } from './dancer.ts'
import type { Phrase } from './dancer.ts'
import type { Moment, Slug } from './moves.ts'
import type { Pose } from './pose.ts'

/** A person's own setting, for a saved profile to keep. */
export type DanceSettings = {
  /** How big and how wild, 0 to 1; 0 is no dancing at all. */
  intensity: number
}
export const DANCE_DEFAULTS: DanceSettings = { intensity: 0.75 }

/** The chance that a phrase is danced together. */
const TOGETHER = 0.4

/** Any number of dancers on one clock. The first of them leads: when they are in step it is her phrase, and every second one mirrors it. */
export class Company {
  settings: DanceSettings = { ...DANCE_DEFAULTS }
  readonly clock = new DanceClock()
  /** They are in step for this phrase. */
  together = false
  protected readonly all: readonly Dancer[]
  private readonly random: () => number
  private level = 0.4
  private lift = 0
  private build = 0
  private allowed = 0
  private marked = -Infinity

  constructor(all: readonly Dancer[], seed: number) {
    if (!all.length) throw new RangeError('a company needs a dancer')
    this.all = all; this.random = chance(seed)
  }
  /** How much of their movement is dancing, 0 to 1; the rest is what they do anyway. */
  get dancing() { const t = this.clock.dancing * this.allowed; return t * t * (3 - 2 * t) }
  /** How big the dancing is now, 0 to 1. */
  get size() { return this.level }

  /** Once a frame. `reacting` is false when sound effects are off or reduced. */
  update(sound: Resonance, reacting: boolean, deltaMs: number) {
    const delta = Math.max(0, Math.min(250, Number.isFinite(deltaMs) ? deltaMs : 0)), { clock, all } = this
    const intensity = Math.max(0, Math.min(1, Number.isFinite(this.settings.intensity) ? this.settings.intensity : DANCE_DEFAULTS.intensity))
    this.allowed = Math.max(0, Math.min(1, this.allowed + (reacting && intensity > 0 ? delta : -delta) / 700))
    clock.update(sound, delta)
    if (!this.dancing) { if (!clock.dancing) for (const d of all) d.rest(); return }
    this.lift = Math.max(0, this.lift - delta / 16000)
    const want = Math.max(0, Math.min(1, (0.12 + 0.88 * sound.intensity + 0.3 * this.lift) * (0.3 + 0.95 * intensity)))
    this.level += (want - this.level) * (1 - Math.exp(-delta / (want > this.level ? 900 : 2600)))
    const { count } = clock, lead = all[0]!
    const dropped = sound.events.includes('drop'), moved = sound.events.includes('section')
    if ((dropped || moved) && clock.dancing > 0.6) {
      // A drop is as big as it gets, whatever came just before it.
      if (dropped) { this.lift = 1; this.level = Math.max(this.level, 0.8 * Math.min(1, 0.3 + 0.95 * intensity)) }
      const beat = Math.round(count), start = Math.max(beat, count)
      if (dropped) clock.mark()
      // A drop is also a new part of the song a moment later: that is one event, not two.
      if (beat - this.marked >= 8) {
        this.marked = beat
        for (const d of all) d.refresh(beat, this.level)
        // The mark of the moment comes at once; the new moves with the next bar, under it.
        this.plan(Math.round(count + (clock.toBar < 0.6 ? clock.toBar + 4 : clock.toBar)))
        if (!dropped) {
          const { moment, flip } = lead.flourish(start, this.level)
          for (const [i, d] of all.entries()) if (i) this.answer(d, start, moment, i % 2 ? !flip : flip)
        }
      }
      if (dropped) for (const d of all) d.drop(start)
    } else if (count > lead.until - 1.05) this.plan(lead.until > count - 4 ? lead.until : Math.floor(count))
    const build = Math.max(0, Math.min(1, (sound.build - 0.2) / 0.7))
    this.build += (build - this.build) * (1 - Math.exp(-delta / 260))
    for (const d of all) d.update(count, this.level, this.build, sound.hitMid)
  }
  /** In step, all of them; otherwise she waits, and answers. */
  private answer(dancer: Dancer, start: number, moment: Moment, flip: boolean) {
    if (this.together && dancer.knows([moment])) dancer.flourish(start, this.level, moment, flip)
    else dancer.flourish(start + (this.random() < 0.5 ? 4 : 0), this.level)
  }
  private plan(start: number) {
    const { all, clock } = this, lead = all[0]!, mine = lead.compose(start, this.level)
    // Seldom twice running: it is worth seeing because it passes.
    this.together = this.random() < (this.together ? TOGETHER / 5 : TOGETHER)
    const moves = mine.flatMap(e => [e.lower, e.upper])
    const phrases = all.map((dancer, i): Phrase => {
      if (!i) return mine
      if (!this.together || !dancer.knows(moves)) return dancer.compose(start, this.level)
      dancer.note(mine, start)
      return i % 2 ? mirrored(mine) : mine
    })
    const extra = this.toBarFrom(start)
    for (const [i, dancer] of all.entries()) dancer.dance(phrases[i]!, start, extra, clock.pace)
  }
  /** Where the bar turns out to begin elsewhere, the last eight makes up the difference. */
  private toBarFrom(start: number) {
    const bar = this.clock.count + this.clock.toBar
    return Math.round(((bar - start) % 4 + 4) % 4) % 4
  }
}

/** The two sisters. Serendipity leads. */
export class Troupe extends Company {
  readonly dancers: Record<Slug, Dancer>
  constructor(seed = Math.floor(Math.random() * 2 ** 31)) {
    const serendipity = new Dancer('serendipity', seed ^ 0x5e4e), sabrina = new Dancer('sabrina', seed ^ 0x5ab4)
    super([serendipity, sabrina], seed)
    this.dancers = { serendipity, sabrina }
  }
  pose(slug: Slug): Pose { return this.dancers[slug].pose }
}
