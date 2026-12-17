// Local-only tool state. No network command or asset entitlement is implied.
import type { LookId } from './visualLooks.ts'
export type ToolId = 'tablet'
export type Hand = 'left' | 'right'
export type SnapAngle = 15 | 30 | 45
export type TabletSize = 'regular' | 'large'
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
export type TabletPage = 'comfort' | 'objects' | 'media' | 'looks' | 'music' | 'media-host' | 'music-browse' | 'music-folders'
export type MusicTabletAction = 'music-play' | 'music-previous' | 'music-next' | 'music-mute' | 'music-back' | 'music-forward'
export type MusicBrowseAction = 'music-library' | 'music-folder' | 'music-grouping' | 'music-open-folder' | 'music-up-folder' |
  'music-more-folders' | 'music-track-prev' | 'music-track-next' | 'music-queue-track' | 'music-start-track' | 'music-more-tracks'
export type MusicTabletState = Record<MusicTabletAction | MusicBrowseAction, boolean> & {
  title: string; status: string; paused: boolean; muted: boolean;
  library: string; folder: string; track: string; queueCount: number
  grouping: 'folder' | 'artist' | 'album'
}
export type MusicTabletControls = {
  snapshot(): MusicTabletState
  activate(action: MusicTabletAction | MusicBrowseAction): void
}
export function isMusicTabletAction(action: unknown): action is MusicTabletAction | MusicBrowseAction {
  return action === 'music-play' || action === 'music-previous' || action === 'music-next' ||
    action === 'music-mute' || action === 'music-back' || action === 'music-forward' ||
    action === 'music-library' || action === 'music-folder' || action === 'music-grouping' || action === 'music-open-folder' ||
    action === 'music-up-folder' || action === 'music-more-folders' || action === 'music-track-prev' ||
    action === 'music-track-next' || action === 'music-queue-track' || action === 'music-start-track' || action === 'music-more-tracks'
}
export type MediaTabletAction = 'join' | 'leave' | 'play' | 'pause' | 'enable' | 'mute' |
  'host-library' | 'host-kind' | 'host-previous' | 'host-next' | 'host-create' | 'host-more' |
  'host-back' | 'host-forward' | 'host-refresh' | 'host-target-next' | 'host-transfer'
export type MediaTabletState = Record<MediaTabletAction, boolean> & {
  status: string; muted: boolean; selection: string; library: string; kind: string
  hosting: boolean; target: string
}
export type MediaTabletControls = {
  snapshot(): MediaTabletState
  activate(action: MediaTabletAction): void
}
export type TabletAction = TabletPage | 'snap' | 'tablet-size' | 'haptics' | 'tablet-hand' | 'previous' | 'next' | 'choose' | 'clear' | MediaTabletAction | MusicTabletAction | MusicBrowseAction | 'art-sorter' | LookId

// Coordinates match the 768 x 512 texture. No actions in blank margins.
export function tabletActionAt(page: TabletPage, x: number, y: number, hosting = false, sorterAvailable = false): TabletAction | null {
  const inside = (left: number, top: number, width: number, height: number) =>
    x >= left && x < left + width && y >= top && y < top + height
  if (inside(32, 85, 164, 64)) return 'comfort'
  if (inside(212, 85, 164, 64)) return 'objects'
  if (inside(392, 85, 164, 64)) return 'media'
  if (inside(572, 85, 164, 64)) return 'looks'
  if (page === 'looks') {
    if (inside(32, 200, 344, 85)) return 'original'
    if (inside(392, 200, 344, 85)) return 'vivid'
    if (inside(32, 305, 344, 85)) return 'cinema'
    if (inside(392, 305, 344, 85)) return 'monochrome'
    return null
  }
  if (page === 'music') {
    if (inside(32, 200, 344, 65)) return 'music-previous'
    if (inside(392, 200, 344, 65)) return 'music-next'
    if (inside(32, 280, 344, 65)) return 'music-play'
    if (inside(392, 280, 344, 65)) return 'music-mute'
    if (inside(32, 360, 344, 65)) return 'music-back'
    if (inside(392, 360, 344, 65)) return 'music-forward'
    if (inside(32, 435, 344, 42)) return 'media'
    if (inside(392, 435, 344, 42)) return 'music-browse'
    return null
  }
  if (page === 'music-browse') {
    if (inside(32, 200, 344, 65)) return 'music-track-prev'
    if (inside(392, 200, 344, 65)) return 'music-track-next'
    if (inside(32, 280, 344, 65)) return 'music-queue-track'
    if (inside(392, 280, 344, 65)) return 'music-start-track'
    if (inside(32, 360, 344, 65)) return 'music-more-tracks'
    if (inside(392, 360, 344, 65)) return 'music-folders'
    if (inside(32, 435, 704, 42)) return 'music'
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
    if (inside(32, 320, 344, 54)) return 'host-create'
    if (inside(392, 320, 344, 54)) return 'host-more'
    if (inside(32, 380, 344, 54)) return 'host-back'
    if (inside(392, 380, 344, 54)) return 'host-forward'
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
    if (inside(32, 435, 344, 42)) return 'music'
    if (inside(392, 435, 344, 42)) return 'media-host'
    return null
  }
  if (page === 'comfort') {
    if (inside(32, 180, 704, 76)) return 'snap'
    if (inside(32, 270, 344, 50)) return 'tablet-size'
    if (inside(392, 270, 344, 50)) return 'haptics'
    if (inside(32, 330, 704, 50)) return 'tablet-hand'
    if (sorterAvailable && inside(32, 400, 704, 64)) return 'art-sorter'
    return null
  }
  if (inside(32, 275, 344, 68)) return 'previous'
  if (inside(392, 275, 344, 68)) return 'next'
  if (inside(32, 356, 344, 68)) return 'choose'
  if (inside(392, 356, 344, 68)) return 'clear'
  return null
}

export const TOOLS = {
  tablet: { label: 'Creator tablet' },
} as const satisfies Record<ToolId, { label: string }>

export class Toolkit {
  equipped: ToolId | null = null
  hand: Hand = 'left'
  snapAngle: SnapAngle = 30
  tabletSize: TabletSize = 'regular'
  haptics = false
  page: TabletPage = 'comfort'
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

  toggleHaptics() { this.haptics = !this.haptics }

  cycleSnap() {
    this.snapAngle = this.snapAngle === 15 ? 30 : this.snapAngle === 30 ? 45 : 15
  }
}
