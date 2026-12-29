// The one queue behind every way of playing music in Holodeck (Conductor
// resonance-worlds t-003): what is in it, which track is on, what comes next
// and what came before. Pure, so shuffle and repeat are tested without sound.
export type Track = {
  library: string
  id: string
  title: string
  artist?: string
  album?: string
  kind?: 'video'
}
export type Repeat = 'off' | 'track' | 'queue'
export const MAX_QUEUE = 500
/** An endless shuffle keeps this many tracks behind the one that is playing. */
const KEEP_BEHIND = 30

export const trackKey = (track: Pick<Track, 'library' | 'id'>) => track.library + ':' + track.id
export const trackDetail = (track: Track) => [track.artist, track.album].filter(Boolean).join(' · ')

export class MusicQueue {
  tracks: Track[] = []
  at = -1
  allowed: (track: Track) => boolean = () => true
  #shuffle = false
  #repeat: Repeat = 'off'
  // By object, not by place: removing a track must not turn one into another.
  #heard = new Set<Track>()
  #before: Track[] = []
  #next?: Track
  readonly #random: () => number
  constructor(random: () => number = Math.random) { this.#random = random }

  get current(): Track | undefined { return this.tracks[this.at] }
  get shuffle() { return this.#shuffle }
  set shuffle(on: boolean) { if (on !== this.#shuffle) { this.#shuffle = on; this.#forget() } }
  get repeat() { return this.#repeat }
  set repeat(how: Repeat) { if (how !== this.#repeat) { this.#repeat = how; this.#next = undefined } }

  /** Start the shuffle's round again from the track that is on. */
  #forget() { this.#next = undefined; this.#heard = new Set(this.current ? [this.current] : []) }

  /** A new queue, on the given track; -1 is on none of them yet. */
  set(tracks: readonly Track[], at = -1) {
    // Around the chosen one, when there are more than fit.
    const from = Math.max(0, Math.min(at - Math.floor(MAX_QUEUE / 4), tracks.length - MAX_QUEUE))
    this.tracks = tracks.slice(from, from + MAX_QUEUE).map(track => ({ ...track }))
    this.at = at < 0 ? -1 : Math.min(at - from, this.tracks.length - 1)
    this.#before = []
    this.#forget()
  }
  clear() { this.set([]) }

  /** At the end, or right after the one that is on. The place it got, or -1 when the queue is full. */
  add(track: Track, where: 'end' | 'next' = 'end') {
    if (this.tracks.length >= MAX_QUEUE) return -1
    const place = where === 'next' ? this.at + 1 : this.tracks.length
    const row = { ...track }
    this.tracks.splice(place, 0, row)
    // Asked for next, it is next, shuffled or not.
    this.#next = where === 'next' && this.current ? row : undefined
    return place
  }
  /** True when it was the track that is on. */
  remove(index: number) {
    const [gone] = this.tracks.splice(index, 1)
    if (!gone) return false
    const was = index === this.at
    if (was) this.at = -1
    else if (index < this.at) this.at--
    this.#heard.delete(gone)
    this.#before = this.#before.filter(track => track !== gone)
    if (this.#next === gone || was) this.#next = undefined
    return was
  }
  /** Keep only the tracks that pass. True when the one that is on did not. */
  keep(allowed: (track: Track) => boolean) {
    let lost = false
    for (let index = this.tracks.length - 1; index >= 0; index--) if (!allowed(this.tracks[index]!)) lost = this.remove(index) || lost
    return lost
  }

  go(index: number) {
    const track = this.tracks[index]
    if (!track) return undefined
    const from = this.current
    if (from && from !== track) this.#before.push(from)
    if (this.#before.length > MAX_QUEUE) this.#before.shift()
    this.at = index
    // A round is over once everything in it was heard.
    if (this.#shuffle && this.#heard.has(track) && this.#heard.size >= this.tracks.length) this.#heard.clear()
    this.#heard.add(track)
    this.#next = undefined
    return track
  }

  /** What follows, or undefined at the end. The answer stays the same until something changes, so it can be made ready early. */
  next(ended = false): number | undefined {
    if (!this.tracks.length) return undefined
    if (ended && this.#repeat === 'track' && this.current && this.allowed(this.current)) return this.at
    const kept = this.#next ? this.tracks.indexOf(this.#next) : -1
    if (kept >= 0 && this.allowed(this.tracks[kept]!)) return kept
    let index: number | undefined
    if (this.#shuffle && this.tracks.length > 1) {
      const places = this.tracks.flatMap((track, place) => this.allowed(track) ? [place] : [])
      let choices = places.filter(place => !this.#heard.has(this.tracks[place]!))
      if (!choices.length && this.#repeat === 'queue') choices = places.filter(place => place !== this.at)
      index = choices.length ? choices[Math.min(choices.length - 1, Math.floor(this.#random() * choices.length))] : undefined
    } else {
      const following = this.tracks.findIndex((track, place) => place > this.at && this.allowed(track))
      const first = this.#repeat === 'queue' ? this.tracks.findIndex(this.allowed) : -1
      index = following >= 0 ? following : first >= 0 ? first : undefined
    }
    this.#next = index === undefined ? undefined : this.tracks[index]
    return index
  }

  /** The one heard before this: with a shuffle the last one played, otherwise the one above. */
  previous(): number | undefined {
    while (this.#before.length) {
      const index = this.tracks.indexOf(this.#before.at(-1)!)
      if (index >= 0 && this.allowed(this.tracks[index]!)) return index
      this.#before.pop()
    }
    for (let at = this.at - 1; at >= 0; at--) if (this.allowed(this.tracks[at]!)) return at
    return undefined
  }
  back() {
    const index = this.previous()
    if (index === undefined) return undefined
    if (this.#before.at(-1) === this.tracks[index]) this.#before.pop()
    this.at = index
    this.#next = undefined
    return this.tracks[index]
  }

  /** For an endless shuffle: let go of what was played long ago. */
  trim() { while (this.at > KEEP_BEHIND) this.remove(0) }

  /** One track runs on into the next on its record: nothing should be laid over the seam. */
  joined(from: Track | undefined, to: Track | undefined) {
    if (this.#shuffle || !from?.album || !to || from.library !== to.library || from.album !== to.album) return false
    return this.tracks.indexOf(to) === this.tracks.indexOf(from) + 1
  }
}
