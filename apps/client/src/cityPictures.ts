// Pictures for the billboards: scenes from the Slime City cards that Kind Robots
// already serves, read through this page's /kr-play proxy while the city is open.
// Any that does not come leaves its ad with a drawing.
import { STAR_ADS } from '../../../packages/superfamous/brands.ts'

const MAX_BYTES = 1024 * 1024
export class CityPictures {
  private readonly held = new Map<string, ImageBitmap>()
  private started = false
  /** Counts up once, when every picture has come or failed, so the sheets are sent to the graphics chip once. */
  revision = 0
  settled = false
  get count() { return this.held.size }
  get(scene: string) { return this.held.get(scene) ?? null }
  start() {
    if (this.started) return
    this.started = true
    void Promise.allSettled(STAR_ADS.map(async ({ scene }) => {
      const res = await fetch(`/kr-play/images/slime-city/slime-city-${scene}-desktop.webp`, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20_000) })
      if (!res.ok || !res.headers.get('Content-Type')?.startsWith('image/webp')) throw Error('No picture')
      const blob = await res.blob()
      if (!blob.size || blob.size > MAX_BYTES) throw Error('Not a billboard')
      this.held.set(scene, await createImageBitmap(blob))
    })).then(() => { this.settled = true; this.revision++ })
  }
}
