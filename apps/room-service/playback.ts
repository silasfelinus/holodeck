import { DEPTH_PHOTO_MIMES, MAX_DEPTH_PHOTO_SOURCE, validDepthPhoto, type DepthPhotoConverter } from './depth-photo.ts'
import type { PhotoPreviewCache } from '../../packages/media-catalog/photo-previews.ts'
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { IdentityAdapter } from '../../packages/kr-adapter/index.ts'
import type { PrivateMediaCatalog } from '../../packages/media-catalog/index.ts'
import { MAX_MEDIA_CHUNK, MediaAccessError, MediaRangeError } from '../../packages/media-catalog/delivery.ts'

import { MAX_FALLBACK_SOURCE, MAX_FALLBACK_OUTPUT } from './audio-fallback.ts'
import type { AudioConverter } from './audio-fallback.ts'
import { isDepthMovieMime, validDepthMovie, type DepthMovieConverter } from './depth-movie-local.ts'
import { MAX_STREAM_SECONDS, STREAM_MIME, STREAM_SOURCE_MIMES } from './video-stream.ts'
import type { SourceProbe, StreamConverter, StreamFormat } from './video-stream.ts'

const COOKIE = 'holodeck_media'
const TTL = 5 * 60_000
export type SharedPlaybackScope = {
  libraryId: string; itemId: string; version: string; valid: () => boolean
  authorize: () => Promise<boolean>
}
export type GuestPlaybackScope = SharedPlaybackScope & { recipient: string; sourceBearer: string; sourceActorId: number }
type GuestScopeResolver = (handle: string, guestBearer: string, origin: string) => Promise<GuestPlaybackScope | undefined>
type SharedScopeResolver = (sessionId: string, peerId: string, actorId: number, bearer: string) => Promise<SharedPlaybackScope | undefined>
type Grant = {
  id: string; digest: Buffer; actorId: number; bearer: string; origin: string
  libraryId: string; itemId: string; version: string; size: number; mime: string
  until: number; scope?: SharedPlaybackScope; guestRecipient?: string; depthPhoto?: boolean; depthMovie?: boolean
  converted?: Buffer; sourceSize?: number; sourceMime?: string
  // Full-length compatibility stream (private only): probed once, streamed per start time.
  stream?: SourceProbe; format?: StreamFormat; streaming?: AbortController
}
const deny = (): never => { throw new MediaAccessError() }
const hash = (value: string) => createHash('sha256').update(value).digest()
const base = (id: string) => '/media/playback/' + id

function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', ...headers })
  res.end(JSON.stringify(body))
}
function cookie(id: string, value: string, seconds: number) {
  return COOKIE + '=' + value + '; Path=' + base(id) +
    '; Max-Age=' + seconds + '; Secure; HttpOnly; SameSite=Strict'
}
function proof(req: IncomingMessage) {
  const cookies = (req.headers.cookie ?? '').split(';').map(s => s.trim())
    .filter(s => s.startsWith(COOKIE + '='))
  if (cookies.length !== 1) return deny()
  const value = cookies[0]!.slice(COOKIE.length + 1)
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) return deny()
  return hash(value)
}

// Unlike the bounded API read, native HTTP playback advertises the entire
// requested range. Internally it only allocates one 4 MiB chunk at a time.
export function nativeRange(header: string | undefined, size: number) {
  if (header === undefined) return { start: 0, end: size - 1, partial: false }
  const m = /^bytes=(\d{0,16})-(\d{0,16})$/.exec(header)
  if (!m || (!m[1] && !m[2])) throw new MediaRangeError(size)
  const left = m[1] ? Number(m[1]) : undefined
  const right = m[2] ? Number(m[2]) : undefined
  if ((left !== undefined && !Number.isSafeInteger(left)) ||
      (right !== undefined && !Number.isSafeInteger(right))) throw new MediaRangeError(size)
  if (left === undefined) {
    if (!right) throw new MediaRangeError(size)
    return { start: Math.max(0, size - right), end: size - 1, partial: true }
  }
  if (left >= size || (right !== undefined && right < left)) throw new MediaRangeError(size)
  return { start: left, end: Math.min(right ?? size - 1, size - 1), partial: true }
}

export class PlaybackSessions {
  #grants = new Map<string, Grant>()
  #closed = false
  #catalog: PrivateMediaCatalog
  #identity: IdentityAdapter
  #now: () => number
  #shared?: SharedScopeResolver
  #converter?: AudioConverter
  #converting?: AbortController
  #streamer?: StreamConverter
  #depthRun?: { grant: Grant; controller: AbortController }
  #depthPhotoConverter?: DepthPhotoConverter
  #depthMovieConverter?: DepthMovieConverter
  #probing = 0
  #previews?: PhotoPreviewCache
  constructor(catalog: PrivateMediaCatalog, identity: IdentityAdapter, now = Date.now, shared?: SharedScopeResolver, converter?: AudioConverter,
      streamer?: StreamConverter, previews?: PhotoPreviewCache, depthPhotoConverter?: DepthPhotoConverter,
      depthMovieConverter?: DepthMovieConverter) {
    this.#catalog = catalog
    this.#identity = identity
    this.#now = now
    this.#shared = shared
    this.#converter = converter
    this.#streamer = streamer
    this.#previews = previews
    this.#depthPhotoConverter = depthPhotoConverter
    this.#depthMovieConverter = depthMovieConverter
  }
  close() {
    this.#closed = true; this.#converting?.abort(); this.#depthRun?.controller.abort()
    for (const grant of this.#grants.values()) grant.streaming?.abort()
    this.#grants.clear()
  }
  #prune() {
    for (const [id, grant] of this.#grants) if (grant.until <= this.#now() || (grant.scope && !grant.scope.valid())) {
      grant.streaming?.abort(); if (this.#depthRun?.grant === grant) this.#depthRun.controller.abort(); this.#grants.delete(id)
    }
  }
  // Verified source reads for FFmpeg, as the grant's own viewer, bound to the
  // file version the grant was issued for.
  #reader(grant: Pick<Grant, 'bearer' | 'libraryId' | 'itemId' | 'actorId' | 'version' | 'size' | 'mime'>) {
    return async (start: number, end: number) => {
      const result = await this.#catalog.readRange(grant.bearer, grant.libraryId, grant.itemId, 'bytes=' + start + '-' + end, grant.actorId)
      if (result.version !== grant.version || result.size !== grant.size || result.mime !== grant.mime ||
          result.start !== start || result.end !== end) deny()
      return result.data
    }
  }
  #current(grant: Grant) {
    if (this.#closed || this.#grants.get(grant.id) !== grant || grant.until <= this.#now() || (grant.scope && !grant.scope.valid())) deny()
  }
  #get(id: string, req: IncomingMessage, origin: string) {
    this.#prune()
    const grant = this.#grants.get(id)
    if (!grant || grant.origin !== origin || !timingSafeEqual(grant.digest, proof(req))) return deny()
    this.#current(grant)
    return grant
  }
  async #actor(bearer: string) {
    const actor = await this.#identity.identify(bearer)
    if (!actor) return deny()
    return actor
  }
  async #check(grant: Grant, bearer = grant.bearer) {
    this.#current(grant)
    if (grant.scope && (bearer !== grant.bearer || !await grant.scope.authorize())) deny()
    const result = await this.#catalog.readRange(bearer, grant.libraryId, grant.itemId, 'bytes=0-0', grant.actorId)
    this.#current(grant)
    if (result.version !== grant.version || result.size !== (grant.sourceSize ?? grant.size) || result.mime !== (grant.sourceMime ?? grant.mime)) deny()
  }
  // Converted film from `start` seconds. One stream per grant: a new start
  // (a seek) ends the previous one. Authorization is rechecked before the
  // first byte and every 30 seconds; every source byte is a verified read.
  async #stream(grant: Grant, start: number, req: IncomingMessage, res: ServerResponse) {
    if (!grant.stream || !this.#streamer || start >= grant.stream.duration) return deny()
    await this.#check(grant)
    if (res.destroyed) return
    grant.streaming?.abort()
    const controller = new AbortController()
    grant.streaming = controller
    const abort = () => controller.abort()
    res.once('close', abort)
    let output
    try { output = await this.#streamer.stream(grant.size, this.#reader(grant), start, grant.stream, controller.signal, grant.format) }
    catch (error) {
      res.off('close', abort)
      if (error instanceof Error && error.message === 'busy') { json(res, 503, { error: 'busy' }); return }
      throw error
    }
    res.writeHead(200, { 'Content-Type': STREAM_MIME[grant.format ?? 'mp4'], 'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'none', 'Content-Security-Policy': "default-src 'none'; sandbox" })
    if (req.method === 'HEAD') { controller.abort(); res.end(); return }
    let checking = false
    const recheck = setInterval(() => {
      if (checking) return
      checking = true
      this.#check(grant).catch(abort).finally(() => { checking = false })
    }, 30_000)
    try {
      for await (const chunk of output) {
        if (controller.signal.aborted || res.destroyed) break
        this.#current(grant)
        if (!res.write(chunk)) await new Promise<void>(resolve => { res.once('drain', resolve); res.once('close', resolve) })
      }
    } catch { /* the client left, the grant ended or FFmpeg stopped */ }
    finally {
      clearInterval(recheck); res.off('close', abort); controller.abort()
      if (grant.streaming === controller) grant.streaming = undefined
      if (!res.destroyed) res.end()
    }
  }
  // One private image at a time; an aborted/changed grant must not yield pixels.
  async #depthPhoto(grant: Grant, bearer: string | undefined, res: ServerResponse) {
    const convert = this.#depthPhotoConverter
    if (!convert || !bearer || grant.scope || !this.#depthEligible(grant) || bearer !== grant.bearer) return deny()
    const actor = await this.#actor(bearer)
    if (!actor.admin || actor.id !== grant.actorId) return deny()
    await this.#check(grant, bearer)
    if (res.destroyed) return
    if (this.#depthRun) { json(res, 503, { error: 'busy' }); return }
    const controller = new AbortController()
    this.#depthRun = { grant, controller }
    const stop = () => controller.abort()
    res.once('close', stop)
    const timer = setTimeout(stop, 40_000)
    let checking = false
    const authorization = setInterval(() => {
      if (checking || controller.signal.aborted) return
      checking = true
      this.#check(grant, bearer).catch(stop).finally(() => { checking = false })
    }, 2_000)
    try {
      const source = Buffer.alloc(grant.size), read = this.#reader(grant)
      for (let at = 0; at < grant.size && !controller.signal.aborted;) {
        const end = Math.min(at + MAX_MEDIA_CHUNK - 1, grant.size - 1)
        const part = await read(at, end)
        if (part.length !== end - at + 1) deny()
        part.copy(source, at); at = end + 1
      }
      if (controller.signal.aborted) return deny()
      const png = await convert(source, controller.signal)
      if (!validDepthPhoto(png)) return deny()
      await this.#check(grant, bearer)
      const current = await this.#actor(bearer)
      if (controller.signal.aborted || current.id !== actor.id || !current.admin || grant.bearer !== bearer) return deny()
      this.#current(grant)
      if (res.destroyed) return
      res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': String(png.length),
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox" })
      res.end(png)
    } finally {
      clearInterval(authorization); clearTimeout(timer); res.off('close', stop); stop()
      if (this.#depthRun?.controller === controller) this.#depthRun = undefined
    }
  }
  #depthEligible(grant: Pick<Grant, 'mime' | 'size' | 'depthPhoto'>) {
    return grant.depthPhoto === true && DEPTH_PHOTO_MIMES.has(grant.mime) && grant.size > 0 && grant.size <= MAX_DEPTH_PHOTO_SOURCE
  }

  // One read-only window under the same room-service slot as private photos.
  async #depthMovie(grant: Grant, bearer: string | undefined, start: number, res: ServerResponse) {
    const convert = this.#depthMovieConverter
    if (!convert || !bearer || bearer !== grant.bearer || !this.#depthMovieEligible(grant) ||
        !Number.isFinite(start) || start < 0 || start >= MAX_STREAM_SECONDS) return deny()
    const check = async () => {
      if (grant.bearer !== bearer) return deny()
      const actor = await this.#actor(bearer)
      if (!actor.admin || actor.id !== grant.actorId) return deny()
      await this.#check(grant, bearer)
    }
    await check()
    if (res.destroyed) return
    if (this.#depthRun) { json(res, 503, { error: 'busy' }); return }
    const controller = new AbortController()
    this.#depthRun = { grant, controller }
    const stop = () => controller.abort()
    res.once('close', stop)
    const timer = setTimeout(stop, 37_000)
    let checking = false
    const authorization = setInterval(() => {
      if (checking || controller.signal.aborted) return
      checking = true
      check().catch(stop).finally(() => { checking = false })
    }, 2_000)
    try {
      const verifiedRead = this.#reader(grant)
      const read = async (start: number, end: number) => {
        if (controller.signal.aborted || grant.bearer !== bearer) return deny()
        this.#current(grant)
        const data = await verifiedRead(start, end)
        if (controller.signal.aborted || grant.bearer !== bearer) return deny()
        this.#current(grant)
        return data
      }
      const output = await convert({ size: grant.size, mime: grant.mime, start, read }, controller.signal)
      if (!validDepthMovie(output)) return deny()
      await check()
      if (controller.signal.aborted || grant.bearer !== bearer) return deny()
      if (res.destroyed) return
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': String(output.length),
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'none',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Access-Control-Expose-Headers': 'Content-Length' })
      res.end(output)
    } catch (error) {
      if (!controller.signal.aborted && error instanceof Error && error.message === 'busy' && !res.destroyed) {
        json(res, 503, { error: 'busy' }); return
      }
      throw error
    } finally {
      clearInterval(authorization); clearTimeout(timer); res.off('close', stop); stop()
      if (this.#depthRun?.controller === controller) this.#depthRun = undefined
    }
  }
  #depthMovieEligible(grant: Grant) {
    return grant.depthMovie === true && !grant.scope && !grant.stream && !grant.converted &&
      grant.size > 0 && isDepthMovieMime(grant.mime)
  }

  async guest(req: IncomingMessage, res: ServerResponse, origin: string, bearer: string, handle: string, resolve: GuestScopeResolver) {
    try {
      if (this.#closed || req.method !== 'POST') deny()
      const scope = await resolve(handle, bearer, origin)
      if (!scope || !scope.valid() || !await scope.authorize()) return deny()
      const item = await this.#catalog.readRange(scope.sourceBearer, scope.libraryId, scope.itemId, 'bytes=0-0', scope.sourceActorId)
      if (!/^(?:audio|video|image)\//.test(item.mime) || item.version !== scope.version ||
          !scope.valid() || this.#closed || res.destroyed) return deny()
      this.#prune()
      const existing = [...this.#grants.values()].find(g => g.guestRecipient === scope.recipient)
      const secret = randomBytes(32).toString('base64url'), expiresAt = this.#now() + 120_000
      // Same live guest and unchanged source: rotate cookie proof without
      // ejecting the native decoder or resuming from the beginning.
      if (existing && existing.origin === origin && existing.version === scope.version &&
          existing.libraryId === scope.libraryId && existing.itemId === scope.itemId && existing.scope?.valid()) {
        existing.digest = hash(secret)
        existing.until = expiresAt
        json(res, 201, { path: base(existing.id), expiresAt, mime: existing.mime }, { 'Set-Cookie': cookie(existing.id, secret, 120) })
        return
      }
      if (existing) this.#grants.delete(existing.id)
      if (this.#grants.size >= 128) { json(res, 503, { error: 'busy' }); return }
      const id = randomBytes(16).toString('hex')
      this.#grants.set(id, { id, digest: hash(secret), guestRecipient: scope.recipient,
        actorId: scope.sourceActorId, bearer: scope.sourceBearer, origin, scope,
        libraryId: scope.libraryId, itemId: scope.itemId, version: scope.version, mime: item.mime, size: item.size, until: expiresAt })
      json(res, 201, { path: base(id), expiresAt, mime: item.mime }, { 'Set-Cookie': cookie(id, secret, 120) })
    } catch {
      if (!res.destroyed && !res.headersSent) json(res, 403, { error: 'forbidden' })
    }
  }

  async handle(req: IncomingMessage, res: ServerResponse, origin: string, bearer: string | undefined) {
    try {
      if (this.#closed) deny()
      const url = req.url ?? ''
      const issue = /^\/media\/libraries\/([a-z][a-z0-9-]{0,63})\/items\/([0-9a-f]{64})\/(playback|playback-compatible|playback-converted|playback-converted-webm)$/.exec(url)
      const shared = /^\/media\/shared\/([0-9a-f]{32})\/([0-9a-f]{32})\/playback$/.exec(url)
      if ((issue || shared) && req.method === 'POST') {
        if (!bearer) return deny()
        this.#prune()
        const started = performance.now()
        const actor = await this.#actor(bearer)
        const authorized = performance.now()
        const scope = shared ? await this.#shared?.(shared[1]!, shared[2]!, actor.id, bearer) : undefined
        if (shared && !scope) return deny()
        const libraryId = scope?.libraryId ?? issue![1]!
        const itemId = scope?.itemId ?? issue![2]!
        const item = await this.#catalog.readRange(bearer, libraryId, itemId, 'bytes=0-0', actor.id)
        // Documents and models are read through /content, never as a navigable stream.
        if (!/^(?:audio|video|image)\//.test(item.mime)) deny()
        if (scope && (!scope.valid() || scope.version !== item.version)) deny()
        if (this.#closed || res.destroyed) return
        this.#prune()
        if (this.#grants.size >= 128 || [...this.#grants.values()].filter(g => !g.guestRecipient && g.actorId === actor.id).length >= 8) {
          json(res, 503, { error: 'busy' }); return
        }
        const convertible = !!this.#streamer && !scope && STREAM_SOURCE_MIMES.has(item.mime)
        if (issue?.[3] === 'playback-converted' || issue?.[3] === 'playback-converted-webm') {
          const format: StreamFormat = issue![3] === 'playback-converted-webm' ? 'webm' : 'mp4'
          if (!convertible || !this.#streamer) deny()
          // One converted film per viewer, a few in all; probing is serialized.
          if ([...this.#grants.values()].filter(g => g.stream).length >= 4 ||
              [...this.#grants.values()].some(g => g.stream && g.actorId === actor.id) || this.#probing >= 1) {
            json(res, 503, { error: 'busy' }); return
          }
          const controller = new AbortController()
          const abort = () => controller.abort()
          res.once('close', abort)
          const timer = setTimeout(abort, 25_000)
          this.#probing++
          let probe: SourceProbe
          try {
            probe = await this.#streamer.probe(item.size, this.#reader({ bearer, libraryId, itemId, actorId: actor.id,
              version: item.version, size: item.size, mime: item.mime }), controller.signal)
          } catch { return deny() }
          finally { this.#probing--; clearTimeout(timer); res.off('close', abort) }
          if (this.#closed || res.destroyed) return
          this.#prune()
          const id = randomBytes(16).toString('hex')
          const secret = randomBytes(32).toString('base64url')
          const grant: Grant = { id, digest: hash(secret), actorId: actor.id, bearer, origin, libraryId, itemId,
            version: item.version, size: item.size, mime: item.mime, stream: probe, format, until: this.#now() + TTL }
          this.#grants.set(id, grant)
          json(res, 201, { path: base(id), expiresAt: grant.until, mime: STREAM_MIME[format], converted: true,
            duration: Math.round(probe.duration * 1000) / 1000, copied: format === 'mp4' ? probe.copyVideo : !!probe.vpx },
            { 'Set-Cookie': cookie(id, secret, TTL / 1000) })
          return
        }
        let converted: Buffer | undefined
        const compatible = issue?.[3] === 'playback-compatible'
        const fallbackAvailable = !!this.#converter && !scope && item.mime.startsWith('audio/') && item.size <= MAX_FALLBACK_SOURCE
        if (compatible) {
          if (!fallbackAvailable || !this.#converter) deny()
          if (this.#converting || [...this.#grants.values()].filter(g => g.converted).length >= 2) {
            json(res, 503, { error: 'busy' }); return
          }
          const controller = new AbortController()
          this.#converting = controller
          const abort = () => controller.abort()
          res.once('close', abort)
          const timer = setTimeout(abort, 12_000)
          try {
            const source = Buffer.alloc(item.size)
            for (let start = 0; start < item.size;) {
              if (controller.signal.aborted || this.#closed) deny()
              const end = Math.min(start + MAX_MEDIA_CHUNK - 1, item.size - 1)
              const chunk = await this.#catalog.readRange(bearer, libraryId, itemId, 'bytes=' + start + '-' + end, actor.id)
              if (chunk.version !== item.version || chunk.size !== item.size || chunk.mime !== item.mime || chunk.start !== start || chunk.end !== end) deny()
              chunk.data.copy(source, start)
              start = end + 1
            }
            if (controller.signal.aborted || this.#closed) deny()
            converted = await this.#converter!(source, item.mime, controller.signal)
            if (controller.signal.aborted || this.#closed || !Buffer.isBuffer(converted) || !converted.length ||
                converted.length > MAX_FALLBACK_OUTPUT) deny()
            const latest = await this.#catalog.readRange(bearer, libraryId, itemId, 'bytes=0-0', actor.id)
            if (latest.version !== item.version || latest.size !== item.size || latest.mime !== item.mime ||
                controller.signal.aborted || this.#closed || res.destroyed) deny()
          } finally {
            clearTimeout(timer); res.off('close', abort)
            if (this.#converting === controller) this.#converting = undefined
          }
          this.#prune()
          if (this.#grants.size >= 128 || [...this.#grants.values()].filter(g => !g.guestRecipient && g.actorId === actor.id).length >= 8) {
            json(res, 503, { error: 'busy' }); return
          }
        }
        const id = randomBytes(16).toString('hex')
        const secret = randomBytes(32).toString('base64url')
        const grant: Grant = { id, digest: hash(secret), actorId: actor.id, bearer, origin,
          libraryId, itemId, version: item.version, scope, depthPhoto: item.depthPhoto === true, depthMovie: item.depthMovie === true,
          size: converted?.length ?? item.size, mime: converted ? 'audio/mpeg' : item.mime,
          ...(converted ? { converted, sourceSize: item.size, sourceMime: item.mime } : {}), until: this.#now() + TTL }
        this.#grants.set(id, grant)
        json(res, 201, { path: base(id), expiresAt: grant.until, mime: grant.mime, fallbackAvailable: fallbackAvailable && !compatible, convertible,
          ...(this.#depthMovieConverter && actor.admin && this.#depthMovieEligible(grant) ? { depthMovieAvailable: true } : {}),
          depthPhotoAvailable: !!this.#depthPhotoConverter && !!actor.admin && !scope && this.#depthEligible(grant), previewAvailable: !!this.#previews && grant.mime.startsWith('image/') },
          { 'Set-Cookie': cookie(id, secret, TTL / 1000),
            ...(grant.mime.startsWith('image/') ? { 'Server-Timing': `identity;dur=${Math.round(authorized - started)}, grant;dur=${Math.round(performance.now() - authorized)}` } : {}) })
        return
      }
      const movieDepthRoute = /^\/media\/playback\/([0-9a-f]{32})\/depth-movie\?t=(\d{1,5}(?:\.\d{1,3})?)$/.exec(url)
      if (movieDepthRoute && req.method === 'POST') {
        await this.#depthMovie(this.#get(movieDepthRoute[1]!, req, origin), bearer, Number(movieDepthRoute[2]), res)
        return
      }
      const depthRoute = /^\/media\/playback\/([0-9a-f]{32})\/depth-photo$/.exec(url)
      if (depthRoute && req.method === 'POST') {
        await this.#depthPhoto(this.#get(depthRoute[1]!, req, origin), bearer, res)
        return
      }
      const previewRoute = /^\/media\/playback\/([0-9a-f]{32})\/preview$/.exec(url)
      if (previewRoute && req.method === 'GET') {
        const started = performance.now()
        const grant = this.#get(previewRoute[1]!, req, origin)
        if (grant.guestRecipient || !this.#previews || !grant.mime.startsWith('image/')) return deny()
        if (grant.scope && !await grant.scope.authorize()) deny()
        const data = await this.#previews.get(this.#catalog, grant.bearer, grant.libraryId, grant.itemId,
          'preview', grant.actorId, grant.version)
        this.#current(grant)
        if (grant.scope && !await grant.scope.authorize()) deny()
        this.#current(grant)
        if (res.destroyed) return
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': String(data.length),
          'Server-Timing': `preview;dur=${Math.round(performance.now() - started)}`,
          'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox" })
        res.end(data)
        return
      }
      const streamRoute = /^\/media\/playback\/([0-9a-f]{32})\/stream\?t=(\d{1,5}(?:\.\d{1,3})?)$/.exec(url)
      if (streamRoute && (req.method === 'GET' || req.method === 'HEAD')) {
        await this.#stream(this.#get(streamRoute[1]!, req, origin), Number(streamRoute[2]), req, res)
        return
      }
      const route = /^\/media\/playback\/([0-9a-f]{32})(?:\/(renew|revoke))?$/.exec(url)
      if (!route) { json(res, 404, { error: 'not-found' }); return }
      const grant = this.#get(route[1]!, req, origin)
      if (route[2] && req.method === 'POST') {
        if (grant.guestRecipient) return deny()
        if (!bearer || (await this.#actor(bearer)).id !== grant.actorId) deny()
        this.#current(grant)
        if (route[2] === 'revoke') {
          grant.streaming?.abort(); if (this.#depthRun?.grant === grant) this.#depthRun.controller.abort()
          this.#grants.delete(grant.id)
          json(res, 200, { revoked: true }, { 'Set-Cookie': cookie(grant.id, '', 0) })
          return
        }
        await this.#check(grant, bearer)
        // Rotate the cookie proof, but leave the media URL stable for seeking.
        const secret = randomBytes(32).toString('base64url')
        grant.digest = hash(secret)
        grant.bearer = bearer!
        grant.until = this.#now() + TTL
        json(res, 200, { expiresAt: grant.until }, { 'Set-Cookie': cookie(grant.id, secret, TTL / 1000) })
        return
      }
      if (route[2] || !['GET', 'HEAD'].includes(req.method ?? '') || grant.stream) {
        json(res, 404, { error: 'not-found' }); return
      }
      await this.#check(grant)
      const range = nativeRange(req.headers.range, grant.size)
      const headers: Record<string, string> = {
        'Content-Type': grant.mime, 'Content-Length': String(range.end - range.start + 1),
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
        'Accept-Ranges': 'bytes', 'Content-Security-Policy': "default-src 'none'; sandbox",
        'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
      }
      if (range.partial) headers['Content-Range'] = 'bytes ' + range.start + '-' + range.end + '/' + grant.size
      if (res.destroyed) return
      res.writeHead(range.partial ? 206 : 200, headers)
      if (req.method === 'HEAD') { res.end(); return }
      res.setTimeout(15_000, () => res.destroy())
      for (let start = range.start; start <= range.end && !res.destroyed;) {
        this.#current(grant)
        if (grant.scope && !await grant.scope.authorize()) deny()
        this.#current(grant)
        const end = Math.min(start + MAX_MEDIA_CHUNK - 1, range.end)
        let data: Buffer
        if (grant.converted) {
          await this.#check(grant)
          data = grant.converted.subarray(start, end + 1)
        } else {
          const result = await this.#catalog.readRange(grant.bearer, grant.libraryId, grant.itemId,
            'bytes=' + start + '-' + end, grant.actorId)
          this.#current(grant)
          if (result.version !== grant.version || result.mime !== grant.mime ||
              result.size !== grant.size || result.start !== start || result.end !== end) deny()
          data = result.data
        }
        if (res.destroyed) return
        // Wait for the socket write callback; never accumulate queued chunks.
        await new Promise<void>((resolve, reject) => {
          const closed = () => { res.off('close', closed); reject(new MediaAccessError()) }
          res.once('close', closed)
          res.write(data, error => {
            res.off('close', closed)
            if (error) reject(error)
            else resolve()
          })
        })
        start = end + 1
      }
      if (!res.destroyed) res.end()
    } catch (error) {
      if (res.destroyed) return
      if (res.headersSent) { res.destroy(); return }
      if (error instanceof MediaRangeError) json(res, error.status, { error: 'range' },
        { 'Content-Range': 'bytes */' + error.size, 'Accept-Ranges': 'bytes',
          'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges' })
      else if (error instanceof MediaAccessError) json(res, 403, { error: 'forbidden' })
      else json(res, 503, { error: 'unavailable' })
    }
  }
}
