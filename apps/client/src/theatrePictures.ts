// The paintings that hang in the hero theatre, read through the room service
// for a signed-in player. Without them every board keeps its plain look.
import type { NamPicture } from '../../../packages/media-catalog/hero-pictures.ts'

const RETRY = 60_000
const MAX_BYTES = 2 * 1024 * 1024

export class TheatrePictures {
  private readonly held = new Map<NamPicture, ImageBitmap>()
  private readonly asked = new Map<NamPicture, number>()
  constructor(private readonly access: () => { origin: string; bearer: string } | undefined) {}

  /** The painting, or null while it is on its way. The first ask starts it. */
  get(name: NamPicture): ImageBitmap | null {
    const held = this.held.get(name)
    if (held) return held
    const access = this.access(), now = performance.now()
    if (access && now >= (this.asked.get(name) ?? 0)) {
      this.asked.set(name, now + RETRY)
      void this.load(name, access).catch(() => { /* asked for again later */ })
    }
    return null
  }
  private async load(name: NamPicture, access: { origin: string; bearer: string }) {
    const res = await fetch(access.origin + '/media/hero/nam/' + name, { headers: { Authorization: 'Bearer ' + access.bearer },
      credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(30_000) })
    if (!res.ok || res.headers.get('Content-Type') !== 'image/webp') return
    const blob = await res.blob()
    if (blob.size && blob.size <= MAX_BYTES) this.held.set(name, await createImageBitmap(blob))
  }
}

/** Paints the middle of a picture over the whole of a rectangle. */
export function fillWith(c: CanvasRenderingContext2D, image: ImageBitmap, x: number, y: number, w: number, h: number) {
  const zoom = Math.max(w / image.width, h / image.height), sw = w / zoom, sh = h / zoom
  c.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h)
}
