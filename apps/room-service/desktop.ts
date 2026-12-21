// Virtual PC desktop (t-096): who may watch and control this machine's
// desktop, and when. One owner (a Kind Robots admin) at a time. Nothing is
// captured until the owner starts it, and capture, sharing and every grant
// end the moment the owner stops, leaves or disconnects. Members of the
// owner's room see it only while the owner is sharing, view-only unless the
// owner also lets guests control. Transport and identity belong to the
// caller (service.ts); capture and input are injected so this is testable.
import { DESKTOP_KEYS, encodeDesktopFrame, isDesktopInput } from '../../packages/scene-protocol/desktop.ts'
import type { DesktopCommand, DesktopEnded, DesktopInputCommand, DesktopNote, DesktopState } from '../../packages/scene-protocol/desktop.ts'
import type { DesktopMonitor, DesktopSource, DesktopStreamConfig, DesktopUnit } from './desktop-stream.ts'
import { virtualPoint } from './desktop-input.ts'
import type { DesktopInput, DesktopLayout } from './desktop-input.ts'

export type DesktopHost = { source: DesktopSource; input: DesktopInput }
export type DesktopConnection = {
  id: string
  actorId: number
  roomId: string
  role: 'owner' | 'viewer'
  send(message: unknown): void
  sendFrame(frame: Uint8Array): void
  /** Bytes queued on the transport and not yet sent. */
  buffered(): number
  close(): void
}
export class DesktopRefusal extends Error {
  readonly code: 'forbidden' | 'conflict' | 'unavailable'
  constructor(code: DesktopRefusal['code']) { super('Desktop ' + code); this.code = code }
}

/** A viewer this far behind skips ahead to the next key frame instead of falling further back. */
export const DESKTOP_BACKLOG = 1024 * 1024
const BUTTON = { left: 0, right: 1, middle: 2 } as const
type Entry = { conn: DesktopConnection; needKey: boolean; buttons: Set<0 | 1 | 2>; keys: Map<number, boolean>; second: number; inputs: number }

export class DesktopHub {
  private readonly host: DesktopHost
  private readonly shareChanged: (roomId: string, sharing: boolean) => void
  private owner?: Entry
  private viewers = new Map<string, Entry>()
  private layout?: DesktopLayout
  private capture?: { stop(): void }
  private monitor = 0
  private config?: DesktopStreamConfig
  private running = false
  private sharing = false
  private guestControl = false
  private note: DesktopNote = ''
  private generation = 0
  private lastFocus = -Infinity

  private readonly ownerEnded: () => void

  constructor(host: DesktopHost, shareChanged: (roomId: string, sharing: boolean) => void = () => {}, ownerEnded: () => void = () => {}) {
    this.host = host
    this.shareChanged = shareChanged
    this.ownerEnded = ownerEnded
  }

  /** Whether this account holds the desktop and its picture is being captured now. */
  capturingFor(actorId: number) { return this.running && this.owner?.conn.actorId === actorId }

  ownerSession() { return this.owner ? { actorId: this.owner.conn.actorId, roomId: this.owner.conn.roomId } : undefined }
  /** Whether the owner is showing the desktop to this room right now. */
  sharedWith(roomId: string) { return this.sharing && this.owner?.conn.roomId === roomId }
  /** Whether a different account already holds the desktop. */
  heldByOther(actorId: number) { return !!this.owner && this.owner.conn.actorId !== actorId }

  /** Admit a connection the caller has already authenticated and authorized. */
  async admit(conn: DesktopConnection) {
    if (conn.role === 'viewer') {
      if (!this.sharedWith(conn.roomId) || this.viewers.size >= 16) throw new DesktopRefusal('forbidden')
      const entry = this.entry(conn)
      this.viewers.set(conn.id, entry)
      if (this.config) this.sendConfig(entry)
      this.publish()
      return
    }
    if (this.heldByOther(conn.actorId)) throw new DesktopRefusal('conflict')
    // The same admin on another device takes over; the old session ends whole.
    if (this.owner) this.endOwner('replaced')
    const entry = this.owner = this.entry(conn)
    const generation = ++this.generation
    this.note = ''
    try { this.layout = await this.host.input.layout() }
    catch { if (this.owner === entry) { this.endOwner('host-stopped') } ; throw new DesktopRefusal('unavailable') }
    if (this.owner !== entry || generation !== this.generation) throw new DesktopRefusal('conflict')
    this.publish()
  }

  /** A connection closed or was dropped. */
  leave(conn: DesktopConnection) {
    if (this.owner?.conn === conn) { this.endOwner('owner-left', false); return }
    const entry = this.viewers.get(conn.id)
    if (!entry || entry.conn !== conn) return
    this.release(entry)
    this.viewers.delete(conn.id)
    this.publish()
  }

  /** End the owner's session and everything that depends on it. */
  endOwner(reason: DesktopEnded['reason'], notify = true) {
    const entry = this.owner
    if (!entry) return
    this.stopCapture()
    this.endShare(reason === 'replaced' ? 'owner-left' : reason)
    this.release(entry)
    this.owner = undefined
    this.layout = undefined
    this.note = ''
    this.generation++
    this.host.input.close()
    this.ownerEnded()
    if (notify) { entry.conn.send({ type: 'desktop-ended', reason }); entry.conn.close() }
  }

  /** The host switched the desktop off, or the service is closing. */
  shutdown() { this.endOwner('host-stopped') }

  command(conn: DesktopConnection, command: DesktopCommand) {
    const owner = this.owner?.conn === conn
    const entry = owner ? this.owner! : this.viewers.get(conn.id)
    if (!entry || entry.conn !== conn) throw new DesktopRefusal('forbidden')
    if (isDesktopInput(command)) { this.input(entry, owner, command); return }
    if (!owner) throw new DesktopRefusal('forbidden')
    if (command.type === 'edit-focus') {
      const now = Date.now()
      if (!this.running || !this.host.input.ready() || now - this.lastFocus < 240) return
      this.lastFocus = now
      const generation = this.generation, capture = this.capture
      const reply = (editable: boolean) => {
        if (this.owner === entry && this.running && this.generation === generation && this.capture === capture && this.host.input.ready())
          conn.send({ type: 'desktop-edit-focus', request: command.request, editable })
      }
      void (this.host.input.editableFocus?.() ?? Promise.resolve(false)).then(reply, () => reply(false))
      return
    }
    if (command.type === 'start') {
      const monitor = this.layout?.monitors[command.monitor]
      if (!this.layout || !monitor) throw new DesktopRefusal('unavailable')
      if (this.running && this.monitor === command.monitor) { this.publish(); return }
      this.stopCapture()
      this.releaseEveryone()
      this.monitor = command.monitor
      this.startCapture(monitor)
    } else if (command.type === 'stop') {
      this.stopCapture()
      this.endShare('stopped')
      this.releaseEveryone()
      this.note = ''
    } else if (command.type === 'share') {
      if (command.on) {
        if (!this.running) throw new DesktopRefusal('conflict')
        if (!this.sharing) { this.sharing = true; this.shareChanged(conn.roomId, true) }
      } else this.endShare('share-ended')
    } else {
      if (command.on && !this.sharing) throw new DesktopRefusal('conflict')
      this.guestControl = command.on
      if (!command.on) for (const viewer of this.viewers.values()) this.release(viewer)
    }
    this.publish()
  }

  private entry(conn: DesktopConnection): Entry {
    return { conn, needKey: true, buttons: new Set(), keys: new Map(), second: 0, inputs: 0 }
  }

  private input(entry: Entry, owner: boolean, command: DesktopInputCommand) {
    if (!owner && !(this.sharing && this.guestControl)) throw new DesktopRefusal('forbidden')
    const monitor = this.layout?.monitors[this.monitor]
    if (!this.running || !this.layout || !monitor || !this.host.input.ready()) return
    // A flood is never queued onto the host: moves are dropped first, then the connection.
    const second = Math.floor(Date.now() / 1000)
    if (second !== entry.second) { entry.second = second; entry.inputs = 0 }
    if (++entry.inputs > 1500) throw new DesktopRefusal('conflict')
    if (entry.inputs > 240 && command.type === 'move') return
    const input = this.host.input
    if (command.type === 'move' || command.type === 'button') input.move(...virtualPoint(this.layout.virtual, monitor, command.x, command.y))
    if (command.type === 'button') {
      const button = BUTTON[command.button]
      if (command.down) entry.buttons.add(button)
      else if (!entry.buttons.delete(button)) return
      input.button(button, command.down)
    } else if (command.type === 'wheel') input.wheel(command.dx, command.dy)
    else if (command.type === 'key') {
      const [vk, extended] = DESKTOP_KEYS[command.code]!
      if (command.down) entry.keys.set(vk, extended === 1)
      else if (!entry.keys.delete(vk)) return
      input.key(vk, extended === 1, command.down)
    } else if (command.type === 'text') input.text(command.text)
  }

  /** Let go of whatever this connection was holding down. */
  private release(entry: Entry) {
    for (const button of entry.buttons) this.host.input.button(button, false)
    for (const [vk, extended] of entry.keys) this.host.input.key(vk, extended, false)
    entry.buttons.clear(); entry.keys.clear()
  }
  private releaseEveryone() {
    if (this.owner) this.release(this.owner)
    for (const viewer of this.viewers.values()) this.release(viewer)
  }

  private startCapture(monitor: DesktopMonitor) {
    this.running = true
    this.note = 'starting'
    this.config = undefined
    const generation = ++this.generation
    const current = () => generation === this.generation && this.running
    this.capture = this.host.source.start(monitor, {
      config: config => {
        if (!current()) return
        this.config = config
        for (const entry of this.recipients()) { entry.needKey = true; this.sendConfig(entry) }
      },
      unit: unit => { if (current()) this.deliver(unit) },
      ended: failed => {
        if (!current()) return
        this.capture = undefined
        this.running = false
        this.config = undefined
        this.note = failed ? 'capture-failed' : ''
        this.endShare('stopped')
        this.releaseEveryone()
        this.publish()
      },
    })
  }

  private stopCapture() {
    const capture = this.capture
    this.capture = undefined
    this.running = false
    this.config = undefined
    this.generation++
    capture?.stop()
  }

  private endShare(reason: DesktopEnded['reason']) {
    this.guestControl = false
    const roomId = this.owner?.conn.roomId
    for (const viewer of this.viewers.values()) {
      this.release(viewer)
      viewer.conn.send({ type: 'desktop-ended', reason })
      viewer.conn.close()
    }
    this.viewers.clear()
    if (!this.sharing) return
    this.sharing = false
    if (roomId) this.shareChanged(roomId, false)
  }

  private recipients() { return this.owner ? [this.owner, ...this.viewers.values()] : [] }

  private sendConfig(entry: Entry) {
    const config = this.config!
    entry.conn.send({ type: 'desktop-config', codec: config.codec, description: config.description ? config.description.toString('base64') : null })
  }

  private deliver(unit: DesktopUnit) {
    if (this.note === 'starting') { this.note = this.host.input.ready() ? '' : 'input-unavailable'; this.publish() }
    let frame: Uint8Array | undefined
    for (const entry of this.recipients()) {
      if (entry.conn.buffered() > DESKTOP_BACKLOG) { entry.needKey = true; continue }
      if (entry.needKey && !unit.key) continue
      entry.needKey = false
      entry.conn.sendFrame(frame ??= encodeDesktopFrame(unit.key, unit.timestamp, unit.data))
    }
  }

  private state(entry: Entry): DesktopState {
    const owner = entry === this.owner
    return {
      type: 'desktop-state', role: owner ? 'owner' : 'viewer', running: this.running, sharing: this.sharing,
      guestControl: this.guestControl, control: this.running && this.host.input.ready() && (owner || (this.sharing && this.guestControl)),
      monitor: this.monitor, monitors: (this.layout?.monitors ?? []).map(m => ({ width: m.width, height: m.height, primary: m.primary })),
      viewers: this.viewers.size, note: this.note,
    }
  }
  private publish() { for (const entry of this.recipients()) entry.conn.send(this.state(entry)) }
}
