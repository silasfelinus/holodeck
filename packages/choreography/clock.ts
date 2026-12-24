// Counting along (Conductor resonance-worlds t-013). The engine predicts beats
// and corrects itself in small jumps, which a body must not show, so she keeps
// a count of her own that runs smoothly and is steered onto the music's. It
// also decides how a tempo is danced: a fast song at half its beats, a very
// slow one at each of them.
import type { Resonance } from '../resonance/engine.ts'
import { PITCHES } from '../resonance/pitch.ts'

/** Counts a minute a body moves well at; a faster song is counted in halves. */
export const FASTEST = 146
export const SLOWEST = 56
/** How sure of the tempo the engine must be before she starts, and before she stops. */
const SURE = 0.36
const UNSURE = 0.24
/** Milliseconds: sure this long to begin, unsure this long to go back to idling. */
const BEGIN = 1200
const COAST = 6000

/** Where the bar begins: chords change and the low end lands there more than anywhere else. */
class BarFinder {
  private readonly votes = [0, 0, 0, 0]
  private readonly before = new Float32Array(PITCHES)
  private low = 0
  /** The beat, 0 to 3, that a bar seems to begin on, and by how much it leads. */
  first = 0
  lead = 0
  hear(sound: Resonance) { this.low = Math.max(this.low, sound.hitLow) }
  beat(count: number, sound: Resonance) {
    let change = 0
    for (let i = 0; i < PITCHES; i++) { change += Math.abs(sound.chroma[i]! - this.before[i]!); this.before[i] = sound.chroma[i]! }
    for (let i = 0; i < 4; i++) this.votes[i]! *= 0.985
    // What rings when a beat is counted has just been struck: weigh its notes, a little its drum.
    this.votes[((count % 4) + 4) % 4]! += Math.min(1, change / 5) * sound.noteSure + 0.12 * this.low
    this.low = 0
    const best = this.votes.indexOf(Math.max(...this.votes)), rest = this.votes.filter((_, i) => i !== best)
    this.lead = this.votes[best]! - Math.max(...rest)
    this.first = best
  }
  reset() { this.votes.fill(0); this.before.fill(0); this.lead = 0; this.low = 0 }
}

export class DanceClock {
  /** Counts since she began; never runs backwards. */
  count = 0
  /** Counts a minute now. */
  pace = 0
  /** 0 idling, 1 dancing: eases as the tempo is found and lost. */
  dancing = 0
  /** Counts from here to the start of a bar, 0 to just under 4. */
  get toBar() { return ((this.bar - this.count) % 4 + 4) % 4 }
  private bar = 0
  private beats = 0
  private half = false
  private sure = 0
  private lost = 0
  private keen = false
  private lastBeat = -1
  private readonly bars = new BarFinder()

  update(sound: Resonance, deltaMs: number) {
    const certain = sound.bpm !== null && sound.active > 0.3 && sound.beatSure >= (this.keen ? UNSURE : SURE)
    if (certain) { this.sure += deltaMs; this.lost = 0 } else { this.lost += deltaMs; this.sure = 0 }
    if (sound.active < 0.3 && this.lost > 700) this.keen = false
    if (!this.keen && this.sure >= BEGIN) { this.keen = true; this.begin(sound) }
    else if (this.keen && this.lost >= COAST) this.keen = false
    this.dancing = Math.max(0, Math.min(1, this.dancing + (this.keen ? deltaMs / 1100 : -deltaMs / 1300)))
    if (!this.keen && !this.dancing) { this.bars.reset(); return }

    const bpm = sound.bpm
    if (certain && bpm !== null) {
      // Halved or not, with room between, so a tempo near the edge does not flicker.
      if (!this.half && bpm > FASTEST) this.half = true
      else if (this.half && bpm < FASTEST - 14) this.half = false
      const pace = this.half ? bpm / 2 : bpm
      this.pace += (pace - this.pace) * Math.min(1, deltaMs / 350)
    }
    let step = this.pace * deltaMs / 60000
    if (certain) {
      const beat = sound.beatCount
      this.bars.hear(sound)
      if (beat !== this.lastBeat) { if (beat < this.lastBeat) this.bars.reset(); this.lastBeat = beat; this.beats++; this.bars.beat(this.beats, sound) }
      // Steer: a quarter faster or slower at most, which nobody sees.
      const here = this.half ? (this.count * 2) % 1 : this.count % 1
      const off = (sound.beatPhase - here + 1.5) % 1 - 0.5
      step *= 1 + Math.max(-0.25, Math.min(0.25, off * 1.6))
      if (this.bars.lead > 1.2 && this.lastBeat >= 0) this.bar = this.barAt()
    }
    this.count += step
  }
  /** The nearest count to now that begins a bar, as the chords have it. */
  private barAt() {
    const into = ((this.beats - this.bars.first) % 4 + 4) % 4
    const here = this.half ? Math.floor(this.count * 2) / 2 : Math.floor(this.count)
    return this.half ? Math.round(here - into / 2) : here - into
  }
  private begin(sound: Resonance) {
    this.half = sound.bpm! > FASTEST
    this.pace = this.half ? sound.bpm! / 2 : sound.bpm!
    if (this.dancing > 0.1) return
    this.count = Math.floor(this.count) + 4 + (this.half ? sound.beatPhase / 2 : sound.beatPhase)
    this.bar = Math.floor(this.count)
    this.lastBeat = sound.beatCount
  }
  /** The music just moved on: that beat is the first of a bar, whatever was thought before. */
  mark() { this.bar = Math.round(this.count) }
}
