import { createHash } from 'node:crypto'
import { lstat, open, realpath } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { guestId, parseGuestManifest } from '../../packages/media-catalog/guest-media.ts'

import { MAX_PUBLIC_GLB, publicGlb } from '../../packages/media-catalog/public-glb.ts'

const PREFIX = '/guest-media'
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin' }
const send = (res, status, json) => {
  res.writeHead(status, { ...headers, 'Content-Type': 'application/json' })
  res.end(JSON.stringify(json))
}

// Guest assets are published from an isolated, explicitly provisioned drop.
// No handler can turn a guest ID into a private room-service path or credential.
export function guestMediaHost(directory) {
  const base = directory ? resolve(directory) : undefined
  let openFiles = 0
  const verified = async path => {
    const info = await lstat(path)
    if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || await realpath(path) !== path) throw Error('Unavailable')
    return info
  }
  async function manifest() {
    if (!base) return { version: 1, entries: [] }
    try {
      if (await realpath(base) !== base) throw Error('Unavailable')
      const path = join(base, 'catalog.json')
      const info = await verified(path)
      if (info.size > 512 * 1024) throw Error('Unavailable')
      const file = await open(path)
      try {
        const stat = await file.stat()
        if (stat.ino !== info.ino || stat.dev !== info.dev || stat.size !== info.size) throw Error('Unavailable')
        const bytes = Buffer.alloc(info.size)
        const { bytesRead } = await file.read(bytes, 0, bytes.length, 0)
        if (bytesRead !== info.size) throw Error('Unavailable')
        return parseGuestManifest(JSON.parse(bytes.toString('utf8')))
      } finally { await file.close() }
    } catch (error) {
      if (error?.code === 'ENOENT') return { version: 1, entries: [] }
      throw error
    }
  }

  return async (req, res, next) => {
    const path = (req.url ?? '').split('?')[0]
    if (path !== PREFIX && !path.startsWith(PREFIX + '/')) { next(); return }
    if (req.method !== 'GET' && req.method !== 'HEAD') { send(res, 405, { error: 'method_not_allowed' }); return }
    const id = path.startsWith(PREFIX + '/files/') ? path.slice((PREFIX + '/files/').length) : ''
    if (path !== PREFIX + '/catalog' && !guestId.test(id)) { send(res, 404, { error: 'not_found' }); return }
    if (openFiles >= 12) { send(res, 503, { error: 'busy' }); return }
    let file
    openFiles++
    try {
      const data = await manifest()
      if (path === PREFIX + '/catalog') { send(res, 200, data); return }
      const row = data.entries.find(row => row.id === id && (row.play || row.preview))
      if (!row || !base) { send(res, 404, { error: 'not_found' }); return }
      const model = row.preview === 'model'
      const movie = row.play === 'classic'
      const webm = movie && row.format === 'webm'
      const location = join(base, model ? 'Models' : movie ? 'Classic' : 'Art', row.id + (model ? '.glb' : webm ? '.webm' : movie ? '.mp4' : '.webp'))
      const info = await verified(location)
      if (!info.size || info.size > (model ? MAX_PUBLIC_GLB : movie ? 4 * 1024 ** 3 : 16 * 1024 ** 2)) throw Error('Unavailable')
      file = await open(location)
      const stat = await file.stat()
      if (stat.ino !== info.ino || stat.dev !== info.dev || stat.size !== info.size) throw Error('Unavailable')
      if (model) {
        const bytes = Buffer.alloc(stat.size)
        if ((await file.read(bytes, 0, bytes.length, 0)).bytesRead !== bytes.length || (createHash('sha256').update(bytes).digest('hex') !== row.sha256 || !publicGlb(bytes))) throw Error('Unavailable')
        res.writeHead(200, { ...headers, 'Content-Type': 'model/gltf-binary', 'Content-Length': bytes.length, 'Accept-Ranges': 'none' })
        res.end(req.method === 'HEAD' ? undefined : bytes)
        return
      }
      const signature = Buffer.alloc(12)
      const { bytesRead } = await file.read(signature, 0, signature.length, 0)
      if (bytesRead !== signature.length ||
          (webm ? signature.readUInt32BE() !== 0x1a45dfa3 : movie ? signature.toString('ascii', 4, 8) !== 'ftyp' :
            signature.toString('ascii', 0, 4) !== 'RIFF' || signature.toString('ascii', 8, 12) !== 'WEBP')) throw Error('Unavailable')
      let start = 0, end = stat.size - 1
      const range = req.headers.range
      if (range) {
        const parts = /^bytes=(\d{0,16})-(\d{0,16})$/.exec(range)
        const left = parts?.[1], right = parts?.[2]
        if (left) { start = Number(left); if (right) end = Math.min(Number(right), end) }
        else if (right) start = Math.max(0, stat.size - Number(right))
        if (!parts || (!left && !right) || (right && !Number.isSafeInteger(Number(right))) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end) {
          res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + stat.size }); res.end(); return
        }
      }
      res.writeHead(range ? 206 : 200, { ...headers, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1,
        'Content-Type': webm ? 'video/webm' : movie ? 'video/mp4' : 'image/webp', ...(range ? { 'Content-Range': `bytes ${start}-${end}/${stat.size}` } : {}) })
      if (req.method === 'HEAD') res.end()
      else await pipeline(file.createReadStream({ start, end, autoClose: false }), res)
    } catch {
      if (!res.headersSent && !res.destroyed) send(res, path === PREFIX + '/catalog' ? 503 : 404, { error: 'unavailable' })
      else if (!res.destroyed) res.destroy()
    } finally { openFiles--; await file?.close().catch(() => {}) }
  }
}
