import { matureLibrary } from '../../../packages/media-catalog/maturity.ts'
// The server owns the authorized catalog; this gate only narrows visibility.
export const isMatureLibrary = (id: string) => matureLibrary({ id })
// Owner direction 2026-12-21: a PIN may be four to six digits.
export const PIN_MIN = 4
export const PIN_MAX = 6
const pinDigits = /^\d{4,6}$/
const verifierPattern = /^[0-9a-f]{32}:[0-9a-f]{64}$/
const hex = (value: Uint8Array) => Array.from(value, byte => byte.toString(16).padStart(2, '0')).join('')
async function verifier(pin: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bytes = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000 }, key, 256)
  return hex(salt) + ':' + hex(new Uint8Array(bytes))
}
export type MaturePinKey = 'clear' | 'cancel' | 'submit' | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
export const PIN_KEYS: MaturePinKey[] = ['1','2','3','4','5','6','7','8','9','clear','0','submit']
export const pinRect = (index: number) => [32 + index % 3 * 180, 164 + Math.floor(index / 3) * 81, 168, 69] as const
export class MatureMedia {
  private scope = ''
  private record: string | null = null
  private storage?: Storage
  private broken = false
  private visible = false
  private mode?: 'unlock' | 'set' | 'confirm' | 'remove'
  private surface?: 'flat' | 'tablet'
  private draft = ''
  private first = ''
  private retryAt = 0
  private sequence = 0
  private busy = false
  private message = ''
  private listeners = new Set<() => void>()
  private catalog = new Map<string, boolean>()
  private version = 0
  private readonly getStorage: () => Storage
  constructor(getStorage = () => localStorage) { this.getStorage = getStorage }
  subscribe(listener: () => void) { this.listeners.add(listener) }
  private emit() { for (const listener of this.listeners) listener() }

  bind(origin?: string, actor?: number) {
    const scope = origin && Number.isSafeInteger(actor) && actor! > 0 ? 'holodeck:mature-pin:v1:' + origin + ':' + actor : ''
    if (scope === this.scope) return
    this.scope = scope
    this.catalog.clear(); this.version++
    this.visible = false
    this.record = null
    this.storage = undefined
    this.broken = false
    this.retryAt = 0
    if (scope) {
      try {
        this.storage = this.getStorage()
        this.record = this.storage.getItem(scope)
        if (this.record !== null && !verifierPattern.test(this.record)) this.broken = true
      } catch { this.broken = true }
    }
    this.cancel()
  }

  // An already-open tab must also relock if another tab sets or removes the PIN.
  refresh() {
    if (!this.scope || !this.storage) return
    let next: string | null
    try { next = this.storage.getItem(this.scope) }
    catch { this.broken = true; this.visible = false; this.cancel(); return }
    if (next === this.record) return
    this.record = next
    this.broken = next !== null && !verifierPattern.test(next)
    this.visible = false
    this.cancel()
  }

  get enabled() { return this.visible }
  get ready() { return !!this.scope && !this.broken }
  get locked() { return this.record !== null }
  learn(origin: string | undefined, actor: unknown, rows: unknown) {
    if (!origin || typeof actor !== 'number' || !Number.isSafeInteger(actor) || actor < 1 || !Array.isArray(rows)) return
    this.bind(origin, actor)
    const next = new Map<string, boolean>()
    for (const row of rows) if (row && typeof row.id === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(row.id))
      next.set(row.id, matureLibrary({ id: row.id, mature: row.mature === true }))
    if (next.size === this.catalog.size && [...next].every(([id, mature]) => this.catalog.get(id) === mature)) return
    this.catalog = next
    this.version++
    if (![...next.values()].includes(true)) { this.visible = false; this.cancel() }
    else this.emit()
  }
  /** Whether the room service has said what there is; until then nothing can be judged. */
  get known() { return this.catalog.size > 0 }
  get catalogVersion() { return this.version }
  hasLibrary(id: string) { return this.catalog.has(id) }
  isMature(id: string) { return this.catalog.get(id) === true || isMatureLibrary(id) }
  allows(id: string) { return this.catalog.has(id) && (!this.isMature(id) || this.enabled) }
  view(surface: 'flat' | 'tablet') {
    if (!this.mode || this.surface !== surface) return
    return { title: this.mode === 'unlock' ? 'Unlock mature media' : this.mode === 'remove' ? 'Remove PIN' :
      this.mode === 'confirm' ? 'Confirm your PIN' : 'Set a PIN of 4 to 6 digits',
      digits: this.draft.length, message: this.message, busy: this.busy }
  }

  toggle(surface: 'flat' | 'tablet') {
    if (this.visible) { this.visible = false; this.cancel(); return }
    this.refresh()
    if (!this.ready) return
    if (this.locked) this.prompt('unlock', surface)
    else { this.visible = true; this.cancel() }
  }

  manage(surface: 'flat' | 'tablet') { this.refresh(); if (this.ready) this.prompt(this.locked ? 'remove' : 'set', surface) }
  private prompt(mode: 'unlock' | 'set' | 'remove', surface: 'flat' | 'tablet') {
    this.sequence++
    this.mode = mode; this.surface = surface; this.draft = this.first = this.message = ''; this.busy = false
    this.emit()
  }
  cancel() {
    this.sequence++
    this.mode = this.surface = undefined; this.draft = this.first = this.message = ''; this.busy = false
    this.emit()
  }

  async key(surface: 'flat' | 'tablet', key: MaturePinKey) {
    if (surface !== this.surface || !this.mode) return
    if (key === 'cancel') { this.cancel(); return }
    if (this.busy) return
    if (key === 'clear') { this.draft = this.draft.slice(0, -1); this.emit(); return }
    if (key !== 'submit') { if (this.draft.length < PIN_MAX) this.draft += key; this.emit(); return }
    const pin = this.draft
    if (!pinDigits.test(pin)) { this.message = 'Enter 4 to 6 digits.'; this.emit(); return }
    if (Date.now() < this.retryAt) { this.message = 'Wait a few seconds before trying again.'; this.emit(); return }
    if (this.mode === 'set') {
      this.first = pin; this.draft = this.message = ''; this.mode = 'confirm'; this.emit(); return
    }
    if (this.mode === 'confirm' && this.first !== pin) {
      this.first = this.draft = ''; this.mode = 'set'; this.message = 'PINs didn’t match. Try again.'; this.emit(); return
    }
    const epoch = ++this.sequence, mode = this.mode, saved = this.record
    this.first = this.draft = this.message = ''; this.busy = true; this.emit()
    try {
      const salt = mode === 'confirm' ? crypto.getRandomValues(new Uint8Array(16)) :
        Uint8Array.from(saved!.slice(0, 32).match(/../g)!, byte => parseInt(byte, 16))
      const value = await verifier(pin, salt)
      this.refresh()
      if (epoch !== this.sequence) return
      if (mode !== 'confirm' && value !== saved) {
        this.retryAt = Date.now() + 3000; this.message = 'Incorrect PIN.'; return
      }
      if (mode === 'confirm') { this.storage!.setItem(this.scope, value); this.record = value; this.visible = false }
      else if (mode === 'remove') { this.storage!.removeItem(this.scope); this.record = null; this.visible = false }
      else this.visible = true
      this.cancel()
    } catch {
      if (epoch === this.sequence) this.message = 'Could not update the PIN on this device.'
    } finally {
      if (epoch === this.sequence) { this.busy = false; this.emit() }
    }
  }
}
