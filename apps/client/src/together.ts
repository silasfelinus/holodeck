// Listening together (Conductor resonance-worlds t-024, docs/visiting-together.md): this
// page's end of it. Whoever plays for the room says which track, whether it runs and where it
// is; everybody else's player follows that on their own copy, by the room service's clock.
// The parts of the song and the rare events of a world come the same way. Pure but for its
// hooks, so two of them can be tested against each other without a page.
import { MediaClock } from './mediaClock.ts'
import { trackOf } from './mediaLibrary.ts'
import { trackKey } from './musicQueue.ts'
import type { Track } from './musicQueue.ts'
import type { MusicPlayer } from './musicPlayer.ts'
import { songAt } from '../../../packages/scene-protocol/together.ts'
import type { SongCommand, SongEvent, SongNow, SongState, SongTrack } from '../../../packages/scene-protocol/together.ts'
import type { SongCompany } from '../../../packages/resonance/engine.ts'
import type { RareCompany, RareDirector } from '../../../packages/resonance/rare.ts'

export type TogetherHooks = {
  send(command: SongCommand): boolean
  player: Pick<MusicPlayer, 'shared' | 'follow' | 'finishAlone' | 'following' | 'onPart' | 'view'>
  changed(): void
  /** Monotonic milliseconds. */
  now?: () => number
  nonce?: () => string
}
export type TogetherAction = 'share' | 'end' | 'join' | 'leave'
/** The one button there is for it, and the line beside it. */
export type TogetherView = { action: TogetherAction | null; label: string; line: string; /** Heard together just now. */ on: boolean; by: string }
type Open = Extract<SongEvent, { type: 'song-open' }>['open']

/** Milliseconds between two questions for the time: a few at once to begin with, then now and then. */
const PINGS = { first: 6, soon: 160, on: 5000, idle: 30_000 }
/** How far theirs may be from where it was said to be, in seconds, before that is said again. */
const DRIFT = 0.05
/** Whoever loads the page again, or falls out of the room for a moment, finds the others where they were. */
const BACK_MS = 90_000
const local = (track: SongTrack | null): Track | null => track && trackOf(track.libraryId, track.itemId, track.name, track)
const refOf = (track: Track) => ({ libraryId: track.library, itemId: track.id })
const nonce = () => crypto.randomUUID().replaceAll('-', '')

/** The card in front of somebody in a headset when music begins for the room. */
export const SONG_CARD = { width: 1024, height: 256 } as const
export function paintSong(c: CanvasRenderingContext2D, by: string) {
  const { width, height } = SONG_CARD
  c.clearRect(0, 0, width, height)
  c.fillStyle = '#1b1238'; c.beginPath(); c.roundRect(8, 8, width - 16, height - 16, 40); c.fill(); c.lineWidth = 8; c.strokeStyle = '#ffb3f0'; c.stroke()
  c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillStyle = '#ffffff'; c.font = 'bold 60px sans-serif'; c.fillText(by + ' plays music for the room', width / 2, 100, 940)
  c.fillStyle = '#e3c8ff'; c.font = '42px sans-serif'; c.fillText('Point here and pull to listen along', width / 2, 184, 940)
}

export class Together {
  private readonly hooks: TogetherHooks
  private readonly now: () => number
  private readonly clock = new MediaClock()
  private live = false
  /** The room service answers about songs: one from before this does not, and is asked nothing more. */
  private known = false
  private open: Open = null
  private state: SongState | null = null
  private wants: 'share' | 'join' | null = null
  /** Whose music it was, and until when it is gone on with by itself. */
  private last = { by: '', until: -Infinity }
  private asked = { nonce: '', at: 0 }
  private pings = 0
  private pingAt = 0
  private world: string | null = null
  private told: SongNow | null = null
  private toldAt = -Infinity
  private nothing = 0
  private off = 0
  private readonly worlds = new Map<string, RareDirector>()
  constructor(hooks: TogetherHooks) {
    this.hooks = hooks; this.now = hooks.now ?? (() => performance.now())
    hooks.player.onPart = () => { this.last.until = -Infinity; if (this.wants === 'join') { this.end(); this.wants = null } }
  }

  /** The line to the room is there; whoever was in the middle of something goes on with it. */
  connected() {
    if (this.live) return
    this.live = true; this.known = false; this.clock.clear(); this.pings = 0; this.pingAt = 0
    this.hooks.send({ type: 'song-watch' })
    this.hooks.changed()
  }
  /** It is gone, for a moment or for good. */
  gone(forGood = false) {
    if (this.state && !this.state.mine) { this.last = { by: this.open?.by ?? '', until: this.now() + BACK_MS }; this.hooks.player.finishAlone() }
    this.live = false; this.open = null; this.state = null; this.told = null; this.toldAt = -Infinity; this.world = null
    if (forGood) { this.wants = null; this.last.until = -Infinity }
    this.hooks.changed()
  }
  private end() { if (this.state || this.wants) this.hooks.send({ type: 'song-leave' }); this.state = null; this.told = null; this.world = null; this.hooks.changed() }

  receive(event: SongEvent) {
    if (event.type === 'song-clock') { if (event.nonce === this.asked.nonce) { this.clock.sample(this.asked.at, this.now(), event.at); this.asked.nonce = '' } return }
    if (event.type === 'song-call') { if (this.world !== null) this.worlds.get(this.world)?.invite(); return }
    if (event.type === 'song-open') {
      this.open = event.open; this.known = true
      if (this.open && !this.open.mine && !this.wants && this.open.by === this.last.by && this.now() < this.last.until) this.wants = 'join'
      if (this.open && !this.open.mine && this.wants === 'share') this.wants = null
      // Nobody plays now. Whoever did may be back in a moment, and somebody else is another matter.
      if (!this.open && this.wants === 'join' && !this.state) this.wants = null
      if (this.wants === 'join' && this.open && !this.state) this.join()
    } else if (event.type === 'song-left') {
      const was = this.state
      this.state = null; this.told = null; this.toldAt = -Infinity
      if (was && !was.mine) { this.last = { by: this.open?.by ?? '', until: this.now() + BACK_MS }; this.wants = null; this.hooks.player.finishAlone() }
    } else {
      if (!this.wants || (this.state?.id === event.id && event.revision < this.state.revision)) return
      this.state = event
      if (!event.mine) this.lead()
    }
    this.hooks.changed()
  }
  /** Refused, or somebody else was quicker. */
  refused() { if (this.state) return; this.wants = null; this.hooks.changed() }

  private lead() {
    const { state } = this
    if (!state || state.mine) return
    this.hooks.player.follow({ by: this.open?.by ?? this.last.by, track: local(state.track), next: local(state.next), playing: state.playing, position: () => { const at = this.serverNow(); return at === undefined ? state.position : songAt(state, at) } })
  }
  private join() { this.world = null; this.hooks.send({ type: 'song-join', world: null }) }
  private serverNow() { return this.clock.now(this.now()) }
  /** A moment of the service's clock on this page's. */
  private here(at: number) { const now = this.now(), theirs = this.clock.now(now); return theirs === undefined ? now : at - theirs + now }

  /** Every frame. `world` is the music world somebody is in, or null anywhere else. */
  update(world: string | null) {
    if (!this.live) return
    const now = this.now()
    if (this.known && now >= this.pingAt) {
      const first = this.pings < PINGS.first
      this.pingAt = now + (first ? PINGS.soon : this.state ? PINGS.on : PINGS.idle)
      this.asked = { nonce: (this.hooks.nonce ?? nonce)(), at: now }
      if (this.hooks.send({ type: 'song-clock', nonce: this.asked.nonce })) this.pings++
    }
    if (this.state && world !== this.world && this.hooks.send({ type: 'song-world', world })) this.world = world
    if (this.wants === 'share') this.tell(now)
  }
  /** Says how one's own music goes, whenever that is not what the others have been told. */
  private tell(now: number) {
    const own = this.hooks.player.shared(), at = this.serverNow()
    if (!own) {
      // Between two tracks there may be none for a moment; stopped, it is over for the room as well.
      this.nothing ||= now
      if (now - this.nothing > 1500) { this.nothing = 0; this.wants = null; this.end() }
      return
    }
    this.nothing = 0
    if (at === undefined || now - this.toldAt < 60) return
    const { told } = this, item = refOf(own.track), next = own.next && refOf(own.next), same = (a: typeof next, b: typeof next) => a?.libraryId === b?.libraryId && a?.itemId === b?.itemId
    const off = told ? Math.abs(own.position - songAt(told, at)) : 0
    this.off = off > DRIFT ? this.off + 1 : 0
    const news = !told || !same(told.item, item) || !same(told.next, next) || told.playing !== own.playing
    // Not every reading of a player's clock is a good one: only what is seen again is passed on.
    if (!news && !(this.off >= 4 && now - this.toldAt > (off > 0.3 ? 120 : 1000)) && (this.state || now - this.toldAt < 3000)) return
    const say: SongNow = { item, next, playing: own.playing, position: Math.max(0, own.position), at: Math.round(at) }
    if (!this.hooks.send({ type: this.state ? 'song-set' : 'song-share', ...say })) return
    this.told = say; this.toldAt = now; this.off = 0
  }

  /** The others who hear this song, for the engine, while that is what plays. */
  company(): SongCompany | null {
    const { state } = this
    if (!state?.track) return null
    return { piece: trackKey({ library: state.track.libraryId, id: state.track.itemId }), leads: state.mine, section: { count: state.section.count, at: this.here(state.section.at) } }
  }
  /** The engine has heard, for everybody, that the song moves on: at that moment of this page's clock. */
  moves(at: number) {
    const theirs = this.serverNow()
    if (this.state?.mine && theirs !== undefined) this.hooks.send({ type: 'song-move', turn: this.state.turn, at: Math.round(theirs + at - this.now()) })
  }
  /** The rare events of a world come to everybody in it at once. */
  shares(world: string, director: RareDirector) {
    if (this.worlds.get(world) === director) return
    const self = this, here = () => self.world === world && self.state?.track ? self.state : null
    const company: RareCompany = {
      get on() { return !!here() },
      get keeps() { return !!here()?.keeps },
      now() {
        const wonder = here()?.wonder, at = self.serverNow()
        return wonder && at !== undefined ? { key: wonder.id + '@' + wonder.at, id: wonder.id, seed: wonder.seed, place: wonder.place, age: (at - wonder.at) / 1000 } : null
      },
      begin(one) { self.hooks.send({ type: 'song-wonder', world, ...one }) },
      call() { self.hooks.send({ type: 'song-call' }) },
    }
    this.worlds.set(world, director); director.company = company
  }

  /** For the card and the button that tell of it: whose music it is, once for each time they start. `full` when it is nothing to be asked about. */
  get offer() { const { open } = this; return open && !open.mine ? { id: open.id, by: open.by, full: open.may !== 'yes' || this.wants === 'join' } : null }

  view(): TogetherView {
    const { open, state, live } = this, nobody: TogetherView = { action: null, label: '', line: '', on: false, by: '' }
    if (!live) return nobody
    if (this.wants === 'share') return { action: 'end', label: 'Stop for the room', on: !!state, by: '', line: !state ? 'One moment…' : !state.others ? 'The room can listen along' : state.others === 1 ? 'One person listens along' : state.others + ' people listen along' }
    if (open && !open.mine) {
      const { by, may } = open
      if (this.wants === 'join') return { action: 'leave', label: 'Listen alone', on: !!state?.track, by, line: !state || state.track ? 'Along with ' + by : by + ' plays something that is not in your library. The world goes on by itself until the next one' }
      if (may === 'account') return { ...nobody, by, line: by + ' plays music for the room. Only accounts with a library here can hear it' }
      return { action: 'join', label: 'Listen along', on: false, by, line: may === 'yes' ? by + ' plays music for the room' : by + ' plays something that is not in your library. Listen along and you hear the next one that is' }
    }
    return this.hooks.player.shared() ? { ...nobody, action: 'share', label: 'Play for the room' } : nobody
  }
  press() {
    const { action } = this.view()
    if (action === 'share') { this.wants = 'share'; this.told = null; this.toldAt = -Infinity }
    else if (action === 'join') { this.wants = 'join'; this.join() }
    else if (action === 'leave') { this.wants = null; this.last.until = -Infinity; this.end(); this.hooks.player.follow(null) }
    else if (action === 'end') { this.wants = null; this.end() }
    this.hooks.changed()
    return action !== null
  }
  /** What the page's own checks may read: the parts, what is on, and how far this player is from where it should be, in milliseconds. */
  check() {
    const { state } = this
    if (!state) return this.open ? 'open:' + this.open.may : ''
    const at = this.serverNow(), { position } = this.hooks.player.view()
    return JSON.stringify({ mine: state.mine, others: state.others, turn: state.turn, track: state.track?.name ?? null, playing: state.playing, section: state.section.count, keeps: state.keeps, wonder: state.wonder?.id ?? null, off: at === undefined || !state.track ? null : Math.round((position - songAt(state, at)) * 1000) })
  }
}
