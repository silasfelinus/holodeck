// The tablet beside the picture, worked by the keyboard or a gamepad (Conductor holodeck/t-159):
// the highlight that a headset's thumbstick moves (tabletInput.ts), as a frame over the page's
// own tablet. It is there while the tablet has the page's focus, and gone with it.
import { nearestSpot, nextSpot } from './tabletInput.ts'
import type { Spot, Way } from './tabletInput.ts'

export type KeyedTablet = {
  face: HTMLElement
  page(): string
  /** Where the pictures of the open page stand, if it has a wall of them that runs along. */
  wall(): { y: number; height: number } | undefined
  /** Everything there is to press now, on the 768 x 512 face. */
  spots(): readonly Spot[]
  press(x: number, y: number): void
  tab(by: 1 | -1): boolean
  list(by: 1 | -1): boolean
  /** Slides a picture of the library into view. */
  reveal(at: Spot): void
  scroll(tilt: number, seconds: number): void
}
/** Where a highlight begins: on the page itself, under the tabs. */
export const firstSpot = (spots: readonly Spot[]) => spots.find(spot => spot.key.startsWith('tile-') ? spot.y >= 66 : spot.y >= 150) ?? spots[0]

export class TabletKeys {
  private focus: Spot | undefined
  private drawn = ''
  private readonly tablet: KeyedTablet
  private readonly mark: HTMLElement
  private readonly back: () => void
  /** `back` gives the keyboard to the picture again. */
  constructor(tablet: KeyedTablet, mark: HTMLElement, back: () => void) { this.tablet = tablet; this.mark = mark; this.back = back }
  get on() { return document.activeElement === this.tablet.face }
  take() { this.tablet.face.focus({ preventScroll: true }); if (!this.focus) this.focus = firstSpot(this.tablet.spots()) }
  step(way: Way | null) {
    const { tablet } = this, all = tablet.spots(), tiles = this.focus?.key.startsWith('tile-') ? all.filter(spot => spot.key.startsWith('tile-')) : []
    const next = !this.focus || !way ? firstSpot(all) : nextSpot(tiles, this.focus, way) ?? nextSpot(all, this.focus, way)
    if (!next) return
    this.focus = next
    if (next.key.startsWith('tile-')) tablet.reveal(next)
  }
  press() {
    const at = this.keep()
    if (!at) { this.step(null); return }
    if (at.key.startsWith('tile-')) this.tablet.reveal(at)
    this.tablet.press(at.x + at.width / 2, at.y + at.height / 2)
  }
  tab(by: 1 | -1) { if (this.tablet.tab(by)) this.focus = firstSpot(this.tablet.spots()) }
  list(by: 1 | -1) { if (!this.tablet.list(by)) this.tablet.scroll(by, 0.35) }
  /** A stick held up or down: the library runs along, and a list turns once for each push. */
  private turned = false
  scroll(tilt: number, seconds: number) {
    this.tablet.scroll(tilt, seconds)
    if (Math.abs(tilt) < 0.35) this.turned = false
    else if (Math.abs(tilt) > 0.7 && !this.turned) { this.turned = true; if (!this.tablet.wall()) this.tablet.list(tilt > 0 ? 1 : -1) }
  }
  leave() { this.back() }
  /** What the highlight is on, on the page as it is drawn now. */
  private keep(): Spot | undefined {
    if (!this.focus) return undefined
    const all = this.tablet.spots()
    return this.focus = all.find(spot => spot.key === this.focus!.key) ?? nearestSpot(all, this.focus)
  }
  /** Every frame: the mark follows what it is on. `shown` while keys or a gamepad are what is played with. */
  update(shown: boolean) {
    const at = shown && this.on ? this.keep() : undefined, { face } = this.tablet, wall = at?.key.startsWith('tile-') ? this.tablet.wall() : undefined
    const top = at ? Math.max(wall?.y ?? 0, at.y) : 0, foot = at ? Math.min(511, wall ? wall.y + wall.height : 511, at.y + at.height) : 0
    const wide = face.clientWidth / 768, high = face.clientHeight / 512
    const now = at && foot - top > 8 ? [face.offsetLeft + at.x * wide, face.offsetTop + top * high, at.width * wide, (foot - top) * high].map(v => Math.round(v)).join() : ''
    if (now === this.drawn) return
    this.drawn = now
    this.mark.hidden = !now
    if (!now) return
    const [x, y, w, h] = now.split(',')
    Object.assign(this.mark.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' })
    face.dataset.on = at!.key
  }
}
