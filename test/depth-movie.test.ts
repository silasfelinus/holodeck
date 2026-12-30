import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { PlaybackSessions } from '../apps/room-service/playback.ts'
import { localDepthMovie, validDepthMovie } from '../apps/room-service/depth-movie-local.ts'

const fixture = Buffer.concat([Buffer.from('00000018667479706d703432', 'hex'), Buffer.alloc(40)])
const origin = 'https://client.example.test'

test('private movie window grants are opt-in, bound to the live admin and stop on revoke', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-movie-route-'))
  let sessions: PlaybackSessions | undefined
  let server: ReturnType<typeof createServer> | undefined
  try {
    await writeFile(join(root, 'flat.mp4'), fixture)
    await writeFile(join(root, 'already.half-sbs.mp4'), fixture)
    const mature = await mkdtemp(join(root, 'mature-'))
    await writeFile(join(mature, 'mature.mp4'), fixture)
    let admin = true, calls = 0, entering: (() => void) | undefined
    const identity = { async identify(token: string) {
      return token === 'one' ? { id: 1, admin } : token === 'two' ? { id: 2, admin: false } : null
    }, async showsMature(token: string) { return token === 'one' }, async authorize() { return false } }
    const catalog = await PrivateMediaCatalog.create({ identity, adultOwnerUserId: 1, idKey: Buffer.alloc(32, 33),
      roots: [{ id: 'movies', label: 'Movies', root, enabled: true,
        allowedUserIds: [1, 2], classification: 'reviewed-general', kinds: ['video'] },
      { id: 'adult-movies', label: 'Mature Movies', root: mature, enabled: true, mature: true,
        allowedUserIds: [1], classification: 'reviewed-general', kinds: ['video'] }] })
    const items = (await catalog.browse('one', 'movies')).items
    const item = items.find(x => x.name === 'flat.mp4')!
    const stereo = items.find(x => x.name === 'already.half-sbs.mp4')!
    const version = (await catalog.readRange('one', 'movies', item.id, 'bytes=0-0', 1)).version
    const view = { libraryId: 'movies', itemId: item.id, version, valid: () => true, authorize: async () => true }
    sessions = new PlaybackSessions(catalog, identity, Date.now, async () => view,
      undefined, undefined, undefined, undefined, async (src, signal) => {
        calls++; assert.equal(src.start, 1.25)
        assert.deepEqual(await src.read(0, src.size - 1), fixture)
        if (entering) await new Promise<void>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(Error('cancelled')), { once: true })
          entering?.()
        })
        return fixture
      })
    server = createServer((req, res) => { void sessions!.handle(req, res, req.headers.origin ?? '', req.headers.authorization) })
    await new Promise<void>(yes => server!.listen(0, '127.0.0.1', yes))
    const addr = server.address(); assert.ok(addr && typeof addr === 'object')
    const host = 'http://127.0.0.1:' + addr.port
    const issue = (path: string, token: string) => fetch(host + path,
      { method: 'POST', headers: { Origin: origin, Authorization: token } })
    const path = (id: string) => '/media/libraries/movies/items/' + id + '/playback'
    const issueGrant = async (p: string, token: string) => {
      const r = await issue(p, token); assert.equal(r.status, 201)
      return { ...await r.json(), cookie: r.headers.get('set-cookie')!.split(';')[0] }
    }
    assert.equal((await issue(path(item.id), 'guest')).status, 403)
    const g = await issueGrant(path(item.id), 'one')
    assert.equal(g.depthMovieAvailable, true)
    const request = (grant = g, token = 'one', from = origin, action = 'depth-movie?t=1.250', cookie = grant.cookie) =>
      fetch(host + grant.path + '/' + action, { method: 'POST', headers: { Origin: from, Authorization: token, Cookie: cookie } })
    for (const bad of [await request(g, 'two'), await request(g, 'one', 'https://elsewhere.test'),
      await request(g, 'one', origin, 'depth-movie?t=1.250', '')]) assert.equal(bad.status, 403)
    assert.equal((await request(g, 'one', origin, 'depth-movie?t=86400')).status, 403)
    assert.equal((await request(g, 'one', origin, 'depth-movie?t=-1')).status, 404)
    const gStereo = await issueGrant(path(stereo.id), 'one')
    assert.equal(gStereo.depthMovieAvailable, undefined)
    assert.equal((await request(gStereo)).status, 403)
    const matureItem = (await catalog.browse('one', 'adult-movies')).items[0]!
    const gMature = await issueGrant('/media/libraries/adult-movies/items/' + matureItem.id + '/playback', 'one')
    assert.equal(gMature.depthMovieAvailable, undefined)
    assert.equal((await request(gMature)).status, 403)
    const gFamily = await issueGrant(path(item.id), 'two')
    assert.equal(gFamily.depthMovieAvailable, undefined)
    assert.equal((await request(gFamily, 'two')).status, 403)
    const shared = await issueGrant('/media/shared/' + '1'.repeat(32) + '/' + '2'.repeat(32) + '/playback', 'one')
    assert.equal(shared.depthMovieAvailable, undefined)
    assert.equal((await request(shared)).status, 403)
    admin = false
    assert.equal((await request()).status, 403); assert.equal(calls, 0)
    admin = true
    const result = await request()
    assert.equal(result.status, 200)
    assert.equal(result.headers.get('cache-control'), 'private, no-store')
    assert.equal(result.headers.get('content-type'), 'video/mp4')
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), fixture)
    const entered = new Promise<void>(done => { entering = done })
    const pending = request()
    await entered
    const busy = await request()
    assert.equal(busy.status, 503); assert.equal((await busy.json()).error, 'busy')
    assert.equal((await request(g, 'one', origin, 'revoke')).status, 200)
    assert.notEqual((await pending).status, 200)
    assert.equal((await request()).status, 403)
    assert.equal(calls, 2)
    sessions.close()
    sessions = new PlaybackSessions(catalog, identity)
    const off = await issueGrant(path(item.id), 'one')
    assert.equal(off.depthMovieAvailable, undefined)
    assert.equal((await request(off)).status, 403)
  } finally {
    sessions?.close()
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())) }
    await rm(root, { recursive: true, force: true })
  }
})

const ffmpeg = process.env.HOLODECK_TEST_FFMPEG
const python = process.env.HOLODECK_TEST_PYTHON
test('bounded worker decodes a seeked synthetic movie through verified ranges and emits silent SBS', { skip: !(ffmpeg && python) }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-depth-movie-worker-'))
  try {
    const path = join(root, 'motion.mp4')
    const generated = spawnSync(ffmpeg!, ['-y', '-v', 'error', '-f', 'lavfi', '-i',
      'testsrc2=size=128x72:rate=24', '-t', '3', '-c:v', 'libx264', '-movflags', '+faststart', path])
    assert.equal(generated.status, 0, String(generated.stderr))
    const input = await readFile(path)
    const script = join(root, 'worker.py'), conductorLease = join(root, 'gpu_lease.py')
    const lease = join(root, 'lease'), quarantine = join(root, 'quarantine')
    await Promise.all([writeFile(conductorLease, ''), writeFile(lease, ''), writeFile(script, [
      'import sys', 'w,h,fps,frames=map(int,sys.argv[1:5])',
      'rgb = sys.stdin.buffer.read()',
      'assert len(rgb) == w*h*3*frames and fps == 24',
      'for off in range(0,len(rgb),w*3):',
      '    row=rgb[off:off+w*3]',
      '    sys.stdout.buffer.write(row+row[::-1])',
    ].join('\n'))])
    const convert = localDepthMovie({ python: python!, ffmpeg: ffmpeg!, script, conductorLease, lease, quarantine })
    assert.ok(convert)
    let reads = 0
    const clip = await convert({ size: input.length, mime: 'video/mp4', start: 0.5,
      async read(first, last) { reads++; return input.subarray(first, last + 1) } }, new AbortController().signal)
    assert.ok(reads > 0 && validDepthMovie(clip))
    const decoded = spawnSync(ffmpeg!, ['-v', 'error', '-i', 'pipe:0', '-map', '0:v:0', '-f', 'framehash', 'pipe:1'],
      { input: clip, encoding: 'utf8' })
    assert.equal(decoded.status, 0, decoded.stderr)
    assert.match(decoded.stdout, /1280x360/)
    assert.equal(decoded.stdout.split('\n').filter(l => /^0,/.test(l)).length, 48)
    const noAudio = spawnSync(ffmpeg!, ['-v', 'error', '-i', 'pipe:0', '-map', '0:a:0', '-f', 'null', '-'],
      { input: clip, encoding: 'utf8' })
    assert.match(noAudio.stderr, /matches no streams/)
  } finally { await rm(root, { recursive: true, force: true }) }
})
