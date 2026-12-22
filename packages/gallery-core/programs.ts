// What each gallery screen shows, moment to moment (t-032 Phase 1). One
// runner per gallery; one shuffle-bag timeline per group, reusing the
// deterministic GalleryTimeline: slideshows change each screen on its own
// randomized deadline (or every screen of a synchronized group at once), and
// random video playlists advance a screen when its video ends. Pure and
// clock-injected; pools are opaque, freshly authorized catalog references.
import { GalleryTimeline } from './timeline.ts'
import type { GalleryImage } from './timeline.ts'
import { galleryScreens } from './screens.ts'
import type { GalleryConfig, GalleryGroup, GalleryProgram, GalleryScreen } from './screens.ts'
import { decoderKey } from './budget.ts'

export type GroupStatus = 'ready' | 'loading' | 'empty' | 'denied'
export type ScreenShow =
  | { kind: 'image'; group: string; item: GalleryImage }
  | { kind: 'video'; group: string; item: GalleryImage; key: string; serial: number }
  | { kind: 'waiting'; group: string; status: Exclude<GroupStatus, 'ready'> }
  | { kind: 'pattern' }
  | { kind: 'off' }

type Runtime = {
  group: GalleryGroup
  /** Program identity: a change of folders, timing or kind rebuilds the timeline. */
  signature: string
  members: string[]
  timeline?: GalleryTimeline
  status: GroupStatus
  paused: boolean
  /** Per timeline frame: bumped whenever a video frame changes, so the client restarts the element. */
  serials: number[]
  /** The timeline's frames as of its last change: show() runs per screen per frame and must not copy. */
  frames: { image: GalleryImage | null }[]
}
const programSignature = (program: GalleryProgram, synchronized: boolean) => JSON.stringify([program, synchronized])
const imageKey = (image: GalleryImage | null | undefined) => image ? image.libraryId + ':' + image.itemId : ''
/** Static mode settings are required by the timeline but unused by video groups. */
const VIDEO_TIMING = { minSeconds: 30, maxSeconds: 30, staticMode: true }

export class GalleryProgramRunner {
  #groups = new Map<string, Runtime>()
  #screens: GalleryScreen[] = []
  #byScreen = new Map<string, { runtime: Runtime; slot: number }>()
  #seed: number
  #config!: GalleryConfig

  constructor(config: GalleryConfig, seed: number, now: number) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error('Invalid gallery seed')
    this.#seed = seed
    this.configure(config, now)
  }
  get config() { return this.#config }
  get screens(): readonly GalleryScreen[] { return this.#screens }

  /**
   * Apply a new configuration. A group whose program is unchanged keeps its
   * pool and place, and when only its screens change, the ones that stay keep
   * their pictures. A screen given a group of its own with the same program
   * carries on with what it was showing.
   */
  configure(config: GalleryConfig, now: number) {
    // A rebuilt group starts 'loading': the caller asks the catalog again (it may cache by folders).
    this.#config = config
    this.#screens = galleryScreens(config)
    const members = new Map<string, string[]>()
    for (const s of this.#screens) if (s.group) members.set(s.group, [...(members.get(s.group) ?? []), s.id])
    const next = new Map<string, Runtime>()
    for (const group of config.groups) {
      const list = members.get(group.id) ?? []
      const signature = programSignature(group.program, group.synchronized)
      const old = this.#groups.get(group.id)
      if (old && old.signature === signature) { next.set(group.id, old); continue }
      const needsPool = group.program.kind === 'slideshow' || group.program.kind === 'videos'
      const runtime: Runtime = { group, signature, members: list, status: needsPool ? 'loading' : 'ready', paused: false, serials: [], frames: [] }
      if (group.program.kind === 'fixed') runtime.serials = [1]
      if (needsPool && !old) this.#carryOn(runtime, now)
      next.set(group.id, runtime)
    }
    // Only once every new group has taken over what it carries on do the old ones close ranks.
    for (const group of config.groups) {
      const runtime = next.get(group.id)!
      runtime.group = group
      this.#reseat(runtime, members.get(group.id) ?? [], now)
    }
    this.#groups = next
    this.#index()
  }
  /** A group's screens changed: those that stay keep their frames. */
  #reseat(runtime: Runtime, members: string[], now: number) {
    if (runtime.members.join() === members.join()) return
    const from = members.map(id => { const i = runtime.members.indexOf(id); return i < 0 ? null : i })
    const before = this.#frames(runtime)
    runtime.members = members
    if (!runtime.timeline || (before === 1 && this.#frames(runtime) === 1 && (runtime.group.synchronized || from[0] === 0))) return
    const kept = from.length ? from : [0]
    runtime.timeline.rearrange(kept, now)
    runtime.serials = kept.map(i => i === null ? 1 : runtime.serials[i] ?? 1)
    sync(runtime)
  }
  /** Screens that leave a group together, keeping its program, take their pictures and videos with them. */
  #carryOn(runtime: Runtime, now: number) {
    if (runtime.group.synchronized || !runtime.members.length) return
    const seats = runtime.members.map(id => this.#byScreen.get(id))
    const from = seats[0]?.runtime
    if (!from?.timeline || from.status !== 'ready' || from.signature !== runtime.signature || seats.some(s => s?.runtime !== from)) return
    runtime.timeline = from.timeline.split(seats.map(s => s!.slot), this.#seedFor(runtime.group.id), now)
    runtime.serials = seats.map(s => from.serials[s!.slot] ?? 1)
    runtime.status = 'ready'
    runtime.paused = from.paused
    sync(runtime)
  }
  #index() {
    this.#byScreen.clear()
    for (const runtime of this.#groups.values()) runtime.members.forEach((id, slot) => this.#byScreen.set(id, { runtime, slot }))
  }
  #frames(runtime: Runtime) {
    const p = runtime.group.program
    if (p.kind === 'videos' && runtime.group.synchronized) return 1
    return Math.max(1, runtime.members.length)
  }
  #seedFor(groupId: string) {
    let h = this.#seed ^ 0x811c9dc5
    for (let i = 0; i < groupId.length; i++) { h ^= groupId.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
    return h >>> 0
  }
  /** Groups that need authorized media, and the folders and kind to ask the catalog for. */
  wants(): { group: string; kind: 'image' | 'video'; folders: ReturnType<typeof foldersOf> }[] {
    return [...this.#groups.values()].flatMap(r => {
      const p = r.group.program
      return p.kind === 'slideshow' || p.kind === 'videos' ? [{ group: r.group.id, kind: p.kind === 'slideshow' ? 'image' as const : 'video' as const, folders: foldersOf(p) }] : []
    })
  }
  /** A fresh authorized selection for a group. Revoked references disappear at once, even mid-show. */
  setPool(groupId: string, items: readonly GalleryImage[], now: number) {
    const runtime = this.#groups.get(groupId)
    if (!runtime) return
    const p = runtime.group.program
    if (p.kind !== 'slideshow' && p.kind !== 'videos') return
    const frames = this.#frames(runtime)
    const before = runtime.frames.map(f => imageKey(f.image))
    if (runtime.timeline) runtime.timeline.refresh(items, now)
    else {
      const timing = p.kind === 'slideshow' ? { minSeconds: p.minSeconds, maxSeconds: p.maxSeconds, staticMode: false } : VIDEO_TIMING
      runtime.timeline = new GalleryTimeline(items, this.#seedFor(groupId), frames, now, timing)
      if (runtime.paused) runtime.timeline.pause(true, now)
    }
    runtime.status = items.length ? 'ready' : 'empty'
    sync(runtime)
    // The folders are asked for again every two minutes: a video still allowed plays on, only a changed one starts.
    runtime.serials = Array.from({ length: frames }, (_, i) => (runtime.serials[i] ?? 0) + (before[i] && before[i] === imageKey(runtime.frames[i]?.image) ? 0 : 1))
  }
  setStatus(groupId: string, status: Exclude<GroupStatus, 'ready'>) {
    const runtime = this.#groups.get(groupId)
    if (!runtime) return
    runtime.status = status
    if (status === 'denied') { runtime.timeline = undefined; runtime.frames = [] }
  }
  status(groupId: string) { return this.#groups.get(groupId)?.status }

  /** Advance due slideshow frames. Returns true when anything changed. */
  tick(now: number) {
    let changed = false
    for (const runtime of this.#groups.values()) {
      const t = runtime.timeline
      if (!t || runtime.group.program.kind !== 'slideshow') continue
      const before = runtime.frames.map(f => f.image?.itemId).join()
      // One deadline for a synchronized group: when the first frame is due, every frame changes together.
      const due = runtime.group.synchronized && !runtime.paused && t.snapshot().frames.some(f => !f.pinned && f.due !== null && f.due <= now)
      if (due) for (let i = 0; i < runtime.frames.length; i++) t.next(i, now)
      else t.tick(now)
      sync(runtime)
      if (runtime.frames.map(f => f.image?.itemId).join() !== before) changed = true
    }
    return changed
  }
  show(screenId: string): ScreenShow {
    const at = this.#byScreen.get(screenId)
    if (!at) return { kind: 'pattern' }
    const { runtime, slot } = at
    const group = runtime.group.id, p = runtime.group.program
    if (p.kind === 'off') return { kind: 'off' }
    if (p.kind === 'pattern') return { kind: 'pattern' }
    if (p.kind === 'fixed') {
      const item = { libraryId: p.item.libraryId, itemId: p.item.itemId }
      return p.item.kind === 'image' ? { kind: 'image', group, item } : { kind: 'video', group, item, key: decoderKey(group, true, screenId), serial: runtime.serials[0] ?? 1 }
    }
    if (runtime.status !== 'ready' || !runtime.timeline) return { kind: 'waiting', group, status: runtime.status === 'ready' ? 'loading' : runtime.status }
    const frame = p.kind === 'videos' && runtime.group.synchronized ? 0 : slot
    const item = runtime.frames[frame]?.image
    if (!item) return { kind: 'waiting', group, status: 'empty' }
    if (p.kind === 'slideshow') return { kind: 'image', group, item }
    return { kind: 'video', group, item, key: decoderKey(group, runtime.group.synchronized, screenId), serial: runtime.serials[frame] ?? 1 }
  }
  /** A decoder's video finished or failed: the screens it fed move on to the next unplayed video. */
  videoEnded(key: string, now: number) {
    for (const runtime of this.#groups.values()) {
      if (runtime.group.program.kind !== 'videos' || !runtime.timeline) continue
      runtime.members.forEach((id, slot) => {
        if (decoderKey(runtime.group.id, runtime.group.synchronized, id) !== key) return
        const frame = runtime.group.synchronized ? 0 : slot
        if (runtime.group.synchronized && slot > 0) return
        runtime.timeline!.next(frame, now)
        runtime.serials[frame] = (runtime.serials[frame] ?? 0) + 1
        sync(runtime)
      })
    }
  }
  /** Next picture or video on every screen of a group (skip). */
  next(groupId: string, now: number) {
    const runtime = this.#groups.get(groupId)
    if (!runtime?.timeline) return
    for (let i = 0; i < this.#frames(runtime); i++) { runtime.timeline.next(i, now); runtime.serials[i] = (runtime.serials[i] ?? 0) + 1 }
    sync(runtime)
  }
  /** Next on one screen; a synchronized group moves on together. */
  nextScreen(screenId: string, now: number) {
    const at = this.#byScreen.get(screenId)
    if (!at) return
    if (at.runtime.group.synchronized) { this.next(at.runtime.group.id, now); return }
    if (!at.runtime.timeline) return
    at.runtime.timeline.next(at.slot, now)
    at.runtime.serials[at.slot] = (at.runtime.serials[at.slot] ?? 0) + 1
    sync(at.runtime)
  }
  pause(groupId: string, paused: boolean, now: number) {
    const runtime = this.#groups.get(groupId)
    if (!runtime) return
    runtime.paused = paused
    runtime.timeline?.pause(paused, now)
  }
  paused(groupId: string) { return this.#groups.get(groupId)?.paused ?? false }
  reshuffle(groupId: string, now: number) {
    const runtime = this.#groups.get(groupId)
    if (!runtime?.timeline) return
    runtime.timeline.reshuffle(now)
    runtime.serials = runtime.serials.map(s => s + 1)
    sync(runtime)
  }
}

function sync(runtime: Runtime) {
  runtime.frames = runtime.timeline ? runtime.timeline.snapshot().frames : []
}
export function foldersOf(program: GalleryProgram) {
  return program.kind === 'slideshow' || program.kind === 'videos' ? program.folders : []
}
