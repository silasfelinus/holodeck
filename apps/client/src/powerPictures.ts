// The picture of each power. They are drawn by Kind Robots' own artists' queue and
// kept on its media host (generated pictures are not committed here), and read
// through this page's /kr-power proxy. One that does not come leaves its colour.
import type { PowerId } from './powersTablet.ts'

const MAX_BYTES = 2 * 1024 * 1024
/** About twice what the tablet shows, which keeps twelve of them under 4 MB. */
const WIDTH = 256
export const powerPicture = (id: PowerId) => `/kr-power/${id}.webp`
export class PowerPictures {
  private readonly held = new Map<PowerId, ImageBitmap>()
  private started = false
  /** Counts up as pictures come. */
  revision = 0
  readonly get = (id: PowerId) => this.held.get(id) ?? null
  start(ids: readonly PowerId[]) {
    if (this.started) return
    this.started = true
    for (const id of ids) void this.load(id).then(picture => { this.held.set(id, picture); this.revision++ }, () => undefined)
  }
  private async load(id: PowerId) {
    const res = await fetch(powerPicture(id), { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20_000) })
    if (!res.ok || !res.headers.get('Content-Type')?.startsWith('image/webp')) throw Error('No picture')
    const blob = await res.blob()
    if (!blob.size || blob.size > MAX_BYTES) throw Error('Not a picture of a power')
    return createImageBitmap(blob, { resizeWidth: WIDTH, resizeQuality: 'high' })
  }
  dispose() { for (const picture of this.held.values()) picture.close(); this.held.clear() }
}
