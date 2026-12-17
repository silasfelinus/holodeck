// Bounded ISO BMFF/iTunes text metadata only. Never read mdat or artwork.
// Only the known moov/(udta/)meta/ilst/tag/data path is traversed.
import type { FileHandle } from 'node:fs/promises'
import type { MusicMetadata } from './mp3-metadata.ts'
const MAX_READ = 64 * 1024
const MAX_BOXES = 1024
const MAX_TEXT = 4096
const fields = { '©nam': 'title', '©ART': 'artist', '©alb': 'album' } as const
type Box = { type: string; start: number; end: number }
export async function readM4aMetadata(handle: FileHandle, size: number, budget: number) {
  let used = 0, boxes = 0
  const limit = Math.min(MAX_READ, budget)
  const empty = () => ({ metadata: undefined, used })
  const read = async (length: number, position: number) => {
    if (length > limit - used || position < 0 || length > size - position) throw Error('Read limit')
    used += length
    const data = Buffer.alloc(length)
    const result = await handle.read(data, 0, length, position)
    if (result.bytesRead !== length) throw Error('Short read')
    return data
  }
  const box = async (position: number, parentEnd: number): Promise<Box> => {
    if (++boxes > MAX_BOXES || parentEnd - position < 8) throw Error('Box limit')
    const header = await read(8, position)
    let length = header.readUInt32BE(0), headerSize = 8
    const type = header.toString('latin1', 4, 8)
    if (length === 1) {
      if (parentEnd - position < 16) throw Error('Short extended header')
      const extended = (await read(8, position + 8)).readBigUInt64BE()
      if (extended > BigInt(parentEnd - position)) throw Error('Box bounds')
      length = Number(extended); headerSize = 16
    } else if (length === 0) length = parentEnd - position
    if (length < headerSize || length > parentEnd - position) throw Error('Box bounds')
    return { type, start: position + headerSize, end: position + length }
  }
  const metadata: MusicMetadata = {}
  const walk = async (start: number, end: number, stage: 'root' | 'moov' | 'udta' | 'meta' | 'ilst' | 'tag', field?: keyof MusicMetadata) => {
    for (let pos = start; pos < end;) {
      const child = await box(pos, end)
      pos = child.end
      if (stage === 'root' && child.type === 'moov') await walk(child.start, child.end, 'moov')
      else if (stage === 'moov' && child.type === 'udta') await walk(child.start, child.end, 'udta')
      else if ((stage === 'moov' || stage === 'udta') && child.type === 'meta') {
        if (child.end - child.start < 4) throw Error('Short meta')
        if ((await read(4, child.start)).readUInt32BE() === 0)
          await walk(child.start + 4, child.end, 'meta')
      } else if (stage === 'meta' && child.type === 'ilst') await walk(child.start, child.end, 'ilst')
      else if (stage === 'ilst' && Object.hasOwn(fields, child.type)) {
        const key = fields[child.type as keyof typeof fields]
        if (!metadata[key]) await walk(child.start, child.end, 'tag', key)
      } else if (stage === 'tag' && child.type === 'data' && field && !metadata[field]) {
        const length = child.end - child.start
        if (length < 8 || length > MAX_TEXT + 8) continue
        const flags = await read(8, child.start)
        // iTunes UTF-8 data type 1; ignore binary, numeric and other types.
        if (flags.readUInt32BE(0) !== 1) continue
        const bytes = await read(length - 8, child.start + 8)
        try {
          const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
            .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 160)
          if (text) metadata[field] = text
        } catch { /* Invalid text is not metadata. */ }
      }
    }
  }
  try {
    if (!Number.isSafeInteger(size) || size < 16) return empty()
    const first = await box(0, size)
    if (first.type !== 'ftyp' || first.end - first.start < 8) return empty()
    await walk(first.end, size, 'root')
    return { metadata: Object.keys(metadata).length ? metadata : undefined, used }
  } catch { return empty() }
}
