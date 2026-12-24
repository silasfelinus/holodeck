// The gallery tablet (t-032, owner roadmap Phase 4): the Infinite Gallery on
// the hand-held tablet, kept to four pages (owner direction 2026-12-21). Home,
// what plays, folders and saved setups. Fine tuning (spacing, curves, counts by
// size, custom groups, shapes, volume, the video budget, renaming) is in the
// desktop panel. Pure state and layout: each page is a list of words and
// buttons, so what is drawn and what a press hits are the same list.
// creatorTablet.ts draws it and passes presses in; galleryRoom.ts does the work.
import { ENVIRONMENT_LABELS, GALLERY_ENVIRONMENTS, GALLERY_LAYOUTS, LAYOUT_LABELS, floorShown, galleryScreens, setGroupAudio, withFloor, withLayout } from '../../../packages/gallery-core/screens.ts'
import type { GalleryConfig, GalleryEnvironment, GalleryGroup, GalleryLayout, GalleryProgram } from '../../../packages/gallery-core/screens.ts'
import type { GalleryFolder } from '../../../packages/gallery-core/catalog.ts'
import { speedSummary, speedTitle, suggestedSettings } from '../../../packages/gallery-core/speedTest.ts'
import type { SpeedResult, SpeedStep } from '../../../packages/gallery-core/speedTest.ts'
import type { PerformanceSettings } from '../../../packages/gallery-core/screens.ts'
import {
  MAX_PROGRAM_FOLDERS, adjustScreen, followGroup, hasFolder, isOwnGroup, ownGroup, paceLabel, programFolders, programLabel, screenLabel, screenScale, sharedGroupOf, stepPace,
  toggleFolder, withFolders, withOwnProgram, withProgram,
} from '../../../packages/gallery-core/editing.ts'
import { FLEET_PRESETS, fleetPreset } from './galleryBoardLayout.ts'

export type Rect = { x: number; y: number; width: number; height: number }
export type TabletButtonView = Rect & { id: string; label: string; active?: boolean; disabled?: boolean; align?: 'left' | 'center'; size?: number }
export type TabletTextView = { x: number; y: number; width: number; text: string; size: number; bold?: boolean; tone?: 'plain' | 'quiet' | 'notice' }
export type GalleryTabletView = { page: GalleryTabletPage; buttons: TabletButtonView[]; texts: TabletTextView[] }
export type GalleryTabletPage = 'home' | 'screen' | 'folders' | 'saved'

/** What the tablet needs of the gallery; galleryRoom.ts is one. */
export type GalleryTabletRoom = {
  readonly config: GalleryConfig
  readonly inside: boolean
  readonly dreaming: boolean
  readonly inMuseum: boolean
  /** The museum's floor and room, in words; empty elsewhere. */
  readonly whereabouts: string
  /** The museum floor that nextFloor leads to, from 1. */
  readonly floorAbove: number
  nextRoom(): void; nextFloor(): void
  readonly saved: { list: { id: string; name: string }[]; index: number; state: string; hidden: boolean }
  readonly setup: { id: string; name: string; changed: boolean } | null
  readonly canUndoLoad: boolean
  /** The speed test: one press on Home starts it, and Home shows how it goes and what came of it. */
  readonly speed: {
    readonly running: boolean
    readonly view: { state: 'idle' | 'preparing' | 'running'; step: SpeedStep | null; at: number; of: number; before: number | null; target: number; result: SpeedResult | null }
    start(): Promise<void>; stop(): void; close(): void
  }
  useSettings(performance: PerformanceSettings): void
  setConfig(config: GalleryConfig): void
  setFleet(index: number): void
  pauseAll(): void; allPaused(): boolean; nextAll(): void
  nextGroup(id: string): void; nextScreen(id: string): void; keepScreen(id: string): void
  showing(id: string): 'picture' | 'video' | 'waiting' | 'pattern' | 'off'
  refreshSaved(): Promise<void>; loadSaved(id: string): void; undoLoad(): void
  saveSetup(): Promise<void>; saveAs(name: string): Promise<void>; deleteSaved(id: string): Promise<void>
}
export type GalleryTabletMedia = {
  readonly available: boolean
  libraries(): Promise<{ id: string; label: string }[]>
  folders(libraryId: string, parentId: string): Promise<{ id: string; name: string }[]>
  /** The folder's name if it is known by now; asking starts the look-up. */
  folderName(folder: GalleryFolder): string | undefined
}
/** What is being programmed: the screen pointed at, the screens of its size, or all of them. */
type Scope = 'one' | 'group' | 'every'

/** The layouts side by side with the floor switch: four to a row. */
const SHORT_LAYOUTS: Record<GalleryLayout, string> = { ...LAYOUT_LABELS, 'floating-dreamscape': 'Dreamscape' }

const TALL = 56
/** Six rows under the title. */
const y = (row: number) => 102 + row * 67
/** Home has a row more than the other pages, so its rows are a little shorter and stand closer. */
const home = (row: number) => 80 + row * 61.5
const HOME_TALL = 54
const half = (i: number, at: number): Rect => ({ x: 32 + i * 360, y: at, width: 344, height: TALL })
const third = (i: number, at: number): Rect => ({ x: 32 + i * 240, y: at, width: 224, height: TALL })
const quarter = (i: number, at: number): Rect => ({ x: 32 + i * 180, y: at, width: 164, height: TALL })
const full = (at: number): Rect => ({ x: 32, y: at, width: 704, height: TALL })
const ROWS = 4
/** The title stops here: the way out to the rest of the tablet is to its right. */
const TITLE_END = 520
const inside = (r: Rect, px: number, py: number) => px >= r.x && px < r.x + r.width && py >= r.y && py < r.y + r.height

export class GalleryTablet {
  onChange: () => void = () => {}
  #room: GalleryTabletRoom
  #media: GalleryTabletMedia
  #travel: { go(): void; leave(): void }
  #now: () => number
  #page: GalleryTabletPage = 'home'
  /** The screen pointed at, if that is how the page was opened. */
  #screen: string | null = null
  #scope: Scope = 'every'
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
  #kind: 'slideshow' | 'videos' = 'slideshow'
  /** The folders a program had before it was switched off. */
  #remembered = new Map<string, GalleryFolder[]>()

  constructor(room: GalleryTabletRoom, media: GalleryTabletMedia, travel: { go(): void; leave(): void }, now: () => number = () => performance.now()) {
    this.#room = room; this.#media = media; this.#travel = travel; this.#now = now
  }
  get page() { return this.#page }
  /** The screen whose controls are open, for its lit frame. */
  get screen(): string | null { return this.#page === 'screen' || this.#page === 'folders' ? this.#screen : null }

  open(page: GalleryTabletPage = 'home') {
    this.#page = page; this.#list = 0; this.#confirm = null
    if (page === 'saved' && this.#room.saved.state !== 'loading') void this.#room.refreshSaved().catch(() => {}).then(() => this.onChange())
    this.onChange()
  }
  openScreen(id: string) { this.#screen = id; this.#scope = 'one'; this.open('screen') }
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
  /** The shared groups being programmed; none when it is one screen. */
  #groups(scope = this.#scope): GalleryGroup[] {
    const shared = this.#room.config.groups.filter(g => !isOwnGroup(g))
    if (scope === 'every') return shared
    const g = scope === 'group' && this.#screen ? sharedGroupOf(this.#room.config, this.#screen) : undefined
    return g ? [g] : []
  }
  /** What plays there now, or null when it is not the same everywhere. */
  #program(scope = this.#scope): GalleryProgram | null {
    const c = this.#room.config
    if (scope === 'one') return (this.#screen && (ownGroup(c, this.#screen) ?? sharedGroupOf(c, this.#screen))?.program) || { kind: 'pattern' }
    const programs = this.#groups(scope).map(g => g.program), first = programs[0] ?? { kind: 'pattern' as const }
    return programs.every(p => JSON.stringify(p) === JSON.stringify(first)) ? first : null
  }
  #setProgram(program: GalleryProgram) {
    const c = this.#room.config
    if (this.#scope === 'one') { if (this.#screen) this.#room.setConfig(withOwnProgram(c, this.#screen, { program })) }
    else this.#room.setConfig(this.#groups().reduce((next, g) => withProgram(next, g.id, program), c))
  }
  /** Screens there that were set on their own, so a change to the rest leaves them alone. */
  #apart(): string[] {
    if (this.#scope === 'one') return []
    const c = this.#room.config, ids = new Set(this.#groups().map(g => g.id))
    return galleryScreens(c).filter(s => ownGroup(c, s.id) && ids.has(sharedGroupOf(c, s.id)?.id ?? '')).map(s => s.id)
  }
  #key() { return this.#scope === 'one' ? 'one:' + this.#screen : this.#scope === 'every' ? 'every' : 'group:' + this.#groups()[0]?.id }
  #name() { return this.#scope === 'every' ? 'every screen' : this.#scope === 'one' && this.#screen ? screenLabel(this.#screen) : this.#groups()[0]?.name ?? 'these screens' }
  #choose(kind: GalleryProgram['kind']) {
    const now = this.#program() ?? { kind: 'pattern' as const }, folders = programFolders(now)
    if (folders.length) this.#remembered.set(this.#key(), [...folders])
    if (kind === 'off') { this.#setProgram({ kind }); return }
    if (kind !== 'slideshow' && kind !== 'videos') return
    this.#kind = kind
    const use = folders.length ? folders : this.#remembered.get(this.#key()) ?? []
    if (use.length) { this.#setProgram(withFolders(now, use, kind)); return }
    this.#say(this.#media.available ? 'Add a folder for the ' + (kind === 'slideshow' ? 'slideshow' : 'videos') : 'Join a private room to choose folders')
    this.#openFolders()
  }
  /** What a program is, in words with its first folder's name. */
  #words(program: GalleryProgram | null) {
    if (!program) return 'different by size'
    if (program.kind === 'pattern') return 'nothing chosen yet'
    const folders = programFolders(program)
    if (!folders.length) return programLabel(program).toLowerCase()
    return (program.kind === 'videos' ? 'videos, ' : 'slideshow, ') + this.#folderWords(folders)
  }
  #folderWords(folders: readonly GalleryFolder[]) {
    const first = folders[0] && this.#media.folderName(folders[0])
    return !folders.length ? 'none yet' : first ? first + (folders.length > 1 ? ' +' + (folders.length - 1) : '') : folders.length + (folders.length === 1 ? ' folder' : ' folders')
  }

  // ----- folder browser -----
  #openFolders() {
    const p = this.#program()
    if (p?.kind === 'slideshow' || p?.kind === 'videos') this.#kind = p.kind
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

  // ----- presses -----
  /** Press the tablet at a texture point. True when something was there. */
  press(px: number, py: number): boolean {
    const button = this.view().buttons.find(b => inside(b, px, py))
    if (button && !button.disabled) this.activate(button.id)
    return !!button
  }
  activate(id: string) {
    const confirming = this.#confirm
    this.#confirm = null; this.#message = ''
    try { this.#do(id, !!confirming && confirming.id === id && this.#now() < confirming.until) }
    catch (error) { this.#say((error as Error).message) }
    this.onChange()
  }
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
    switch (what) {
      case 'back': this.#page = this.#page === 'folders' ? 'screen' : 'home'; this.#list = 0; return
      case 'page': this.#list = Math.max(0, this.#list + Number(arg)); return
      // Home.
      case 'layout': room.setConfig(withLayout(config, arg as GalleryLayout)); return
      case 'floor': room.setConfig(withFloor(config, !floorShown(config))); return
      case 'around': room.setConfig({ ...config, environment: arg as GalleryEnvironment }); return
      case 'fleet': room.setFleet(Number(arg)); return
      case 'every': this.#screen = null; this.#scope = 'every'; this.open('screen'); return
      case 'all-pause': room.pauseAll(); return
      case 'all-next': room.nextAll(); return
      case 'all-sound': {
        if (config.groups.some(g => !g.audio.muted)) { room.setConfig({ ...config, groups: config.groups.map(g => ({ ...g, audio: { ...g.audio, muted: true } })) }); return }
        // Only videos have sound, and the biggest screens are listed first.
        const loud = config.groups.find(g => g.program.kind === 'videos' || (g.program.kind === 'fixed' && g.program.item.kind === 'video'))
        if (loud) room.setConfig(setGroupAudio(config, loud.id, { muted: false }))
        else this.#say('Nothing with sound is playing yet: choose videos first')
        return
      }
      case 'saved': this.open('saved'); return
      case 'room': room.nextRoom(); return
      case 'up': room.nextFloor(); return
      case 'speed': if (room.inside) void room.speed.start(); else this.#say('Go to the gallery first'); return
      case 'speed-stop': room.speed.stop(); return
      case 'speed-close': room.speed.close(); return
      case 'speed-use': { const r = room.speed.view.result, s = r && suggestedSettings(r); room.speed.close(); if (s) { room.useSettings(s); this.#say('Up to ' + s.maxVideos + (s.maxVideos === 1 ? ' video' : ' videos') + ' at once from now on') } return }
      case 'travel': room.inside ? this.#travel.leave() : this.#travel.go(); return
      // What plays.
      case 'scope': this.#scope = arg as Scope; return
      case 'kind': this.#choose(arg as GalleryProgram['kind']); return
      case 'folders': this.#openFolders(); return
      case 'pace': { const p = this.#program(); if (p) this.#setProgram(stepPace(p, Number(arg) as 1 | -1)); return }
      case 'next': if (this.#scope === 'one' && this.#screen) room.nextScreen(this.#screen); else for (const g of this.#groups()) room.nextGroup(g.id); return
      case 'keep': {
        if (!this.#screen) return
        // Choosing a slideshow or videos again later starts from the same folders.
        const folders = programFolders(this.#program() ?? { kind: 'pattern' })
        if (folders.length) this.#remembered.set(this.#key(), [...folders])
        room.keepScreen(this.#screen)
        return
      }
      case 'sound': {
        const muted = !this.#heard()
        if (this.#scope === 'one' && this.#screen) room.setConfig(withOwnProgram(config, this.#screen, { audio: { muted: !muted } }))
        else for (const g of this.#groups()) room.setConfig(setGroupAudio(room.config, g.id, { muted: !muted }))
        return
      }
      case 'size': if (this.#screen) room.setConfig(adjustScreen(config, this.#screen, { scale: screenScale(config, this.#screen) + Number(arg) })); return
      case 'follow': if (this.#screen) room.setConfig(followGroup(config, this.#screen)); return
      case 'include': room.setConfig(this.#apart().reduce(followGroup, config)); return
      // Folder browser.
      case 'library': this.#library = (this.#library + Number(arg) + this.#libraries.length) % this.#libraries.length; this.#trail = []; void this.#browse(); return
      case 'into': { const f = this.#folders.find(x => x.id === arg); if (f) { this.#trail.push(f); void this.#browse() } return }
      case 'up': if (this.#trail.length) { this.#trail.pop(); void this.#browse() } return
      case 'retry': this.#libraries = []; this.#trail = []; void this.#browse(); return
      case 'toggle': {
        const library = this.#libraries[this.#library]
        if (library) this.#setProgram(toggleFolder(this.#program() ?? { kind: 'pattern' }, { libraryId: library.id, folderId: arg, recursive: true }, this.#kind))
        return
      }
      case 'clear': this.#remembered.delete(this.#key()); this.#setProgram({ kind: 'pattern' }); return
      // Saved setups.
      case 'load': { const g = room.saved.list.find(x => x.id === arg); if (g) { room.loadSaved(g.id); this.#say(g.name + ' opened') } return }
      case 'undo': room.undoLoad(); this.#say('Back to the wall you had'); return
      case 'save': if (room.setup) void this.#save(room.saveSetup(), room.setup.name + ' saved'); return
      case 'save-new': { const name = this.#suggestion(); void this.#save(room.saveAs(name), 'Saved as ' + name); return }
      case 'delete': {
        const g = room.saved.list.find(x => x.id === arg)
        if (!g) return
        if (!sure) { this.#confirm = { id, until: this.#now() + 5000 }; return }
        void this.#save(room.deleteSaved(g.id), g.name + ' deleted')
        return
      }
      case 'reload': this.open('saved'); return
    }
  }
  #heard() {
    const c = this.#room.config
    if (this.#scope === 'one') return !!this.#screen && (ownGroup(c, this.#screen) ?? sharedGroupOf(c, this.#screen))?.audio.muted === false
    return this.#groups().some(g => !g.audio.muted)
  }
  /** A new setup names itself after what it shows, or its layout. */
  #suggestion() {
    const { config, saved } = this.#room
    const folder = config.groups.filter(g => !isOwnGroup(g)).flatMap(g => programFolders(g.program)).map(f => this.#media.folderName(f)).find(Boolean)
    const base = (folder ?? LAYOUT_LABELS[config.layout]).slice(0, 60).trim(), taken = new Set(saved.list.map(g => g.name.toLowerCase()))
    let name = base
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = base + ' ' + n
    return name
  }

  // ----- pages -----
  /** What the tablet shows now. */
  view(): GalleryTabletView {
    // Something else may have changed the wall: never show controls for a screen that is gone.
    if (this.#screen && !galleryScreens(this.#room.config).some(s => s.id === this.#screen)) {
      this.#screen = null; this.#scope = 'every'
      if (this.#page !== 'saved') this.#page = 'home'
    }
    const v: GalleryTabletView = { page: this.#page, buttons: [], texts: [] }
    // While the speed test runs, and until its result has been read, Home is given over to it.
    const testing = this.#room.speed.running || !!this.#room.speed.view.result
    if (testing) v.page = this.#page = 'home'
    ;(testing ? this.#speedTest : this.#pages[this.#page])({
      button: (id, label, rect, more = {}) => { v.buttons.push({ id, label, align: 'center', ...rect, ...more }) },
      text: (words, x, at, width, size = 24, more = {}) => { v.texts.push({ x, y: at, width, text: words, size, ...more }) },
    })
    return v
  }
  /** Changes whenever the drawn page would: the tablet redraws only then. */
  signature() { return JSON.stringify(this.view()) }

  #top({ button, text }: Draw, title: string, under: string) {
    const home = this.#page === 'home', x = home ? 32 : 178
    if (!home) button('back', '◀ Back', { x: 32, y: 18, width: 130, height: 54 })
    text(title, x, 44, TITLE_END - x, 28, { bold: true })
    text(this.#notice || under, x, 68, TITLE_END - x, 18, { tone: this.#notice ? 'notice' : 'quiet' })
  }
  /** Less, the value, more. */
  #stepper({ button, text }: Draw, id: string, by: number, label: string, rect: Rect, low: boolean, high: boolean) {
    button(id + '|' + -by, '−', { ...rect, width: 64 }, { disabled: low, size: 34 })
    text(label, rect.x + 78, rect.y + 36, rect.width - 156, 24, { bold: true })
    button(id + '|' + by, '+', { ...rect, x: rect.x + rect.width - 64, width: 64 }, { disabled: high, size: 34 })
  }
  /** Turning a long list over, only when there is more than one page of it. */
  #pager({ button }: Draw, count: number, left: Rect, right: Rect) {
    const pages = Math.max(1, Math.ceil(count / ROWS))
    this.#list = Math.min(this.#list, pages - 1)
    if (pages < 2) return
    button('page|-1', '◀', left, { disabled: this.#list < 1 })
    button('page|1', this.#list + 1 + '/' + pages + ' ▶', right, { disabled: this.#list >= pages - 1 })
  }

  #speedTest = ({ button, text }: Draw) => {
    const { speed } = this.#room, { state, step, at, of, before, target, result } = speed.view
    text('Speed test', 32, 44, TITLE_END - 32, 28, { bold: true })
    if (!result) {
      text('Stand or sit where you are. The gallery changes round you.', 32, 68, TITLE_END - 32, 18, { tone: 'quiet' })
      if (state === 'preparing' || !step) text('Making test pictures and videos: about ten seconds…', 32, y(0) + 60, 704, 28)
      else {
        text(step.label, 32, y(0) + 60, 704, 34, { bold: true })
        text(at + ' of ' + of + (before === null ? '' : ' · the last one made ' + Math.round(before) + ' of ' + target + ' frames a second'), 32, y(0) + 106, 704, 26, { tone: 'quiet' })
      }
      text('Three to four minutes. It passes over anything far too slow,', 32, y(2) + 20, 704, 22, { tone: 'quiet' })
      text('and your own wall comes back at the end.', 32, y(2) + 50, 704, 22, { tone: 'quiet' })
      button('speed-stop', 'Stop', full(y(5)), { active: true, size: 30 })
      return
    }
    text(speedTitle(result) + (this.#media.available ? ' · kept, so you can copy it at the desk' : ' · join a room to read it at the desk'), 32, 68, TITLE_END - 32, 18, { tone: 'quiet' })
    let line = y(0) + 26
    for (const words of speedSummary(result).lines.flatMap(l => wrap(l, 52))) { text(words, 32, line, 704, 27); line += 36 }
    const s = suggestedSettings(result)
    if (s) button('speed-use', 'Use what it held: up to ' + s.maxVideos + (s.maxVideos === 1 ? ' video' : ' videos') + ' at once' + (s.pictures !== result.performance.pictures ? ', lighter pictures' : ''), full(y(4)), { active: true })
    button('speed', 'Run it again', half(0, y(5)))
    button('speed-close', 'Done', half(1, y(5)), { active: !s })
  }

  #pages: Record<GalleryTabletPage, (d: Draw) => void> = {
    home: d => {
      const button: Draw['button'] = (id, label, rect, more) => d.button(id, label, { ...rect, height: HOME_TALL }, more)
      const room = this.#room, c = room.config, setup = room.setup, fleet = fleetPreset(c)
      this.#top(d, 'Infinite Gallery', room.inside && room.whereabouts || (setup ? setup.name + (setup.changed ? ' · changed since you saved it' : '') : 'Point at any screen to change just that one'))
      GALLERY_LAYOUTS.forEach((l, i) => button('layout|' + l, SHORT_LAYOUTS[l], third(i, home(0)), { active: c.layout === l, size: 23 }))
      GALLERY_ENVIRONMENTS.forEach((e, i) => button('around|' + e, ENVIRONMENT_LABELS[e], quarter(i % 4, home(1 + Math.floor(i / 4))), { active: c.environment === e, disabled: e === 'void' && room.dreaming, size: 20 }))
      button('floor', floorShown(c) ? 'Floor: on' : 'Floor: off', quarter(3, home(2)), { active: floorShown(c), size: 20 })
      FLEET_PRESETS.forEach((p, i) => button('fleet|' + i, p.label + ' screens', quarter(i, home(3)), { active: i === fleet, size: 21 }))
      button('every', 'What plays: ' + this.#words(this.#program('every')) + ' ▸', full(home(4)), { align: 'left' })
      const heard = c.groups.find(g => !g.audio.muted)
      button('all-pause', room.allPaused() ? 'Resume' : 'Pause', quarter(0, home(5)), { active: room.allPaused(), size: 23 })
      button('all-next', 'Next', quarter(1, home(5)), { size: 23 })
      button('all-sound', heard ? 'Sound: ' + heard.name : 'Sound: off', quarter(2, home(5)), { active: !!heard, size: 21 })
      button('speed', 'Speed test ▸', quarter(3, home(5)), { size: 21, disabled: !room.inside })
      const walking = room.inside && room.inMuseum
      button('saved', 'Saved setups ▸', walking ? quarter(0, home(6)) : half(0, home(6)), walking ? { size: 20 } : {})
      // The museum's rooms and floors for anyone who would rather not walk.
      if (walking) { button('room', 'Next room ▸', quarter(1, home(6)), { size: 21 }); button('up', 'To floor ' + room.floorAbove, quarter(2, home(6)), { size: 21 }) }
      button('travel', room.inside ? 'Back to the hub' : 'Go to the gallery', walking ? quarter(3, home(6)) : half(1, home(6)), { active: true, ...(walking ? { size: 20 } : {}) })
    },
    screen: d => {
      const { button, text } = d, room = this.#room, c = room.config, id = this.#screen, one = this.#scope === 'one', program = this.#program(), kind = program?.kind
      const apart = this.#apart(), own = !!id && !!ownGroup(c, id)
      const under = apart.length ? (apart.length === 1 ? '1 screen keeps its own choice' : apart.length + ' screens keep their own choice')
        : !id ? 'Point at one screen to change just that one'
        : one ? 'Showing ' + { picture: 'a picture', video: 'a video', waiting: 'nothing yet', pattern: 'the test pattern', off: 'nothing, it is off' }[room.showing(id)] + (own ? ' · set on its own' : '')
        : 'Now: ' + this.#words(program)
      const name = this.#name()
      this.#top(d, name[0]!.toUpperCase() + name.slice(1), under)
      let row = 0
      if (id) {
        const shared = sharedGroupOf(c, id), at = y(row++)
        button('scope|one', 'This screen', third(0, at), { active: one })
        button('scope|group', shared?.name ?? 'Its group', third(1, at), { active: this.#scope === 'group', disabled: !shared })
        button('scope|every', 'Every screen', third(2, at), { active: this.#scope === 'every' })
      }
      const kinds: [GalleryProgram['kind'], string][] = [['slideshow', 'Slideshow'], ['videos', 'Videos'], ['off', 'Off']]
      const kindRow = y(row++)
      kinds.forEach(([k, label], i) => button('kind|' + k, label, third(i, kindRow), { active: kind === k }))
      button('folders', 'Folders: ' + (program ? this.#folderWords(programFolders(program)) : 'different by size') + ' ▸', full(y(row++)), { align: 'left' })
      const paceRow = y(row++)
      if (program?.kind === 'slideshow') this.#stepper(d, 'pace', 1, 'A new picture about every ' + paceLabel(program), full(paceRow), stepPace(program, -1) === program, stepPace(program, 1) === program)
      else text(kind === 'videos' ? one ? 'The next video starts when one ends' : 'Up to ' + c.performance.maxVideos + ' play at once; the others wait their turn'
        : kind === 'fixed' ? 'Stays on the one you kept' : kind === 'off' ? 'Dark until you choose something' : 'Choose a slideshow or videos, then folders', 32, paceRow + 36, 704, 22, { tone: 'quiet' })
      const playing = !program || kind === 'slideshow' || kind === 'videos', playRow = y(row++), heard = this.#heard()
      if (one && id) {
        const kept = own && kind === 'fixed', shows = room.showing(id)
        button('next', 'Next', third(0, playRow), { disabled: !playing })
        button('keep', kept ? 'Let it go' : 'Keep this one', third(1, playRow), { active: kept, disabled: !kept && shows !== 'picture' && shows !== 'video' })
        button('sound', heard ? 'Sound: on' : 'Sound: off', third(2, playRow), { active: heard })
        const scale = screenScale(c, id), last = y(row)
        this.#stepper(d, 'size', 0.1, 'Size: ' + Math.round(scale * 100) + '%', half(0, last), scale <= 0.4, scale >= 1.6)
        button('follow', 'Play what the others do', half(1, last), { disabled: !own, size: 23 })
      } else {
        button('next', 'Next', third(0, playRow), { disabled: !playing })
        if (this.#scope === 'group') button('sound', heard ? 'Sound: on' : 'Sound: off', third(1, playRow), { active: heard })
        if (apart.length) button('include', apart.length === 1 ? 'Include the one set on its own' : 'Include the ' + apart.length + ' set on their own', full(y(row)))
      }
    },
    folders: d => {
      const { button, text } = d, p = this.#program() ?? { kind: 'pattern' as const }, chosen = programFolders(p), library = this.#libraries[this.#library]
      this.#top(d, 'Folders', chosen.length ? 'Chosen: ' + chosen.map(f => this.#media.folderName(f) ?? 'a folder in ' + f.libraryId).join(', ') : 'Add folders for ' + this.#name())
      if (!this.#media.available) { text('Join a private room to choose from your folders.', 32, y(0) + 36, 704); return }
      if (this.#folderState === 'failed') { text('Your folders did not load.', 32, y(0) + 36, 704); button('retry', 'Try again', half(0, y(1))); return }
      if (this.#folderState !== 'ready') { text('Loading your folders…', 32, y(0) + 36, 704, 24, { tone: 'quiet' }); return }
      if (!library) { text('No libraries on this account can be opened here.', 32, y(0) + 36, 704); return }
      const here = this.#trail.at(-1), several = !here && this.#libraries.length > 1
      if (here) button('up', '⬆ Up', { ...full(y(0)), width: 132 })
      if (several) {
        button('library|-1', '◀', { ...full(y(0)), width: 64 })
        button('library|1', '▶', { ...full(y(0)), x: 672, width: 64 })
      }
      text([library.label, ...this.#trail.map(f => f.name)].slice(-2).join(' / '), here ? 180 : several ? 112 : 32, y(0) + 37, 540, 26, { bold: true })
      // The open folder itself comes first, so it can be added from inside.
      const rows = [...(here ? [{ id: here.id, name: 'All of ' + here.name, here: true }] : []), ...this.#folders.map(f => ({ ...f, here: false }))]
      this.#pager(d, rows.length, third(0, y(5)), third(1, y(5)))
      rows.slice(this.#list * ROWS, (this.#list + 1) * ROWS).forEach((f, i) => {
        const added = hasFolder(p, { libraryId: library.id, folderId: f.id })
        button(f.here ? 'toggle|' + f.id : 'into|' + f.id, f.name + (f.here ? '' : ' ▸'), { ...full(y(1 + i)), width: 552 }, { align: 'left' })
        button('toggle|' + f.id, added ? '✓ Added' : 'Add', { ...full(y(1 + i)), x: 596, width: 140 }, { active: added, disabled: !added && chosen.length >= MAX_PROGRAM_FOLDERS })
      })
      if (!rows.length) text('No folders in this library.', 32, y(1) + 36, 704, 24, { tone: 'quiet' })
      button('clear', 'Clear all', third(2, y(5)), { disabled: !chosen.length })
    },
    saved: d => {
      const { button, text } = d, room = this.#room, { list, state, hidden } = room.saved, setup = room.setup, off = !this.#media.available || this.#busy
      this.#top(d, 'Saved setups', hidden ? 'Some are hidden: they use something you cannot open now' : 'Press one to open it')
      if (!this.#media.available) text('Join a private room to save and open setups.', 32, y(0) + 36, 704)
      else if (!list.length) text(state === 'loading' ? 'Loading your setups…' : state === 'unavailable' ? 'Your setups did not load.' : 'Nothing saved yet.', 32, y(0) + 36, 704, 24, { tone: 'quiet' })
      this.#pager(d, list.length, quarter(0, y(5)), quarter(1, y(5)))
      list.slice(this.#list * ROWS, (this.#list + 1) * ROWS).forEach((g, i) => {
        const asking = this.#confirm?.id === 'delete|' + g.id && this.#now() < this.#confirm.until, open = g.id === setup?.id
        button('load|' + g.id, g.name + (open && setup.changed ? ' · changed' : ''), { ...full(y(i)), width: 552 }, { align: 'left', active: open, disabled: off })
        button('delete|' + g.id, asking ? 'Sure?' : 'Delete', { ...full(y(i)), x: 596, width: 140 }, { active: asking, disabled: off })
      })
      if (state === 'unavailable' && this.#media.available) button('reload', 'Try again', half(0, y(4)))
      else button('save', setup ? 'Save ' + setup.name : 'Save changes', half(0, y(4)), { disabled: off || !setup?.changed })
      button('save-new', 'Save as new', half(1, y(4)), { disabled: off || state !== 'ready' })
      button('undo', 'Undo open', half(1, y(5)), { disabled: !room.canUndoLoad })
    },
  }
}
/** Whole words, a line's worth at a time. */
function wrap(text: string, letters: number): string[] {
  const lines = ['']
  for (const word of text.split(' ')) { const last = lines.at(-1)!; if (last && last.length + word.length + 1 > letters) lines.push(word); else lines[lines.length - 1] = last ? last + ' ' + word : word }
  return lines
}
type Draw = {
  button(id: string, label: string, rect: Rect, more?: Partial<TabletButtonView>): void
  text(words: string, x: number, at: number, width: number, size?: number, more?: Partial<TabletTextView>): void
}
