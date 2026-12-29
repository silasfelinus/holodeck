// Two buttons under the tablet for whoever has powers and fingers: held, the first is
// the key that the chosen way to move uses; the second is the big power. The
// other powers are a press on the picture itself.
import type { Move } from '../../../packages/superfamous/moves.ts'
import type { PowerId, PowersView } from './powersTablet.ts'

/** What the button says for each way to move, and the key it holds down. */
export const MOVE_BUTTON: Readonly<Record<Move, { label: string; key: 'Space' | 'KeyF' }>> = {
  jet: { label: 'Fly', key: 'Space' }, swing: { label: 'Swing', key: 'KeyF' }, speed: { label: 'Jump', key: 'Space' },
  leap: { label: 'Leap', key: 'KeyF' }, blink: { label: 'Zip', key: 'KeyF' }, soar: { label: 'Rise', key: 'Space' },
}
const TOUCH: Readonly<Record<PowerId, string>> = {
  jet: 'Hold the fly button, and walk to steer.', swing: 'Look for the ring and hold swing. Let go to fly on.', speed: 'Walk to run. The other button jumps.',
  leap: 'Hold leap and look where to land. Let go to leap.', blink: 'Hold zip and look where to go. Let go and you are there.', soar: 'Hold rise, then look and walk to fly.',
  magic: 'Tap a wall, a screen or a drone to throw fire at it.', shout: 'Hold a finger on the picture and yell.', grip: 'Hold a finger on a taxi or a drone, then let go.', slow: 'Hold a finger on the picture. You stay quick.',
  size: 'Press its button, then hold the picture to grow.', arms: 'Press its button. Walk into a wall to climb it. Hold a finger on a taxi, then let go to throw it.', hole: 'Press its button, then hold a finger on the picture and let go to throw.',
}
/** The tab's words for somebody with fingers and no keys. */
export function forTouch(view: PowersView, latest: PowerId): PowersView {
  const { mobility, attack, utility, big } = view.slots
  return { ...view, cards: view.cards.map(card => ({ ...card, tutorial: TOUCH[card.id] })), slots: { mobility: { ...mobility, by: 'The hold button' }, attack: { ...attack, by: 'Tap the picture' }, utility: { ...utility, by: 'Tap the picture' }, big: { ...big, by: 'Its own button' } }, how: `${view.cards.find(card => card.id === latest)?.name ?? ''}: ${TOUCH[latest]}` }
}
export type PowerButtonState = { mobilityOnly?: boolean; move: Move; big: string; on: boolean; /** How full it is, 0 to 1: at less than 1 the button says so. */ charge: number }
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
    const now = this.state(), full = now ? Math.floor(now.charge * 100) : 0, key = now ? `${now.move}|${!!now.mobilityOnly}|${now.big}|${now.on}|${full}` : ''
    if (key === this.drawn) return
    this.drawn = key
    this.go.hidden = !now
    this.big.hidden = !now || !!now.mobilityOnly
    if (!now) { if (this.down) this.keys.delete(this.down); this.down = null; return }
    this.go.textContent = 'Hold: ' + MOVE_BUTTON[now.move].label.toLowerCase()
    this.big.textContent = now.big[0] + now.big.slice(1).toLowerCase() + (now.on || full >= 100 ? '' : ` ${full}%`)
    this.big.setAttribute('aria-pressed', String(now.on))
  }
}
