// The city's billboards as a gallery (owner direction 2026-12-22: "Swap
// advertisements on billboards for random rotating art from folders, same as
// endless gallery. Customizable frequency of billboards"). Which screens show art,
// how long each picture stays and which folders it comes from. Pure and seeded; the
// pictures are chosen by the gallery's own timeline.
import { galleryFolders } from '../gallery-core/catalog.ts'
import type { GalleryFolder } from '../gallery-core/catalog.ts'
import { GalleryTimeline } from '../gallery-core/timeline.ts'
import type { GalleryImage } from '../gallery-core/timeline.ts'

/** How many of the billboards show art, in hundredths, and about how many seconds a picture stays. */
export const SHARES = [0, 25, 50, 75, 100] as const
export const PACES = [10, 30, 60, 180, 600] as const
export const SHARE_NAMES: Record<number, string> = { 0: 'None', 25: 'A quarter', 50: 'Half', 75: 'Most', 100: 'All' }
export const PACE_NAMES: Record<number, string> = { 10: '10 seconds', 30: '30 seconds', 60: '1 minute', 180: '3 minutes', 600: '10 minutes' }
export const MOST_FOLDERS = 8
/** No folders of the city's own means the Infinite Gallery's. */
export type BillboardSettings = { share: number; pace: number; folders: GalleryFolder[] | null }
export const USUAL: BillboardSettings = { share: 100, pace: 30, folders: null }

const near = (list: readonly number[], value: unknown, usual: number) => typeof value === 'number' && list.includes(value) ? value : usual
/** What was kept on the device; anything unknown in it falls back to the usual. */
export function readBillboards(text: string | null | undefined): BillboardSettings {
  try {
    const kept = JSON.parse(text ?? 'null') as Partial<BillboardSettings> | null
    if (!kept || typeof kept !== 'object') return { ...USUAL }
    let folders: GalleryFolder[] | null = null
    try { if (kept.folders) folders = galleryFolders(kept.folders) } catch { /* the gallery's, then */ }
    return { share: near(SHARES, kept.share, USUAL.share), pace: near(PACES, kept.pace, USUAL.pace), folders }
  } catch { return { ...USUAL } }
}
const same = (a: GalleryFolder, b: GalleryFolder) => a.libraryId === b.libraryId && a.folderId === b.folderId
export const uses = (folders: readonly GalleryFolder[] | null, folder: GalleryFolder) => !!folders?.some(f => same(f, folder))
/** With this folder, or without it if it was there. Null once none is left, and unchanged when there is no room for more. */
export function toggled(folders: readonly GalleryFolder[] | null, folder: GalleryFolder): GalleryFolder[] | null {
  const now = folders ?? []
  if (uses(now, folder)) { const left = now.filter(f => !same(f, folder)); return left.length ? left : null }
  return now.length >= MOST_FOLDERS ? [...now] : [...now, folder]
}
/**
 * The order in which screens turn to art: a small share is spread over the whole city,
 * and a larger one only adds to it.
 */
export function turnOrder(count: number): number[] {
  return Array.from({ length: count }, (_, i) => i).sort((a, b) => (a * 0.6180339887) % 1 - (b * 0.6180339887) % 1)
}
export const artCount = (count: number, share: number) => Math.round(count * share / 100)

/** What each billboard shows: a picture, or null for an ad. Every one waits its own time, so the city never flips at once. */
export class Billboards {
  readonly order: readonly number[]
  private timeline: GalleryTimeline | null = null
  private images: readonly GalleryImage[] = []
  private clock = 0
  private shown = 0
  private readonly count: number
  private readonly seed: number
  private pace: number
  private share: number
  constructor(count: number, seed: number, settings: BillboardSettings) {
    this.count = count; this.seed = seed; this.order = turnOrder(count); this.share = settings.share; this.pace = settings.pace
  }
  private make() {
    const frames = this.shown = artCount(this.count, this.share)
    this.timeline = frames && this.images.length ? new GalleryTimeline(this.images, this.seed, frames, this.clock, { minSeconds: Math.max(3, Math.round(this.pace * 0.7)), maxSeconds: Math.round(this.pace * 1.4), staticMode: false }) : null
  }
  /** Fresh pictures from the folders. Those that are still there stay up. */
  pool(images: readonly GalleryImage[]) {
    this.images = images
    if (this.timeline && images.length) this.timeline.refresh(images, this.clock); else this.make()
  }
  choose({ share, pace }: { share: number; pace: number }) {
    if (pace !== this.pace) { this.pace = pace; this.share = share; this.make(); return }
    if (share === this.share) return
    const frames = artCount(this.count, share), before = this.shown
    this.share = share
    if (!this.timeline || !frames) { this.make(); return }
    this.shown = frames
    this.timeline.rearrange(Array.from({ length: frames }, (_, i) => i < before ? i : null), this.clock)
  }
  /** Something else on every one of them. */
  again() { this.timeline?.reshuffle(this.clock) }
  /** A frame of time in the city; none passes elsewhere. The picture of each screen, by its place in the plan. */
  step(seconds: number): (GalleryImage | null)[] {
    this.clock = Math.round(this.clock + Math.min(1, Math.max(0, seconds)) * 1000)
    const all: (GalleryImage | null)[] = Array.from({ length: this.count }, () => null)
    this.timeline?.tick(this.clock).frames.forEach((frame, i) => { all[this.order[i]!] = frame.image })
    return all
  }
}
