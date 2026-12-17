// FLAC Vorbis comments only. Skip other blocks without decoding their payload.
import type { FileHandle } from 'node:fs/promises'
import type { MusicMetadata } from './mp3-metadata.ts'
const MAX_COMMENT_BYTES = 64 * 1024
const MAX_BLOCKS = 128
export function parseVorbisComments(data: Buffer): MusicMetadata {
  if (data.length < 8 || data.length > MAX_COMMENT_BYTES) return {}
  let offset = 0
  const length = () => {
    if (offset + 4 > data.length) return undefined
    const size = data.readUInt32LE(offset); offset += 4
    return size
  }
  const vendor = length()
  if (vendor === undefined || vendor > data.length - offset) return {}
  offset += vendor
  const count = length()
  if (count === undefined || count > 4096 || count > Math.floor((data.length - offset) / 4)) return {}
  const fields = { TITLE: 'title', ARTIST: 'artist', ALBUM: 'album' } as const
  const metadata: MusicMetadata = {}
  for (let i = 0; i < count; i++) {
    const size = length()
    if (size === undefined || size > data.length - offset) return {}
    const bytes = data.subarray(offset, offset + size); offset += size
    const separator = bytes.indexOf(61)
    if (separator < 1 || separator > 16) continue
    const key = bytes.toString('latin1', 0, separator).toUpperCase()
    if (!Object.hasOwn(fields, key)) continue
    const field = fields[key as keyof typeof fields]
    if (metadata[field]) continue
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(separator + 1))
        .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 160)
      if (text) metadata[field] = text
    } catch { /* Ignore invalid text fields. */ }
  }
  return offset === data.length ? metadata : {}
}
export async function readFlacMetadata(handle: FileHandle, size: number, budget: number) {
  let used = 0
  const read = async (length: number, position: number) => {
    if (length > budget - used || position + length > size) return Buffer.alloc(0)
    used += length
    const data = Buffer.alloc(length)
    const result = await handle.read(data, 0, length, position)
    return data.subarray(0, result.bytesRead)
  }
  const empty = () => ({ metadata: undefined, used })
  const signature = await read(4, 0)
  if (!signature.equals(Buffer.from('fLaC'))) return empty()
  let offset = 4
  let metadata: MusicMetadata | undefined
  for (let i = 0; i < MAX_BLOCKS; i++) {
    const header = await read(4, offset)
    if (header.length !== 4) return empty()
    const type = header[0]! & 127
    const last = (header[0]! & 128) !== 0
    const length = header.readUIntBE(1, 3)
    offset += 4
    if (length > size - offset || type === 127 ||
        (i === 0 ? type !== 0 || length !== 34 : type === 0)) return empty()
    if (type === 4 && length <= MAX_COMMENT_BYTES && !metadata) {
      const data = await read(length, offset)
      if (data.length !== length) return empty()
      const tags = parseVorbisComments(data)
      if (Object.keys(tags).length) metadata = tags
    }
    offset += length
    if (last) return { metadata, used }
  }
  return empty()
}
