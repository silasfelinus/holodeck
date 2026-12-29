// The pictures of the places on the tablet's Places tab: Kind Robots' own, through this
// page's proxies, asked for a page of the tab at a time and two at once, so that nothing
// is fetched for a street nobody looks at. One that does not come leaves its colour.
import { placePicture } from './placesList.ts'
import type { ListedPlace } from './placesList.ts'

const MAX_BYTES = 3 * 1024 * 1024
/** A little more than the widest tile, which keeps all of them together under 16 MB. */
const WIDTH = 256
export class PlacePictures {
  private readonly held = new Map<string, ImageBitmap | null>()
  private readonly line: ListedPlace[] = []
  private busy = 0
  private readonly width: number
  constructor(width = WIDTH) { this.width = width }
  /** Counts up as pictures come. */
  revision = 0
  readonly get = (place: ListedPlace) => this.held.get(place.id) ?? null
  want(places: readonly ListedPlace[]) {
    const wanted = new Set(places.map(place => place.id))
    for (let i = this.line.length - 1; i >= 0; i--) {
      if (!wanted.has(this.line[i].id)) { this.held.delete(this.line[i].id); this.line.splice(i, 1) }
    }
    for (const place of places) if (!this.held.has(place.id) && placePicture(place)) { this.held.set(place.id, null); this.line.push(place) }
    this.pump()
  }
  private pump() {
    while (this.busy < 2 && this.line.length) void this.load(this.line.shift()!)
  }
  private async load(place: ListedPlace) {
    this.busy++
    try {
      const res = await fetch(placePicture(place)!, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20_000) })
      if (!res.ok || !res.headers.get('Content-Type')?.startsWith('image/webp')) throw Error('No picture')
      const blob = await res.blob()
      if (!blob.size || blob.size > MAX_BYTES) throw Error('Not a picture of a place')
      this.held.set(place.id, await createImageBitmap(blob, { resizeWidth: this.width, resizeQuality: 'high' })); this.revision++
    } catch { /* its colour stands in */ } finally { this.busy--; this.pump() }
  }
  dispose() { this.line.length = 0; for (const picture of this.held.values()) picture?.close(); this.held.clear() }
}
