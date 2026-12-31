import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { PhotoPreviewCache, localPhotoConverter } from '../packages/media-catalog/photo-previews.ts'
import { MediaAccessError } from '../packages/media-catalog/delivery.ts'

test('photo derivatives persist and reauthorize cache hits, source changes and other viewers', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'holodeck-photo-cache-'))
  try {
    let binary: string | undefined
    try { binary = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg']).toString().trim().split(/\r?\n/)[0] } catch { /* unit tests also run without FFmpeg */ }
    const source = binary ? execFileSync(binary, ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i',
      'testsrc2=size=1920x1080', '-frames:v', '1', '-threads', '1', '-f', 'image2pipe', '-c:v', 'png', 'pipe:1'],
      { maxBuffer: 8 * 1024 ** 2 }) : Buffer.alloc(231867)
    let version = 'a', authorized = true, fullReads = 0, conversions = 0
    const reader = {
      async readRange(bearer: string, _library: string, _item: string, range?: string, actor?: number) {
        if (!authorized || bearer !== 'owner' || (actor !== undefined && actor !== 1)) throw new MediaAccessError()
        const match = /^bytes=(\d+)-(\d+)$/.exec(range ?? '')!
        const start = Number(match[1]), end = Number(match[2])
        if (end > 0) fullReads++
        return { data: source.subarray(start, end + 1), mime: 'image/png', size: source.length, version, start, end, partial: true }
      },
    }
    const local: Parameters<typeof PhotoPreviewCache.create>[1] = binary ? localPhotoConverter(binary) : async (_source, _mime, variant) => {
      const bytes = Buffer.alloc(variant === 'thumbnail' ? 1024 : 8192)
      bytes.set([255, 216]); bytes.set([255, 217], bytes.length - 2)
      return bytes
    }
    const convert: Parameters<typeof PhotoPreviewCache.create>[1] = async (...args) => {
      conversions++; return local(...args)
    }
    const cache = await PhotoPreviewCache.create(directory, convert)
    const before = performance.now()
    const thumb = await cache.get(reader, 'owner', 'photos', 'image', 'thumbnail')
    const cold = performance.now() - before
    assert.equal(thumb[0], 255); assert.equal(thumb[1], 216)
    assert.ok(thumb.length < source.length)
    const restart = await PhotoPreviewCache.create(directory, convert)
    const warmStart = performance.now()
    assert.deepEqual(await restart.get(reader, 'owner', 'photos', 'image', 'thumbnail'), thumb)
    const warm = performance.now() - warmStart
    assert.equal(conversions, 1); assert.equal(fullReads, 1)
    await assert.rejects(restart.get(reader, 'guest', 'photos', 'image', 'thumbnail'), MediaAccessError)
    await assert.rejects(restart.get(reader, 'owner', 'photos', 'image', 'thumbnail', 2), MediaAccessError)
    authorized = false
    await assert.rejects(restart.get(reader, 'owner', 'photos', 'image', 'thumbnail'), MediaAccessError)
    authorized = true
    version = 'b'
    await assert.rejects(restart.get(reader, 'owner', 'photos', 'image', 'preview', 1, 'a'), MediaAccessError)
    const preview = await restart.get(reader, 'owner', 'photos', 'image', 'preview', 1, 'b')
    assert.ok(preview.length > thumb.length)
    assert.equal(conversions, 2); assert.equal(fullReads, 2)
    assert.equal((await readdir(join(directory, 'photo-previews-v1'))).length, 2)
    console.log('synthetic photo:', { sourceBytes: source.length, thumbBytes: thumb.length, previewBytes: preview.length,
      coldMs: Math.round(cold), warmMs: Math.round(warm) })
  } finally { await rm(directory, { recursive: true, force: true }) }
})

test('a stalled tile picture holds up neither a clicked photo nor its neighbours, and a flood is refused', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'holodeck-photo-queue-'))
  try {
    let release!: () => void
    let started!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    const entered = new Promise<void>(resolve => { started = resolve })
    const jpeg = Buffer.from([255, 216, 255, 217])
    const reader = { async readRange(_bearer: string, _library: string, item: string, range?: string) {
      const last = range === 'bytes=0-0' ? 0 : 3
      return { data: jpeg.subarray(0, last + 1), mime: 'image/jpeg', size: 4, version: item, start: 0, end: last, partial: true }
    } }
    const cache = await PhotoPreviewCache.create(directory, async (_data, _mime, variant) => {
      if (variant === 'thumbnail') { started(); await gate }
      if (variant === 'card') await gate
      return jpeg
    })
    const pending = cache.get(reader, 'owner', 'photos', 'one', 'thumbnail')
    await entered
    try {
      assert.deepEqual(await cache.get(reader, 'owner', 'photos', 'two', 'preview'), jpeg)
      const tiles = Array.from({ length: 50 }, (_, i) => cache.get(reader, 'owner', 'photos', 'tile' + i, 'card'))
      const same = cache.get(reader, 'owner', 'photos', 'tile0', 'card')
      await new Promise(resolve => setTimeout(resolve, 20))
      await assert.rejects(cache.get(reader, 'owner', 'photos', 'one too many', 'card'), /busy/)
      release()
      assert.equal((await Promise.all([...tiles, same])).length, 51)
    } finally { release(); await pending }
  } finally { await rm(directory, { recursive: true, force: true }) }
})

test('warming is private, bounded, reusable and preemptible by a clicked photo', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'holodeck-photo-warm-'))
  try {
    const jpg = Buffer.from([255, 216, 255, 217])
    let conversions = 0, reads = 0
    let entered!: () => void
    const started = new Promise<void>(resolve => { entered = resolve })
    const reader = { async readRange(bearer: string, _library: string, item: string, range?: string) {
      if (bearer !== 'owner') throw new MediaAccessError()
      const last = range === 'bytes=0-0' ? 0 : 3
      if (last > 0) reads++
      return { data: jpg.subarray(0, last + 1), mime: 'image/jpeg',
        size: item === 'large' ? 9 * 1024 ** 2 : 4, version: item, start: 0, end: last, partial: true }
    } }
    const cache = await PhotoPreviewCache.create(directory, async (_data, _mime, _variant, signal) => {
      conversions++
      if (conversions === 2) {
        entered()
        await new Promise<void>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        })
      }
      return jpg
    })
    const signal = new AbortController().signal
    await cache.warm(reader, 'owner', 'photos', 'next', signal)
    assert.deepEqual(await cache.get(reader, 'owner', 'photos', 'next', 'preview'), jpg)
    assert.equal(conversions, 1); assert.equal(reads, 1)
    await assert.rejects(cache.get(reader, 'guest', 'photos', 'next', 'preview'), MediaAccessError)
    await new Promise(resolve => setTimeout(resolve, 510))
    const pending = cache.warm(reader, 'owner', 'photos', 'slow', signal)
    const cancelled = assert.rejects(pending)
    await started
    await assert.rejects(cache.warm(reader, 'owner', 'photos', 'other', signal), /busy/)
    assert.deepEqual(await cache.get(reader, 'owner', 'photos', 'clicked', 'preview'), jpg)
    await cancelled
    assert.equal((await readdir(join(directory, 'photo-previews-v1'))).length, 2)
    await new Promise(resolve => setTimeout(resolve, 510))
    await assert.rejects(cache.warm(reader, 'owner', 'photos', 'large', signal), MediaAccessError)
    assert.equal(reads, 3)
  } finally { await rm(directory, { recursive: true, force: true }) }
})

test('HEIC photos convert to JPEG thumbnails when a local decoder is present', async () => {
  let ffmpeg: string | undefined, heifEnc: string | undefined
  try { ffmpeg = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg']).toString().trim().split(/\r?\n/)[0] } catch { return }
  try { heifEnc = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['heif-enc']).toString().trim().split(/\r?\n/)[0] } catch { return }
  const directory = await mkdtemp(join(tmpdir(), 'holodeck-heic-'))
  try {
    const png = join(directory, 'still.png'), heic = join(directory, 'still.heic')
    execFileSync(ffmpeg!, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=64x48', '-frames:v', '1', png])
    execFileSync(heifEnc!, ['--uncompressed', png, '-o', heic])
    const source = await readFile(heic)
    const convert = localPhotoConverter(ffmpeg!)
    const thumb = await convert(source, 'image/heic', 'thumbnail', AbortSignal.timeout(15_000))
    assert.equal(thumb[0], 255); assert.equal(thumb[1], 216)
  } finally { await rm(directory, { recursive: true, force: true }) }
})
