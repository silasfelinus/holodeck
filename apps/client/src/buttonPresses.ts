// What a press on a headset controller's face buttons means, apart from
// Babylon so it can be unit tested. Two clicks of a thumbstick are the
// tablet; a grip is never a switch.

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

/** Two clicks of one stick this close together, from down to down, are a double tap. A stick is stiffer than a button. */
export const STICK_TWICE_MS = 450
/** Or this few headset frames, so that a picture that stalls for a moment swallows nobody's second click. */
export const STICK_TWICE_FRAMES = 3

/**
 * The click of one thumbstick (owner direction 2026-12-26: "double tap l3 or r3 to get it to appear in the
 * respective hand"). Twice is the tablet, in that hand. `single` is a click that stayed alone, told once no second
 * one can come any more; `first` is every click that may still become either, as it goes down, for a game that cannot
 * wait. One already down when it is first seen counts for nothing until it is let go.
 */
export class StickTaps {
  private state: 'unseen' | 'up' | 'down' = 'unseen'
  private since: { at: number; frames: number } | null = null
  step(pressed: boolean | null, now: number): { first: boolean; single: boolean; twice: boolean } {
    const said = { first: false, single: false, twice: false }
    if (pressed === null) { this.state = 'unseen'; this.since = null; return said }
    const fresh = pressed && this.state === 'up'
    if (!pressed) this.state = 'up'
    else if (fresh) this.state = 'down'
    if (this.since && ++this.since.frames > STICK_TWICE_FRAMES && now - this.since.at > STICK_TWICE_MS) { this.since = null; said.single = true }
    if (!fresh) return said
    if (this.since) { this.since = null; said.twice = true } else { this.since = { at: now, frames: 0 }; said.first = true }
    return said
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
