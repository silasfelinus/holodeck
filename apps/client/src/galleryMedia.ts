// Media for the Infinite Gallery's screens, through the existing authorized
// catalog only (t-032: no second index, crawler or stream path). Pictures come
// from the catalog's own small JPEG thumbnails, or for the big screens a
// short-lived private grant's screen preview, decoded once and kept in a
// bounded in-memory cache. Each live video holds one ordinary private grant,
// renewed while it plays and revoked the moment it stops. Every request goes
// out with the viewer's own bearer and is checked by the room service again.
import { authorizedGalleryItems } from '../../../packages/gallery-core/catalog'
import type { CatalogBrowse, GalleryFolder } from '../../../packages/gallery-core/catalog'
import type { GalleryImage } from '../../../packages/gallery-core/timeline'
import type { Picture } from '../../../packages/gallery-core/pictureLevels.ts'
import { artRef, categoryRef } from './libraryArt'
import type { ArtRef, LibraryArt } from './libraryArt'
import type { PickCover, PickFolder, PickKind, PickLibrary, PickPage, PickerMedia } from './folderPicker'
import type { TileArt } from './libraryTileArt'
import { isCategory, libraryCategory } from '../../../packages/media-catalog/category'
import type { GalleryArt } from '../../../packages/media-catalog/gallery'
import { MediaPlayback } from './mediaPlayback'
import { gifFrames } from './galleryGif'
import type { GalleryAnimation } from './galleryGif'
import { PictureMaker } from './pictureMaker'
import { parseGalleryConfig } from '../../../packages/gallery-core/screens'
import type { GalleryConfig } from '../../../packages/gallery-core/screens'
import { parseSpeedResult } from '../../../packages/gallery-core/speedTest'
import type { SpeedResult } from '../../../packages/gallery-core/speedTest'

export type CatalogAccess = { origin: string; bearer: string }
type Maturity = { allows(libraryId: string): boolean; learn?(origin: string, actor: unknown, libraries: unknown): void }
export type LibraryChoice = PickLibrary
export type FolderChoice = { id: string; name: string; parentId: string | null }
/** One live video's player: the visitor's own library's (VideoDecoderSlot), or the speed test's. */
export type VideoSlot = { readonly video: HTMLVideoElement; open(ref: GalleryImage, loop: boolean): Promise<void>; stop(): Promise<void> }
/** What the screens show comes from here. */
export type GallerySource = {
  readonly available: boolean
  items(folders: readonly GalleryFolder[], kind: 'image' | 'video'): Promise<GalleryImage[]>
  /** A picture at a screen's size in pixels, ready to hang; undefined when it cannot be had. */
  picture(ref: GalleryImage, large: boolean, width: number, height: number): Promise<Picture | undefined>
  animation?(ref: GalleryImage): Promise<GalleryAnimation | undefined>
  clearImages(): void
  decoder(): VideoSlot | undefined
  /** Milliseconds the latest pictures took, from being asked for until decoded. */
  readonly pictureTimes: number[]
}
const whole = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : 0
/** Where a poster's picture comes from, if what the room service said of it holds. */
function posterArt(library: string, raw: unknown): ArtRef | undefined {
  const art = raw as Extract<GalleryArt, { source: 'poster' | 'card' }> | undefined
  if (!art || typeof art.id !== 'string' || !opaque.test(art.id)) return undefined
  return art.source === 'card' ? artRef(library, { source: 'card', id: art.id }) : art.source === 'poster' && (art.of === 'items' || art.of === 'folders') ? artRef(library, { source: 'poster', of: art.of, id: art.id }) : undefined
}
const slug = /^[a-z][a-z0-9-]{0,63}$/
const opaque = /^[0-9a-f]{64}$/
/** Decoded pictures kept at once; the wall shows at most a few hundred. */
const IMAGE_CACHE = 96
const POOL_TTL = 60_000

export class GalleryMedia implements GallerySource, PickerMedia {
  readonly pictureTimes: number[] = []
  #images = new Map<string, Promise<ImageBitmap | undefined>>()
  #pictures = new Map<string, Promise<Picture | undefined>>()
  readonly #maker = new PictureMaker()
  #pools = new Map<string, { at: number; items: Promise<GalleryImage[]> }>()
  #grantQueue: Promise<unknown> = Promise.resolve()
  #folderNames = new Map<string, string>()
  #naming = new Map<string, Promise<void>>()
  readonly #access: () => CatalogAccess | undefined
  readonly #maturity: Maturity
  readonly #posters?: { art: LibraryArt; pictures: TileArt }
  /** `posters`: the library's own pictures, kept once for everything that shows them. */
  constructor(access: () => CatalogAccess | undefined, maturity: Maturity, posters?: { art: LibraryArt; pictures: TileArt }) {
    this.#access = access
    this.#maturity = maturity
    this.#posters = posters
  }
  get pictures() { return this.#posters?.pictures }
  get art() { return this.#posters?.art }
  get available() { return !!this.#access() }
  allows(libraryId: string) { return this.#maturity.allows(libraryId) }

  async #json(path: string, signal?: AbortSignal) {
    const access = this.#access()
    if (!access) throw Error('Join a private room to show your media')
    const res = await fetch(access.origin + path, { headers: { Authorization: 'Bearer ' + access.bearer }, credentials: 'omit', cache: 'no-store', redirect: 'error', signal: signal ?? AbortSignal.timeout(20000) })
    if (res.status === 403) throw new GalleryDenied()
    if (res.status === 409) throw Object.assign(Error('Media changed'), { changed: true })
    if (res.status === 503) throw Object.assign(Error('Media unavailable'), (await res.json().catch(() => ({}))).error === 'indexing' ? { indexing: true } : { busy: true })
    if (!res.ok) throw Error('Media unavailable')
    return await res.json()
  }
  /** The libraries that may be shown now. A list kept from here goes out of date when mature media is switched on or off. */
  async libraries(): Promise<LibraryChoice[]> { return (await this.shelves()).filter(l => this.allows(l.id)) }
  /** Every library of this account: whoever shows them asks `allows` each time. */
  async shelves(): Promise<PickLibrary[]> {
    const access = this.#access(), data = await this.#json('/media/libraries')
    // Which of them are mature is known from here on, though the library itself was never opened.
    if (access && this.#access()?.bearer === access.bearer) this.#maturity.learn?.(access.origin, data.actorId, data.libraries)
    return (Array.isArray(data.libraries) ? data.libraries : []).filter((l: PickLibrary) => typeof l?.id === 'string' && slug.test(l.id)).map((l: PickLibrary) => {
      const row = { id: l.id, label: String(l.label).slice(0, 80), kinds: Array.isArray(l.kinds) ? l.kinds.filter(k => typeof k === 'string') : [], ...(typeof l.layout === 'string' ? { layout: l.layout } : {}), ...(l.mature === true ? { mature: true } : {}) }
      return { ...row, category: isCategory(l.category) ? l.category : libraryCategory(row) }
    })
  }
  /** A small wait where the room service is only busy: it answers four of these at once. */
  async #patient(path: string, signal?: AbortSignal) {
    for (let attempt = 0; ; attempt++) {
      try { return await this.#json(path, signal) } catch (error) {
        if (!(error as { busy?: boolean }).busy || attempt >= 3) throw error
        await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)))
      }
    }
  }
  async cover(libraryId: string, kind: PickKind): Promise<PickCover> {
    if (!slug.test(libraryId) || !this.allows(libraryId)) throw new GalleryDenied()
    const data = await this.#patient('/media/libraries/' + libraryId + '/cover?show=' + kind)
    return { count: whole(data.count), inside: whole(data.inside), art: posterArt(libraryId, data.art), ...(opaque.test(data.folder) ? { folder: data.folder as string } : {}) }
  }
  /** One stretch of the folders in a folder that hold pictures, or videos, as posters. */
  async picks(libraryId: string, folderId: string | undefined, kind: PickKind, offset: number, limit: number, revision: string | undefined, signal: AbortSignal): Promise<PickPage> {
    if (!slug.test(libraryId) || !this.allows(libraryId) || (folderId !== undefined && !opaque.test(folderId))) throw new GalleryDenied()
    const q = new URLSearchParams({ pick: 'folders', show: kind, offset: String(offset), limit: String(limit) })
    if (folderId) q.set('folderId', folderId)
    if (revision) q.set('revision', revision)
    const data = await this.#patient('/media/libraries/' + libraryId + '/gallery?' + q, AbortSignal.any([signal, AbortSignal.timeout(30000)]))
    if (!opaque.test(data.revision) || !Number.isSafeInteger(data.total) || !Array.isArray(data.tiles)) throw Error('Invalid catalog')
    const named = (f: { id?: unknown; name?: unknown } | null): f is { id: string; name: string } => !!f && typeof f.id === 'string' && opaque.test(f.id) && typeof f.name === 'string'
    return { revision: data.revision, total: data.total, trail: (Array.isArray(data.trail) ? data.trail : []).filter(named).map((f: { id: string; name: string }) => ({ id: f.id, name: f.name.slice(0, 120) })),
      letters: (Array.isArray(data.letters) ? data.letters : []).filter((l: { label: string; at: number }) => /^[A-Z#]$/.test(l?.label) && Number.isSafeInteger(l.at) && l.at >= 0).slice(0, 27),
      tiles: data.tiles.map((f: PickFolder): PickFolder => { if (!named(f)) throw Error('Invalid catalog'); return { id: f.id, name: f.name.slice(0, 120), count: whole(f.count), inside: whole(f.inside), art: posterArt(libraryId, f.art) } }) }
  }
  async scene(id: PickLibrary['category']): Promise<ArtRef | undefined> { const ref = categoryRef(id); return await this.art?.load(ref) ? ref : undefined }
  named(libraryId: string, folderId: string, name: string) { this.#folderNames.set(libraryId + ':' + folderId, name) }
  /** One level of a library's folders: 'root' for the top. */
  async folders(libraryId: string, parentId: string): Promise<FolderChoice[]> {
    if (!slug.test(libraryId) || (parentId !== 'root' && !opaque.test(parentId))) throw Error('Invalid folder')
    const out: FolderChoice[] = []
    let offset = 0
    for (let page = 0; page < 5; page++) {
      const data = await this.#json('/media/libraries/' + libraryId + '/folders?offset=' + offset + '&limit=100&parentId=' + parentId)
      for (const f of data.folders ?? []) if (typeof f.id === 'string' && opaque.test(f.id)) out.push({ id: f.id, name: String(f.name).slice(0, 120), parentId: f.parentId ?? null })
      if (!Number.isSafeInteger(data.nextOffset)) break
      offset = data.nextOffset
    }
    for (const f of out) this.#folderNames.set(libraryId + ':' + f.id, f.name)
    return out
  }
  /**
   * The name of a chosen folder: a saved wall holds only its ID. The first
   * ask for an unknown one walks that library's folder list once, a bounded
   * number of pages; names live in memory only.
   */
  folderName(folder: GalleryFolder): string | undefined {
    // A mature folder has no name either while mature media is switched off.
    if (!this.available || !slug.test(folder.libraryId) || !this.allows(folder.libraryId)) return undefined
    const known = this.#folderNames.get(folder.libraryId + ':' + folder.folderId)
    if (known !== undefined) return known
    if (!this.#naming.has(folder.libraryId)) this.#naming.set(folder.libraryId, (async () => {
      let offset = 0
      for (let page = 0; page < 20; page++) {
        const data = await this.#json('/media/libraries/' + folder.libraryId + '/folders?offset=' + offset + '&limit=100')
        for (const f of data.folders ?? []) if (typeof f.id === 'string' && opaque.test(f.id)) this.#folderNames.set(folder.libraryId + ':' + f.id, String(f.name).slice(0, 120))
        if (!Number.isSafeInteger(data.nextOffset)) return
        offset = data.nextOffset
      }
    })().catch(() => { /* the folder shows by its library's name instead */ }))
    return undefined
  }
  /** Another account or library access: forget what was named. */
  forgetNames() { this.#folderNames.clear(); this.#naming.clear() }
  /** The authorized pictures or videos under the chosen folders, through the same capped walk the server uses. */
  items(folders: readonly GalleryFolder[], kind: 'image' | 'video'): Promise<GalleryImage[]> {
    for (const f of folders) if (!this.allows(f.libraryId)) return Promise.reject(new GalleryDenied())
    const key = kind + JSON.stringify(folders)
    const cached = this.#pools.get(key)
    if (cached && performance.now() - cached.at < POOL_TTL) return cached.items
    const access = this.#access()
    const catalog = {
      browse: async (_bearer: string, libraryId: string, o: { kind?: string; folderId?: string; recursive?: boolean; offset?: number; limit?: number; revision?: string }) => {
        const q = new URLSearchParams()
        q.set('offset', String(o.offset ?? 0)); q.set('limit', String(o.limit ?? 100))
        if (o.kind) q.set('kind', o.kind)
        if (o.folderId) q.set('folderId', o.folderId)
        if (o.recursive !== undefined) q.set('recursive', String(o.recursive))
        if (o.revision) q.set('revision', o.revision)
        if (!this.allows(libraryId) || !access || this.#access()?.bearer !== access.bearer) throw new GalleryDenied()
        const data = await this.#patient('/media/libraries/' + libraryId + '/items?' + q.toString())
        if (!this.allows(libraryId) || this.#access()?.bearer !== access.bearer) throw new GalleryDenied()
        return data
      },
    } as CatalogBrowse
    const items = authorizedGalleryItems(catalog, '', folders, kind)
    this.#pools.set(key, { at: performance.now(), items })
    items.catch(() => this.#pools.delete(key))
    return items
  }
  forgetPools() { this.#pools.clear() }

  /** A picture's file. Large screens ask for the 1600 px preview, small ones the 360 px thumbnail. */
  #file(ref: GalleryImage, large: boolean) {
    const thumb = () => this.#thumbnail(ref).catch(() => undefined), preview = () => this.#preview(ref).catch(() => undefined)
    return large ? preview().then(b => b ?? thumb()) : thumb().then(b => b ?? preview())
  }
  picture(ref: GalleryImage, large: boolean, width: number, height: number): Promise<Picture | undefined> {
    if (!this.allows(ref.libraryId)) return Promise.resolve(undefined)
    const key = width + 'x' + height + ':' + ref.libraryId + ':' + ref.itemId, hit = this.#pictures.get(key)
    if (hit) { this.#pictures.delete(key); this.#pictures.set(key, hit); return hit }
    const asked = performance.now(), work = this.#file(ref, large).then(file => file && this.#maker.make(file, width, height)).catch(() => undefined)
    void work.then(p => { if (p) this.#took(asked); else if (this.#pictures.get(key) === work) this.#pictures.delete(key) })
    this.#pictures.set(key, work)
    while (this.#pictures.size > IMAGE_CACHE) this.#pictures.delete(this.#pictures.keys().next().value!)
    return work
  }
  #took(asked: number) { this.pictureTimes.push(performance.now() - asked); if (this.pictureTimes.length > 60) this.pictureTimes.shift() }
  /** The same as a bitmap, for whoever paints around it. */
  image(ref: GalleryImage, large: boolean): Promise<ImageBitmap | undefined> {
    if (!this.allows(ref.libraryId)) return Promise.resolve(undefined)
    const key = (large ? 'L:' : 'S:') + ref.libraryId + ':' + ref.itemId
    const hit = this.#images.get(key)
    if (hit) { this.#images.delete(key); this.#images.set(key, hit); return hit }
    // Bounded decode: never more than the screen can show.
    const work = this.#file(ref, large).then(file => file && createImageBitmap(file, { resizeWidth: large ? 1280 : 512, resizeQuality: 'medium' })).catch(() => undefined)
    const asked = performance.now()
    void work.then(b => { if (b) this.#took(asked) })
    this.#images.set(key, work)
    while (this.#images.size > IMAGE_CACHE) {
      const [oldest, bitmap] = this.#images.entries().next().value as [string, Promise<ImageBitmap | undefined>]
      this.#images.delete(oldest)
      void bitmap.then(b => b?.close())
    }
    return work
  }
  async #thumbnail(ref: GalleryImage) {
    const access = this.#access()
    if (!access || !this.allows(ref.libraryId)) return undefined
    const res = await fetch(access.origin + '/media/libraries/' + ref.libraryId + '/items/' + ref.itemId + '/thumbnail', {
      headers: { Authorization: 'Bearer ' + access.bearer }, credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) })
    if (!res.ok || res.headers.get('Content-Type') !== 'image/jpeg') return undefined
    const blob = await res.blob()
    if (blob.size > 2 * 1024 * 1024 || this.#access()?.bearer !== access.bearer || !this.allows(ref.libraryId)) return undefined
    return blob
  }
  /** One private grant at a time for previews, revoked as soon as the bytes are in. */
  #preview(ref: GalleryImage): Promise<Blob | undefined> {
    const run = this.#grantQueue.catch(() => {}).then(async () => {
      const access = this.#access()
      if (!access || !this.allows(ref.libraryId)) return undefined
      const playback = new MediaPlayback(access.origin + '/', () => access.bearer)
      try {
        const grant = await playback.open(ref.libraryId, ref.itemId)
        if (!grant.mime.startsWith('image/')) return undefined
        const url = grant.previewUrl ?? grant.url
        const res = await fetch(url, { credentials: 'include', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30000) })
        if (!res.ok || !/^image\//.test(res.headers.get('Content-Type') ?? '')) return undefined
        const blob = await res.blob()
        if (blob.size > 24 * 1024 * 1024 || this.#access()?.bearer !== access.bearer || !this.allows(ref.libraryId)) return undefined
        return blob
      } finally { await playback.close().catch(() => {}) }
    })
    this.#grantQueue = run
    return run
  }
  /** Original GIF bytes are available only through the same private grant as a still. */
  async animation(ref: GalleryImage): Promise<GalleryAnimation | undefined> {
    if (!ref.gif || typeof ImageDecoder === 'undefined') return undefined
    const asked = this.#access()
    if (!asked || !this.allows(ref.libraryId)) return undefined
    const work = this.#grantQueue.catch(() => {}).then(async () => {
      if (this.#access()?.bearer !== asked.bearer || !this.allows(ref.libraryId)) return undefined
      const playback = new MediaPlayback(asked.origin + '/', () => asked.bearer)
      try {
        const grant = await playback.open(ref.libraryId, ref.itemId)
        if (grant.mime !== 'image/gif') return undefined
        const response = await fetch(grant.url, { credentials: 'include', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) })
        if (!response.ok || response.headers.get('Content-Type') !== 'image/gif') return undefined
        if (this.#access()?.bearer !== asked.bearer || !this.allows(ref.libraryId)) return undefined
        return await gifFrames(response)
      } finally { await playback.close().catch(() => {}) }
    }).catch(() => undefined)
    this.#grantQueue = work
    const animation = await work
    if (this.#access()?.bearer === asked.bearer && this.allows(ref.libraryId)) return animation
    animation?.frames.forEach(frame => frame.close())
    return undefined
  }
  /** Drop every decoded picture (leaving the gallery, or a maturity change). */
  clearImages() {
    for (const work of this.#images.values()) void work.then(b => b?.close())
    this.#images.clear()
    this.#pictures.clear(); this.#maker.rest()
  }
  /** Bytes held by decoded pictures, for the diagnostics line. */
  async imageBytes() {
    let total = 0
    for (const work of this.#images.values()) { const b = await work; if (b) total += b.width * b.height * 4 }
    return total
  }
  /** Named configurations on the room service, private to this account (GET/POST /media/gallery-configs). */
  async loadSaved(): Promise<SavedList> {
    return parseSaved(await this.#json('/media/gallery-configs'))
  }
  async storeSaved(baseRevision: number, galleries: SavedList['galleries']): Promise<SavedList> {
    const access = this.#access()
    if (!access) throw Error('Join a private room to save')
    const res = await fetch(access.origin + '/media/gallery-configs', {
      method: 'POST', headers: { Authorization: 'Bearer ' + access.bearer, 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseRevision, galleries }), credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) })
    if (res.status === 409) throw new GalleryConflictError()
    if (res.status === 403) throw new GalleryDenied()
    if (!res.ok) throw Error('Could not save')
    return parseSaved(await res.json())
  }
  /** Speed tests this account has run on any device, kept on the room service (GET/POST /media/gallery-speed-tests). */
  async loadSpeedTests(): Promise<SpeedResult[]> { return speedTests(await this.#json('/media/gallery-speed-tests')) }
  async storeSpeedTest(result: SpeedResult): Promise<SpeedResult[]> {
    const access = this.#access()
    if (!access) throw Error('Join a private room to keep it')
    const res = await fetch(access.origin + '/media/gallery-speed-tests', {
      method: 'POST', headers: { Authorization: 'Bearer ' + access.bearer, 'Content-Type': 'application/json' },
      body: JSON.stringify(result), credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) })
    if (!res.ok) throw Error('Could not keep the speed test')
    return speedTests(await res.json())
  }
  decoder(): VideoDecoderSlot | undefined {
    const access = this.#access()
    return access ? new VideoDecoderSlot(access, this.#maturity) : undefined
  }
}
// Named on the instance: a production build shortens class names, and the panel and tablet explain each one.
export class GalleryDenied extends Error { override name = 'GalleryDenied' }
export class GalleryConflictError extends Error { override name = 'GalleryConflictError' }
export type SavedList = { revision: number; hasHiddenGalleries: boolean; galleries: { id: string; name: string; config: GalleryConfig }[] }
function speedTests(data: unknown): SpeedResult[] {
  const results = (data as { results?: unknown })?.results
  if (!Array.isArray(results)) throw Error('Invalid speed tests')
  return results.slice(0, 20).map(parseSpeedResult)
}
function parseSaved(data: unknown): SavedList {
  const row = data as { revision?: unknown; hasHiddenGalleries?: unknown; galleries?: unknown }
  if (!row || !Number.isSafeInteger(row.revision) || !Array.isArray(row.galleries)) throw Error('Invalid saved galleries')
  return {
    revision: row.revision as number, hasHiddenGalleries: row.hasHiddenGalleries === true,
    galleries: (row.galleries as { id: string; name: string; config: unknown }[]).map(g => {
      if (typeof g.id !== 'string' || typeof g.name !== 'string') throw Error('Invalid saved gallery')
      return { id: g.id, name: g.name.slice(0, 80), config: parseGalleryConfig(g.config) }
    }),
  }
}

/**
 * One live video: a private grant and a muted, inline video element. Renewed
 * every two minutes while open; close() revokes the grant and empties the element.
 */
export class VideoDecoderSlot implements VideoSlot {
  readonly video: HTMLVideoElement
  #playback: MediaPlayback
  #renew?: ReturnType<typeof setInterval>
  #maturity: Maturity
  #item?: string
  constructor(access: CatalogAccess, maturity: Maturity) {
    this.#playback = new MediaPlayback(access.origin + '/', () => access.bearer)
    this.#maturity = maturity
    this.video = document.createElement('video')
    this.video.muted = true
    this.video.playsInline = true
    this.video.crossOrigin = 'use-credentials'
    this.video.preload = 'auto'
  }
  get item() { return this.#item }
  async open(ref: GalleryImage, loop: boolean) {
    await this.stop()
    if (!this.#maturity.allows(ref.libraryId)) throw new GalleryDenied()
    this.#item = ref.libraryId + ':' + ref.itemId
    let grant = await this.#playback.open(ref.libraryId, ref.itemId)
    if (!grant.mime.startsWith('video/')) { await this.#playback.close(); throw Error('Not a video') }
    if (!this.video.canPlayType(grant.mime) && grant.fallbackAvailable) {
      // The browser cannot play the original: the room service's compatible copy instead.
      await this.#playback.close()
      grant = await this.#playback.open(ref.libraryId, ref.itemId, true)
    }
    this.video.loop = loop
    this.video.src = grant.url
    this.#renew = setInterval(() => { this.#playback.renew().catch(() => {}) }, 120_000)
    await this.video.play().catch(() => { /* a muted inline video may still wait for the page to be shown */ })
  }
  async stop() {
    if (this.#renew) clearInterval(this.#renew)
    this.#renew = undefined
    this.#item = undefined
    this.video.pause()
    this.video.removeAttribute('src')
    this.video.load()
    await this.#playback.close().catch(() => {})
  }
}
