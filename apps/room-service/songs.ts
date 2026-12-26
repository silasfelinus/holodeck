// Whose music a room listens to together (Conductor resonance-worlds t-024): one song in each
// room, who hears it, which part of it they are in, and what goes on in each world because of
// it. It lives in memory for as long as the one whose music it is stays. Who may open which
// track is asked by the service for every listener and every track; here it is only kept.
import { randomBytes } from 'node:crypto'
import { sameSong } from '../../packages/scene-protocol/together.ts'
import type { SongNow, SongRef, SongState, SongTrack, SongWonder } from '../../packages/scene-protocol/together.ts'

type Listener = { world: string | null; /** When they came into that world. */ since: number; /** What of this track and the next they may open, as their library names it. */ open: SongTrack[] }
export type Song = SongNow & {
  readonly id: string; readonly roomId: string; readonly host: string; readonly by: string
  revision: number; turn: number; section: { count: number; at: number }
  listeners: Map<string, Listener>; wonders: Map<string, SongWonder>
}
/** How far from now a page may say something was or will be, in milliseconds. */
const NEAR = 2000
const MOST_LISTENERS = 64, MOST_WORLDS = 16
const near = (at: number, now: number) => Math.abs(at - now) <= NEAR ? at : now

export class Songs {
  readonly #rooms = new Map<string, Song>()
  of(roomId: string) { return this.#rooms.get(roomId) }
  /** Somebody's music, from now on the room's. Null when another's is. */
  share(roomId: string, host: string, by: string, now: SongNow, at: number): Song | null {
    const was = this.#rooms.get(roomId)
    if (was && was.host !== host) return null
    if (was) { this.set(was, now, at); return was }
    const song: Song = { ...now, at: near(now.at, at), id: randomBytes(16).toString('hex'), roomId, host, by, revision: 1, turn: 1, section: { count: 0, at }, listeners: new Map([[host, { world: null, since: at, open: [] }]]), wonders: new Map() }
    this.#rooms.set(roomId, song)
    return song
  }
  /** What plays now. Answers whether anybody has to be asked again what they may open. */
  set(song: Song, { item, next, playing, position, at }: SongNow, now: number) {
    const other = !sameSong(song.item, item), asks = other || !sameSong(song.next, next)
    Object.assign(song, { item, next, playing, position, at: near(at, now) }); song.revision++
    if (other) { song.turn++; song.section = { count: 0, at: now } }
    return asks
  }
  join(song: Song, peer: string, world: string | null, now: number) {
    const was = song.listeners.get(peer)
    if (was) { this.travel(song, peer, world, now); return true }
    if (song.listeners.size >= MOST_LISTENERS) return false
    song.listeners.set(peer, { world, since: now, open: [] }); song.revision++
    return true
  }
  /** Somebody goes to another world. */
  travel(song: Song, peer: string, world: string | null, now: number) {
    const listener = song.listeners.get(peer)
    if (!listener || listener.world === world) return false
    listener.world = world; listener.since = now; song.revision++
    return true
  }
  /** True when the song is over for everybody, because it was theirs. */
  leave(song: Song, peer: string) {
    if (!song.listeners.delete(peer)) return false
    song.revision++
    if (song.host !== peer) return false
    if (this.#rooms.get(song.roomId) === song) this.#rooms.delete(song.roomId)
    return true
  }
  /** What somebody may open of the tracks that were asked about. Tracks that are over by then are let go. */
  opened(song: Song, peer: string, tracks: readonly SongTrack[]) {
    const listener = song.listeners.get(peer)
    if (listener) listener.open = tracks.filter(track => sameSong(track, song.item) || sameSong(track, song.next))
  }
  #track(listener: Listener | undefined, ref: SongRef | null) { return (ref && listener?.open.find(track => sameSong(track, ref))) || null }
  hears(song: Song, peer: string) { return !!this.#track(song.listeners.get(peer), song.item) }

  /** The next part of the song begins. Only the one whose music it is hears that for all, and only of the track that is on. */
  section(song: Song, peer: string, turn: number, at: number, now: number) {
    if (peer !== song.host || turn !== song.turn || !song.playing) return false
    song.section = { count: song.section.count + 1, at: Math.max(now, near(at, now)) }; song.revision++
    return true
  }
  /** Who draws the lots in a world: whose music it is, if they are there, or else whoever has been there longest. */
  keeper(song: Song, world: string | null): string | null {
    if (world === null) return null
    let found: string | null = null, since = Infinity
    for (const [peer, listener] of song.listeners) {
      if (listener.world !== world || !this.#track(listener, song.item)) continue
      if (peer === song.host) return peer
      if (listener.since < since) { since = listener.since; found = peer }
    }
    return found
  }
  /** Something rare begins for everybody in a world: by lot, which only one may draw, or because somebody there called. One at a time. */
  wonder(song: Song, peer: string, { world, called, id, seed, place, lasts }: Omit<SongWonder, 'at'> & { world: string; called: boolean }, now: number) {
    const listener = song.listeners.get(peer)
    if (listener?.world !== world || !this.hears(song, peer) || (!called && this.keeper(song, world) !== peer) || this.#on(song, world, now)) return false
    if (!song.wonders.has(world) && song.wonders.size >= MOST_WORLDS) return false
    song.wonders.set(world, { id, seed, place, lasts, at: now }); song.revision++
    return true
  }
  #on(song: Song, world: string | null, now: number) {
    const wonder = world === null ? undefined : song.wonders.get(world)
    return wonder && now < wonder.at + wonder.lasts * 1000 ? wonder : null
  }
  /** The song as one listener is told of it. Whoever may not open the track is told of nothing in it. */
  view(song: Song, peer: string, now: number): SongState {
    const { id, roomId, revision, turn, playing, position, at, section, host, listeners } = song, listener = listeners.get(peer), track = this.#track(listener, song.item), mine = peer === host
    return { type: 'song-state', roomId, id, revision, turn, mine, track, next: this.#track(listener, song.next), ...track ? { playing, position, at, section: { ...section } } : { playing: false, position: 0, at: now, section: { count: 0, at: now } },
      keeps: !!track && this.keeper(song, listener!.world) === peer, wonder: track ? this.#on(song, listener!.world, now) : null, others: listeners.size - 1 }
  }
  clear() { this.#rooms.clear() }
}
