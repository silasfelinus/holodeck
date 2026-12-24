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

/** Two sticks clicked within this long of each other are one press of both. */
export const PAIR_MS = 300

/**
 * The clicks of the two thumbsticks. Clicked together in a game they are the tablet
 * (owner direction 2026-12-24: "Maybe we change tablet inside games to toggle to l and r 3
 * at same time?"), and then neither does what it does by itself. So where `pairs` is true
 * a stick waits to see whether the other joins in: it has clicked by itself once it comes
 * up, or has been down too long to be half of a pair. A stick leaned on while running can
 * therefore never open the tablet when the other one is clicked. Anywhere else a stick
 * clicks as it goes down. One already down when first seen counts for nothing until let go.
 */
export class StickPair {
  private state = { left: 'unseen', right: 'unseen' } as Record<'left' | 'right', 'unseen' | 'up' | 'waits' | 'spent'>
  private since = { left: 0, right: 0 }
  step(pressed: Record<'left' | 'right', boolean | null>, now: number, pairs: boolean): { left: boolean; right: boolean; both: boolean } {
    const { state, since } = this, clicked = { left: false, right: false, both: false }
    for (const side of ['left', 'right'] as const) {
      const down = pressed[side]
      if (down === null) state[side] = 'unseen'
      else if (!down) { clicked[side] = state[side] === 'waits'; state[side] = 'up' }
      else if (state[side] === 'up') { state[side] = 'waits'; since[side] = now }
    }
    if (pairs && state.left === 'waits' && state.right === 'waits' && Math.abs(since.left - since.right) < PAIR_MS) {
      state.left = state.right = 'spent'
      return { ...clicked, both: true }
    }
    for (const side of ['left', 'right'] as const) if (state[side] === 'waits' && (!pairs || now - since[side] >= PAIR_MS)) { state[side] = 'spent'; clicked[side] = true }
    return clicked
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
