// Bounded Ogg Vorbis and Opus comment packet reader. No audio decoding,
// artwork, arbitrary payloads or multiplexed/chained streams are indexed.
import type { FileHandle } from 'node:fs/promises'
import { parseVorbisComments } from './flac-metadata.ts'
const MAX_PACKET = 64 * 1024 + 8
const MAX_PAGES = 16
export async function readOggMetadata(handle: FileHandle, size: number, budget: number) {
  let used = 0
  const read = async (length: number, position: number) => {
    if (length > budget - used || position + length > size) return Buffer.alloc(0)
    used += length
    const data = Buffer.alloc(length)
    const result = await handle.read(data, 0, length, position)
    return data.subarray(0, result.bytesRead)
  }
  const empty = () => ({ metadata: undefined, used })
  let position = 0, serial: number | undefined, sequence = 0
  let codec: 'opus' | 'vorbis' | undefined
  let parts: Buffer[] = [], packetSize = 0
  for (let page = 0; page < MAX_PAGES; page++) {
    const header = await read(27, position)
    if (header.length !== 27 || !header.subarray(0, 4).equals(Buffer.from('OggS')) ||
        header[4] !== 0 || (header[5]! & ~7) !== 0) return empty()
    const flags = header[5]!
    const stream = header.readUInt32LE(14)
    if (page === 0) {
      if (!(flags & 2) || (flags & 1) || header.readUInt32LE(18) !== 0) return empty()
      serial = stream
    } else if (stream !== serial || (flags & 2) || !!(flags & 1) !== (packetSize > 0)) return empty()
    if (header.readUInt32LE(18) !== sequence++) return empty()
    const count = header[26]!
    if (!count) return empty()
    const laces = await read(count, position + 27)
    if (laces.length !== count) return empty()
    let body = position + 27 + count
    const end = body + laces.reduce((total, length) => total + length, 0)
    if (end > size) return empty()
    for (const length of laces) {
      if (packetSize + length > MAX_PACKET) return empty()
      const bytes = await read(length, body)
      if (bytes.length !== length) return empty()
      parts.push(bytes); packetSize += length; body += length
      if (length === 255) continue
      const packet = Buffer.concat(parts, packetSize)
      parts = []; packetSize = 0
      if (!codec) {
        if (packet.length >= 19 && packet.subarray(0, 8).equals(Buffer.from('OpusHead')) &&
            packet[8] === 1 && packet[9]! > 0) codec = 'opus'
        else if (packet.length >= 30 && packet[0] === 1 && packet.subarray(1, 7).equals(Buffer.from('vorbis')) &&
            packet.readUInt32LE(7) === 0 && packet[11]! > 0) codec = 'vorbis'
        else return empty()
      } else {
        let comments: Buffer
        if (codec === 'opus' && packet.subarray(0, 8).equals(Buffer.from('OpusTags')))
          comments = packet.subarray(8)
        else if (codec === 'vorbis' && packet[0] === 3 &&
            packet.subarray(1, 7).equals(Buffer.from('vorbis')) && packet.at(-1) === 1)
          comments = packet.subarray(7, -1)
        else return empty()
        const tags = parseVorbisComments(comments)
        return { metadata: Object.keys(tags).length ? tags : undefined, used }
      }
    }
    if (flags & 4) return empty()
    position = end
  }
  return empty()
}
