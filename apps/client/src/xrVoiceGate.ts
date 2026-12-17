// A fresh neutral observation is required after every eligibility loss.
// A held button cannot activate a microphone on join, reconnect or XR entry.
export class XRVoiceGate {
  private armed = false
  update(eligible: boolean, pressed: boolean | null): boolean {
    if (!eligible || pressed === null) { this.reset(); return false }
    if (!pressed) { this.armed = true; return false }
    return this.armed
  }
  reset() { this.armed = false }
}
