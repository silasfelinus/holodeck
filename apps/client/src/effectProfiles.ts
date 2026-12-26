// A person's music-effect settings in the page (Conductor resonance-worlds
// t-004): one current set for each music world, undo, and profiles saved under
// a name. Every change is kept in this browser at once and, for somebody signed
// in, soon after on their account through the room service, so the headset and
// the desk agree. The tablet (effectsTablet.ts) and the page (effectsPanel.ts)
// are its controls; roomResonance.ts hands the settings to the effects.
import {
  DEFAULT_SETTINGS, MAX_PROFILE_NAME, MAX_SAVED_PROFILES, PRESETS, ROOMS, mineOf, offersPreset, parseProfileUpdate, parseSettings, parseShelf, presetOf, profileName, resolveSettings, sameSettings, startOf, withPreset,
} from '../../../packages/resonance/profiles.ts'
import type { AmountControl, EffectSettings, EffectWorld, PresetId, ProfileShelf, ResolvedSettings, SavedProfile } from '../../../packages/resonance/profiles.ts'
import type { RoomSky } from './roomSky.ts'

export const EFFECT_PROFILES_KEY = 'holodeck.effect-profiles'
/** The step of one press on the tablet. */
export const AMOUNT_STEP = 0.05
const UNDO_DEPTH = 30
/** Presses on one control this close together are one step to undo. */
const ONE_GESTURE_MS = 1500
const SEND_AFTER_MS = 1500
type Credentials = { origin: string; bearer: string }
type Kept = Pick<Storage, 'getItem' | 'setItem'>
type Opened = { id: string; name: string }
type Local = {
  /** Whose these are; null for somebody who has not signed in here yet. */
  actorId: number | null
  current: Record<string, EffectSettings>
  /** Worlds changed here that the account has not heard of yet. */
  unsent: string[]
  /** The saved profile each world was opened from. */
  opened: Record<string, Opened>
}
export type AccountState = 'signed-out' | 'loading' | 'ready' | 'unavailable'

export function readLocal(storage: Pick<Storage, 'getItem'> | undefined): Local {
  const empty: Local = { actorId: null, current: {}, unsent: [], opened: {} }
  try {
    const row = JSON.parse(storage?.getItem(EFFECT_PROFILES_KEY) ?? 'null')
    if (!row || typeof row !== 'object') return empty
    // The room service's own check, so nothing is kept here that it would refuse.
    const { current } = parseProfileUpdate({ baseRevision: 0, current: row.current, saved: [] })
    const opened: Record<string, Opened> = {}
    for (const [world, value] of Object.entries((row.opened ?? {}) as Record<string, Opened>)) {
      if (Object.hasOwn(current, world) && typeof value?.id === 'string' && typeof value.name === 'string') opened[world] = { id: value.id, name: value.name.slice(0, MAX_PROFILE_NAME) }
    }
    return { actorId: Number.isSafeInteger(row.actorId) && row.actorId > 0 ? row.actorId : null, current, opened,
      unsent: Array.isArray(row.unsent) ? row.unsent.filter((id: unknown) => typeof id === 'string' && Object.hasOwn(current, id)) : [] }
  } catch { return empty }
}

export class EffectProfiles {
  #storage: Kept | undefined
  #local: Local
  #world: EffectWorld = ROOMS
  #saved: SavedProfile[] = []
  #revision = 0
  #state: AccountState = 'signed-out'
  /** `own`: that step changed what belongs to the person, so undoing it does too. */
  #undo = new Map<string, { settings: EffectSettings; opened?: Opened; own: boolean }[]>()
  #gesture: { key: string; at: number } = { key: '', at: -Infinity }
  #listeners = new Set<() => void>()
  /** Settings that stand in for one world's own while something tries them out (the speed test). They are neither kept nor sent. */
  #trial: { world: string; settings: EffectSettings } | null = null
  /** Somebody changed something themselves in the middle of a trial, which is over then. */
  onTouched: () => void = () => {}
  #credentials: Credentials | null = null
  #timer: ReturnType<typeof setTimeout> | undefined
  /** One request at a time, in order. */
  #queue: Promise<unknown> = Promise.resolve()
  #own: (world: EffectWorld) => { music: boolean; intensity: number }
  #now: () => number
  #fetch: typeof fetch

  constructor(storage: Kept | undefined, options: {
    /** What a place is set to for everybody: the room's sky settings, or the world's own. */
    own?: (world: EffectWorld) => { music: boolean; intensity: number }
    /** Choices made before there were profiles. */
    before?: Pick<EffectSettings, 'music' | 'intensity'>
    now?: () => number; fetch?: typeof fetch
  } = {}) {
    this.#storage = storage
    this.#own = options.own ?? (world => world.own)
    this.#now = options.now ?? (() => performance.now())
    this.#fetch = options.fetch ?? ((...args) => fetch(...args))
    this.#local = readLocal(storage)
    const { before } = options
    if (before && !this.#local.current[ROOMS.id] && (before.music !== null || before.intensity !== null)) this.#local.current[ROOMS.id] = { ...DEFAULT_SETTINGS, ...before }
  }

  // ----- what is set now -----
  get world() { return this.#world }
  /** The place somebody stands in. */
  enter(world: EffectWorld) { if (world.id !== this.#world.id) { this.#world = world; this.#gesture.key = ''; this.#tell() } }
  settings(world = this.#world.id): EffectSettings { return this.#trial?.world === world ? this.#trial.settings : { ...(this.#local.current[world] ?? startOf(world)), ...this.#mine } }
  /** Reduced flashing and how often rare events come are for a person, not a place: so in one world is so in all, one they have never been to included. */
  get #mine() { return mineOf(Object.values(this.#local.current)) }
  resolved(): ResolvedSettings { return resolveSettings(this.settings(), this.#own(this.#world)) }
  preset(): PresetId | null { return presetOf(this.resolved()) }
  /** The saved profile this world was opened from, and whether it has changed since. */
  get opened(): (Opened & { changed: boolean }) | null {
    const opened = this.#local.opened[this.#world.id], saved = opened && this.#saved.find(p => p.id === opened.id)
    return saved ? { id: saved.id, name: saved.name, changed: !sameSettings({ ...saved.settings, ...this.#mine }, this.settings()) } : null
  }
  trial(world: string | null, settings?: EffectSettings | null) { this.#trial = world && settings ? { world, settings } : null; this.#tell() }
  /** Before anything here is changed by hand: it is the person's own settings that change. */
  #touched() { if (this.#trial) { this.#trial = null; this.onTouched() } }
  subscribe(listener: () => void) { this.#listeners.add(listener); return () => { this.#listeners.delete(listener) } }

  // ----- changing it -----
  /** One control. `gesture` names it, so a pulled slider is one step to undo. */
  change(patch: Partial<EffectSettings>, gesture = Object.keys(patch).join()) {
    this.#touched()
    const next = parseSettings({ ...this.settings(), ...patch })
    if (sameSettings(next, this.settings())) return
    const now = this.#now()
    if (gesture !== this.#gesture.key || now - this.#gesture.at > ONE_GESTURE_MS) this.#remember(next.soft !== this.settings().soft || next.rare !== this.settings().rare)
    this.#gesture = { key: gesture, at: now }
    this.#set(this.#world.id, next)
  }
  /** A press on plus or minus, from what shows now. */
  step(control: AmountControl, direction: 1 | -1) {
    this.#touched()
    const now = this.resolved()[control], at = Math.round(now / AMOUNT_STEP * 1000) / 1000
    this.change({ [control]: Math.max(0, Math.min(1, (direction > 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1) * AMOUNT_STEP)) })
  }
  usePreset(id: PresetId) {
    this.#touched()
    if (offersPreset(this.#world, id)) this.#replace(withPreset(this.settings(), id))
  }
  /** Back to where everybody begins. Reduced flashing stays on for somebody who asked for it, and rare events as seldom. */
  reset() { this.#touched(); this.#replace({ ...startOf(this.#world.id), ...this.#mine }) }
  get canReset() { return !sameSettings(this.settings(), { ...startOf(this.#world.id), ...this.#mine }) }
  /** Go by what the room is set to again, after its owner made this the room's own. */
  followRoom() { const rooms = this.settings(ROOMS.id); if (rooms.music !== null || rooms.intensity !== null) this.#set(ROOMS.id, { ...rooms, music: null, intensity: null }) }
  get canUndo() { return !!this.#undo.get(this.#world.id)?.length }
  undo() {
    this.#touched()
    const last = this.#undo.get(this.#world.id)?.pop()
    if (!last) return
    this.#gesture.key = ''
    this.#link(last.opened)
    this.#set(this.#world.id, last.own ? last.settings : { ...last.settings, ...this.#mine })
  }
  /** Another whole look; it no longer counts as the saved profile that was open. */
  #replace(settings: EffectSettings, opened?: Opened) {
    if (sameSettings(settings, this.settings()) && opened?.id === this.#local.opened[this.#world.id]?.id) return
    this.#remember()
    this.#gesture.key = ''
    this.#link(opened)
    this.#set(this.#world.id, settings)
  }
  #link(opened?: Opened) { if (opened) this.#local.opened[this.#world.id] = opened; else delete this.#local.opened[this.#world.id] }
  #remember(own = false) {
    const list = this.#undo.get(this.#world.id) ?? []
    list.push({ settings: this.settings(), opened: this.#local.opened[this.#world.id], own })
    if (list.length > UNDO_DEPTH) list.shift()
    this.#undo.set(this.#world.id, list)
  }
  #set(world: string, settings: EffectSettings) {
    const { current, unsent } = this.#local, changed = [world], { soft, rare } = settings
    for (const [id, other] of Object.entries(current)) if (id !== world && (other.soft !== soft || other.rare !== rare)) { current[id] = { ...other, soft, rare }; changed.push(id) }
    current[world] = settings
    for (const id of changed) if (!unsent.includes(id)) unsent.push(id)
    this.#keep()
    clearTimeout(this.#timer)
    if (this.#credentials) this.#timer = setTimeout(() => void this.#send().catch(() => {}), SEND_AFTER_MS)
    this.#tell()
  }
  #keep() { try { this.#storage?.setItem(EFFECT_PROFILES_KEY, JSON.stringify(this.#local)) } catch { /* private browsing: kept for this visit */ } }
  #tell() { for (const listener of this.#listeners) listener() }

  // ----- saved under a name -----
  get saved(): readonly SavedProfile[] { return this.#saved }
  get state(): AccountState { return this.#state }
  get full() { return this.#saved.length >= MAX_SAVED_PROFILES }
  open(id: string) {
    this.#touched()
    const profile = this.#saved.find(p => p.id === id)
    // What is this person's own stays as they have it.
    if (profile) this.#replace({ ...profile.settings, ...this.#mine }, { id: profile.id, name: profile.name })
  }
  /** A name nobody has to type: the preset it began from, or the world. */
  suggestName() {
    const id = this.preset(), base = id ? PRESETS[id].label : this.#world.label, taken = new Set(this.#saved.map(p => p.name.toLowerCase()))
    let name = base
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = base + ' ' + n
    return name
  }
  async saveAs(value: string) {
    this.#touched()
    const name = profileName(value)
    if (this.full) throw Error('No room for more: delete one first')
    if (this.#saved.some(p => p.name.toLowerCase() === name.toLowerCase())) throw Error('There is one called ' + name + ' already')
    // Saved whole, so it looks the same wherever it is opened.
    const world = this.#world.id, settings: EffectSettings = this.resolved(), id = crypto.randomUUID()
    if (!sameSettings(settings, this.settings())) this.#set(world, settings)
    await this.#edit(list => [...list.filter(p => p.id !== id), { id, name, settings }])
    this.#local.opened[world] = { id, name }
    this.#keep()
    this.#tell()
  }
  async save() {
    this.#touched()
    const opened = this.opened, settings: EffectSettings = this.resolved()
    if (!opened) throw Error('Open a saved profile first')
    await this.#edit(list => list.some(p => p.id === opened.id) ? list.map(p => p.id === opened.id ? { ...p, settings } : p) : [...list, { id: opened.id, name: opened.name, settings }])
  }
  async rename(id: string, value: string) {
    const name = profileName(value)
    if (this.#saved.some(p => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) throw Error('There is one called ' + name + ' already')
    await this.#edit(list => list.map(p => p.id === id ? { ...p, name } : p))
  }
  async remove(id: string) { await this.#edit(list => list.filter(p => p.id !== id)) }

  // ----- the account -----
  /** The sign-in stays in memory and is never stored. */
  connect(origin: string, bearer: string) {
    if (this.#credentials?.origin === origin && this.#credentials.bearer === bearer && this.#state !== 'unavailable') return
    this.#credentials = origin && bearer ? { origin, bearer } : null
    this.#revision = 0; this.#saved = []
    this.#state = this.#credentials ? 'loading' : 'signed-out'
    this.#tell()
    if (this.#credentials) void this.refresh()
  }
  disconnect() {
    clearTimeout(this.#timer)
    this.#credentials = null; this.#state = 'signed-out'; this.#saved = []; this.#revision = 0
    this.#tell()
  }
  /** What the account holds now: another headset may have changed it. */
  async refresh() {
    try { await this.#inTurn(() => this.#load()); if (this.#local.unsent.length) await this.#send() } catch { /* the state says so */ }
  }
  #inTurn<T>(work: () => Promise<T>): Promise<T> { const run = this.#queue.catch(() => {}).then(work); this.#queue = run; return run }
  async #ask(body: unknown): Promise<ProfileShelf | 'conflict'> {
    const credentials = this.#credentials
    if (!credentials) throw Error('Join a private room to save')
    const response = await this.#fetch(credentials.origin + '/account/effect-profiles', {
      method: 'POST', headers: { Authorization: 'Bearer ' + credentials.bearer, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000) })
    if (credentials !== this.#credentials) throw Error('Signed out')
    if (response.status === 409) return 'conflict'
    if (!response.ok) throw Error('Your account did not answer')
    const data = await response.json()
    if (credentials !== this.#credentials) throw Error('Signed out')
    this.#belongsTo(data?.actorId)
    return parseShelf(data)
  }
  /** Settings made here by somebody else are not this account's. */
  #belongsTo(actorId: unknown) {
    if (typeof actorId !== 'number' || !Number.isSafeInteger(actorId) || actorId <= 0) throw Error('Invalid account')
    if (this.#local.actorId === actorId) return
    if (this.#local.actorId !== null) { this.#local = { actorId, current: {}, unsent: [], opened: {} }; this.#undo.clear() }
    else this.#local.actorId = actorId
    this.#keep()
  }
  async #load() {
    const asked = this.#credentials
    try {
      const shelf = await this.#ask({ action: 'load' })
      if (shelf === 'conflict') throw Error('Your account did not answer')
      this.#take(shelf)
    } catch (error) {
      if (asked && asked === this.#credentials) { this.#state = 'unavailable'; this.#tell() }
      throw error
    }
  }
  /** The account's copy, except for worlds changed here since. */
  #take(shelf: ProfileShelf) {
    this.#revision = shelf.revision; this.#saved = shelf.saved; this.#state = 'ready'
    for (const [world, settings] of Object.entries(shelf.current)) if (!this.#local.unsent.includes(world)) this.#local.current[world] = settings
    this.#keep()
    this.#tell()
  }
  /** Sends what is set now, with one change to the saved list. Another device got there first: read again, make the change again. */
  #write(edit: (list: SavedProfile[]) => SavedProfile[]) {
    return this.#inTurn(async () => {
      if (this.#state !== 'ready') await this.#load()
      for (let attempt = 0; ; attempt++) {
        const current = { ...this.#local.current }, sent = this.#local.unsent
        this.#local.unsent = []
        const back = () => { this.#local.unsent = [...new Set([...sent, ...this.#local.unsent])] }
        let shelf: ProfileShelf | 'conflict'
        try { shelf = await this.#ask({ action: 'save', baseRevision: this.#revision, current, saved: edit([...this.#saved]) }) } catch (error) { back(); throw error }
        if (shelf !== 'conflict') { this.#take(shelf); return }
        back()
        if (attempt >= 3) throw Error('Another device keeps changing these: try again')
        await this.#load()
      }
    })
  }
  #send() { return this.#write(list => list) }
  #edit(change: (list: SavedProfile[]) => SavedProfile[]) { clearTimeout(this.#timer); return this.#write(change) }
}

/**
 * The page's own: under the skies, a room's saved strength holds until somebody
 * chooses, and what they choose is what the sky shows.
 */
export function skyProfiles(storage: Kept | undefined, sky: RoomSky, canvas: HTMLElement): EffectProfiles {
  const before = sky.settings()
  const profiles = new EffectProfiles(storage, {
    own: world => { if (world !== ROOMS) return world.own; const room = sky.roomDefault(); return { music: room.reactive, intensity: room.intensity } },
    // The sky page's strength and pulse switch, from before there were profiles.
    before: { music: before.reactive === 'room' ? null : before.reactive === 'on', intensity: before.intensity },
  })
  const show = () => {
    const rooms = profiles.settings(ROOMS.id), now = sky.settings(), reactive = rooms.music === null ? 'room' : rooms.music ? 'on' : 'off'
    if (now.reactive !== reactive || now.intensity !== rooms.intensity) sky.change({ reactive, intensity: rooms.intensity })
    canvas.dataset.effectWorld = profiles.world.id
    canvas.dataset.effectPreset = profiles.preset() ?? 'none'
    canvas.dataset.effectStrength = String(profiles.resolved().intensity)
  }
  profiles.subscribe(show)
  show()
  return profiles
}
