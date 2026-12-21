import type { MatureMedia, MaturePinKey } from './matureMedia.ts'
import type { MeshTransformAction } from '../../../packages/scene-protocol/mesh-catalog.ts'
import { HEAD_FEATURES, type HeadSlot } from '../../../packages/scene-protocol/head-features.ts'
import type { AvatarAction } from './avatarWardrobe.ts'
import type { TransportAction, TransportState } from './mediaTransport.ts'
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
export type TabletPage = 'desktop' | 'desktop-keys' | 'steam' | 'steam-search' | 'comfort' | 'objects' | 'media' | 'library' | 'looks' | 'music' | 'media-host' | 'music-browse' | 'music-folders' | 'media-search' | 'music-playlists' | 'music-search' | 'music-name' | 'music-settings' | 'media-mix' | 'media-cinema' | 'media-slideshow' | 'media-3d' | 'artwork' | 'library-player' | 'avatar-wardrobe' | 'avatar-pieces' | 'avatar-head' | 'sky' | 'sky-pulse' | 'assets' | 'asset-transform' | 'fit' | 'vault' | 'vault-search' | 'gallery-tablet'
export type MusicTabletAction = 'music-play' | 'music-previous' | 'music-next' | 'music-mute' | 'music-back' | 'music-forward' |
  'music-volume-down' | 'music-volume-up' | 'music-shuffle' | 'music-repeat' | 'music-settings-load' | 'music-settings-save'
export type MusicBrowseAction = 'music-library' | 'music-folder' | 'music-grouping' | 'music-open-folder' | 'music-up-folder' |
  'music-more-folders' | 'music-track-prev' | 'music-track-next' | 'music-queue-track' | 'music-start-track' | 'music-more-tracks' |
  'playlist-next' | 'playlist-refresh' | 'playlist-load' | 'playlist-replace' | 'playlist-name' | 'music-search-start'
export type MusicTabletState = Record<MusicTabletAction | MusicBrowseAction, boolean> & {
  title: string; status: string; paused: boolean; muted: boolean; compatibleRetry: boolean;
  library: string; folder: string; track: string; queueCount: number
  grouping: 'folder' | 'artist' | 'album'
  playlist: string; playlistStatus: string; searchDraft: string; nameDraft: string
  volume: number; shuffled: boolean; repeat: 'off' | 'track' | 'queue'; preferenceStatus: string
}
export type MusicTabletControls = {
  snapshot(): MusicTabletState
  activate(action: MusicTabletAction | MusicBrowseAction): void
  editText(mode: 'search' | 'name', key: MediaSearchKey): void
}
export function isMusicTabletAction(action: unknown): action is MusicTabletAction | MusicBrowseAction {
  return action === 'music-play' || action === 'music-previous' || action === 'music-next' ||
    action === 'music-mute' || action === 'music-back' || action === 'music-forward' ||
    action === 'music-volume-down' || action === 'music-volume-up' || action === 'music-shuffle' ||
    action === 'music-repeat' || action === 'music-settings-load' || action === 'music-settings-save' ||
    action === 'music-library' || action === 'music-folder' || action === 'music-grouping' || action === 'music-open-folder' ||
    action === 'music-up-folder' || action === 'music-more-folders' || action === 'music-track-prev' ||
    action === 'music-track-next' || action === 'music-queue-track' || action === 'music-start-track' || action === 'music-more-tracks' ||
    action === 'playlist-next' || action === 'playlist-refresh' || action === 'playlist-load' ||
    action === 'playlist-replace' || action === 'playlist-name' || action === 'music-search-start'
}
// The Holodeck Media library on the tablet: the same folders, photos, films,
// tracks and 3D models as the desktop browser, five rows at a time.
export const LIBRARY_ROWS = 5
export const LIBRARY_REMOVE = { x: 676, width: 60 } as const
export type LibraryTabletAction = 'lib-library-prev' | 'lib-library-next' | 'lib-up' | 'lib-page-prev' | 'lib-page-next' |
  TransportAction | 'lib-mature' | 'lib-pin' | `lib-pin-key-${MaturePinKey}` | 'lib-shuffle-source' | 'lib-shuffle-continue' | 'lib-stop' | 'lib-row-0' | 'lib-row-1' | 'lib-row-2' | 'lib-row-3' | 'lib-row-4'
  | 'lib-remove-0' | 'lib-remove-1' | 'lib-remove-2' | 'lib-remove-3' | 'lib-remove-4'
  | 'lib-model-place' | 'lib-model-remove' | 'lib-model-back'
/** `picture` is an object URL once this row's picture has been loaded. */
export type LibraryRow = { label: string; detail: string; kind: 'folder' | 'image' | 'video' | 'audio' | 'model'; picture?: string }
/** A 3D model chosen on the tablet: its picture, facts, and whether it stands in front of you now. */
export type LibraryModelDetail = { label: string; lines: string[]; picture?: string; drawing: boolean; shown: boolean; status: string }
// The model details page's picture square and its three buttons.
export const LIBRARY_MODEL = { picture: { x: 32, y: 244, size: 200 }, back: { x: 32, y: 456, width: 164, height: 44 },
  place: { x: 212, y: 456, width: 344, height: 44 }, remove: { x: 572, y: 456, width: 164, height: 44 } } as const
export type LibraryTabletState = {
  available: boolean; library: string; path: string; status: string; rows: LibraryRow[]
  page: number; pages: number; up: boolean; top?: boolean; libraries: number; playing: string; transport?: TransportState; shuffle: boolean; shuffleLabel?: string
  matureAvailable?: boolean; matureEnabled?: boolean; pinLocked?: boolean; pin?: ReturnType<MatureMedia['view']>
  removable?: boolean; room?: boolean; roomHost?: boolean
  model?: LibraryModelDetail
  shuffleMature?: boolean; shuffleMatureAvailable?: boolean; shuffleContinuous?: boolean
}
export type LibraryTabletControls = { tabletSnapshot(): LibraryTabletState; tabletActivate(action: LibraryTabletAction): void; seekFraction(fraction: number): void }
export function isLibraryTabletAction(action: unknown): action is LibraryTabletAction {
  return typeof action === 'string' && /^lib-(library-prev|library-next|up|page-prev|page-next|stop|previous|toggle|next|shuffle|shuffle-source|shuffle-continue|mature|pin|pin-key-(cancel|submit|clear|[0-9])|(?:row|remove)-[0-4]|model-(?:place|remove|back))$/.test(action)
}
// The tablet's Sky page (t-105): this person's own sky choices, plus the owner's room default.
export type SkyTabletAction = 'sky-previous' | 'sky-next' | 'sky-room' | 'sky-toggle' | 'sky-reduced' | 'sky-save' |
  'sky-pulse-mode' | 'sky-strength-down' | 'sky-strength-up' | 'sky-follow-music' | 'sky-follow-video' | 'sky-offset-down' | 'sky-offset-up'
export type SkyTabletState = {
  label: string; following: boolean; inRoom: boolean; enabled: boolean
  reduced: 'auto' | 'on' | 'off'; canSave: boolean; status: string
  /** This person's pulse setting, and whether the sky reacts to sound now. */
  pulse: 'room' | 'on' | 'off'; reacting: boolean
  strength: string; followMusic: boolean; followVideo: boolean; offsetMs: number; listening: string
}
export type SkyTabletControls = { snapshot(): SkyTabletState; activate(action: SkyTabletAction): void }
export function isSkyTabletAction(action: unknown): action is SkyTabletAction {
  return typeof action === 'string' &&
    /^sky-(previous|next|room|toggle|reduced|save|pulse-mode|strength-down|strength-up|follow-music|follow-video|offset-down|offset-up)$/.test(action)
}
// The tablet's Fit and walking page: turn the hand or tablet mesh a few degrees
// at a time, and choose which thumbstick walks. Saved on every press.
export type FitTurnAction = `fit-${FitAxis}-${'m' | 'p'}${5 | 15}`
export type FitTabletAction = 'fit-hands' | 'fit-tablet' | 'fit-reset' | 'walk-stick' | 'walk-speed' | 'hand-size' | FitTurnAction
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
  return action === 'fit-hands' || action === 'fit-tablet' || action === 'fit-reset' || action === 'walk-stick' || action === 'walk-speed' || action === 'hand-size' || !!fitTurn(action)
}
// Left Touch / Touch Plus (Quest 2 and 3) X and Y, xr-standard buttons 4 and 5:
// play/pause and next for private media. Right B stays hold-to-talk.
export type QuickMediaAction = 'toggle' | 'next'
export function quickMediaPresses(before: readonly boolean[], now: readonly boolean[]): QuickMediaAction[] {
  const out: QuickMediaAction[] = []
  if (now[0] && !before[0]) out.push('toggle')
  if (now[1] && !before[1]) out.push('next')
  return out
}
/** Tab bar: five tabs across the 768 px texture. */
export const TABLET_TABS = [['library-player', 'Playback'], ['objects', 'Objects'], ['comfort', 'Comfort'], ['library', 'Library'], ['looks', 'Looks']] as const
export const TAB_X = (index: number) => 32 + index * 146
export const TAB_WIDTH = 132
export const TABLET_RETURN = [464, 18, 272, 54] as const
export function isTabletReturn(x: number, y: number) {
  const [left, top, width, height] = TABLET_RETURN
  return x >= left && x < left + width && y >= top && y < top + height
}
export type MediaTabletAction = 'join' | 'leave' | 'play' | 'pause' | 'enable' | 'mute' |
  'host-library' | 'host-kind' | 'host-previous' | 'host-next' | 'host-create' | 'host-more' |
  'host-back' | 'host-forward' | 'host-refresh' | 'host-target-next' | 'host-transfer' | 'host-search' |
  'room-volume-down' | 'room-volume-up' | 'room-duck' | 'room-spatial' |
  'cinema-toggle' | 'cinema-fit' | 'cinema-zoom' | 'subtitles' | 'private-view' |
  'slide-previous' | 'slide-next' | 'slide-auto' | 'slide-interval' |
  'stereo-next' | 'stereo-prev' | 'stereo-swap' | 'stereo-auto' | 'stereo-recenter'
export type MediaTabletState = Record<MediaTabletAction, boolean> & {
  status: string; muted: boolean; selection: string; library: string; kind: string
  hosting: boolean; target: string; searchDraft: string
  volume: number; ducking: boolean; ducked: boolean; spatial: boolean; spatialStatus: string
  cinema: boolean; cinemaFit: 'contain' | 'cover'; cinemaZoom: number; subtitleLabel: string
  slideshow: boolean; slideRunning: boolean; slideSeconds: number; slideStatus: string
  stereoLabel: string; stereoSwapped: boolean; stereoStatus: string; stereoImmersive: boolean
}
export type MediaTabletControls = {
  snapshot(): MediaTabletState
  activate(action: MediaTabletAction): void
  editSearch(key: MediaSearchKey): void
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
export type CharacterTabletAction = 'character-walk' | 'character-follow' | 'character-stop'
export type CharacterTabletState = {
  walk: boolean; walking: boolean; follow: boolean; stop: boolean; status: string
  identity?: { objectId: string; name: string }
}
export type CharacterTabletControls = {
  snapshot(): CharacterTabletState
  activate(action: CharacterTabletAction): void
}
export function characterCandidateLabel(candidate: string, selected: string, state?: CharacterTabletState): string {
  if (!candidate) return 'Join a private room'
  const identity = state?.identity
  return candidate === selected && identity?.objectId === candidate && identity.name
    ? identity.name + ' (preview)' : candidate
}
export function isCharacterTabletAction(action: unknown): action is CharacterTabletAction {
  return action === 'character-walk' || action === 'character-follow' || action === 'character-stop'
}
export function characterActionEnabled(action: CharacterTabletAction, state: CharacterTabletState | undefined): boolean {
  return !!state && (action === 'character-walk' ? state.walk : action === 'character-follow' ? state.follow : state.stop)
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
export type TabletAction = MeshTransformAction | DesktopTabletAction | SteamTabletAction | VaultTabletAction | AvatarAction | CharacterTabletAction | MediaSearchAction | TabletPage | 'snap' | 'tablet-size' | 'haptics' | 'tablet-hand' | 'grip-placement' | 'previous' | 'next' | 'choose' | 'clear' | MediaTabletAction | MusicTabletAction | MusicBrowseAction | LibraryTabletAction | 'art-sorter' | 'gallery' | 'equipment-style' | 'station-style' | SkyTabletAction | FitTabletAction | 'art-refresh' | 'art-previous' | 'art-next' | 'art-select' | 'art-clear' | 'asset-refresh' | 'asset-prev' | 'asset-next' | 'asset-place' | LookId

// Coordinates match the 768 x 512 texture. No actions in blank margins.
export function tabletActionAt(page: TabletPage, x: number, y: number, hosting = false, sorterAvailable = false, artworkAvailable = false, assetsAvailable = false, selectedMesh = false, removableRecent = false, modelDetail = false): TabletAction | null {
  const inside = (left: number, top: number, width: number, height: number) =>
    x >= left && x < left + width && y >= top && y < top + height
  if (inside(DESKTOP_TABLET_ENTRY.x, DESKTOP_TABLET_ENTRY.y, DESKTOP_TABLET_ENTRY.width, DESKTOP_TABLET_ENTRY.height)) return 'desktop'
  for (const [index, [tab]] of TABLET_TABS.entries()) if (inside(TAB_X(index), 85, TAB_WIDTH, 64)) return tab
  if (page === 'desktop') return inside(STEAM_TABLET_ENTRY.x, STEAM_TABLET_ENTRY.y, STEAM_TABLET_ENTRY.width, STEAM_TABLET_ENTRY.height) ? 'steam' : desktopTabletActionAt(x, y)
  if (page === 'steam') return steamTabletActionAt(x, y)
  if (page === 'vault') return vaultTabletActionAt(x, y)
  // The keyboard and the gallery's pages do their own hit testing.
  if (page === 'desktop-keys' || page === 'gallery-tablet') return null
  if (page === 'library' && modelDetail) {
    const { back, place, remove } = LIBRARY_MODEL
    if (inside(196, 160, 180, 42)) return 'library-player'
    if (inside(392, 160, 180, 42)) return 'looks'
    if (inside(back.x, back.y, back.width, back.height)) return 'lib-model-back'
    if (inside(place.x, place.y, place.width, place.height)) return 'lib-model-place'
    if (inside(remove.x, remove.y, remove.width, remove.height)) return 'lib-model-remove'
    return null
  }
  if (page === 'library') {
    if (inside(32, 158, 150, 50)) return 'lib-library-prev'
    if (inside(586, 158, 150, 50)) return 'lib-library-next'
    if (inside(196, 160, 180, 42)) return 'library-player'
    if (inside(392, 160, 180, 42)) return 'looks'
    for (let row = 0; row < LIBRARY_ROWS; row++) if (inside(32, 244 + row * 42, 704, 38))
      return ((removableRecent && x >= LIBRARY_REMOVE.x ? 'lib-remove-' : 'lib-row-') + row) as LibraryTabletAction
    if (inside(32, 456, 164, 44)) return 'lib-up'
    if (inside(212, 456, 164, 44)) return 'lib-page-prev'
    if (inside(392, 456, 164, 44)) return 'lib-page-next'
    if (inside(572, 456, 164, 44)) return 'lib-stop'
    return null
  }
  if (page === 'library-player') {
    if (inside(32, 155, 344, 44)) return 'lib-mature'
    if (inside(392, 155, 344, 44)) return 'lib-pin'
    if (inside(32, 324, 224, 60)) return 'lib-previous'
    if (inside(272, 324, 224, 60)) return 'lib-toggle'
    if (inside(512, 324, 224, 60)) return 'lib-next'
    if (inside(572, 206, 164, 42)) return 'media-3d'
    if (inside(32, 404, 224, 56)) return 'media'
    if (inside(272, 404, 224, 56)) return 'lib-shuffle'
    if (inside(512, 404, 224, 56)) return 'lib-stop'
    if (inside(32, 468, 344, 40)) return 'lib-shuffle-source'
    if (inside(392, 468, 344, 40)) return 'lib-shuffle-continue'
    return null
  }
  if (page === 'objects' && assetsAvailable && inside(510, 155, 226, 50)) return 'assets'
  if (page === 'objects' && assetsAvailable && selectedMesh && inside(32, 435, 704, 42)) return 'asset-transform'
  if (page === 'asset-transform') {
    if (inside(32, 220, 344, 72)) return 'rotate-left'
    if (inside(392, 220, 344, 72)) return 'rotate-right'
    if (inside(32, 315, 344, 72)) return 'scale-down'
    if (inside(392, 315, 344, 72)) return 'scale-up'
    if (inside(32, 435, 704, 42)) return 'objects'
    return null
  }
  if (page === 'assets') {
    if (inside(32, 220, 344, 56)) return 'asset-refresh'
    if (inside(VAULT_TABLET_ENTRY.x, VAULT_TABLET_ENTRY.y, VAULT_TABLET_ENTRY.width, VAULT_TABLET_ENTRY.height)) return 'vault'
    if (inside(32, 286, 344, 60)) return 'asset-prev'
    if (inside(392, 286, 344, 60)) return 'asset-next'
    if (inside(32, 356, 704, 60)) return 'asset-place'
    if (inside(32, 435, 704, 42)) return 'objects'
    return null
  }
  if (page === 'artwork') {
    if (inside(32, 220, 704, 56)) return 'art-refresh'
    if (inside(32, 286, 344, 60)) return 'art-previous'
    if (inside(392, 286, 344, 60)) return 'art-next'
    if (inside(32, 356, 344, 60)) return 'art-select'
    if (inside(392, 356, 344, 60)) return 'art-clear'
    if (inside(32, 435, 704, 42)) return 'comfort'
    return null
  }
  if (page === 'looks') {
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
    if (inside(392, 318, 344, 60)) return 'sky-pulse'
    if (inside(32, 452, 224, 48)) return 'looks'
    if (inside(272, 452, 464, 48)) return 'sky-save'
    return null
  }
  if (page === 'sky-pulse') {
    if (inside(32, 170, 704, 60)) return 'sky-pulse-mode'
    if (inside(32, 244, 224, 60)) return 'sky-strength-down'
    if (inside(512, 244, 224, 60)) return 'sky-strength-up'
    if (inside(32, 318, 344, 60)) return 'sky-follow-music'
    if (inside(392, 318, 344, 60)) return 'sky-follow-video'
    if (inside(32, 392, 224, 48)) return 'sky-offset-down'
    if (inside(512, 392, 224, 48)) return 'sky-offset-up'
    if (inside(32, 452, 224, 48)) return 'sky'
    return null
  }
  if (page === 'music') {
    if (inside(32, 200, 344, 65)) return 'music-previous'
    if (inside(392, 200, 344, 65)) return 'music-next'
    if (inside(32, 280, 344, 65)) return 'music-play'
    if (inside(392, 280, 344, 65)) return 'music-mute'
    if (inside(32, 360, 344, 65)) return 'music-back'
    if (inside(392, 360, 344, 65)) return 'music-forward'
    if (inside(32, 435, 224, 42)) return 'media'
    if (inside(272, 435, 224, 42)) return 'music-settings'
    if (inside(512, 435, 224, 42)) return 'music-browse'
    return null
  }
  if (page === 'music-settings') {
    if (inside(32, 200, 344, 65)) return 'music-volume-down'
    if (inside(392, 200, 344, 65)) return 'music-volume-up'
    if (inside(32, 280, 344, 65)) return 'music-shuffle'
    if (inside(392, 280, 344, 65)) return 'music-repeat'
    if (inside(32, 360, 344, 65)) return 'music-settings-load'
    if (inside(392, 360, 344, 65)) return 'music-settings-save'
    if (inside(32, 435, 344, 42)) return 'music'
    if (inside(392, 435, 344, 42)) return 'music-mute'
    return null
  }
  if (page === 'music-browse') {
    if (inside(32, 200, 344, 65)) return 'music-track-prev'
    if (inside(392, 200, 344, 65)) return 'music-track-next'
    if (inside(32, 280, 344, 65)) return 'music-queue-track'
    if (inside(392, 280, 344, 65)) return 'music-start-track'
    if (inside(32, 360, 344, 65)) return 'music-more-tracks'
    if (inside(392, 360, 344, 65)) return 'music-folders'
    if (inside(32, 435, 224, 42)) return 'music'
    if (inside(272, 435, 224, 42)) return 'music-search'
    if (inside(512, 435, 224, 42)) return 'music-playlists'
    return null
  }
  if (page === 'music-folders') {
    if (inside(32, 200, 344, 65)) return 'music-library'
    if (inside(392, 200, 344, 65)) return 'music-folder'
    if (inside(32, 280, 344, 65)) return 'music-open-folder'
    if (inside(392, 280, 344, 65)) return 'music-up-folder'
    if (inside(32, 360, 344, 65)) return 'music-more-folders'
    if (inside(392, 360, 344, 65)) return 'music-grouping'
    if (inside(32, 435, 704, 42)) return 'music-browse'
    return null
  }
  if (page === 'music-playlists') {
    if (inside(32, 200, 344, 65)) return 'playlist-next'
    if (inside(392, 200, 344, 65)) return 'playlist-refresh'
    if (inside(32, 280, 344, 65)) return 'playlist-load'
    if (inside(392, 280, 344, 65)) return 'playlist-replace'
    if (inside(32, 360, 704, 65)) return 'music-name'
    if (inside(32, 435, 704, 42)) return 'music-browse'
    return null
  }
  if (page === 'media-search' || page === 'music-search' || page === 'music-name' || page === 'steam-search' || page === 'vault-search') {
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
    if (inside(560, 158, 176, 42)) return page === 'media-search' ? 'media-host' : page === 'music-search' ? 'music-browse' : page === 'steam-search' ? 'steam' : page === 'vault-search' ? 'vault' : 'music-playlists'
    return null
  }
  if (page === 'media-host') {
    if (hosting) {
      if (inside(32, 200, 344, 54)) return 'host-refresh'
      if (inside(392, 200, 344, 54)) return 'host-target-next'
      if (inside(32, 260, 704, 54)) return 'host-transfer'
      if (inside(32, 380, 344, 54)) return 'host-back'
      if (inside(392, 380, 344, 54)) return 'host-forward'
      if (inside(32, 442, 704, 35)) return 'media'
      return null
    }
    if (inside(32, 200, 344, 54)) return 'host-library'
    if (inside(392, 200, 344, 54)) return 'host-kind'
    if (inside(32, 260, 344, 54)) return 'host-previous'
    if (inside(392, 260, 344, 54)) return 'host-next'
    if (inside(32, 320, 224, 54)) return 'host-create'
    if (inside(272, 320, 224, 54)) return 'private-view'
    if (inside(512, 320, 224, 54)) return 'host-more'
    if (inside(32, 380, 704, 54)) return 'media-search'
    if (inside(32, 442, 704, 35)) return 'media'
    return null
  }
  if (page === 'media') {
    if (inside(32, 200, 344, 65)) return 'join'
    if (inside(392, 200, 344, 65)) return 'leave'
    if (inside(32, 280, 344, 65)) return 'play'
    if (inside(392, 280, 344, 65)) return 'pause'
    if (inside(32, 360, 344, 65)) return 'enable'
    if (inside(392, 360, 344, 65)) return 'mute'
    if (inside(32, 435, 164, 42)) return 'music'
    if (inside(212, 435, 164, 42)) return 'media-mix'
    if (inside(392, 435, 164, 42)) return 'media-cinema'
    if (inside(572, 435, 164, 42)) return 'media-host'
    return null
  }
  if (page === 'media-cinema') {
    if (inside(32, 200, 344, 65)) return 'cinema-toggle'
    if (inside(392, 200, 344, 65)) return 'subtitles'
    if (inside(32, 280, 344, 65)) return 'cinema-fit'
    if (inside(392, 280, 344, 65)) return 'cinema-zoom'
    if (inside(32, 360, 344, 65)) return 'host-back'
    if (inside(392, 360, 344, 65)) return 'host-forward'
    if (inside(32, 435, 224, 42)) return 'media'
    if (inside(272, 435, 224, 42)) return 'media-slideshow'
    if (inside(512, 435, 224, 42)) return 'media-3d'
    return null
  }
  if (page === 'media-3d') {
    if (inside(32, 200, 164, 65)) return 'stereo-prev'
    if (inside(212, 200, 524, 65)) return 'stereo-next'
    if (inside(32, 280, 344, 65)) return 'stereo-swap'
    if (inside(392, 280, 344, 65)) return 'stereo-recenter'
    if (inside(32, 360, 704, 65)) return 'stereo-auto'
    if (inside(32, 435, 704, 42)) return 'media-cinema'
    return null
  }
  if (page === 'media-slideshow') {
    if (inside(32, 200, 344, 65)) return 'slide-previous'
    if (inside(392, 200, 344, 65)) return 'slide-next'
    if (inside(32, 280, 344, 65)) return 'slide-auto'
    if (inside(392, 280, 344, 65)) return 'slide-interval'
    if (inside(32, 435, 704, 42)) return 'media-cinema'
    return null
  }
  if (page === 'media-mix') {
    if (inside(32, 200, 344, 65)) return 'room-volume-down'
    if (inside(392, 200, 344, 65)) return 'room-volume-up'
    if (inside(32, 280, 344, 65)) return 'room-duck'
    if (inside(392, 280, 344, 65)) return 'mute'
    if (inside(32, 360, 704, 65)) return 'room-spatial'
    if (inside(32, 435, 704, 42)) return 'media'
    return null
  }
  if (page === 'fit') {
    if (inside(32, 158, 170, 46)) return 'fit-hands'
    if (inside(212, 158, 170, 46)) return 'fit-tablet'
    if (inside(392, 158, 164, 46)) return 'fit-reset'
    if (inside(566, 158, 170, 46)) return 'comfort'
    for (const [row, axis] of FIT_AXES.entries()) for (const [index, step] of FIT_STEPS.entries())
      if (inside(FIT_STEP_X(index), FIT_ROW_Y(row), FIT_STEP_WIDTH, 46)) return fitTurnAction(axis, step)
    if (inside(32, 384, 230, 50)) return 'walk-stick'
    if (inside(272, 384, 230, 50)) return 'walk-speed'
    if (inside(512, 384, 224, 50)) return 'hand-size'
    return null
  }
  if (page === 'comfort') {
    if (inside(32, 180, 344, 76)) return 'snap'
    if (inside(392, 180, 344, 76)) return 'fit'
    if (inside(32, 270, 344, 50)) return 'tablet-size'
    if (inside(392, 270, 344, 50)) return 'haptics'
    if (inside(32, 330, 344, 50)) return 'tablet-hand'
    if (inside(392, 330, 344, 50)) return 'grip-placement'
    if (sorterAvailable && inside(32, 400, artworkAvailable ? 344 : 704, 50)) return 'art-sorter'
    if (artworkAvailable && inside(sorterAvailable ? 392 : 32, 400, sorterAvailable ? 344 : 704, 50)) return 'artwork'
    // The Infinite Gallery (t-032): there and back from anywhere, and its controls.
    if (inside(32, 458, 344, 46)) return 'gallery'
    if (inside(392, 458, 344, 46)) return 'gallery-tablet'
    return null
  }
  if (inside(32, 275, 344, 68)) return 'previous'
  if (inside(392, 275, 344, 68)) return 'next'
  if (inside(32, 356, 344, 68)) return 'choose'
  if (inside(392, 356, 344, 68)) return 'clear'
  if (page === 'objects') {
    if (inside(32, 435, 224, 42)) return 'character-walk'
    if (inside(272, 435, 224, 42)) return 'character-follow'
    if (inside(512, 435, 224, 42)) return 'character-stop'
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
  grip() { this.toggle(this.preferredTool) }
  hand: Hand = 'left'
  snapAngle: SnapAngle = 30
  tabletSize: TabletSize = 'regular'
  gripPlacement: GripPlacement = 'standard'
  haptics = false
  page: TabletPage = 'library-player'
  private objects: string[] = []
  private index = 0
  selectedObject = ''

  get objectCount() { return this.objects.length }
  get candidate() { return this.objects[this.index] ?? '' }
  get candidateNumber() { return this.candidate ? this.index + 1 : 0 }

  // Only the current authorized room snapshot supplies these IDs. Discard
  // previous room contents and selections on every snapshot replacement.
  setObjects(ids: readonly string[]) {
    this.objects = [...new Set(ids)].slice(0, 256)
    this.index = 0
    this.selectedObject = ''
  }

  setSelected(id: string) {
    this.selectedObject = this.objects.includes(id) ? id : ''
    if (this.selectedObject) this.index = this.objects.indexOf(this.selectedObject)
  }

  browse(direction: -1 | 1) {
    if (this.objects.length)
      this.index = (this.index + direction + this.objects.length) % this.objects.length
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
