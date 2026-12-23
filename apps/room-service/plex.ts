// The linked person's own Plex over the room service: /media/plex says
// whether there is one, and everything under it needs one. The browser sends
// and gets Holodeck's own opaque IDs; Plex's sign-in never leaves this host.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { MediaAccessError } from '../../packages/media-catalog/delivery.ts'
import { MediaIndexingError, MediaRevisionError } from '../../packages/media-catalog/snapshot.ts'
import { PLEX_SHELVES } from '../../packages/media-catalog/plex-sync.ts'
import type { PlexRef, PlexShelfId, PlexSync } from '../../packages/media-catalog/plex-sync.ts'
import type { PlexState } from '../../packages/media-catalog/plex.ts'

const PICTURE = /^\/media\/plex\/pictures\/([0-9a-f]{32})$/
export const isPlexPicture = (url: string) => PICTURE.test(url)

function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers })
  res.end(JSON.stringify(body))
}
function fields(value: unknown, names: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== names.length || names.some(name => !Object.hasOwn(value, name))) throw new MediaAccessError()
  return value as Record<string, unknown>
}
function refOf(row: Record<string, unknown>): PlexRef {
  if (typeof row.libraryId !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(row.libraryId) || typeof row.id !== 'string' || !/^[0-9a-f]{64}$/.test(row.id)) throw new MediaAccessError()
  return { libraryId: row.libraryId, id: row.id }
}
function count(value: string | null, fallback: number, max: number) {
  if (value === null) return fallback
  if (!/^\d{1,6}$/.test(value) || Number(value) > max) throw new MediaAccessError()
  return Number(value)
}

export async function handlePlexRequest(plex: PlexSync | undefined, req: IncomingMessage, res: ServerResponse, bearer: string, body?: unknown) {
  try {
    const url = new URL(req.url ?? '', 'http://localhost'), path = url.pathname
    if (path !== (req.url ?? '').split('?')[0]) throw new MediaAccessError()
    if (!plex) { if (path === '/media/plex' && req.method === 'GET') json(res, 200, { linked: false, ready: false, shelves: [] }); else json(res, 404, { error: 'not-found' }); return }
    if (req.method === 'GET') {
      if (path === '/media/plex' && !url.search) { json(res, 200, await plex.status(bearer)); return }
      const picture = PICTURE.exec(path)
      if (picture && !url.search) {
        const image = await plex.picture(bearer, picture[1]!)
        if (res.destroyed) return
        res.writeHead(200, { 'Content-Type': image.mime, 'Content-Length': String(image.data.length), 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox" })
        res.end(image.data)
        return
      }
      const shelf = /^\/media\/plex\/shelves\/([a-z]{1,16})(?:\/([cg][0-9a-f]{1,16}))?$/.exec(path)
      if (shelf && (PLEX_SHELVES as readonly string[]).includes(shelf[1]!) && (!shelf[2] || shelf[1] === 'collections' || shelf[1] === 'genres')) {
        for (const key of url.searchParams.keys()) if (!['offset', 'limit', 'revision'].includes(key) || url.searchParams.getAll(key).length !== 1) throw new MediaAccessError()
        const revision = url.searchParams.get('revision') ?? undefined
        if (revision !== undefined && !/^[0-9a-f]{64}$/.test(revision)) throw new MediaAccessError()
        json(res, 200, await plex.shelf(bearer, shelf[1] as PlexShelfId, { group: shelf[2], offset: count(url.searchParams.get('offset'), 0, 250_000), limit: Math.max(1, count(url.searchParams.get('limit'), 60, 200)), revision }))
        return
      }
    } else if (req.method === 'POST' && !url.search) {
      if (path === '/media/plex/marks') {
        const { refs } = fields(body, ['refs'])
        if (!Array.isArray(refs) || refs.length > 200) throw new MediaAccessError()
        json(res, 200, { marks: await plex.marks(bearer, refs.map(row => refOf(fields(row, ['libraryId', 'id'])))) }); return
      }
      if (path === '/media/plex/place') { json(res, 200, { mark: await plex.place(bearer, refOf(fields(body, ['libraryId', 'id']))) }); return }
      if (path === '/media/plex/progress') {
        const row = fields(body, ['libraryId', 'id', 'seconds', 'duration', 'state'])
        if (typeof row.seconds !== 'number' || typeof row.duration !== 'number' || !['playing', 'paused', 'stopped'].includes(row.state as string)) throw new MediaAccessError()
        json(res, 200, { mark: await plex.report(bearer, refOf(row), row.seconds, row.duration, row.state as PlexState) }); return
      }
      if (path === '/media/plex/watchlist') {
        const row = fields(body, ['watchId', 'listed'])
        if (typeof row.watchId !== 'string' || typeof row.listed !== 'boolean') throw new MediaAccessError()
        json(res, 200, await plex.setListed(bearer, row.watchId, row.listed)); return
      }
    }
    json(res, 404, { error: 'not-found' })
  } catch (error) {
    if (res.destroyed) return
    if (res.headersSent) { res.destroy(); return }
    if (error instanceof MediaRevisionError) json(res, 409, { error: 'index-changed' })
    else if (error instanceof MediaIndexingError) json(res, 503, { error: 'indexing' }, { 'Retry-After': '30' })
    else if (error instanceof MediaAccessError) json(res, 403, { error: 'forbidden' })
    // Plex did not answer. Nothing about its address goes to the browser.
    else json(res, 503, { error: 'plex' })
  }
}
