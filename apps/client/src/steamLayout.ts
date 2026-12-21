// Steam library (t-097): the tablet's Steam shelf and the controller "game
// keys". Pure, so the layout, paging and key mapping are unit tested.
import type { Rect } from './desktopLayout.ts'
import type { DesktopCommand } from '../../../packages/scene-protocol/desktop.ts'

/** The Desktop page's button that opens the Steam shelf. */
export const STEAM_TABLET_ENTRY: Rect = { x: 488, y: 156, width: 248, height: 38 }
export const STEAM_SLOTS = 5
const SLOT = { x: 32, y: 192, width: 128, height: 192, gap: 16 }
export function steamSlotRect(index: number): Rect {
  return { x: SLOT.x + index * (SLOT.width + SLOT.gap), y: SLOT.y, width: SLOT.width, height: SLOT.height }
}
export type SteamTabletAction = 'steam-prev' | 'steam-next' | 'steam-sort' | 'steam-search' | 'steam-play' | 'steam-quit' | 'steam-keys' |
  'steam-slot-0' | 'steam-slot-1' | 'steam-slot-2' | 'steam-slot-3' | 'steam-slot-4'
export const STEAM_TABLET_BUTTONS: Record<Exclude<SteamTabletAction, `steam-slot-${number}`>, Rect> = {
  'steam-prev': { x: 32, y: 412, width: 96, height: 44 },
  'steam-sort': { x: 140, y: 412, width: 240, height: 44 },
  'steam-search': { x: 392, y: 412, width: 236, height: 44 },
  'steam-next': { x: 640, y: 412, width: 96, height: 44 },
  'steam-play': { x: 32, y: 462, width: 232, height: 44 },
  'steam-quit': { x: 276, y: 462, width: 224, height: 44 },
  'steam-keys': { x: 512, y: 462, width: 224, height: 44 },
}
const inside = (rect: Rect, x: number, y: number) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height
export function steamTabletActionAt(x: number, y: number): SteamTabletAction | null {
  for (let i = 0; i < STEAM_SLOTS; i++) if (inside(steamSlotRect(i), x, y)) return ('steam-slot-' + i) as SteamTabletAction
  for (const [action, rect] of Object.entries(STEAM_TABLET_BUTTONS)) if (inside(rect, x, y)) return action as SteamTabletAction
  return null
}
export function isSteamTabletAction(action: unknown): action is SteamTabletAction {
  return typeof action === 'string' && (Object.hasOwn(STEAM_TABLET_BUTTONS, action) || /^steam-slot-[0-4]$/.test(action))
}

export type SteamTabletSlot = { appId: number; name: string; detail: string; cover: ImageBitmap | null; selected: boolean; running: boolean }
export type SteamTabletState = {
  /** Steam is switched on at the PC and this account may use it. */
  available: boolean
  status: string
  slots: SteamTabletSlot[]
  page: number
  pages: number
  sortLabel: string
  query: string
  /** Name, size and last played of the chosen game. */
  selectedLine: string
  playLabel: string
  canPlay: boolean
  quitLabel: string
  canQuit: boolean
  gameKeys: boolean
  /** Game keys can be switched on: the desktop is running and this page controls it. */
  canGameKeys: boolean
}

/** Pages of the shelf, five covers each, and the page that shows a given index. */
export function steamPages(count: number) { return Math.max(1, Math.ceil(count / STEAM_SLOTS)) }
export function steamPageOf(index: number) { return index < 0 ? 0 : Math.floor(index / STEAM_SLOTS) }

// Game keys: with no game-controller driver on the PC, the Quest controllers
// drive a game through the keyboard most PC games already accept.
export type PadReading = { left: { x: number; y: number; stick: boolean }; right: { x: number; y: number; stick: boolean; a: boolean } }
export const GAME_KEYS_DEADZONE = 0.5
export const GAME_KEY_HELP = 'Left stick: W A S D · right stick: arrows · A: Space · press left stick: Shift · press right stick: Enter'

/** The keys the controllers hold down right now. */
export function gameKeysHeld(pad: PadReading): Set<string> {
  const held = new Set<string>()
  const stick = (x: number, y: number, up: string, down: string, left: string, right: string) => {
    if (y < -GAME_KEYS_DEADZONE) held.add(up)
    if (y > GAME_KEYS_DEADZONE) held.add(down)
    if (x < -GAME_KEYS_DEADZONE) held.add(left)
    if (x > GAME_KEYS_DEADZONE) held.add(right)
  }
  const finite = (value: number) => Number.isFinite(value) ? value : 0
  stick(finite(pad.left.x), finite(pad.left.y), 'KeyW', 'KeyS', 'KeyA', 'KeyD')
  stick(finite(pad.right.x), finite(pad.right.y), 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight')
  if (pad.right.a) held.add('Space')
  if (pad.left.stick) held.add('ShiftLeft')
  if (pad.right.stick) held.add('Enter')
  return held
}

/** Key presses and releases that turn what was held into what is held now. Releases first. */
export function gameKeyChanges(before: ReadonlySet<string>, now: ReadonlySet<string>): DesktopCommand[] {
  const commands: DesktopCommand[] = []
  for (const code of before) if (!now.has(code)) commands.push({ type: 'key', code, down: false })
  for (const code of now) if (!before.has(code)) commands.push({ type: 'key', code, down: true })
  return commands
}
