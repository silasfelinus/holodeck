// What the sanctuary may cost a headset, and how it gives way: at the first late frames
// there is a little less of what drifts, long before anybody sees a stutter; and it
// comes back only once there has been room for it for a while.

export type Detail = {
  /** Specks of light in the water, shafts of light, fish, and small jellyfish. */
  motes: number; shafts: number; fish: number; small: number
  /** How much of what grows, from the middle outwards. */
  growth: number
}
export const DETAILS: readonly Detail[] = [
  { motes: 2200, shafts: 9, fish: 430, small: 36, growth: 1 },
  { motes: 1400, shafts: 6, fish: 300, small: 24, growth: 0.82 },
  { motes: 800, shafts: 4, fish: 200, small: 14, growth: 0.62 },
  { motes: 380, shafts: 2, fish: 110, small: 8, growth: 0.42 },
]
/** For a Quest 2, everything in view at once, with nothing left out. */
export const BUDGET = { draws: 90, triangles: 290_000, particles: 2_300 }

export function isModernQuest(userAgent: string): boolean {
  return /\bQuest 3S?\b/i.test(userAgent)
}

export function abyssalStartingDetail(immersive: boolean, modernQuest: boolean, coarsePointer: boolean): number {
  return immersive ? (modernQuest ? 0 : 1) : (coarsePointer ? 1 : 0)
}

const WINDOW_MS = 1500, PATIENCE_MS = 14_000, LONGEST_MS = 240_000
export class DetailKeeper {
  level: number
  private late = 0; private frames = 0; private clock = 0
  private calm = 0
  /** How long there has to be room before more is tried; it doubles each time that was a mistake. */
  private patience = PATIENCE_MS
  private tried = -Infinity; private total = 0
  constructor(level = 0) { this.level = level }
  /** `ms` since the last frame, `target` what a frame may take. True when the level has changed. */
  frame(ms: number, target: number): boolean {
    // A tab put away or a headset taken off is not a slow frame.
    if (!(ms > 0) || ms > 1000) { this.late = this.frames = this.clock = 0; return false }
    this.total += ms; this.clock += ms; this.frames++
    if (ms > target * 1.4) this.late++
    if (this.clock < WINDOW_MS || this.frames < 12) return false
    const share = this.late / this.frames
    this.late = this.frames = this.clock = 0
    if (share > 0.06) {
      this.calm = 0
      if (this.level >= DETAILS.length - 1) return false
      if (this.total - this.tried < 20_000) this.patience = Math.min(LONGEST_MS, this.patience * 2)
      this.level++
      return true
    }
    this.calm = share < 0.015 ? this.calm + WINDOW_MS : 0
    if (this.calm < this.patience || this.level === 0) return false
    this.calm = 0; this.tried = this.total; this.level--
    return true
  }
}
