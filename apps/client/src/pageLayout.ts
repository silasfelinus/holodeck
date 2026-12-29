// The page round the two screens: which of them is out, how they stand, and full
// screen, which leaves nothing but them (owner direction 2026-12-23: "efficient,
// minimal interface"). The sums are in pageShape.ts.
import { ARRANGE, ARRANGE_NAMES, FACE, desktopTabletWidth, isArrange, shapeOf, tabletWidth } from './pageShape'
import type { Arrange } from './pageShape'

const ARRANGE_KEY = 'holodeck-arrange'
const DESKTOP_TABLET = '(min-width: 1000px) and (min-height: 600px) and (hover: hover) and (pointer: fine)'
export type PageLayoutHooks = {
  storage(): Storage | undefined
  /** The tablet came out or was put away. */
  tablet(out: boolean): void
}
export class PageLayout {
  private readonly console = document.querySelector<HTMLElement>('.console')!
  private readonly work = this.console.querySelector<HTMLElement>('.work')!
  private readonly tabletButton = get('flat-tablet-toggle')
  private readonly screenButton = get('flat-screen-toggle')
  private readonly choiceButton = get('arrange-choice')
  private readonly end = get('fill-end')
  private readonly desktopTablet = matchMedia(DESKTOP_TABLET)
  private choice: Arrange = 'auto'
  /** The browser gave us the whole display, not only its window. */
  private whole = false
  constructor(private readonly hooks: PageLayoutHooks) {
    const kept = hooks.storage()?.getItem(ARRANGE_KEY)
    if (isArrange(kept)) this.choice = kept
    this.tabletButton.disabled = false
    this.tabletButton.addEventListener('click', () => {
      const out = !this.tabletOut
      this.keep('holodeck-tablet', out ? 'out' : 'away')
      this.showTablet(out)
    })
    this.screenButton.addEventListener('click', () => {
      const out = !this.screenOut
      this.showScreen(out)
    })
    this.choiceButton.addEventListener('click', () => {
      this.choice = ARRANGE[(ARRANGE.indexOf(this.choice) + 1) % ARRANGE.length]!
      this.keep(ARRANGE_KEY, this.choice)
      this.arrange()
    })
    get('fill').addEventListener('click', () => this.fill(true))
    this.end.addEventListener('click', () => this.fill(false))
    document.addEventListener('fullscreenchange', () => {
      // A game may take the display for itself for a while, and gives it back to the page.
      if (document.fullscreenElement) { this.whole ||= document.fullscreenElement === document.documentElement; return }
      if (!this.whole) return
      this.whole = false
      // Escape on a computer means the page as it was. An iPad also ends it for a swipe down, which is how one looks up here:
      // there the page goes on filling its window until its own button is pressed.
      if (!matchMedia('(pointer: coarse)').matches) this.fill(false)
    })
    new ResizeObserver(() => this.arrange()).observe(this.work)
    this.desktopTablet.addEventListener('change', () => this.arrange())
    this.arrange()
  }
  get tabletOut() { return !this.console.classList.contains('flat-tablet-hidden') }
  get screenOut() { return !this.console.classList.contains('flat-screen-hidden') }
  get filled() { return this.console.classList.contains('is-filled') }

  showTablet(out: boolean) {
    // Keep one display even when invoked by a room action rather than a header button.
    if (!out && !this.screenOut) this.showScreen(true)
    this.console.classList.toggle('flat-tablet-hidden', !out)
    this.tabletButton.setAttribute('aria-expanded', String(out))
    this.hooks.tablet(out)
    this.arrange()
  }
  showScreen(out: boolean) {
    if (!out && !this.tabletOut) this.showTablet(true)
    this.console.classList.toggle('flat-screen-hidden', !out)
    this.screenButton.setAttribute('aria-expanded', String(out))
    this.arrange()
  }
  /** Nothing on the page but the two screens; the whole display too, where the browser lets a page have it. An iPhone does not. */
  fill(on: boolean) {
    this.console.classList.toggle('is-filled', on)
    this.end.hidden = !on
    if (on) {
      void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => { this.whole = true }, () => { /* the window is what there is */ })
      this.end.focus({ preventScroll: true })
    } else {
      if (this.whole && document.fullscreenElement) void document.exitFullscreen().catch(() => {})
      this.whole = false
      get('fill').focus({ preventScroll: true })
    }
  }
  private arrange() {
    const { clientWidth: width, clientHeight: height } = this.work
    this.choiceButton.dataset.choice = this.choice
    get('arrange-name').textContent = ARRANGE_NAMES[this.choice]
    this.choiceButton.setAttribute('aria-label', 'Tablet and screen: ' + ARRANGE_NAMES[this.choice].toLowerCase() + '. Press for the next way')
    if (!width || !height) return
    const shape = shapeOf(this.choice, width, height)
    this.work.dataset.shape = this.choiceButton.dataset.shape = shape
    const fitted = this.desktopTablet.matches && (shape === 'side' || !this.screenOut)
    this.work.classList.toggle('desktop-tablet-fit', fitted)
    const wide = fitted ? desktopTabletWidth(width, height, !this.screenOut)
      : this.screenOut ? tabletWidth(shape, width, height) : Math.round(Math.min(width, height * FACE))
    this.work.style.setProperty('--tablet', wide + 'px')
  }
  private keep(key: string, value: string) { try { this.hooks.storage()?.setItem(key, value) } catch { /* a private window keeps it for the visit */ } }
}
const get = (id: string) => document.getElementById(id) as HTMLButtonElement
