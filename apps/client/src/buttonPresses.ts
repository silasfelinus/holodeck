// What a press on a headset controller's face buttons means, apart from
// Babylon so it can be unit tested. Owner direction 2026-12-23: either hand
// opens the tablet with B or Y, and a grip is never a switch.

/** Kept down this long, a button is held and no longer tapped. */
export const HOLD_MS = 300
/** Two presses this close together are a double tap. */
export const DOUBLE_TAP_MS = 300

/**
 * One button with two jobs: let go soon, it was tapped; kept down, it is held, and
 * one press is never both. A button already down when it is first seen (on
 * entering VR, or a controller coming back) counts for nothing until it is let go.
 */
export class TapHold {
  /** `spent` is a press that did its tap on the way down. */
  private state: 'unseen' | 'up' | 'down' | 'held' | 'spent' = 'unseen'
  private since = 0
  /** `holds` false says there is nothing to hold it for, so the tap need not wait for the button to come up. */
  step(pressed: boolean | null, now: number, holds = true): { tap: boolean; held: boolean } {
    const before = this.state
    if (pressed === null) this.state = 'unseen'
    else if (!pressed) this.state = 'up'
    else if (before === 'up') { this.state = holds ? 'down' : 'spent'; this.since = now }
    else if (before === 'down' && now - this.since >= HOLD_MS) this.state = 'held'
    return { tap: (before === 'down' && this.state === 'up') || (before === 'up' && this.state === 'spent'), held: this.state === 'held' }
  }
}

/** Left X for whatever this person plays privately: once is play or pause, twice is the next one. */
export type QuickMediaAction = 'toggle' | 'next'
export class QuickMedia {
  private held = true
  private waiting: number | null = null
  /** `active` false (another room's own X, a hidden session) forgets a tap still waiting for its second. */
  step(pressed: boolean, active: boolean, now: number): QuickMediaAction | null {
    const down = pressed && !this.held
    this.held = pressed
    if (!active) { this.waiting = null; return null }
    if (down) {
      if (this.waiting !== null) { this.waiting = null; return 'next' }
      this.waiting = now
      return null
    }
    if (this.waiting === null || now - this.waiting < DOUBLE_TAP_MS) return null
    this.waiting = null
    return 'toggle'
  }
}
