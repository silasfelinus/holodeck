// Read only bounded, textual MP3 tags. Never decode audio, artwork, URLs,
// compressed frames, unsynchronised tags or arbitrary embedded payloads.
import type { FileHandle } from 'node:fs/promises'
export type MusicMetadata = { title?: string; artist?: string; album?: string }
export const MAX_ID3_BYTES = 64 * 1024
/** A tag with pictures in it can be much larger than its words; they are stepped over, never read here. */
const MAX_ID3_TAG = 32 * 1024 ** 2
const MAX_FRAMES = 256
function syncsafe(bytes: Uint8Array): number | undefined {
  if (bytes.length !== 4 || bytes.some(byte => byte > 127)) return undefined
  return bytes.reduce((value, byte) => value * 128 + byte, 0)
}
function clean(value: string): string | undefined {
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 160) || undefined
}
function decode(frame: Buffer): string | undefined {
  if (frame.length < 2) return undefined
  const encoding = frame[0], data = frame.subarray(1)
  try {
    let value: string
    if (encoding === 0) value = data.toString('latin1')
    else if (encoding === 3) value = new TextDecoder('utf-8', { fatal: true }).decode(data)
    else if (encoding === 2) value = new TextDecoder('utf-16be', { fatal: true }).decode(data)
    else if (encoding === 1 && data[0] === 255 && data[1] === 254)
      value = new TextDecoder('utf-16le', { fatal: true }).decode(data.subarray(2))
    else if (encoding === 1 && data[0] === 254 && data[1] === 255)
      value = new TextDecoder('utf-16be', { fatal: true }).decode(data.subarray(2))
    else return undefined
    return clean(value.split('\0')[0] ?? '')
  } catch { return undefined }
}
/** The whole length of a tag this reader understands, whatever is in it. */
export function id3TagSize(header: Buffer): number | undefined {
  if (header.length !== 10 || header.toString('ascii', 0, 3) !== 'ID3' ||
      (header[3] !== 3 && header[3] !== 4) || header[5] !== 0) return undefined
  const size = syncsafe(header.subarray(6, 10))
  return size !== undefined && size <= MAX_ID3_TAG ? size : undefined
}
export function id3BodySize(header: Buffer): number | undefined {
  const size = id3TagSize(header)
  return size !== undefined && size <= MAX_ID3_BYTES ? size : undefined
}
/** Every frame of a tag in order: its name, where its content starts in the file, and how long that is. Nothing but the 10-byte headers is read. */
export async function* id3Frames(header: Buffer, read: (length: number, position: number) => Promise<Buffer>) {
  const size = id3TagSize(header)
  if (size === undefined) return
  for (let offset = 0, seen = 0; offset + 10 <= size && seen < MAX_FRAMES; seen++) {
    const frame = await read(10, 10 + offset)
    const name = frame.length === 10 ? frame.toString('ascii', 0, 4) : ''
    if (!/^[A-Z0-9]{4}$/.test(name)) return
    const length = header[3] === 4 ? syncsafe(frame.subarray(4, 8)) : frame.readUInt32BE(4)
    if (length === undefined || !length || length > size - offset - 10) return
    yield { name, plain: frame[8] === 0 && frame[9] === 0, start: 20 + offset, length }
    offset += length + 10
  }
}
const FIELDS = { TIT2: 'title', TPE1: 'artist', TALB: 'album' } as const
export function parseId3v2(header: Buffer, body: Buffer): MusicMetadata {
  const size = id3BodySize(header)
  if (size === undefined || body.length !== size) return {}
  const result: MusicMetadata = {}
  for (let offset = 0; offset + 10 <= body.length;) {
    const name = body.toString('ascii', offset, offset + 4)
    if (!/^[A-Z0-9]{4}$/.test(name)) break
    const length = header[3] === 4 ? syncsafe(body.subarray(offset + 4, offset + 8)) : body.readUInt32BE(offset + 4)
    if (length === undefined || !length || length > body.length - offset - 10) break
    if (Object.hasOwn(FIELDS, name) && body[offset + 8] === 0 && body[offset + 9] === 0) {
      const field = FIELDS[name as keyof typeof FIELDS]
      const value = decode(body.subarray(offset + 10, offset + 10 + length))
      if (value && !result[field]) result[field] = value
    }
    offset += length + 10
  }
  return result
}
export function parseId3v1(tail: Buffer): MusicMetadata {
  if (tail.length !== 128 || tail.toString('ascii', 0, 3) !== 'TAG') return {}
  const result: MusicMetadata = {}
  for (const [key, offset] of [['title', 3], ['artist', 33], ['album', 63]] as const) {
    const value = clean(tail.toString('latin1', offset, offset + 30).split('\0')[0] ?? '')
    if (value) result[key] = value
  }
  return result
}
export async function readMp3Metadata(handle: FileHandle, size: number, budget: number) {
  let used = 0
  const read = async (length: number, position: number) => {
    if (length > budget - used || position + length > size) return Buffer.alloc(0)
    used += length
    const data = Buffer.alloc(length)
    const result = await handle.read(data, 0, length, position)
    return data.subarray(0, result.bytesRead)
  }
  const header = await read(10, 0)
  // A record's cover sits inside its tag and is usually larger than the limit
  // on words: step from frame to frame and read only the three with names in them.
  const largeTag = async () => {
    const result: MusicMetadata = {}
    for await (const frame of id3Frames(header, read)) {
      const field = Object.hasOwn(FIELDS, frame.name) ? FIELDS[frame.name as keyof typeof FIELDS] : undefined
      if (!field || result[field] || !frame.plain || frame.length > 4096) continue
      const value = decode(await read(frame.length, frame.start))
      if (value) result[field] = value
      if (result.title && result.artist && result.album) break
    }
    return result
  }
  const bodySize = id3BodySize(header)
  const v2 = bodySize === undefined ? await largeTag() : parseId3v2(header, await read(bodySize, 10))
  const v1 = size >= 128 ? parseId3v1(await read(128, size - 128)) : {}
  const metadata = { ...v1, ...v2 }
  return { metadata: Object.keys(metadata).length ? metadata : undefined, used }
}
