export type SparSide = 'left' | 'right'
// Mirrored pairs keep the same number of targets for either hand.
const TARGETS: readonly SparSide[] = ['left', 'right', 'right', 'left', 'right', 'left', 'left', 'right']
const READY = 0.72
export type SparView = { active: boolean; done: boolean; side: SparSide | null; score: number; index: number; total: number; shift: number; gentle: boolean }

/** Time not spent rendering a visible pose cannot consume a response window. */
export const visibleSparTime = (dt: number, visible: boolean) =>
  visible && Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0

export class KaijuSpar {
  private enabled = false
  private gentle = false
  private index = 0
  private score = 0
  private clock = 0
  private starts = 0
  private ends = 0
  private neutral: Record<SparSide, boolean> = { left: false, right: false }
  start(now: number, gentle: boolean) {
    if (!Number.isFinite(now)) return
    this.enabled = true; this.gentle = gentle; this.index = this.score = 0; this.clock = now
    this.next(now)
  }
  leave() { this.enabled = false; this.index = this.score = 0; this.neutral = { left: false, right: false } }
  private next(now: number) {
    this.starts = now + READY
    this.ends = this.starts + (this.gentle ? 6 : 4)
    this.neutral = { left: false, right: false }
  }
  private advance(now: number) {
    if (!this.enabled || !Number.isFinite(now) || now < this.clock) return false
    this.clock = now
    while (this.index < TARGETS.length && now >= this.ends) { this.index++; this.next(this.ends) }
    return true
  }
  strike(side: SparSide, now: number) {
    if (!this.advance(now) || now < this.starts || TARGETS[this.index] !== side) return false
    this.score++; this.index++; this.next(now)
    return true
  }
  hands(pose: Partial<Record<SparSide, number>>, now: number) {
    if (!this.advance(now)) return
    for (const side of ['left', 'right'] as const) {
      const input = pose[side], tip = this.gentle ? 0.36 : 0.60
      if (input === undefined || !Number.isFinite(input)) { this.neutral[side] = false; continue }
      if (input < 0.18) this.neutral[side] = true
      if (this.neutral[side] && input >= tip) { this.neutral[side] = false; if (this.strike(side, now)) return }
    }
  }
  view(now: number): SparView {
    this.advance(now)
    const done = this.enabled && this.index >= TARGETS.length, side = this.enabled && !done && now >= this.starts ? TARGETS[this.index]! : null
    const elapsed = side ? Math.max(0, now - this.starts) : 0
    return { active: this.enabled, done, side, score: this.score, index: this.index, total: TARGETS.length,
      shift: side && !this.gentle ? Math.sin(elapsed * 2.15) * 0.85 : 0, gentle: this.gentle }
  }
}
