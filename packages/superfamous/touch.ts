// When a fingertip has pressed a small button worn on the other arm. Hands come
// together for many reasons, so it counts only for a hand that is free and that came
// from further off than the button is wide. Pure numbers in the visitor's own metres.
export const TOUCH = { press: 0.05, leave: 0.1 }
export class Touch {
  private armed = false
  /** `far` is how far the fingertip is from the middle, or null without one; `busy` is a hand with a trigger or a grip held. */
  step(far: number | null, busy: boolean): boolean {
    if (far === null) { this.armed = false; return false }
    if (busy) { this.armed = false; return false }
    if (far > TOUCH.leave) { this.armed = true; return false }
    if (!this.armed || far > TOUCH.press) return false
    this.armed = false
    return true
  }
  forget() { this.armed = false }
}
