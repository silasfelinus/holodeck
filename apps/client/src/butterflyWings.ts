export type WingPoint = { x: number; y: number; z: number }

/** Relative head/hand poses: moving the headset and both controllers together is not a flap. */
export class FlapCycle {
  private phase: 'neutral' | 'raise' | 'lower' = 'neutral'
  private started = 0
  reset() { this.phase = 'neutral'; this.started = 0 }
  step(ms: number, head: WingPoint | undefined, left: WingPoint | undefined, right: WingPoint | undefined, easy: boolean) {
    if (!head || !left || !right || ![ms, ...[head,left,right].flatMap(p => [p.x,p.y,p.z])].every(Number.isFinite)) { this.reset(); return false }
    const midY = head.y - 0.37, span = easy ? 0.49 : 0.68, stroke = easy ? 0.085 : 0.145
    const spread = Math.hypot(left.x - right.x, left.z - right.z)
    // Both must reach outward, rather than one hand staying at the chest.
    if (spread < span || [left,right].some(p => Math.hypot(p.x - head.x, p.z - head.z) < span * 0.38)) { this.reset(); return false }
    const a = left.y - midY, b = right.y - midY
    const low = a < -stroke && b < -stroke, high = a > stroke && b > stroke
    if (this.phase === 'neutral') { if (low) this.phase = 'raise'; return false }
    if (this.phase === 'raise') { if (high) { this.phase = 'lower'; this.started = ms }; return false }
    if (ms - this.started > 760 || ms < this.started) { this.reset(); return false }
    if (!low) return false
    this.phase = 'raise'
    return ms - this.started >= 95
  }
}

export function wingLift(height: number, gentle: boolean) {
  return Math.min(gentle ? 1.25 : 1.9, Math.max(0, ((gentle ? 1.3 : 2.7) - height) * 3))
}

export const wingWorld = (zone: string) => ['faerie', 'sunset', 'neon'].includes(zone)
