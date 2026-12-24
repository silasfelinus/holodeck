// The theatre screen's controls on the page (Conductor resonance-worlds t-020): the same as on
// the tablet's page for it (theatreTablet.ts). A folding part of the music effects' panel, there
// only in a world with places for a screen.
import { SCREEN_AFTERS, SCREEN_AFTER_LABELS, SCREEN_LABELS, SCREEN_SHAPES, SCREEN_SHAPE_LABELS } from '../../../packages/resonance/screenSettings.ts'
import type { ScreenAfter, ScreenShape } from '../../../packages/resonance/screenSettings.ts'
import { spotFor } from '../../../packages/resonance/screens.ts'
import type { EffectProfiles } from './effectProfiles'

export function theatreFields(profiles: EffectProfiles, act: { here(): void; library(): void }, touched: () => void) {
  const root = document.createElement('details'), title = document.createElement('summary')
  root.className = 'sky-panel__controls'; root.id = 'theatre-panel'; title.textContent = 'Theatre screen'; root.append(title)
  const shows: (() => void)[] = []
  let world = ''
  const field = (words: string, ...nodes: Node[]) => { const label = document.createElement('label'); label.append(words + ' ', ...nodes); root.append(label) }
  const list = (name: string, choose: (value: string) => void) => { const select = document.createElement('select'); select.setAttribute('aria-label', name); select.addEventListener('change', () => { touched(); choose(select.value) }); return select }
  const button = (words: string, press: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = words; b.addEventListener('click', () => { touched(); press() }); root.append(b) }

  const on = document.createElement('input'); on.type = 'checkbox'; on.addEventListener('change', () => { touched(); profiles.change({ screen: on.checked }) })
  const label = document.createElement('label'); label.append(on, ' On'); root.append(label)
  const shape = list('How many screens', value => profiles.change({ screen: true, screenShape: value as ScreenShape })), spot = list('Where the screen hangs', value => { if (value !== 'here') profiles.change({ screen: true, screenSpot: value }) })
  shape.append(...SCREEN_SHAPES.map(s => new Option(SCREEN_SHAPE_LABELS[s], s))); field('Screens', shape); field('Where', spot)
  button('Hang it before me', () => act.here())
  for (const key of ['screenSize', 'screenDark'] as const) {
    const slider = document.createElement('input'), value = document.createElement('output')
    Object.assign(slider, { type: 'range', min: '0', max: '100', step: '1' }); slider.setAttribute('aria-label', 'Theatre screen: ' + SCREEN_LABELS[key])
    slider.addEventListener('input', () => { touched(); profiles.change({ [key]: slider.valueAsNumber / 100 }) })
    shows.push(() => { const now = Math.round(profiles.resolved()[key] * 100); if (slider.valueAsNumber !== now) slider.value = String(now); value.textContent = now + '%' })
    field(SCREEN_LABELS[key], slider, value)
  }
  const after = list('After a music video', value => profiles.change({ screenAfter: value as ScreenAfter }))
  after.append(...SCREEN_AFTERS.map(a => new Option(SCREEN_AFTER_LABELS[a], a))); field('After a music video', after)
  button('Choose a video', () => act.library())

  return { root, render() {
    const { screens } = profiles.world, now = profiles.resolved()
    root.hidden = !screens
    if (!screens) { world = ''; return }
    const at = spotFor(screens, profiles.world.id, now.screenSpot)
    if (world !== profiles.world.id + at.id) { world = profiles.world.id + at.id; spot.replaceChildren(...screens.spots.map(s => new Option(s.label, s.id)), ...at.id === 'here' ? [new Option(at.label, 'here')] : []) }
    on.checked = now.screen; spot.value = at.id; shape.value = at.shapes.includes(now.screenShape) ? now.screenShape : 'one'; after.value = now.screenAfter
    for (const option of shape.options) option.disabled = !at.shapes.includes(option.value as ScreenShape)
    for (const show of shows) show()
  } }
}
