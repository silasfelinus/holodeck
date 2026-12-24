// The picture of each power. They are drawn by Kind Robots' own artists' queue and
// kept on its media host (generated pictures are not committed here), and read
// through this page's /kr-power proxy. One that does not come leaves its colour.
import type { PowerId } from './powersTablet.ts'

const MAX_BYTES = 2 * 1024 * 1024
/** About twice what the tablet shows, which keeps twelve of them under 4 MB. */
const WIDTH = 256
/** `from` is the proxy that has them; the items of the Assets tab come the same way (toyTablet.ts). */
export class PowerPictures<Id extends string = PowerId> {
  private readonly held = new Map<Id, ImageBitmap>()
  private started = false
  constructor(private readonly from = '/kr-power/') {}
  /** Counts up as pictures come. */
  revision = 0
  readonly get = (id: Id) => this.held.get(id) ?? null
  start(ids: readonly Id[]) {
    if (this.started) return
    this.started = true
    for (const id of ids) void this.load(id).then(picture => { this.held.set(id, picture); this.revision++ }, () => undefined)
  }
  private async load(id: Id) {
    const res = await fetch(`${this.from}${id}.webp`, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20_000) })
    if (!res.ok || !res.headers.get('Content-Type')?.startsWith('image/webp')) throw Error('No picture')
    const blob = await res.blob()
    if (!blob.size || blob.size > MAX_BYTES) throw Error('Not a picture of a power')
    return createImageBitmap(blob, { resizeWidth: WIDTH, resizeQuality: 'high' })
  }
  dispose() { for (const picture of this.held.values()) picture.close(); this.held.clear() }
}
