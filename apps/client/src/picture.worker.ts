// Decodes the gallery's pictures and makes their smaller copies, so that a new
// one on a screen costs the page and the headset next to nothing. Nothing is
// fetched here and nothing is kept: a file comes in, its bytes go back.
import { drawPicture } from './pictureDraw'
import type { Picture } from '../../../packages/gallery-core/pictureLevels.ts'

export type PictureAsk = { id: number; blob: Blob; width: number; height: number }
export type PictureAnswer = { id: number; picture?: Picture; cannot?: true }
const scope = globalThis as unknown as { onmessage: ((event: { data: PictureAsk }) => void) | null; postMessage(message: PictureAnswer, transfer?: Transferable[]): void }
const able = (() => { try { return !!new OffscreenCanvas(1, 1).getContext('2d') } catch { return false } })()
let canvas: OffscreenCanvas | undefined, context: OffscreenCanvasRenderingContext2D | null = null
const contextOf = (width: number, height: number) => {
  if (!canvas || !context) { canvas = new OffscreenCanvas(width, height); context = canvas.getContext('2d', { alpha: false, willReadFrequently: true }) }
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height }
  return context
}
// One after the other: they share the canvas.
let last: Promise<unknown> = Promise.resolve()
scope.onmessage = ({ data: { id, blob, width, height } }) => {
  last = last.then(async () => {
    try {
      const picture = await drawPicture(blob, width, height, contextOf)
      scope.postMessage({ id, picture }, picture.levels.map(l => l.buffer as ArrayBuffer))
    } catch { scope.postMessage(able ? { id } : { id, cannot: true }) }
  })
}
