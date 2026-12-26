// What the rare events of all worlds remember together (Conductor resonance-worlds t-023):
// when each came last, when any did, and at which place of which song. One calendar serves
// every world and outlasts a visit, so a whale in the ocean is followed by no Cat God two
// minutes later in the club, and nobody learns where in a song to wait for one. Kept on this
// device only (localStorage in the page), with songs as short sums and never by name.
import type { Resonance } from './engine.ts'

export const RARE_CALENDAR_KEY = 'holodeck.rare-events'
/** Seconds on either side of where an event began in a song that count as the same place: one chorus and the rise before it. */
export const NEAR = 30
const MAX_SONGS = 200, MAX_PLACES = 12
/** A gap between two frames longer than this was spent somewhere else, and counts in full. */
const AWAY = 5
type Store = Pick<Storage, 'getItem' | 'setItem'>
/** `fresh` until that hearing has gone by; `low` and `high` say how much of it has been heard this time, or that nobody is there. */
type Place = { at: number; fresh: boolean; low: number; high: number }

/** A song as a short sum of its name. Null for what cannot be known again: the band's own playing, and streams with a new address each time. */
export function songKey(piece: string | null | undefined): string | null {
  if (!piece || /^band-\d+$/.test(piece) || /^blob:/.test(piece)) return null
  const name = /^https?:/.test(piece) ? piece.replace(/[?#].*$/, '') : piece
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < name.length; i++) { const c = name.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

export class RareCalendar {
  /** Seconds, going on while somebody is away. */
  clock = 0
  /** What comes now is only a test of the place, and is not remembered. */
  testing = false
  private last = -Infinity
  private readonly ended = new Map<string, number>()
  private readonly songs = new Map<string, Place[]>()
  private seen: number
  private heard: { piece: string | null; key: string | null } = { piece: null, key: null }
  /** Where in which song this frame is, while there is music. */
  private here: { key: string; at: number } | null = null
  private readonly store: Store | undefined
  private readonly wall: () => number
  constructor(store?: Store, wall: () => number = Date.now) { this.store = store; this.wall = wall; this.seen = wall(); this.load() }

  /** Once a frame, by whichever world somebody is in. */
  tick(sound: Pick<Resonance, 'active' | 'piece' | 'position'>, dt: number) {
    const now = this.wall(), gap = (now - this.seen) / 1000
    this.seen = now; this.clock += gap > AWAY ? gap : dt
    const { heard } = this, piece = sound.active > 0.5 ? sound.piece : null
    if (piece !== heard.piece) { this.pass(null, 0); heard.piece = piece; heard.key = songKey(piece) }
    this.here = heard.key && Number.isFinite(sound.position) ? { key: heard.key, at: sound.position } : null
    if (this.here) this.pass(this.here.key, this.here.at)
  }
  /** Follows the music past the places of its song. One that is heard through without an event is free again the time after. */
  private pass(key: string | null, at: number) {
    const places = this.songs.get(key ?? this.heard.key ?? '')
    if (!places) return
    for (let i = places.length - 1; i >= 0; i--) {
      const p = places[i]!, inside = key !== null && Math.abs(at - p.at) <= NEAR
      // Back to before it by a step: that hearing is over, and this is another.
      if (inside && at > p.high - 3) { p.low = Math.min(p.low, at); p.high = Math.max(p.high, at); continue }
      if (p.high === -Infinity && !inside) continue
      const through = p.low <= p.at && p.high >= p.at + 3
      if (through && !p.fresh) { places.splice(i, 1); this.save(); continue }
      if (p.fresh) { p.fresh = false; this.save() }
      p.low = inside ? at : Infinity; p.high = inside ? at : -Infinity
    }
    if (!places.length) this.songs.delete(key ?? this.heard.key!)
  }
  /** Whether something rare came at this place the last time it was heard. */
  get taken(): boolean { const { here } = this; return !!here && !!this.songs.get(here.key)?.some(p => Math.abs(p.at - here.at) <= NEAR) }
  /** Seconds since one like it was over, and since any was. */
  since(id: string) { return this.clock - (this.ended.get(id) ?? -Infinity) }
  get sinceAny() { return this.clock - this.last }
  /** One begins, and is as good as over when it will be: whoever closes the page in the middle of it has seen it. */
  begins(id: string, lasts: number) {
    if (this.testing) return
    this.ended.set(id, this.last = this.clock + lasts)
    const { here, songs } = this
    if (here) {
      const places = songs.get(here.key) ?? []
      songs.delete(here.key); songs.set(here.key, [...places.filter(p => Math.abs(p.at - here.at) > NEAR), { at: here.at, fresh: true, low: here.at, high: here.at }].slice(-MAX_PLACES))
      if (songs.size > MAX_SONGS) songs.delete(songs.keys().next().value!)
    }
    this.save()
  }
  /** It is over, perhaps sooner. */
  ends(id: string) { if (this.testing) return; this.ended.set(id, this.last = this.clock); this.save() }

  private save() {
    const tenth = (n: number) => Math.round(n * 10) / 10
    try { this.store?.setItem(RARE_CALENDAR_KEY, JSON.stringify({ version: 1, at: this.seen, clock: tenth(this.clock), last: Number.isFinite(this.last) ? tenth(this.last) : null, ended: [...this.ended].map(([id, t]) => [id, tenth(t)]), songs: [...this.songs].map(([key, places]) => [key, places.map(p => Math.round(p.at))]) })) } catch { /* private browsing: kept for this visit */ }
  }
  private load() {
    try {
      const row = JSON.parse(this.store?.getItem(RARE_CALENDAR_KEY) ?? 'null'), good = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0
      if (row?.version !== 1 || !good(row.at) || !good(row.clock)) return
      this.clock = row.clock; this.seen = Math.min(this.seen, row.at)
      // Nothing lies further ahead than the longest event, whatever the file says.
      const time = (n: number) => Math.min(n, row.clock + 600)
      if (good(row.last)) this.last = time(row.last)
      for (const [id, t] of row.ended) if (typeof id === 'string' && good(t)) this.ended.set(id, time(t))
      for (const [key, places] of row.songs.slice(-MAX_SONGS)) if (typeof key === 'string' && Array.isArray(places)) this.songs.set(key, places.filter(good).slice(0, MAX_PLACES).map(at => ({ at, fresh: false, low: Infinity, high: -Infinity })))
    } catch { /* another version's, or nobody's */ }
  }
}
