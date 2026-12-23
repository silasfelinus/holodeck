// The cast's own pictures for the billboards: the scenes Kind Robots already
// serves with the board game, read through this page's /kr-cast proxy while the
// city is open. Any that does not come leaves its ad with a drawing.
import { STAR_ADS } from '../../../packages/superfamous/brands.ts'

const MAX_BYTES = 1024 * 1024
export class CityPictures {
  private readonly held = new Map<string, ImageBitmap>()
  private started = false
  /** Counts up once, when every picture has come or failed, so the sheets are sent to the graphics chip once. */
  revision = 0
  settled = false
  get count() { return this.held.size }
  get(signature: string) { return this.held.get(signature) ?? null }
  start() {
    if (this.started) return
    this.started = true
    void Promise.allSettled(STAR_ADS.map(async ({ signature }) => {
      const res = await fetch(`/kr-cast/${signature}.webp`, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20_000) })
      if (!res.ok || !res.headers.get('Content-Type')?.startsWith('image/webp')) throw Error('No picture')
      const blob = await res.blob()
      if (!blob.size || blob.size > MAX_BYTES) throw Error('Not a billboard')
      this.held.set(signature, await createImageBitmap(blob))
    })).then(() => { this.settled = true; this.revision++ })
  }
}
