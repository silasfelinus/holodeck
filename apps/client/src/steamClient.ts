// Steam library (t-097): this page's view of the Steam games installed on the
// host PC. Browsing needs a Kind Robots admin; playing also needs that admin
// to have the PC desktop running here, because that is how the game reaches
// the room's screen. Pressing Play starts the desktop first when it is off.
// Nothing about Steam's account is ever asked for or shown.
import { STEAM_SORTS, parseSteamLaunch, parseSteamLibrary, parseSteamQuit, parseSteamStatus, steamLastPlayed, steamShelf, steamSize } from '../../../packages/scene-protocol/steam'
import type { SteamGame, SteamLaunchResult, SteamSort } from '../../../packages/scene-protocol/steam'
import type { DesktopCommand } from '../../../packages/scene-protocol/desktop'
import type { DesktopTabletState } from './desktopLayout'
import { STEAM_SLOTS, gameKeyChanges, steamPageOf, steamPages } from './steamLayout'
import type { SteamTabletState } from './steamLayout'

export type SteamDesktop = { snapshot(): DesktopTabletState; start(): void; input(command: DesktopCommand): boolean | void }
type Credentials = { origin: string; room: string; bearer: string }
const SORT_LABEL: Record<SteamSort, string> = { recent: 'Recently played', name: 'Name', size: 'Size on disk' }
const MAX_COVERS = 60
/** How long Play waits for the desktop picture before giving up. */
export const STEAM_DESKTOP_WAIT = 20_000

export class SteamClient {
  private readonly desktop: SteamDesktop
  private credentials?: Credentials
  private generation = 0
  private state: 'idle' | 'loading' | 'on' | 'off' | 'denied' | 'failed' = 'idle'
  private games: SteamGame[] = []
  private running: number | null = null
  private launching: number | null = null
  private covers = new Map<number, ImageBitmap | null>()
  private coverLoads = new Set<number>()
  private pendingLaunch?: { appId: number; override: boolean; since: number }
  private refusal?: { appId: number; result: Extract<SteamLaunchResult, { launched: false }> }
  private quitAsked?: { appId: number; at: number }
  private lastStatusAt = 0
  private busy = false
  private keysHeld = new Set<string>()
  sort: SteamSort = 'recent'
  query = ''
  page = 0
  selected: number | null = null
  gameKeys = false
  message = ''
  onChange: () => void = () => {}

  constructor(desktop: SteamDesktop) { this.desktop = desktop }

  /** The room this page joined; Steam is only ever asked about from it. */
  configure(origin: string, room: string, bearer: string) {
    this.clear()
    this.credentials = { origin, room, bearer }
  }

  clear() {
    this.generation++
    this.releaseKeys()
    this.credentials = undefined
    this.state = 'idle'
    this.games = []
    this.running = this.launching = null
    for (const cover of this.covers.values()) cover?.close()
    this.covers.clear()
    this.coverLoads.clear()
    this.pendingLaunch = this.refusal = this.quitAsked = undefined
    this.gameKeys = false
    this.message = ''
    this.onChange()
  }

  /** The games in shelf order, after search. */
  shelf() { return steamShelf(this.games, this.sort, this.query) }

  private async call(path: string, body: unknown): Promise<Response | undefined> {
    const credentials = this.credentials
    if (!credentials) return undefined
    return fetch(credentials.origin + '/rooms/' + credentials.room + '/' + path, {
      method: 'POST', headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000),
    })
  }

  /** Read the library from the PC (on opening the shelf, or on demand). */
  async refresh() {
    const desk = this.desktop.snapshot()
    if (!this.credentials || !desk.available || !desk.canHost) { this.state = this.credentials ? 'denied' : 'idle'; this.onChange(); return }
    const generation = this.generation
    this.state = this.state === 'on' ? 'on' : 'loading'
    this.onChange()
    try {
      const response = await this.call('steam-library', {})
      if (generation !== this.generation) return
      if (!response || response.status === 404) { this.state = 'off'; this.onChange(); return }
      if (response.status === 403) { this.state = 'denied'; this.onChange(); return }
      if (!response.ok) throw new Error('Steam unavailable')
      const library = parseSteamLibrary(await response.json())
      if (generation !== this.generation) return
      this.games = library.games
      this.running = library.running
      this.launching = library.launching
      this.state = 'on'
      this.lastStatusAt = performance.now()
      const shown = this.shelf()
      if (this.selected === null || !this.games.some(game => game.appId === this.selected)) this.selected = shown[0]?.appId ?? null
      this.page = Math.min(this.page, steamPages(shown.length) - 1)
    } catch {
      if (generation === this.generation) { this.state = 'failed'; this.message = 'Could not read the Steam library on the PC' }
    }
    this.onChange()
  }

  /** Called every frame or so: keeps "now playing" current and finishes a Play that waited for the desktop. */
  tick(now = performance.now()) {
    if (this.state !== 'on' || this.busy) return
    const pending = this.pendingLaunch
    if (pending) {
      const desk = this.desktop.snapshot()
      if (desk.running && desk.control) { this.pendingLaunch = undefined; void this.launch(pending.appId, pending.override) }
      else if (now - pending.since > STEAM_DESKTOP_WAIT || (!desk.connected && !desk.running && desk.status.startsWith('Lost'))) {
        this.pendingLaunch = undefined
        this.message = 'The PC desktop did not start, so the game was not started'
        this.onChange()
      }
      return
    }
    if (now - this.lastStatusAt > (this.running || this.launching ? 3000 : 10000)) { this.lastStatusAt = now; void this.status() }
  }

  private async status() {
    const generation = this.generation
    try {
      const response = await this.call('steam-status', {})
      if (generation !== this.generation || !response?.ok) return
      const status = parseSteamStatus(await response.json())
      if (generation !== this.generation) return
      const changed = status.running !== this.running || status.launching !== this.launching
      this.running = status.running
      this.launching = status.launching
      if (this.running === null && this.launching === null) { this.quitAsked = undefined; if (this.gameKeys) this.setGameKeys(false) }
      if (changed) this.onChange()
    } catch { /* the next tick asks again */ }
  }

  select(appId: number) {
    if (!this.games.some(game => game.appId === appId)) return
    this.selected = appId
    if (this.refusal?.appId !== appId) this.refusal = undefined
    this.onChange()
  }
  /** Choose by shelf position on the current page. */
  selectSlot(slot: number) {
    const game = this.shelf()[this.page * STEAM_SLOTS + slot]
    if (game) this.select(game.appId)
  }
  turnPage(step: 1 | -1) {
    const pages = steamPages(this.shelf().length)
    this.page = (this.page + step + pages) % pages
    this.onChange()
  }
  nextSort() {
    this.sort = STEAM_SORTS[(STEAM_SORTS.indexOf(this.sort) + 1) % STEAM_SORTS.length]!
    this.keepSelectionInView()
  }
  setQuery(query: string) {
    this.query = query.slice(0, 40)
    this.keepSelectionInView()
  }
  private keepSelectionInView() {
    const shown = this.shelf()
    const at = shown.findIndex(game => game.appId === this.selected)
    if (at < 0) this.selected = shown[0]?.appId ?? this.selected
    this.page = steamPageOf(Math.max(0, at))
    this.onChange()
  }

  /** Play the chosen game: start the desktop first if needed, then ask the PC's Steam to launch it. */
  play() {
    const appId = this.selected
    if (appId === null || this.state !== 'on' || this.busy) return
    const override = this.refusal?.appId === appId && this.refusal.result.reason === 'gpu-busy'
    const desk = this.desktop.snapshot()
    if (!desk.canHost) { this.message = 'Only a Kind Robots admin can start games'; this.onChange(); return }
    if (!desk.running || !desk.control) {
      this.pendingLaunch = { appId, override, since: performance.now() }
      this.message = 'Starting the PC desktop so the game shows here…'
      if (!desk.running) this.desktop.start()
      this.onChange()
      return
    }
    void this.launch(appId, override)
  }

  private async launch(appId: number, override: boolean) {
    const generation = this.generation
    this.busy = true
    this.message = 'Asking Steam on the PC to start ' + this.nameOf(appId) + '…'
    this.onChange()
    try {
      const response = await this.call('steam-launch', { appId, override })
      if (generation !== this.generation || !response) return
      const result = parseSteamLaunch(await response.json())
      if (result.launched) {
        this.refusal = undefined
        this.launching = this.running === appId ? null : appId
        this.message = this.running === appId ? this.nameOf(appId) + ' is already playing' : 'Starting ' + this.nameOf(appId) + ' on the PC. It appears on the screen when Steam opens it.'
      } else {
        this.refusal = { appId, result }
        this.message = result.reason === 'gpu-busy'
          ? 'The PC\'s graphics card is busy with another job' + (result.gpu ? ' (' + result.gpu.memoryPercent + '% of its memory in use)' : '') + '. Press Launch anyway to start it regardless.'
          : result.reason === 'game-running' ? (result.running ? this.nameOf(result.running) : 'Another game') + ' is already playing. Quit it first.'
            : result.reason === 'no-desktop' ? 'Start the PC desktop first' : 'Steam no longer lists that game as installed'
        if (result.running !== null) this.running = result.running
      }
    } catch { if (generation === this.generation) this.message = 'Steam on the PC did not answer' }
    finally { if (generation === this.generation) { this.busy = false; this.lastStatusAt = performance.now(); this.onChange() } }
  }

  /** Close the game in play. A second press, once the first has had time, ends it outright. */
  async quit() {
    const appId = this.running ?? this.launching
    if (appId === null || this.busy) return
    const force = this.quitAsked?.appId === appId && performance.now() - this.quitAsked.at > 3000
    const generation = this.generation
    this.busy = true
    this.releaseKeys()
    this.gameKeys = false
    this.message = force ? 'Ending ' + this.nameOf(appId) + '…' : 'Asking ' + this.nameOf(appId) + ' to close…'
    this.onChange()
    try {
      const response = await this.call('steam-quit', { force })
      if (generation !== this.generation || !response) return
      if (response.status === 409) { this.message = 'Start the PC desktop to quit the game from here'; return }
      const result = parseSteamQuit(await response.json())
      this.quitAsked = { appId, at: performance.now() }
      this.launching = null
      this.message = !result.processes ? 'The game is not running from its Steam folder; close it on the PC'
        : force ? 'Ended ' + this.nameOf(appId) : 'Asked ' + this.nameOf(appId) + ' to close. If it asks to save, answer on the screen; press Quit again to end it.'
    } catch { if (generation === this.generation) this.message = 'Steam on the PC did not answer' }
    finally { if (generation === this.generation) { this.busy = false; this.lastStatusAt = 0; this.onChange() } }
  }

  /** Controllers drive the game through keys while this is on. */
  setGameKeys(on: boolean) {
    const desk = this.desktop.snapshot()
    if (on && !(desk.running && desk.control)) return
    if (!on) this.releaseKeys()
    this.gameKeys = on
    this.onChange()
  }
  /** What the controllers hold this frame, while game keys are on. */
  holdKeys(now: Set<string>) {
    if (!this.gameKeys || !this.desktop.snapshot().control) { this.releaseKeys(); return }
    for (const command of gameKeyChanges(this.keysHeld, now)) this.desktop.input(command)
    this.keysHeld = now
  }
  releaseKeys() {
    for (const command of gameKeyChanges(this.keysHeld, new Set())) this.desktop.input(command)
    this.keysHeld = new Set()
  }

  /** Cover picture for a game, fetched once when first shown. */
  cover(appId: number): ImageBitmap | null {
    const cached = this.covers.get(appId)
    if (cached !== undefined) return cached
    const game = this.games.find(g => g.appId === appId)
    if (!game?.cover || this.coverLoads.has(appId) || this.coverLoads.size >= 4 || typeof createImageBitmap !== 'function') return null
    this.coverLoads.add(appId)
    const generation = this.generation
    void (async () => {
      let bitmap: ImageBitmap | null = null
      try {
        const response = await this.call('steam-cover', { appId })
        if (response?.ok && response.headers.get('content-type') === 'image/jpeg') bitmap = await createImageBitmap(await response.blob())
      } catch { bitmap = null }
      if (generation !== this.generation) { bitmap?.close(); return }
      this.coverLoads.delete(appId)
      if (this.covers.size >= MAX_COVERS) { const [oldest, picture] = this.covers.entries().next().value!; picture?.close(); this.covers.delete(oldest) }
      this.covers.set(appId, bitmap)
      this.onChange()
    })()
    return null
  }

  private nameOf(appId: number) { return this.games.find(game => game.appId === appId)?.name ?? 'the game' }

  snapshot(now = Date.now()): SteamTabletState {
    const desk = this.desktop.snapshot()
    const shown = this.shelf()
    const pages = steamPages(shown.length)
    const page = Math.min(this.page, pages - 1)
    const chosen = this.games.find(game => game.appId === this.selected)
    const playing = this.running ?? this.launching
    const status = this.message || (
      !this.credentials ? 'Join a private room'
        : !desk.available ? 'The PC desktop is off, or this address cannot open it'
          : !desk.canHost || this.state === 'denied' ? 'Only a Kind Robots admin can use the Steam library'
            : this.state === 'off' ? 'The Steam library is switched off at the PC'
              : this.state === 'loading' || this.state === 'idle' ? 'Reading the Steam library on the PC…'
                : this.state === 'failed' ? 'Could not read the Steam library on the PC'
                  : playing !== null ? (this.running !== null ? 'Playing ' : 'Starting ') + this.nameOf(playing)
                    : shown.length ? shown.length + ' game' + (shown.length === 1 ? '' : 's') + (this.query ? ' matching "' + this.query + '"' : ' installed')
                      : this.query ? 'No game matches "' + this.query + '"' : 'Steam lists no installed games')
    const on = this.state === 'on'
    const gpuBusy = this.refusal?.appId === this.selected && this.refusal.result.reason === 'gpu-busy'
    return {
      available: on && desk.canHost,
      status,
      slots: shown.slice(page * STEAM_SLOTS, page * STEAM_SLOTS + STEAM_SLOTS).map(game => ({
        appId: game.appId, name: game.name, detail: steamSize(game.sizeBytes), cover: this.cover(game.appId),
        selected: game.appId === this.selected, running: game.appId === playing })),
      page, pages,
      sortLabel: 'Sort: ' + SORT_LABEL[this.sort],
      query: this.query,
      selectedLine: chosen ? [chosen.name, steamSize(chosen.sizeBytes), steamLastPlayed(chosen.lastPlayed, now)].filter(Boolean).join(' · ') : '',
      playLabel: this.pendingLaunch ? 'Starting…' : gpuBusy ? 'Launch anyway' : chosen && chosen.appId === playing ? 'Playing' : 'Play',
      canPlay: on && desk.canHost && !!chosen && !this.busy && !this.pendingLaunch && playing === null,
      quitLabel: this.quitAsked && this.quitAsked.appId === playing ? 'End game' : 'Quit game',
      canQuit: on && playing !== null && !this.busy,
      gameKeys: this.gameKeys,
      canGameKeys: on && desk.running && desk.control,
    }
  }
}
