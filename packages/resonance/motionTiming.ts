// When motion lets go of its light (Conductor resonance-worlds t-006, t-008):
// at once, on the beat of the music, or on a gentle beat of its own that needs
// no music at all.
import type { Resonance } from './engine.ts'
import type { MarkKind, MotionMark } from './motion.ts'

export const HAND_TIMINGS = ['beat', 'free', 'inner'] as const
export type HandTiming = typeof HAND_TIMINGS[number]
/** A slow heart. */
export const INNER_BPM = 66
/** Nothing waits longer than this for its beat. */
export const LONGEST_WAIT_MS = 1000
/** What can wait for a beat. A foot, a hand that points and hands that come together are answered at once. */
const WAITS: ReadonlySet<MarkKind> = new Set(['apart', 'circle', 'dance-step'])

export class MotionBeat {
  /** There is a beat to go by. */
  on = false
  /** 0 to 1 from one beat to the next, and beats counted. */
  phase = 0
  count = 0
  /** True on the frame of a beat. */
  struck = false
  /** 0..1, softest between two beats: for a size or a width, never for the light of a whole view. */
  swell = 0
  private heard = 0
  private inner = 0
  private readonly waiting: { mark: MotionMark; ms: number }[] = []
  private readonly out: MotionMark[] = []

  /** Once a frame; the answer is what happens now, at the place where it was done. */
  update(sound: Resonance, timing: HandTiming, marks: readonly MotionMark[], deltaMs: number): readonly MotionMark[] {
    const delta = Math.max(0, Math.min(250, Number.isFinite(deltaMs) ? deltaMs : 0))
    this.struck = false
    if (timing === 'inner') {
      this.on = true
      const before = Math.floor(this.inner)
      this.inner += delta / 60000 * INNER_BPM
      this.phase = this.inner % 1
      if (Math.floor(this.inner) !== before) { this.struck = true; this.count++ }
    } else {
      this.on = timing === 'beat' && sound.bpm !== null && sound.beatSure > 0.35 && sound.active > 0.3
      this.phase = this.on ? sound.beatPhase : 0
      if (this.on && sound.beatCount !== this.heard) { this.struck = true; this.count++ }
    }
    this.heard = sound.beatCount
    this.swell = this.on ? (0.5 + 0.5 * Math.cos(this.phase * Math.PI * 2)) ** 1.5 : 0
    const { out, waiting } = this
    out.length = 0
    for (const mark of marks) if (this.on && !this.struck && WAITS.has(mark.kind)) waiting.push({ mark, ms: 0 }); else out.push(mark)
    // On the beat everything that waits goes together, but only the last of each kind from each: a held-up queue would come out as one flash.
    if (this.struck || !this.on) {
      waiting.forEach(({ mark }, i) => { if (!waiting.slice(i + 1).some(w => w.mark.kind === mark.kind && w.mark.who === mark.who) && !out.some(o => o.kind === mark.kind && o.who === mark.who)) out.push(mark) })
      waiting.length = 0
    } else for (let i = 0; i < waiting.length; i++) if ((waiting[i]!.ms += delta) > LONGEST_WAIT_MS) { out.push(waiting[i]!.mark); waiting.splice(i--, 1) }
    return out
  }
  reset() { this.waiting.length = 0; this.on = false; this.swell = 0 }
}
