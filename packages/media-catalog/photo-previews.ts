// Derived JPEGs are private server data, not capabilities. Every request
// verifies the original through the same live catalog ACL and fingerprint.
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { lstat, mkdir, mkdtemp, open, readdir, realpath, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { MAX_MEDIA_CHUNK, MediaAccessError } from './delivery.ts'
import type { PrivateMediaCatalog } from './index.ts'

/** `thumbnail` 360 px, `card` 560 px for the library's large tiles, `preview` 1600 px for the screen,
 *  `page` 2400 px for a comic's page on the screen, where the lettering has to be readable. */
export type PhotoVariant = 'thumbnail' | 'card' | 'preview' | 'page'
const SIZES: Record<PhotoVariant, number> = { thumbnail: 360, card: 560, preview: 1600, page: 2400 }
type Reader = Pick<PrivateMediaCatalog, 'readRange'>
type Converter = (source: Buffer, mime: string, variant: PhotoVariant, signal: AbortSignal) => Promise<Buffer>
const MAX_SOURCE = 64 * 1024 ** 2
const MAX_WARM_SOURCE = 8 * 1024 ** 2
const MAX_OUTPUT = 4 * 1024 ** 2
// Long galleries: about 20,000 pictures at 560 px, so a scroll back is instant.
const MAX_CACHE = 2 * 1024 ** 3
const MAX_FILES = 24_000
// Tiles are asked for a screenful at a time: a few conversions side by side,
// one encoder thread each, and a short line behind them.
const SMALL_LANES = 3
const SMALL_QUEUE = 48
// Pages of an open comic, a few at once.
const SHEET_LANES = 3
const filePattern = /^[0-9a-f]{64}\.jpg$/
const formats: Record<string, string> = {
  'image/jpeg': 'jpeg_pipe', 'image/png': 'png_pipe', 'image/gif': 'gif',
  'image/webp': 'webp_pipe', 'image/avif': 'mov', 'image/heic': 'mov',
}
const jpeg = (b: Buffer) => b.length >= 4 && b[0] === 255 && b[1] === 216 &&
  b[b.length - 2] === 255 && b[b.length - 1] === 217

function ffmpegJpeg(binary: string, source: Buffer, mime: string, variant: PhotoVariant, signal: AbortSignal) {
  return new Promise<Buffer>((resolveOutput, reject) => {
    const size = SIZES[variant]
    const child = spawn(binary, ['-nostdin', '-hide_banner', '-loglevel', 'error',
      '-protocol_whitelist', 'pipe', '-threads', '1', '-max_pixels', '40000000', '-f', formats[mime]!, '-i', 'pipe:0',
      '-map', '0:v:0', '-frames:v', '1', '-map_metadata', '-1', '-an', '-sn', '-dn',
      '-vf', "scale=w='min(" + size + ",iw)':h='min(" + size + ",ih)':force_original_aspect_ratio=decrease",
      '-threads', '1', '-c:v', 'mjpeg', '-q:v', '5', '-f', 'image2pipe', 'pipe:1'],
    { stdio: ['pipe', 'pipe', 'ignore'], shell: false, windowsHide: true, signal, killSignal: 'SIGKILL' })
    const parts: Buffer[] = []; let bytes = 0, failed = false
    const fail = () => { failed = true; child.kill('SIGKILL') }
    child.stdout.on('data', (data: Buffer) => {
      if (failed) return
      bytes += data.length
      if (bytes > MAX_OUTPUT) { fail(); return }
      parts.push(data)
    })
    child.stdin.on('error', fail)
    child.on('error', () => { failed = true })
    child.on('close', code => {
      const result = Buffer.concat(parts)
      if (failed || signal.aborted || code !== 0 || !jpeg(result)) reject(Error('Photo conversion unavailable'))
      else resolveOutput(result)
    })
    child.stdin.end(source)
  })
}

async function heifJpeg(binary: string, source: Buffer, variant: PhotoVariant, signal: AbortSignal) {
  const directory = await mkdtemp(join(tmpdir(), 'holodeck-heif-'))
  const input = join(directory, 'source.heic'), output = join(directory, 'out.jpg')
  try {
    await writeFile(input, source, { mode: 0o600 })
    await new Promise<void>((resolveOutput, reject) => {
      const child = spawn('heif-convert', [input, output], { stdio: 'ignore', shell: false, windowsHide: true, signal, killSignal: 'SIGKILL' })
      child.on('error', () => reject(Error('Photo conversion unavailable')))
      child.on('close', code => code === 0 ? resolveOutput() : reject(Error('Photo conversion unavailable')))
    })
    const jpegBytes = await open(output, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)).then(async file => {
      try { return await file.readFile() } finally { await file.close() }
    })
    if (!jpeg(jpegBytes) || jpegBytes.length > MAX_SOURCE) throw Error('Photo conversion unavailable')
    return ffmpegJpeg(binary, jpegBytes, 'image/jpeg', variant, signal)
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => {})
  }
}

export function localPhotoConverter(binary: string): Converter {
  if (binary !== 'ffmpeg' && !isAbsolute(binary)) throw Error('Configure an absolute local FFmpeg executable')
  return async (source, mime, variant, signal) => {
    if (!source.length || source.length > MAX_SOURCE || signal.aborted || !Object.hasOwn(formats, mime)) {
      throw Error('Photo conversion unavailable')
    }
    try { return await ffmpegJpeg(binary, source, mime, variant, signal) }
    catch (error) {
      if (mime !== 'image/heic' || signal.aborted) throw error
      return heifJpeg(binary, source, variant, signal)
    }
  }
}

export class PhotoPreviewCache {
  // Reserve one lane for clicked photos, independent of tile pictures.
  #active = new Map<'preview' | 'warm', { key: string; result: Promise<Buffer> }>()
  #small = new Map<string, Promise<Buffer>>()
  #smallRunning = 0
  #smallWaiting: (() => void)[] = []
  #sheets = new Map<string, Promise<Buffer>>()
  #sheetsRunning = 0
  #sheetsWaiting: (() => void)[] = []
  #warming?: AbortController
  #interactive = 0
  #nextWarm = 0
  #entries = new Map<string, number>()
  #bytes = 0
  #directory: string
  #convert: Converter
  private constructor(directory: string, convert: Converter) {
    this.#directory = directory; this.#convert = convert
  }

  static async create(indexDirectory: string, convert: Converter) {
    const parent = await realpath(indexDirectory)
    const directory = join(parent, 'photo-previews-v1')
    await mkdir(directory, { recursive: true, mode: 0o700 })
    if (resolve(directory) !== await realpath(directory) || !(await lstat(directory)).isDirectory())
      throw Error('Invalid photo cache location')
    const cache = new PhotoPreviewCache(directory, convert)
    const rows: { name: string; size: number; mtime: number }[] = []
    for (const name of await readdir(directory)) {
      if (!filePattern.test(name)) continue
      const info = await lstat(join(directory, name)).catch(() => undefined)
      if (!info?.isFile() || info.isSymbolicLink() || info.nlink !== 1 || info.size > MAX_OUTPUT || info.size < 4) continue
      rows.push({ name, size: info.size, mtime: info.mtimeMs })
    }
    for (const row of rows.sort((a,b) => a.mtime - b.mtime)) {
      cache.#entries.set(row.name, row.size); cache.#bytes += row.size
    }
    await cache.#trim()
    return cache
  }

  async #trim() {
    while (this.#bytes > MAX_CACHE || this.#entries.size > MAX_FILES) {
      const first = this.#entries.entries().next().value
      if (!first) break
      const [name, bytes] = first
      this.#entries.delete(name); this.#bytes -= bytes
      await unlink(join(this.#directory, name)).catch(() => {})
    }
  }

  async #read(name: string) {
    if (!this.#entries.has(name)) return undefined
    try {
      const path = join(this.#directory, name)
      if (await realpath(path) !== path) return undefined
      const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        const info = await file.stat()
        if (!info.isFile() || info.nlink !== 1 || info.size > MAX_OUTPUT || info.size < 4) return undefined
        const bytes = await file.readFile()
        if (!jpeg(bytes)) return undefined
        const old = this.#entries.get(name)
        if (old !== undefined) { this.#entries.delete(name); this.#entries.set(name, old) }
        return bytes
      } finally { await file.close() }
    } catch { return undefined }
  }

  async #store(key: string, result: Buffer, speculative?: AbortSignal) {
    if (result.length > MAX_OUTPUT || !jpeg(result)) throw Error('Photo conversion unavailable')
    if (await realpath(this.#directory) !== this.#directory) throw Error('Invalid photo cache location')
    const path = join(this.#directory, key), temp = path + '.' + randomBytes(8).toString('hex') + '.tmp'
    try {
      const file = await open(temp, 'wx', 0o600)
      try { await file.writeFile(result) } finally { await file.close() }
      speculative?.throwIfAborted()
      await rename(temp, path)
      this.#bytes -= this.#entries.get(key) ?? 0
      this.#entries.set(key, result.length); this.#bytes += result.length
      await this.#trim()
    } finally { await unlink(temp).catch(() => {}) }
  }

  /**
   * A comic's page at reading size, for a caller that has already been checked
   * (PrivateMediaCatalog.comicSheet). Pages have lanes of their own, so they
   * wait for neither tiles nor photos.
   */
  async sheet(version: string, read: () => Promise<{ data: Buffer; mime: string }>): Promise<Buffer> {
    const key = createHash('sha256').update(version + ':page').digest('hex') + '.jpg'
    const kept = await this.#read(key)
    if (kept) return kept
    let work = this.#sheets.get(key)
    if (!work) {
      work = (async () => {
        if (this.#sheetsRunning >= SHEET_LANES) await new Promise<void>(go => this.#sheetsWaiting.push(go)); else this.#sheetsRunning++
        try {
          const { data, mime } = await read()
          if (!Object.hasOwn(formats, mime) || !data.length || data.length > MAX_SOURCE) throw Error('Photo conversion unavailable')
          const result = await this.#convert(data, mime, 'page', AbortSignal.timeout(15_000))
          await this.#store(key, result)
          return result
        } finally { const next = this.#sheetsWaiting.shift(); if (next) next(); else this.#sheetsRunning-- }
      })()
      this.#sheets.set(key, work)
      work.finally(() => this.#sheets.delete(key)).catch(() => {})
    }
    return work
  }

  // Speculative work returns no media bytes to the requester. One global
  // warming job, no queue, and a lower source-byte ceiling.
  async warm(catalog: Reader, bearer: string, library: string, item: string, signal: AbortSignal) {
    if (signal.aborted || this.#warming || this.#interactive > 0 || Date.now() < this.#nextWarm)
      throw Error('Photo preview busy')
    const controller = new AbortController()
    this.#warming = controller
    this.#nextWarm = Date.now() + 500
    try {
      await this.#retrieve(catalog, bearer, library, item, 'preview', undefined, undefined,
        AbortSignal.any([controller.signal, signal, AbortSignal.timeout(10_000)]))
    } finally { if (this.#warming === controller) this.#warming = undefined }
  }

  async get(catalog: Reader, bearer: string, library: string, item: string, variant: PhotoVariant,
      actorId?: number, expectedVersion?: string) {
    if (variant === 'preview') { this.#interactive++; this.#warming?.abort() }
    try { return await this.#retrieve(catalog, bearer, library, item, variant, actorId, expectedVersion) }
    finally { if (variant === 'preview') this.#interactive-- }
  }

  async #takeTurn<T>(work: () => Promise<T>) {
    if (this.#smallRunning >= SMALL_LANES) {
      if (this.#smallWaiting.length >= SMALL_QUEUE) throw Error('Photo preview busy')
      await new Promise<void>(resolve => this.#smallWaiting.push(resolve))
    } else this.#smallRunning++
    // A finished turn hands its lane straight to the next in line.
    try { return await work() }
    finally { const next = this.#smallWaiting.shift(); if (next) next(); else this.#smallRunning-- }
  }

  async #retrieve(catalog: Reader, bearer: string, library: string, item: string, variant: PhotoVariant,
      actorId?: number, expectedVersion?: string, speculative?: AbortSignal) {
    if (!Object.hasOwn(SIZES, variant)) throw new MediaAccessError()
    const lane = speculative ? 'warm' as const : 'preview' as const
    speculative?.throwIfAborted()
    const name = (version: string, size: PhotoVariant) => createHash('sha256').update(version + ':' + size).digest('hex') + '.jpg'
    // A playback grant already pins the version. Load candidate derivatives
    // locally before the live ACL/source check, never sending them without that
    // check. A warm hit then needs only one authorization and share probe.
    const ready = variant === 'preview' && actorId !== undefined && expectedVersion !== undefined
      ? await Promise.all([this.#read(name(expectedVersion, 'preview')), this.#read(name(expectedVersion, 'page'))])
      : undefined
    const initial = await catalog.readRange(bearer, library, item, 'bytes=0-0', actorId)
    if (!Object.hasOwn(formats, initial.mime) || initial.size > (speculative ? MAX_WARM_SOURCE : MAX_SOURCE) || initial.size <= 0 ||
        (expectedVersion !== undefined && initial.version !== expectedVersion)) throw new MediaAccessError()
    speculative?.throwIfAborted()
    const size: PhotoVariant = initial.comic && variant === 'preview' ? 'page' : variant
    const cached = ready?.[size === 'page' ? 1 : 0]
    if (cached) return cached
    const key = name(initial.version, size)
    let data = await this.#read(key)
    if (!data) {
      const small = variant !== 'preview'
      const active = small ? undefined : this.#active.get(lane)
      if (active && active.key !== key) throw Error('Photo preview busy')
      const running = small ? this.#small.get(key) : active?.result
      if (!running) {
        const convert = async () => {
          const source = Buffer.alloc(initial.size)
          for (let start = 0; start < initial.size; start += MAX_MEDIA_CHUNK) {
            speculative?.throwIfAborted()
            const end = Math.min(start + MAX_MEDIA_CHUNK, initial.size) - 1
            const part = await catalog.readRange(bearer, library, item, 'bytes=' + start + '-' + end, actorId)
            if (part.version !== initial.version || part.mime !== initial.mime || part.size !== initial.size ||
                part.start !== start || part.end !== end || part.data.length !== end - start + 1) throw new MediaAccessError()
            part.data.copy(source, start)
          }
          speculative?.throwIfAborted()
          const result = await this.#convert(source, initial.mime, size, speculative ?? AbortSignal.timeout(15000))
          speculative?.throwIfAborted()
          await this.#store(key, result, speculative)
          return result
        }
        const work = small ? this.#takeTurn(convert) : convert()
        if (small) {
          this.#small.set(key, work)
          work.finally(() => { if (this.#small.get(key) === work) this.#small.delete(key) }).catch(() => {})
        } else {
          this.#active.set(lane, { key, result: work })
          work.finally(() => { if (this.#active.get(lane)?.result === work) this.#active.delete(lane) }).catch(() => {})
        }
        data = await work
      } else data = await running
    }
    speculative?.throwIfAborted()
    const current = await catalog.readRange(bearer, library, item, 'bytes=0-0', actorId)
    if (current.version !== initial.version || current.mime !== initial.mime || current.size !== initial.size) throw new MediaAccessError()
    return data
  }
}
