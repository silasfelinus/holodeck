// Listening together (Conductor resonance-worlds t-024): one person's music for everybody in
// the room who may open it themselves. The room service passes on which track, whether it runs
// and where it was at one moment of the service's own clock, that the music has moved on, and
// that something rare begins. Never sound, and nothing anybody's page has heard in it: each
// plays the file by their own sign-in and listens to it for themselves.
import { roomIdentifier } from './index.ts'

export type SongRef = { libraryId: string; itemId: string }
/** A track as the library itself names it, told only to whoever may open it. */
export type SongTrack = SongRef & { name: string; title?: string; artist?: string; album?: string }
/** Something rare that began in a world: what, when, which way it goes, and where in that world's metres it was called up. */
export type SongWonder = { id: string; seed: number; place: [number, number, number]; lasts: number; at: number }
/** What the one whose music it is says of it. `position` is where it was `at` that moment of the service's clock. */
export type SongNow = { item: SongRef; next: SongRef | null; playing: boolean; position: number; at: number }
export type SongCommand =
  | { type: 'song-watch' }
  | { type: 'song-clock'; nonce: string }
  | { type: 'song-share' | 'song-set' } & SongNow
  | { type: 'song-join' | 'song-world'; world: string | null }
  | { type: 'song-leave' }
  /** The music moves on at that moment, a little ahead of now. */
  | { type: 'song-move'; turn: number; at: number }
  /** Something rare is to begin. `called`: somebody asked for it, and it was no lot. */
  | { type: 'song-wonder'; world: string; id: string; seed: number; place: [number, number, number]; lasts: number; called: boolean }
  /** Somebody blew the conch, or stroked the lucky cat. */
  | { type: 'song-call' }
/** Whether somebody may listen along: `account` for guests by a link, who hear no music here; `track` when this one is not in a library of theirs. */
export type SongMay = 'yes' | 'track' | 'account'
export type SongState = {
  type: 'song-state'; roomId: string; id: string
  /** Goes up with every change, and `turn` with every other track. */
  revision: number; turn: number
  /** It is one's own music that the others hear. */
  mine: boolean
  /** Both null for whoever may not open them. */
  track: SongTrack | null; next: SongTrack | null
  playing: boolean; position: number; at: number
  /** Which part of the song it is in, counted from 0, and since when. */
  section: { count: number; at: number }
  /** One draws the lots for the rare events of the world one is in. */
  keeps: boolean
  /** The last one in that world, for as long as it lasts. */
  wonder: SongWonder | null
  /** How many listen along, beside the one whose music it is. */
  others: number
}
export type SongEvent =
  | { type: 'song-clock'; nonce: string; at: number }
  /** Somebody's music can be heard along with; null when nobody's can. */
  | { type: 'song-open'; roomId: string; open: { id: string; by: string; mine: boolean; may: SongMay } | null }
  | SongState
  | { type: 'song-call' }
  | { type: 'song-left' }

const opaque = /^[0-9a-f]{64}$/, identifier = /^[0-9a-f]{32}$/, slug = /^[a-z][a-z0-9-]{0,63}$/, DAY = 86400
const no = (): never => { throw Error('Invalid song message') }
function row(value: unknown, keys: readonly string[], may: readonly string[] = []): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return no()
  const has = Object.keys(value)
  if (keys.some(key => !Object.hasOwn(value, key)) || has.some(key => !keys.includes(key) && !may.includes(key))) return no()
  return value as Record<string, unknown>
}
const text = (value: unknown, pattern: RegExp): string => typeof value === 'string' && pattern.test(value) ? value : no()
const words = (value: unknown, most = 400): string => typeof value === 'string' && value.length <= most ? value : no()
const number = (value: unknown, least: number, most: number): number => typeof value === 'number' && Number.isFinite(value) && value >= least && value <= most ? value : no()
const whole = (value: unknown, least = 0): number => Number.isSafeInteger(number(value, least, Number.MAX_SAFE_INTEGER)) ? value as number : no()
const yes = (value: unknown): boolean => typeof value === 'boolean' ? value : no()
const world = (value: unknown): string | null => value === null ? null : text(value, slug)
const ref = (value: unknown): SongRef => { const r = row(value, ['libraryId', 'itemId']); return { libraryId: text(r.libraryId, slug), itemId: text(r.itemId, opaque) } }
const place = (value: unknown): [number, number, number] => Array.isArray(value) && value.length === 3 ? value.map(v => number(v, -1000, 1000)) as [number, number, number] : no()
const NOW = ['item', 'next', 'playing', 'position', 'at'] as const
const nowOf = (r: Record<string, unknown>): SongNow => ({ item: ref(r.item), next: r.next === null ? null : ref(r.next), playing: yes(r.playing), position: number(r.position, 0, DAY), at: whole(r.at) })

export function parseSongCommand(value: unknown): SongCommand {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'song-watch' || type === 'song-leave' || type === 'song-call') { row(value, ['type']); return { type } }
  if (type === 'song-clock') return { type, nonce: text(row(value, ['type', 'nonce']).nonce, identifier) }
  if (type === 'song-share' || type === 'song-set') return { type, ...nowOf(row(value, ['type', ...NOW])) }
  if (type === 'song-join' || type === 'song-world') return { type, world: world(row(value, ['type', 'world']).world) }
  if (type === 'song-move') { const r = row(value, ['type', 'turn', 'at']); return { type, turn: whole(r.turn, 1), at: whole(r.at) } }
  if (type === 'song-wonder') {
    const r = row(value, ['type', 'world', 'id', 'seed', 'place', 'lasts', 'called'])
    return { type, world: text(r.world, slug), id: text(r.id, slug), seed: number(r.seed, 0, 1), place: place(r.place), lasts: number(r.lasts, 1, 300), called: yes(r.called) }
  }
  return no()
}
function trackOf(value: unknown): SongTrack | null {
  if (value === null) return null
  const r = row(value, ['libraryId', 'itemId', 'name'], ['title', 'artist', 'album']), extra = (key: 'title' | 'artist' | 'album') => r[key] === undefined ? {} : { [key]: words(r[key]) }
  return { ...ref({ libraryId: r.libraryId, itemId: r.itemId }), name: words(r.name, 1000), ...extra('title'), ...extra('artist'), ...extra('album') }
}
function wonderOf(value: unknown): SongWonder | null {
  if (value === null) return null
  const r = row(value, ['id', 'seed', 'place', 'lasts', 'at'])
  return { id: text(r.id, slug), seed: number(r.seed, 0, 1), place: place(r.place), lasts: number(r.lasts, 1, 300), at: whole(r.at) }
}
export function parseSongEvent(value: unknown): SongEvent {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'song-call') { row(value, ['type']); return { type } }
  if (type === 'song-left') { row(value, ['type']); return { type } }
  if (type === 'song-clock') { const r = row(value, ['type', 'nonce', 'at']); return { type, nonce: text(r.nonce, identifier), at: whole(r.at, 1) } }
  if (type === 'song-open') {
    const r = row(value, ['type', 'roomId', 'open']), roomId = roomIdentifier(r.roomId)
    if (r.open === null) return { type, roomId, open: null }
    const o = row(r.open, ['id', 'by', 'mine', 'may'])
    if (o.may !== 'yes' && o.may !== 'track' && o.may !== 'account') return no()
    return { type, roomId, open: { id: text(o.id, identifier), by: words(o.by, 60), mine: yes(o.mine), may: o.may } }
  }
  if (type === 'song-state') {
    const r = row(value, ['type', 'roomId', 'id', 'revision', 'turn', 'mine', 'track', 'next', 'playing', 'position', 'at', 'section', 'keeps', 'wonder', 'others']), section = row(r.section, ['count', 'at'])
    return { type, roomId: roomIdentifier(r.roomId), id: text(r.id, identifier), revision: whole(r.revision, 1), turn: whole(r.turn, 1), mine: yes(r.mine), track: trackOf(r.track), next: trackOf(r.next),
      playing: yes(r.playing), position: number(r.position, 0, DAY), at: whole(r.at), section: { count: whole(section.count), at: whole(section.at) }, keeps: yes(r.keeps), wonder: wonderOf(r.wonder), others: whole(r.others) }
  }
  return no()
}
/** Where the track is at a moment of the service's clock. */
export const songAt = (song: Pick<SongNow, 'playing' | 'position' | 'at'>, at: number) => Math.min(DAY, song.position + (song.playing ? Math.max(0, at - song.at) / 1000 : 0))
export const sameSong = (a: SongRef | null | undefined, b: SongRef | null | undefined) => a === b || (!!a && !!b && a.libraryId === b.libraryId && a.itemId === b.itemId)
