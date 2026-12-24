// The tablet's page for the theatre screen of a music world (Conductor resonance-worlds t-020):
// on and off, how many, where, how large, how dark, and what follows a music video. Layout and
// presses, like the pages in effectsTablet.ts, which shows it.
import { SCREEN_AFTERS, SCREEN_AFTER_LABELS, SCREEN_LABELS, SCREEN_SHAPES, SCREEN_SHAPE_LABELS } from '../../../packages/resonance/screenSettings.ts'
import type { ScreenShape } from '../../../packages/resonance/screenSettings.ts'
import { spotFor } from '../../../packages/resonance/screens.ts'
import type { EffectProfiles } from './effectProfiles.ts'
import type { TabletBarView } from './effectsTablet.ts'
import type { Rect, TabletButtonView, TabletTextView } from './galleryTablet.ts'

const TALL = 42
const half = (i: number, y: number): Rect => ({ x: 32 + i * 360, y, width: 344, height: TALL })
const quarter = (i: number, y: number, height = TALL): Rect => ({ x: 32 + i * 180, y, width: 164, height })
export type PageTools = {
  button(id: string, label: string, rect: Rect, more?: Partial<TabletButtonView>): void
  text(words: string, x: number, y: number, width: number, size?: number, more?: Partial<TabletTextView>): void
  bars: TabletBarView[]
}

/** What stands on it, above the buttons at its foot. */
export function theatrePage({ button, text, bars }: PageTools, profiles: EffectProfiles) {
  const { world } = profiles, now = profiles.resolved()
  if (!world.screens) { text('There is no place for a screen here', 32, 230, 704, 24, { tone: 'quiet' }); return }
  const spot = spotFor(world.screens, world.id, now.screenSpot)
  button('turn|screen', now.screen ? 'On' : 'Off', quarter(0, 194, 50), { size: 24, active: now.screen })
  SCREEN_SHAPES.forEach((shape, i) => button('screen|shape-' + shape, SCREEN_SHAPE_LABELS[shape], quarter(i + 1, 194, 50), { size: 22, active: now.screenShape === shape && spot.shapes.includes(shape), disabled: !spot.shapes.includes(shape) }))
  // Three places of the world's own, and one of theirs.
  world.screens.spots.slice(0, 3).forEach((s, i) => button('screen|spot-' + s.id, s.label, quarter(i, 256), { size: 18, active: spot.id === s.id }))
  button('screen|here', 'Before me', quarter(3, 256), { size: 18, active: spot.id === 'here' })
  ;(['screenSize', 'screenDark'] as const).forEach((control, i) => {
    const rect = half(i, 310), middle = { ...rect, x: rect.x + 52, width: rect.width - 104 }, value = now[control]
    button('down|' + control, '−', { ...rect, width: 48 }, { size: 28, disabled: value <= 0 })
    bars.push({ ...middle, id: 'set|' + control, value })
    text(SCREEN_LABELS[control] + '  ' + Math.round(value * 100) + '%', middle.x + 10, middle.y + 28, middle.width - 20, 19, { bold: true })
    button('up|' + control, '+', { ...rect, x: rect.x + rect.width - 48, width: 48 }, { size: 28, disabled: value >= 1 })
  })
  button('screen|after', 'After a music video: ' + SCREEN_AFTER_LABELS[now.screenAfter] + ' ▸', half(0, 364), { size: 18 })
  button('go|library', 'Choose a video ▸', half(1, 364), { size: 19 })
  text('Films, music videos and concerts from your library play on it.', 32, 426, 704, 19, { tone: 'quiet' })
  text('With music on, the album’s cover hangs here.', 32, 450, 704, 19, { tone: 'quiet' })
}
/** A press on something of the screen's own. Choosing how it hangs also switches it on. */
export function pressTheatre(what: string, profiles: EffectProfiles, here: () => void) {
  if (what === 'here') here()
  else if (what === 'after') profiles.change({ screenAfter: SCREEN_AFTERS[(SCREEN_AFTERS.indexOf(profiles.resolved().screenAfter) + 1) % SCREEN_AFTERS.length]! })
  else if (what.startsWith('shape-')) profiles.change({ screen: true, screenShape: what.slice(6) as ScreenShape })
  else if (what.startsWith('spot-')) profiles.change({ screen: true, screenSpot: what.slice(5) })
}
