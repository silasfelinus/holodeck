// The table of contents of a RAR 4 or RAR 5 archive, read from its own block
// headers with one small read per file. It lets a comic show one page without
// the rest of the archive crossing the network: a page kept uncompressed is
// read in place, and a compressed one is handed to the archiver as a small
// archive of its own. Nothing is decompressed here.
import type { FileHandle } from 'node:fs/promises'
import { crc32 } from 'node:zlib'
import { readExactly } from './documents.ts'

export type RarFile = { name: string; size: number; packed: number
  /** Where its own header and then its data start. */
  header: number; data: number
  stored: boolean
  /** Can be unpacked without the files before it. */
  alone: boolean }
export type RarIndex = { head: Buffer; files: RarFile[] }

const RAR4 = Buffer.from('526172211a0700', 'hex'), RAR5 = Buffer.from('526172211a070100', 'hex')
const END4 = Buffer.from('c43d7b00400700', 'hex'), END5 = Buffer.from('1d77565103050400', 'hex')
const MAX_BLOCKS = 20_000
const PEEK = 512
/** Thrown inside only: this archive is better given to the archiver whole. */
class Unread extends Error {}

/** A block's header bytes, however long it says it is. */
async function block(handle: FileHandle, size: number, at: number, length: (peek: Buffer) => number) {
  const peek = await readExactly(handle, Math.min(PEEK, size - at), at)
  if (!peek) throw new Unread()
  const whole = length(peek)
  if (!(whole >= 7) || whole > 2 * 1024 ** 2 || at + whole > size) throw new Unread()
  const bytes = whole <= peek.length ? peek.subarray(0, whole) : await readExactly(handle, whole, at)
  if (!bytes) throw new Unread()
  return bytes
}

async function rar4(handle: FileHandle, size: number): Promise<RarIndex> {
  let at = RAR4.length, head: Buffer | undefined, solid = false
  const files: RarFile[] = []
  for (let blocks = 0; at < size; blocks++) {
    if (blocks >= MAX_BLOCKS) throw new Unread()
    if (size - at < 7) break
    const bytes = await block(handle, size, at, peek => peek.length < 7 ? 0 : peek.readUInt16LE(5))
    if ((crc32(bytes.subarray(2)) & 0xffff) !== bytes.readUInt16LE(0)) throw new Unread()
    const type = bytes[2]!, flags = bytes.readUInt16LE(3)
    if (type === 0x7b) break
    if (type === 0x73) {
      // Several volumes, or names that are encrypted too.
      if (head || flags & 0x0081) throw new Unread()
      solid = !!(flags & 0x0008)
      head = Buffer.concat([RAR4, bytes])
      at += bytes.length; continue
    }
    if (!head) throw new Unread()
    let packed = flags & 0x8000 && bytes.length >= 11 ? bytes.readUInt32LE(7) : 0
    if (type === 0x74) {
      if (bytes.length < 32) throw new Unread()
      let plain = bytes.readUInt32LE(11), start = 32
      if (flags & 0x100) { if (bytes.length < 40) throw new Unread(); packed += bytes.readUInt32LE(32) * 2 ** 32; plain += bytes.readUInt32LE(36) * 2 ** 32; start = 40 }
      // Continued from or in another volume, or encrypted.
      if (flags & 0x0007) throw new Unread()
      const raw = bytes.subarray(start, start + bytes.readUInt16LE(26)), end = raw.indexOf(0)
      const name = (end < 0 ? raw : raw.subarray(0, end)).toString('utf8').replaceAll('\\', '/')
      const data = at + bytes.length
      if ((flags & 0xe0) !== 0xe0 && name) files.push({ name, size: plain, packed, header: at, data, stored: bytes[25] === 0x30 && packed === plain, alone: !(flags & 0x10) && (!solid || !files.length) })
    }
    at += bytes.length + packed
    // Data past the end of the file: torn.
    if (!Number.isSafeInteger(at) || at > size) throw new Unread()
  }
  if (!head) throw new Unread()
  return { head, files }
}

/** RAR 5's variable-length numbers, read one after another. */
class Numbers {
  at: number
  readonly bytes: Buffer
  constructor(bytes: Buffer, at: number) { this.bytes = bytes; this.at = at }
  next() {
    let value = 0
    for (let i = 0; i < 8; i++) {
      const byte = this.bytes[this.at++]
      if (byte === undefined) throw new Unread()
      value += (byte & 127) * 2 ** (7 * i)
      if (!(byte & 128)) { if (!Number.isSafeInteger(value)) throw new Unread(); return value }
    }
    throw new Unread()
  }
}

async function rar5(handle: FileHandle, size: number): Promise<RarIndex> {
  let at = RAR5.length, head: Buffer | undefined, solid = false
  const files: RarFile[] = []
  for (let blocks = 0; at < size; blocks++) {
    if (blocks >= MAX_BLOCKS) throw new Unread()
    const bytes = await block(handle, size, at, peek => { const numbers = new Numbers(peek, 4), length = numbers.next(); return numbers.at + length })
    if (crc32(bytes.subarray(4)) !== bytes.readUInt32LE(0)) throw new Unread()
    const numbers = new Numbers(bytes, 4)
    numbers.next()
    const type = numbers.next(), flags = numbers.next(), extra = flags & 1 ? numbers.next() : 0, packed = flags & 2 ? numbers.next() : 0
    if (type === 5) break
    // 4 is an archive whose headers are encrypted.
    if (type === 4 || (type !== 1 && !head)) throw new Unread()
    if (type === 1) {
      const archive = numbers.next()
      if (head || archive & 1) throw new Unread()
      solid = !!(archive & 4)
      head = Buffer.concat([RAR5, bytes])
    } else if (type === 2) {
      if (flags & 0x18) throw new Unread()
      const file = numbers.next(), plain = numbers.next()
      numbers.next()
      if (file & 2) numbers.at += 4
      if (file & 4) numbers.at += 4
      const method = numbers.next()
      numbers.next()
      const length = numbers.next(), name = bytes.toString('utf8', numbers.at, numbers.at + length)
      // Records after the name: the first kind says the file is encrypted.
      if (extra > bytes.length) throw new Unread()
      for (const record = new Numbers(bytes, bytes.length - extra); extra && record.at < bytes.length;) {
        const wide = record.next(), next = record.at + wide
        if (record.next() === 1) throw new Unread()
        record.at = next
      }
      if (!(file & 1) && !(file & 8) && name) files.push({ name, size: plain, packed, header: at, data: at + bytes.length,
        stored: (method >> 7 & 7) === 0 && packed === plain, alone: !(method & 0x40) && (!solid || !files.length) })
    }
    at += bytes.length + packed
    // Data past the end of the file: torn.
    if (!Number.isSafeInteger(at) || at > size) throw new Unread()
  }
  if (!head) throw new Unread()
  return { head, files }
}

/** What is in the archive, or nothing when it is encrypted, in volumes, torn or unusual. */
export async function rarIndex(handle: FileHandle, size: number): Promise<RarIndex | undefined> {
  const start = await readExactly(handle, Math.min(8, size), 0)
  try {
    if (start?.equals(RAR5)) return await rar5(handle, size)
    if (start?.subarray(0, 7).equals(RAR4)) return await rar4(handle, size)
  } catch (error) { if (!(error instanceof Unread)) throw error }
  return undefined
}

/** An archive holding just this file, as the pieces to stream. */
export async function* rarOf(handle: FileHandle, index: RarIndex, file: RarFile): AsyncGenerator<Buffer> {
  yield index.head
  for (let at = file.header, end = file.data + file.packed; at < end; at += 1024 ** 2) {
    const data = await readExactly(handle, Math.min(1024 ** 2, end - at), at)
    if (!data) throw new Error('Archive ended early')
    yield data
  }
  // Without its closing block libarchive takes the archive for a torn one.
  yield index.head.subarray(0, 8).equals(RAR5) ? END5 : END4
}
