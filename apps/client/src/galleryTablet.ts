// The gallery tablet (t-032, owner roadmap Phase 4): every Infinite Gallery
// control on the hand-held tablet. Layout and screens, surroundings, media
// folders and groups, one screen at a time, playback, performance and saved
// setups. Pure state and layout: each page is a list of words and buttons, so
// what is drawn and what a press hits are the same list. creatorTablet.ts draws
// it and passes presses in; galleryRoom.ts does the work.
import {
  ARRANGEMENTS, ARRANGEMENT_LABELS, ASPECTS, DREAMSCAPE_LIMITS, ENVIRONMENT_LABELS, GALLERY_ENVIRONMENTS, GALLERY_LAYOUTS, GALLERY_TIERS,
  LAYOUT_LABELS, MAX_GALLERY_VIDEOS, PERFORMANCE_PROFILES, TIER_SPEC, WALL_LIMITS, galleryScreens, setGroupAudio, withLayout,
} from '../../../packages/gallery-core/screens.ts'
import type { GalleryConfig, GalleryEnvironment, GalleryGroup, GalleryLayout, GalleryProgram, GalleryTier, PerformanceProfile, SurfacePose, WallSettings } from '../../../packages/gallery-core/screens.ts'
import type { GalleryFolder } from '../../../packages/gallery-core/catalog.ts'
import {
  COUNT_STEP, adjustScreen, canRemoveGroup, followGroup, groupOf, groupSize, hasFolder, isOwnGroup, moveToGroup, newGroupWith, nextAspect, ownGroup, ownGroupId,
  programFolders, programLabel, removeGroup, renameGroup, screenAspect, screenLabel, screenScale, secondsLabel, stepAllTiming, stepTiming, toggleFolder, withFolders,
  withOwnProgram, withProgram, withSynchronized, withTierCount,
} from '../../../packages/gallery-core/editing.ts'
import { FLEET_PRESETS } from './galleryBoardLayout.ts'
import { MEDIA_SEARCH_ROWS, editMediaSearch } from './toolkitState.ts'
import type { MediaSearchKey } from './toolkitState.ts'

export type Rect = { x: number; y: number; width: number; height: number }
export type TabletButtonView = Rect & {
  id: string; label: string
  /** A second, quieter line of words at the right-hand end. */
  detail?: string
  active?: boolean; disabled?: boolean; align?: 'left' | 'center'; size?: number
}
export type TabletTextView = { x: number; y: number; width: number; text: string; size: number; bold?: boolean; tone?: 'plain' | 'quiet' | 'notice' }
/** A screen on the map: where it hangs, seen from the viewing spot. */
export type TabletMapView = Rect & { screen: string; tier: GalleryTier; active: boolean; own: boolean }
export type GalleryTabletView = { page: GalleryTabletPage; buttons: TabletButtonView[]; texts: TabletTextView[]; map: TabletMapView[] }
export type GalleryTabletPage = 'home' | 'layout' | 'shapes' | 'around' | 'groups' | 'group' | 'map' | 'screen' | 'assign' | 'folders' | 'chosen' | 'playback' | 'performance' | 'saved' | 'name'

/** What the tablet needs of the gallery; galleryRoom.ts is one. */
export type GalleryTabletRoom = {
  readonly config: GalleryConfig
  readonly inside: boolean
  readonly dreaming: boolean
  readonly diagnostics: { screens: number; placed: number; unplaced: number; videosRequested: number; videosLive: number; videosSuspended: number; textureMB: number; imagesLoading: number; fps: number; note: string }
  readonly saved: { list: { id: string; name: string }[]; index: number; state: string; hidden: boolean }
  readonly setup: { id: string; name: string; changed: boolean } | null
  readonly canUndoLoad: boolean
  readonly poses: readonly SurfacePose[]
  setConfig(config: GalleryConfig): void
  setFleet(index: number): void
  pauseAll(): void; allPaused(): boolean; nextAll(): void; reshuffleAll(): void
  pauseGroup(id: string): void; groupPaused(id: string): boolean; nextGroup(id: string): void; reshuffleGroup(id: string): void
  nextScreen(id: string): void; keepScreen(id: string): void
  showing(id: string): 'picture' | 'video' | 'waiting' | 'pattern' | 'off'
  effectsLabel(): string; nextPerch(): void
  refreshSaved(): Promise<void>; loadSaved(id: string): void; undoLoad(): void
  saveSetup(): Promise<void>; saveAs(name: string): Promise<void>; renameSaved(id: string, name: string): Promise<void>; deleteSaved(id: string): Promise<void>
}
export type GalleryTabletMedia = {
  readonly available: boolean
  libraries(): Promise<{ id: string; label: string }[]>
  folders(libraryId: string, parentId: string): Promise<{ id: string; name: string }[]>
  /** The folder's name if it is known by now; asking starts the look-up. */
  folderName(folder: GalleryFolder): string | undefined
}
type Naming = { kind: 'save' } | { kind: 'setup'; id: string } | { kind: 'group'; id: string }
type Target = { kind: 'group'; id: string } | { kind: 'screen'; id: string }

const half = (i: number, y: number, height = 44): Rect => ({ x: 32 + i * 360, y, width: 344, height })
const third = (i: number, y: number, height = 44): Rect => ({ x: 32 + i * 240, y, width: 224, height })
const quarter = (i: number, y: number, height = 44): Rect => ({ x: 32 + i * 180, y, width: 164, height })
const full = (y: number, height = 44): Rect => ({ x: 32, y, width: 704, height })
/** Six rows under the title. */
export const galleryRowY = (row: number) => 206 + row * 50
const y = galleryRowY
const PER_PAGE = { groups: 5, folders: 4, chosen: 5, saved: 4, assign: 4 } as const
const PARENT: Record<GalleryTabletPage, GalleryTabletPage> = {
  home: 'home', layout: 'home', shapes: 'layout', around: 'home', groups: 'home', group: 'groups', map: 'home', screen: 'map', assign: 'screen',
  folders: 'groups', chosen: 'folders', playback: 'home', performance: 'home', saved: 'home', name: 'saved',
}
/** The tablet's map of the screens. */
export const GALLERY_MAP: Rect = { x: 32, y: 212, width: 704, height: 240 }
const EYE = 1.6

/** Every screen as seen from the viewing spot, turned out flat and fitted to the map. */
export function galleryMap(poses: readonly SurfacePose[], area: Rect = GALLERY_MAP): (Rect & { screen: string; tier: GalleryTier })[] {
  const spots = poses.map(p => {
    const [px, py, pz] = p.position
    const flat = Math.hypot(px, pz), distance = Math.max(0.5, Math.hypot(flat, py - EYE))
    return { screen: p.id, tier: p.tier, a: Math.atan2(px, pz), e: Math.atan2(py - EYE, Math.max(0.01, flat)), w: 2 * Math.atan(p.width / 2 / distance), h: 2 * Math.atan(p.height / 2 / distance) }
  })
  if (!spots.length) return []
  const left = Math.min(...spots.map(s => s.a - s.w / 2)), right = Math.max(...spots.map(s => s.a + s.w / 2))
  const low = Math.min(...spots.map(s => s.e - s.h / 2)), high = Math.max(...spots.map(s => s.e + s.h / 2))
  const scale = Math.min(area.width / (right - left), area.height / (high - low))
  const cx = area.x + area.width / 2, cy = area.y + area.height / 2
  return spots.map(s => {
    const width = Math.max(4, s.w * scale - 2), height = Math.max(4, s.h * scale - 2)
    return { screen: s.screen, tier: s.tier, x: cx + (s.a - (left + right) / 2) * scale - width / 2, y: cy - (s.e - (low + high) / 2) * scale - height / 2, width, height }
  })
}
const inside = (r: Rect, px: number, py: number) => px >= r.x && px < r.x + r.width && py >= r.y && py < r.y + r.height
/** The screen under a press on the map, or the nearest one within a fingertip. */
export function galleryMapAt(map: readonly (Rect & { screen: string })[], px: number, py: number, reach = 14): string | null {
  let best: string | null = null, distance = reach
  // Later screens are smaller and drawn on top.
  for (const r of map) {
    const d = Math.hypot(Math.max(r.x - px, 0, px - r.x - r.width), Math.max(r.y - py, 0, py - r.y - r.height))
    if (d < distance || (d === 0 && distance === 0)) { distance = d; best = r.screen }
  }
  return best
}

export class GalleryTablet {
  onChange: () => void = () => {}
  #room: GalleryTabletRoom
  #media: GalleryTabletMedia
  #travel: { go(): void; leave(): void }
  #now: () => number
  #page: GalleryTabletPage = 'home'
  #target: Target | null = null
  #screen: string | null = null
  #list = 0
  #message = ''
  #messageAt = -Infinity
  /** What a second press within a few seconds will do. */
  #confirm: { id: string; until: number } | null = null
  #busy = false
  // Folder browser.
  #libraries: { id: string; label: string }[] = []
  #library = 0
  #trail: { id: string; name: string }[] = []
  #folders: { id: string; name: string }[] = []
  #folderState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle'
  #request = 0
  #recursive = true
  #kind: 'slideshow' | 'videos' = 'slideshow'
  /** The folders a program had before it was switched to a pattern or off. */
  #remembered = new Map<string, GalleryFolder[]>()
  // Saved setups and names.
  #picked: string | null = null
  #draft = ''
  /** A suggested name goes as soon as something is typed. */
  #suggested = false
  #naming: Naming = { kind: 'save' }

  constructor(room: GalleryTabletRoom, media: GalleryTabletMedia, travel: { go(): void; leave(): void }, now: () => number = () => performance.now()) {
    this.#room = room; this.#media = media; this.#travel = travel; this.#now = now
  }
  get page() { return this.#page }
  /** The screen whose controls are open, for its lit frame. */
  get screen(): string | null {
    return this.#target?.kind === 'screen' && ['screen', 'assign', 'folders', 'chosen'].includes(this.#page) ? this.#target.id : this.#page === 'map' ? this.#screen : null
  }

  open(page: GalleryTabletPage = 'home') {
    this.#page = page; this.#list = 0; this.#confirm = null
    if (page === 'saved' && this.#room.saved.state !== 'loading') void this.#room.refreshSaved().catch(() => {}).then(() => this.onChange())
    this.onChange()
  }
  openScreen(id: string) {
    this.#screen = id
    this.#target = { kind: 'screen', id }
    this.open('screen')
  }
  /** The private room was joined or left: folders and setups come from it. */
  accessChanged() {
    this.#libraries = []; this.#trail = []; this.#folders = []; this.#folderState = 'idle'; this.#request++
    if (this.#page === 'folders') void this.#browse()
    if (this.#page === 'saved') this.open('saved')
    this.onChange()
  }
  #say(text: string) { this.#message = text; this.#messageAt = this.#now() }
  get #notice() { return this.#now() - this.#messageAt < 6000 ? this.#message : '' }

  // ----- what is being programmed -----
  #screens() { return galleryScreens(this.#room.config) }
  #group(): GalleryGroup | undefined {
    const t = this.#target
    if (!t) return undefined
    return t.kind === 'group' ? this.#room.config.groups.find(g => g.id === t.id) : groupOf(this.#room.config, t.id)
  }
  #program(): GalleryProgram { return this.#group()?.program ?? { kind: 'pattern' } }
  #setProgram(program: GalleryProgram) {
    const t = this.#target, config = this.#room.config
    if (!t) return
    this.#room.setConfig(t.kind === 'group' ? withProgram(config, t.id, program) : withOwnProgram(config, t.id, { program }))
  }
  #targetKey() { return this.#target ? this.#target.kind + ':' + this.#target.id : '' }
  #targetName() { const t = this.#target; return !t ? '' : t.kind === 'screen' ? screenLabel(t.id) : this.#group()?.name ?? 'Group' }
  #choose(kind: GalleryProgram['kind']) {
    const now = this.#program(), folders = programFolders(now)
    if (folders.length) this.#remembered.set(this.#targetKey(), [...folders])
    if (kind === 'pattern' || kind === 'off') { this.#setProgram({ kind }); return }
    if (kind !== 'slideshow' && kind !== 'videos') return
    this.#kind = kind
    const use = folders.length ? folders : this.#remembered.get(this.#targetKey()) ?? []
    if (use.length) { this.#setProgram(withFolders(now, use, kind)); return }
    this.#say(this.#media.available ? 'Add a folder for the ' + (kind === 'slideshow' ? 'slideshow' : 'videos') : 'Join a private room to choose folders')
    this.#openFolders()
  }

  // ----- folder browser -----
  #openFolders() {
    const p = this.#program()
    if (p.kind === 'slideshow' || p.kind === 'videos') this.#kind = p.kind
    this.#page = 'folders'; this.#list = 0
    if (this.#folderState !== 'ready') void this.#browse()
  }
  async #browse() {
    const mine = ++this.#request
    this.#list = 0
    if (!this.#media.available) { this.#folderState = 'idle'; return }
    this.#folderState = 'loading'
    try {
      if (!this.#libraries.length) { const list = await this.#media.libraries(); if (mine !== this.#request) return; this.#libraries = list; this.#library = 0 }
      const library = this.#libraries[this.#library]
      const folders = library ? await this.#media.folders(library.id, this.#trail.at(-1)?.id ?? 'root') : []
      if (mine !== this.#request) return
      this.#folders = folders; this.#folderState = 'ready'
    } catch {
      if (mine !== this.#request) return
      this.#folders = []; this.#folderState = 'failed'
    }
    this.onChange()
  }
  #toggle(folderId: string) {
    const library = this.#libraries[this.#library]
    if (!library) return
    const folder = { libraryId: library.id, folderId, recursive: this.#recursive }
    const now = this.#program(), had = hasFolder(now, folder)
    this.#setProgram(toggleFolder(now, folder, this.#kind))
    this.#say(had ? 'Folder taken out' : 'Folder added')
  }

  // ----- presses -----
  /** Press the tablet at a texture point. True when something was there. */
  press(px: number, py: number): boolean {
    const view = this.view()
    const button = view.buttons.find(b => inside(b, px, py))
    if (button) { if (!button.disabled) this.activate(button.id); return true }
    const screen = view.map.length && inside(GALLERY_MAP, px, py) ? galleryMapAt(view.map, px, py) : null
    if (screen) { this.openScreen(screen); return true }
    return false
  }
  activate(id: string) {
    const confirming = this.#confirm
    this.#confirm = null
    try { this.#do(id, !!confirming && confirming.id === id && this.#now() < confirming.until) }
    catch (error) { this.#say((error as Error).message) }
    this.onChange()
  }
  #ask(id: string) { this.#confirm = { id, until: this.#now() + 5000 } }
  async #save(work: Promise<void>, done: string) {
    this.#busy = true
    try { await work; this.#say(done) } catch (error) {
      const name = (error as Error)?.name
      this.#say(name === 'GalleryConflictError' ? 'Saved elsewhere first: list refreshed, press again' : name === 'GalleryDenied' ? 'Not saved: a folder here is not yours to open' : 'Not saved: ' + (error as Error).message)
    } finally { this.#busy = false; this.onChange() }
  }
  #do(id: string, sure: boolean) {
    const room = this.#room, config = room.config
    const [what, arg = ''] = id.split('|') as [string, string?]
    const edit = (change: (next: GalleryConfig) => void) => { const next = structuredClone(config); change(next); room.setConfig(next) }
    const step = (value: number, [min, max]: readonly [number, number], by: number) => Math.round(Math.min(max, Math.max(min, value + by)) * 1000) / 1000
    switch (what) {
      case 'back': {
        const from = this.#page
        this.#page = from === 'folders' && this.#target ? this.#target.kind === 'screen' ? 'screen' : 'group' : from === 'name' && this.#naming.kind === 'group' ? 'group' : PARENT[from]
        this.#list = 0
        return
      }
      case 'open': this.open(arg as GalleryTabletPage); return
      case 'travel': room.inside ? this.#travel.leave() : this.#travel.go(); return
      case 'page': this.#list = Math.max(0, this.#list + Number(arg)); return
      // Layout, screens and shapes.
      case 'layout': room.setConfig(withLayout(config, arg as GalleryLayout)); return
      case 'fleet': room.setFleet(Number(arg)); return
      case 'count': { const [tier, by] = arg.split(':') as [GalleryTier, string]; room.setConfig(withTierCount(config, tier, config.tiers[tier].count + Number(by) * COUNT_STEP[tier])); return }
      case 'shape': edit(c => { const t = c.tiers[arg as GalleryTier]; t.aspect = ASPECTS[(ASPECTS.indexOf(t.aspect) + 1) % ASPECTS.length]! }); return
      case 'wall': { const [field, by] = arg.split(':') as [keyof WallSettings, string]; edit(c => { c.wall[field] = step(c.wall[field], WALL_LIMITS[field], Number(by)) }); return }
      case 'dream': { const [field, by] = arg.split(':') as ['distance' | 'scale' | 'density', string]; edit(c => { c.dreamscape[field] = step(c.dreamscape[field], DREAMSCAPE_LIMITS[field], Number(by)) }); return }
      case 'arrangement': edit(c => { c.dreamscape.arrangement = ARRANGEMENTS[(ARRANGEMENTS.indexOf(c.dreamscape.arrangement) + 1) % ARRANGEMENTS.length]! }); return
      case 'flight': edit(c => { c.dreamscape.flight = !c.dreamscape.flight }); return
      case 'spot': room.nextPerch(); return
      case 'around': edit(c => { c.environment = arg as GalleryEnvironment }); return
      case 'effects': edit(c => { c.effects = !c.effects }); return
      // Programs, for a group or one screen.
      case 'group': this.#target = { kind: 'group', id: arg }; this.open('group'); return
      case 'screen': this.openScreen(arg); return
      case 'screen-step': {
        const list = this.#screens(), at = list.findIndex(s => s.id === this.#screen)
        if (list.length) this.openScreen(list[(at + Number(arg) + list.length) % list.length]!.id)
        return
      }
      case 'kind': this.#choose(arg as GalleryProgram['kind']); return
      case 'folders': this.#openFolders(); return
      case 'time': { const [which, by] = arg.split(':') as ['minSeconds' | 'maxSeconds', string]; this.#setProgram(stepTiming(this.#program(), which, Number(by) as 1 | -1)); return }
      case 'together': { const g = this.#group(); if (g) room.setConfig(withSynchronized(config, g.id, !g.synchronized)); return }
      case 'sound': {
        const g = this.#group(), t = this.#target
        if (!g || !t) return
        room.setConfig(t.kind === 'screen' ? withOwnProgram(config, t.id, { audio: { muted: !g.audio.muted } }) : setGroupAudio(config, g.id, { muted: !g.audio.muted }))
        return
      }
      case 'volume': {
        const g = this.#group(), t = this.#target
        if (!g || !t) return
        const volume = step(g.audio.volume, [0, 1], Number(arg))
        room.setConfig(t.kind === 'screen' ? withOwnProgram(config, t.id, { audio: { volume } }) : setGroupAudio(config, g.id, { volume }))
        return
      }
      case 'pause': { const g = this.#group(); if (g) room.pauseGroup(g.id); return }
      case 'next': { const t = this.#target; if (t?.kind === 'screen') room.nextScreen(t.id); else if (t) room.nextGroup(t.id); return }
      case 'reshuffle': { const g = this.#group(); if (g) room.reshuffleGroup(g.id); return }
      case 'keep': {
        if (this.#target?.kind !== 'screen') return
        // Choosing a slideshow or videos again later starts from the same folders.
        const folders = programFolders(this.#program())
        if (folders.length) this.#remembered.set(this.#targetKey(), [...folders])
        room.keepScreen(this.#target.id)
        return
      }
      case 'follow': if (this.#target?.kind === 'screen') room.setConfig(followGroup(config, this.#target.id)); return
      case 'assign': if (this.#target?.kind === 'screen') { room.setConfig(moveToGroup(config, this.#target.id, arg)); this.#page = 'screen' } return
      case 'assign-new': {
        if (this.#target?.kind !== 'screen') return
        const made = newGroupWith(config, this.#target.id)
        room.setConfig(made.config)
        this.#page = 'screen'
        this.#say('In a new group; point at more screens to add them')
        return
      }
      case 'scale': if (this.#target?.kind === 'screen') room.setConfig(adjustScreen(config, this.#target.id, { scale: screenScale(config, this.#target.id) + Number(arg) })); return
      case 'aspect': if (this.#target?.kind === 'screen') room.setConfig(adjustScreen(config, this.#target.id, { aspect: nextAspect(screenAspect(config, this.#target.id)) })); return
      case 'group-remove': {
        const g = this.#group()
        if (!g) return
        if (!sure) { this.#ask(id); return }
        room.setConfig(removeGroup(config, g.id))
        this.#page = 'groups'; this.#list = 0
        this.#say(g.name + ' removed')
        return
      }
      case 'group-rename': { const g = this.#group(); if (g) this.#name({ kind: 'group', id: g.id }, g.name); return }
      // Folder browser.
      case 'library': if (this.#libraries.length > 1) { this.#library = (this.#library + Number(arg) + this.#libraries.length) % this.#libraries.length; this.#trail = []; void this.#browse() } return
      case 'into': { const f = this.#folders.find(x => x.id === arg); if (f) { this.#trail.push(f); void this.#browse() } return }
      case 'up': if (this.#trail.length) { this.#trail.pop(); void this.#browse() } return
      case 'retry': this.#libraries = []; this.#trail = []; void this.#browse(); return
      case 'toggle': this.#toggle(arg); return
      case 'recursive': this.#recursive = !this.#recursive; return
      case 'unchoose': {
        const f = programFolders(this.#program())[Number(arg)]
        if (f && (this.#program().kind === 'slideshow' || this.#program().kind === 'videos')) this.#setProgram(toggleFolder(this.#program(), f, this.#kind))
        return
      }
      // Playback, sound and performance.
      case 'all-pause': room.pauseAll(); return
      case 'all-next': room.nextAll(); return
      case 'all-reshuffle': room.reshuffleAll(); return
      case 'all-time': { const [which, by] = arg.split(':') as ['minSeconds' | 'maxSeconds', string]; room.setConfig(stepAllTiming(config, which, Number(by) as 1 | -1)); return }
      case 'all-mute': edit(c => { for (const g of c.groups) g.audio.muted = true }); return
      case 'focus': edit(c => { c.audio.focus = !c.audio.focus }); return
      case 'profile': edit(c => { c.performance = { profile: arg as PerformanceProfile, maxVideos: PERFORMANCE_PROFILES[arg as PerformanceProfile].maxVideos } }); return
      case 'videos': edit(c => { c.performance.maxVideos = Math.min(MAX_GALLERY_VIDEOS, Math.max(0, c.performance.maxVideos + Number(arg))) }); return
      // Saved setups.
      case 'pick': this.#picked = arg; return
      case 'load': { const g = this.#pickedSetup(); if (g) { room.loadSaved(g.id); this.#say(g.name + ' opened') } return }
      case 'undo': room.undoLoad(); this.#say('Back to the wall you had'); return
      case 'save': if (room.setup) void this.#save(room.saveSetup(), room.setup.name + ' saved'); return
      case 'save-new': this.#name({ kind: 'save' }, this.#suggestion()); return
      case 'rename': { const g = this.#pickedSetup(); if (g) this.#name({ kind: 'setup', id: g.id }, g.name); return }
      case 'delete': {
        const g = this.#pickedSetup()
        if (!g) return
        if (!sure) { this.#ask(id); return }
        this.#picked = null
        void this.#save(room.deleteSaved(g.id), g.name + ' deleted')
        return
      }
      case 'reload': this.open('saved'); return
      // Typing a name.
      case 'key': {
        const key = arg as MediaSearchKey
        if (key === 'submit') { this.#submit(sure, id); return }
        const from = this.#suggested && key !== 'backspace' && key !== 'space' ? '' : this.#draft
        this.#suggested = false
        const next = editMediaSearch(from, key, 40)
        this.#draft = next.length === 1 ? next.toUpperCase() : next
        return
      }
    }
  }
  #pickedSetup() {
    const { list } = this.#room.saved
    return list.find(g => g.id === this.#picked) ?? list.find(g => g.id === this.#room.setup?.id) ?? list[0]
  }
  #suggestion() {
    const base = LAYOUT_LABELS[this.#room.config.layout], taken = new Set(this.#room.saved.list.map(g => g.name.toLowerCase()))
    let n = 1
    while (taken.has((base + ' ' + n).toLowerCase())) n++
    return base + ' ' + n
  }
  #name(naming: Naming, draft: string) { this.#naming = naming; this.#draft = draft; this.#suggested = true; this.#page = 'name' }
  #submit(sure: boolean, id: string) {
    const name = this.#draft.trim(), room = this.#room, naming = this.#naming
    if (!name) { this.#say('Type a name first'); return }
    if (naming.kind === 'group') { room.setConfig(renameGroup(room.config, naming.id, name)); this.#page = 'group'; return }
    if (naming.kind === 'setup') { this.#page = 'saved'; void this.#save(room.renameSaved(naming.id, name), 'Renamed ' + name); return }
    // Saving over another setup by typing its name takes a second press.
    if (room.saved.list.some(g => g.name.toLowerCase() === name.toLowerCase()) && !sure) { this.#ask(id); this.#say(name + ' exists: press again to replace it'); return }
    this.#page = 'saved'; this.#picked = null
    void this.#save(room.saveAs(name), name + ' saved')
  }

  // ----- pages -----
  /** What the tablet shows now. */
  view(): GalleryTabletView {
    // Something else may have changed the wall: never show controls for a screen or group that is gone.
    if (this.#target?.kind === 'group' && !this.#group() && ['group', 'folders', 'chosen', 'name'].includes(this.#page) && (this.#page !== 'name' || this.#naming.kind === 'group')) { this.#page = 'groups'; this.#target = null }
    if (this.#target?.kind === 'screen' && !this.#screens().some(s => s.id === this.#target!.id) && ['screen', 'assign', 'folders', 'chosen'].includes(this.#page)) { this.#page = 'map'; this.#target = null; this.#screen = null }
    const v: GalleryTabletView = { page: this.#page, buttons: [], texts: [], map: [] }
    const button = (id: string, label: string, rect: Rect, more: Partial<TabletButtonView> = {}) => { v.buttons.push({ id, label, ...rect, ...more }) }
    const text = (words: string, x: number, at: number, width: number, size = 21, more: Partial<TabletTextView> = {}) => { v.texts.push({ x, y: at, width, text: words, size, ...more }) }
    /** Less, the value, more. */
    const stepper = (id: (by: 1 | -1) => string, label: string, rect: Rect, low = false, high = false, off = false) => {
      button(id(-1), '−', { ...rect, width: 54 }, { disabled: off || low, align: 'center', size: 32 })
      text(label, rect.x + 64, rect.y + rect.height / 2 + 8, rect.width - 128, 22, { bold: true })
      button(id(1), '+', { ...rect, x: rect.x + rect.width - 54, width: 54 }, { disabled: off || high, align: 'center', size: 32 })
    }
    const top = (title: string, under: string, right = 736) => {
      if (this.#page !== 'home') button('back', '◀ Back', { x: 32, y: 157, width: 130, height: 42 }, { align: 'center', size: 24 })
      const x = this.#page === 'home' ? 32 : 178
      text(title, x, 180, right - x, 26, { bold: true })
      text(this.#notice || under, x, 199, right - x, 17, { tone: this.#notice ? 'notice' : 'quiet' })
    }
    const pager = (count: number, per: number, row: number, col: (i: number) => Rect = i => quarter(i, y(row))) => {
      const pages = Math.max(1, Math.ceil(count / per))
      this.#list = Math.min(this.#list, pages - 1)
      button('page|-1', '◀', col(0), { disabled: this.#list < 1, align: 'center' })
      button('page|1', pages > 1 ? this.#list + 1 + '/' + pages + ' ▶' : '▶', col(1), { disabled: this.#list >= pages - 1, align: 'center' })
    }
    const pageOf = <T,>(rows: readonly T[], per: number) => { const pages = Math.max(1, Math.ceil(rows.length / per)); const at = Math.min(this.#list, pages - 1); return rows.slice(at * per, at * per + per) }
    this.#pages[this.#page]({ v, button, text, stepper, top, pager, pageOf })
    return v
  }
  /** Changes whenever the drawn page would: the tablet redraws only then. */
  signature() { return JSON.stringify(this.view()) }

  #pages: Record<GalleryTabletPage, (d: Draw) => void> = {
    home: ({ button, text, top }) => {
      const room = this.#room, c = room.config, screens = this.#screens(), setup = room.setup
      top('Infinite Gallery', setup ? 'Setup: ' + setup.name + (setup.changed ? ' · changed since you saved it' : '') : 'This wall is not saved under a name yet')
      const facts: [string, string][] = [['Layout', LAYOUT_LABELS[c.layout]], ['Around you', ENVIRONMENT_LABELS[c.environment]], ['Displays', String(screens.length)], ['Video-capable', String(screens.filter(s => s.videoFirst).length)]]
      facts.forEach(([name, value], i) => { const x = [32, 272, 472, 594][i]!; text(name, x, 226, 140, 17, { tone: 'quiet' }); text(value, x, 252, [230, 190, 110, 140][i]!, 24, { bold: true }) })
      const items: [GalleryTabletPage, string][] = [['layout', 'Layout and screens ▸'], ['around', 'Surroundings ▸'], ['groups', 'Folders and groups ▸'], ['map', 'Pick a screen ▸'], ['playback', 'Playback and sound ▸'], ['performance', 'Performance ▸']]
      items.forEach(([page, label], i) => button('open|' + page, label, half(i % 2, 266 + Math.floor(i / 2) * 60, 54), { size: 26 }))
      button('open|saved', 'Saved setups ▸', half(0, 448, 54), { size: 26 })
      button('travel', room.inside ? 'Back to the hub' : 'Go to the gallery', half(1, 448, 54), { active: true, size: 26 })
    },
    layout: ({ button, stepper, top }) => {
      const c = this.#room.config, d = this.#room.diagnostics
      top('Layout and screens', this.#screens().length + ' screens' + (d.unplaced && this.#room.inside ? ' · ' + d.unplaced + ' have no room' : ''))
      GALLERY_LAYOUTS.forEach((l, i) => button('layout|' + l, LAYOUT_LABELS[l], half(i, y(0)), { active: c.layout === l, align: 'center' }))
      FLEET_PRESETS.forEach((p, i) => button('fleet|' + i, p.label + ' screens', quarter(i, y(1)), { active: GALLERY_TIERS.every(t => c.tiers[t].count === p.counts[t]), align: 'center', size: 22 }))
      GALLERY_TIERS.forEach((t, i) => stepper(by => 'count|' + t + ':' + by, TIER_SPEC[t].label + ': ' + c.tiers[t].count, half(i % 2, y(2 + Math.floor(i / 2))), c.tiers[t].count <= 0, c.tiers[t].count >= TIER_SPEC[t].max))
      if (c.layout === 'wall-of-wonders') {
        stepper(by => 'wall|curvature:' + by * 0.1, 'Curve: ' + Math.round(c.wall.curvature * 100) + '%', half(0, y(4)), c.wall.curvature <= 0, c.wall.curvature >= 1)
        stepper(by => 'wall|distance:' + by, 'Distance: ' + c.wall.distance + ' m', half(1, y(4)), c.wall.distance <= WALL_LIMITS.distance[0], c.wall.distance >= WALL_LIMITS.distance[1])
        stepper(by => 'wall|rows:' + by, 'Rows: ' + c.wall.rows, half(0, y(5)), c.wall.rows <= WALL_LIMITS.rows[0], c.wall.rows >= WALL_LIMITS.rows[1])
      } else {
        button('arrangement', 'Arrangement: ' + ARRANGEMENT_LABELS[c.dreamscape.arrangement], half(0, y(4)), { size: 22 })
        stepper(by => 'dream|distance:' + by, 'Distance: ' + c.dreamscape.distance + ' m', half(1, y(4)), c.dreamscape.distance <= DREAMSCAPE_LIMITS.distance[0], c.dreamscape.distance >= DREAMSCAPE_LIMITS.distance[1])
        stepper(by => 'dream|scale:' + by * 0.1, 'Size: ' + Math.round(c.dreamscape.scale * 100) + '%', half(0, y(5)), c.dreamscape.scale <= DREAMSCAPE_LIMITS.scale[0], c.dreamscape.scale >= DREAMSCAPE_LIMITS.scale[1])
      }
      button('open|shapes', 'Shapes and spacing ▸', half(1, y(5)))
    },
    shapes: ({ button, stepper, top }) => {
      const c = this.#room.config
      top('Shapes and spacing', 'Press a shape for the next one')
      GALLERY_TIERS.forEach((t, i) => button('shape|' + t, TIER_SPEC[t].label + ': ' + c.tiers[t].aspect, half(i % 2, y(Math.floor(i / 2)))))
      if (c.layout === 'wall-of-wonders') {
        stepper(by => 'wall|columns:' + by, 'Columns: ' + c.wall.columns, half(0, y(2)), c.wall.columns <= WALL_LIMITS.columns[0], c.wall.columns >= WALL_LIMITS.columns[1])
        stepper(by => 'wall|cell:' + by * 0.1, 'Cell: ' + c.wall.cell + ' m', half(1, y(2)), c.wall.cell <= WALL_LIMITS.cell[0], c.wall.cell >= WALL_LIMITS.cell[1])
        stepper(by => 'wall|spacing:' + by * 0.02, 'Gap: ' + Math.round(c.wall.spacing * 100) + ' cm', half(0, y(3)), c.wall.spacing <= WALL_LIMITS.spacing[0], c.wall.spacing >= WALL_LIMITS.spacing[1])
        stepper(by => 'wall|elevation:' + by * 0.1, 'Lowest: ' + c.wall.elevation + ' m', half(1, y(3)), c.wall.elevation <= WALL_LIMITS.elevation[0], c.wall.elevation >= WALL_LIMITS.elevation[1])
      } else {
        stepper(by => 'dream|density:' + by * 0.1, 'Closeness: ' + Math.round(c.dreamscape.density * 100) + '%', half(0, y(2)), c.dreamscape.density <= 0, c.dreamscape.density >= 1)
        button('flight', c.dreamscape.flight ? 'Flight: on' : 'Flight: off', half(1, y(2)), { active: c.dreamscape.flight })
        button('spot', 'Next spot', half(0, y(3)), { disabled: !this.#room.inside })
      }
    },
    around: ({ button, top }) => {
      const c = this.#room.config
      top('Surroundings', this.#room.dreaming ? 'The Dreamscape needs somewhere to float, so no dark room' : 'What is behind the screens')
      GALLERY_ENVIRONMENTS.forEach((e, i) => button('around|' + e, ENVIRONMENT_LABELS[e], half(i % 2, 214 + Math.floor(i / 2) * 84, 74), { active: c.environment === e, disabled: e === 'void' && this.#room.dreaming, align: 'center', size: 28 }))
      button('effects', this.#room.effectsLabel().replace('Motion', 'Moving scenery'), full(396, 54), { active: c.effects })
    },
    groups: ({ button, top, pager, pageOf }) => {
      const c = this.#room.config
      top('Folders and groups', 'Press a group to choose what its screens play')
      pager(c.groups.length, PER_PAGE.groups, 5)
      pageOf(c.groups, PER_PAGE.groups).forEach((g, i) => {
        const count = groupSize(c, g.id), at = isOwnGroup(g) ? g.id.slice(5) : null
        button(at && count ? 'screen|' + at : 'group|' + g.id, g.name, full(y(i)), { detail: (at ? 'on its own' : count + (count === 1 ? ' screen' : ' screens')) + ' · ' + programLabel(g.program) + (g.audio.muted ? '' : ' · ♪'), size: 24 })
      })
      button('open|map', 'Pick a screen ▸', { ...half(1, y(5)) })
    },
    group: ({ button, text, stepper, top }) => {
      const g = this.#group()
      if (!g) return
      const c = this.#room.config, count = groupSize(c, g.id)
      top(g.name, count + (count === 1 ? ' screen' : ' screens') + ' · ' + programLabel(g.program))
      this.#programRows(g.program, button, text, stepper)
      button('together', g.synchronized ? 'Together: on' : 'Together: off', third(0, y(3)), { active: g.synchronized, size: 24 })
      button('sound', g.audio.muted ? 'Sound: off' : 'Sound: on', third(1, y(3)), { active: !g.audio.muted, size: 24 })
      stepper(by => 'volume|' + by * 0.1, Math.round(g.audio.volume * 100) + '%', third(2, y(3)), g.audio.volume <= 0, g.audio.volume >= 1)
      button('pause', this.#room.groupPaused(g.id) ? 'Resume' : 'Pause', third(0, y(4)), { active: this.#room.groupPaused(g.id), align: 'center' })
      button('next', 'Next on all', third(1, y(4)), { align: 'center' })
      button('reshuffle', 'Reshuffle', third(2, y(4)), { align: 'center' })
      button('group-rename', 'Rename…', half(0, y(5)))
      const asking = this.#confirm?.id === 'group-remove' && this.#now() < this.#confirm.until
      button('group-remove', asking ? 'Press again to remove' : 'Remove group', half(1, y(5)), { disabled: !canRemoveGroup(g), active: asking })
    },
    map: ({ v, button, top }) => {
      const c = this.#room.config, own = new Set(c.groups.filter(isOwnGroup).map(g => g.id))
      top('Pick a screen', 'Press one here, or point at any screen and pull the trigger')
      v.map = galleryMap(this.#room.poses).map(r => ({ ...r, active: r.screen === this.#screen, own: own.has(ownGroupId(r.screen)) }))
      button('open|groups', 'Folders and groups ▸', half(0, y(5)))
      button('screen-step|1', 'First screen ▸', half(1, y(5)), { disabled: !v.map.length })
      if (this.#screen) v.buttons.at(-1)!.label = 'Next screen ▸'
    },
    screen: ({ button, text, stepper, top }) => {
      const id = this.#target?.id
      if (!id) return
      const room = this.#room, c = room.config, g = this.#group(), own = !!ownGroup(c, id), program = this.#program()
      const shows = { picture: 'a picture', video: 'a video', waiting: 'nothing yet', pattern: 'the test pattern', off: 'nothing, it is off' }[room.showing(id)]
      top(screenLabel(id), room.inside ? 'Showing ' + shows + (own ? ' · its own program' : g ? ' · follows ' + g.name : ' · in no group') : own ? 'Its own program' : g ? 'Follows ' + g.name : 'In no group', 580)
      button('screen-step|-1', '◀', { x: 592, y: 157, width: 68, height: 42 }, { align: 'center' })
      button('screen-step|1', '▶', { x: 668, y: 157, width: 68, height: 42 }, { align: 'center' })
      const kept = own && program.kind === 'fixed'
      this.#programRows(program, button, text, stepper, { kept, canKeep: kept || room.showing(id) === 'picture' || room.showing(id) === 'video' })
      const muted = g?.audio.muted ?? true
      button('next', 'Next', third(0, y(3)), { align: 'center', disabled: program.kind !== 'slideshow' && program.kind !== 'videos' })
      button('sound', own && !muted ? 'Sound: on' : !own && !muted ? 'Sound: with group' : 'Sound: off', third(1, y(3)), { active: !muted, disabled: !g, size: 22 })
      stepper(by => 'volume|' + by * 0.1, Math.round((g?.audio.volume ?? 0) * 100) + '%', third(2, y(3)), (g?.audio.volume ?? 0) <= 0, (g?.audio.volume ?? 1) >= 1, !g)
      button('open|assign', 'Put in a group ▸', half(0, y(4)))
      button('follow', own ? 'Follow its group' : 'Following its group', half(1, y(4)), { disabled: !own })
      const scale = screenScale(c, id), aspect = screenAspect(c, id)
      stepper(by => 'scale|' + by * 0.1, 'Size: ' + Math.round(scale * 100) + '%', half(0, y(5)), scale <= 0.4, scale >= 1.6)
      button('aspect', 'Shape: ' + (aspect ?? 'like the others'), half(1, y(5)))
    },
    assign: ({ button, top, pager, pageOf }) => {
      const c = this.#room.config, id = this.#target?.id
      if (!id) return
      top(screenLabel(id), 'Which group should it follow?')
      const shared = c.groups.filter(g => !isOwnGroup(g)), now = groupOf(c, id)?.id
      pager(shared.length, PER_PAGE.assign, 5)
      pageOf(shared, PER_PAGE.assign).forEach((g, i) => button('assign|' + g.id, g.name, full(y(i)), { detail: groupSize(c, g.id) + (groupSize(c, g.id) === 1 ? ' screen' : ' screens') + ' · ' + programLabel(g.program), active: g.id === now, size: 24 }))
      button('assign-new', 'New group with this screen', full(y(4)), { align: 'center' })
    },
    folders: ({ button, text, top, pager, pageOf }) => {
      const p = this.#program(), chosen = programFolders(p).length, library = this.#libraries[this.#library]
      top('Folders for ' + this.#targetName(), (this.#kind === 'slideshow' ? 'Slideshow' : 'Random videos') + ' · ' + chosen + ' of 8 chosen', 566)
      button('open|chosen', 'Chosen: ' + chosen + ' ▸', { x: 582, y: 157, width: 154, height: 42 }, { disabled: !chosen, align: 'center', size: 21 })
      if (!this.#media.available) { text('Join a private room to choose from your folders.', 32, 246, 704, 24); return }
      if (this.#folderState === 'failed') { text('Your folders did not load.', 32, 246, 704, 24); button('retry', 'Try again', half(0, y(1))); return }
      if (this.#folderState !== 'ready') { text('Loading your folders…', 32, 246, 704, 24, { tone: 'quiet' }); return }
      if (!library) { text('No libraries on this account can be opened here.', 32, 246, 704, 24); return }
      button('library|-1', '◀', { x: 32, y: y(0), width: 60, height: 44 }, { disabled: this.#libraries.length < 2, align: 'center' })
      text([library.label, ...this.#trail.map(f => f.name)].slice(-2).join(' / '), 104, y(0) + 30, 560, 23, { bold: true })
      button('library|1', '▶', { x: 676, y: y(0), width: 60, height: 44 }, { disabled: this.#libraries.length < 2, align: 'center' })
      // The open folder itself comes first, so it can be added from inside.
      const here = this.#trail.at(-1)
      const rows = [...(here ? [{ id: here.id, name: 'All of ' + here.name, here: true }] : []), ...this.#folders.map(f => ({ ...f, here: false }))]
      pager(rows.length, PER_PAGE.folders, 5, i => ({ x: 176 + i * 144, y: y(5), width: 132, height: 44 }))
      pageOf(rows, PER_PAGE.folders).forEach((f, i) => {
        const added = hasFolder(p, { libraryId: library.id, folderId: f.id })
        button(f.here ? 'toggle|' + f.id : 'into|' + f.id, f.name + (f.here ? '' : ' ▸'), { x: 32, y: y(1 + i), width: 556, height: 44 }, { size: 24 })
        button('toggle|' + f.id, added ? '✓ Added' : 'Add', { x: 600, y: y(1 + i), width: 136, height: 44 }, { active: added, align: 'center', size: 24, disabled: !added && chosen >= 8 })
      })
      if (!rows.length) text('No folders in this library.', 32, y(1) + 30, 704, 23, { tone: 'quiet' })
      button('up', '⬆ Up', { x: 32, y: y(5), width: 132, height: 44 }, { disabled: !this.#trail.length, align: 'center' })
      button('recursive', this.#recursive ? 'Subfolders: included' : 'Subfolders: left out', { x: 464, y: y(5), width: 272, height: 44 }, { active: this.#recursive, size: 22 })
    },
    chosen: ({ button, text, top, pager, pageOf }) => {
      const list = programFolders(this.#program())
      top('Chosen for ' + this.#targetName(), 'Without any folder the test pattern shows')
      if (!list.length) text('No folders chosen.', 32, 246, 704, 24, { tone: 'quiet' })
      pager(list.length, PER_PAGE.chosen, 5)
      pageOf(list, PER_PAGE.chosen).forEach((f, i) => {
        text((this.#media.folderName(f) ?? 'Folder in ' + f.libraryId) + (f.recursive ? '' : ' (no subfolders)'), 44, y(i) + 30, 540, 23)
        button('unchoose|' + list.indexOf(f), 'Remove', { x: 600, y: y(i), width: 136, height: 44 }, { align: 'center', size: 23 })
      })
    },
    playback: ({ button, text, stepper, top }) => {
      const room = this.#room, c = room.config, heard = c.groups.filter(g => !g.audio.muted)
      top('Playback and sound', heard.length ? 'Heard: ' + heard.map(g => g.name).join(', ') : 'Every screen is muted')
      button('all-pause', room.allPaused() ? 'Resume all' : 'Pause all', third(0, y(0)), { active: room.allPaused(), align: 'center' })
      button('all-next', 'Next on all', third(1, y(0)), { align: 'center' })
      button('all-reshuffle', 'Reshuffle all', third(2, y(0)), { align: 'center', size: 23 })
      const shows = c.groups.flatMap(g => g.program.kind === 'slideshow' ? [g.program] : [])
      const range = (which: 'minSeconds' | 'maxSeconds') => { const all = shows.map(s => s[which]), low = Math.min(...all), high = Math.max(...all); return !all.length ? '' : low === high ? secondsLabel(low) : secondsLabel(low) + ' to ' + secondsLabel(high) }
      text(shows.length ? 'Every slideshow changes a picture after' : 'No slideshows yet: timing appears here once there is one', 32, y(1) + 32, 704, 21, { tone: 'quiet' })
      if (shows.length) {
        stepper(by => 'all-time|minSeconds:' + by, 'Shortest: ' + range('minSeconds'), full(y(2)))
        stepper(by => 'all-time|maxSeconds:' + by, 'Longest: ' + range('maxSeconds'), full(y(3)))
      }
      button('all-mute', 'Mute everything', half(0, y(4)), { disabled: !heard.length })
      button('focus', c.audio.focus ? 'One group heard at a time' : 'Groups may play together', half(1, y(4)), { active: c.audio.focus, size: 22 })
      button('open|groups', 'Sound and timing by group ▸', full(y(5)))
    },
    performance: ({ button, text, stepper, top }) => {
      const room = this.#room, c = room.config, d = room.diagnostics
      top('Performance', room.inside ? 'Measured now, in this gallery' : 'Measured while you are in the gallery')
      const facts: [string, string][] = [
        ['Frame rate', room.inside ? d.fps + ' a second' : '–'], ['Videos playing', d.videosLive + ' of ' + d.videosRequested + ' wanted'],
        ['Screens placed', d.placed + ' of ' + d.screens], ['Waiting for a player', String(d.videosSuspended)],
        ['Picture memory', 'about ' + d.textureMB + ' MB'], ['Pictures loading', String(d.imagesLoading)],
      ]
      facts.forEach(([name, value], i) => { const x = i % 2 ? 392 : 32, at = 226 + Math.floor(i / 2) * 50; text(name, x, at, 344, 17, { tone: 'quiet' }); text(value, x, at + 25, 344, 24, { bold: true }) })
      text(d.note, 32, 376, 704, 19, { tone: 'quiet' })
      ;(Object.keys(PERFORMANCE_PROFILES) as PerformanceProfile[]).forEach((p, i) => button('profile|' + p, PERFORMANCE_PROFILES[p].label + ': ' + PERFORMANCE_PROFILES[p].maxVideos + ' videos', half(i, y(4) - 10), { active: c.performance.profile === p, align: 'center' }))
      stepper(by => 'videos|' + by, 'Videos at once: ' + c.performance.maxVideos + (c.performance.maxVideos >= MAX_GALLERY_VIDEOS ? ' (most)' : ''), full(y(5)), c.performance.maxVideos <= 0, c.performance.maxVideos >= MAX_GALLERY_VIDEOS)
    },
    saved: ({ button, text, top, pager, pageOf }) => {
      const room = this.#room, { list, state, hidden } = room.saved, setup = room.setup, picked = this.#pickedSetup(), off = !this.#media.available || this.#busy
      top('Saved setups', hidden ? 'Some are hidden: they use something you cannot open now' : setup ? 'Open now: ' + setup.name + (setup.changed ? ' · changed since you saved it' : '') : 'This wall has no name yet')
      if (!this.#media.available) text('Join a private room to save and open setups.', 32, 236, 704, 23)
      else if (!list.length) text(state === 'loading' ? 'Loading your setups…' : state === 'unavailable' ? 'Your setups did not load.' : 'Nothing saved yet. Name this wall to keep it.', 32, 236, 704, 23, { tone: 'quiet' })
      pageOf(list, PER_PAGE.saved).forEach((g, i) => button('pick|' + g.id, g.name, full(y(i) - 2, 42), { active: g.id === picked?.id, detail: g.id === setup?.id ? setup.changed ? 'open · changed' : 'open' : '', size: 24 }))
      const asking = this.#confirm?.id === 'delete' && this.#now() < this.#confirm.until
      pager(list.length, PER_PAGE.saved, 4, i => ({ x: 32 + i * 84, y: y(4), width: i ? 92 : 76, height: 44 }))
      button('load', 'Open', { x: 220, y: y(4), width: 120, height: 44 }, { disabled: off || !picked, align: 'center' })
      button('rename', 'Rename…', { x: 352, y: y(4), width: 150, height: 44 }, { disabled: off || !picked, align: 'center', size: 24 })
      button('delete', asking ? 'Press again to delete' : 'Delete', { x: 514, y: y(4), width: 222, height: 44 }, { disabled: off || !picked, active: asking, align: 'center', size: asking ? 20 : 24 })
      button('save', setup ? 'Save ' + setup.name : 'Save', { x: 32, y: y(5), width: 308, height: 44 }, { disabled: off || !setup || !setup.changed, size: 24 })
      button('save-new', 'Save as new…', { x: 352, y: y(5), width: 190, height: 44 }, { disabled: off || state !== 'ready', align: 'center', size: 24 })
      if (state === 'unavailable' && this.#media.available) button('reload', 'Try again', { x: 554, y: y(5), width: 182, height: 44 }, { align: 'center', size: 24 })
      else button('undo', 'Undo open', { x: 554, y: y(5), width: 182, height: 44 }, { disabled: !room.canUndoLoad, align: 'center', size: 24 })
    },
    name: ({ button, text, top }) => {
      top(this.#naming.kind === 'save' ? 'Name this setup' : this.#naming.kind === 'setup' ? 'Rename the setup' : 'Rename the group', 'Point and pull the trigger on each letter')
      button('key|clear', this.#draft ? this.#draft + (this.#suggested ? '' : '▏') : 'Type a name', { x: 32, y: 204, width: 704, height: 40 }, { size: 26, detail: this.#draft ? '✕' : '' })
      MEDIA_SEARCH_ROWS.forEach((row, line) => Array.from(row).forEach((char, x) => button('key|key-' + char, char, { x: 32 + 71 * x, y: 250 + 50 * line, width: 65, height: 45 }, { align: 'center', size: 28 })))
      button('key|space', 'Space', { x: 32, y: 454, width: 200, height: 46 }, { align: 'center' })
      button('key|backspace', 'Backspace', { x: 244, y: 454, width: 200, height: 46 }, { align: 'center' })
      button('key|submit', this.#confirm?.id === 'key|submit' && this.#now() < this.#confirm.until ? 'Press again to replace' : this.#naming.kind === 'save' ? 'Save' : 'Rename', { x: 456, y: 454, width: 280, height: 46 }, { active: true, disabled: !this.#draft.trim(), align: 'center', size: 24 })
    },
  }
  /** The first three rows, the same for a group and for one screen: what plays, from where, and how fast. */
  #programRows(program: GalleryProgram, button: Draw['button'], text: Draw['text'], stepper: Draw['stepper'], one?: { kept: boolean; canKeep: boolean }) {
    const kinds: [GalleryProgram['kind'], string][] = [['slideshow', 'Slideshow'], ['videos', 'Random videos'], ['pattern', 'Test pattern'], ['off', 'Off']]
    kinds.forEach(([kind, label], i) => button('kind|' + kind, label, quarter(i, y(0)), { active: program.kind === kind, align: 'center', size: 21 }))
    const folders = programFolders(program), first = folders[0] && this.#media.folderName(folders[0])
    const label = !folders.length ? 'Folders ▸' : 'Folders: ' + (first ?? folders.length + ' chosen') + (first && folders.length > 1 ? ' +' + (folders.length - 1) : '') + ' ▸'
    button('folders', label, one ? half(0, y(1)) : full(y(1)), { size: 23 })
    if (one) button('keep', one.kept ? 'Kept · press to let go' : 'Keep this one', half(1, y(1)), { active: one.kept, disabled: !one.canKeep, size: 23 })
    if (program.kind === 'slideshow') {
      stepper(by => 'time|minSeconds:' + by, 'Shortest: ' + secondsLabel(program.minSeconds), half(0, y(2)), program.minSeconds <= 3, program.minSeconds >= 600)
      stepper(by => 'time|maxSeconds:' + by, 'Longest: ' + secondsLabel(program.maxSeconds), half(1, y(2)), program.maxSeconds <= 3, program.maxSeconds >= 600)
    } else text(program.kind === 'videos' ? 'The next video starts when one ends' : program.kind === 'fixed' ? 'Stays on the one you kept' : 'Choose a slideshow or videos, then folders', 32, y(2) + 30, 704, 21, { tone: 'quiet' })
  }
}
type Draw = {
  v: GalleryTabletView
  button(id: string, label: string, rect: Rect, more?: Partial<TabletButtonView>): void
  text(words: string, x: number, at: number, width: number, size?: number, more?: Partial<TabletTextView>): void
  stepper(id: (by: 1 | -1) => string, label: string, rect: Rect, low?: boolean, high?: boolean, off?: boolean): void
  top(title: string, under: string, right?: number): void
  pager(count: number, per: number, row: number, col?: (i: number) => Rect): void
  pageOf<T>(rows: readonly T[], per: number): T[]
}
