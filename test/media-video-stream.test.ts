// Full-length film conversion: grant and stream lifecycle with a fake
// converter. The real FFmpeg pipeline is proved in ffmpeg-video-proof.test.ts.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { MAX_MEDIA_CHUNK } from '../packages/media-catalog/delivery.ts'
import { PlaybackSessions } from '../apps/room-service/playback.ts'
import { parseProbe } from '../apps/room-service/video-stream.ts'
import type { StreamConverter } from '../apps/room-service/video-stream.ts'

const mkvHeader = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.from('....matroska....')])

test('probe report: duration and whether H.264 video can be copied', () => {
  assert.deepEqual(parseProbe('  Duration: 01:42:07.52, start: 0.000000\n  Stream #0:0(eng): Video: h264 (High), yuv420p(tv, bt709, progressive), 1920x1080\n'),
    { duration: 6127.52, copyVideo: true, vpx: false })
  assert.deepEqual(parseProbe('  Duration: 00:22:01.00\n  Stream #0:0: Video: hevc (Main 10), yuv420p10le(tv), 3840x2160\n'),
    { duration: 1321, copyVideo: false, vpx: false })
  assert.equal(parseProbe('  Duration: 00:01:00.00\n  Stream #0:0: Video: vp9 (Profile 0), yuv420p(tv)\n')?.vpx, true)
  assert.equal(parseProbe('  Duration: 00:22:01.00\n  Stream #0:0: Video: h264 (High 10), yuv420p10le(tv)\n')?.copyVideo, false)
  assert.equal(parseProbe('  Duration: N/A\n  Stream #0:0: Video: h264, yuv420p\n'), undefined)
  assert.equal(parseProbe('  Duration: 00:03:00.00\n  Stream #0:0: Audio: mp3\n'), undefined)
})

async function fixture(streamer: StreamConverter | undefined, files: Record<string, Buffer>) {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-convert-'))
  for (const [name, data] of Object.entries(files)) await writeFile(join(root, name), data)
  let active = true
  const identity = {
    async identify(bearer: string) { return active && bearer === 'one' ? { id: 1, admin: false } : bearer === 'two' ? { id: 2, admin: false } : null },
    async authorize() { return false },
  }
  const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 41),
    roots: [{ id: 'films', label: 'Films', root, enabled: true, allowedUserIds: [1],
      classification: 'reviewed-general', kinds: ['video'] }] })
  const items = (await catalog.browse('one', 'films')).items
  const sessions = new PlaybackSessions(catalog, identity, Date.now, undefined, undefined, streamer)
  const origin = 'https://client.example.test'
  const server = createServer((req, res) => { void sessions.handle(req, res, req.headers.origin ?? '', req.headers.authorization) })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const base = 'http://127.0.0.1:' + address.port
  const id = (name: string) => items.find(item => item.name === name)!.id
  const post = (path: string, auth = 'one') => fetch(base + path, { method: 'POST', headers: { Origin: origin, Authorization: auth } })
  const close = async () => {
    sessions.close(); server.closeAllConnections()
    await new Promise<void>(resolve => server.close(() => resolve()))
    await rm(root, { recursive: true, force: true })
  }
  return { base, origin, id, post, close, revoke: () => { active = false } }
}

test('converted films are private, cookie-bound, one stream at a time and end with the grant', async () => {
  const film = Buffer.concat([mkvHeader, Buffer.alloc(MAX_MEDIA_CHUNK + 1000, 7)])
  const starts: number[] = []
  let probes = 0
  const fake: StreamConverter = {
    async probe(size, read) {
      probes++
      assert.equal(size, film.length)
      assert.deepEqual(await read(0, 3), film.subarray(0, 4))
      return { duration: 120, copyVideo: false }
    },
    async stream(size, read, start, _probe, signal) {
      starts.push(start)
      // Prove the reader serves the verified source across a chunk boundary.
      const tail = await read(MAX_MEDIA_CHUNK - 2, MAX_MEDIA_CHUNK + 1)
      assert.deepEqual(tail, film.subarray(MAX_MEDIA_CHUNK - 2, MAX_MEDIA_CHUNK + 2))
      return Readable.from((async function* () {
        yield Buffer.from('ftyp-fragment-' + start)
        while (!signal.aborted) { await new Promise(r => setTimeout(r, 20)); yield Buffer.from('.') }
      })())
    },
  }
  const f = await fixture(fake, { 'film.mkv': film, 'clip.mp4': Buffer.concat([Buffer.from('0000001866747970', 'hex'), Buffer.from('isom'), Buffer.alloc(40)]) })
  try {
    const plain = await f.post('/media/libraries/films/items/' + f.id('film.mkv') + '/playback')
    assert.equal(plain.status, 201)
    assert.equal((await plain.json()).convertible, true)
    assert.equal((await f.post('/media/libraries/films/items/' + f.id('film.mkv') + '/playback-converted', 'two')).status, 403)
    const issued = await f.post('/media/libraries/films/items/' + f.id('film.mkv') + '/playback-converted')
    assert.equal(issued.status, 201)
    const grant = await issued.json()
    assert.equal(grant.mime, 'video/mp4'); assert.equal(grant.converted, true); assert.equal(grant.duration, 120)
    assert.equal(probes, 1)
    const cookie = issued.headers.get('set-cookie')!.split(';')[0]!
    // A second converted film for the same viewer waits for the first to end.
    assert.equal((await f.post('/media/libraries/films/items/' + f.id('film.mkv') + '/playback-converted')).status, 503)
    const open = (t: string, headers: Record<string, string> = { Origin: f.origin, Cookie: cookie }) => {
      const controller = new AbortController()
      return { controller, response: fetch(f.base + grant.path + '/stream?t=' + t, { headers, signal: controller.signal }) }
    }
    assert.equal((await open('5', { Origin: f.origin }).response).status, 403, 'no cookie proof')
    assert.equal((await open('5', { Origin: 'https://other.example', Cookie: cookie }).response).status, 403, 'other origin')
    assert.equal((await open('500').response).status, 403, 'past the end')
    assert.equal((await fetch(f.base + grant.path, { headers: { Origin: f.origin, Cookie: cookie } })).status, 404, 'no raw bytes of the source')
    const first = open('0')
    const response = await first.response
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('content-type'), 'video/mp4')
    assert.equal(response.headers.get('accept-ranges'), 'none')
    const reader = response.body!.getReader()
    assert.match(Buffer.from((await reader.read()).value!).toString(), /^ftyp-fragment-0/)
    // A seek starts a new stream and ends the old one.
    const second = open('61.5')
    const seeked = await second.response
    assert.equal(seeked.status, 200)
    const tail = seeked.body!.getReader()
    assert.match(Buffer.from((await tail.read()).value!).toString(), /^ftyp-fragment-61.5/)
    for (;;) { const chunk = await reader.read().catch(() => ({ done: true })); if (chunk.done) break }
    assert.deepEqual(starts, [0, 61.5])
    // Revoking access stops the running stream at its next recheck or chunk.
    const revoke = await fetch(f.base + grant.path + '/revoke', { method: 'POST', headers: { Origin: f.origin, Cookie: cookie, Authorization: 'one' } })
    assert.equal(revoke.status, 200)
    for (;;) { const chunk = await tail.read().catch(() => ({ done: true })); if (chunk.done) break }
    assert.equal((await open('0').response).status, 403)
  } finally { await f.close() }
})

test('browsers without H.264 get a WebM stream of the same film', async () => {
  const film = Buffer.concat([mkvHeader, Buffer.alloc(2000, 7)])
  const formats: (string | undefined)[] = []
  const fake: StreamConverter = {
    async probe() { return { duration: 30, copyVideo: true, vpx: false } },
    async stream(_size, _read, _start, _probe, _signal, format) { formats.push(format); return Readable.from([Buffer.from('webm')]) },
  }
  const f = await fixture(fake, { 'film.mkv': film })
  try {
    const issued = await f.post('/media/libraries/films/items/' + f.id('film.mkv') + '/playback-converted-webm')
    assert.equal(issued.status, 201)
    const grant = await issued.json()
    assert.equal(grant.mime, 'video/webm'); assert.equal(grant.copied, false)
    const cookie = issued.headers.get('set-cookie')!.split(';')[0]!
    const response = await fetch(f.base + grant.path + '/stream?t=0', { headers: { Origin: f.origin, Cookie: cookie } })
    assert.equal(response.headers.get('content-type'), 'video/webm')
    assert.equal(await response.text(), 'webm')
    assert.deepEqual(formats, ['webm'])
  } finally { await f.close() }
})

test('without a configured converter nothing is convertible', async () => {
  const f = await fixture(undefined, { 'film.mkv': Buffer.concat([mkvHeader, Buffer.alloc(100)]) })
  try {
    const plain = await f.post('/media/libraries/films/items/' + f.id('film.mkv') + '/playback')
    assert.equal((await plain.json()).convertible, false)
    assert.equal((await f.post('/media/libraries/films/items/' + f.id('film.mkv') + '/playback-converted')).status, 403)
  } finally { await f.close() }
})
