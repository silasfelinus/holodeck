import { AvatarDraft } from './avatarDraft.ts'
import { AvatarClientError } from './avatarAccountClient.ts'
import { parseAvatarAccount, parseAvatarUpdate } from '../../../packages/scene-protocol/player-appearance.ts'
import type { AvatarAccount, AvatarUpdate, PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

export const AVATAR_COLORS = ['skin', 'hair', 'outfit', 'gloves'] as const
export type AvatarColor = typeof AVATAR_COLORS[number]
export const AVATAR_PRESETS = [
  { name: 'Fern scout', appearance: { body: 'default', skin: '#c59165', hair: '#33251d', outfit: '#34795f', gloves: '#bea375' } },
  { name: 'Stargazer', appearance: { body: 'default', skin: '#a66c58', hair: '#b4a1da', outfit: '#454b89', gloves: '#81cad7' } },
  { name: 'Ember courier', appearance: { body: 'default', skin: '#704535', hair: '#24263c', outfit: '#af553f', gloves: '#db9a5c' } },
  { name: 'Moon gardener', appearance: { body: 'default', skin: '#e1ab8c', hair: '#865966', outfit: '#568392', gloves: '#bcd6af' } },
] as const satisfies readonly { name: string; appearance: PlayerAppearance }[]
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
export type AvatarAction = 'avatar-preset' | 'avatar-save' | 'avatar-cancel' | 'avatar-load' | `avatar-color-${AvatarColor}`
export function isAvatarAction(action: unknown): action is AvatarAction {
  return typeof action === 'string' && /^avatar-(preset|save|cancel|load|color-(skin|hair|outfit|gloves))$/.test(action)
}

export class AvatarWardrobe {
  private readonly browser: AvatarDraft
  private mode: WardrobeMode = 'browser'
  private status = ''
  private preset = -1
  private activated = false
  private generation = 0
  private listeners = new Set<() => void>()
  private readonly account: AvatarDraft
  constructor(account: AvatarDraft, storage: BrowserStorage) {
    this.account = account
    this.browser = new AvatarDraft(new BrowserAvatarStore(storage))
  }
  private get draft() { return this.mode === 'account' ? this.account : this.browser }
  current() {
    const view = this.draft.view()
    if (this.mode === 'connecting') return { mode: this.mode, appearance: null, ready: false, busy: true, dirty: false, canSave: false, canCancel: false, status: 'Connecting to your account…' }
    const status = view.status === 'reload-required' ? 'Reload the saved look before trying again.' :
      view.status === 'unavailable' ? 'Could not load this look. Try Reload.' :
      view.status === 'loading' ? 'Loading your look…' : view.status === 'saving' ? 'Saving…' :
      this.status || (view.dirty ? 'Preview · not yet saved' : 'Choose a preset or change a color.')
    return { mode: this.mode, appearance: view.appearance, ready: view.status === 'editing',
      busy: view.status === 'loading' || view.status === 'saving', dirty: view.dirty, canSave: view.canSave, canCancel: view.canCancel, status }
  }
  wornGloves() { return this.mode === 'connecting' ? undefined : this.draft.savedGloveColor() }
  listen(listener: () => void) { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  private changed() { for (const listener of this.listeners) listener() }
  setMode(mode: WardrobeMode) {
    if (this.mode === mode) return
    this.generation++
    if (this.mode === 'account') this.account.clear()
    if (this.mode === 'browser') this.browser.clear()
    this.mode = mode
    this.status = ''
    this.preset = -1
    this.changed()
    if (this.activated && mode !== 'connecting') void this.load()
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
    const preset = AVATAR_PRESETS[index]
    if (this.mode === 'connecting' || !preset || !this.draft.edit(preset.appearance)) return
    this.preset = index
    this.status = ''
    this.changed()
  }
  color(channel: AvatarColor, value: string) {
    const current = this.current()
    if (!current.ready || !current.appearance || !AVATAR_COLORS.includes(channel)) return
    if (this.draft.edit({ ...current.appearance, [channel]: value })) { this.status = ''; this.changed() }
  }
  activate(action: AvatarAction) {
    if (action === 'avatar-preset') this.choose((this.preset + 1) % AVATAR_PRESETS.length)
    else if (action === 'avatar-load') void this.load()
    else if (action === 'avatar-save') void this.save()
    else if (action === 'avatar-cancel') { if (this.mode !== 'connecting' && this.draft.cancel()) { this.status = ''; this.changed() } }
    else if (action.startsWith('avatar-color-')) {
      const channel = action.slice(13) as AvatarColor
      if (!AVATAR_COLORS.includes(channel)) return
      const value = this.current().appearance?.[channel]
      const values = AVATAR_PRESETS.map(preset => preset.appearance[channel]) as readonly string[]
      this.color(channel, values[(values.indexOf(value ?? '') + 1) % values.length]!)
    }
  }
  private async save() {
    if (!this.current().canSave) return
    const draft = this.draft, generation = this.generation
    const result = draft.save()
    this.changed()
    const saved = await result
    if (generation !== this.generation) return
    this.status = saved ? (this.mode === 'account' ? 'Saved to your Kind Robots account.' : 'Saved in this browser.') :
      this.mode === 'browser' ? 'Browser storage did not save this look.' : 'Could not confirm the account save.'
    this.changed()
  }
}
