// Virtual PC desktop (t-096): where the desktop picture hangs in the room, what a point on the picture means, and the tablet's
// desktop page and keyboard. Pure, so pointer mapping and keys are unit tested.
import type { Pose, Vec3 } from '../../../packages/scene-protocol/index.ts'
import type { DesktopCommand } from '../../../packages/scene-protocol/desktop.ts'
import { DESKTOP_KEYS } from '../../../packages/scene-protocol/desktop.ts'
import { cinemaScreenPose } from './cinemaLayout.ts'

/** The media station's screen, in metres. The desktop picture fits inside it. */
export const DESKTOP_SCREEN = { width: 4, height: 2.25 }

/** Size of the desktop picture for a monitor of this shape, filling the screen without stretching. */
export function desktopPictureSize(width: number, height: number): [number, number] {
  if (!(width > 0) || !(height > 0)) return [DESKTOP_SCREEN.width, DESKTOP_SCREEN.height]
  const scale = Math.min(DESKTOP_SCREEN.width / width, DESKTOP_SCREEN.height / height)
  return [width * scale, height * scale]
}

/** A point of the picture (texture coordinates, v up) as fractions of the monitor from its top left. */
export function desktopPoint(u: number, v: number): { x: number; y: number } | null {
  if (!Number.isFinite(u) || !Number.isFinite(v)) return null
  const clamp = (value: number) => Math.min(1, Math.max(0, value))
  return { x: clamp(u), y: clamp(1 - v) }
}

function axes(spawn: Pose) {
  const [x, y, z, w] = spawn.rotation
  return {
    forward: [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))],
  }
}

/** The picture hangs just in front of the cinema screen, so the two never fight for the same surface. */
export function desktopPicturePose(spawn: Pose): Pose {
  const screen = cinemaScreenPose(spawn), { forward } = axes(spawn)
  return { position: [0, 1, 2].map(i => screen.position[i]! - forward[i]! * 0.03) as Vec3, rotation: [...spawn.rotation] }
}

// The tablet (768 x 512 texture).
export type Rect = { x: number; y: number; width: number; height: number }
export type DesktopTabletAction = 'desk-toggle' | 'desk-monitor' | 'desk-share' | 'desk-guests' | 'desk-keys' |
  'desk-scroll-up' | 'desk-scroll-down' | 'desk-right-click' | 'desk-escape' | 'desk-enter'
export const DESKTOP_TABLET_BUTTONS: Record<DesktopTabletAction, Rect> = {
  'desk-toggle': { x: 32, y: 200, width: 344, height: 60 },
  'desk-monitor': { x: 392, y: 200, width: 344, height: 60 },
  'desk-share': { x: 32, y: 272, width: 344, height: 60 },
  'desk-guests': { x: 392, y: 272, width: 344, height: 60 },
  'desk-keys': { x: 32, y: 344, width: 224, height: 60 },
  'desk-scroll-up': { x: 272, y: 344, width: 224, height: 60 },
  'desk-scroll-down': { x: 512, y: 344, width: 224, height: 60 },
  'desk-right-click': { x: 32, y: 416, width: 224, height: 56 },
  'desk-escape': { x: 272, y: 416, width: 224, height: 56 },
  'desk-enter': { x: 512, y: 416, width: 224, height: 56 },
}
/** The header button that opens the desktop page from any tablet page. */
export const DESKTOP_TABLET_ENTRY: Rect = { x: 376, y: 18, width: 172, height: 54 }
const inside = (rect: Rect, x: number, y: number) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
export function desktopTabletActionAt(x: number, y: number): DesktopTabletAction | null {
  for (const [action, rect] of Object.entries(DESKTOP_TABLET_BUTTONS)) if (inside(rect, x, y)) return action as DesktopTabletAction
  return null
}
export function isDesktopTabletAction(action: unknown): action is DesktopTabletAction {
  return typeof action === 'string' && Object.hasOwn(DESKTOP_TABLET_BUTTONS, action)
}
export type DesktopTabletState = {
  /** The desktop is switched on at the host and reachable from this page. */
  available: boolean
  /** This account may start and control it. */
  canHost: boolean
  connected: boolean
  running: boolean
  sharing: boolean
  guestControl: boolean
  control: boolean
  monitor: number
  monitors: number
  viewers: number
  status: string
}

// The tablet keyboard: the whole tablet face while it is open.
export type SoftModifier = 'ShiftLeft' | 'ControlLeft' | 'AltLeft'
export type SoftKey =
  | { kind: 'char'; char: string }
  | { kind: 'key'; code: string }
  | { kind: 'modifier'; code: SoftModifier }
  | { kind: 'wheel'; dy: 1 | -1 }
  | { kind: 'right-click' }
  | { kind: 'layer' }
  | { kind: 'back' }
export type SoftLayer = 'letters' | 'symbols'
export type SoftButton = { rect: Rect; label: string; key: SoftKey }
const LETTER_ROWS = ['1234567890', 'qwertyuiop', "asdfghjkl'", 'zxcvbnm,./']
const SYMBOL_ROWS = ['!@#$%^&*()', '-_=+[]{}\\|', ';:"`~<>?\'/']
const FUNCTION_ROW = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F8', 'F10', 'F11', 'F12']
const column = (index: number, span = 1): Pick<Rect, 'x' | 'width'> => ({ x: 32 + 71 * index, width: 71 * span - 6 })
const row = (index: number): Pick<Rect, 'y' | 'height'> => ({ y: 72 + 56 * index, height: 50 })

export function desktopKeyboard(layer: SoftLayer): SoftButton[] {
  const keys: SoftButton[] = [
    { rect: { x: 32, y: 10, width: 190, height: 50 }, label: '← Desktop', key: { kind: 'back' } },
    { rect: { x: 546, y: 10, width: 190, height: 50 }, label: layer === 'letters' ? '!#1 · F-keys' : 'abc', key: { kind: 'layer' } },
  ]
  const rows = layer === 'letters' ? LETTER_ROWS : SYMBOL_ROWS
  rows.forEach((chars, r) => Array.from(chars).forEach((char, c) => keys.push({ rect: { ...column(c), ...row(r) }, label: char, key: { kind: 'char', char } })))
  if (layer === 'symbols') FUNCTION_ROW.forEach((code, c) => keys.push({ rect: { ...column(c), ...row(3) }, label: code, key: { kind: 'key', code } }))
  keys.push(
    { rect: { ...column(0, 2), ...row(4) }, label: 'Shift', key: { kind: 'modifier', code: 'ShiftLeft' } },
    { rect: { ...column(2, 4), ...row(4) }, label: 'Space', key: { kind: 'key', code: 'Space' } },
    { rect: { ...column(6, 2), ...row(4) }, label: '⌫', key: { kind: 'key', code: 'Backspace' } },
    { rect: { ...column(8, 2), ...row(4) }, label: 'Enter', key: { kind: 'key', code: 'Enter' } },
  )
  const fifth: [string, SoftKey][] = [['Esc', { kind: 'key', code: 'Escape' }], ['Tab', { kind: 'key', code: 'Tab' }],
    ['Ctrl', { kind: 'modifier', code: 'ControlLeft' }], ['Alt', { kind: 'modifier', code: 'AltLeft' }], ['Win', { kind: 'key', code: 'MetaLeft' }],
    ['Del', { kind: 'key', code: 'Delete' }], ['←', { kind: 'key', code: 'ArrowLeft' }], ['↑', { kind: 'key', code: 'ArrowUp' }],
    ['↓', { kind: 'key', code: 'ArrowDown' }], ['→', { kind: 'key', code: 'ArrowRight' }]]
  fifth.forEach(([label, key], c) => keys.push({ rect: { ...column(c), ...row(5) }, label, key }))
  const sixth: [string, SoftKey][] = [['Home', { kind: 'key', code: 'Home' }], ['End', { kind: 'key', code: 'End' }],
    ['PgUp', { kind: 'key', code: 'PageUp' }], ['PgDn', { kind: 'key', code: 'PageDown' }]]
  sixth.forEach(([label, key], c) => keys.push({ rect: { ...column(c), ...row(6) }, label, key }))
  keys.push(
    { rect: { ...column(4, 2), ...row(6) }, label: 'Scroll ▲', key: { kind: 'wheel', dy: 1 } },
    { rect: { ...column(6, 2), ...row(6) }, label: 'Scroll ▼', key: { kind: 'wheel', dy: -1 } },
    { rect: { ...column(8, 2), ...row(6) }, label: 'Right click', key: { kind: 'right-click' } },
  )
  return keys
}
export function desktopKeyAt(layer: SoftLayer, x: number, y: number): SoftKey | null {
  return desktopKeyboard(layer).find(button => inside(button.rect, x, y))?.key ?? null
}

const CHAR_CODES: Record<string, string> = { ',': 'Comma', '.': 'Period', '/': 'Slash', "'": 'Quote', ';': 'Semicolon', '-': 'Minus', '=': 'Equal',
  '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash', '`': 'Backquote' }
/** The physical key that types this character on a US layout, if it is unshifted there. */
export function charCode(char: string): string | null {
  if (/^[a-z]$/.test(char)) return 'Key' + char.toUpperCase()
  if (/^[0-9]$/.test(char)) return 'Digit' + char
  return CHAR_CODES[char] ?? null
}

/**
 * What one tablet key press sends, given the modifiers armed before it.
 * Shift, Ctrl and Alt are one-shot: armed by a tap, used by the next key.
 * Plain typing goes as text, so it does not depend on the PC's keyboard
 * layout; with Ctrl or Alt armed it goes as real key presses (Ctrl+C, Alt+Tab).
 */
export function softKeyCommands(key: SoftKey, armed: ReadonlySet<SoftModifier>, pointer: { x: number; y: number }):
    { commands: DesktopCommand[]; armed: Set<SoftModifier> } {
  if (key.kind === 'modifier') {
    const next = new Set(armed)
    if (!next.delete(key.code)) next.add(key.code)
    return { commands: [], armed: next }
  }
  if (key.kind === 'layer' || key.kind === 'back') return { commands: [], armed: new Set(armed) }
  if (key.kind === 'wheel') return { commands: [{ type: 'wheel', dx: 0, dy: key.dy * 3 }], armed: new Set(armed) }
  if (key.kind === 'right-click') return { commands: [{ type: 'button', button: 'right', down: true, ...pointer }, { type: 'button', button: 'right', down: false, ...pointer }], armed: new Set(armed) }
  const chord = armed.has('ControlLeft') || armed.has('AltLeft')
  if (key.kind === 'char' && !chord) return { commands: [{ type: 'text', text: armed.has('ShiftLeft') ? key.char.toUpperCase() : key.char }], armed: new Set() }
  const code = key.kind === 'key' ? key.code : charCode(key.char)
  if (!code || !Object.hasOwn(DESKTOP_KEYS, code)) return { commands: key.kind === 'char' ? [{ type: 'text', text: key.char }] : [], armed: new Set() }
  const held = (['ControlLeft', 'AltLeft', 'ShiftLeft'] as const).filter(modifier => armed.has(modifier))
  return {
    commands: [...held.map(modifier => ({ type: 'key' as const, code: modifier, down: true })), { type: 'key', code, down: true }, { type: 'key', code, down: false },
      ...held.reverse().map(modifier => ({ type: 'key' as const, code: modifier, down: false }))],
    armed: new Set(),
  }
}

/** Monitor button label: which screen is shown and how many there are. */
export function monitorLabel(monitor: number, monitors: number) {
  return monitors > 1 ? 'Screen ' + (monitor + 1) + ' of ' + monitors + ' ▸' : 'One screen'
}
