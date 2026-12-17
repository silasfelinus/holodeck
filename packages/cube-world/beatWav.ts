import { analyzeBeat, MAX_BEAT_SECONDS } from './beatChart.ts'

// Conservative, CPU-only decoder for an already-authorized, complete WAV.
// No paths, networking, ffmpeg, or implicit truncation of the song.
const MAX_HEADER_BYTES = 65536
export const MAX_BEAT_WAV_BYTES = 48000 * 4 * MAX_BEAT_SECONDS + MAX_HEADER_BYTES

export function decodeBeatWav(bytes: Uint8Array) {
  const invalid = () => { throw Error('Unsupported or invalid beat WAV') }
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 44 ||
      bytes.byteLength > MAX_BEAT_WAV_BYTES) return invalid()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE' ||
      view.getUint32(4, true) !== bytes.byteLength - 8) return invalid()

  let format: { channels: number; rate: number; align: number } | undefined
  let data: { start: number; length: number } | undefined
  let offset = 12, chunks = 0, headers = 12
  while (offset < bytes.byteLength) {
    if (++chunks > 128 || offset + 8 > bytes.byteLength) return invalid()
    const kind = tag(offset), length = view.getUint32(offset + 4, true)
    const start = offset + 8, end = start + length, padded = end + (length % 2)
    if (padded > bytes.byteLength) return invalid()
    headers += kind === 'data' ? 8 : 8 + length + (length % 2)
    if (headers > MAX_HEADER_BYTES) return invalid()
    if (kind === 'fmt ') {
      if (format || length !== 16 || view.getUint16(start, true) !== 1) return invalid()
      const channels = view.getUint16(start + 2, true)
      const rate = view.getUint32(start + 4, true)
      const align = view.getUint16(start + 12, true)
      if (![1, 2].includes(channels) || rate < 8000 || rate > 48000 ||
          view.getUint16(start + 14, true) !== 16 || align !== channels * 2 ||
          view.getUint32(start + 8, true) !== rate * align) return invalid()
      format = { channels, rate, align }
    } else if (kind === 'data') {
      if (data || !format) return invalid()
      data = { start, length }
    }
    offset = padded
  }
  if (!format || !data || data.length % format.align !== 0) return invalid()
  const frames = data.length / format.align
  if (frames < format.rate || frames > format.rate * MAX_BEAT_SECONDS) return invalid()
  const mono = new Float32Array(frames)
  for (let i = 0; i < frames; i++) {
    const at = data.start + i * format.align
    const left = view.getInt16(at, true)
    mono[i] = format.channels === 1 ? left / 32768 :
      (left + view.getInt16(at + 2, true)) / 65536
  }
  return { samples: mono, sampleRate: format.rate }
}

export function analyzeBeatWav(bytes: Uint8Array) {
  const decoded = decodeBeatWav(bytes)
  return analyzeBeat(decoded.samples, decoded.sampleRate)
}
