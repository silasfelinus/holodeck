// Draws one of the gallery's pictures at the size of its screen and reads it
// back as bytes. Runs in a worker (picture.worker.ts), or on the page where a
// browser cannot draw in one.
import { containRect, pictureLevels } from '../../../packages/gallery-core/pictureLevels.ts'
import type { Picture } from '../../../packages/gallery-core/pictureLevels.ts'

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export async function drawPicture(blob: Blob, width: number, height: number, contextOf: (width: number, height: number) => Context | null): Promise<Picture> {
  const bitmap = await createImageBitmap(blob)
  try {
    const context = contextOf(width, height)
    if (!context) throw Error('Pictures cannot be drawn here')
    // The whole picture, never cropped, on black; upside down, because the graphics chip counts rows from below.
    const r = containRect(bitmap.width, bitmap.height, width, height)
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.fillStyle = '#000'; context.fillRect(0, 0, width, height)
    context.setTransform(1, 0, 0, -1, 0, height)
    context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'medium'
    context.drawImage(bitmap, r.x, r.y, r.width, r.height)
    const { data } = context.getImageData(0, 0, width, height)
    return pictureLevels(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), width, height)
  } finally { bitmap.close() }
}
