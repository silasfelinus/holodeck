import { DEFAULT_STUDIO, STUDIO_SIGNALS, STUDIO_TARGETS } from '../../../packages/resonance/studio.ts'
import type { Resonance } from '../../../packages/resonance/engine.ts'
import type { EffectProfiles } from './effectProfiles'

export function createStudioPanel(root: HTMLElement, profiles: EffectProfiles, sound: () => Resonance, allowed: () => boolean, entry?: () => void) {
  const bench = document.createElement('details'), label = document.createElement('summary'), meter = document.createElement('p')
  label.textContent = 'Resonance Studio'
  bench.hidden = true
  bench.append(label, meter)
  const add = (title: string, input: HTMLElement) => { const l = document.createElement('label'); input.setAttribute('aria-label', title); l.append(title + ' ', input); bench.append(l) }
  const target = document.createElement('select'), signal = document.createElement('select')
  target.append(...STUDIO_TARGETS.map(k => new Option(k, k)))
  signal.append(...STUDIO_SIGNALS.map(k => new Option(k, k)))
  const slider = (min: string, max: string, step: string) => Object.assign(document.createElement('input'), { type: 'range', min, max, step })
  const gain = slider('0', '1', '0.05'), smooth = slider('300', '3000', '100')
  add('Effect', target); add('Signal', signal); add('Strength', gain); add('Smoothing (ms)', smooth)
  const reset = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Use original binding' })
  reset.onclick = () => { if (allowed()) profiles.change({ studio: null }) }
  bench.append(reset)
  root.append(bench)
  const current = () => profiles.resolved().studio ?? DEFAULT_STUDIO
  const render = () => {
    const b = current()
    target.value = b.target; signal.value = b.signal; gain.value = String(b.gain); smooth.value = String(b.smoothMs)
    reset.disabled = !profiles.resolved().studio
  }
  target.onchange = () => { if (allowed()) profiles.change({ studio: { ...current(), target: STUDIO_TARGETS[target.selectedIndex]! } }, 'studio-target') }
  signal.onchange = () => { if (allowed()) profiles.change({ studio: { ...current(), signal: STUDIO_SIGNALS[signal.selectedIndex]! } }, 'studio-signal') }
  gain.oninput = () => { if (allowed()) profiles.change({ studio: { ...current(), gain: gain.valueAsNumber } }, 'studio-gain') }
  smooth.oninput = () => { if (allowed()) profiles.change({ studio: { ...current(), smoothMs: smooth.valueAsNumber } }, 'studio-smoothing') }
  profiles.subscribe(render)
  render()
  let openedFromLink = false
  window.setInterval(() => {
    bench.hidden = !allowed()
    if (!bench.hidden && !openedFromLink && new URLSearchParams(location.search).get('studio') === '1') {
      openedFromLink = true
      entry?.()
      bench.open = true
      bench.scrollIntoView({ block: 'nearest' })
      label.focus({ preventScroll: true })
    }
    if (bench.hidden || !bench.open || document.hidden) return
    const s = sound(), next = s.active > 0.05 ? STUDIO_SIGNALS.map(k => k + ' ' + Math.round(s[k] * 100) + '%').join(' · ') : 'Start music to see live signals'
    if (next !== meter.textContent) meter.textContent = next
  }, 250)
}
