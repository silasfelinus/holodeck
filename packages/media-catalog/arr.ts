// Radarr/Sonarr as the catalog's source of truth for large film and series
// libraries: one authenticated API listing replaces a filesystem walk over
// SMB. The share is touched only when a file is actually played, and every
// read still verifies the file on disk (see PrivateMediaCatalog.readRange).
// The API key stays server-side; posters are proxied, never linked.

import { kapowarrAddress } from './kapowarr.ts'
import type { ComicMetadata } from './gallery.ts'
import { shelfCover } from './audiobookshelf.ts'
import type { BookMetadata, BookSpine } from './books.ts'

export type ArrService = 'radarr' | 'sonarr' | 'kapowarr' | 'audiobookshelf'
export type VideoMetadata = {
  title?: string; year?: number; show?: string; season?: number; episode?: number
  runtimeMinutes?: number; videoCodec?: string; audioCodec?: string; overview?: string
}
export type ArrFile = {
  /** Path segments below the library folder named like the share folder (e.g. after "movies"). */
  segments: string[]
  size: number
  video?: VideoMetadata
  comic?: ComicMetadata
  /** Audiobookshelf: the book this file is part of, and its place in it. */
  book?: BookMetadata; spine?: BookSpine
  /** Radarr movie ID, Sonarr series ID, Kapowarr volume ID or Audiobookshelf book ID, for poster lookup. */
  coverId?: number | string
  /** Sonarr and Kapowarr: the series folder segments, so the folder can show the series poster. */
  seriesSegments?: string[]
  /** Kapowarr: what that folder is called. */
  seriesName?: string
}
export type ArrSource = { service: ArrService; url: string; key: string; folder: string }
type Fetch = typeof fetch

const LIMIT = 250_000
const text = (value: unknown, max = 300) => typeof value === 'string' && value.length <= max && !/[\x00-\x1f\x7f]/.test(value) ? value.trim() : undefined
const int = (value: unknown, max = 1_000_000) => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= max ? value as number : undefined

export function arrUrl(url: string) {
  const parsed = new URL(url)
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password || parsed.search || parsed.hash)
    throw new Error('Invalid Radarr/Sonarr URL')
  return parsed.origin + parsed.pathname.replace(/\/+$/, '')
}

/** Container paths differ from the share; anchor on the first segment named like the library folder. */
export function anchoredSegments(path: unknown, folder: string): string[] | undefined {
  if (typeof path !== 'string' || path.length > 4096) return undefined
  const parts = path.split(/[\\/]+/).filter(Boolean)
  const at = parts.findIndex(part => part.toLowerCase() === folder.toLowerCase())
  if (at < 0) return undefined
  const rest = parts.slice(at + 1)
  if (!rest.length || rest.some(part => part === '.' || part === '..' || /[\x00-\x1f\x7f]/.test(part))) return undefined
  return rest
}

function minutes(runTime: unknown) {
  const m = typeof runTime === 'string' ? /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(runTime) : null
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) + (Number(m[3]) >= 30 ? 1 : 0) : undefined
}

async function get(source: ArrSource, path: string, request: Fetch) {
  const res = await request(arrUrl(source.url) + path, { headers: { 'X-Api-Key': source.key, Accept: 'application/json' },
    redirect: 'error', signal: AbortSignal.timeout(120_000) })
  if (!res.ok) throw new Error(source.service + ' listing unavailable (' + res.status + ')')
  return res.json() as Promise<unknown>
}

export async function listArr(source: ArrSource, request: Fetch = fetch): Promise<ArrFile[]> {
  return source.service === 'radarr' ? listRadarr(source, request) : listSonarr(source, request)
}

async function listRadarr(source: ArrSource, request: Fetch) {
  const movies = await get(source, '/api/v3/movie', request)
  if (!Array.isArray(movies)) throw new Error('Unexpected Radarr listing')
  const files: ArrFile[] = []
  for (const movie of movies.slice(0, LIMIT)) {
    const file = movie?.movieFile
    if (!movie?.hasFile || !file) continue
    const segments = anchoredSegments(file.path ?? (movie.path && file.relativePath ? movie.path + '/' + file.relativePath : undefined), source.folder)
    const size = int(file.size, Number.MAX_SAFE_INTEGER), id = int(movie.id)
    if (!segments || !size || id === undefined) continue
    files.push({ segments, size, coverId: id, video: {
      title: text(movie.title), year: int(movie.year, 3000) || undefined,
      runtimeMinutes: int(movie.runtime, 2000) || minutes(file.mediaInfo?.runTime),
      videoCodec: text(file.mediaInfo?.videoCodec, 40), audioCodec: text(file.mediaInfo?.audioCodec, 40),
      overview: text(movie.overview, 1200) } })
  }
  return files
}

async function listSonarr(source: ArrSource, request: Fetch) {
  const series = await get(source, '/api/v3/series', request)
  if (!Array.isArray(series)) throw new Error('Unexpected Sonarr listing')
  const files: ArrFile[] = []
  const queue = series.filter(row => int(row?.id) !== undefined && (row?.statistics?.episodeFileCount ?? 1) > 0).slice(0, 5000)
  // Bounded concurrency: one episode-file listing per series.
  const worker = async () => {
    for (let show = queue.shift(); show; show = queue.shift()) {
      const seriesSegments = anchoredSegments(show.path, source.folder)
      if (!seriesSegments) continue
      const rows = await get(source, '/api/v3/episodefile?seriesId=' + show.id, request)
      if (!Array.isArray(rows)) continue
      for (const file of rows) {
        if (files.length >= LIMIT) return
        const segments = anchoredSegments(file?.path ?? (file?.relativePath ? show.path + '/' + file.relativePath : undefined), source.folder)
        const size = int(file?.size, Number.MAX_SAFE_INTEGER)
        if (!segments || !size) continue
        const name = segments[segments.length - 1]!
        const code = /s(\d{1,2})e(\d{1,3})/i.exec(name)
        files.push({ segments, size, coverId: show.id, seriesSegments, video: {
          show: text(show.title), year: int(show.year, 3000) || undefined,
          season: int(file.seasonNumber, 500) ?? (code ? Number(code[1]) : undefined),
          episode: code ? Number(code[2]) : undefined,
          runtimeMinutes: minutes(file.mediaInfo?.runTime) ?? (int(show.runtime, 600) || undefined),
          videoCodec: text(file.mediaInfo?.videoCodec, 40), audioCodec: text(file.mediaInfo?.audioCodec, 40) } })
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  return files
}

/** Fetch a poster through the service's own cover store. */
export async function arrPoster(source: ArrSource, coverId: number | string, request: Fetch = fetch) {
  if (source.service === 'audiobookshelf' ? typeof coverId !== 'string' : !Number.isSafeInteger(coverId) || Number(coverId) < 0) throw new Error('Invalid cover')
  const init = { redirect: 'error' as const, signal: AbortSignal.timeout(20_000) }
  const res = source.service === 'audiobookshelf' ? await shelfCover(source, String(coverId), request).catch(() => undefined)
    : source.service === 'kapowarr' ? await request(kapowarrAddress(source, '/volumes/' + coverId + '/cover'), init).catch(() => undefined)
    : await request(arrUrl(source.url) + '/api/v3/mediacover/' + coverId + '/poster-500.jpg', { headers: { 'X-Api-Key': source.key }, ...init })
  if (!res) return undefined
  if (!res.ok) return undefined
  const length = Number(res.headers.get('content-length') ?? 0)
  if (length > 2 * 1024 * 1024) return undefined
  const data = Buffer.from(await res.arrayBuffer())
  if (data.length === 0 || data.length > 2 * 1024 * 1024) return undefined
  const mime = data.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'image/jpeg'
    : data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'image/png'
    : data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : undefined
  return mime ? { data, mime } : undefined
}
