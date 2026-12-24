// Pure helpers for the Holodeck Media browser: display titles from file names,
// and a small device-local memory of recently opened items and resume points.
// Only opaque library/item IDs and display names are stored; never paths,
// bearers or playback grants.

import { comicName, readComicName } from '../../../packages/media-catalog/gallery.ts'
import type { Track } from './musicQueue.ts'
import type { ComicMetadata } from '../../../packages/media-catalog/gallery.ts'

export type MediaKind = 'image' | 'video' | 'audio'
export type DisplayTitle = { title: string; detail: string }
export type RecentEntry = {
  libraryId: string; itemId: string; kind: 'image' | 'video' | 'audio' | 'comic'; name: string
  at: number; seconds: number; duration: number
  /** What a track calls itself. */
  song?: { title: string; artist?: string; album?: string }
}

const slug = /^[a-z][a-z0-9-]{0,63}$/
const opaque = /^[0-9a-f]{64}$/
const NOISE = /^(?:2160p|1080p|720p|480p|4k|uhd|hdr|hdr10|dv|bluray|blu-ray|brrip|bdrip|webrip|web-dl|webdl|web|hdtv|dvdrip|remux|x264|x265|h264|h265|hevc|avc|aac|ac3|dts|ddp5|atmos|10bit|proper|repack|extended|unrated|imax)$/i

function words(stem: string) {
  return stem.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Human title for a library file name; falls back to the stem. */
export function displayTitle(fileName: string, kind: MediaKind): DisplayTitle {
  const stem = fileName.replace(/\.[a-z0-9]{2,5}$/i, '')
  if (kind === 'image') return { title: words(stem) || fileName, detail: '' }
  const episode = /^(.*?)[\s._-]*s(\d{1,2})[\s._-]*e(\d{1,3})(.*)$/i.exec(stem)
  if (episode) {
    const show = words(episode[1]!).replace(/\s*\(?(19|20)\d{2}\)?$/, '').trim()
    const rest = words(episode[4]!).split(' ')
    const cut = rest.findIndex(word => NOISE.test(word) || /^(19|20)\d{2}$/.test(word))
    const name = (cut < 0 ? rest : rest.slice(0, cut)).join(' ').replace(/^-\s*/, '').trim()
    const code = 'S' + Number(episode[2]) + ' · E' + Number(episode[3])
    return { title: name || show || stem, detail: show ? show + ' · ' + code : code }
  }
  const parts = words(stem).split(' ')
  let yearAt = -1
  parts.forEach((word, index) => { if (index > 0 && /^\(?(19|20)\d{2}\)?$/.test(word)) yearAt = index })
  const noiseAt = parts.findIndex(word => NOISE.test(word.replace(/[()[\]]/g, '')))
  const end = [yearAt, noiseAt].filter(n => n > 0).reduce((a, b) => Math.min(a, b), parts.length)
  const title = parts.slice(0, end).join(' ').replace(/[-–\s]+$/, '').trim()
  const year = yearAt > 0 ? parts[yearAt]!.replace(/[()]/g, '') : ''
  return { title: title || words(stem) || fileName, detail: year }
}

/** Stable warm hue for a poster tile, so the same film keeps its colour. */
export function posterHue(id: string) {
  let h = 0
  for (let i = 0; i < Math.min(id.length, 16); i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h % 360
}

/** Resume only meaningful positions: past the first minute and before the credits. */
export function resumePoint(entry: Pick<RecentEntry, 'seconds' | 'duration'> | undefined) {
  if (!entry || !Number.isFinite(entry.seconds) || entry.seconds < 60) return 0
  if (Number.isFinite(entry.duration) && entry.duration > 0 && entry.seconds > entry.duration * 0.95) return 0
  return Math.floor(entry.seconds)
}

export function progressFraction(entry: Pick<RecentEntry, 'seconds' | 'duration'> | undefined) {
  if (!entry || !(entry.duration > 0) || !Number.isFinite(entry.seconds)) return 0
  return Math.max(0, Math.min(1, entry.seconds / entry.duration))
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const KEY = 'holodeck.media.recent.v1'
const LIMIT = 24

function valid(row: unknown): row is RecentEntry {
  if (!row || typeof row !== 'object') return false
  const r = row as Record<string, unknown>
  return typeof r.libraryId === 'string' && slug.test(r.libraryId) && typeof r.itemId === 'string' && opaque.test(r.itemId) &&
    (r.kind === 'image' || r.kind === 'video' || r.kind === 'audio' || r.kind === 'comic') && typeof r.name === 'string' && r.name.length <= 300 &&
    typeof r.at === 'number' && typeof r.seconds === 'number' && typeof r.duration === 'number' &&
    (r.song === undefined || (!!r.song && [(r.song as Record<string, unknown>).title, (r.song as Record<string, unknown>).artist ?? '', (r.song as Record<string, unknown>).album ?? ''].every(word => typeof word === 'string' && word.length <= 300)))
}

/** Device-local recent list. Scoped by account so a shared browser never mixes people. */
export class RecentMedia {
  private store: Store | undefined
  private account: string
  constructor(store: Store | undefined, account: string) { this.store = store; this.account = account }
  private key() { return KEY + ':' + this.account }
  list(): RecentEntry[] {
    try {
      const raw = JSON.parse(this.store?.getItem(this.key()) ?? '[]')
      return Array.isArray(raw) ? raw.filter(valid).slice(0, LIMIT) : []
    } catch { return [] }
  }
  get(libraryId: string, itemId: string) { return this.list().find(row => row.libraryId === libraryId && row.itemId === itemId) }
  touch(entry: Omit<RecentEntry, 'at' | 'seconds' | 'duration'> & Partial<Pick<RecentEntry, 'seconds' | 'duration'>>, now = Date.now()) {
    const prior = this.get(entry.libraryId, entry.itemId)
    const row: RecentEntry = { ...entry, at: now, seconds: entry.seconds ?? prior?.seconds ?? 0, duration: entry.duration ?? prior?.duration ?? 0 }
    if (!valid(row)) return
    this.save([row, ...this.list().filter(r => r.libraryId !== row.libraryId || r.itemId !== row.itemId)])
  }
  progress(libraryId: string, itemId: string, seconds: number, duration: number) {
    const rows = this.list()
    const row = rows.find(r => r.libraryId === libraryId && r.itemId === itemId)
    if (!row || !Number.isFinite(seconds) || seconds < 0) return
    row.seconds = Math.round(seconds)
    row.duration = Number.isFinite(duration) && duration > 0 ? Math.round(duration) : row.duration
    this.save(rows)
  }
  remove(libraryId: string, itemId: string) {
    const rows = this.list()
    const kept = rows.filter(row => row.libraryId !== libraryId || row.itemId !== itemId)
    if (kept.length === rows.length) return false
    this.save(kept)
    return true
  }
  clear() { try { this.store?.removeItem(this.key()) } catch { /* storage unavailable */ } }
  private save(rows: RecentEntry[]) {
    try { this.store?.setItem(this.key(), JSON.stringify(rows.slice(0, LIMIT))) } catch { /* storage full or blocked */ }
  }
}

/** Why a comic did not open, in words that say what to do about it. */
export function comicFault(title: string, error: unknown) {
  const { reason, name } = (error ?? {}) as { reason?: unknown; name?: unknown }
  if (name === 'TimeoutError') return title + ' is still being unpacked. Try it again in a minute.'
  return 'Could not open ' + title + '. ' + (reason === 'missing' ? 'Its file is not where Kapowarr says it is.'
    : reason === 'linked' ? 'Its file is a hard link, which Holodeck does not open.'
    : reason === 'changed' ? 'Its file changed just now. Try it again.'
    : reason === 'unpack' ? 'The PC could not unpack this CBR.'
    : reason === 'damaged' ? 'The file has no pages that can be read.' : 'The room service did not send its pages.')
}

/** The page (from 0) to open a comic at: where it was left, or the start once it was finished. */
export function resumePage(entry: Pick<RecentEntry, 'seconds' | 'duration'> | undefined) {
  return entry && entry.duration > 0 && entry.seconds < entry.duration ? entry.seconds : 0
}

/** Kapowarr's own names when it lists the comic; otherwise
 * "Kind Tales (2020) Volume 01 Issue 003 (digital).cbz" is Kind Tales #3, 2020. */
export function comicTitle(fileName: string, comic?: ComicMetadata): DisplayTitle {
  if (comic) return { title: comicName(comic), detail: [comic.title, comic.form !== 'volume' && comic.form, comic.year].filter(Boolean).join(' · ') }
  const { series, volume, issue, title, year } = readComicName(fileName)
  if (issue !== undefined) return { title: series + ' #' + issue, detail: [title, year].filter(Boolean).join(' · ') }
  return { title: series + (volume === undefined ? '' : ' · Volume ' + volume), detail: year }
}

/** Radarr/Sonarr metadata the room service attaches to Arr-indexed videos. */
export type Video = { title?: string; year?: number; show?: string; season?: number; episode?: number; runtimeMinutes?: number }

/** Title and detail line for a video, preferring Radarr/Sonarr metadata. */
export function videoTitle(name: string, video?: Video) {
  const fallback = displayTitle(name, 'video')
  if (!video?.title && !video?.show) return fallback
  if (video.episode !== undefined) {
    const code = 'S' + String(video.season ?? 0).padStart(2, '0') + 'E' + String(video.episode).padStart(2, '0')
    return { title: video.title ?? fallback.title, detail: [video.show, code].filter(Boolean).join(' · ') }
  }
  const detail = [video.year, video.runtimeMinutes ? video.runtimeMinutes + ' min' : undefined].filter(Boolean).join(' · ')
  return { title: video.title ?? fallback.title, detail: detail || fallback.detail }
}

/** Title and detail line for an audio file, preferring its own tags. */
export function audioTitle(name: string, metadata?: { title?: string; artist?: string; album?: string }) {
  const stem = name.replace(/\.[a-z0-9]{2,5}$/i, '')
  const plain = stem.replace(/^\d{1,3}[\s._-]+(?=\S)/, '').replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim() || stem
  return { title: metadata?.title || plain, detail: [metadata?.artist, metadata?.album].filter(Boolean).join(' · ') }
}

/** A music file as it goes into the player's queue. */
export function trackOf(library: string, id: string, name: string, metadata?: { title?: string; artist?: string; album?: string }): Track {
  return { library, id, title: audioTitle(name, metadata).title, ...(metadata?.artist && { artist: metadata.artist }), ...(metadata?.album && { album: metadata.album }) }
}
