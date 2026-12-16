// Read only bounded, textual MP3 tags. Never decode audio, artwork, URLs,
// compressed frames, unsynchronised tags or arbitrary embedded payloads.
import type { FileHandle } from 'node:fs/promises'
export type MusicMetadata = { title?: string; artist?: string; album?: string }
export const MAX_ID3_BYTES = 64 * 1024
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
export function id3BodySize(header: Buffer): number | undefined {
  if (header.length !== 10 || header.toString('ascii', 0, 3) !== 'ID3' ||
      (header[3] !== 3 && header[3] !== 4) || header[5] !== 0) return undefined
  const size = syncsafe(header.subarray(6, 10))
  return size !== undefined && size <= MAX_ID3_BYTES ? size : undefined
}
export function parseId3v2(header: Buffer, body: Buffer): MusicMetadata {
  const size = id3BodySize(header)
  if (size === undefined || body.length !== size) return {}
  const result: MusicMetadata = {}
  const fields = { TIT2: 'title', TPE1: 'artist', TALB: 'album' } as const
  for (let offset = 0; offset + 10 <= body.length;) {
    const name = body.toString('ascii', offset, offset + 4)
    if (!/^[A-Z0-9]{4}$/.test(name)) break
    const length = header[3] === 4 ? syncsafe(body.subarray(offset + 4, offset + 8)) : body.readUInt32BE(offset + 4)
    if (length === undefined || !length || length > body.length - offset - 10) break
    if (Object.hasOwn(fields, name) && body[offset + 8] === 0 && body[offset + 9] === 0) {
      const field = fields[name as keyof typeof fields]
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
  const bodySize = id3BodySize(header)
  const v2 = bodySize === undefined ? {} : parseId3v2(header, await read(bodySize, 10))
  const v1 = size >= 128 ? parseId3v1(await read(128, size - 128)) : {}
  const metadata = { ...v1, ...v2 }
  return { metadata: Object.keys(metadata).length ? metadata : undefined, used }
}
