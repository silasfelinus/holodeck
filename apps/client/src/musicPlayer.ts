// The music player (Conductor resonance-worlds t-003): one queue and one sound
// for the whole of Holodeck. The Music panel, the library on the page, the
// tablet and the wall, and the jukebox are all only ways of working this one.
//
// The music is the listener's own. It goes with them from place to place, in
// and out of VR, through a lost connection and into another room, and it makes
// way for a film, a book or the band, going on again afterwards.
//
// Two audio elements take turns, so the next track is ready before this one
// ends and can be laid over it. Once somebody has pressed something, both run
// through one Web Audio graph:
//
//   element, its loudness, its fade ┐
//                                   ├ bus ─ volume ─ speakers
//   element, its loudness, its fade ┘   └ the Resonance Engine's ear
//
// The engine hears the bus: one steady source through a change of track, and
// the same at any volume. Where Web Audio is missing, the elements play by
// themselves and everything but the even loudness still works.
import { mediaRefused } from './mediaRefused.ts'
import { LevelMemory, toGain, TrackLevel } from './musicLevel.ts'
import { MAX_QUEUE, MusicQueue, trackKey } from './musicQueue.ts'
import type { Repeat, Track } from './musicQueue.ts'
import { defaultMusicPreferences } from './musicPreferences.ts'
import type { MusicPreferences } from './musicPreferences.ts'
import { RoomAudioMix } from './roomAudioMix.ts'
import { quickEar } from './roomEars.ts'

type Opened = { url: string; mime: string; expiresAt: number; fallbackAvailable: boolean }
/** What the player needs of MediaPlayback. */
export type Grant = { open(library: string, item: string, compatible?: boolean): Promise<Opened>; renew(): Promise<number>; close(): Promise<void> }
export type PlayerHost = {
  elements: readonly [HTMLAudioElement, HTMLAudioElement]
  grant: (origin: string, bearer: string) => Grant
  context?: () => AudioContext | undefined
  store?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  /** Which libraries may be heard now. `known` is false until the room service has said what there is. */
  gate: { readonly known: boolean; allows(library: string): boolean; isMature(library: string): boolean }
  now?: () => number
  random?: () => number
  startTimeoutMs?: number
}
type Deck = {
  audio: HTMLAudioElement
  /** Goes up whenever the deck is given something else, so late answers are thrown away. */
  turn: number
  track?: Track; grant?: Grant; url?: string; ready?: Promise<Loaded>; renewal?: number; fader?: number
  level?: TrackLevel; compatible: boolean
  /** What reopening the track has been tried for. */
  tries: number; steadySince: number; cancelStart?: () => void
  source?: MediaElementAudioSourceNode; loud?: GainNode; fade?: GainNode; meter?: AnalyserNode; faded: number
}
type Loaded = 'ready' | 'refused' | 'unsupported' | 'failed' | 'gone'
/** Something that keeps finding another track, such as a shuffle through a whole library. */
export type Station = { name: string; pick(): Promise<Track | undefined> }
/** Somebody else's music, heard along with them (resonance-worlds t-024). */
export type Lead = {
  by: string
  /** Null for one that is not open to this listener. */
  track: Track | null
  next: Track | null
  playing: boolean
  /** Where theirs is now, in seconds. */
  position(): number
}
export type PlayerView = {
  /** Whose music it is, when it is not one's own. */
  with?: string
  track?: Track
  /** Sound is coming, or about to. */
  running: boolean
  loading: boolean
  /** Kept from an earlier visit: here, but not started. */
  waiting: boolean
  /** Stopped for a film, a book or the band, and going on afterwards. */
  held: boolean
  position: number; duration: number
  index: number; count: number
  previous: boolean; next: boolean
  station?: string
}

const TICK_MS = 250
const START_TIMEOUT_MS = 10_000
// A room grant and range response can succeed long before a busy headset can
// play. Keep that original attempt alive; reopening discards its buffered audio.
const SHARED_START_TIMEOUT_MS = 35_000
const READY_AHEAD = 25
const CUT = 0.35
const RETRIES = [0, 1.5, 4, 8, 15, 30] as const
const FAILURES = 4
const SAVE_MS = 10_000
/** Left a room with music on: back within this, it goes on by itself. */
const CARRY_MS = 10 * 60_000
/** Along with somebody: this near is together, in seconds; from FAR on it jumps, and between the two it runs a little faster or slower. */
const TOGETHER = 0.012, NEARLY = 0.08, FAR = 0.4
const QUEUE_KEY = 'holodeck:music-queue:v1:'
const slug = /^[a-z][a-z0-9-]{0,63}$/, opaque = /^[0-9a-f]{64}$/
const words = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : undefined
const wait = (seconds: number) => new Promise<void>(done => setTimeout(done, seconds * 1000))

/** Half of an equal-power crossfade, so the sum is as loud all the way through. */
function curve(from: number, to: number) {
  const points = new Float32Array(33)
  for (let i = 0; i < points.length; i++) {
    const t = i / (points.length - 1)
    points[i] = to > from ? from + (to - from) * Math.sin(t * Math.PI / 2) : to + (from - to) * Math.cos(t * Math.PI / 2)
  }
  return points
}

export function parseSavedQueue(raw: string | null): { tracks: Track[]; at: number; seconds: number } | undefined {
  try {
    const data = JSON.parse(raw ?? 'null')
    if (data?.version !== 1 || !Array.isArray(data.tracks)) return undefined
    const tracks: Track[] = []
    for (const row of data.tracks.slice(0, MAX_QUEUE)) {
      const title = words(row?.title)
      if (!title || typeof row.library !== 'string' || !slug.test(row.library) || typeof row.id !== 'string' || !opaque.test(row.id)) return undefined
      if (row.kind !== undefined && row.kind !== 'video') return undefined
      tracks.push({ library: row.library, id: row.id, title, ...(row.kind === 'video' && { kind: 'video' }), ...(words(row.artist) && { artist: words(row.artist) }), ...(words(row.album) && { album: words(row.album) }) })
    }
    if (!tracks.length) return undefined
    return { tracks, at: Number.isSafeInteger(data.at) && data.at >= 0 && data.at < tracks.length ? data.at : 0,
      seconds: typeof data.seconds === 'number' && data.seconds > 0 && data.seconds < 86400 ? data.seconds : 0 }
  } catch { return undefined }
}

export class MusicPlayer {
  readonly queue: MusicQueue
  readonly settings: MusicPreferences = { ...defaultMusicPreferences }
  /** What to tell the listener, in words. */
  message = ''
  roomNotice: () => string = () => 'Join a private room to play music'
  #host: PlayerHost
  #decks: [Deck, Deck]
  #on = 0
  #turn = 0
  #credentials?: { origin: string; bearer: string }
  #account = ''
  #accountReady = false
  #wanted = false
  #loading = false
  #waiting?: { seconds: number }
  #finished = false
  /** Listening along. `alone`: they have gone, and the track goes on to its end. */
  #lead?: Lead & { alone?: boolean }
  /** What waits meanwhile. */
  #own: { tracks: Track[]; at: number; seconds: number } = { tracks: [], at: -1, seconds: 0 }
  /** Paused here, while theirs goes on. */
  #resting = false
  #refused = ''
  /** How long a jump takes on this device, learned from the last ones; when to look again; and how many have been made for this track. */
  #jump = { costs: 0.1, look: 0, made: 0 }
  #drifts: number[] = []
  /** The listener has chosen something of their own, or stopped. */
  onPart: () => void = () => {}
  #holds = new Set<string>()
  #heldPlaying = false
  #carry = -Infinity
  #station?: Station
  #picking?: Promise<void>
  #found = new WeakSet<Track>()
  #keepGoing = true
  #failures = 0
  #savedAt = 0
  #saved = ''
  #levels: LevelMemory
  #general = new Map<string, boolean>()
  #listeners = new Set<() => void>()
  #progress = new Set<(track: Track, seconds: number, duration: number) => void>()
  #ticker?: ReturnType<typeof setInterval>
  #mix = new RoomAudioMix()
  #duck = 1
  // The graph both elements run through once the browser lets it start.
  #context?: AudioContext
  #bus?: GainNode
  #volume?: GainNode
  #ear?: AnalyserNode
  #samples = new Float32Array(2048)

  video?: { open(track: Track): Promise<void>; close(): void; toggle(): boolean; status?(track: Track): 'playing' | 'paused' | undefined }
  get visibleQueue() { return this.queue.tracks.flatMap((track, index) => this.queue.allowed(track) ? [{ track, index }] : []) }
  videoEnded(library: string, id: string) {
    const on = this.queue.current
    if (on?.kind !== 'video' || on.library !== library || on.id !== id || !this.queue.allowed(on)) return false
    const next = this.queue.next(true)
    if (next !== undefined) void this.#go(next)
    return true
  }

  constructor(host: PlayerHost) {
    this.#host = host
    this.queue = new MusicQueue(host.random)
    this.queue.allowed = track => this.#accountReady && !!this.#credentials && host.gate.allows(track.library)
    this.#levels = new LevelMemory(host.store)
    const deck = (audio: HTMLAudioElement): Deck => ({ audio, turn: 0, compatible: false, tries: 0, steadySince: 0, faded: 1 })
    this.#decks = [deck(host.elements[0]), deck(host.elements[1])]
    for (const own of this.#decks) {
      const { audio } = own
      audio.crossOrigin = 'use-credentials'
      audio.preload = 'none'
      audio.addEventListener('ended', () => { if (own === this.#active && own.track) void this.#ended() })
      audio.addEventListener('error', () => { if (own.track && own.url) this.#broke(own) })
      audio.addEventListener('playing', () => { if (own === this.#active) { own.steadySince = this.#now; this.#loading = false; this.#changed() } })
      // A headset put down, or a key on a keyboard, pauses the element itself.
      audio.addEventListener('pause', () => { if (own === this.#active && own.track && this.#wanted && !this.#loading && !audio.ended && !audio.error) { this.#wanted = false; this.#resting = true; this.#save(true); this.#changed() } })
    }
    this.#apply()
  }

  get #now() { return (this.#host.now ?? Date.now)() }
  get #active() { return this.#decks[this.#on]! }
  get #idle() { return this.#decks[1 - this.#on]! }

  subscribe(listener: () => void) { this.#listeners.add(listener) }
  /** Every few seconds while a track plays, and when it stops. */
  onProgress(listener: (track: Track, seconds: number, duration: number) => void) { this.#progress.add(listener) }
  #changed() { for (const listener of this.#listeners) listener() }
  #say(message: string) { this.message = message }

  // Who is listening ---------------------------------------------------------

  /** The service and the sign-in to play with. The same ones again, as after a lost connection, change nothing. */
  connect(origin: string, bearer: string) {
    if (this.#credentials?.origin === origin && this.#credentials.bearer === bearer) return
    // Another sign-in: quiet until it is known whose it is.
    if (this.#credentials) this.leave()
    this.#credentials = origin.startsWith('https:') && bearer ? { origin, bearer } : undefined
  }
  /** The room service has said whose sign-in this is. Their queue comes back; it starts by itself only if it was playing a moment ago. */
  welcome(actorId: number) {
    const origin = this.#credentials?.origin
    if (!origin || !Number.isSafeInteger(actorId) || actorId <= 0) return
    this.#accountReady = true
    const account = origin + ':' + actorId
    if (account !== this.#account) {
      if (this.#account) this.#empty()
      this.#account = account
      this.#restore()
    } else this.#judge()
    if (this.#waiting && this.queue.current && this.#now - this.#carry < CARRY_MS) void this.play()
    this.#carry = -Infinity
    this.#changed()
  }
  /** Out of the room: the sound stops and the place is kept. */
  leave() {
    if (this.#lead) this.#unfollow('')
    this.video?.close()
    const track = this.queue.current, live = !!this.#active.track
    const seconds = live ? this.#seconds : this.#waiting?.seconds ?? 0
    if (live && (this.#wanted || this.#heldPlaying)) this.#carry = this.#now
    this.#save(true)
    this.#silence()
    this.#waiting = track && (live || this.#waiting) ? { seconds } : undefined
    this.#credentials = undefined
    this.#accountReady = false
    this.#say(this.#waiting ? 'Your music waits for you' : '')
    this.#changed()
  }
  /** Signed out, or let in no longer: nothing of theirs stays on the page. */
  forget() {
    if (this.#lead) this.#unfollow('')
    this.#save(true)
    this.#empty()
    this.#credentials = undefined
    this.#account = ''
    this.#accountReady = false
    this.#changed()
  }
  #empty() { this.video?.close(); this.#silence(); this.queue.clear(); this.#waiting = undefined; this.#carry = -Infinity; this.#station = undefined; this.#saved = ''; this.#say('') }
  #silence() {
    this.#turn++
    this.#wanted = this.#loading = this.#heldPlaying = this.#finished = false
    for (const deck of this.#decks) this.#clear(deck)
    this.#on = 0
    this.#rest()
  }

  /** Let go of what may not be heard any more, such as mature audio once that is switched off. */
  #judge() {
    const { gate } = this.#host
    if (!gate.known) return
    if (this.#station && this.queue.tracks.some(track => !gate.allows(track.library))) this.#station = undefined
    if (!this.queue.tracks.every(track => gate.allows(track.library))) {
      const current = this.queue.current
      if (current && !gate.allows(current.library)) { this.#silence(); this.#waiting = undefined; if (current.kind === 'video') this.video?.close() }
      this.queue.keep(track => gate.allows(track.library) || gate.isMature(track.library))
      const spare = this.#idle
      if (spare.track && !gate.allows(spare.track.library)) this.#clear(spare)
      this.#save(true)
    }
  }
  gateChanged() { this.#judge(); this.#changed() }

  // The queue ----------------------------------------------------------------

  /** Play these from the given one. */
  playAll(tracks: readonly Track[], at = 0, seconds = 0) {
    this.#part()
    this.#station = undefined
    const chosen = tracks[at]
    if (chosen && this.queue.tracks.some(track => track.kind === 'video')) {
      const current = this.queue.tracks.findIndex(track => trackKey(track) === trackKey(chosen))
      const place = current >= 0 ? current : this.queue.add(chosen, 'next')
      if (place >= 0) return this.#go(place, { seconds })
      this.#say('The queue is full'); this.#changed(); return Promise.resolve()
    }
    this.#fill(tracks, at)
    return this.#go(this.queue.at, { seconds })
  }
  /** Put these in the queue without starting anything. */
  load(tracks: readonly Track[]) {
    this.#part()
    this.#station = undefined
    this.#silence(); this.#waiting = undefined
    this.queue.set(tracks)
    this.#save(true); this.#changed()
  }
  #fill(tracks: readonly Track[], at: number) {
    const spare = this.#idle
    if (spare.track) this.#clear(spare)
    this.queue.set(tracks, at)
  }
  add(track: Track, where: 'end' | 'next' = 'end') {
    if (!this.queue.allowed(track)) return -1
    if (this.#lead) {
      const { tracks, at } = this.#own
      if (tracks.length >= MAX_QUEUE) { this.#say('The queue is full'); this.#changed(); return -1 }
      tracks.splice(where === 'next' ? at + 1 : tracks.length, 0, { ...track })
      this.#say(track.title + ' is in your own queue, for later'); this.#changed()
      return tracks.length - 1
    }
    const place = this.queue.add(track, where)
    this.#say(place < 0 ? 'The queue is full' : where === 'next' ? track.title + ' plays next' : track.title + ' is in the queue')
    if (this.#idle.track && this.#idle.track !== this.queue.tracks[this.queue.next() ?? -1]) this.#clear(this.#idle)
    this.#save(true); this.#changed()
    return place
  }
  remove(index: number) {
    if (this.#lead || !this.queue.tracks[index] || !this.queue.allowed(this.queue.tracks[index]!)) return
    const spare = this.#idle, gone = this.queue.tracks[index]
    if (spare.track && spare.track === gone) this.#clear(spare)
    if (this.queue.remove(index)) { this.#silence(); this.#waiting = undefined; if (gone?.kind === 'video') this.video?.close() }
    this.#save(true); this.#changed()
  }
  clearQueue() { if (this.#lead) return; this.#station = undefined; for (const {index} of this.visibleQueue.reverse()) this.remove(index); this.#changed() }
  goTo(index: number) { return this.#lead ? Promise.resolve() : this.#go(index) }

  /** Shuffle through a whole library: `pick` finds one track after another. */
  async tune(station: Station) {
    const track = await station.pick()
    if (!track) return false
    this.#part()
    this.#fill([track], 0)
    this.#station = station
    void this.#go(0)
    return true
  }
  /** Whether a shuffle goes on by itself when a track ends. */
  get keepGoing() { return this.#keepGoing }
  set keepGoing(on: boolean) {
    this.#keepGoing = on
    if (on || !this.#station) return
    // What was found ahead of time is not wanted any more.
    for (let index = this.queue.tracks.length - 1; index > this.queue.at; index--) if (this.#found.has(this.queue.tracks[index]!)) this.remove(index)
  }
  #more(ahead = false) {
    const station = this.#station
    if (!station || this.#picking) return this.#picking ?? Promise.resolve()
    return this.#picking = station.pick().then(track => {
      if (!track || this.#station !== station) return
      if (ahead && !this.#keepGoing) return
      this.queue.trim()
      const place = this.queue.add(track)
      if (place >= 0) this.#found.add(this.queue.tracks[place]!)
      this.#changed()
    }, () => {}).finally(() => { this.#picking = undefined })
  }

  // Playing ------------------------------------------------------------------

  async play() {
    const { track, audio } = this.#active
    this.#heldPlaying = false
    if (this.#lead) { this.#resting = false; if (!this.#lead.alone) { await this.#wire(); this.#along(); this.#changed(); return } }
    if (this.#finished) { this.#finished = false; await this.#go(this.queue.next() ?? 0); return }
    if (!track) { const current = this.queue.current; const at = current && this.queue.allowed(current) ? this.queue.at : this.queue.next(); if (at !== undefined) await this.#go(at, { seconds: this.#waiting?.seconds ?? 0 }); return }
    this.#wanted = true
    await this.#start(this.#active, audio)
  }
  pause() {
    this.#heldPlaying = false
    if (this.#lead) this.#resting = true
    this.#halt()
    this.#save(true); this.#changed()
  }
  #halt() {
    this.#wanted = this.#loading = false
    this.#active.cancelStart?.()
    // Halfway from one track to the next: the old one is over.
    if (this.#idle.track && !this.#idle.audio.paused) this.#clear(this.#idle)
    this.#active.audio.pause()
    this.#report()
  }
  toggle() { if (this.queue.current?.kind === 'video' && this.queue.allowed(this.queue.current) && this.video?.toggle()) return; if (this.#wanted) this.pause(); else void this.play() }
  /** Nothing is on any more. The queue stays, to start again from. */
  stop() {
    // Out of somebody else's music; one's own is where it was.
    if (this.#lead) { this.#part(); return }
    this.#station = undefined
    this.#report()
    this.#silence(); this.#waiting = undefined
    this.#say(''); this.#drop(); this.#changed()
  }
  async next() {
    if (this.#lead) return
    let index = this.queue.next()
    if (index === undefined && this.#station) { await this.#more(); index = this.queue.next() }
    if (index !== undefined) await this.#go(index)
  }
  async previous() {
    if (this.#lead) return
    if (this.queue.current?.kind === 'video' && this.queue.previous() !== undefined) { await this.#go(-1, { back: true }); return }
    if (!this.#active.track || this.#seconds > 3 || this.queue.previous() === undefined) { this.seek(0); return }
    await this.#go(-1, { back: true })
  }
  seek(seconds: number) {
    if (this.#lead) return
    const { audio, track } = this.#active
    if (this.#waiting) { this.#waiting = { seconds: Math.max(0, seconds) }; this.#changed(); return }
    if (!track || !Number.isFinite(seconds)) return
    if (this.#idle.track && !this.#idle.audio.paused) this.#clear(this.#idle)
    audio.currentTime = Math.max(0, Number.isFinite(audio.duration) ? Math.min(seconds, Math.max(0, audio.duration - 0.25)) : seconds)
    if (this.#finished) { this.#finished = false; this.#wanted = false }
    this.#changed()
  }
  seekFraction(fraction: number) {
    const { duration } = this.#active.audio
    if (fraction >= 0 && fraction <= 1 && Number.isFinite(duration)) this.seek(fraction * duration)
  }

  /** Make way for something else with sound, and go on once it is over. Pressing Play meanwhile wins. */
  hold(why: string, on: boolean) {
    const before = this.#holds.size
    if (on) this.#holds.add(why); else this.#holds.delete(why)
    if (!before && this.#holds.size && this.#wanted) { this.#halt(); this.#heldPlaying = true; this.#changed() }
    else if (before && !this.#holds.size && this.#heldPlaying) void this.play()
  }
  /** Quieter while somebody speaks. */
  duck(speaking: boolean, now: number) {
    const { gain } = this.#mix.update(1, this.#wanted, speaking, now)
    if (gain !== this.#duck) { this.#duck = gain; this.#apply() }
  }

  set(change: Partial<MusicPreferences>) {
    Object.assign(this.settings, change)
    if (this.queue.shuffle !== this.settings.shuffle) { this.queue.shuffle = this.settings.shuffle; this.#remake() }
    if (this.queue.repeat !== this.settings.repeat) { this.queue.repeat = this.settings.repeat; this.#remake() }
    this.#apply()
    this.#changed()
  }
  cycleRepeat() { const order: Repeat[] = ['off', 'queue', 'track']; this.set({ repeat: order[(order.indexOf(this.settings.repeat) + 1) % order.length]! }) }
  /** Another track may follow now than the one made ready. */
  #remake() { if (this.#idle.track && this.#idle.audio.paused) this.#clear(this.#idle) }

  // Together ------------------------------------------------------------------

  /** One's own music as it is now, for others to hear along: null with nothing on, and with somebody else's. */
  shared(): { track: Track; next: Track | null; playing: boolean; position: number } | null {
    const { track, audio } = this.#active, following = this.queue.next(true)
    if (!track || this.#lead) return null
    const next = following === undefined || following === this.queue.at ? undefined : this.queue.tracks[following]
    return { track, next: next?.kind === 'video' ? null : next ?? null, playing: this.#wanted && !this.#loading && !audio.paused && !audio.seeking && audio.readyState >= 2, position: this.#seconds }
  }
  get following() { return !!this.#lead }
  /** Hear somebody else's music with them, from here on; their own waits. Again with every change of theirs, and null to go back. */
  follow(lead: Lead | null) {
    if (!lead) { if (this.#lead) this.#unfollow(this.#own.tracks.length ? 'Your own music waits for you' : ''); return }
    if (!this.#lead) {
      this.#save(true)
      this.#own = { tracks: this.queue.tracks.map(track => ({ ...track })), at: this.queue.at, seconds: this.#active.track ? this.#seconds : this.#waiting?.seconds ?? 0 }
      this.#lead = lead
      this.#silence(); this.queue.clear(); this.#waiting = this.#station = undefined
      this.#resting = false; this.#refused = ''; this.#say('')
    } else this.#lead = lead
    this.#beat(); this.#along(); this.#changed()
  }
  /** Whose music it was has gone. The track goes on to its end. */
  finishAlone() {
    if (!this.#lead) return
    this.#pace(1)
    if (!this.#active.track || this.#resting || this.#loading) { this.follow(null); return }
    const { queue } = this, spare = this.#idle
    if (spare.track && spare.audio.paused) this.#clear(spare)
    while (queue.tracks.length > queue.at + 1) queue.remove(queue.at + 1)
    this.#lead = { ...this.#lead, next: null, alone: true }; this.#changed()
  }
  #unfollow(message: string) {
    const { tracks, at, seconds } = this.#own
    this.#pace(1); this.#silence()
    this.#lead = undefined; this.#own = { tracks: [], at: -1, seconds: 0 }
    this.queue.set(tracks, at); this.#waiting = tracks.length ? { seconds } : undefined
    this.#say(message); this.#judge(); this.#changed()
  }
  /** Something of their own instead. */
  #part() { if (!this.#lead) return; this.#unfollow(''); this.onPart() }
  #pace(rate: number) { const { audio } = this.#active; if (Math.abs((audio.playbackRate || 1) - rate) > 0.001) audio.playbackRate = rate }

  /** What they hear, here too: the same track, going or not, and at the same place. */
  #along() {
    const lead = this.#lead
    if (!lead || lead.alone || !this.#credentials) return
    const { track } = lead, key = track && trackKey(track), { queue } = this
    if (!track || !this.#host.gate.allows(track.library)) {
      if (this.#active.track) { this.#silence(); queue.clear(); this.#beat() }
      this.#say(track ? lead.by + ' plays something that is switched off here' : lead.by + ' plays something that is not in your library')
      return
    }
    if (this.#refused === key) return
    const should = lead.playing && !this.#resting && !this.#holds.size
    if (!queue.current || trackKey(queue.current) !== key || !this.#active.track) {
      const ready = queue.tracks.findIndex((row, place) => place > queue.at && trackKey(row) === key), at = lead.position(), { audio } = this.#active
      this.#refused = ''; this.#drifts = []; this.#jump.made = 0; this.#jump.look = this.#now + 600
      if (ready < 0) queue.set([track])
      // Theirs has just begun, and lies over the end of the last one as it does there.
      const left = this.#active.track && Number.isFinite(audio.duration) ? audio.duration - audio.currentTime : 0, cross = ready >= 0 && at < 4 && left > 0.5 && left < this.settings.crossfade + 2 ? Math.min(left, this.settings.crossfade) : 0
      void this.#go(Math.max(0, ready), { seconds: at > 4 ? at + 0.3 : 0, cross })
      if (!should) this.#wanted = false
      return
    }
    const following = queue.tracks[queue.at + 1], spare = this.#idle, wants = lead.next && this.#host.gate.allows(lead.next.library) ? lead.next : null
    if ((following && trackKey(following)) !== (wants ? trackKey(wants) : undefined)) {
      if (spare.track && spare.audio.paused) this.#clear(spare)
      while (queue.tracks.length > queue.at + 1) queue.remove(queue.at + 1)
      if (wants) queue.add(wants)
    }
    const { audio } = this.#active, target = lead.position()
    if (!should) {
      if (this.#wanted) this.#halt()
      if (!lead.playing && audio.readyState > 0 && !audio.seeking && Math.abs(audio.currentTime - target) > 0.1) audio.currentTime = target
      return
    }
    if (this.#loading || !this.#active.url) return
    // The next one ready in good time, for theirs may come sooner than its end.
    const up = queue.tracks[queue.at + 1]
    if (up && !spare.track && audio.currentTime > 3) this.#open(spare, up, 0)
    if (audio.ended || !this.#wanted) {
      if (audio.duration > 0 && target > audio.duration - 0.5) return
      if (Math.abs(audio.currentTime - target) > NEARLY) audio.currentTime = target + this.#jump.costs
      this.#wanted = true; this.#jump.look = this.#now + 600; this.#jump.made = 0; this.#drifts = []
      void this.#start(this.#active, audio)
      return
    }
    this.#steer(audio, target)
  }
  #steer(audio: HTMLAudioElement, target: number) {
    const jump = this.#jump, drifts = this.#drifts
    if (audio.paused || audio.seeking || audio.readyState < 3 || this.#now < jump.look || (audio.duration > 0 && target > audio.duration - 0.3)) return
    drifts.push(target - audio.currentTime); if (drifts.length > 3) drifts.shift()
    if (drifts.length < 2) return
    // The middle one of the last three: one late reading is no reason to move.
    const off = [...drifts].sort((a, b) => a - b)[drifts.length >> 1]!, far = Math.abs(off)
    if (far > FAR || (far > NEARLY && jump.made < 3)) {
      // What the last jump missed by, the next one allows for.
      if (jump.made && far < 1) jump.costs = Math.max(0, Math.min(1, jump.costs + off))
      jump.made++; jump.look = this.#now + 900; drifts.length = 0
      this.#pace(1); audio.currentTime = target + jump.costs
      return
    }
    this.#pace(far < TOGETHER ? 1 : 1 + Math.sign(off) * Math.min(0.05, far / 2))
  }

  get playing() { return this.#wanted }
  get #seconds() { const { currentTime } = this.#active.audio; return Number.isFinite(currentTime) ? currentTime : 0 }

  view(): PlayerView {
    const { track, audio } = this.#active, waiting = !track && !!this.#waiting, lead = this.#lead
    if (lead) return { with: lead.by, track: track ?? lead.track ?? undefined, running: this.#wanted, loading: this.#loading, waiting: false, held: this.#heldPlaying, position: track ? this.#seconds : 0, duration: track && Number.isFinite(audio.duration) ? audio.duration : 0, index: 0, count: 0, previous: false, next: false }
    return { track: track ?? (waiting ? this.queue.current : undefined), running: this.#wanted, loading: this.#loading, waiting, held: this.#heldPlaying,
      position: waiting ? this.#waiting!.seconds : track ? this.#seconds : 0, duration: track && Number.isFinite(audio.duration) ? audio.duration : 0,
      index: this.visibleQueue.findIndex(row => row.index === this.queue.at), count: this.visibleQueue.length, previous: this.queue.previous() !== undefined || this.#seconds > 3,
      next: this.queue.next() !== undefined || !!this.#station, station: this.#station?.name }
  }
  /** The open track with the grant that plays it, for the hero stage to play along to. */
  get open() { const { track, url } = this.#active; return track && url ? { id: trackKey(track), title: track.title, url } : null }

  /** What the Resonance Engine may listen to now: one steady source, whichever element is playing. */
  heard(): { element: HTMLAudioElement; node?: AnalyserNode; position: number; piece: string } | null {
    const { audio, track } = this.#active
    if (this.#volume && (this.settings.muted || this.settings.volume <= 0)) return null
    return { element: audio, node: this.#volume && this.#context?.state === 'running' ? this.#ear : undefined, position: audio.currentTime, piece: track ? trackKey(track) : audio.currentSrc }
  }

  // One track to the next ----------------------------------------------------

  async #go(index: number, { seconds = 0, cross = 0, back = false }: { seconds?: number; cross?: number; back?: boolean } = {}): Promise<void> {
    const track = back ? this.queue.tracks[this.queue.previous() ?? -1] : this.queue.tracks[index]
    if (!track || !this.#credentials || !this.#accountReady) { if (track) this.#say(this.roomNotice()); this.#changed(); return }
    if (!this.#host.gate.allows(track.library)) { this.#say('That track is not open to you right now'); this.#changed(); return }
    if (track.kind === 'video') {
      if (this.#lead || !this.video) return
      this.#report(); this.#silence(); this.#waiting = undefined
      if (back) this.queue.back(); else this.queue.go(index)
      this.#save(true); this.#changed()
      await this.video.open(track)
      return
    }
    if (!this.#lead) this.video?.close()
    const turn = ++this.#turn
    this.#report()
    if (back) this.queue.back(); else this.queue.go(index)
    this.#wanted = this.#loading = true
    this.#say('Opening music…')
    this.#heldPlaying = this.#finished = false
    this.#waiting = undefined
    const from = this.#active, spare = this.#idle
    const to = from.track ? spare : from
    if (to !== from) {
      if (cross <= 0) this.#fade(from, 0, CUT, true)
      this.#on = 1 - this.#on
    }
    if (to.track !== track || seconds > 0 || !to.ready) { this.#clear(to); this.#open(to, track, seconds) }
    this.#changed()
    const loaded = await to.ready!
    if (turn !== this.#turn) return
    if (loaded !== 'ready') { this.#lost(track, loaded); return }
    if (!this.#wanted) { this.#loading = false; if (to !== from) this.#clear(from); this.#changed(); return }
    if (cross > 0 && to !== from) { this.#fade(from, 0, cross, true); this.#fade(to, 1, cross, false, 0) }
    else this.#fade(to, 1)
    await this.#start(to, to.audio)
    this.#save(true)
  }
  async #start(deck: Deck, audio: HTMLAudioElement) {
    deck.cancelStart?.()
    const { turn } = deck
    let cancel!: () => void
    const stopped = new Promise<'stopped'>(done => { cancel = () => done('stopped') })
    deck.cancelStart = cancel
    let timer: ReturnType<typeof setTimeout> | undefined
    const ready = () => deck.turn === turn && deck.cancelStart === cancel && this.#wanted
    this.#loading = true
    this.#say('Waiting for audio…')
    this.#beat()
    this.#apply()
    try {
      // Make the first attempt during the Play press. Do not wait for the
      // Web Audio graph to wake up and lose the headset's user activation.
      const playing = audio.play()
      this.prepare()
      this.#changed()
      const shared = this.#lead && !this.#lead.alone
      const timeout = this.#host.startTimeoutMs ?? (shared ? SHARED_START_TIMEOUT_MS : START_TIMEOUT_MS)
      const deadline = new Promise<'deadline'>(done => { timer = setTimeout(() => done('deadline'), timeout) })
      const result = await Promise.race([playing, stopped, deadline])
      if (result === 'stopped' || !ready()) return
      this.#loading = false
      if (result === 'deadline') {
        this.#wanted = false
        if (this.#lead) this.#resting = true
        audio.pause()
        this.#say('Audio is slow to start. Press Play to retry.')
      } else this.#say('')
    } catch (error) {
      if (!ready() || audio.error) return
      this.#wanted = this.#loading = false
      if (this.#lead) this.#resting = true
      this.#say((error as Error)?.name === 'NotAllowedError'
        ? 'Ready. Press Play to enable audio.'
        : 'Audio could not start. Press Play to retry.')
    } finally {
      clearTimeout(timer)
      if (deck.cancelStart === cancel) deck.cancelStart = undefined
      this.#changed()
    }
  }

  #clear(deck: Deck) {
    deck.turn++
    deck.cancelStart?.()
    deck.cancelStart = undefined
    clearTimeout(deck.renewal); clearInterval(deck.fader)
    const { grant, track, level, audio } = deck
    if (track && level?.learned !== undefined) this.#levels.set(track.id, level.learned)
    deck.track = deck.grant = deck.url = deck.ready = deck.level = undefined
    deck.compatible = false; deck.tries = 0
    if (!audio.paused) audio.pause()
    if (audio.hasAttribute('src')) { audio.removeAttribute('src'); audio.load() }
    if (grant) void grant.close().catch(() => {})
    this.#fade(deck, 1)
  }
  #open(deck: Deck, track: Track, seconds: number, compatible = false) {
    deck.track = track
    deck.level ??= new TrackLevel(this.#levels.get(track.id))
    deck.ready = this.#fetch(deck, track, seconds, compatible)
  }
  /** Ask for a track and hand it to the element. A busy or silent service is asked again before giving up. */
  async #fetch(deck: Deck, track: Track, seconds: number, compatible: boolean): Promise<Loaded> {
    const { turn, audio } = deck, credentials = this.#credentials
    if (!credentials) return 'refused'
    for (let attempt = 0; ; attempt++) {
      const grant = this.#host.grant(credentials.origin, credentials.bearer)
      try {
        const opened = await grant.open(track.library, track.id, compatible)
        if (deck.turn !== turn) { void grant.close().catch(() => {}); return 'gone' }
        if (!opened.mime.startsWith('audio/') || !audio.canPlayType(opened.mime)) {
          void grant.close().catch(() => {})
          // The room service can make some formats playable, where that is set up.
          if (!compatible && opened.fallbackAvailable) { compatible = true; continue }
          return 'unsupported'
        }
        const { grant: old } = deck
        if (old) void old.close().catch(() => {})
        deck.grant = grant; deck.url = opened.url; deck.compatible = compatible
        audio.preload = 'auto'
        audio.src = opened.url
        if (seconds > 0) audio.currentTime = seconds
        this.#renew(deck, opened.expiresAt)
        return 'ready'
      } catch (error) {
        if (deck.turn !== turn) return 'gone'
        if (mediaRefused(error)) return 'refused'
        if (attempt >= 2 || (error as Error)?.name === 'TimeoutError') return 'failed'
        await wait(1.2 * (attempt + 1))
        if (deck.turn !== turn) return 'gone'
      }
    }
  }
  #renew(deck: Deck, expiresAt: number) {
    clearTimeout(deck.renewal)
    const { grant } = deck
    const soon = (ms: number) => { deck.renewal = setTimeout(async () => {
      if (!grant || deck.grant !== grant) return
      try { const until = await grant.renew(); if (deck.grant === grant) this.#renew(deck, until) }
      catch (error) {
        if (deck.grant !== grant) return
        if (mediaRefused(error)) { if (deck === this.#active) void this.#mend(deck); else this.#clear(deck) }
        else soon(10_000)
      }
    }, ms) as unknown as number }
    soon(Math.max(1000, expiresAt - Date.now() - 120_000))
  }

  /** The element gave up on its file. */
  #broke(deck: Deck) {
    if (deck !== this.#active) { this.#clear(deck); return }
    void this.#mend(deck)
  }
  /** Open the same track again where it was: the connection was lost, the service restarted, or the grant ran out in a sleeping headset. */
  async #mend(deck: Deck) {
    const { track, audio } = deck
    if (!track) return
    // It had played well for a while: this is a new trouble, not the same one.
    if (deck.steadySince && this.#now - deck.steadySince > 15_000) deck.tries = 0
    const seconds = this.#seconds, code = audio.error?.code ?? 0, attempt = deck.tries++
    deck.steadySince = 0
    if (attempt >= RETRIES.length || (attempt >= 2 && (code === 3 || code === 4) && seconds === 0)) { this.#lost(track, code === 3 || code === 4 ? 'unsupported' : 'failed'); return }
    const { turn } = deck
    this.#loading = this.#wanted
    if (attempt) this.#say('Getting back to your music…')
    this.#changed()
    await wait(RETRIES[attempt]!)
    if (deck.turn !== turn || deck !== this.#active) return
    this.#open(deck, track, seconds, deck.compatible || (attempt === 1 && code >= 3))
    const loaded = await deck.ready!
    if (deck.turn !== turn || deck !== this.#active) return
    if (loaded === 'ready') { if (this.#wanted) await this.#start(deck, audio); else { this.#loading = false; this.#changed() } }
    else if (loaded === 'failed') void this.#mend(deck)
    else this.#lost(track, loaded)
  }
  /** This track will not play. Go on to the next, unless they all fail. */
  #lost(track: Track, why: Loaded) {
    if (why === 'gone') return
    this.#clear(this.#active)
    this.#loading = false
    // The others go on; their next one may do again.
    if (this.#lead) this.#refused = trackKey(track)
    const message = why === 'unsupported' ? track.title + ' is in a format this browser cannot play' : why === 'refused' ? 'You cannot open ' + track.title + ' right now' : track.title + ' did not answer'
    if (this.#lead) { this.#say(message); this.#changed(); return }
    const next = this.queue.next()
    if (this.#wanted && ++this.#failures < FAILURES && next !== undefined && next !== this.queue.at) {
      void this.#go(next).then(() => { if (!this.message) this.#say(message); this.#changed() })
      return
    }
    this.#failures = 0
    this.#silence(); this.#waiting = { seconds: 0 }
    this.#say(message); this.#changed()
  }

  async #ended() {
    this.#report()
    if (this.#lead) { if (this.#lead.alone) this.follow(null); return }
    const next = this.queue.next(true)
    if (next !== undefined && next === this.queue.at) {
      this.#active.audio.currentTime = 0
      await this.#start(this.#active, this.#active.audio)
      return
    }
    if (next !== undefined) { await this.#go(next); return }
    if (this.#station && this.#keepGoing) {
      const turn = this.#turn
      await this.#more()
      if (turn !== this.#turn) return
      const found = this.queue.next()
      if (found !== undefined) { await this.#go(found); return }
    }
    this.#wanted = false; this.#finished = true
    this.#say('That was the last one'); this.#save(true); this.#changed()
  }

  #beat() { this.#ticker ??= setInterval(() => this.tick(), TICK_MS) }
  #rest() { clearInterval(this.#ticker); this.#ticker = undefined }
  /** A few times a second while music is on. */
  tick() {
    const deck = this.#active, { audio, track } = deck
    if (this.#lead && !this.#lead.alone) { if (track && this.#wanted) this.#listen(); this.#along(); if (this.#now - this.#savedAt > SAVE_MS) { this.#savedAt = this.#now; this.#report() } return }
    if (!track || !this.#wanted) { if (!this.#idle.track || this.#idle.audio.paused) this.#rest(); return }
    this.#listen()
    if (audio.currentTime > 5) this.#failures = 0
    const left = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration - audio.currentTime : Infinity
    const crossfade = this.settings.crossfade, spare = this.#idle
    const following = this.queue.next(true)
    if (left < READY_AHEAD + crossfade && following === undefined && this.#station && this.#keepGoing) void this.#more(true)
    const next = following === undefined || following === this.queue.at ? undefined : this.queue.tracks[following]
    if (next && next.kind !== 'video' && left < READY_AHEAD + crossfade && !spare.track && this.#credentials && this.#host.gate.allows(next.library)) this.#open(spare, next, 0)
    // Laid over each other, but never where one runs on into the next on its own record, and never over most of a short one.
    const over = Math.min(crossfade, audio.duration / 4)
    if (next && over > 0 && left <= over && left > 0.3 && spare.track === next && spare.audio.readyState >= 3 && !this.queue.joined(track, next)) { void this.#go(following!, { cross: left }); return }
    if (this.#now - this.#savedAt > SAVE_MS) { this.#save(); this.#report() }
  }
  #report() {
    const { track, audio } = this.#active
    if (track && audio.currentTime > 0) for (const listener of this.#progress) listener(track, audio.currentTime, audio.duration)
  }

  // Sound --------------------------------------------------------------------

  /** Start the graph, once the browser allows it. Until then, or without Web Audio, the elements play by themselves. */
  async #wire() {
    try {
      this.#context ??= this.#host.context ? this.#host.context() : typeof AudioContext === 'undefined' ? undefined : new AudioContext()
      const context = this.#context
      if (!context) return
      if (context.state !== 'running') await Promise.race([context.resume(), wait(1)])
      if (context.state !== 'running' || this.#bus) return
      const bus = context.createGain(), volume = context.createGain(), ear = quickEar(context.createAnalyser())
      volume.gain.value = 0
      bus.connect(volume); volume.connect(context.destination); bus.connect(ear)
      for (const deck of this.#decks) {
        const source = context.createMediaElementSource(deck.audio), loud = context.createGain(), fade = context.createGain()
        // Loudness as people hear it: the lowest rumble left out, the highs a little up.
        const low = context.createBiquadFilter(), high = context.createBiquadFilter(), meter = context.createAnalyser()
        low.type = 'highpass'; low.frequency.value = 38; high.type = 'highshelf'; high.frequency.value = 1500; high.gain.value = 4
        meter.fftSize = this.#samples.length
        source.connect(loud); loud.connect(fade); fade.connect(bus)
        source.connect(low); low.connect(high); high.connect(meter)
        fade.gain.value = deck.faded
        Object.assign(deck, { source, loud, fade, meter })
      }
      this.#bus = bus; this.#volume = volume; this.#ear = ear
      // A headset taken off, or a call, can stop the graph under the music.
      context.addEventListener('statechange', () => { if (this.#wanted && context.state !== 'running') void context.resume().catch(() => {}); this.#apply() })
      this.#apply()
    } catch { /* The elements go on by themselves. */ }
  }
  /** Prepare sound from a trusted gesture, without starting or selecting a track. */
  prepare() { void this.#wire() }

  /** Wake the graph after the page slept. */
  wake() { if (this.#wanted && this.#context && this.#context.state !== 'running') void this.#context.resume().catch(() => {}) }

  /** Hear how loud the track is, and bring it to where the others are. */
  #listen() {
    const deck = this.#active
    if (deck.meter && deck.level && this.#context?.state === 'running' && !deck.audio.paused) {
      deck.meter.getFloatTimeDomainData(this.#samples)
      deck.level.hear(this.#samples, TICK_MS / 1000)
      this.#apply()
    }
  }
  #gainOf(deck: Deck) { return this.settings.even && deck.level ? toGain(deck.level.db) : 1 }
  #apply() {
    const { volume, muted } = this.settings
    const context = this.#context
    if (this.#volume && context) {
      const now = context.currentTime
      this.#volume.gain.setTargetAtTime(muted ? 0 : volume * this.#duck, now, 0.04)
      for (const deck of this.#decks) { deck.audio.volume = 1; deck.audio.muted = false; deck.loud!.gain.setTargetAtTime(this.#gainOf(deck), now, 0.08) }
    } else for (const deck of this.#decks) { deck.audio.muted = muted; deck.audio.volume = Math.max(0, Math.min(1, volume * this.#duck * deck.faded)) }
  }
  /** Bring a deck to silence or to full, at once or over some seconds; `over` empties it afterwards. */
  #fade(deck: Deck, to: number, seconds = 0, over = false, from = deck.fade ? deck.fade.gain.value : deck.faded) {
    clearInterval(deck.fader)
    const { turn } = deck, done = () => { if (over && deck.turn === turn) this.#clear(deck) }
    if (deck.fade && this.#context) {
      const { gain } = deck.fade, now = this.#context.currentTime
      gain.cancelScheduledValues(now)
      deck.faded = to
      if (seconds <= 0) { gain.setValueAtTime(to, now); done(); return }
      // A browser that still counts an earlier curve as running refuses a second one: then in one step.
      try { gain.setValueCurveAtTime(curve(from, to), now, seconds) } catch { gain.value = to }
      deck.fader = setTimeout(done, seconds * 1000 + 60) as unknown as number
      return
    }
    if (seconds <= 0) { deck.faded = to; this.#apply(); done(); return }
    const began = this.#now, points = curve(from, to)
    deck.fader = setInterval(() => {
      const t = Math.min(1, (this.#now - began) / (seconds * 1000))
      deck.faded = points[Math.round(t * (points.length - 1))]!
      this.#apply()
      if (t >= 1) { clearInterval(deck.fader); done() }
    }, 50) as unknown as number
  }

  // The place ----------------------------------------------------------------

  /** Keep the queue and the place on this device, for the account that is signed in. Mature tracks are left out. */
  #save(whole = false) {
    if (!this.#account || this.#lead) return
    this.#savedAt = this.#now
    const { store } = this.#host
    const current = this.queue.current, tracks = this.queue.tracks.filter(track => this.#plain(track.library))
    const key = QUEUE_KEY + this.#account
    try {
      if (!tracks.length) { store?.removeItem(key); return }
      if (!this.#active.track && !this.#waiting && !whole) return
      const at = Math.max(0, current ? tracks.indexOf(current) : 0)
      const seconds = current && tracks[at] === current ? Math.floor(this.#waiting?.seconds ?? this.#seconds) : 0
      const saved = JSON.stringify({ version: 1, at, seconds, tracks })
      if (saved !== this.#saved) { this.#saved = saved; store?.setItem(key, saved) }
    } catch { /* storage full or blocked */ }
  }
  // Asked while the libraries are known, and remembered for when they are not: on the way out of a room.
  #plain(library: string) {
    const { gate } = this.#host
    if (gate.known) this.#general.set(library, !gate.isMature(library))
    return this.#general.get(library) === true
  }
  /** Stopped on purpose: nothing to go on with next time. */
  #drop() { this.#saved = ''; try { if (this.#account) this.#host.store?.removeItem(QUEUE_KEY + this.#account) } catch { /* storage blocked */ } }
  #restore() {
    let saved: ReturnType<typeof parseSavedQueue>
    try { saved = parseSavedQueue(this.#host.store?.getItem(QUEUE_KEY + this.#account) ?? null) } catch { return }
    if (!saved) return
    this.queue.set(saved.tracks, saved.at)
    this.#waiting = { seconds: saved.seconds }
    this.#judge()
    if (!this.queue.current) this.#waiting = undefined
    else this.#say('Where you left off')
  }
  /** The page is going away. */
  close() { this.#save(true); this.#report() }
}
