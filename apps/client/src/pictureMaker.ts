// The gallery's pictures, decoded and sized away from the page (t-032): one
// worker, started with the first picture and stopped on the way out.
import { drawPicture } from './pictureDraw'
import type { PictureAnswer, PictureAsk } from './picture.worker'
import type { Picture } from '../../../packages/gallery-core/pictureLevels.ts'

export class PictureMaker {
  #worker: Worker | null | undefined
  #asked = new Map<number, { ask: PictureAsk; done: (picture: Picture | undefined) => void }>()
  #id = 0
  #canvas?: HTMLCanvasElement
  /** The file as a picture for a screen of this many pixels; undefined when it is no picture this browser can read. */
  make(blob: Blob, width: number, height: number): Promise<Picture | undefined> {
    const worker = this.#worker === undefined ? this.#start() : this.#worker
    if (!worker) return this.#here(blob, width, height)
    return new Promise(done => {
      const ask = { id: ++this.#id, blob, width, height }
      this.#asked.set(ask.id, { ask, done })
      worker.postMessage(ask)
    })
  }
  #start() {
    if (typeof Worker !== 'function' || typeof OffscreenCanvas === 'undefined') return this.#worker = null
    try {
      const worker = this.#worker = new Worker(new URL('./picture.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<PictureAnswer>) => {
        if (data.cannot) { this.#giveUp(); return }
        const waiting = this.#asked.get(data.id)
        this.#asked.delete(data.id)
        waiting?.done(data.picture)
      }
      worker.onerror = () => this.#giveUp()
      return worker
    } catch { return this.#worker = null }
  }
  /** No drawing in a worker here: what was asked, and everything after it, is made on the page. */
  #giveUp() {
    this.#worker?.terminate(); this.#worker = null
    const asked = [...this.#asked.values()]
    this.#asked.clear()
    for (const { ask, done } of asked) void this.#here(ask.blob, ask.width, ask.height).then(done)
  }
  #here(blob: Blob, width: number, height: number): Promise<Picture | undefined> {
    const canvas = this.#canvas ??= document.createElement('canvas')
    return drawPicture(blob, width, height, () => { canvas.width = width; canvas.height = height; return canvas.getContext('2d', { alpha: false, willReadFrequently: true }) }).catch(() => undefined)
  }
  /** Nobody is looking any more; the next picture starts it again. */
  rest() {
    if (this.#worker) { this.#worker.terminate(); this.#worker = undefined }
    for (const { done } of this.#asked.values()) done(undefined)
    this.#asked.clear()
  }
}
