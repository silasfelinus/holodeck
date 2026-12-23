// Audiobookshelf as the audiobook library's index, and as the keeper of each
// listener's place. Its list gives real titles, authors, covers, chapters and
// the order of a book's files; the files themselves are still opened and
// checked on the share. Owner direction 2026-12-22: "we need audiobook support
// for holodeck, preferably connected to audio bookshelf so we can sync
// playback. The folder is /pc/audiobooks".
//
// An API key acts as one Audiobookshelf user, so each listener has their own
// and nobody's place is written to anyone else. The only thing ever written is
// that place. Keys stay on the room service and covers are proxied.
import { anchoredSegments } from './arr.ts'
import type { ArrFile, ArrSource } from './arr.ts'
import type { BookChapter } from './books.ts'
import { placeAt } from './books.ts'
import { below } from './kapowarr.ts'

export type AudiobookshelfLink = { url: string; listeners: { userId: number; key: string }[] }
/** A listener's place in one book, in seconds from its start. */
export type ShelfPlace = { ref: string; seconds: number; length: number; finished: boolean; hidden: boolean; at: number }
type Fetch = typeof fetch
type Row = Record<string, any>

const PAGE = 500
const BATCH = 40
const LIMIT = 250_000
const text = (value: unknown, max = 300) => typeof value === 'string' && value.trim() ? value.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, max) || undefined : undefined
const seconds = (value: unknown) => { const number = typeof value === 'string' ? Number(value) : value; return typeof number === 'number' && Number.isFinite(number) && number >= 0 && number < 1e8 ? number : undefined }
/** Audiobookshelf's IDs are UUIDs; servers that began before 2.3 may still hold `li_…` ones. */
export const shelfId = (value: unknown): value is string => typeof value === 'string' && /^(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|li_[a-z0-9]{8,40})$/i.test(value)
/** An API key (or a user's own token, on servers without API keys) is a JSON Web Token. */
export const validShelfKey = (key: unknown): key is string => typeof key === 'string' && key.length <= 2048 && /^[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}$/.test(key)

export function shelfUrl(url: string) {
  const parsed = new URL(url)
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error('Invalid Audiobookshelf URL')
  return parsed.origin + parsed.pathname.replace(/\/+$/, '')
}

type Access = Pick<ArrSource, 'url' | 'key'>
async function ask(access: Access, path: string, request: Fetch, timeout: number, send?: { method: 'POST' | 'PATCH'; body: unknown }) {
  try {
    return await request(shelfUrl(access.url) + '/api' + path, { method: send?.method ?? 'GET', redirect: 'error', signal: AbortSignal.timeout(timeout),
      headers: { Authorization: 'Bearer ' + access.key, Accept: 'application/json', ...(send ? { 'Content-Type': 'application/json' } : {}) },
      ...(send ? { body: JSON.stringify(send.body) } : {}) })
  } catch { throw new Error('Audiobookshelf did not answer') }
}
async function read(access: Access, path: string, request: Fetch, timeout = 60_000, send?: Parameters<typeof ask>[4]): Promise<Row> {
  const res = await ask(access, path, request, timeout, send)
  if (!res.ok) throw new Error('Audiobookshelf refused (' + res.status + ')')
  const body = await res.json().catch(() => undefined) as Row | undefined
  if (!body || typeof body !== 'object') throw new Error('Unexpected answer from Audiobookshelf')
  return body
}

/** The files of one book in listening order, or none when it has no sound. */
export function bookFiles(item: Row): { path: string; size: number; book: NonNullable<ArrFile['book']>; spine: NonNullable<ArrFile['spine']> }[] {
  const media = item?.media, about = media?.metadata, title = text(about?.title)
  if (!shelfId(item?.id) || !title) return []
  const tracks: Row[] = Array.isArray(media.tracks) ? media.tracks
    : (Array.isArray(media.audioFiles) ? [...media.audioFiles] : []).filter((file: Row) => !file?.exclude).sort((a: Row, b: Row) => (a?.index ?? 0) - (b?.index ?? 0))
  if (!tracks.length || tracks.some(track => typeof track?.metadata?.path !== 'string' || !Number.isSafeInteger(track.metadata.size) || track.metadata.size <= 0)) return []
  // One file of unknown length leaves every later one without a beginning.
  const lengths = tracks.map(track => seconds(track.duration)), timed = lengths.every((length): length is number => !!length)
  let sum = 0
  const starts = timed ? lengths.map(length => { const at = sum; sum += length!; return at }) : []
  const chapters: BookChapter[] = timed && Array.isArray(media.chapters) ? media.chapters.slice(0, 2000).flatMap((chapter: Row, n: number) => {
    const start = seconds(chapter?.start)
    if (start === undefined || start >= sum) return []
    const place = placeAt(starts, start)
    return [{ title: text(chapter.title, 160) ?? 'Chapter ' + (n + 1), part: place.part, at: Math.round(place.seconds * 1000) / 1000 }]
  }) : []
  const year = Number(/\d{4}/.exec(String(about.publishedYear ?? ''))?.[0])
  const shown = { title, author: text(about.authorName), narrator: text(about.narratorName), series: text(about.seriesName),
    year: year > 0 && year < 3000 ? year : undefined, length: timed ? Math.round(sum) : undefined }
  const book = Object.fromEntries(Object.entries(shown).filter(([, value]) => value !== undefined)) as typeof shown
  return tracks.map((track, part) => ({ path: track.metadata.path, size: track.metadata.size, book: { ...book, part, parts: tracks.length },
    spine: { key: item.id, ref: item.id, ...(timed ? { start: starts[part]!, length: lengths[part]! } : {}), ...(part === 0 && chapters.length ? { chapters } : {}) } }))
}

type Shelved = Map<string, { print: string; cover: boolean; files: ReturnType<typeof bookFiles> }>
/** One Audiobookshelf server's books. A book that has not changed is not asked for again. */
export class AudiobookshelfListing {
  #books: Shelved = new Map()

  /** Ask for every book again: a file was not what the listing said. */
  forget() { this.#books.clear() }

  /** `has` answers whether a file is where the listing puts it on the share. */
  async list(source: ArrSource, request: Fetch, has: (segments: string[]) => Promise<boolean>): Promise<ArrFile[]> {
    const { libraries } = await read(source, '/libraries', request)
    if (!Array.isArray(libraries)) throw new Error('Unexpected answer from Audiobookshelf')
    const next: Shelved = new Map(), changed: { id: string; print: string; cover: boolean }[] = [], roots = new Set<string>()
    for (const library of libraries) {
      if (library?.mediaType !== 'book' || !/^[A-Za-z0-9_-]{1,64}$/.test(String(library.id))) continue
      for (const folder of Array.isArray(library.folders) ? library.folders : []) { const path = text(folder?.fullPath, 4096); if (path) roots.add(path) }
      for (let page = 0; page * PAGE < LIMIT; page++) {
        const { results } = await read(source, '/libraries/' + library.id + '/items?minified=1&sort=addedAt&limit=' + PAGE + '&page=' + page, request)
        if (!Array.isArray(results)) throw new Error('Unexpected answer from Audiobookshelf')
        for (const row of results) {
          if (!shelfId(row?.id) || row.isMissing || row.isInvalid || row.media?.numTracks === 0) continue
          const print = JSON.stringify([row.updatedAt, row.mtimeMs, row.size, row.media?.duration, row.media?.metadata?.title]), cover = !!row.media?.coverPath
          const held = this.#books.get(row.id)
          if (held?.print === print) next.set(row.id, held); else changed.push({ id: row.id, print, cover })
        }
        if (results.length < PAGE) break
      }
    }
    const worker = async () => {
      for (let batch = changed.splice(0, BATCH); batch.length; batch = changed.splice(0, BATCH)) {
        const { libraryItems } = await read(source, '/items/batch/get', request, 60_000, { method: 'POST', body: { libraryItemIds: batch.map(row => row.id) } })
        if (!Array.isArray(libraryItems)) throw new Error('Unexpected answer from Audiobookshelf')
        const found = new Map(libraryItems.map(item => [item?.id, item]))
        for (const { id, print, cover } of batch) if (found.has(id)) next.set(id, { print, cover, files: bookFiles(found.get(id)) })
      }
    }
    await Promise.all([worker(), worker()])
    this.#books = next

    // Audiobookshelf runs in a container, so its paths are not the share's: as
    // with Kapowarr they are read from the folder named like the library, or
    // from its own library folder, and the files must be there.
    const files: ArrFile[] = []
    for (const root of roots) {
      const own: ArrFile[] = []
      for (const [id, { files: tracks, cover }] of next) for (const { path, size, book, spine } of tracks) {
        if (!below(path, root) || files.length + own.length >= LIMIT) continue
        const segments = anchoredSegments(path, source.folder) ?? below(path, root)
        if (segments) own.push({ segments, size, book, spine, ...(cover ? { coverId: id } : {}) })
      }
      for (const file of own.slice(0, 5)) if (await has(file.segments)) { files.push(...own); break }
    }
    if (!files.length) throw new Error('Audiobookshelf lists no books in this folder')
    return files
  }
}

/** A book's cover, no larger than a tile needs. */
export function shelfCover(source: Access, ref: string, request: Fetch) {
  if (!shelfId(ref)) throw new Error('Invalid cover')
  return ask(source, '/items/' + ref + '/cover?width=560&format=jpeg', request, 20_000)
}

function place(row: Row | undefined): ShelfPlace | undefined {
  const ref = row?.libraryItemId, at = seconds(row?.currentTime)
  if (!row || row.episodeId || !shelfId(ref) || at === undefined) return undefined
  return { ref, seconds: at, length: seconds(row.duration) ?? 0, finished: row.isFinished === true, hidden: row.hideFromContinueListening === true, at: Number.isSafeInteger(row.lastUpdate) ? row.lastUpdate : 0 }
}
/** Who a key belongs to, and their place in every book they have begun. */
export async function shelfListener(access: Access, request: Fetch = fetch): Promise<{ name: string; places: ShelfPlace[] }> {
  const me = await read(access, '/me', request, 10_000)
  return { name: text(me.username, 80) ?? '', places: (Array.isArray(me.mediaProgress) ? me.mediaProgress : []).map(place).filter((row): row is ShelfPlace => !!row) }
}
/** Their place in one book; undefined when they have not begun it. */
export async function shelfPlace(access: Access, ref: string, request: Fetch = fetch): Promise<ShelfPlace | undefined> {
  if (!shelfId(ref)) throw new Error('Invalid book')
  const res = await ask(access, '/me/progress/' + ref, request, 6_000)
  if (res.status === 404) return undefined
  if (!res.ok) throw new Error('Audiobookshelf refused (' + res.status + ')')
  return place(await res.json().catch(() => undefined) as Row | undefined)
}
/** Save their place. Audiobookshelf itself decides when that finishes the book. */
export async function saveShelfPlace(access: Access, ref: string, at: number, length: number, request: Fetch = fetch) {
  if (!shelfId(ref) || !(length > 0) || !(at >= 0)) throw new Error('Invalid place')
  const currentTime = Math.min(at, length)
  const res = await ask(access, '/me/progress/' + ref, request, 6_000, { method: 'PATCH', body: { currentTime, duration: length, progress: currentTime / length } })
  if (!res.ok) throw new Error('Audiobookshelf refused (' + res.status + ')')
}
