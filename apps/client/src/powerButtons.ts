// The dock's two buttons for whoever has powers and no keyboard: held, the first is
// the key that the chosen way to move uses; the second is the big power. The
// other powers are a press on the picture itself.
import type { Move } from '../../../packages/superfamous/moves.ts'

/** What the button says for each way to move, and the key it holds down. */
export const MOVE_BUTTON: Readonly<Record<Move, { label: string; key: 'Space' | 'KeyF' }>> = {
  jet: { label: 'Fly', key: 'Space' }, swing: { label: 'Swing', key: 'KeyF' }, speed: { label: 'Jump', key: 'Space' },
  leap: { label: 'Leap', key: 'KeyF' }, blink: { label: 'Blink', key: 'KeyF' }, soar: { label: 'Rise', key: 'Space' },
}
export type PowerButtonState = { move: Move; big: string; on: boolean }
export class PowerButtons {
  private down: 'Space' | 'KeyF' | null = null
  private drawn = ''
  private readonly go: HTMLButtonElement
  private readonly big: HTMLButtonElement
  private readonly keys: Set<string>
  private readonly state: () => PowerButtonState | null
  constructor(go: HTMLButtonElement, big: HTMLButtonElement, keys: Set<string>, state: () => PowerButtonState | null, use: () => void) {
    this.go = go; this.big = big; this.keys = keys; this.state = state
    const stop = () => { if (this.down) this.keys.delete(this.down); this.down = null }
    go.addEventListener('pointerdown', event => {
      const now = this.state()
      if (!now) return
      stop()
      // A second finger counts too: one walks while the other flies.
      go.setPointerCapture(event.pointerId)
      this.keys.add(this.down = MOVE_BUTTON[now.move].key)
    })
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) go.addEventListener(name, stop)
    window.addEventListener('blur', stop)
    big.addEventListener('click', use)
  }
  /** Called while frames are drawn. Away from the city there is nothing to press. */
  update() {
    const now = this.state(), key = now ? `${now.move}|${now.big}|${now.on}` : ''
    if (key === this.drawn) return
    this.drawn = key
    this.go.hidden = this.big.hidden = !now
    if (!now) { if (this.down) this.keys.delete(this.down); this.down = null; return }
    this.go.textContent = 'Hold: ' + MOVE_BUTTON[now.move].label.toLowerCase()
    this.big.textContent = now.big[0] + now.big.slice(1).toLowerCase()
    this.big.setAttribute('aria-pressed', String(now.on))
  }
}
