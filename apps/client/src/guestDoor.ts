// Coming to somebody's room by their link, without an account (docs/invites.md):
// one card that asks for a name, waits while the host is away, and lets the friend
// in. The link's code is taken out of the address bar and kept for this tab, so that
// loading the page again comes back in. The key that the room service hands out
// stays in memory.
import { guestName, inviteCode, readInvite } from '../../../packages/scene-protocol/guests.ts'
import type { Invitation } from '../../../packages/scene-protocol/guests.ts'

const KEPT = 'holodeck:invitation', NAME = 'holodeck:guest-name', MARK = 'holodeck:guest-mark', AGAIN_MS = 4000
type Kept = Invitation & { page: string; /** Once they have come in: the name they go by. */ name?: string }
export type Entry = { roomId: string; key: string; name: string; host: string; match: string | null }
export type Door = { host: string; here: boolean; roomId?: string; key?: string; name?: string }
/** ended: no such link any more. full: eight friends are in already. */
export class DoorError extends Error {
  readonly reason: 'ended' | 'full' | 'unavailable'
  constructor(reason: DoorError['reason']) { super(reason); this.reason = reason }
}
export async function askDoor(service: string, body: object, fetcher: typeof fetch = fetch): Promise<Door> {
  let response: Response
  try {
    response = await fetcher(new URL('/rooms/guest', service).toString(), { method: 'POST', body: JSON.stringify(body), credentials: 'omit', redirect: 'error', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10_000) })
  } catch { throw new DoorError('unavailable') }
  if (response.status === 404 || response.status === 409) throw new DoorError(response.status === 404 ? 'ended' : 'full')
  const data = await response.json().catch(() => null) as Door | null
  if (!response.ok || typeof data?.host !== 'string' || typeof data.here !== 'boolean') throw new DoorError('unavailable')
  if (data.key !== undefined && (typeof data.key !== 'string' || !/^guest_[A-Za-z0-9_-]{43}$/.test(data.key) || typeof data.roomId !== 'string' || typeof data.name !== 'string')) throw new DoorError('unavailable')
  return data
}

export type GuestDoorHooks = {
  service(): string
  enter(entry: Entry): void
  /** They would rather look round by themselves. */
  declined(): void
}
const store = (kind: 'localStorage' | 'sessionStorage') => { try { return window[kind] } catch { return undefined } }
/** This browser's own mark: whoever leaves and comes back is the same guest, and not a second one of the same name. */
function mark() {
  const kept = store('localStorage')?.getItem(MARK)
  if (kept && /^[a-f0-9-]{36}$/.test(kept)) return kept
  const made = crypto.randomUUID()
  try { store('localStorage')?.setItem(MARK, made) } catch { /* for this visit */ }
  return made
}
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => { const node = document.createElement(tag); node.textContent = text; node.className = className; return node }

export class GuestDoor {
  private invitation: Kept | null = null
  private host = ''
  private timer = 0
  private busy = false
  /** In, or on the way back in: whoever is a guest here is not asked again who they are. */
  private inside = false
  private readonly card = make('dialog', '', 'guest-door')
  private readonly title = make('h2')
  private readonly line = make('p')
  private readonly form = make('form')
  private readonly field = make('input')
  private readonly go = make('button', 'Come in')
  private readonly status = make('p', '', 'guest-door__status')
  private readonly later = make('button', 'Not now, just look round', 'quiet')
  private readonly hooks: GuestDoorHooks
  constructor(hooks: GuestDoorHooks) {
    this.hooks = hooks
    this.card.id = 'guest-door'; this.title.id = 'guest-door-title'; this.card.setAttribute('aria-labelledby', this.title.id)
    this.status.setAttribute('role', 'status')
    Object.assign(this.field, { id: 'guest-name', maxLength: 20, required: true, autocomplete: 'nickname', placeholder: 'Your name' }); this.field.setAttribute('aria-label', 'Your name')
    this.go.type = 'submit'; this.later.type = 'button'
    this.form.append(this.field, this.go)
    this.card.append(this.title, this.line, this.form, this.status, this.later)
    document.body.append(this.card)
    this.form.addEventListener('submit', event => { event.preventDefault(); void this.enter() })
    this.later.addEventListener('click', () => { this.leave(); hooks.declined() })
    this.card.addEventListener('cancel', event => { event.preventDefault(); this.later.click() })
  }
  /** Whether this page came by a link, or did before it was loaded again. Takes the code out of the address bar. */
  begin(): boolean {
    const found = readInvite(location.hash, location.search)
    if (location.hash.includes('invite=')) history.replaceState(null, '', location.pathname)
    let kept: Kept | null = null
    try { const old = JSON.parse(store('sessionStorage')?.getItem(KEPT) ?? 'null'); const code = inviteCode(old?.code); if (code && typeof old.page === 'string') kept = { ...old, code } } catch { /* a new tab */ }
    if (found) this.keep({ ...found, page: kept?.page ?? mark(), ...(kept?.code === found.code && kept.name ? { name: kept.name } : {}) })
    else if (kept) this.invitation = kept
    if (!this.invitation) return false
    this.show()
    return true
  }
  /** A code that somebody was told and has typed. False when it cannot be one. */
  typed(text: string): boolean {
    const code = inviteCode(text)
    if (!code) return false
    this.keep({ code, match: null, page: mark() })
    this.show()
    return true
  }
  get visiting() { return !!this.invitation }
  get hostName() { return this.host }
  private keep(value: Kept) { this.invitation = value; try { store('sessionStorage')?.setItem(KEPT, JSON.stringify(value)) } catch { /* for as long as the page is open */ } }
  /** The visit is over, by the guest's own wish. */
  leave() { this.invitation = null; this.inside = false; clearTimeout(this.timer); this.card.close(); try { store('sessionStorage')?.removeItem(KEPT) } catch { /* nothing kept */ } }
  /** The room no longer knows their key: it has started again, or they were shown out. */
  turnedAway() { if (this.invitation) { this.inside = false; this.show() } }

  private show() {
    const { invitation } = this
    this.title.textContent = 'You are invited'; this.line.textContent = 'Looking who asked you over…'; this.status.textContent = ''
    this.form.hidden = false; this.field.value = invitation?.name ?? store('localStorage')?.getItem(NAME) ?? ''
    if (!this.card.open) this.card.showModal()
    void this.ask({ action: 'look' }).then(door => {
      if (!door || this.invitation !== invitation) return
      this.greet(door)
      // Loaded again, or back after the room was: they said who they are already.
      if (invitation?.name) void this.enter(); else this.field.focus()
    })
  }
  private greet(door: Door) {
    this.host = door.host
    this.title.textContent = door.host + ' invited you'
    this.line.textContent = (this.invitation?.match ? 'You are off to a WizBattle match' : 'You are off to ' + door.host + '’s Holodeck, a place to walk round and play in') + '. No account needed, just a name to go by.'
  }
  private async ask(body: object): Promise<Door | null> {
    const { invitation } = this
    if (!invitation) return null
    try { return await askDoor(this.hooks.service(), { ...body, code: invitation.code }) }
    catch (error) {
      if (this.invitation !== invitation) return null
      const reason = error instanceof DoorError ? error.reason : 'unavailable'
      if (reason === 'ended') {
        this.leave(); this.card.showModal()
        this.title.textContent = 'This invitation has ended'; this.line.textContent = 'Ask your friend for a new link.'; this.form.hidden = true; this.status.textContent = ''
      } else {
        this.status.textContent = reason === 'full' ? 'There are eight friends in there already. Trying again until somebody leaves.' : 'The Holodeck is not answering. Trying again.'
        this.again()
      }
      return null
    }
  }
  private again() { clearTimeout(this.timer); this.timer = window.setTimeout(() => { if (this.invitation?.name) void this.enter(); else if (this.invitation) this.show() }, AGAIN_MS) }
  private async enter() {
    const name = guestName(this.field.value), { invitation } = this
    clearTimeout(this.timer)
    if (!invitation || this.busy || this.inside) return
    if (!name) { this.status.textContent = 'A name of up to 20 letters.'; this.field.focus(); return }
    try { store('localStorage')?.setItem(NAME, name) } catch { /* asked again next time */ }
    this.keep({ ...invitation, name }); const kept = this.invitation
    this.busy = true; this.go.disabled = true
    const door = await this.ask({ action: 'enter', name, page: invitation.page })
    this.busy = false; this.go.disabled = false
    if (!door || this.invitation !== kept) return
    this.greet(door)
    if (!door.key) {
      this.status.textContent = door.host + ' is not there just now. You go in by yourself as soon as they are.'
      this.again()
      return
    }
    this.inside = true
    this.card.close()
    // Straight to the match once; whoever comes back stays where they were.
    this.keep({ ...kept!, match: null })
    this.hooks.enter({ roomId: door.roomId!, key: door.key, name: door.name!, host: door.host, match: invitation.match })
  }
}
