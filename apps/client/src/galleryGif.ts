// A small moving preview, not 32 unrestricted full-size GIF decoders. The
// original is private and discarded after a few bounded frames are sampled.
export type GalleryAnimation = { frames: ImageBitmap[]; interval: number }
const MAX_BYTES = 4 * 1024 * 1024
const MAX_PIXELS = 2_000_000
const MAX_FRAMES = 8

export async function gifFrames(response: Response): Promise<GalleryAnimation | undefined> {
  if (Number(response.headers.get('content-length')) > MAX_BYTES || !response.body) return
  const reader = response.body.getReader()
  const parts: Uint8Array<ArrayBuffer>[] = []
  let bytes = 0
  try {
    for (;;) {
      const {done, value} = await reader.read()
      if (done) break
      bytes += value.length
      if (bytes > MAX_BYTES) { void reader.cancel(); return }
      parts.push(new Uint8Array(value))
    }
  } finally { reader.releaseLock() }
  const buffer = await new Blob(parts).arrayBuffer(), header = new DataView(buffer)
  if (buffer.byteLength < 13) return
  const width = header.getUint16(6, true), height = header.getUint16(8, true)
  if (!width || !height || width * height > MAX_PIXELS) return
  const scale = Math.min(1, 160 / Math.max(width, height))
  const decoder = new ImageDecoder({ data: buffer, type: 'image/gif', desiredWidth: Math.max(1, Math.round(width * scale)), desiredHeight: Math.max(1, Math.round(height * scale)) })
  const frames: ImageBitmap[] = []
  try {
    await decoder.tracks.ready
    const count = decoder.tracks.selectedTrack?.frameCount ?? 0
    if (count < 2 || count > 240) return
    const samples = Math.min(MAX_FRAMES, count)
    let time = 0
    for (let i = 0; i < samples; i++) {
      const { image } = await decoder.decode({ frameIndex: Math.floor(i * count / samples) })
      try {
        time += (image.duration ?? 250_000) / 1000
        frames.push(await createImageBitmap(image, { resizeWidth: Math.max(1, Math.round(width * scale)), resizeHeight: Math.max(1, Math.round(height * scale)) }))
      } finally { image.close() }
    }
    return { frames, interval: Math.max(150, Math.min(1500, time / samples * count / samples)) }
  } catch { frames.forEach(frame => frame.close()); return }
  finally { decoder.close() }
}
