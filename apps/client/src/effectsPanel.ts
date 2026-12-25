// The music effects on the page (Conductor resonance-worlds t-004): the same
// presets, controls and saved profiles as the tablet's two pages, with sliders,
// and names that can be typed. It shows whichever music world somebody is in.
import {
  CONTROL_LABELS, DJ_CHOICES, DJ_LABELS, HAND_COLORS, HAND_COLOR_LABELS, HAND_EFFECTS, HAND_LABELS, HAND_MIRRORS, HAND_TIMING_LABELS, LOCOMOTIONS, LOCOMOTION_LABELS, MAX_PROFILE_NAME, PALETTE_CHOICES, PALETTE_LABELS, PRESETS, PRESET_IDS, controlsOf, followsMotion, isAmount, mirrorLabel, offersPreset,
} from '../../../packages/resonance/profiles'
import { RARITIES, RARITY_LABELS } from '../../../packages/resonance/rarity'
import type { Control, EffectSettings, HandSettings } from '../../../packages/resonance/profiles'
import { HAND_TIMINGS } from '../../../packages/resonance/motionTiming'
import { MOTION_HINTS } from './motionBody'
import type { EffectProfiles } from './effectProfiles'
import { theatreFields } from './theatrePanel'
import { percent } from './effectsTablet'

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}

export function createEffectsPanel(root: HTMLElement, profiles: EffectProfiles, theatre: { here(): void; library(): void }) {
  const legend = root.querySelector('legend') ?? root.appendChild(make('legend'))
  const presets = PRESET_IDS.map(id => { const button = make('button', { type: 'button', textContent: PRESETS[id].label }); button.dataset.preset = id; button.addEventListener('click', () => { say(''); profiles.usePreset(id) }); return button })
  const controls = make('div', { className: 'sky-panel__controls' }), hands = make('details', { className: 'sky-panel__controls' }), screen = theatreFields(profiles, theatre, () => say(''))
  const undo = make('button', { type: 'button', textContent: 'Undo' }), reset = make('button', { type: 'button', textContent: 'Reset' })
  const choice = make('select'), open = make('button', { type: 'button', textContent: 'Open' }), save = make('button', { type: 'button', textContent: 'Save changes' })
  const remove = make('button', { type: 'button', textContent: 'Delete' }), name = make('input', { type: 'text', maxLength: MAX_PROFILE_NAME, placeholder: 'Name' })
  const saveNew = make('button', { type: 'button', textContent: 'Save as new' }), rename = make('button', { type: 'button', textContent: 'Rename' })
  const status = make('p')
  choice.setAttribute('aria-label', 'Saved effect profiles'); name.setAttribute('aria-label', 'Name of the effect profile'); status.setAttribute('role', 'status')
  root.append(...presets, controls, hands, screen.root, undo, reset, make('label', {}, 'Saved profiles ', choice), open, save, remove, name, saveNew, rename, status)

  let message = '', busy = false, sure = '', shown = '', listed = ''
  const shows = new Map<Control | keyof HandSettings, () => void>()
  function say(text: string) { message = text; sure = '' }
  async function work(task: Promise<void>, done: string) {
    busy = true; say('Saving…'); render()
    try { await task; say(done) } catch (error) { say('Not saved: ' + (error as Error).message) } finally { busy = false; render() }
  }
  /** What hands and bodies make (t-008). */
  function buildHands(): HTMLElement[] {
    const pick = (key: 'handTiming' | 'handColor' | 'handMirror', values: readonly (string | number)[], label: (value: never) => string) => {
      const list = make('select', {}, ...values.map(v => new Option(label(v as never), String(v))))
      list.setAttribute('aria-label', 'Hands: ' + HAND_LABELS[key])
      list.addEventListener('change', () => { say(''); profiles.change({ [key]: values[list.selectedIndex] } as Partial<EffectSettings>) })
      shows.set(key, () => { list.value = String(profiles.resolved()[key]) })
      return make('label', {}, HAND_LABELS[key] + ' ', list)
    }
    return [make('summary', { textContent: 'Hands and body' }), make('p', { textContent: 'In a headset: sweep your arms, draw circles, bring your hands together and throw them apart, point, dance and walk. Here: ' + MOTION_HINTS.desk[0]!.toLowerCase() + MOTION_HINTS.desk.slice(1) + '. It works in the rooms, not in the city or in games.' }),
      build('handSize'), build('handTrail'),
      pick('handTiming', HAND_TIMINGS, (v: keyof typeof HAND_TIMING_LABELS) => HAND_TIMING_LABELS[v]), pick('handColor', HAND_COLORS, (v: keyof typeof HAND_COLOR_LABELS) => HAND_COLOR_LABELS[v]), pick('handMirror', HAND_MIRRORS, mirrorLabel),
      ...HAND_EFFECTS.map(effect => {
        const box = make('input', { type: 'checkbox' })
        box.addEventListener('change', () => { say(''); profiles.change({ [effect]: box.checked }) })
        shows.set(effect, () => { box.checked = profiles.resolved()[effect] })
        return make('label', {}, box, ' ' + HAND_LABELS[effect])
      })]
  }
  function build(control: Control | 'handSize' | 'handTrail'): HTMLElement {
    const label = control === 'handSize' || control === 'handTrail' ? HAND_LABELS[control] : CONTROL_LABELS[control]
    if (isAmount(control)) {
      const slider = make('input', { type: 'range', min: '0', max: '100', step: '1' }), value = make('output')
      slider.setAttribute('aria-label', label)
      slider.addEventListener('input', () => { say(''); profiles.change({ [control]: slider.valueAsNumber / 100 }) })
      shows.set(control, () => { const now = profiles.resolved()[control]; if (document.activeElement !== slider || Math.round(now * 100) !== slider.valueAsNumber) slider.value = String(Math.round(now * 100)); value.textContent = percent(now) })
      return make('label', {}, label + ' ', slider, ' ', value)
    }
    if (control === 'music' || control === 'screen' || control === 'soft') {
      const box = make('input', { type: 'checkbox' })
      box.addEventListener('change', () => { say(''); profiles.change({ [control]: box.checked }) })
      shows.set(control, () => { box.checked = profiles.resolved()[control] })
      return make('label', {}, box, ' ' + label)
    }
    const labels: Record<string, string> = control === 'palette' ? PALETTE_LABELS : control === 'djs' ? DJ_LABELS : control === 'rare' ? RARITY_LABELS : LOCOMOTION_LABELS
    const values: readonly string[] = control === 'palette' ? PALETTE_CHOICES : control === 'djs' ? DJ_CHOICES : control === 'rare' ? RARITIES : profiles.world.locomotions ?? LOCOMOTIONS
    const list = make('select', {}, ...values.map(v => new Option(labels[v], v)))
    list.setAttribute('aria-label', label)
    list.addEventListener('change', () => { say(''); profiles.change({ [control]: list.value } as Partial<EffectSettings>) })
    shows.set(control, () => { list.value = String(profiles.resolved()[control as 'palette' | 'djs' | 'rare' | 'locomotion']) })
    return make('label', {}, label + ' ', list)
  }
  function render() {
    const { world, state, saved, opened } = profiles, preset = profiles.preset()
    if (shown !== world.id) { shown = world.id; shows.clear(); controls.replaceChildren(...controlsOf(world).filter(c => c !== 'screen' || !world.screens).map(build)); hands.hidden = !followsMotion(world); hands.replaceChildren(...hands.hidden ? [] : buildHands()) }
    screen.render()
    legend.textContent = 'Music effects: ' + world.label
    PRESET_IDS.forEach((id, i) => {
      const button = presets[i]!, offered = offersPreset(world, id)
      button.disabled = !offered; button.setAttribute('aria-pressed', String(id === preset)); button.title = offered ? '' : 'Nothing here follows your hands yet'
    })
    for (const show of shows.values()) show()
    undo.disabled = !profiles.canUndo; reset.disabled = !profiles.canReset
    const list = JSON.stringify([saved.map(p => [p.id, p.name]), opened?.id])
    if (list !== listed) { listed = list; const kept = opened?.id ?? choice.value; choice.replaceChildren(...saved.map(p => new Option(p.name, p.id))); if (saved.some(p => p.id === kept)) choice.value = kept }
    const off = state !== 'ready' || busy, chosen = saved.some(p => p.id === choice.value)
    choice.disabled = open.disabled = remove.disabled = off || !chosen
    rename.disabled = off || !chosen || !name.value.trim()
    save.disabled = off || !opened?.changed
    saveNew.disabled = off || profiles.full
    remove.textContent = sure && sure === choice.value ? 'Delete, sure?' : 'Delete'
    status.textContent = message || (state === 'signed-out' ? 'Kept in this browser. Join a private room to save profiles to your account.' : state === 'loading' ? 'Loading your profiles…'
      : state === 'unavailable' ? 'Your saved profiles did not load. Changes are kept in this browser.' : opened ? 'Open: ' + opened.name + (opened.changed ? ' · changed' : '')
      : preset ? PRESETS[preset].label : profiles.canReset ? 'Your own mix' : 'Following the room\u2019s setting')
  }
  undo.addEventListener('click', () => { say(''); profiles.undo() })
  reset.addEventListener('click', () => { say(''); profiles.reset() })
  choice.addEventListener('change', () => { say(''); render() })
  name.addEventListener('input', render)
  open.addEventListener('click', () => { say(''); profiles.open(choice.value) })
  save.addEventListener('click', () => { const now = profiles.opened; if (now) void work(profiles.save(), now.name + ' saved') })
  saveNew.addEventListener('click', () => { const called = name.value.trim() || profiles.suggestName(); void work(profiles.saveAs(called), 'Saved as ' + called).then(() => { if (message.startsWith('Saved')) { name.value = ''; render() } }) })
  rename.addEventListener('click', () => { const called = name.value.trim(); void work(profiles.rename(choice.value, called), 'Renamed to ' + called) })
  remove.addEventListener('click', () => {
    const profile = profiles.saved.find(p => p.id === choice.value)
    if (!profile) return
    if (sure !== profile.id) { say(''); sure = profile.id; render(); return }
    void work(profiles.remove(profile.id), profile.name + ' deleted')
  })
  profiles.subscribe(render)
  render()
}
