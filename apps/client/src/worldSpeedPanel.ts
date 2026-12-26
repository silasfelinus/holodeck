// The music worlds' speed test on the page (Conductor resonance-worlds t-025), under
// Music effects: start and stop, and every result there is, this device's and the
// headset's, as text to read or copy.
import { stepLabel, worldSpeedReport, worldSpeedTitle } from '../../../packages/resonance/worldSpeed.ts'
import type { WorldSpeedTest } from './worldSpeedTest'

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}
export function createWorldSpeedPanel(root: HTMLElement, test: WorldSpeedTest, press: (id: 'start' | 'stop') => void): () => void {
  const button = make('button', { type: 'button', id: 'world-speed-start' }), status = make('p', { id: 'world-speed-status' }), choice = make('select', { id: 'world-speed-results' }), copy = make('button', { type: 'button', textContent: 'Copy this result' }), text = make('pre', { id: 'world-speed-report', className: 'gallery-report' })
  const kept = make('div', {}, make('label', {}, 'Results ', choice), copy, text), box = make('details', { id: 'world-speed', className: 'sky-panel__controls' }, make('summary', { textContent: 'Speed test' }), make('p', { textContent: 'Goes through every music world at every preset by itself, with the sisters playing, and says what to turn down. In a headset it is on the tablet: Looks, Sky and music, Saved, more.' }), button, status, kept)
  status.setAttribute('role', 'status')
  root.append(box)
  let listed = ''
  const results = () => test.results
  const read = () => { const r = results().find(x => x.id === choice.value) ?? results()[0]; text.textContent = r ? worldSpeedReport(r) : '' }
  choice.addEventListener('change', read)
  button.addEventListener('click', () => press(test.running ? 'stop' : 'start'))
  copy.addEventListener('click', () => { const done = () => { copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy this result' }, 2000) }; navigator.clipboard.writeText(text.textContent ?? '').then(done, () => { getSelection()?.selectAllChildren(text); status.textContent = 'Press Ctrl+C to copy the selected result' }) })
  box.addEventListener('toggle', () => { if (box.open) void test.share() })
  function render() {
    const { state, step, at, of, message } = test.view, all = results()
    button.textContent = test.running ? 'Stop the speed test' : 'Run the speed test'
    status.textContent = message || (state === 'preparing' ? 'Getting ready\u2026' : step ? at + ' of ' + of + ' or more: ' + stepLabel(step) + '. Leave this page in front.' : '')
    kept.hidden = test.running || !all.length
    const list = JSON.stringify(all.map(r => [r.id, r.steps.length, r.end]))
    if (list === listed || test.running) return
    const newest = all[0]?.id !== choice.options[0]?.value, chosen = newest ? all[0]?.id : choice.value
    listed = list
    choice.replaceChildren(...all.map(r => new Option(new Date(r.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) + ' \u00b7 ' + worldSpeedTitle(r), r.id)))
    if (chosen) choice.value = chosen
    read()
  }
  render()
  return render
}
