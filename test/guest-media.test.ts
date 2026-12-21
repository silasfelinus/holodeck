import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtemp, mkdir, rm, writeFile, link } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { guestMediaHost } from '../apps/client/guest-media-host.mjs'
import { nextClassic, parseGuestManifest } from '../packages/media-catalog/guest-media.ts'

const general = { visibility: 'public', maturity: 'general' }
const rights = 'https://rights.invalid/exact-test-edition'
const movie = { ...general, id: 'first', shelf: 'Classic', title: 'First edition', kind: 'video', play: 'classic', rights }
const second = { ...movie, id: 'second', title: 'Second edition' }
const art = { ...general, id: 'poster', shelf: 'Public Art', title: 'Original art', kind: 'image', play: 'art', rights }
const locked = { ...general, id: 'sample', shelf: 'Films', title: 'Title only', kind: 'video', path: 'do-not-serialize' }
const record = (...entries: unknown[]) => ({ version: 1, entries })
test('guest metadata is an explicit public general-audience publication; shuffle avoids the last film', () => {
  const data = parseGuestManifest(record(movie, second, art, locked))
  assert.equal(Object.hasOwn(data.entries[3]!, 'path'), false)
  assert.equal(nextClassic(data.entries, 'first', () => 0)?.id, 'second')
  assert.equal(nextClassic([data.entries[0]!], 'first', () => 0)?.id, 'first')
  assert.equal(nextClassic([data.entries[2]!], 'poster', () => 0), undefined)
  assert.throws(() => parseGuestManifest(record({ ...movie, maturity: 'mature' })))
  assert.throws(() => parseGuestManifest(record({ ...movie, visibility: 'private' })))
  assert.throws(() => parseGuestManifest(record({ ...movie, rights: undefined })))
  assert.throws(() => parseGuestManifest(record({ ...movie, id: '../first' })))
  assert.throws(() => parseGuestManifest(record({ ...movie, shelf: 'Films' })))
  assert.throws(() => parseGuestManifest(record(movie, movie)))
})
test('guest HTTP serves only published art and reviewed Classic IDs, and supports seeking', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'guest-media-'))
  const serve = guestMediaHost(dir)
  const server = createServer((req, res) => { void serve(req, res, () => { res.statusCode = 404; res.end() }) })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + (server.address() as { port: number }).port
  const get = (url: string, opts?: RequestInit) => fetch(base + url, opts)
  try {
    assert.deepEqual(await (await get('/guest-media/catalog')).json(), record())
    await mkdir(join(dir, 'Classic')); await mkdir(join(dir, 'Art'))
    const bytes = Buffer.from('testftyp0123456789')
    await writeFile(join(dir, 'Classic', 'first.mp4'), bytes)
    await writeFile(join(dir, 'Classic', 'sample.mp4'), bytes)
    await writeFile(join(dir, 'Classic', 'not-published.mp4'), bytes)
    await writeFile(join(dir, 'Art', 'poster.webp'), 'RIFFasdfWEBPbody')
    await writeFile(join(dir, 'catalog.json'), JSON.stringify(record(movie, art, locked)))
    const catalog = await (await get('/guest-media/catalog')).text()
    assert.match(catalog, /Title only/)
    assert.doesNotMatch(catalog, /do-not-serialize|not-published/)
    for (const url of ['/guest-media/files/sample', '/guest-media/files/not-published', '/guest-media/files/%2fetc%2fpasswd', '/media/libraries'])
      assert.equal((await get(url)).status, 404)
    const partial = await get('/guest-media/files/first', { headers: { Range: 'bytes=4-7' } })
    assert.equal(partial.status, 206); assert.equal(await partial.text(), 'ftyp')
    assert.equal(partial.headers.get('content-range'), 'bytes 4-7/' + bytes.length)
    const unsatisfiable = await get('/guest-media/files/first', { headers: { Range: 'bytes=200-300' } })
    assert.equal(unsatisfiable.status, 416)
    assert.equal((await get('/guest-media/files/poster')).headers.get('content-type'), 'image/webp')
    await link(join(dir, 'Classic', 'first.mp4'), join(dir, 'hardlink'))
    assert.equal((await get('/guest-media/files/first')).status, 404)
    assert.equal((await get('/guest-media/files/first', { method: 'POST' })).status, 405)
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()))
    await rm(dir, { recursive: true, force: true })
  }
})
