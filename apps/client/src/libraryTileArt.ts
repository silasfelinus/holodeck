// The library's pictures ready to draw on the tablet and the wall: decoded
// once, away from the frame, no larger than they are shown, and kept to a
// fixed amount of memory.
import type { SurfaceRow } from './mediaBrowser'

const BYTES = 56 * 1024 * 1024
const DECODES = 3
type Held = { bitmap: ImageBitmap; bytes: number }

export class TileArt {
  /** Goes up with every picture that arrives, so a surface knows to draw again. */
  arrived = 0
  #held = new Map<string, Held>()
  #none = new Map<string, number>()
  #asked = new Set<string>()
  #bytes = 0
  #epoch = 0
  #decoding = 0
  #waiting: (() => void)[] = []
  readonly #url: (row: SurfaceRow, wanted: () => boolean) => Promise<string | undefined>
  constructor(url: (row: SurfaceRow, wanted: () => boolean) => Promise<string | undefined>) { this.#url = url }

  /** The picture at about `width` pixels wide, or undefined while it is on its way. */
  get(row: SurfaceRow, width: number, wanted: () => boolean = () => true): ImageBitmap | undefined {
    const source = row.picture ?? row.art?.key
    if (!source) return undefined
    const key = width + ':' + source
    const held = this.#held.get(key)
    if (held) { this.#held.delete(key); this.#held.set(key, held); return held.bitmap }
    if (!this.#asked.has(key) && (this.#none.get(key) ?? 0) < performance.now()) {
      this.#asked.add(key)
      void this.#load(row, key, width, wanted, this.#epoch)
    }
    return undefined
  }

  async #load(row: SurfaceRow, key: string, width: number, wanted: () => boolean, epoch: number) {
    let bitmap: ImageBitmap | undefined
    let left = false
    try {
      const url = row.picture ?? await this.#url(row, () => { left = !wanted(); return !left })
      if (url && epoch === this.#epoch) {
        if (this.#decoding >= DECODES) await new Promise<void>(go => this.#waiting.push(go))
        this.#decoding++
        try {
          const image = new Image()
          image.src = url
          await image.decode()
          const scale = Math.min(1, width / image.naturalWidth)
          bitmap = await createImageBitmap(image, { resizeWidth: Math.max(1, Math.round(image.naturalWidth * scale)),
            resizeHeight: Math.max(1, Math.round(image.naturalHeight * scale)), resizeQuality: 'medium' })
        } finally { this.#decoding--; this.#waiting.shift()?.() }
      }
    } catch { /* no picture: the tile keeps its own colours */ }
    if (epoch !== this.#epoch) { bitmap?.close(); return }
    this.#asked.delete(key)
    // Scrolled away before its turn: ask again if it comes back.
    if (!bitmap) { if (!left) this.#none.set(key, performance.now() + 60_000); return }
    const bytes = bitmap.width * bitmap.height * 4
    while (this.#bytes + bytes > BYTES && this.#held.size) {
      const [oldest, old] = this.#held.entries().next().value as [string, Held]
      this.#held.delete(oldest); this.#bytes -= old.bytes; old.bitmap.close()
    }
    this.#held.set(key, { bitmap, bytes }); this.#bytes += bytes
    this.arrived++
  }

  clear() {
    this.#epoch++
    for (const { bitmap } of this.#held.values()) bitmap.close()
    this.#held.clear(); this.#none.clear(); this.#asked.clear(); this.#bytes = 0
    this.arrived++
  }
}
