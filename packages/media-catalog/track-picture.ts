// The cover kept inside a music file: ID3v2 (MP3), FLAC and M4A. Only the
// known boxes and frames on the way to it are read; the sound never is. The
// front cover wins over any other picture. Ogg and Opus covers are not read.
import type { FileHandle } from 'node:fs/promises'
import { mediaMime } from './delivery.ts'
import { id3Frames } from './mp3-metadata.ts'

const MAX_PICTURE = 12 * 1024 ** 2
const MAX_STEPS = 512
const FRONT = 3
type Found = { start: number; length: number; front: boolean }
type Read = (length: number, position: number) => Promise<Buffer>

/** Where the picture starts after its type, name and description, or undefined when it is not one. */
function insideApic(head: Buffer) {
  const encoding = head[0]
  const mimeEnd = head.indexOf(0, 1)
  if (encoding === undefined || encoding > 3 || mimeEnd < 1 || mimeEnd > 64) return undefined
  const front = head[mimeEnd + 1] === FRONT
  let at = mimeEnd + 2
  if (encoding === 1 || encoding === 2) { while (at + 1 < head.length && (head[at] || head[at + 1])) at += 2; at += 2 }
  else { while (at < head.length && head[at]) at++; at++ }
  return at <= head.length ? { at, front } : undefined
}
async function inMp3(read: Read): Promise<Found[]> {
  const found: Found[] = []
  for await (const frame of id3Frames(await read(10, 0), read)) {
    if (frame.name !== 'APIC' || !frame.plain) continue
    const inside = insideApic(await read(Math.min(frame.length, 1024), frame.start))
    if (inside && inside.at < frame.length) found.push({ start: frame.start + inside.at, length: frame.length - inside.at, front: inside.front })
  }
  return found
}
async function inFlac(read: Read, size: number): Promise<Found[]> {
  const found: Found[] = []
  if ((await read(4, 0)).toString('latin1') !== 'fLaC') return found
  for (let at = 4, step = 0; step < MAX_STEPS; step++) {
    const header = await read(4, at)
    if (header.length !== 4) break
    const length = header.readUIntBE(1, 3), start = at + 4
    if (length > size - start) break
    if ((header[0]! & 127) === 6) {
      const head = await read(Math.min(length, 1024), start)
      const mime = head.length >= 8 ? head.readUInt32BE(4) : Infinity
      const words = 8 + mime + 4 <= head.length ? head.readUInt32BE(8 + mime) : Infinity
      const data = 8 + mime + 4 + words + 16
      if (data + 4 <= head.length) {
        const bytes = head.readUInt32BE(data)
        if (data + 4 + bytes <= length) found.push({ start: start + data + 4, length: bytes, front: head.readUInt32BE(0) === FRONT })
      }
    }
    at = start + length
    if (header[0]! & 128) break
  }
  return found
}
const INTO: Record<string, number> = { moov: 0, udta: 0, meta: 4, ilst: 0, covr: 0 }
async function inM4a(read: Read, size: number): Promise<Found[]> {
  const found: Found[] = []
  let steps = 0
  const walk = async (from: number, to: number, inCover: boolean): Promise<void> => {
    for (let at = from; at + 8 <= to && ++steps < MAX_STEPS;) {
      const header = await read(16, at)
      if (header.length < 8) return
      let length = header.readUInt32BE(0), start = at + 8
      const type = header.toString('latin1', 4, 8)
      if (length === 1) { if (header.length < 16) return; length = Number(header.readBigUInt64BE(8)); start = at + 16 } else if (length === 0) length = to - at
      if (length < start - at || length > to - at) return
      const end = at + length
      if (inCover) { if (type === 'data' && end - start > 8) found.push({ start: start + 8, length: end - start - 8, front: true }) }
      else if (Object.hasOwn(INTO, type)) await walk(start + INTO[type]!, end, type === 'covr')
      at = end
    }
  }
  await walk(0, size, false)
  return found
}

export async function readTrackPicture(handle: Pick<FileHandle, 'read'>, size: number, extension: string): Promise<{ data: Buffer; mime: string } | undefined> {
  const read: Read = async (length, position) => {
    const data = Buffer.alloc(Math.max(0, Math.min(length, size - position)))
    let done = 0
    while (done < data.length) {
      const { bytesRead } = await handle.read(data, done, data.length - done, position + done)
      if (!bytesRead) break
      done += bytesRead
    }
    return data.subarray(0, done)
  }
  const kind = extension.toLowerCase()
  const found = kind === '.mp3' ? await inMp3(read) : kind === '.flac' ? await inFlac(read, size) : kind === '.m4a' || kind === '.m4b' ? await inM4a(read, size) : []
  const best = found.filter(row => row.length > 64 && row.length <= MAX_PICTURE).sort((a, b) => Number(b.front) - Number(a.front))[0]
  if (!best) return undefined
  const data = await read(best.length, best.start)
  if (data.length !== best.length) return undefined
  // What it says it is does not count, only its own first bytes.
  for (const type of ['.jpg', '.png', '.webp', '.gif']) { const mime = mediaMime(type, data.subarray(0, 64)); if (mime) return { data, mime } }
  return undefined
}
