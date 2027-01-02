import type { BookPlayer } from './bookPlayer'
import type { MatureMedia, MaturePinKey } from './matureMedia.ts'
import type { MeshTransformAction } from '../../../packages/scene-protocol/mesh-catalog.ts'
import { HEAD_FEATURES, type HeadSlot } from '../../../packages/scene-protocol/head-features.ts'
import type { AvatarAction } from './avatarWardrobe.ts'
import { SHAPE_SLIDERS } from '../../../packages/scene-protocol/makeover.ts'
import type { TransportAction, TransportState } from './mediaTransport.ts'
import type { MediaShelf, MediaShelves } from './mediaTablet.ts'
import type { SurfaceRow, TileSource } from './mediaBrowser.ts'
import type { TileArt } from './libraryTileArt.ts'
import { DESKTOP_TABLET_ENTRY, desktopTabletActionAt } from './desktopLayout.ts'
import { STEAM_TABLET_ENTRY, steamTabletActionAt } from './steamLayout.ts'
import { VAULT_TABLET_ENTRY, vaultTabletActionAt } from './vaultLayout.ts'
import type { VaultTabletAction, VaultTabletState } from './vaultLayout.ts'
import type { SteamTabletAction, SteamTabletState } from './steamLayout.ts'
import type { DesktopTabletAction, DesktopTabletState } from './desktopLayout.ts'
import type { DesktopCommand } from '../../../packages/scene-protocol/desktop.ts'
// Local-only tool state. No network command or asset entitlement is implied.
import type { LookId } from './visualLooks.ts'
import { FIT_AXES, FIT_STEPS } from './xrFit.ts'
import type { FitAxis, FitStep } from './xrFit.ts'
export type ToolId = 'tablet'
export type Hand = 'left' | 'right'
export type SnapAngle = 15 | 30 | 45
export type TabletSize = 'regular' | 'large'
export type GripPlacement = 'standard' | 'near' | 'raised'
// Controller-local Babylon coordinates, metres. Finite comfort presets,
// not arbitrary asset transforms or movement of the tracked controller.
export const GRIP_PLACEMENTS: Readonly<Record<GripPlacement, readonly [number, number, number]>> = {
  standard: [0, 0.115, 0.13],
  near: [0, 0.115, 0.09],
  raised: [0, 0.155, 0.13],
} as const satisfies Record<GripPlacement, readonly [number, number, number]>
export const TABLET_SCALE = { regular: 1, large: 1.3 } as const

// WebXR gamepad haptics are optional and browser-specific. Never fall back to
// unrelated vibration APIs or pulse when the local user has not opted in.
export async function pulseToolkitFeedback(enabled: boolean, gamepad: unknown): Promise<boolean> {
  if (!enabled || !gamepad) return false
  try {
    const actuator = (gamepad as { hapticActuators?: readonly { pulse?: (strength: number, ms: number) => Promise<boolean> }[] }).hapticActuators?.[0]
    if (typeof actuator?.pulse !== 'function') return false
    return await actuator.pulse(0.2, 25) === true
  } catch { return false }
}
/** The pages of the music effects (effectsTablet.ts). */
export const EFFECTS_PAGES = ['effects', 'effects-hands', 'effects-screen', 'effects-studio', 'effects-compose', 'effects-saved'] as const
export type EffectsPage = typeof EFFECTS_PAGES[number]
export const isEffectsPage = (page: string | null): page is EffectsPage => (EFFECTS_PAGES as readonly string[]).includes(page as string)
/** Where each body slider's row starts on the tablet's makeover page, and the buttons below them. */
export const shapeSpot = (i: number) => ({ x: i % 2 === 0 ? 32 : 392, y: 206 + Math.floor(i / 2) * 52 })
export const MAKEOVER_ROW = [
  { action: 'avatar-hair-back', x: 32, width: 48 }, { action: 'avatar-head-hairstyle', x: 84, width: 196 }, { action: 'avatar-makeup', x: 286, width: 168 },
  { action: 'avatar-extra-freckles', x: 460, width: 92 }, { action: 'avatar-extra-tattoo', x: 556, width: 84 }, { action: 'avatar-extra-jewelry', x: 644, width: 92 },
] as const
export type TabletPage = 'powers' | 'places' | 'account' | 'sheet' | 'items' | 'decks' | 'messages' | 'guestbook' | 'friends' | 'desktop' | 'desktop-keys' | 'steam' | 'steam-search' | 'comfort' | 'ar-comfort' | 'ar-targets' | 'ar-room' | 'library' | 'looks' | 'media-3d' | 'artwork' | 'library-player' | 'avatar-wardrobe' | 'avatar-pieces' | 'avatar-head' | 'avatar-makeover' | 'sky' | EffectsPage | 'assets' | 'asset-transform' | 'fit' | 'vault' | 'vault-search' | 'gallery-tablet' | 'gallery-menu' | 'familiar' | 'animate' | 'pose-studio' | 'cat-edit'
// The Holodeck Media library on the tablet: the same libraries as the desktop
// browser, as pictures (libraryTablet.ts). These are the presses beside them.
export type LibraryTabletAction = 'lib-up' | TransportAction | 'lib-mature' | 'lib-pin' | `lib-pin-key-${MaturePinKey}` |
  'lib-stop' | 'lib-live-depth' | LibraryMusicAction | 'lib-beside-toggle' | 'lib-beside-next' | 'lib-model-studio' | 'lib-model-place' | 'lib-model-remove' | 'lib-model-clip' | 'lib-model-dance' | 'lib-model-back' | LibraryBookAction
export type LibraryMusicAction = 'lib-shuffle' | 'lib-repeat' | 'lib-favorite' | 'lib-queue' | 'lib-quieter' | 'lib-louder'
export type LibraryBookAction = 'lib-book-back' | 'lib-book-chapters' | 'lib-book-chapter-previous' | 'lib-book-chapter-next' | 'lib-book-speed'
export type LibraryRow = { label: string; detail: string; kind: 'folder' | 'image' | 'video' | 'audio' | 'model' | 'comic' | 'book'; picture?: string }
/** A 3D model chosen on the tablet: its picture, facts, and whether it stands in front of you now. */
export type LibraryModelDetail = { label: string; lines: string[]; tile?: SurfaceRow; drawing: boolean; shown: boolean; status: string; localPreview?: boolean; studio?: { ready: boolean; pending: boolean }
  /** The animation playing now, when there is another to switch to. */
  clip?: string; dance?: { active: boolean } }
/** The audiobook that is open: its cover, where it is, and what to press. */
export type LibraryBookDetail = NonNullable<ReturnType<BookPlayer['view']>> & { tile?: SurfaceRow }
export type LibraryTabletState = {
  queueCount?: number
  available: boolean; library: string; path: string; status: string; notice?: string
  up: boolean; libraries: number; playing: string; transport?: TransportState
  /** What plays, and what is said of it, apart. */
  title?: string; detail?: string
  depth?: { available: boolean; active: boolean; pending: boolean; note: string }
  matureAvailable?: boolean; matureEnabled?: boolean; pinLocked?: boolean; pin?: ReturnType<MatureMedia['view']>
  room?: boolean; roomHost?: boolean
  /** The music that plays while pictures are on show. */
  beside?: { title: string; running: boolean; volume: number }
  model?: LibraryModelDetail; book?: LibraryBookDetail
}
export type LibraryTabletControls = { tabletSnapshot(): LibraryTabletState; tabletActivate(action: LibraryTabletAction): void; seekFraction(fraction: number): void
  /** What the Media tab can start (mediaTablet.ts). */
  shelves(): MediaShelves; openLibraryHome(): void; openShelf(id: MediaShelf['id']): void; shuffleAll(): void
  /** The tiles of the view that is open, and their pictures. */
  tiles(): TileSource; readonly pictures: TileArt }
export function isLibraryTabletAction(action: unknown): action is LibraryTabletAction {
  return typeof action === 'string' && /^lib-(up|stop|live-depth|convert-3d|shuffle|repeat|favorite|queue|quieter|louder|beside-toggle|beside-next|previous|toggle|next|mature|pin|pin-key-(cancel|submit|clear|[0-9])|model-(?:studio|place|remove|clip|back)|book-(?:back|chapters|chapter-previous|chapter-next|speed))$/.test(action)
}
// The tablet's Sky page (t-105): this person's own sky choices, plus the owner's room default.
// How strongly it follows music is on the Music effects pages (effectsTablet.ts).
export type SkyTabletAction = 'sky-previous' | 'sky-next' | 'sky-room' | 'sky-toggle' | 'sky-reduced' | 'sky-save' |
  'sky-follow-music' | 'sky-follow-video' | 'sky-offset-down' | 'sky-offset-up' | 'sky-game' | 'sky-game-dome'
export type SkyTabletState = {
  label: string; following: boolean; inRoom: boolean; enabled: boolean
  game?: { available: boolean; active: boolean; dome: boolean }
  reduced: 'auto' | 'on' | 'off'; canSave: boolean; status: string
  /** Whether the sky reacts to sound now, and to which. */
  reacting: boolean; followMusic: boolean; followVideo: boolean; offsetMs: number; listening: string
}
export type SkyTabletControls = { snapshot(): SkyTabletState; activate(action: SkyTabletAction): void }
export function isSkyTabletAction(action: unknown): action is SkyTabletAction {
  return typeof action === 'string' &&
    /^sky-(previous|next|room|toggle|reduced|save|follow-music|follow-video|offset-down|offset-up|game|game-dome)$/.test(action)
}
// The tablet's Fit and walking page: turn the hand or tablet mesh a few degrees
// at a time, and choose which thumbstick walks. Saved on every press.
export type FitTurnAction = `fit-${FitAxis}-${'m' | 'p'}${5 | 15}`
export type FitTabletAction = 'fit-hands' | 'fit-tablet' | 'fit-reset' | 'walk-stick' | 'walk-speed' | 'hand-size' | 'hand-look' | FitTurnAction
export const FIT_ROW_Y = (row: number) => 214 + row * 54
export const FIT_STEP_X = (index: number) => 212 + index * 134
export const FIT_STEP_WIDTH = 122
export function fitTurnAction(axis: FitAxis, step: FitStep): FitTurnAction {
  return `fit-${axis}-${step < 0 ? 'm' : 'p'}${Math.abs(step) as 5 | 15}`
}
/** The axis and signed degrees a turn button stands for. */
export function fitTurn(action: unknown): { axis: FitAxis; degrees: FitStep } | undefined {
  const match = typeof action === 'string' ? /^fit-(pitch|yaw|roll)-([mp])(5|15)$/.exec(action) : null
  if (!match) return undefined
  return { axis: match[1] as FitAxis, degrees: (Number(match[3]) * (match[2] === 'm' ? -1 : 1)) as FitStep }
}
export function isFitTabletAction(action: unknown): action is FitTabletAction {
  return action === 'fit-hands' || action === 'fit-tablet' || action === 'fit-reset' || action === 'walk-stick' || action === 'walk-speed' || action === 'hand-size' || action === 'hand-look' || !!fitTurn(action)
}
/**
 * The tablet's tabs, the one list of them: the tablet in the hand and the one beside the picture on the page are the
 * same canvas (creatorTablet.ts). Powers is first, and what it opens on (owner direction 2026-12-23: "Primary tab").
 */
export const TABLET_TABS = [['powers', 'Powers'], ['places', 'Places'], ['items', 'Assets'], ['library-player', 'Media'], ['gallery-menu', 'Gallery'], ['avatar-wardrobe', 'Character Maker'], ['familiar', 'Familiar'], ['animate', 'Animate'], ['comfort', 'Settings']] as const
/** Administrators have Messages too (messages.ts); the row then holds one more, a little narrower. */
export const ADMIN_TABS = [...TABLET_TABS.slice(0, 3), ['messages', 'Messages'], ...TABLET_TABS.slice(3)] as const
export type TabletTab = typeof ADMIN_TABS[number][0]
export const tabletTabs = (admin: boolean): readonly (readonly [TabletTab, string])[] => admin ? ADMIN_TABS : TABLET_TABS
export const TAB_X = (index: number, count: number = TABLET_TABS.length) => 32 + index * Math.floor(707 / count)
export const tabWidth = (count: number) => Math.floor(707 / count) - 3
export const TAB_WIDTH = tabWidth(TABLET_TABS.length)
export function tabletTabAt(x: number, y: number, admin = false): TabletTab | undefined {
  const tabs = tabletTabs(admin)
  if (!(y >= 85 && y < 149)) return undefined
  return tabs.find((_, i) => x >= TAB_X(i, tabs.length) && x < TAB_X(i, tabs.length) + tabWidth(tabs.length))?.[0]
}
/** The tab a page belongs under, or undefined for the desktop's pages. */
export function tabOf(page: TabletPage | 'controls'): TabletTab | undefined {
  if (page === 'controls') return 'comfort'
  if (page === 'cat-edit') return 'places'
  if (page === 'pose-studio') return 'familiar'
  if (page === 'assets' || page === 'decks' || page === 'asset-transform' || page === 'vault' || page === 'vault-search') return 'items'
  if (page === 'media-3d' || page === 'friends' || page === 'library') return 'library-player'
  if (page === 'fit' || page === 'ar-comfort' || page === 'ar-targets' || page === 'ar-room') return 'comfort'
  if (page === 'avatar-pieces' || page === 'avatar-head' || page === 'avatar-makeover') return 'avatar-wardrobe'
  if (isEffectsPage(page) || page === 'sky' || page === 'looks') return 'comfort'
  if (page === 'gallery-tablet' || page === 'artwork') return 'gallery-menu'
  return ADMIN_TABS.find(([tab]) => tab === page)?.[0]
}
export const TABLET_RETURN = [464, 18, 272, 54] as const
export function isTabletReturn(x: number, y: number) {
  const [left, top, width, height] = TABLET_RETURN
  return x >= left && x < left + width && y >= top && y < top + height
}
/** What the tablet and the library's transport ask of the film on the screen, the visitor's own or the room's. */
export type MediaTabletAction = 'join' | 'leave' | 'play' | 'pause' | 'enable' | 'host-back' | 'host-forward' | 'subtitles' |
  'slide-previous' | 'slide-next' | 'slide-auto' | 'slide-interval' | 'volume-down' | 'volume-up' |
  'stereo-next' | 'stereo-prev' | 'stereo-swap' | 'stereo-auto' | 'stereo-recenter'
export type MediaTabletState = Record<MediaTabletAction, boolean> & {
  subtitleLabel: string; stereoLabel: string; stereoSwapped: boolean; stereoStatus: string; stereoImmersive: boolean
  /** How loud the film is, or null while there is none. */
  volume: number | null
}
export type MediaTabletControls = {
  snapshot(): MediaTabletState
  activate(action: MediaTabletAction): void
}
export const MEDIA_SEARCH_ROWS = ['abcdefghij', 'klmnopqrst', 'uvwxyz0123', '456789.-_&'] as const
export type MediaSearchKey = 'space' | 'backspace' | 'clear' | 'submit' | `key-${string}`
export type MediaSearchAction = `search-${MediaSearchKey}`
export function isMediaSearchAction(action: unknown): action is MediaSearchAction {
  if (typeof action !== 'string' || !action.startsWith('search-')) return false
  const key = action.slice(7)
  return ['space', 'backspace', 'clear', 'submit'].includes(key) ||
    (key.startsWith('key-') && key.length === 5 && MEDIA_SEARCH_ROWS.some(row => row.includes(key.slice(4))))
}
export function editMediaSearch(value: string, key: MediaSearchKey, limit = 120): string {
  if (key === 'clear') return ''
  if (key === 'backspace') return Array.from(value).slice(0, -1).join('')
  const char = key === 'space' ? ' ' : key.startsWith('key-') && key.length === 5 &&
    MEDIA_SEARCH_ROWS.some(row => row.includes(key.slice(4))) ? key.slice(4) : ''
  return value.length < limit ? value + char : value
}
// Virtual PC desktop on the tablet: start, share and type. Start, monitor,
// share and guest control go to `activate`; everything typed goes to `send`.
export type DesktopTabletControls = {
  snapshot(): DesktopTabletState
  activate(action: 'desk-toggle' | 'desk-monitor' | 'desk-share' | 'desk-guests'): void
  send(command: DesktopCommand): void
  pointer(): { x: number; y: number }
}
// Steam library (t-097) on the tablet: the shelf, Play, Quit and game keys.
export type SteamTabletControls = {
  snapshot(): SteamTabletState
  open(): void
  activate(action: SteamTabletAction): void
  editSearch(key: MediaSearchKey): void
  searchDraft(): string
}
export type VaultTabletControls = {
  snapshot(): VaultTabletState
  open(): void
  activate(action: VaultTabletAction): void
  editSearch(key: MediaSearchKey): void
  searchDraft(): string
}
export type TabletAction = 'controls' | MeshTransformAction | DesktopTabletAction | SteamTabletAction | VaultTabletAction | AvatarAction | MediaSearchAction | TabletPage | 'snap' | 'tablet-size' | 'haptics' | 'tablet-hand' | 'grip-placement' | MediaTabletAction | LibraryTabletAction | 'art-sorter' | 'gallery' | 'equipment-style' | 'station-style' | SkyTabletAction | FitTabletAction | 'art-refresh' | 'art-previous' | 'art-next' | 'art-select' | 'art-clear' | 'asset-library' | 'asset-refresh' | 'asset-prev' | 'asset-next' | 'asset-card-0' | 'asset-card-1' | 'asset-place' | LookId | 'ar-reduced' | 'ar-density' | 'ar-horror' | 'ar-flashes' | 'ar-scan' | 'ar-save-room' | 'familiar-enable' | 'familiar-control' | 'familiar-left' | 'familiar-forward' | 'familiar-back' | 'familiar-right' | 'familiar-smaller' | 'familiar-larger'

// Coordinates match the 768 x 512 texture. No actions in blank margins.
export function tabletActionAt(page: TabletPage | 'controls', x: number, y: number,
  { sorter: sorterAvailable = false, artwork: artworkAvailable = false, mesh: selectedMesh = false, admin = false, vaultReview = false }: { sorter?: boolean; artwork?: boolean; mesh?: boolean; admin?: boolean; vaultReview?: boolean } = {}): TabletAction | null {
  const inside = (left: number, top: number, width: number, height: number) =>
    x >= left && x < left + width && y >= top && y < top + height
  // The gallery's pages and the library have the whole face and do their own hit testing.
  if (page === 'gallery-tablet') return null
  if (inside(DESKTOP_TABLET_ENTRY.x, DESKTOP_TABLET_ENTRY.y, DESKTOP_TABLET_ENTRY.width, DESKTOP_TABLET_ENTRY.height)) return 'desktop'
  const tab = tabletTabAt(x, y, admin)
  if (tab) return tab
  if (page === 'familiar') {
    if (inside(32, 211, 704, 62)) return 'familiar-enable'
    if (inside(32, 285, 704, 62)) return 'familiar-control'
    if (inside(32, 373, 165, 62)) return 'familiar-left'
    if (inside(212, 373, 165, 62)) return 'familiar-forward'
    if (inside(392, 373, 165, 62)) return 'familiar-back'
    if (inside(572, 373, 164, 62)) return 'familiar-right'
    if (inside(32, 454, 165, 49)) return 'familiar-smaller'
    if (inside(572, 454, 164, 49)) return 'familiar-larger'
    return null
  }
  if (page === 'gallery-menu') {
    if (inside(32, 168, 704, 76)) return 'gallery-tablet'
    if (artworkAvailable && inside(32, 258, 704, 76)) return 'artwork'
    if (sorterAvailable && inside(32, 348, 704, 76)) return 'art-sorter'
    if (inside(32, 438, 704, 58)) return 'gallery'
    return null
  }
  if (page === 'desktop') return inside(STEAM_TABLET_ENTRY.x, STEAM_TABLET_ENTRY.y, STEAM_TABLET_ENTRY.width, STEAM_TABLET_ENTRY.height) ? 'steam' : desktopTabletActionAt(x, y)
  if (page === 'steam') return steamTabletActionAt(x, y)
  if (page === 'vault') return vaultTabletActionAt(x, y, vaultReview)
  // The powers, the places, the items, the messages, the media and the music effects find their own presses (powersTablet.ts, placesTablet.ts, toyTablet.ts, messagesTablet.ts, mediaTablet.ts, effectsTablet.ts), and
  // so does the account (tabletCorner.ts); a sheet of the page's lies over what would be there (sidePanels.ts).
  if (isEffectsPage(page)) return null
  if (page === 'desktop-keys' || page === 'powers' || page === 'places' || page === 'items' || page === 'messages' || page === 'friends' || page === 'library-player' || page === 'account' || page === 'sheet') return null
  if (page === 'asset-transform') {
    if (inside(32, 220, 344, 72)) return 'rotate-left'
    if (inside(392, 220, 344, 72)) return 'rotate-right'
    if (inside(32, 315, 344, 72)) return 'scale-down'
    if (inside(392, 315, 344, 72)) return 'scale-up'
    if (inside(32, 435, 704, 42)) return 'assets'
    return null
  }
  if (page === 'assets') {
    if (inside(32, 220, 160, 56)) return 'asset-refresh'
    if (inside(200, 220, 176, 56)) return 'asset-library'
    if (inside(VAULT_TABLET_ENTRY.x, VAULT_TABLET_ENTRY.y, VAULT_TABLET_ENTRY.width, VAULT_TABLET_ENTRY.height)) return 'vault'
    if (inside(32, 286, 56, 60)) return 'asset-prev'
    if (inside(96, 286, 280, 60)) return 'asset-card-0'
    if (inside(392, 286, 280, 60)) return 'asset-card-1'
    if (inside(680, 286, 56, 60)) return 'asset-next'
    if (inside(32, 356, 704, 60)) return 'asset-place'
    if (inside(32, 435, 344, 42)) return 'items'
    if (selectedMesh && inside(392, 435, 344, 42)) return 'asset-transform'
    return null
  }
  if (page === 'artwork') {
    if (inside(32, 220, 704, 56)) return 'art-refresh'
    if (inside(32, 286, 344, 60)) return 'art-previous'
    if (inside(392, 286, 344, 60)) return 'art-next'
    if (inside(32, 356, 344, 60)) return 'art-select'
    if (inside(392, 356, 344, 60)) return 'art-clear'
    if (inside(32, 435, 704, 42)) return 'gallery-menu'
    return null
  }
  if (page === 'looks') {
    if (inside(560, 155, 176, 42)) return 'comfort'
    if (inside(32, 200, 344, 85)) return 'original'
    if (inside(392, 200, 344, 85)) return 'vivid'
    if (inside(32, 305, 344, 85)) return 'cinema'
    if (inside(392, 305, 344, 85)) return 'monochrome'
    if (inside(32, 400, 344, 42)) return 'equipment-style'
    if (inside(392, 400, 344, 42)) return 'station-style'
    if (inside(32, 452, 344, 38)) return 'avatar-wardrobe'
    if (inside(392, 452, 344, 38)) return 'sky'
    return null
  }
  if (page === 'avatar-wardrobe') {
    if (inside(32, 348, 272, 38)) return 'avatar-preview'
    if (inside(32, 393, 272, 52)) return 'avatar-preset'
    if (inside(322, 212, 196, 55)) return 'avatar-color-skin'
    if (inside(536, 212, 196, 55)) return 'avatar-color-hair'
    if (inside(322, 279, 196, 55)) return 'avatar-color-outfit'
    if (inside(536, 279, 196, 55)) return 'avatar-color-gloves'
    if (inside(322, 348, 196, 48)) return 'avatar-load'
    if (inside(536, 348, 196, 48)) return 'avatar-cancel'
    if (inside(322, 409, 410, 48)) return 'avatar-save'
    if (inside(32, 455, 272, 38)) return 'avatar-subject'
    if (inside(322, 465, 196, 38)) return 'avatar-pieces'
    if (inside(536, 465, 196, 38)) return 'avatar-head'
    return null
  }
  if (page === 'avatar-head') {
    const slots = Object.keys(HEAD_FEATURES) as HeadSlot[]
    for (const [i, slot] of slots.entries()) {
      if (inside(i % 2 === 0 ? 322 : 536, 212 + Math.floor(i / 2)*55, 196, 48)) return `avatar-head-${slot}`
    }
    if (inside(32, 455, 224, 48)) return 'avatar-wardrobe'
    if (inside(272, 455, 224, 48)) return 'avatar-cancel'
    if (inside(512, 455, 224, 48)) return 'avatar-save'
    return null
  }
  if (page === 'avatar-makeover') {
    for (const [i, slider] of SHAPE_SLIDERS.entries()) {
      const { x, y } = shapeSpot(i)
      if (inside(x, y, 64, 46)) return `avatar-shape-${slider}-less`
      if (inside(x + 280, y, 64, 46)) return `avatar-shape-${slider}-more`
    }
    for (const { action, x, width } of MAKEOVER_ROW) if (inside(x, 366, width, 52)) return action
    if (inside(32, 455, 224, 48)) return 'avatar-wardrobe'
    if (inside(272, 455, 224, 48)) return 'avatar-cancel'
    if (inside(512, 455, 224, 48)) return 'avatar-save'
    return null
  }
  if (page === 'avatar-pieces') {
    if (inside(32, 212, 344, 66)) return 'avatar-piece-top'
    if (inside(392, 212, 344, 66)) return 'avatar-piece-bottom'
    if (inside(32, 294, 344, 66)) return 'avatar-piece-footwear'
    if (inside(392, 294, 344, 66)) return 'avatar-piece-headwear'
    if (inside(32, 435, 224, 48)) return 'avatar-wardrobe'
    if (inside(272, 435, 224, 48)) return 'avatar-cancel'
    if (inside(512, 435, 224, 48)) return 'avatar-save'
    return null
  }
  if (page === 'sky') {
    if (inside(32, 170, 110, 60)) return 'sky-previous'
    if (inside(626, 170, 110, 60)) return 'sky-next'
    if (inside(32, 244, 344, 60)) return 'sky-room'
    if (inside(392, 244, 344, 60)) return 'sky-toggle'
    if (inside(32, 318, 344, 60)) return 'sky-reduced'
    if (inside(392, 318, 344, 60)) return 'effects'
    if (inside(32, 384, 344, 42)) return 'sky-game'
    if (inside(392, 384, 344, 42)) return 'sky-game-dome'
    if (inside(32, 452, 224, 48)) return 'looks'
    if (inside(272, 452, 464, 48)) return 'sky-save'
    return null
  }
  if (page === 'steam-search' || page === 'vault-search') {
    for (let row = 0; row < MEDIA_SEARCH_ROWS.length; row++) {
      for (let col = 0; col < MEDIA_SEARCH_ROWS[row]!.length; col++) {
        if (inside(32 + 71 * col, 210 + 52 * row, 65, 46))
          return `search-key-${MEDIA_SEARCH_ROWS[row]![col]}`
      }
    }
    if (inside(32, 422, 168, 50)) return 'search-space'
    if (inside(208, 422, 168, 50)) return 'search-backspace'
    if (inside(384, 422, 168, 50)) return 'search-clear'
    if (inside(560, 422, 176, 50)) return 'search-submit'
    if (inside(560, 158, 176, 42)) return page === 'steam-search' ? 'steam' : 'vault'
    return null
  }
  if (page === 'media-3d') {
    if (inside(32, 200, 164, 65)) return 'stereo-prev'
    if (inside(212, 200, 524, 65)) return 'stereo-next'
    if (inside(32, 280, 344, 65)) return 'stereo-swap'
    if (inside(392, 280, 344, 65)) return 'stereo-recenter'
    if (inside(32, 360, 704, 65)) return 'stereo-auto'
    if (inside(32, 435, 704, 42)) return 'library-player'
    return null
  }
  if (page === 'fit') {
    if (inside(32, 158, 170, 46)) return 'fit-hands'
    if (inside(212, 158, 170, 46)) return 'fit-tablet'
    if (inside(392, 158, 164, 46)) return 'fit-reset'
    if (inside(566, 158, 170, 46)) return 'comfort'
    for (const [row, axis] of FIT_AXES.entries()) for (const [index, step] of FIT_STEPS.entries())
      if (inside(FIT_STEP_X(index), FIT_ROW_Y(row), FIT_STEP_WIDTH, 46)) return fitTurnAction(axis, step)
    if (inside(32, 384, 194, 50)) return 'walk-stick'
    if (inside(234, 384, 164, 50)) return 'walk-speed'
    if (inside(406, 384, 144, 50)) return 'hand-size'
    if (inside(558, 384, 178, 50)) return 'hand-look'
    return null
  }
  // The maps of the controls find their own presses (controlsMap.ts).
  if (page === 'controls') return null
  if (page === 'comfort') {
    if (inside(32, 158, 704, 46)) return 'controls'
    if (inside(32, 212, 344, 50)) return 'snap'
    if (inside(392, 212, 344, 50)) return 'fit'
    if (inside(32, 270, 344, 50)) return 'tablet-size'
    if (inside(392, 270, 344, 50)) return 'haptics'
    if (inside(32, 330, 344, 50)) return 'tablet-hand'
    if (inside(392, 330, 344, 50)) return 'grip-placement'
    if (inside(32, 400, 344, 58)) return 'effects'
    if (inside(392, 400, 344, 58)) return 'looks'
    if (inside(32, 462, 704, 42)) return 'ar-comfort'
    return null
  }
  if (page === 'ar-comfort') {
    if (inside(32, 158, 704, 50)) return 'ar-reduced'
    if (inside(32, 216, 704, 50)) return 'ar-density'
    if (inside(32, 274, 704, 50)) return 'ar-horror'
    if (inside(32, 332, 704, 50)) return 'ar-flashes'
    if (inside(32, 400, 704, 46)) return 'comfort'
    if (inside(32, 455, 210, 47)) return 'ar-room'
    if (inside(250, 455, 264, 47)) return 'ar-scan'
    if (inside(522, 455, 214, 47)) return 'ar-save-room'
    return null
  }
  return null
}

export const TOOLS = {
  tablet: { label: 'Creator tablet' },
} as const satisfies Record<ToolId, { label: string }>

export function isToolId(value: unknown): value is ToolId {
  return typeof value === 'string' && Object.hasOwn(TOOLS, value)
}

export class Toolkit {
  equipped: ToolId | null = null
  preferredTool: ToolId = 'tablet'
  hand: Hand = 'left'
  snapAngle: SnapAngle = 30
  tabletSize: TabletSize = 'regular'
  gripPlacement: GripPlacement = 'standard'
  haptics = false
  /** `controls`: the maps of what every button does. */
  page: TabletPage | 'controls' = 'powers'
  private objects: string[] = []
  selectedObject = ''

  get objectCount() { return this.objects.length }

  // Only the current authorized room snapshot supplies these IDs. Discard
  // previous room contents and selections on every snapshot replacement.
  setObjects(ids: readonly string[]) {
    this.objects = [...new Set(ids)].slice(0, 256)
    this.selectedObject = ''
  }

  setSelected(id: string) {
    this.selectedObject = this.objects.includes(id) ? id : ''
  }

  equip(tool: ToolId) {
    this.equipped = tool
    this.preferredTool = tool
  }

  stow() {
    this.equipped = null
  }

  toggle(tool: ToolId) {
    if (this.equipped === tool) this.stow()
    else this.equip(tool)
  }

  setHand(hand: Hand) {
    if (hand !== this.hand) this.stow()
    this.hand = hand
  }

  cycleTabletSize() { this.tabletSize = this.tabletSize === 'regular' ? 'large' : 'regular' }

  cycleGripPlacement() {
    this.gripPlacement = this.gripPlacement === 'standard' ? 'near' : this.gripPlacement === 'near' ? 'raised' : 'standard'
  }

  toggleHaptics() { this.haptics = !this.haptics }

  cycleSnap() {
    this.snapAngle = this.snapAngle === 15 ? 30 : this.snapAngle === 30 ? 45 : 15
  }
}
