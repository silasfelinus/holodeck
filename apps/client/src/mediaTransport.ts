import type { SurfaceRow } from './mediaBrowser'
export type TransportAction = 'lib-previous' | 'lib-toggle' | 'lib-next'
export type MusicButtons = { title: string; detail: string; shuffle: boolean; repeat: 'off' | 'track' | 'queue'; volume: number; muted: boolean
  /** Whether the track is a favorite; absent when that is not known. */
  saved?: boolean
  queued: number
  /** For the picture beside it. */
  tile?: SurfaceRow }
export type TransportState = {
  kind: 'image' | 'audio' | 'video'; running: boolean
  previous: boolean; next: boolean; toggle: boolean
  position: number; duration: number
  /** An open comic: pages, not a slideshow. */
  comic?: boolean
  /** An audiobook: back and forward are 30 second skips. */
  book?: boolean
  /** The music player, with what else its buttons can say. */
  music?: MusicButtons
}
export const TABLET_TIMELINE = { x: 32, y: 254, width: 704, height: 52 }
/** With music on, its cover stands at the left of the title and the timeline. */
export const TABLET_MUSIC_TIMELINE = { x: 132, y: 254, width: 604, height: 52 }
export const TABLET_MUSIC_ART = { x: 32, y: 222, width: 86, height: 86 }
export const WALL_TIMELINE = { x: 624, y: 900, width: 708, height: 84 }
export function scrubFraction(x: number, y: number, rect: typeof TABLET_TIMELINE): number | undefined {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < rect.x || x > rect.x + rect.width || y < rect.y || y >= rect.y + rect.height) return
  return (x - rect.x) / rect.width
}

export function timeLabel(seconds: number) {
  if (!Number.isFinite(seconds)) return '--:--'
  const minutes = Math.floor(Math.max(0, seconds) / 60)
  const rest = String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, '0')
  return (minutes < 60 ? String(minutes) : Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0')) + ':' + rest
}

export function shuffleTracks<T>(items: readonly T[], random = Math.random): T[] {
  const result = [...items]
  for (let at = result.length - 1; at > 0; at--) {
    const swap = Math.floor(random() * (at + 1))
    ;[result[at], result[swap]] = [result[swap]!, result[at]!]
  }
  return result
}
