/** Fixed source frames of the reviewed 12-second oval-breach asset. */
export const BOWL_SECONDS = 12
export const BOWL_CUES = [32, 48, 82, 97, 131, 147, 181, 196, 230, 246]
export type BowlSplash = 'flick' | 'slap'

/** Half-open edges: a cue crossed by two render frames plays only once. */
export function advanceBowl(time: number, seconds: number): { time: number; cues: BowlSplash[] } {
  const from = Number.isFinite(time) && time >= 0 && time < BOWL_SECONDS ? time : 0
  const to = from + (Number.isFinite(seconds) ? Math.max(0, Math.min(.05, seconds)) : 0)
  const cues: BowlSplash[] = []
  for (const [index, frame] of BOWL_CUES.entries()) {
    const when = (frame - 1) / 24
    if ((from < when && when <= to)
        || (to >= BOWL_SECONDS && when <= to - BOWL_SECONDS)) {
      cues.push(index % 2 === 0 ? 'flick' : 'slap')
    }
  }
  return { time: to % BOWL_SECONDS, cues }
}
