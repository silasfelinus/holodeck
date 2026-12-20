// Virtual PC desktop (t-096): this page's connection to the host's desktop.
// A Kind Robots admin starts it and controls it; other room members only
// watch, and only while the admin is showing it to the room. Pictures arrive
// as encoded video on their own socket and are decoded here with WebCodecs.
// The session is held in memory like the room's: never stored or put in a URL.
import { decodeDesktopFrame, parseDesktopEvent } from '../../../packages/scene-protocol/desktop'
import type { DesktopCommand, DesktopConfig, DesktopShareNotice, DesktopState } from '../../../packages/scene-protocol/desktop'
import type { DesktopTabletState } from './desktopLayout'

type Credentials = { origin: string; room: string; bearer: string }
const NOTES: Record<string, string> = {
  starting: 'Starting the desktop…',
  'capture-failed': 'The PC could not capture its screen. See the room service log on the PC.',
  'input-unavailable': 'Showing the desktop. Pointer and keyboard are not available on this PC.',
  'host-stopped': 'The desktop was switched off at the PC.',
}

export class DesktopClient {
  private credentials?: Credentials
  private notice?: DesktopShareNotice
  private socket?: WebSocket
  private state?: DesktopState
  private wanted = false
  private monitor = 0
  private generation = 0
  private failures = 0
  private retry?: number
  private decoder?: VideoDecoder
  private config?: DesktopConfig
  private decoderFailures = 0
  private needKey = true
  private picture?: VideoFrame
  private pendingMove?: { x: number; y: number }
  private lastMoveAt = 0
  private moveTimer?: number
  private message = ''
  private focusSerial = 0
  private editFocus?: { request: number; deadline: number; opened: () => void }

  cancelEditFocus() { this.editFocus = undefined }
  requestEditFocus(opened: () => void) {
    if (!this.control || !this.running || this.state?.role !== 'owner') return
    this.focusSerial = this.focusSerial % 2147483647 + 1
    const request = this.focusSerial
    if (this.send({ type: 'edit-focus', request })) this.editFocus = { request, deadline: performance.now() + 1100, opened }
  }
  /** Decoded pictures so far, for the page's own diagnostics. */
  pictures = 0
  /** Where the pointer last was, as fractions of the monitor. */
  pointer = { x: 0.5, y: 0.5 }
  onChange: () => void = () => {}

  /** The room this page joined; the desktop is only ever opened for it. */
  configure(origin: string, room: string, bearer: string) {
    this.clear()
    this.credentials = { origin, room, bearer }
  }

  /** Leaving the room, signing out or losing access ends everything here. */
  clear() {
    this.wanted = false
    this.close()
    this.credentials = undefined
    this.notice = undefined
    this.message = ''
    this.onChange()
  }

  /** The room service's word on whether the desktop is available, hostable and shared. */
  setNotice(notice: DesktopShareNotice | null) {
    if (notice && notice.roomId !== this.credentials?.room) return
    this.notice = notice ?? undefined
    const watching = !!notice?.available && notice.sharing && !this.owning()
    if (watching && !this.socket) { this.wanted = true; void this.open() }
    else if (!notice?.available || (!notice.sharing && this.state?.role === 'viewer')) { this.wanted = false; this.close() }
    this.onChange()
  }

  private owning() { return this.state?.role === 'owner' || (this.wanted && !!this.notice?.canHost && !this.notice.sharing) }

  /** Start showing the desktop (admins). Nothing is captured before this. */
  start(monitor = this.monitor) {
    if (!this.credentials || !this.notice?.available || !this.notice.canHost) return
    this.monitor = monitor
    this.wanted = true
    this.message = NOTES.starting!
    if (this.socket?.readyState === WebSocket.OPEN && this.state?.role === 'owner') this.send({ type: 'start', monitor })
    else if (!this.socket) void this.open()
    this.onChange()
  }

  /** Stop: capture, sharing and control all end at the PC. */
  stop() {
    this.wanted = false
    if (this.socket?.readyState === WebSocket.OPEN && this.state?.role === 'owner') this.send({ type: 'stop' })
    this.close()
    this.message = ''
    this.onChange()
  }

  nextMonitor() {
    const count = this.state?.monitors.length ?? 0
    if (this.state?.role === 'owner' && this.state.running && count > 1) this.start((this.state.monitor + 1) % count)
  }
  share(on: boolean) { if (this.state?.role === 'owner') this.send({ type: 'share', on }) }
  guestControl(on: boolean) { if (this.state?.role === 'owner') this.send({ type: 'guest-control', on }) }

  get control() { return !!this.state?.control && this.socket?.readyState === WebSocket.OPEN }
  get running() { return !!this.state?.running }

  /** Pointer position, as fractions of the monitor. Sent at most 60 times a second, latest value wins. */
  move(x: number, y: number) {
    this.pointer = { x, y }
    if (!this.control) return
    this.pendingMove = { x, y }
    const wait = 16 - (performance.now() - this.lastMoveAt)
    if (wait <= 0) this.flushMove()
    else this.moveTimer ??= window.setTimeout(() => { this.moveTimer = undefined; this.flushMove() }, wait)
  }
  private flushMove() {
    const move = this.pendingMove
    this.pendingMove = undefined
    if (!move || !this.control) return
    this.lastMoveAt = performance.now()
    this.send({ type: 'move', ...move })
  }
  /** Any other input: buttons, wheel, keys and text. */
  input(command: DesktopCommand) {
    if (!this.control) return false
    if (command.type === 'button') { this.pendingMove = undefined; this.pointer = { x: command.x, y: command.y } }
    return this.send(command)
  }

  /** The newest decoded picture, once. The caller draws it and closes it. */
  takePicture(): VideoFrame | undefined {
    const picture = this.picture
    this.picture = undefined
    return picture
  }

  snapshot(): DesktopTabletState {
    const state = this.state, notice = this.notice
    const status = this.message || (!this.credentials ? 'Join a private room'
      : !notice ? 'Checking for the PC desktop…'
        : !notice.available ? 'The PC desktop is off, or this address cannot open it'
          : state?.running ? (state.role === 'owner' ? (state.sharing ? 'Shown to the room · ' + state.viewers + ' watching' : 'Private · only you can see it') : 'Shared by the room owner' + (state.control ? ' · you can control it' : ''))
            : notice.canHost ? 'PC desktop ready to start' : notice.sharing ? 'Connecting to the shared desktop…' : 'Nobody is showing a desktop')
    return { available: !!notice?.available, canHost: !!notice?.canHost, connected: !!state, running: !!state?.running, sharing: !!state?.sharing,
      guestControl: !!state?.guestControl, control: this.control, monitor: state?.monitor ?? this.monitor, monitors: state?.monitors.length ?? 0,
      viewers: state?.viewers ?? 0, status }
  }

  private send(command: DesktopCommand) {
    const socket = this.socket
    if (!socket || socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 256 * 1024) return false
    socket.send(JSON.stringify(command))
    return true
  }

  private close() {
    this.cancelEditFocus()
    this.generation++
    window.clearTimeout(this.retry); this.retry = undefined
    window.clearTimeout(this.moveTimer); this.moveTimer = undefined
    const socket = this.socket
    this.socket = undefined
    if (socket) { socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null; socket.close() }
    this.state = undefined
    this.config = undefined
    this.failures = 0
    this.dropDecoder()
  }

  private dropDecoder() {
    const decoder = this.decoder
    this.decoder = undefined
    try { if (decoder && decoder.state !== 'closed') decoder.close() } catch { /* already closed */ }
    this.picture?.close()
    this.picture = undefined
    this.needKey = true
  }

  private again(generation: number) {
    if (generation !== this.generation || !this.wanted || !this.credentials) return
    this.cancelEditFocus()
    const socket = this.socket
    this.socket = undefined
    if (socket) { socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null; socket.close() }
    this.state = undefined
    this.dropDecoder()
    if (++this.failures > 5) { this.wanted = false; this.message = 'Lost the connection to the PC desktop'; this.onChange(); return }
    this.message = 'Reconnecting to the PC desktop…'
    this.onChange()
    this.retry = window.setTimeout(() => void this.open(), Math.min(8000, 500 * 2 ** (this.failures - 1)))
  }

  private async open() {
    const credentials = this.credentials
    if (!credentials || this.socket) return
    const generation = ++this.generation
    try {
      const response = await fetch(credentials.origin + '/rooms/' + credentials.room + '/desktop-ticket', {
        method: 'POST', headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
        body: '{}', credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
      })
      if (generation !== this.generation) return
      if (response.status === 403 || response.status === 409) {
        this.wanted = false
        this.message = response.status === 409 ? 'Another admin is using the PC desktop' : 'The PC desktop is not available to this account here'
        this.onChange()
        return
      }
      if (!response.ok) throw new Error('Desktop unavailable')
      const body = await response.json()
      if (generation !== this.generation) return
      if (typeof body?.ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.ticket)) throw new Error('Invalid desktop ticket')
      const endpoint = new URL('/desktop', credentials.origin)
      endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
      const socket = new WebSocket(endpoint)
      socket.binaryType = 'arraybuffer'
      this.socket = socket
      socket.onopen = () => socket.send(JSON.stringify({ type: 'desktop-join', ticket: body.ticket }))
      socket.onmessage = event => {
        if (generation !== this.generation || this.socket !== socket) return
        if (typeof event.data === 'string') this.receive(event.data, generation)
        else if (event.data instanceof ArrayBuffer) this.decode(event.data)
      }
      socket.onerror = () => socket.close()
      socket.onclose = () => { if (generation === this.generation && this.socket === socket) this.again(generation) }
    } catch {
      if (generation === this.generation) this.again(generation)
    }
  }

  private receive(text: string, generation: number) {
    let event
    try { event = parseDesktopEvent(JSON.parse(text)) } catch { this.again(generation); return }
    if (event.type === 'desktop-edit-focus') {
      const pending = this.editFocus
      if (pending?.request === event.request) {
        this.cancelEditFocus()
        if (event.editable && this.control && this.running && this.state?.role === 'owner' && performance.now() <= pending.deadline) pending.opened()
      }
      return
    }
    if (event.type === 'desktop-state') {
      const first = !this.state
      this.state = event
      this.failures = 0
      this.message = NOTES[event.note] ?? ''
      // An owner who asked for the desktop gets it as soon as the session is up, also after a reconnect.
      if (first && event.role === 'owner' && this.wanted && !event.running) this.send({ type: 'start', monitor: Math.min(this.monitor, Math.max(0, event.monitors.length - 1)) })
      if (event.role === 'owner') this.monitor = event.monitor
      if (!event.running) this.dropDecoder()
    } else if (event.type === 'desktop-config') {
      this.config = event
      this.decoderFailures = 0
      this.startDecoder()
    } else if (event.type === 'desktop-ended') {
      this.wanted = false
      this.close()
      this.message = event.reason === 'replaced' ? 'The PC desktop moved to another of your devices'
        : event.reason === 'host-stopped' ? NOTES['host-stopped']!
          : event.reason === 'denied' ? 'Access to the PC desktop ended' : ''
    } else if (event.code !== 'invalid') {
      this.message = event.code === 'conflict' ? 'Start the desktop before sharing it' : event.code === 'unavailable' ? 'The PC desktop is not ready' : 'Not allowed'
    }
    this.onChange()
  }

  private startDecoder() {
    const config = this.config
    this.dropDecoder()
    if (!config) return
    if (typeof VideoDecoder === 'undefined') { this.message = 'This browser cannot show the desktop picture'; return }
    try {
      const decoder: VideoDecoder = new VideoDecoder({
        output: picture => {
          if (this.decoder !== decoder) { picture.close(); return }
          this.picture?.close()
          this.picture = picture
          this.pictures++
        },
        error: () => {
          if (this.decoder !== decoder) return
          // A decoder that fails is rebuilt and waits for the next key frame, a few times.
          if (++this.decoderFailures > 3) { this.dropDecoder(); this.message = 'This browser cannot show the desktop picture'; this.onChange() }
          else this.startDecoder()
        },
      })
      const description = config.description ? Uint8Array.from(atob(config.description), char => char.charCodeAt(0)) : undefined
      decoder.configure({ codec: config.codec, optimizeForLatency: true, ...(description ? { description } : {}) })
      this.decoder = decoder
    } catch { this.message = 'This browser cannot show the desktop picture' }
  }

  private decode(buffer: ArrayBuffer) {
    const decoder = this.decoder
    if (!decoder || decoder.state !== 'configured') return
    let frame
    try { frame = decodeDesktopFrame(buffer) } catch { return }
    // Behind: skip pictures until the next key frame rather than fall further back.
    if (decoder.decodeQueueSize > 6) this.needKey = true
    if (this.needKey && !frame.key) return
    this.needKey = false
    try { decoder.decode(new EncodedVideoChunk({ type: frame.key ? 'key' : 'delta', timestamp: frame.timestamp * 1000, data: frame.data })) }
    catch { this.needKey = true }
  }
}
