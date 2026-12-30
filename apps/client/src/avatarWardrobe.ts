import { DEFAULT_HEAD_FEATURES, HEAD_FEATURES, type HeadSlot } from '../../../packages/scene-protocol/head-features.ts'
import { COMPANION_MAKEOVERS, MAKEUPS, SHAPE_LIMIT, SHAPE_SLIDERS, SKIN_EXTRAS } from '../../../packages/scene-protocol/makeover.ts'
import type { Makeover, ShapeSlider, SkinExtra } from '../../../packages/scene-protocol/makeover.ts'
import { DEFAULT_STARTER_PIECES, STARTER_COSTUME, type StarterSlot } from '../../../packages/scene-protocol/starter-costume.ts'
import { AvatarDraft } from './avatarDraft.ts'
import { AvatarClientError } from './avatarAccountClient.ts'
import { parseAvatarAccount, parseAvatarUpdate } from '../../../packages/scene-protocol/player-appearance.ts'
import type { AvatarAccount, AvatarUpdate, PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'
import { COMPANION_DEFAULTS, COMPANION_NAMES, COMPANION_SLUGS } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionRoster } from './companionRoster.ts'

export const HEAD_LABELS: Record<HeadSlot, string> = {
  hairstyle: 'Hair style', eyes: 'Eyes', brows: 'Brows', nose: 'Nose', mouth: 'Mouth', beard: 'Facial hair', iris: 'Eye color',
}
const STYLE_NAMES: Partial<Record<string, string>> = {
  curls: 'afro', buns: 'space buns', wave: 'long wave', fingerwaves: 'finger waves', boxbraids: 'box braids', victoryrolls: 'victory rolls',
  flip: 'sixties flip', sidecut: 'side-swept', crownbraid: 'crown braid', bantuknots: 'bantu knots', dreads: 'short dreads', dreadtail: 'dread ponytail',
  sidetail: 'side ponytail', hime: 'hime cut', fluffy: 'fluffy crop',
}
/** What a head choice is called on screen; most are called what they are saved as. */
export const styleName = (value: string) => STYLE_NAMES[value] ?? value
export const SHAPE_LABELS: Record<ShapeSlider, string> = { height: 'Height', arms: 'Arm size', tone: 'Arm muscle', bust: 'Bust', waist: 'Waist', hips: 'Hips' }
export const AVATAR_COLORS = ['skin', 'hair', 'outfit', 'gloves'] as const
export type AvatarColor = typeof AVATAR_COLORS[number]
export const AVATAR_PRESETS = [
  { name: 'Fern scout', appearance: { body: 'default', skin: '#c59165', hair: '#33251d', outfit: '#34795f', gloves: '#bea375' } },
  { name: 'Stargazer', appearance: { body: 'default', skin: '#a66c58', hair: '#b4a1da', outfit: '#454b89', gloves: '#81cad7' } },
  { name: 'Ember courier', appearance: { body: 'default', skin: '#704535', hair: '#24263c', outfit: '#af553f', gloves: '#db9a5c' } },
  { name: 'Moon gardener', appearance: { body: 'default', skin: '#e1ab8c', hair: '#865966', outfit: '#568392', gloves: '#bcd6af' } },
] as const satisfies readonly { name: string; appearance: PlayerAppearance }[]
type Preset = { readonly name: string; readonly appearance: PlayerAppearance }
/** Looks for each sister, her portrait default first. */
export const COMPANION_PRESETS: Record<CompanionSlug, readonly Preset[]> = {
  serendipity: [
    { name: 'Storyteller', appearance: COMPANION_DEFAULTS.serendipity },
    { name: 'Teal evening', appearance: { body: 'default', skin: '#f8a860', hair: '#1d1a24', outfit: '#1f6f74', gloves: '#c9a24a' } },
    { name: 'Prism garden', appearance: { body: 'default', skin: '#f8a860', hair: '#2a1f3d', outfit: '#d7c6f2', gloves: '#6b3fa0' } },
    { name: 'Starlit', appearance: { body: 'default', skin: '#f8a860', hair: '#1d1a24', outfit: '#23284f', gloves: '#e8e4dc' } },
  ],
  sabrina: [
    { name: 'Cabaret velvet', appearance: COMPANION_DEFAULTS.sabrina },
    { name: 'Oxblood lounge', appearance: { body: 'default', skin: '#edb48c', hair: '#b5451f', outfit: '#3b0d14', gloves: '#c9a24a' } },
    { name: 'Plum noir', appearance: { body: 'default', skin: '#edb48c', hair: '#b5451f', outfit: '#4a1f4f', gloves: '#141016' } },
    { name: 'Ruby spotlight', appearance: { body: 'default', skin: '#edb48c', hair: '#d15f1d', outfit: '#9b1b30', gloves: '#1b1418' } },
  ],
}
export type WardrobeSubject = 'me' | CompanionSlug
export const subjectName = (subject: WardrobeSubject) => subject === 'me' ? 'You' : COMPANION_NAMES[subject]
export const BROWSER_AVATAR_KEY = 'holodeck.guest-avatar.v1'
const defaultAvatar = (): AvatarAccount => ({ version: 1, revision: 0, appearance: { ...AVATAR_PRESETS[0].appearance } })

type BrowserStorage = () => Pick<Storage, 'getItem' | 'setItem'> | undefined
export class BrowserAvatarStore {
  private readonly storage: BrowserStorage
  constructor(storage: BrowserStorage) { this.storage = storage }
  available() { return true } // Preview works even when device storage is unavailable.
  async load() {
    try {
      const json = this.storage()?.getItem(BROWSER_AVATAR_KEY)
      return json ? parseAvatarAccount(JSON.parse(json)) : defaultAvatar()
    } catch { return defaultAvatar() }
  }
  async save(value: AvatarUpdate) {
    const update = parseAvatarUpdate(value)
    try {
      const storage = this.storage()
      if (!storage) throw Error('No browser storage')
      let current = defaultAvatar()
      const json = storage.getItem(BROWSER_AVATAR_KEY)
      if (json) {
        try { current = parseAvatarAccount(JSON.parse(json)) } catch { /* Replace corrupt guest values only after explicit save. */ }
      }
      if (update.baseRevision !== current.revision) throw new AvatarClientError('conflict')
      const next: AvatarAccount = { version: 1, revision: current.revision + 1, appearance: update.appearance ?? defaultAvatar().appearance }
      storage.setItem(BROWSER_AVATAR_KEY, JSON.stringify(next))
      return next
    } catch (error) {
      if (error instanceof AvatarClientError) throw error
      // No silent account write or fallback to a pretend persistent save.
      throw new AvatarClientError('invalid')
    }
  }
}

export type WardrobeMode = 'browser' | 'account' | 'connecting'
export type AvatarAction = 'avatar-preset' | 'avatar-save' | 'avatar-cancel' | 'avatar-load' | 'avatar-subject' | 'avatar-preview' | `avatar-color-${AvatarColor}` | `avatar-piece-${StarterSlot}` | `avatar-head-${HeadSlot}` | 'avatar-hair-back' | 'avatar-makeup' | `avatar-extra-${SkinExtra}` | `avatar-shape-${ShapeSlider}-${'less' | 'more'}`
export function isAvatarAction(action: unknown): action is AvatarAction {
  return typeof action === 'string' && /^avatar-(preset|save|cancel|load|subject|preview|hair-back|color-(skin|hair|outfit|gloves)|piece-(top|bottom|footwear|headwear)|head-(hairstyle|eyes|brows|nose|mouth|beard|iris)|makeup|extra-(freckles|tattoo|jewelry)|shape-(height|arms|tone|bust|waist|hips)-(less|more))$/.test(action)
}

export class AvatarWardrobe {
  preview?: { has(slug: CompanionSlug): boolean; active(slug: CompanionSlug): boolean; set(slug: CompanionSlug, enabled: boolean, data?: ArrayBuffer): Promise<boolean> }
  previewState() {
    const slug = this.subject
    if (slug === 'me' || !this.subjects().includes(slug) || !this.preview) return null
    return { slug, revision: this.roster?.authorizationRevision(), available: this.preview.has(slug), active: this.preview.active(slug) }
  }
  async selectPreview(enabled: boolean, data?: ArrayBuffer) {
    const state = this.previewState()
    if (!state) return false
    const ok = await this.preview!.set(state.slug, enabled, data)
    if (ok) this.changed()
    return ok
  }
  private readonly browser: AvatarDraft
  private mode: WardrobeMode = 'browser'
  private subject: WardrobeSubject = 'me'
  private status = ''
  private preset = -1
  private activated = false
  private generation = 0
  private listeners = new Set<() => void>()
  private readonly account: AvatarDraft
  private readonly roster?: CompanionRoster
  private readonly sisters = new Map<CompanionSlug, AvatarDraft>()
  constructor(account: AvatarDraft, storage: BrowserStorage, roster?: CompanionRoster) {
    this.account = account
    this.browser = new AvatarDraft(new BrowserAvatarStore(storage))
    this.roster = roster
    if (roster) {
      for (const slug of COMPANION_SLUGS) this.sisters.set(slug, new AvatarDraft(roster.transport(slug)))
      // Kind Robots may stop listing a sister (sign-out, mature setting off):
      // drop her editor at once rather than keep showing her look.
      roster.listen(() => {
        if (this.subject !== 'me' && !this.subjects().includes(this.subject)) this.setSubject('me', true)
        else this.changed()
      })
    }
  }
  private get draft() {
    if (this.subject !== 'me') return this.sisters.get(this.subject)!
    return this.mode === 'account' ? this.account : this.browser
  }
  /** Who this maker can dress: you, plus each sister this account may make over. */
  subjects(): WardrobeSubject[] {
    if (this.mode !== 'account' || !this.roster) return ['me']
    return ['me', ...this.roster.editable().map(c => c.slug)]
  }
  presets(): readonly Preset[] { return this.subject === 'me' ? AVATAR_PRESETS : COMPANION_PRESETS[this.subject] }
  current() {
    const view = this.draft.view()
    const subject = this.subject, name = subjectName(subject)
    if (this.mode === 'connecting') return { mode: this.mode, subject, name, appearance: null, ready: false, busy: true, dirty: false, canSave: false, canCancel: false, status: 'Connecting to your account…' }
    const status = view.status === 'reload-required' ? 'Reload the saved look before trying again.' :
      view.status === 'unavailable' ? 'Could not load this look. Try Reload.' :
      view.status === 'loading' ? (subject === 'me' ? 'Loading your look…' : 'Loading ' + name + "'s look…") : view.status === 'saving' ? 'Saving…' :
      this.status || (view.dirty ? 'Preview · not yet saved' : 'Choose a preset or change a color.')
    return { mode: this.mode, subject, name, appearance: view.appearance, ready: view.status === 'editing',
      busy: view.status === 'loading' || view.status === 'saving', dirty: view.dirty, canSave: view.canSave, canCancel: view.canCancel, status }
  }
  /** Sisters' looks being tried on but not saved, whoever is open now. */
  trying(): Map<CompanionSlug, PlayerAppearance> {
    const out = new Map<CompanionSlug, PlayerAppearance>()
    if (this.mode === 'account') for (const [slug, draft] of this.sisters) {
      const view = draft.view()
      if (view.dirty && view.appearance) out.set(slug, view.appearance)
    }
    return out
  }
  /** Body, makeup and skin of the sister now open; null for you, whose room body has none of these. */
  makeover(): Makeover | null {
    const { appearance, subject } = this.current()
    return subject === 'me' || !appearance ? null : appearance.makeover ?? COMPANION_MAKEOVERS[subject]
  }
  private remake(change: Partial<Makeover>) {
    const view = this.current(), now = this.makeover()
    if (!view.ready || !view.appearance || !now) return
    if (this.draft.edit({ ...view.appearance, makeover: { ...now, ...change } })) { this.status = ''; this.changed() }
  }
  setShape(slider: ShapeSlider, value: number) {
    const now = this.makeover()
    if (now && SHAPE_SLIDERS.includes(slider) && Number.isFinite(value))
      this.remake({ shape: { ...now.shape, [slider]: Math.max(-SHAPE_LIMIT, Math.min(SHAPE_LIMIT, Math.round(value))) } })
  }
  setMakeup(value: string) { const makeup = MAKEUPS.find(name => name === value); if (makeup) this.remake({ makeup }) }
  setExtra(extra: SkinExtra, on: boolean) { if (SKIN_EXTRAS.includes(extra)) this.remake({ [extra]: on }) }
  /** Your own look as the maker holds it now, unsaved edits included, whichever subject is open. Null until it has loaded. */
  myLook(): PlayerAppearance | null {
    return this.mode === 'connecting' ? null : (this.mode === 'account' ? this.account : this.browser).view().appearance
  }
  /** Load your own saved look once, without opening the maker (the dressing mirror wants to show it). */
  loadMine() {
    if (this.mode === 'connecting') return
    const mine = this.mode === 'account' ? this.account : this.browser
    if (mine.view().status !== 'empty') return
    const generation = this.generation
    void mine.load().then(() => { if (generation === this.generation) this.changed() })
    this.changed()
  }
  /** Your own saved gloves, whichever look is open in the maker. */
  wornGloves() { return this.mode === 'connecting' ? undefined : (this.mode === 'account' ? this.account : this.browser).savedGloveColor() }
  listen(listener: () => void) { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  private changed() { for (const listener of this.listeners) listener() }
  setMode(mode: WardrobeMode) {
    if (this.mode === mode) return
    this.generation++
    if (this.mode === 'account') { this.account.clear(); for (const draft of this.sisters.values()) draft.clear() }
    if (this.mode === 'browser') this.browser.clear()
    this.mode = mode
    this.subject = 'me'
    this.status = ''
    this.preset = -1
    this.changed()
    if (this.activated && mode !== 'connecting') void this.load()
  }
  /** Switch between your look and a sister's. Unsaved edits to the one you leave are kept until reload. */
  setSubject(subject: WardrobeSubject, force = false) {
    if (subject === this.subject || (!force && !this.subjects().includes(subject))) return
    this.generation++
    this.subject = subject
    this.status = ''
    this.preset = -1
    this.changed()
    if ((this.activated || subject !== 'me') && this.mode !== 'connecting' && this.draft.view().status === 'empty') void this.load()
  }
  open() {
    this.activated = true
    if (this.mode !== 'connecting' && this.draft.view().status === 'empty') void this.load()
  }
  async load() {
    if (this.mode === 'connecting' || this.current().busy) return
    const draft = this.draft, generation = this.generation
    this.status = ''
    const result = draft.load()
    this.changed()
    await result
    if (generation === this.generation) this.changed()
  }
  choose(index: number) {
    const preset = this.presets()[index]
    const appearance = this.current().appearance
    if (this.mode === 'connecting' || !preset || !this.draft.edit({ ...preset.appearance,
      ...(appearance?.pieces ? { pieces: appearance.pieces } : {}),
      ...(appearance?.head ? { head: appearance.head } : {}),
      ...(appearance?.makeover ? { makeover: appearance.makeover } : {}) })) return
    this.preset = index
    this.status = ''
    this.changed()
  }
  color(channel: AvatarColor, value: string) {
    const current = this.current()
    if (!current.ready || !current.appearance || !AVATAR_COLORS.includes(channel)) return
    if (this.draft.edit({ ...current.appearance, [channel]: value })) { this.status = ''; this.changed() }
  }
  cyclePiece(slot: StarterSlot) {
    const view = this.current()
    if (!view.ready || !view.appearance || !Object.hasOwn(STARTER_COSTUME, slot)) return
    const pieces = view.appearance.pieces ?? DEFAULT_STARTER_PIECES
    const options: readonly string[] = STARTER_COSTUME[slot]
    const next = options[(options.indexOf(pieces[slot]) + 1) % options.length]!
    if (this.draft.edit({ ...view.appearance, pieces: { ...pieces, [slot]: next } })) { this.status = ''; this.changed() }
  }
  setHead(slot: HeadSlot, value: string) {
    const view = this.current()
    if (!view.ready || !view.appearance || !Object.hasOwn(HEAD_FEATURES, slot)) return
    const head = view.appearance.head ?? DEFAULT_HEAD_FEATURES
    if (this.draft.edit({ ...view.appearance, head: { ...head, [slot]: value } })) { this.status = ''; this.changed() }
  }
  cycleHead(slot: HeadSlot, step = 1) {
    if (!Object.hasOwn(HEAD_FEATURES, slot)) return
    const current = (this.current().appearance?.head ?? DEFAULT_HEAD_FEATURES)[slot]
    const options: readonly string[] = HEAD_FEATURES[slot]
    this.setHead(slot, options[(options.indexOf(current) + step + options.length) % options.length]!)
  }
  activate(action: AvatarAction) {
    if (action === 'avatar-preview') {
      const state = this.previewState()
      if (state?.available) void this.selectPreview(!state.active)
    } else if (action === 'avatar-preset') this.choose((this.preset + 1) % this.presets().length)
    else if (action === 'avatar-subject') {
      const subjects = this.subjects()
      this.setSubject(subjects[(subjects.indexOf(this.subject) + 1) % subjects.length]!)
    }
    else if (action === 'avatar-load') void this.load()
    else if (action === 'avatar-save') void this.save()
    else if (action === 'avatar-cancel') { if (this.mode !== 'connecting' && this.draft.cancel()) { this.status = ''; this.changed() } }
    else if (action.startsWith('avatar-piece-')) this.cyclePiece(action.slice(13) as StarterSlot)
    else if (action.startsWith('avatar-head-')) this.cycleHead(action.slice(12) as HeadSlot)
    else if (action === 'avatar-hair-back') this.cycleHead('hairstyle', -1)
    else if (action === 'avatar-makeup') {
      const now = this.makeover()
      if (now) this.remake({ makeup: MAKEUPS[(MAKEUPS.indexOf(now.makeup) + 1) % MAKEUPS.length]! })
    }
    else if (action.startsWith('avatar-extra-')) {
      const extra = action.slice(13) as SkinExtra, now = this.makeover()
      if (now) this.setExtra(extra, !now[extra])
    }
    else if (action.startsWith('avatar-shape-')) {
      const [slider, way] = action.slice(13).split('-') as [ShapeSlider, 'less' | 'more'], now = this.makeover()
      if (now) this.setShape(slider, now.shape[slider] + (way === 'more' ? 2 : -2))
    }
    else if (action.startsWith('avatar-color-')) {
      const channel = action.slice(13) as AvatarColor
      if (!AVATAR_COLORS.includes(channel)) return
      const value = this.current().appearance?.[channel]
      const values = [...new Set(this.presets().map(preset => preset.appearance[channel]))]
      this.color(channel, values[(values.indexOf(value ?? '') + 1) % values.length]!)
    }
  }
  /** Reset only the player's own saved look, using the existing revisioned transport. */
  async resetPlayerLook() {
    if (this.subject !== 'me' || !this.current().ready) return
    const draft = this.draft, generation = this.generation
    const result = draft.reset()
    this.changed()
    const reset = await result
    if (generation !== this.generation) return
    this.status = reset ? 'Saved look reset to defaults.' : 'Could not confirm the reset.'
    this.changed()
  }
  private async save() {
    if (!this.current().canSave) return
    const draft = this.draft, generation = this.generation, subject = this.subject
    const result = draft.save()
    this.changed()
    const saved = await result
    if (generation !== this.generation) return
    this.status = subject !== 'me'
      ? (saved ? 'Saved ' + subjectName(subject) + "'s look to your account." : 'Could not confirm the save.')
      : saved ? (this.mode === 'account' ? 'Saved to your Kind Robots account.' : 'Saved in this browser.') :
        this.mode === 'browser' ? 'Browser storage did not save this look.' : 'Could not confirm the account save.'
    this.changed()
  }
}
