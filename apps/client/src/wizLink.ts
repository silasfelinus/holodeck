// This page's line to WizBattle's matches on the room service
// (apps/room-service/wiz-hall.ts): which are open, the one this visitor is in,
// and what goes on in it. It calls again by itself when the line drops, under
// the same mark, so whoever was in a match is put back into it. The sign-in
// stays in memory, goes in the first message and never in an address.
import { RULES, parseWizTell } from '../../../packages/wizbattle/wire.ts'
import type { TableCard, TableView, WizRefusal, WizSend, WizTell } from '../../../packages/wizbattle/wire.ts'
import type { StepsOut } from '../../../packages/wizbattle/mirror.ts'

const KEY = 'holodeck.wizbattle.page'
/** The same for this tab until it is closed, also after loading it again. */
function mark() {
  let kept: string | null = null
  try { kept = sessionStorage.getItem(KEY) } catch { /* a private window gets a new one each time */ }
  if (kept && /^[a-zA-Z0-9-]{16,64}$/.test(kept)) return kept
  const made = crypto.randomUUID()
  try { sessionStorage.setItem(KEY, made) } catch { /* for this visit */ }
  return made
}
/** `out`: not signed in to a room. `off`: nobody asked. `refused`: the room does not let this account in. `old`: this page is from before an update. */
export type WizLinkState = 'out' | 'off' | 'calling' | 'on' | 'refused' | 'old'

export class WizLink {
  state: WizLinkState = 'out'
  tables: TableCard[] = []
  table: TableView | null = null
  /** Why the last thing asked for did not happen, until something else is asked for. */
  refusal: WizRefusal | null = null
  /** A match begins, or this page is put back into one. */
  onMatch: (match: Extract<WizTell, { type: 'match' }>) => void = () => {}
  onSee: (seen: Extract<WizTell, { type: 'see' }>) => void = () => {}
  /** No longer at any table. */
  onGone: () => void = () => {}
  private account: { origin: string; room: string; bearer: string } | null = null
  private socket: WebSocket | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private tries = 0
  private wanted = false
  private readonly key = mark()

  signIn(origin: string, room: string, bearer: string) {
    if (this.account?.origin === origin && this.account.room === room && this.account.bearer === bearer) return
    this.hangUp()
    this.account = { origin, room, bearer }
    this.state = 'off'
    if (this.wanted) this.call()
  }
  signOut() { this.hangUp(); this.account = null; this.state = 'out' }
  /** Somebody is where matches are, or is not any more. */
  want(on: boolean) {
    if (on === this.wanted) return
    this.wanted = on
    if (on && this.account) this.call()
    else if (!on) { this.say({ type: 'leave' }); this.hangUp(); if (this.account) this.state = 'off' }
  }
  /** Calls again now, after a refusal or an update. */
  again() { if (this.wanted && this.account && (this.state === 'refused' || this.state === 'off')) this.call() }
  private hangUp() {
    clearTimeout(this.timer)
    this.tries = 0
    const { socket } = this
    this.socket = null
    if (socket) { socket.onopen = socket.onmessage = socket.onclose = null; socket.close(1000) }
    this.tables = []; this.refusal = null
    this.gone()
  }
  private gone() { if (!this.table) return; this.table = null; this.onGone() }
  private call() {
    const { account } = this
    clearTimeout(this.timer)
    if (!account) return
    this.state = 'calling'; this.seated = false
    const endpoint = new URL('/wizbattle/live', account.origin)
    endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = this.socket = new WebSocket(endpoint)
    socket.onopen = () => socket.send(JSON.stringify({ type: 'enter', rules: RULES, room: account.room, key: this.key, bearer: account.bearer }))
    socket.onmessage = event => {
      if (this.socket !== socket || typeof event.data !== 'string') return
      let message: WizTell
      try { message = parseWizTell(JSON.parse(event.data)) } catch { socket.close(); return }
      this.hear(message)
    }
    socket.onclose = event => {
      if (this.socket !== socket) return
      this.socket = null
      // Asking again would not help.
      if (event.code === 4403 || event.code === 4409) { this.state = event.code === 4403 ? 'refused' : 'old'; this.tables = []; this.gone(); return }
      this.state = 'calling'
      // A place in a match is not kept for ever, and neither is the hope of getting back to it.
      if (++this.tries > 12) this.gone()
      this.timer = setTimeout(() => this.call(), Math.min(8000, 300 * 2 ** Math.min(5, this.tries - 1)))
    }
  }
  private hear(message: WizTell) {
    if (message.type === 'see') { this.onSee(message); return }
    if (message.type === 'hall') {
      // The first word of every call. What is about this page's own table, if it still has one, comes before it.
      if (this.state !== 'on') { this.state = 'on'; this.tries = 0; if (!this.seated) this.gone() }
      this.tables = message.tables
    } else if (message.type === 'table') { this.seated = !!message.table; this.refusal = null; if (message.table) this.table = message.table; else this.gone() }
    else if (message.type === 'no') this.refusal = message.why
    else this.onMatch(message)
  }
  private seated = false
  /** False when it could not be said just now. */
  say(message: WizSend | StepsOut): boolean {
    const { socket } = this
    if (this.state !== 'on' || socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 64 * 1024) return false
    if (message.type !== 'in') this.refusal = null
    socket.send(JSON.stringify(message))
    return true
  }
}
