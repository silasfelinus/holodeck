import { parseAvatarAccount, parsePlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'
import type { AvatarAccount, AvatarUpdate, PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'
import { AvatarClientError } from './avatarAccountClient.ts'

export type AvatarDraftStatus = 'empty' | 'loading' | 'editing' | 'saving' | 'reload-required' | 'unavailable'
export type AvatarDraftView = {
  status: AvatarDraftStatus
  appearance: PlayerAppearance | null
  dirty: boolean
  canSave: boolean
  canCancel: boolean
}
export type AvatarDraftTransport = {
  available(): boolean
  load(): Promise<AvatarAccount>
  save(update: AvatarUpdate): Promise<AvatarAccount>
}
const equal = (a: PlayerAppearance, b: PlayerAppearance) => JSON.stringify(a) === JSON.stringify(b)

// Shared private editor model, independent of Babylon and DOM. No persistent
// draft, implicit write, token, network retry or room presence update.
export class AvatarDraft {
  private readonly transport: AvatarDraftTransport
  private generation = 0
  private account: AvatarAccount | null = null
  private appearance: PlayerAppearance | null = null
  private status: AvatarDraftStatus = 'empty'
  constructor(transport: AvatarDraftTransport) { this.transport = transport }
  view(): AvatarDraftView {
    const dirty = !!this.account && !!this.appearance && !equal(this.account.appearance, this.appearance)
    const editing = this.status === 'editing' && this.transport.available()
    return { status: this.status, appearance: this.appearance ? { ...this.appearance } : null,
      dirty, canSave: editing && dirty, canCancel: editing && dirty }
  }
  /** Use the committed palette, never unsaved edits, for local equipment. */
  savedGloveColor() {
    return this.account && this.account.revision > 0 ? this.account.appearance.gloves : undefined
  }
  clear() {
    this.generation++
    this.account = this.appearance = null
    this.status = 'empty'
  }
  async load(): Promise<boolean> {
    if (!this.transport.available() || this.status === 'loading' || this.status === 'saving') return false
    const generation = ++this.generation
    this.account = this.appearance = null
    this.status = 'loading'
    try {
      const account = parseAvatarAccount(await this.transport.load())
      if (generation !== this.generation) return false
      if (!this.transport.available()) { this.clear(); return false }
      this.accept(account)
      return true
    } catch {
      if (generation === this.generation) {
        if (!this.transport.available()) this.clear()
        else this.status = 'unavailable'
      }
      return false
    }
  }
  edit(value: unknown): boolean {
    if (this.status !== 'editing' || !this.account || !this.transport.available()) return false
    try { this.appearance = parsePlayerAppearance(value); return true }
    catch { return false }
  }
  cancel(): boolean {
    if (!this.view().canCancel || !this.account) return false
    this.appearance = { ...this.account.appearance }
    return true
  }
  save(): Promise<boolean> {
    if (!this.view().canSave || !this.appearance) return Promise.resolve(false)
    return this.commit({ ...this.appearance })
  }
  // Reset is an explicit account write, not merely a local preview action.
  reset(): Promise<boolean> {
    if (this.status !== 'editing' || !this.account || !this.transport.available()) return Promise.resolve(false)
    return this.commit(null)
  }
  private accept(account: AvatarAccount) {
    this.account = account
    this.appearance = { ...account.appearance }
    this.status = 'editing'
  }
  private async commit(appearance: PlayerAppearance | null): Promise<boolean> {
    const account = this.account
    if (!account || account.revision === 2147483647 || this.status !== 'editing') return false
    const generation = ++this.generation
    this.status = 'saving'
    try {
      const next = parseAvatarAccount(await this.transport.save({ baseRevision: account.revision, appearance }))
      if (generation !== this.generation) return false
      if (!this.transport.available()) { this.clear(); return false }
      if (next.revision !== account.revision + 1 || (appearance && !equal(appearance, next.appearance)))
        throw new AvatarClientError('unknown-write')
      this.accept(next)
      return true
    } catch (error) {
      if (generation !== this.generation) return false
      if (!this.transport.available() || (error instanceof AvatarClientError &&
        (error.code === 'forbidden' || error.code === 'disconnected'))) { this.clear(); return false }
      // Explicit validation failure did not commit. Every other failure is
      // conservatively treated as requiring a fresh receipt before any write.
      this.status = error instanceof AvatarClientError && error.code === 'invalid'
        ? 'editing' : 'reload-required'
      return false
    }
  }
}
