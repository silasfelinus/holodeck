// Virtual PC desktop (roadmap t-096): messages between a client and the room
// service for watching and controlling the host's own desktop. Pure, so both
// sides validate the same way. Remote control of a real PC is the highest
// trust surface in Holodeck: every command is parsed strictly here, pointer
// positions are fractions of the captured monitor, and keys are an allowlist
// of physical key names. No path, command, URL or option ever comes from a
// client.

/** KeyboardEvent.code -> [Windows virtual key, extended key flag]. */
export const DESKTOP_KEYS: Readonly<Record<string, readonly [number, 0 | 1]>> = (() => {
  const keys: Record<string, readonly [number, 0 | 1]> = {
    Enter: [0x0d, 0], Escape: [0x1b, 0], Backspace: [0x08, 0], Tab: [0x09, 0], Space: [0x20, 0],
    Minus: [0xbd, 0], Equal: [0xbb, 0], BracketLeft: [0xdb, 0], BracketRight: [0xdd, 0], Backslash: [0xdc, 0],
    Semicolon: [0xba, 0], Quote: [0xde, 0], Backquote: [0xc0, 0], Comma: [0xbc, 0], Period: [0xbe, 0], Slash: [0xbf, 0],
    CapsLock: [0x14, 0], ScrollLock: [0x91, 0], Pause: [0x13, 0], PrintScreen: [0x2c, 1], NumLock: [0x90, 1],
    ArrowLeft: [0x25, 1], ArrowUp: [0x26, 1], ArrowRight: [0x27, 1], ArrowDown: [0x28, 1],
    Insert: [0x2d, 1], Delete: [0x2e, 1], Home: [0x24, 1], End: [0x23, 1], PageUp: [0x21, 1], PageDown: [0x22, 1],
    ShiftLeft: [0xa0, 0], ShiftRight: [0xa1, 0], ControlLeft: [0xa2, 0], ControlRight: [0xa3, 1],
    AltLeft: [0xa4, 0], AltRight: [0xa5, 1], MetaLeft: [0x5b, 1], MetaRight: [0x5c, 1], ContextMenu: [0x5d, 1],
    NumpadMultiply: [0x6a, 0], NumpadAdd: [0x6b, 0], NumpadSubtract: [0x6d, 0], NumpadDecimal: [0x6e, 0],
    NumpadDivide: [0x6f, 1], NumpadEnter: [0x0d, 1],
    AudioVolumeMute: [0xad, 1], AudioVolumeDown: [0xae, 1], AudioVolumeUp: [0xaf, 1],
    MediaTrackNext: [0xb0, 1], MediaTrackPrevious: [0xb1, 1], MediaPlayPause: [0xb3, 1],
  }
  for (let i = 0; i < 26; i++) keys['Key' + String.fromCharCode(65 + i)] = [0x41 + i, 0]
  for (let i = 0; i < 10; i++) { keys['Digit' + i] = [0x30 + i, 0]; keys['Numpad' + i] = [0x60 + i, 0] }
  for (let i = 1; i <= 12; i++) keys['F' + i] = [0x6f + i, 0]
  return Object.freeze(keys)
})()

export type DesktopButton = 'left' | 'right' | 'middle'
export const DESKTOP_BUTTONS: readonly DesktopButton[] = ['left', 'right', 'middle']
export const MAX_DESKTOP_MONITORS = 8
export const MAX_DESKTOP_TEXT = 32

export type DesktopCommand =
  | { type: 'start'; monitor: number }
  | { type: 'stop' }
  | { type: 'edit-focus'; request: number }
  | { type: 'share'; on: boolean }
  | { type: 'guest-control'; on: boolean }
  | { type: 'move'; x: number; y: number }
  | { type: 'button'; button: DesktopButton; down: boolean; x: number; y: number }
  | { type: 'wheel'; dx: number; dy: number }
  | { type: 'key'; code: string; down: boolean }
  | { type: 'text'; text: string }
export type DesktopInputCommand = Extract<DesktopCommand, { type: 'move' | 'button' | 'wheel' | 'key' | 'text' }>

function fields(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length ||
      keys.some(key => !Object.hasOwn(value, key))) throw new Error('Invalid desktop command')
  return value as Record<string, unknown>
}
const unit = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) throw new Error('Invalid desktop position')
  return value
}
const flag = (value: unknown): boolean => {
  if (typeof value !== 'boolean') throw new Error('Invalid desktop flag')
  return value
}
const notch = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < -10 || value > 10) throw new Error('Invalid desktop scroll')
  return value
}

/** Printable text only: no control, bidi-override or private-use characters. */
export function desktopText(value: unknown): string {
  if (typeof value !== 'string' || !value.length || value.length > MAX_DESKTOP_TEXT ||
      /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ue000-\uf8ff\ufff0-\uffff]/.test(value) ||
      /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(value)) throw new Error('Invalid desktop text')
  return value
}

export function parseDesktopCommand(value: unknown): DesktopCommand {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'start') {
    const cmd = fields(value, ['type', 'monitor'])
    if (typeof cmd.monitor !== 'number' || !Number.isInteger(cmd.monitor) || cmd.monitor < 0 || cmd.monitor >= MAX_DESKTOP_MONITORS)
      throw new Error('Invalid desktop monitor')
    return { type, monitor: cmd.monitor }
  }
  if (type === 'edit-focus') return { type, request: focusRequest(fields(value, ['type', 'request']).request) }
  if (type === 'stop') { fields(value, ['type']); return { type } }
  if (type === 'share' || type === 'guest-control') return { type, on: flag(fields(value, ['type', 'on']).on) }
  if (type === 'move') {
    const cmd = fields(value, ['type', 'x', 'y'])
    return { type, x: unit(cmd.x), y: unit(cmd.y) }
  }
  if (type === 'button') {
    const cmd = fields(value, ['type', 'button', 'down', 'x', 'y'])
    if (!DESKTOP_BUTTONS.includes(cmd.button as DesktopButton)) throw new Error('Invalid desktop button')
    return { type, button: cmd.button as DesktopButton, down: flag(cmd.down), x: unit(cmd.x), y: unit(cmd.y) }
  }
  if (type === 'wheel') {
    const cmd = fields(value, ['type', 'dx', 'dy'])
    const dx = notch(cmd.dx), dy = notch(cmd.dy)
    if (!dx && !dy) throw new Error('Invalid desktop scroll')
    return { type, dx, dy }
  }
  if (type === 'key') {
    const cmd = fields(value, ['type', 'code', 'down'])
    if (typeof cmd.code !== 'string' || !Object.hasOwn(DESKTOP_KEYS, cmd.code)) throw new Error('Invalid desktop key')
    return { type, code: cmd.code, down: flag(cmd.down) }
  }
  if (type === 'text') return { type, text: desktopText(fields(value, ['type', 'text']).text) }
  throw new Error('Invalid desktop command')
}

export function isDesktopInput(command: DesktopCommand): command is DesktopInputCommand {
  return command.type === 'move' || command.type === 'button' || command.type === 'wheel' || command.type === 'key' || command.type === 'text'
}

// What the room service tells a desktop connection.
export type DesktopNote = '' | 'starting' | 'capture-failed' | 'input-unavailable' | 'host-stopped'
export type DesktopMonitorInfo = { width: number; height: number; primary: boolean }
export type DesktopState = {
  type: 'desktop-state'
  role: 'owner' | 'viewer'
  running: boolean
  /** The owner is showing the desktop to the room. */
  sharing: boolean
  /** Viewers may move the pointer and type. Off whenever sharing is off. */
  guestControl: boolean
  /** This connection may send input now. */
  control: boolean
  monitor: number
  monitors: DesktopMonitorInfo[]
  viewers: number
  note: DesktopNote
}
export type DesktopConfig = { type: 'desktop-config'; codec: string; description: string | null }
export type DesktopEnded = { type: 'desktop-ended'; reason: 'stopped' | 'owner-left' | 'share-ended' | 'replaced' | 'host-stopped' | 'denied' }
export type DesktopError = { type: 'desktop-error'; code: 'invalid' | 'forbidden' | 'conflict' | 'unavailable' }
export type DesktopEvent = DesktopState | DesktopConfig | DesktopEnded | DesktopError |
  { type: 'desktop-edit-focus'; request: number; editable: boolean }

function focusRequest(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > 2147483647)
    throw new Error('Invalid desktop focus request')
  return value
}

const NOTES: readonly DesktopNote[] = ['', 'starting', 'capture-failed', 'input-unavailable', 'host-stopped']
const ENDED: readonly DesktopEnded['reason'][] = ['stopped', 'owner-left', 'share-ended', 'replaced', 'host-stopped', 'denied']
const ERRORS: readonly DesktopError['code'][] = ['invalid', 'forbidden', 'conflict', 'unavailable']
const count = (value: unknown, max: number): number => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > max) throw new Error('Invalid desktop state')
  return value
}

export function parseDesktopEvent(value: unknown): DesktopEvent {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'desktop-edit-focus') {
    const e = fields(value, ['type', 'request', 'editable'])
    return { type, request: focusRequest(e.request), editable: flag(e.editable) }
  }
  if (type === 'desktop-state') {
    const s = fields(value, ['type', 'role', 'running', 'sharing', 'guestControl', 'control', 'monitor', 'monitors', 'viewers', 'note'])
    if ((s.role !== 'owner' && s.role !== 'viewer') || !Array.isArray(s.monitors) || s.monitors.length > MAX_DESKTOP_MONITORS ||
        !NOTES.includes(s.note as DesktopNote)) throw new Error('Invalid desktop state')
    const monitors = s.monitors.map(row => {
      const m = fields(row, ['width', 'height', 'primary'])
      const width = count(m.width, 16384), height = count(m.height, 16384)
      if (!width || !height) throw new Error('Invalid desktop monitor')
      return { width, height, primary: flag(m.primary) }
    })
    return { type, role: s.role, running: flag(s.running), sharing: flag(s.sharing), guestControl: flag(s.guestControl),
      control: flag(s.control), monitor: count(s.monitor, MAX_DESKTOP_MONITORS - 1), monitors, viewers: count(s.viewers, 256),
      note: s.note as DesktopNote }
  }
  if (type === 'desktop-config') {
    const c = fields(value, ['type', 'codec', 'description'])
    if (typeof c.codec !== 'string' || !/^(avc1\.[0-9a-fA-F]{6}|vp8)$/.test(c.codec) ||
        (c.description !== null && (typeof c.description !== 'string' || c.description.length > 4096 || !/^[A-Za-z0-9+/]*={0,2}$/.test(c.description))))
      throw new Error('Invalid desktop stream')
    return { type, codec: c.codec, description: c.description as string | null }
  }
  if (type === 'desktop-ended') {
    const e = fields(value, ['type', 'reason'])
    if (!ENDED.includes(e.reason as DesktopEnded['reason'])) throw new Error('Invalid desktop end')
    return { type, reason: e.reason as DesktopEnded['reason'] }
  }
  if (type === 'desktop-error') {
    const e = fields(value, ['type', 'code'])
    if (!ERRORS.includes(e.code as DesktopError['code'])) throw new Error('Invalid desktop error')
    return { type, code: e.code as DesktopError['code'] }
  }
  throw new Error('Invalid desktop event')
}

// Room socket notice, sent only to members who asked with { type: 'desktop-watch' }.
export type DesktopShareNotice = {
  type: 'desktop-share'; roomId: string
  /** The desktop is switched on at the host and reachable from this page's address. */
  available: boolean
  /** This account may start and control it (Kind Robots admin). */
  canHost: boolean
  /** It is being shown to this room right now. */
  sharing: boolean
}
export function parseDesktopShare(value: unknown): DesktopShareNotice {
  const n = fields(value, ['type', 'roomId', 'available', 'canHost', 'sharing'])
  if (n.type !== 'desktop-share' || typeof n.roomId !== 'string' || n.roomId.length > 64) throw new Error('Invalid desktop notice')
  return { type: 'desktop-share', roomId: n.roomId, available: flag(n.available), canHost: flag(n.canHost), sharing: flag(n.sharing) }
}

// Video frames are binary: one flags byte (bit 0: key frame), a 32-bit
// millisecond timestamp, then one encoded picture.
export const DESKTOP_FRAME_HEADER = 5
export const MAX_DESKTOP_FRAME = 8 * 1024 * 1024
export function encodeDesktopFrame(key: boolean, timestamp: number, data: Uint8Array): Uint8Array {
  const frame = new Uint8Array(DESKTOP_FRAME_HEADER + data.length)
  frame[0] = key ? 1 : 0
  new DataView(frame.buffer).setUint32(1, Math.floor(timestamp) >>> 0)
  frame.set(data, DESKTOP_FRAME_HEADER)
  return frame
}
export function decodeDesktopFrame(buffer: ArrayBuffer): { key: boolean; timestamp: number; data: Uint8Array } {
  if (buffer.byteLength <= DESKTOP_FRAME_HEADER || buffer.byteLength > MAX_DESKTOP_FRAME + DESKTOP_FRAME_HEADER) throw new Error('Invalid desktop frame')
  const view = new DataView(buffer)
  const flags = view.getUint8(0)
  if (flags > 1) throw new Error('Invalid desktop frame')
  return { key: flags === 1, timestamp: view.getUint32(1), data: new Uint8Array(buffer, DESKTOP_FRAME_HEADER) }
}
