import type { PhotoPreviewCache } from '../../packages/media-catalog/photo-previews.ts'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { PrivateMediaCatalog } from '../../packages/media-catalog/index.ts'
import { MediaAccessError, MediaRangeError } from '../../packages/media-catalog/delivery.ts'
import { ComicError } from '../../packages/media-catalog/comics.ts'
import { MediaIndexingError, MediaRevisionError } from '../../packages/media-catalog/snapshot.ts'

function json(res: ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', ...extra })
  res.end(JSON.stringify(body))
}
function number(value: string | null, fallback: number) {
  if (value === null) return fallback
  if (!/^\d{1,6}$/.test(value)) throw new MediaAccessError()
  return Number(value)
}
const mediaKinds = ['image', 'video', 'audio', 'model', 'document'] as const
type MediaKind = typeof mediaKinds[number]
const isKind = (value: string): value is MediaKind => (mediaKinds as readonly string[]).includes(value)
const isShow = (value: string): value is MediaKind | 'comic' => value === 'comic' || isKind(value)
const HERO_PICTURE = /^\/media\/hero\/nam\/([a-z0-9-]{1,16}(?:\/[a-z0-9-]{1,16})?)$/
const SHEET = /^\/media\/libraries\/([a-z][a-z0-9-]{0,63})\/items\/([0-9a-f]{64})\/sheet$/
/** The pages of an open comic, a few at a time and counted apart too. */
export const isSheetRequest = (url: string) => SHEET.test(url)
/** Tile pictures come a screenful at a time, so the service counts them apart from file reads. */
export const isPictureRequest = (url: string) => /^\/media\/categories\/[a-z]{1,16}\/picture$/.test(url) || HERO_PICTURE.test(url) || /^\/media\/libraries\/[a-z][a-z0-9-]{0,63}\/(?:items|folders)\/[0-9a-f]{64}\/(?:thumbnail|card|poster)$/.test(url)
export async function handleMediaRequest(catalog: PrivateMediaCatalog, req: IncomingMessage,
    res: ServerResponse, bearer: string, previews?: PhotoPreviewCache) {
  try {
    const raw = req.url ?? ''
    if (!raw.startsWith('/media/') || raw.length > 1024) { json(res, 404, { error: 'not-found' }); return }
    const url = new URL(raw, 'http://localhost')
    // Match the raw pathname too; do not allow URL normalization to hide
    // dot segments or encoded path separators.
    if (url.pathname !== raw.split('?')[0] || url.hash) throw new MediaAccessError()
    if (req.method === 'POST') {
      const warm = /^\/media\/libraries\/([a-z][a-z0-9-]{0,63})\/items\/([0-9a-f]{64})\/preview-warm$/.exec(url.pathname)
      if (!warm || url.search || !previews) { json(res, 404, { error: 'not-found' }); return }
      const controller = new AbortController()
      const cancel = () => controller.abort()
      res.once('close', cancel)
      try {
        if (res.destroyed) return
        await previews.warm(catalog, bearer, warm[1]!, warm[2]!, controller.signal)
        if (!res.destroyed) json(res, 200, { warmed: true })
      } finally { res.off('close', cancel) }
      return
    }
    if (url.pathname === '/media/libraries' && !url.search) {
      json(res, 200, await catalog.libraryView(bearer)); return
    }
    const gallery = /^\/media\/libraries\/([a-z][a-z0-9-]{0,63})\/(?:(gallery|cover)|items\/([0-9a-f]{64})\/neighbours)$/.exec(url.pathname)
    if (gallery) {
      const accepted = gallery[2] === 'gallery' ? ['folderId', 'query', 'offset', 'limit', 'revision', 'show', 'pick'] : gallery[2] === 'cover' ? ['show'] : ['folderId', 'show']
      for (const key of url.searchParams.keys()) if (!accepted.includes(key) || url.searchParams.getAll(key).length !== 1) throw new MediaAccessError()
      const shown = url.searchParams.get('show')?.split(',')
      if (shown && !shown.every(isShow)) throw new MediaAccessError()
      const show = shown as (MediaKind | 'comic')[] | undefined
      const folderId = url.searchParams.get('folderId') ?? undefined
      if (gallery[3]) { json(res, 200, await catalog.neighbours(bearer, gallery[1]!, gallery[3], { folderId, show })); return }
      if (gallery[2] === 'cover') { json(res, 200, await catalog.cover(bearer, gallery[1]!, show)); return }
      const limit = number(url.searchParams.get('limit'), 60), pick = url.searchParams.get('pick') ?? undefined
      if (limit < 1 || limit > 200 || (pick !== undefined && pick !== 'folders')) throw new MediaAccessError()
      json(res, 200, await catalog.gallery(bearer, gallery[1]!, { folderId, show, pick, limit, offset: number(url.searchParams.get('offset'), 0),
        query: url.searchParams.get('query') ?? undefined, revision: url.searchParams.get('revision') ?? undefined }))
      return
    }
    const list = /^\/media\/libraries\/([a-z][a-z0-9-]{0,63})\/(items|folders|groups)$/.exec(url.pathname)
    if (list) {
      const accepted = list[2] === 'items' ? ['offset', 'limit', 'kind', 'folderId', 'recursive', 'query', 'revision', 'groupBy', 'groupId'] :
        list[2] === 'groups' ? ['offset', 'limit', 'revision', 'by'] : ['offset', 'limit', 'revision', 'parentId']
      for (const key of url.searchParams.keys()) {
        if (!accepted.includes(key) || url.searchParams.getAll(key).length !== 1) throw new MediaAccessError()
      }
      const offset = number(url.searchParams.get('offset'), 0)
      const limit = number(url.searchParams.get('limit'), 50)
      if (limit < 1 || limit > 100) throw new MediaAccessError()
      const revision = url.searchParams.get('revision') ?? undefined
      if (list[2] === 'groups') {
        const by = url.searchParams.get('by')
        if (by !== 'artist' && by !== 'album') throw new MediaAccessError()
        json(res, 200, await catalog.musicGroups(bearer, list[1]!, by, offset, limit, revision)); return
      }
      if (list[2] === 'folders') {
        json(res, 200, await catalog.folders(bearer, list[1]!, offset, limit, revision, url.searchParams.get('parentId') ?? undefined)); return
      }
      const kind = url.searchParams.get('kind')
      if (kind !== null && kind !== 'image' && kind !== 'audio' && kind !== 'video' && kind !== 'model' && kind !== 'document') throw new MediaAccessError()
      const recursive = url.searchParams.get('recursive')
      if (recursive !== null && recursive !== 'true' && recursive !== 'false') throw new MediaAccessError()
      const groupBy = url.searchParams.get('groupBy')
      if (groupBy !== null && groupBy !== 'artist' && groupBy !== 'album') throw new MediaAccessError()
      json(res, 200, await catalog.browse(bearer, list[1]!, { offset, limit,
        groupBy: groupBy ?? undefined, groupId: url.searchParams.get('groupId') ?? undefined,
        kind: kind ?? undefined, folderId: url.searchParams.get('folderId') ?? undefined,
        recursive: recursive === null ? undefined : recursive === 'true',
        query: url.searchParams.get('query') ?? undefined, revision }))
      return
    }
    const photo = /^\/media\/libraries\/([a-z][a-z0-9-]{0,63})\/items\/([0-9a-f]{64})\/(thumbnail|card)$/.exec(url.pathname)
    if (photo && !url.search) {
      const picture = await catalog.pictureOf(bearer, photo[1]!, photo[2]!)
      if (!previews) {
        // Without a picture converter a track still has its cover, as it is, when it is small enough to send.
        if (picture === photo[2]) { json(res, 404, { error: 'not-found' }); return }
        const cover = await catalog.readRange(bearer, photo[1]!, picture)
        if (res.destroyed) return
        if (cover.partial || cover.data.length !== cover.size || !cover.mime.startsWith('image/')) { json(res, 404, { error: 'not-found' }); return }
        res.writeHead(200, { 'Content-Type': cover.mime, 'Content-Length': String(cover.data.length),
          'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox" })
        res.end(cover.data)
        return
      }
      const data = await previews.get(catalog, bearer, photo[1]!, picture, photo[3] as 'thumbnail' | 'card')
      if (res.destroyed) return
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': String(data.length),
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox" })
      res.end(data)
      return
    }
    const sheet = SHEET.exec(url.pathname)
    if (sheet && !url.search) {
      const page = await catalog.comicSheet(bearer, sheet[1]!, sheet[2]!, async (version, read) => {
        // A busy or missing converter must not stop the reader: the page itself will do.
        if (previews) try { return { data: await previews.sheet(version, read), mime: 'image/jpeg' } } catch (error) { if (error instanceof MediaAccessError) throw error }
        return read()
      })
      if (res.destroyed) return
      res.writeHead(200, { 'Content-Type': page.mime, 'Content-Length': String(page.data.length),
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox" })
      res.end(page.data)
      return
    }
    const comic = /^\/media\/libraries\/([a-z][a-z0-9-]{0,63})\/items\/([0-9a-f]{64})\/pages$/.exec(url.pathname)
    if (comic && !url.search) { json(res, 200, await catalog.comicPages(bearer, comic[1]!, comic[2]!)); return }
    const poster = /^\/media\/libraries\/([a-z][a-z0-9-]{0,63})\/(?:items|folders)\/([0-9a-f]{64})\/poster$/.exec(url.pathname)
    if (poster && !url.search) {
      const image = await catalog.poster(bearer, poster[1]!, poster[2]!)
      if (res.destroyed) return
      res.writeHead(200, { 'Content-Type': image.mime, 'Content-Length': String(image.data.length),
        'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox" })
      res.end(image.data)
      return
    }
    const category = /^\/media\/categories\/([a-z]{1,16})\/picture$/.exec(url.pathname)
    const painting = HERO_PICTURE.exec(url.pathname)
    if ((category || painting) && !url.search) {
      const image = category ? await catalog.categoryPicture(bearer, category[1]!) : await catalog.namPicture(bearer, painting![1]!)
      if (res.destroyed) return
      res.writeHead(200, { 'Content-Type': image.mime, 'Content-Length': String(image.data.length),
        'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox" })
      res.end(image.data)
      return
    }
    const subtitles = /^\/media\/libraries\/([a-z][a-z0-9-]{0,63})\/items\/([0-9a-f]{64})\/subtitles(?:\/([0-9a-f]{64}))?$/.exec(url.pathname)
    if (subtitles && !url.search) {
      json(res, 200, subtitles[3]
        ? await catalog.readSubtitles(bearer, subtitles[1]!, subtitles[2]!, subtitles[3])
        : await catalog.subtitleTracks(bearer, subtitles[1]!, subtitles[2]!))
      return
    }
    const studio = /^\/media\/libraries\/(unreal-vault)\/items\/([0-9a-f]{64})\/studio-source$/.exec(url.pathname)
    if (studio && !url.search) { json(res, 200, await catalog.unrealStudioHandoff(bearer, studio[1]!, studio[2]!)); return }
    const content = /^\/media\/libraries\/([a-z][a-z0-9-]{0,63})\/items\/([0-9a-f]{64})\/content$/.exec(url.pathname)
    if (!content || url.search) { json(res, 404, { error: 'not-found' }); return }
    const result = await catalog.readRange(bearer, content[1]!, content[2]!, req.headers.range)
    if (res.destroyed) return
    const headers: Record<string, string> = {
      'Content-Type': result.mime, 'Content-Length': String(result.data.length),
      'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
      'Accept-Ranges': 'bytes', 'Content-Security-Policy': "default-src 'none'; sandbox",
      'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
    }
    if (result.partial) headers['Content-Range'] = 'bytes ' + result.start + '-' + result.end + '/' + result.size
    res.writeHead(result.partial ? 206 : 200, headers)
    // Hold the room-service concurrency slot until the socket drains/closes.
    await new Promise<void>(resolve => {
      const done = () => { res.off('finish', done); res.off('close', done); resolve() }
      res.once('finish', done); res.once('close', done)
      res.end(result.data)
    })
  } catch (error) {
    if (res.destroyed) return
    if (res.headersSent) { res.destroy(); return }
    if (error instanceof MediaRangeError) {
      json(res, error.status, { error: 'range' }, {
        'Content-Range': 'bytes */' + error.size,
        'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges',
        'Accept-Ranges': 'bytes',
      })
    } else if (error instanceof MediaRevisionError) json(res, 409, { error: 'index-changed' })
    else if (error instanceof MediaIndexingError) json(res, 503, { error: 'indexing' }, { 'Retry-After': '30' })
    else if (error instanceof ComicError) json(res, 403, { error: 'comic', reason: error.reason })
    else if (error instanceof MediaAccessError) json(res, 403, { error: 'forbidden' })
    else json(res, 503, { error: 'unavailable' })
  }
}
