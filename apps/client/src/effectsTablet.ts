// The music effects on the tablet (Conductor resonance-worlds t-004): two pages
// for whichever music world somebody stands in. The first has the presets and
// the world's controls, the second what is left of them, what is listened to,
// and the saved profiles. Where hands and bodies make light, a third says how
// that looks (t-008). Pure state and layout, like the gallery's pages: what
// is drawn and what a press hits are the same list. creatorTablet.ts draws it.
import {
  CONTROL_LABELS, DJ_CHOICES, DJ_LABELS, HAND_COLORS, HAND_COLOR_LABELS, HAND_EFFECTS, HAND_LABELS, HAND_MIRRORS, HAND_TIMING_LABELS, LOCOMOTIONS, LOCOMOTION_LABELS, PALETTE_CHOICES, PALETTE_LABELS, PRESETS, PRESET_IDS, ROOMS,
  controlsOf, followsMotion, isAmount, mirrorLabel, offersPreset,
} from '../../../packages/resonance/profiles.ts'
import { HAND_TIMINGS } from '../../../packages/resonance/motionTiming.ts'
import { RARITIES, RARITY_LABELS } from '../../../packages/resonance/rarity.ts'
import type { AmountControl, Control, HandEffect, HandSettings, PresetId } from '../../../packages/resonance/profiles.ts'
import { AMOUNT_STEP } from './effectProfiles.ts'
import type { EffectProfiles } from './effectProfiles.ts'
import type { Rect, TabletButtonView, TabletTextView } from './galleryTablet.ts'
import { pressTheatre, theatrePage } from './theatreTablet.ts'
import { STUDIO_SIGNALS, STUDIO_TARGETS, DEFAULT_STUDIO, STUDIO_LABELS, selectStudioTarget, resetStudioTarget } from '../../../packages/resonance/studio.ts'
import { appendRecipeLayer, DEFAULT_RECIPE, editRecipe, GARDEN_RECIPE, MAX_RECIPE_LAYERS, RECIPE_FIGURES, RECIPE_MOTIONS, RECIPE_PARTICLES, RECIPE_SIGNALS, removeRecipeLayer } from '../../../packages/resonance/composer.ts'
import { SILENCE } from '../../../packages/resonance/engine.ts'
import type { Resonance } from '../../../packages/resonance/engine.ts'
import type { EffectsPage, SkyTabletAction, SkyTabletState } from './toolkitState.ts'

export type TabletBarView = Rect & { id: string; value: number }
export type EffectsTabletView = { buttons: TabletButtonView[]; texts: TabletTextView[]; bars: TabletBarView[] }
/** What the sky's own settings say of listening (skyPanel.ts): they belong to the device, not to a profile. */
export type ListeningControls = { snapshot(): SkyTabletState; activate(action: SkyTabletAction): void }
/** Where a press leads outside these pages. */
export type EffectsExit = EffectsPage | 'sky' | 'library-player' | 'library' | 'comfort'

/** The first page has room for this many controls. */
const FIRST = 8
const TALL = 42
const WAY = 46
const half = (i: number, y: number): Rect => ({ x: 32 + (i % 2) * 360, y, width: 344, height: TALL })
const quarter = (i: number, y: number, height = TALL): Rect => ({ x: 32 + i * 180, y, width: 164, height })
const third = (i: number, y: number): Rect => ({ x: 32 + (i % 3) * 240, y, width: 224, height: TALL })
/** Two wide ones at the ends, and three between them. */
const FIFTHS = [[32, 148], [188, 104], [300, 104], [412, 148], [568, 168]] as const
const fifth = (i: number, y: number): Rect => ({ x: FIFTHS[i]![0], y, width: FIFTHS[i]![1], height: TALL })
const FOOT = 458
const inside = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height
export const percent = (value: number) => Math.round(value * 100) + '%'
const FOLLOWS = ['music', 'both', 'video', 'none'] as const
const FOLLOW_LABELS = { music: 'music', both: 'music and films', video: 'films', none: 'nothing' } as const
const followed = (s: SkyTabletState) => s.followMusic ? s.followVideo ? 'both' : 'music' : s.followVideo ? 'video' : 'none'

export class EffectsTablet {
  onChange: () => void = () => {}
  /** What hands can do here, in a few words. */
  hint: () => string = () => ''
  /** Hangs the theatre screen before whoever holds the tablet (t-020). */
  screenHere: () => void = () => {}
  /** Starts the music worlds' speed test (worldSpeedTest.ts). */
  studioSignals: () => Resonance = () => SILENCE
  studioAllowed: () => boolean = () => false
  speedTest: () => void = () => {}
  #profiles: EffectProfiles
  #listening: ListeningControls
  #now: () => number
  #list = 0
  #pages = 1
  #message = ''
  #messageAt = -Infinity
  /** The profile a second press within a few seconds deletes. */
  #confirm: { id: string; until: number } | null = null
  #busy = false
  #composeLayer = 0

  constructor(profiles: EffectProfiles, listening: ListeningControls, now: () => number = () => performance.now()) {
    this.#profiles = profiles; this.#listening = listening; this.#now = now
  }
  /** Whether this is a place under the skies, where the Sky page has a use. */
  get inRooms() { return this.#profiles.world.id === ROOMS.id }
  /** A page was opened: what is saved may have changed on another device. */
  opened(page: EffectsPage) { this.#list = 0; this.#confirm = null; if (page === 'effects-saved' && this.#profiles.state !== 'signed-out') void this.#profiles.refresh() }
  #say(text: string) { this.#message = text; this.#messageAt = this.#now() }
  get #notice() { return this.#now() - this.#messageAt < 5000 ? this.#message : '' }

  /** The world's controls, first page and second. */
  #controls(page: EffectsPage): Control[] {
    // Where a theatre screen can hang, it has a page of its own.
    const all = controlsOf(this.#profiles.world).filter(control => control !== 'screen' || !this.#profiles.world.screens)
    if (page === 'effects-hands') return all.filter(control => control === 'motion' || control === 'dance')
    return page === 'effects' ? all.slice(0, FIRST) : all.slice(FIRST)
  }
  /** What the Media tab shows of the place: how strongly it answers the music, and its screen. */
  place() {
    const p = this.#profiles, now = p.resolved()
    return { world: !this.inRooms, strength: now.music ? now.intensity : 0, screen: p.world.screens ? now.screen : null }
  }
  /** From there, a press on the bar, or on minus and plus. Asking for more also has it listen. */
  strength(to: number | 'up' | 'down') {
    const p = this.#profiles, { music, intensity } = p.resolved()
    if (!music) p.change({ music: true, intensity: to === 'up' ? AMOUNT_STEP : to === 'down' ? 0 : to })
    else if (typeof to === 'string') p.step('intensity', to === 'up' ? 1 : -1)
    else if (to !== intensity) p.change({ intensity: to })
  }
  toggleScreen() { this.#turn('screen') }
  signature(page: EffectsPage) { return JSON.stringify(this.view(page)) }

  view(page: EffectsPage): EffectsTabletView {
    const p = this.#profiles, view: EffectsTabletView = { buttons: [], texts: [], bars: [] }, notice = this.#notice
    const button = (id: string, label: string, rect: Rect, more: Partial<TabletButtonView> = {}) => { view.buttons.push({ size: 20, align: 'center', ...rect, id, label, ...more }) }
    const text = (words: string, x: number, y: number, width: number, size = 24, more: Partial<TabletTextView> = {}) => { view.texts.push({ x, y, width, text: words, size, ...more }) }
    /** One control in half a row: minus, how much, plus; or a choice; or on and off. */
    const place = (control: Control | 'handSize' | 'handTrail', rect: Rect) => {
      const now = p.resolved()
      if (isAmount(control)) {
        const value = now[control], middle = { ...rect, x: rect.x + 52, width: rect.width - 104 }
        button('down|' + control, '−', { ...rect, width: 48 }, { size: 28, disabled: value <= 0 })
        view.bars.push({ ...middle, id: 'set|' + control, value })
        text((control === 'handSize' || control === 'handTrail' ? HAND_LABELS[control] : CONTROL_LABELS[control as Control]) + '  ' + percent(value), middle.x + 10, middle.y + 28, middle.width - 20, 19, { bold: true })
        button('up|' + control, '+', { ...rect, x: rect.x + rect.width - 48, width: 48 }, { size: 28, disabled: value >= 1 })
        return
      }
      const said = control === 'palette' ? PALETTE_LABELS[now.palette] : control === 'djs' ? DJ_LABELS[now.djs] : control === 'locomotion' ? LOCOMOTION_LABELS[now.locomotion] : control === 'rare' ? RARITY_LABELS[now.rare] : now[control] ? 'on' : 'off'
      const flag = control === 'music' || control === 'screen' || control === 'soft'
      button('turn|' + control, CONTROL_LABELS[control] + ': ' + said + (flag ? '' : ' ▸'), rect, { active: flag && now[control] === true, size: 19 })
    }
    if (page === 'effects') {
      const preset = p.preset(), opened = p.opened
      text(p.world.label, 32, 180, 300, 25, { bold: true })
      const theatre = !!p.world.screens
      if (theatre) button('go|effects-screen', 'Theatre screen ▸', { x: 552, y: 156, width: 184, height: TALL }, { size: 19, active: p.resolved().screen })
      text(notice || (opened ? opened.name + (opened.changed ? ' · changed' : '') : preset ? PRESETS[preset].label : p.canReset ? 'Your own mix' : 'Following the room\u2019s setting'), 344, 180, theatre ? 196 : 392, 21, { tone: notice ? 'notice' : 'quiet' })
      PRESET_IDS.forEach((id, i) => button('preset|' + id, PRESETS[id].short, theatre ? quarter(i, 204, 46) : quarter(i, 194, 50), { size: 24, active: id === preset, disabled: !offersPreset(p.world, id) }))
      this.#controls(page).forEach((control, i) => place(control, half(i, 256 + Math.floor(i / 2) * 50)))
      const hands = followsMotion(p.world), foot = hands ? fifth : quarter
      if (this.inRooms) button('go|sky', '← Which sky', foot(0, FOOT)); else button('go|comfort', 'Back to Settings', foot(0, FOOT))
      button('undo', 'Undo', foot(1, FOOT), { disabled: !p.canUndo })
      button('reset', 'Reset', foot(2, FOOT), { disabled: !p.canReset })
      if (hands) button('go|effects-hands', 'Hands ▸', foot(3, FOOT))
      button('go|effects-saved', 'Saved, more ▸', foot(hands ? 4 : 3, FOOT))
      return view
    }
    if (page === 'effects-hands') {
      const now = p.resolved(), sandbox = p.preset() === 'sandbox'
      text('Hands', 32, 180, 100, 25, { bold: true })
      text(notice || this.hint(), 140, 180, 596, 21, { tone: notice ? 'notice' : 'quiet' })
      ;[...this.#controls(page), 'handSize' as const, 'handTrail' as const].forEach((control, i) => place(control, half(i, 194 + Math.floor(i / 2) * 50)))
      const turns: [keyof HandSettings, string][] = [['handTiming', HAND_TIMING_LABELS[now.handTiming]], ['handColor', HAND_COLOR_LABELS[now.handColor]], ['handMirror', mirrorLabel(now.handMirror)]]
      turns.forEach(([key, said], i) => button('hand|' + key, HAND_LABELS[key] + ': ' + said, third(i, 298), { size: 17 }))
      HAND_EFFECTS.forEach((effect, i) => button('hand|' + effect, HAND_LABELS[effect] + ': ' + (now[effect] ? 'on' : 'off'), third(i, 352 + Math.floor(i / 3) * 50), { size: 18, active: now[effect] }))
      button('go|effects', '← Effects', quarter(0, FOOT))
      button('undo', 'Undo', quarter(1, FOOT), { disabled: !p.canUndo })
      button('preset|sandbox', 'Motion sandbox', half(1, FOOT), { active: sandbox })
      return view
    }
    if (page === 'effects-screen') {
      text('Theatre screen', 32, 180, 300, 25, { bold: true })
      text(notice || p.world.label, 344, 180, 392, 21, { tone: notice ? 'notice' : 'quiet' })
      theatrePage({ button, text, bars: view.bars }, p)
      button('go|effects', '← Effects', quarter(0, FOOT))
      button('undo', 'Undo', quarter(1, FOOT), { disabled: !p.canUndo })
      return view
    }
    if (page === 'effects-studio') {
      if (!this.studioAllowed()) { button('go|effects', 'Back to effects', quarter(0, FOOT)); return view }
      const binding = p.resolved().studio ?? DEFAULT_STUDIO, signal = this.studioSignals()
      text('Resonance Studio', 32, 180, 300, 25, { bold: true })
      text(signal.active > 0.05 ? 'Listening to this track' : 'Start music to see live signals', 344, 180, 392, 21)
      STUDIO_SIGNALS.forEach((key, i) => text(key + ' ' + Math.round(signal[key] * 10) * 10 + '%', 32 + (i % 4) * 180, 208 + Math.floor(i / 4) * 20, 180, 17))
      button('studio|target', 'Target: ' + STUDIO_LABELS[binding.target], half(0, 248))
      button('studio|signal', 'Signal: ' + binding.signal, half(1, 248))
      button('studio|gain', 'Strength: ' + percent(binding.gain), half(0, 300))
      button('studio|smooth', 'Smoothing: ' + binding.smoothMs + ' ms', half(1, 300))
      button('studio|limit', 'Max swing: ' + percent(binding.limit ?? 1), half(0, 352))
      place('palette', half(1, 352))
      button('studio|reset', 'Restore target', half(0, 404), { disabled: !p.resolved().studio })
      button('go|effects-compose', 'Compose effect ▸', half(1, 404))
      button('go|effects', 'Effects', quarter(0, FOOT))
      button('undo', 'Undo', quarter(1, FOOT), { disabled: !p.canUndo })
      button('go|effects-saved', 'Saved versions', half(1, FOOT))
      return view
    }
    if (page === 'effects-compose') {
      if (!this.studioAllowed()) { button('go|effects', 'Back to effects', quarter(0, FOOT)); return view }
      const recipe = p.resolved().recipe
      text('Compose an effect', 32, 180, 300, 25, { bold: true })
      text(recipe?.name ?? 'Choose a shape and the music it follows', 344, 180, 392, 21)
      if (!recipe) {
        button('compose|new', 'Create effect', half(0, 220))
        button('compose|example', 'Constellation Garden', half(1, 220))
        text('Up to three layers. The world keeps its safety limits.', 32, 284, 704, 19)
      } else {
        const at = Math.min(this.#composeLayer, recipe.layers.length - 1), layer = recipe.layers[at]!
        button('compose|layer', 'Layer ' + (at + 1) + ' of ' + recipe.layers.length + ' ▸', third(0, 204), { disabled: recipe.layers.length < 2 })
        button('compose|add', 'Add layer', third(1, 204), { disabled: recipe.layers.length >= MAX_RECIPE_LAYERS })
        button('compose|remove', 'Remove layer', third(2, 204))
        button('compose|figure', 'Figure: ' + layer.figure, half(0, 254))
        button('compose|motion', 'Motion: ' + layer.motion, half(1, 254))
        button('compose|particle', 'Particle: ' + layer.particle, half(0, 304))
        button('compose|signal', 'Signal: ' + layer.signal, half(1, 304))
        button('compose|strength', 'Strength: ' + percent(layer.strength), half(0, 354))
        place('palette', half(1, 354))
        button('compose|clear', 'Clear effect', half(0, 404))
        text('Share recipe text in the browser', 402, 430, 334, 18)
      }
      button('go|effects-studio', '← Studio', quarter(0, FOOT))
      button('undo', 'Undo', quarter(1, FOOT), { disabled: !p.canUndo })
      button('go|effects-saved', 'Saved versions', half(1, FOOT))
      return view
    }
    const heard = this.#listening.snapshot(), controls = this.#controls(page), { opened, state, saved } = p
    text('Saved profiles', 32, 180, 240, 25, { bold: true })
    if (this.studioAllowed()) button('go|effects-studio', 'Studio', {x: 622, y: 153, width: 114, height: 38})
    const words = notice || (this.#busy ? 'Saving…' : state === 'signed-out' ? 'Join a private room to save and open profiles' : state === 'loading' ? 'Loading your profiles…'
      : state === 'unavailable' ? 'Your profiles did not load' : opened ? opened.name + (opened.changed ? ' · changed' : ' · open') : saved.length ? 'One press opens it' : 'Nothing saved yet')
    text(words, 284, 180, this.studioAllowed() ? 326 : 452, 21, { tone: notice ? 'notice' : 'quiet' })
    // What is left of the controls and what is listened to stand at the foot, the saved profiles fill the rest.
    const above = Math.ceil(controls.length / 2), top = FOOT - 8 - (above + 1) * WAY, foot = top + above * WAY
    controls.forEach((control, i) => place(control, half(i, top + Math.floor(i / 2) * WAY)))
    button('follow', 'Listens to: ' + FOLLOW_LABELS[followed(heard)] + ' ▸', third(0, foot), { size: 17, disabled: !heard.enabled })
    const late = third(1, foot)
    button('early', '−', { ...late, width: 48 }, { size: 28, disabled: !heard.enabled })
    text('Beat ' + (heard.offsetMs > 0 ? '+' : '') + heard.offsetMs + ' ms', late.x + 54, late.y + 28, late.width - 108, 18, { bold: true })
    button('late', '+', { ...late, x: late.x + late.width - 48, width: 48 }, { size: 28, disabled: !heard.enabled })
    button('speed', 'Speed test ▸', third(2, foot), { size: 19 })
    const rows = Math.max(1, Math.floor((top - 192) / WAY)), fit = rows * 2, pages = Math.max(1, Math.ceil(saved.length / fit))
    this.#pages = pages; this.#list = Math.min(this.#list, pages - 1)
    const off = state !== 'ready' || this.#busy
    saved.slice(this.#list * fit, (this.#list + 1) * fit).forEach((profile, i) => {
      const rect = half(i, 194 + Math.floor(i / 2) * WAY), asking = this.#confirm?.id === profile.id && this.#now() < this.#confirm.until
      button('open|' + profile.id, profile.name, { ...rect, width: 252 }, { align: 'left', active: profile.id === opened?.id, disabled: off })
      button('delete|' + profile.id, asking ? 'Sure?' : 'Delete', { ...rect, x: rect.x + 258, width: 86 }, { active: asking, disabled: off, size: 18 })
    })
    button('go|effects', '← Effects', quarter(0, FOOT))
    button('save', 'Save changes', quarter(1, FOOT), { disabled: off || !opened?.changed })
    button('save-new', 'Save as new', quarter(2, FOOT), { disabled: off || p.full })
    if (state === 'unavailable') button('reload', 'Try again', quarter(3, FOOT))
    else if (pages > 1) button('page', this.#list + 1 + ' of ' + pages + ' ▸', quarter(3, FOOT))
    else button('undo', 'Undo', quarter(3, FOOT), { disabled: !p.canUndo })
    return view
  }

  /** Press the tablet at a texture point; the answer is a page to go to. Null when nothing was there. */
  press(page: EffectsPage, x: number, y: number): EffectsExit | 'stay' | null {
    const view = this.view(page), button = view.buttons.find(b => inside(b, x, y))
    if (button?.disabled) {
      if (button.id === 'preset|sandbox') { this.#say('Nothing here follows your hands yet'); this.onChange() }
      return 'stay'
    }
    if (button) return this.activate(button.id)
    const bar = view.bars.find(b => inside(b, x, y))
    if (!bar) return null
    // To the nearest twentieth, with the ends easy to reach.
    const value = Math.round(Math.max(0, Math.min(1, (x - bar.x - 8) / (bar.width - 16))) * 20) / 20
    this.#profiles.change({ [bar.id.split('|')[1]!]: value })
    return 'stay'
  }
  activate(id: string): EffectsExit | 'stay' {
    const p = this.#profiles, [what, arg = ''] = id.split('|') as [string, string?], confirming = this.#confirm
    this.#confirm = null; this.#message = ''
    switch (what) {
      case 'go': return (arg === 'effects-studio' || arg === 'effects-compose') && !this.studioAllowed() ? 'stay' : arg as EffectsExit
      case 'studio': {
        if (!this.studioAllowed()) return 'stay'
        const binding = p.resolved().studio ?? DEFAULT_STUDIO
        const cycle = <T,>(list: readonly T[], value: T) => list[(list.indexOf(value) + 1) % list.length]!
        if (arg === 'reset') p.change({ studio: resetStudioTarget(p.resolved().studio) })
        if (arg === 'target') p.change({ studio: selectStudioTarget(p.resolved().studio, cycle(STUDIO_TARGETS, binding.target)) })
        if (arg === 'signal') p.change({ studio: { ...binding, signal: cycle(STUDIO_SIGNALS, binding.signal) } })
        if (arg === 'gain') p.change({ studio: { ...binding, gain: cycle([0, 0.25, 0.5, 0.75, 1], binding.gain) } })
        if (arg === 'smooth') p.change({ studio: { ...binding, smoothMs: cycle([300, 600, 900, 1500], binding.smoothMs) } })
        if (arg === 'limit') p.change({ studio: { ...binding, limit: cycle([0, 0.25, 0.5, 0.75, 1], binding.limit ?? 1) } })
        break
      }
      case 'compose': {
        if (!this.studioAllowed()) return 'stay'
        const recipe = p.resolved().recipe
        const cycle = <T,>(list: readonly T[], value: T) => list[(list.indexOf(value) + 1) % list.length]!
        if (arg === 'new' && !recipe) { this.#composeLayer = 0; p.change({ recipe: DEFAULT_RECIPE }, 'recipe-new'); break }
        if (arg === 'example') { this.#composeLayer = 0; p.change({ recipe: GARDEN_RECIPE }, 'recipe-example'); break }
        if (!recipe) break
        const at = Math.min(this.#composeLayer, recipe.layers.length - 1), layer = recipe.layers[at]!
        const change = (next: typeof recipe | null) => p.change({ recipe: next }, 'recipe-' + arg + '-' + at)
        if (arg === 'layer') this.#composeLayer = (at + 1) % recipe.layers.length
        if (arg === 'clear') { this.#composeLayer = 0; change(null) }
        if (arg === 'add' && recipe.layers.length < MAX_RECIPE_LAYERS) { this.#composeLayer = recipe.layers.length; change(appendRecipeLayer(recipe)) }
        if (arg === 'remove') { this.#composeLayer = Math.max(0, at - 1); change(removeRecipeLayer(recipe, at)) }
        if (arg === 'figure') change(editRecipe(recipe, at, { figure: cycle(RECIPE_FIGURES, layer.figure) }))
        if (arg === 'motion') change(editRecipe(recipe, at, { motion: cycle(RECIPE_MOTIONS, layer.motion) }))
        if (arg === 'particle') change(editRecipe(recipe, at, { particle: cycle(RECIPE_PARTICLES, layer.particle) }))
        if (arg === 'signal') change(editRecipe(recipe, at, { signal: cycle(RECIPE_SIGNALS, layer.signal) }))
        if (arg === 'strength') change(editRecipe(recipe, at, { strength: cycle([0, 0.25, 0.5, 0.75, 1], layer.strength) }))
        break
      }
      case 'preset': p.usePreset(arg as PresetId); break
      case 'down': case 'up': p.step(arg as AmountControl, what === 'up' ? 1 : -1); break
      case 'turn': this.#turn(arg as Control); break
      case 'hand': this.#hand(arg as keyof HandSettings); break
      case 'screen': pressTheatre(arg, p, this.screenHere); break
      case 'undo': p.undo(); break
      case 'reset': p.reset(); break
      case 'follow': this.#follow(); break
      case 'early': this.#listening.activate('sky-offset-down'); break
      case 'late': this.#listening.activate('sky-offset-up'); break
      case 'speed': this.speedTest(); break
      case 'page': this.#list = (this.#list + 1) % this.#pages; break
      case 'reload': void p.refresh().then(() => this.onChange()); break
      case 'open': p.open(arg); break
      case 'save': void this.#work(p.save(), (p.opened?.name ?? '') + ' saved'); break
      case 'save-new': { const name = p.suggestName(); void this.#work(p.saveAs(name), 'Saved as ' + name); break }
      case 'delete': {
        const profile = p.saved.find(s => s.id === arg)
        if (!profile) break
        if (confirming?.id !== arg || this.#now() >= confirming.until) { this.#confirm = { id: arg, until: this.#now() + 5000 }; break }
        void this.#work(p.remove(arg), profile.name + ' deleted')
      }
    }
    this.onChange()
    return 'stay'
  }
  #turn(control: Control) {
    const now = this.#profiles.resolved(), next = <T>(list: readonly T[], value: T) => list[(list.indexOf(value) + 1) % list.length]!
    if (control === 'palette') this.#profiles.change({ palette: next(PALETTE_CHOICES, now.palette) })
    else if (control === 'djs') this.#profiles.change({ djs: next(DJ_CHOICES, now.djs) })
    else if (control === 'rare') this.#profiles.change({ rare: next(RARITIES, now.rare) })
    else if (control === 'locomotion') this.#profiles.change({ locomotion: next(this.#profiles.world.locomotions ?? LOCOMOTIONS, now.locomotion) })
    else if (control === 'music' || control === 'screen' || control === 'soft') this.#profiles.change({ [control]: !now[control] })
  }
  #hand(key: keyof HandSettings) {
    const now = this.#profiles.resolved(), next = <T>(list: readonly T[], value: T) => list[(list.indexOf(value) + 1) % list.length]!
    if (key === 'handTiming') this.#profiles.change({ handTiming: next(HAND_TIMINGS, now.handTiming) })
    else if (key === 'handColor') this.#profiles.change({ handColor: next(HAND_COLORS, now.handColor) })
    else if (key === 'handMirror') this.#profiles.change({ handMirror: next(HAND_MIRRORS, now.handMirror) })
    else if ((HAND_EFFECTS as readonly string[]).includes(key)) this.#profiles.change({ [key]: !now[key as HandEffect] })
  }
  #follow() {
    const now = this.#listening.snapshot(), next = FOLLOWS[(FOLLOWS.indexOf(followed(now)) + 1) % FOLLOWS.length]!
    if (now.followMusic !== (next === 'music' || next === 'both')) this.#listening.activate('sky-follow-music')
    if (now.followVideo !== (next === 'video' || next === 'both')) this.#listening.activate('sky-follow-video')
  }
  async #work(work: Promise<void>, done: string) {
    this.#busy = true
    try { await work; this.#say(done) } catch (error) { this.#say('Not saved: ' + (error as Error).message) } finally { this.#busy = false; this.onChange() }
  }
}

/** The amounts, under the buttons and words that drawGalleryTablet puts on. */
export function drawEffectBars(context: Pick<CanvasRenderingContext2D, 'fillStyle' | 'fillRect'>, bars: readonly TabletBarView[]) {
  for (const bar of bars) {
    context.fillStyle = '#1b3446'; context.fillRect(bar.x, bar.y, bar.width, bar.height)
    context.fillStyle = '#23796f'; context.fillRect(bar.x, bar.y, bar.width * bar.value, bar.height)
  }
}
