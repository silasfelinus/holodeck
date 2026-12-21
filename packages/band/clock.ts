// One beat for the whole band (owner direction 2026-12-21: "All instruments
// should be able to be set for auto and play off the same beat"). Pure time
// arithmetic, renderer and audio neutral: the client schedules Web Audio
// events from these step times, and the looper and the sax trainer quantize
// against the same grid. A step is a sixteenth note.

export const STEPS_PER_BEAT = 4
export const MIN_BPM = 50
export const MAX_BPM = 200
export const MAX_SWING = 0.5

export type Transport = {
  /** Quarter-note beats a minute. */
  bpm: number
  /** Beats in a bar: 3 (waltz time) or 4. */
  beatsPerBar: 3 | 4
  /** 0 is straight; 0.5 pushes every second sixteenth half a step late. */
  swing: number
}

export const clampBpm = (bpm: number) => Math.round(Math.min(MAX_BPM, Math.max(MIN_BPM, Number.isFinite(bpm) ? bpm : 100)))
export const clampSwing = (swing: number) => Math.round(Math.min(MAX_SWING, Math.max(0, Number.isFinite(swing) ? swing : 0)) * 100) / 100

/** Seconds in one step at this tempo, before swing. */
export const stepSeconds = (transport: Pick<Transport, 'bpm'>) => 60 / transport.bpm / STEPS_PER_BEAT
export const stepsPerBar = (transport: Pick<Transport, 'beatsPerBar'>) => transport.beatsPerBar * STEPS_PER_BEAT

/** When step `step` sounds, for a clock whose step 0 sounded at `origin` seconds. */
export function stepTime(origin: number, step: number, transport: Transport): number {
  const length = stepSeconds(transport)
  const swung = step % 2 === 1 || step % 2 === -1 ? transport.swing * length : 0
  return origin + step * length + swung
}

/** The step whose (unswung) slot holds `time`; may be negative before the origin. */
export function stepAt(origin: number, time: number, transport: Transport): number {
  return Math.floor((time - origin) / stepSeconds(transport) + 1e-9)
}

/** Fractional position in steps, unswung: drives playheads and the trainer highway. */
export function stepPosition(origin: number, time: number, transport: Transport): number {
  return (time - origin) / stepSeconds(transport)
}

/**
 * Steps that sound in [from, to): the scheduler asks this each frame with a
 * short look-ahead window, so every step is scheduled exactly once however
 * the frames fall.
 */
export function stepsDue(origin: number, from: number, to: number, transport: Transport): number[] {
  if (!(to > from)) return []
  const out: number[] = []
  // A swung step sounds up to half a step late, so start one step early.
  for (let step = Math.max(0, stepAt(origin, from, transport) - 1); ; step++) {
    const at = stepTime(origin, step, transport)
    if (at >= to) break
    if (at >= from) out.push(step)
    if (out.length > 4096) break
  }
  return out
}

/**
 * A new origin that keeps the band at the same place in the song when the
 * tempo changes mid-play, so a tempo nudge never skips or repeats a step.
 */
export function retime(origin: number, now: number, from: Transport, to: Transport): number {
  const position = stepPosition(origin, now, from)
  return now - position * stepSeconds(to)
}

/** The nearest step on a grid of `grid` steps (1 = sixteenths, 2 = eighths, 4 = beats). */
export function quantizeStep(position: number, grid = 1): number {
  return Math.round(position / grid) * grid
}

/** The first bar line at or after `time`, as a step index: where a count-in or a loop recording lands. */
export function nextBarStep(origin: number, time: number, transport: Transport): number {
  const bar = stepsPerBar(transport)
  const position = stepPosition(origin, time, transport)
  return Math.ceil(position / bar - 1e-9) * bar + 0
}
