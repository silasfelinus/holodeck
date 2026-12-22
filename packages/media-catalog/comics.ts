// The pages inside a comic. A CBZ is read in place, one page at a time. So is
// a CBR whose pages stand on their own (rar.ts): a page kept uncompressed is
// just read, and a compressed one goes through a local archiver (Windows' own
// tar.exe is libarchive and reads RAR 4 and 5) by itself. Only a "solid" or
// unusual CBR is unpacked whole, once, into a plain ZIP in the private index
// folder.
// The archiver gets bytes on standard input and never a path, and nothing is
// extracted to disk under a name an archive chose.
import type { FileHandle } from 'node:fs/promises'
import { lstat, mkdir, open, readdir, realpath, rename, unlink } from 'node:fs/promises'
import { constants } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { isAbsolute, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { crc32, inflateRaw } from 'node:zlib'
import { mediaMime, MediaAccessError } from './delivery.ts'
import { comicPage, readExactly, zipMembers } from './documents.ts'
import type { Member } from './documents.ts'
import { rarIndex, rarOf } from './rar.ts'
import type { RarFile, RarIndex } from './rar.ts'

const inflate = promisify(inflateRaw)
const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
/** The file is where it was listed, but its pages cannot be opened. */
export class ComicError extends MediaAccessError {
  readonly reason: ComicFault
  /** Worth trying again at once: it ran out of time, or the share did not answer. */
  readonly passing: boolean
  constructor(reason: ComicFault = 'damaged', passing = false) { super(); this.reason = reason; this.passing = passing }
}
/** `unpack`: the archiver could not. `missing`, `changed`, `linked`: the file is not as it was listed. */
export type ComicFault = 'damaged' | 'unpack' | 'missing' | 'changed' | 'linked'
/** One page, unpacked. The photo pipeline takes nothing larger either. */
export const MAX_PAGE = 64 * 1024 ** 2
const MAX_PAGES = 2_000
const MAX_COMIC = 2 * 1024 ** 3
const HELD_BYTES = 96 * 1024 ** 2
const STORE_BYTES = 8 * 1024 ** 3
const STORE_FILES = 400
const SOURCE_CHUNK = 1024 ** 2
/** A whole archive may have to come over a slow link first; whoever asks again joins the same run. */
const WHOLE_MS = 15 * 60_000

export type ComicFormat = 'cbz' | 'cbr'
/** An already verified, open comic file; `version` names its exact contents. */
export type ComicSource = { handle: FileHandle; size: number; version: string; format: ComicFormat }
export type ComicPage = { mime: string; size: number; head: Buffer; data?: Buffer }
type Picture = { name: string; data: Buffer }
/** Unpack an archive given as bytes into its pictures, in the archive's own order. */
export type ComicArchiver = (source: AsyncIterable<Buffer>, signal: AbortSignal) => AsyncGenerator<Picture>

/** Pages in reading order. */
export const inOrder = <T extends { name: string }>(pages: readonly T[]) => [...pages].sort((a, b) => natural.compare(a.name, b.name))

function pictureMime(data: Buffer) {
  for (const extension of ['.jpg', '.png', '.webp', '.gif', '.avif']) { const mime = mediaMime(extension, data.subarray(0, 64)); if (mime) return mime }
  throw new ComicError()
}

async function zipPages(handle: FileHandle, size: number) {
  const members = (await zipMembers(handle, size))?.filter(member => !member.directory && comicPage(member.name) && member.size > 0 && member.size <= MAX_PAGE)
  if (!members?.length) throw new ComicError()
  return inOrder(members).slice(0, MAX_PAGES)
}

async function zipPage(handle: FileHandle, member: Member) {
  const local = await readExactly(handle, 30, member.local)
  if (!local || local.readUInt32LE(0) !== 0x04034b50 || local.readUInt16LE(8) !== member.method) throw new ComicError()
  const packed = await readExactly(handle, member.compressed, member.local + 30 + local.readUInt16LE(26) + local.readUInt16LE(28))
  if (!packed) throw new ComicError()
  const data = member.method === 0 ? packed : await inflate(packed, { maxOutputLength: member.size }).catch(() => { throw new ComicError() })
  if (data.length !== member.size) throw new ComicError()
  return data
}

async function* chunks(source: ComicSource) {
  for (let at = 0; at < source.size; at += SOURCE_CHUNK) {
    const data = await readExactly(source.handle, Math.min(SOURCE_CHUNK, source.size - at), at)
    if (!data) throw new ComicError()
    yield data
  }
}

/** The pictures in a tar stream. Everything else in it is passed over unread. */
export async function* tarPictures(stream: AsyncIterable<Buffer>): AsyncGenerator<Picture> {
  const source = stream[Symbol.asyncIterator]()
  let held: Buffer = Buffer.alloc(0)
  const take = async (length: number) => {
    const parts: Buffer[] = [held]
    let have = held.length
    while (have < length) {
      const next = await source.next()
      if (next.done) return undefined
      parts.push(next.value); have += next.value.length
    }
    const all = parts.length === 1 ? held : Buffer.concat(parts, have)
    held = all.subarray(length)
    return all.subarray(0, length)
  }
  const skip = async (length: number) => { for (let left = length; left > 0; left -= SOURCE_CHUNK) if (!await take(Math.min(left, SOURCE_CHUNK))) return false; return true }
  const field = (block: Buffer, start: number, length: number) => { const text = block.toString('utf8', start, start + length); const end = text.indexOf('\0'); return end < 0 ? text : text.slice(0, end) }
  let named: string | undefined, sized: number | undefined, total = 0
  for (let entries = 0; entries < 20_000; entries++) {
    const header = await take(512)
    if (!header || header.every(byte => byte === 0)) return
    const size = sized ?? (header[124]! & 0x80 ? Number(header.readBigUInt64BE(128)) : parseInt(field(header, 124, 12).trim() || '0', 8))
    if (!Number.isSafeInteger(size) || size < 0 || (total += size) > 2 * MAX_COMIC) throw new ComicError()
    const padding = (512 - size % 512) % 512, type = String.fromCharCode(header[156]!)
    if (type === 'x') {
      if (size > 64 * 1024) throw new ComicError()
      const extended = await take(size)
      if (!extended || !await skip(padding)) throw new ComicError()
      for (let at = 0; at < extended.length;) {
        const length = parseInt(extended.toString('latin1', at, at + 12), 10)
        if (!(length > 0)) break
        const pair = extended.toString('utf8', at, at + length - 1), equals = pair.indexOf('=')
        const key = pair.slice(pair.indexOf(' ') + 1, equals)
        if (key === 'path') named = pair.slice(equals + 1)
        if (key === 'size') sized = Number(pair.slice(equals + 1))
        at += length
      }
      continue
    }
    const prefix = field(header, 345, 155)
    const name = named ?? (prefix ? prefix + '/' : '') + field(header, 0, 100)
    named = sized = undefined
    if ((type === '0' || type === '\0') && size > 0 && size <= MAX_PAGE && comicPage(name)) {
      const data = await take(size)
      if (!data || !await skip(padding)) throw new ComicError()
      yield { name, data: Buffer.from(data) }
    } else if (!await skip(size + padding)) throw new ComicError()
  }
}

/** libarchive's tar: `tar.exe` in Windows' own System32, or bsdtar. */
export function localComicArchiver(binary: string): ComicArchiver {
  if (!isAbsolute(binary)) throw Error('Configure an absolute local archiver')
  return async function* (source, signal) {
    const child = spawn(binary, ['-c', '-f', '-', '--format', 'pax', '@-'], { stdio: ['pipe', 'pipe', 'ignore'], shell: false, windowsHide: true, signal, killSignal: 'SIGKILL' })
    let gone = false
    child.on('error', () => { gone = true; child.stdout.destroy() })
    child.stdin.on('error', () => { gone = true })
    child.once('close', () => { gone = true })
    let unread: unknown
    const feeding = (async () => {
      for await (const chunk of source) {
        if (gone) return
        if (!child.stdin.write(chunk)) await new Promise<void>(done => { child.stdin.once('drain', done); child.stdin.once('close', done); child.once('close', done) })
      }
      child.stdin.end()
    })().catch(error => { unread = error; child.kill('SIGKILL') })
    try { yield* tarPictures(child.stdout as AsyncIterable<Buffer>) }
    finally { gone = true; child.stdin.destroy(); child.stdout.destroy(); child.kill('SIGKILL'); await feeding }
    if (unread) throw unread
  }
}

/** Writes pages as a stored ZIP, the same shape the reader above opens. */
class PageFile {
  #central: Buffer[] = []
  #names = new Set<string>()
  #at = 0
  readonly #file: FileHandle
  constructor(file: FileHandle) { this.#file = file }
  get pages() { return this.#central.length }
  async #write(data: Buffer) { await this.#file.write(data, 0, data.length, this.#at); this.#at += data.length }
  async add(picture: Picture) {
    if (this.#at + picture.data.length > MAX_COMIC || this.pages >= MAX_PAGES) throw new ComicError()
    // A plain relative name that keeps the reading order; a second page of one name is kept beside the first.
    let label = picture.name.replace(/[^\p{L}\p{N} ()._#/-]/gu, '_').split('/').filter(part => !/^\.*$/.test(part)).join('/').slice(-200).replace(/^\//, '')
    while (this.#names.has(label.toLowerCase())) label = label.replace(/(\.[a-z]+)$/i, '_$1')
    this.#names.add(label.toLowerCase())
    const name = Buffer.from(label, 'utf8')
    const sum = crc32(picture.data), size = picture.data.length, start = this.#at
    const local = Buffer.alloc(30), central = Buffer.alloc(46)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6)
    local.writeUInt32LE(sum, 14); local.writeUInt32LE(size, 18); local.writeUInt32LE(size, 22); local.writeUInt16LE(name.length, 26)
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x800, 8)
    central.writeUInt32LE(sum, 16); central.writeUInt32LE(size, 20); central.writeUInt32LE(size, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(start, 42)
    await this.#write(Buffer.concat([local, name])); await this.#write(picture.data)
    this.#central.push(Buffer.concat([central, name]))
  }
  async finish() {
    const directory = Buffer.concat(this.#central), end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(this.pages, 8); end.writeUInt16LE(this.pages, 10)
    end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(this.#at, 16)
    await this.#write(directory); await this.#write(end)
    return this.#at
  }
}

/** At most `most` pieces of work at a time, the rest in line. */
function lanes(most: number) {
  let running = 0
  const waiting: (() => void)[] = []
  return async <T>(work: () => Promise<T>) => {
    if (running >= most) await new Promise<void>(go => waiting.push(go)); else running++
    try { return await work() } finally { const next = waiting.shift(); if (next) next(); else running-- }
  }
}

export class ComicReader {
  readonly #archiver?: ComicArchiver
  readonly #directory?: string
  #ready?: Promise<string>
  #stored = new Map<string, number>()
  #lists = new Map<string, Member[]>()
  #rars = new Map<string, { index: RarIndex; pages: RarFile[] } | null>()
  // What a page is, so asking about one that was just shown does not unpack it again.
  #known = new Map<string, ComicPage>()
  #held = 0
  // A broken archive is not tried again for every tile that scrolls past.
  #broken = new Map<string, { until: number; error: ComicError }>()
  #unpacking = new Map<string, Promise<void>>()
  #covering = new Map<string, Promise<ComicPage>>()
  #unpackLane = lanes(1)
  #coverLane = lanes(2)
  // Pages someone is reading never wait behind a shelf of covers.
  #pageLane = lanes(3)

  /** Without a private folder or an archiver, only CBZ comics open. */
  constructor(options: { directory?: string; archiver?: ComicArchiver }) {
    this.#directory = options.directory; this.#archiver = options.archiver
  }
  opens(format: string | undefined) { return format === 'cbz' || (format === 'cbr' && !!this.#archiver && !!this.#directory) }

  async #folder() {
    this.#ready ??= (async () => {
      const directory = join(await realpath(this.#directory!), 'comic-pages-v1')
      await mkdir(directory, { recursive: true, mode: 0o700 })
      if (resolve(directory) !== await realpath(directory) || !(await lstat(directory)).isDirectory()) throw Error('Invalid comic cache location')
      const rows: { name: string; size: number; at: number }[] = []
      for (const name of await readdir(directory)) {
        if (/^[0-9a-f]{64}\.zip\.[0-9a-f]+\.tmp$/.test(name)) { await unlink(join(directory, name)).catch(() => {}); continue }
        const info = /^[0-9a-f]{64}\.zip$/.test(name) ? await lstat(join(directory, name)).catch(() => undefined) : undefined
        if (info?.isFile() && info.nlink === 1) rows.push({ name, size: info.size, at: info.mtimeMs })
      }
      for (const row of rows.sort((a, b) => a.at - b.at)) this.#stored.set(row.name, row.size)
      return directory
    })()
    return this.#ready
  }

  #refuse(key: string) { const known = this.#broken.get(key); if (known && known.until > performance.now()) throw known.error }
  #remember(key: string, error: unknown): never {
    if (this.#broken.size > 10_000) this.#broken.clear()
    if (error instanceof ComicError && !error.passing) this.#broken.set(key, { until: performance.now() + 10 * 60_000, error })
    throw error
  }

  // A CBR's pages, unpacked once and then read like any CBZ.
  async #unpack(source: ComicSource) {
    if (!this.opens('cbr')) throw new ComicError()
    const directory = await this.#folder(), name = createHash('sha256').update(source.version).digest('hex') + '.zip'
    if (!this.#stored.has(name)) {
      let work = this.#unpacking.get(name)
      if (!work) {
        this.#refuse(name)
        work = this.#unpackLane(async () => {
          const temp = join(directory, name + '.' + randomBytes(8).toString('hex') + '.tmp')
          try {
            const file = await open(temp, 'wx', 0o600)
            let bytes = 0
            try {
              const out = new PageFile(file)
              for await (const picture of this.#archiver!(chunks(source), AbortSignal.timeout(WHOLE_MS))) await out.add(picture)
              if (!out.pages) throw new ComicError('unpack')
              bytes = await out.finish()
            } finally { await file.close() }
            await rename(temp, join(directory, name))
            this.#stored.set(name, bytes)
            let total = [...this.#stored.values()].reduce((sum, size) => sum + size, 0)
            for (const [old, size] of this.#stored) {
              if (old === name || (total <= STORE_BYTES && this.#stored.size <= STORE_FILES)) break
              this.#stored.delete(old); total -= size
              await unlink(join(directory, old)).catch(() => {})
            }
          } finally { await unlink(temp).catch(() => {}) }
        }).catch(error => this.#remember(name, error)).finally(() => { this.#unpacking.delete(name) })
        this.#unpacking.set(name, work)
      }
      await work
    }
    const size = this.#stored.get(name)
    if (size !== undefined) { this.#stored.delete(name); this.#stored.set(name, size) }
    return join(directory, name)
  }

  async #reading<T>(source: ComicSource, read: (handle: FileHandle, size: number) => Promise<T>): Promise<T> {
    if (source.format === 'cbz') return read(source.handle, source.size)
    const path = await this.#unpack(source)
    const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)).catch(error => { this.#stored.delete(path.slice(-68)); throw error })
    try { return await read(handle, (await handle.stat()).size) } finally { await handle.close() }
  }

  async #list(source: ComicSource, handle: FileHandle, size: number) {
    const known = this.#lists.get(source.version)
    if (known) return known
    const list = await zipPages(handle, size)
    if (this.#lists.size >= 64) this.#lists.delete(this.#lists.keys().next().value!)
    this.#lists.set(source.version, list)
    return list
  }

  // A CBR's own list of pages, when each of them can be read without the others.
  async #apart(source: ComicSource) {
    if (source.format !== 'cbr') return undefined
    const known = this.#rars.get(source.version)
    if (known !== undefined) return known ?? undefined
    const index = await rarIndex(source.handle, source.size)
    const pages = index?.files.filter(file => comicPage(file.name) && file.size > 0 && file.size <= MAX_PAGE) ?? []
    const found = index && pages.length && pages.every(page => page.alone) ? { index, pages: inOrder(pages).slice(0, MAX_PAGES) } : null
    if (this.#rars.size >= 256) this.#rars.delete(this.#rars.keys().next().value!)
    this.#rars.set(source.version, found)
    return found ?? undefined
  }
  async #alone(source: ComicSource, index: RarIndex, page: RarFile, lane: ReturnType<typeof lanes>) {
    if (page.stored) {
      const data = await readExactly(source.handle, page.size, page.data)
      if (!data) throw new ComicError()
      return data
    }
    return lane(async () => {
      try { for await (const picture of this.#archiver!(rarOf(source.handle, index, page), AbortSignal.timeout(120_000))) return picture.data }
      catch (error) { throw error instanceof ComicError ? error : new ComicError('unpack', true) }
      throw new ComicError('unpack')
    })
  }

  async count(source: ComicSource) { return (await this.#apart(source))?.pages.length ?? await this.#countWhole(source) }
  async #countWhole(source: ComicSource) { return this.#lists.get(source.version)?.length ?? this.#reading(source, async (handle, size) => (await this.#list(source, handle, size)).length) }

  #keep(key: string, data: Buffer): ComicPage {
    const page = { mime: pictureMime(data), size: data.length, head: Buffer.from(data.subarray(0, 64)), data }
    this.#drop(key)
    this.#known.set(key, page); this.#held += data.length
    for (const row of this.#known.values()) { if (this.#held <= HELD_BYTES) break; if (row.data && row !== page) { this.#held -= row.data.length; row.data = undefined } }
    while (this.#known.size > 40_000) this.#drop(this.#known.keys().next().value!)
    return page
  }
  #drop(key: string) { const row = this.#known.get(key); if (row) { this.#held -= row.data?.length ?? 0; this.#known.delete(key) } }

  /** A page by number, or the cover. `bytes` false is content with what the page is. */
  async page(source: ComicSource, n: number | 'cover', bytes: boolean): Promise<ComicPage> {
    const key = source.version + ':' + n, known = this.#known.get(key)
    if (known && (known.data || !bytes)) return known
    const apart = await this.#apart(source)
    if (apart) {
      // The cover is the first page, as it is in a CBZ.
      const page = apart.pages[n === 'cover' ? 0 : n]
      if (!page) throw new ComicError()
      let work = this.#covering.get(key)
      if (!work) {
        this.#refuse(key)
        work = this.#alone(source, apart.index, page, n === 'cover' ? this.#coverLane : this.#pageLane).then(data => this.#keep(key, data))
          .catch(error => this.#remember(key, error)).finally(() => { this.#covering.delete(key) })
        this.#covering.set(key, work)
      }
      return work
    }
    // A CBR that was never opened shows its first picture without being unpacked.
    if (n === 'cover' && source.format === 'cbr') {
      const name = createHash('sha256').update(source.version).digest('hex') + '.zip'
      if (!this.opens('cbr')) throw new ComicError()
      await this.#folder()
      if (!this.#stored.has(name)) {
        let work = this.#covering.get(key)
        if (!work) {
          this.#refuse(key)
          work = this.#coverLane(async () => {
            for await (const picture of this.#archiver!(chunks(source), AbortSignal.timeout(30_000))) return this.#keep(key, picture.data)
            throw new ComicError('unpack')
          }).catch(error => this.#remember(key, error)).finally(() => { this.#covering.delete(key) })
          this.#covering.set(key, work)
        }
        return work
      }
    }
    return this.#reading(source, async (handle, size) => {
      const member = (await this.#list(source, handle, size))[n === 'cover' ? 0 : n]
      if (!member) throw new ComicError()
      return this.#keep(key, await zipPage(handle, member))
    })
  }
}
