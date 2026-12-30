import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { MAX_MEDIA_CHUNK } from '../packages/media-catalog/delivery.ts'
import { PlaybackSessions, nativeRange } from '../apps/room-service/playback.ts'

test('native range does not truncate the requested length', () => {
  assert.deepEqual(nativeRange('bytes=2-', 2 * MAX_MEDIA_CHUNK),
    { start: 2, end: 2 * MAX_MEDIA_CHUNK - 1, partial: true })
  assert.throws(() => nativeRange('bytes=1-2,4-5', 10))
})
test('playback requires scoped proof, origin, same actor, unchanged file and live grant', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-playback-'))
  let server: ReturnType<typeof createServer> | undefined
  let sessions: PlaybackSessions | undefined
  try {
    const data = Buffer.alloc(MAX_MEDIA_CHUNK + 64, 42)
    Buffer.from('89504e470d0a1a0a', 'hex').copy(data)
    await writeFile(join(root, 'image.png'), data)
    let active = true
    let now = 100_000
    const identity = {
      async identify(bearer: string) {
        return active && bearer === 'one' ? { id: 1, admin: true } :
          bearer === 'two' ? { id: 2, admin: false } : null
      },
      async authorize() { return false },
    }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 9),
      roots: [{ id: 'art', label: 'Art', root, enabled: true, allowedUserIds: [1],
        classification: 'reviewed-general', kinds: ['image'] }] })
    const id = (await catalog.browse('one', 'art')).items[0]!.id
    sessions = new PlaybackSessions(catalog, identity, () => now)
    const origin = 'https://client.example.test'
    server = createServer((req, res) => {
      void sessions!.handle(req, res, req.headers.origin ?? '', req.headers.authorization)
    })
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const base = 'http://127.0.0.1:' + address.port
    const issue = () => fetch(base + '/media/libraries/art/items/' + id + '/playback',
      { method: 'POST', headers: { Origin: origin, Authorization: 'one' } })
    const issued = await issue()
    assert.equal(issued.status, 201)
    const cookie = issued.headers.get('set-cookie')!
    assert.match(cookie, /Secure; HttpOnly; SameSite=Strict/)
    const proof = cookie.split(';')[0]!
    const grant = await issued.json()
    assert.match(grant.path, /^\/media\/playback\/[0-9a-f]{32}$/)
    assert.ok(!JSON.stringify(grant).includes(proof))
    const get = (cookie = proof, from = origin, range?: string) =>
      fetch(base + grant.path, { headers: { Origin: from, Cookie: cookie, ...(range ? { Range: range } : {}) } })
    let result = await get()
    assert.equal(result.status, 200)
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), data)
    result = await get(proof, origin, 'bytes=2-')
    assert.equal(result.status, 206)
    assert.equal(result.headers.get('content-range'), 'bytes 2-' + (data.length - 1) + '/' + data.length)
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), data.subarray(2))
    for (const [cookie, from] of [['', origin], [proof, 'https://other.example.test']]) {
      result = await get(cookie, from)
      assert.equal(result.status, 403); await result.text()
    }
    const control = (action: string, auth: string, cookie = proof) => fetch(base + grant.path + '/' + action,
      { method: 'POST', headers: { Origin: origin, Authorization: auth, Cookie: cookie } })
    result = await control('renew', 'two')
    assert.equal(result.status, 403); await result.text()
    result = await control('renew', 'one')
    assert.equal(result.status, 200)
    const renewed = result.headers.get('set-cookie')!.split(';')[0]!
    await result.json()
    result = await get()
    assert.equal(result.status, 403); await result.text()
    active = false
    result = await get(renewed)
    assert.equal(result.status, 403); await result.text()
    active = true
    result = await control('revoke', 'one', renewed)
    assert.equal(result.status, 200); await result.json()
    result = await get(renewed)
    assert.equal(result.status, 403); await result.text()
    const expired = await issue()
    const expiredGrant = await expired.json()
    const expiredCookie = expired.headers.get('set-cookie')!.split(';')[0]!
    now += 300_001
    result = await fetch(base + expiredGrant.path, { headers: { Origin: origin, Cookie: expiredCookie } })
    assert.equal(result.status, 403); await result.text()
  } finally {
    sessions?.close()
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())) }
    await rm(root, { recursive: true, force: true })
  }
})


test('six reopened still photos use one final live preview probe without weakening private access', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-six-photos-'))
  let server: ReturnType<typeof createServer> | undefined
  let sessions: PlaybackSessions | undefined
  try {
    const image = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(64)])
    const jpeg = Buffer.from([255, 216, 255, 217])
    for (let i = 1; i <= 6; i++) await writeFile(join(root, 'photo-' + i + '.png'), image)
    let identityReads = 0, conversions = 0, active = true, actorId = 1, now = 100_000
    let pauseIdentity: (() => Promise<void>) | undefined
    const identity = {
      async identify(bearer: string) {
        identityReads++
        await new Promise(done => setTimeout(done, 20))
        const pause = pauseIdentity
        pauseIdentity = undefined
        if (pause) await pause()
        return active && bearer === 'owner' ? { id: actorId, admin: true } : null
      },
      async authorize() { return false },
    }
    const { PhotoPreviewCache } = await import('../packages/media-catalog/photo-previews.ts')
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 17),
      roots: [{ id: 'art', label: 'Art', root, enabled: true, allowedUserIds: [1, 2],
        classification: 'reviewed-general', kinds: ['image'] }] })
    const cache = await PhotoPreviewCache.create(root, async () => { conversions++; return jpeg })
    const { items } = await catalog.browse('owner', 'art')
    assert.equal(items.length, 6)
    sessions = new PlaybackSessions(catalog, identity, () => now, undefined, undefined, undefined, cache)
    const origin = 'https://client.example.test'
    server = createServer((req, res) => { void sessions!.handle(req, res, req.headers.origin ?? '', req.headers.authorization) })
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const base = 'http://127.0.0.1:' + address.port
    const open = async (item: string) => {
      const issued = await fetch(base + '/media/libraries/art/items/' + item + '/playback',
        { method: 'POST', headers: { Origin: origin, Authorization: 'owner' } })
      assert.equal(issued.status, 201)
      const cookie = issued.headers.get('set-cookie')!.split(';')[0]!
      const grant = await issued.json()
      assert.equal(grant.previewAvailable, true)
      const headers = { Origin: origin, Cookie: cookie }
      return {
        grantTiming: issued.headers.get('server-timing'),
        read: (signal?: AbortSignal) => fetch(base + grant.path + '/preview', { headers, signal }),
        close: async () => { const res = await fetch(base + grant.path + '/revoke', { method: 'POST',
          headers: { ...headers, Authorization: 'owner' } }); await res.arrayBuffer(); assert.equal(res.status, 200) },
      }
    }
    const cold: number[] = [], warm: number[] = [], probes: number[] = []
    let grantTiming: string | null = null, previewTiming: string | null = null
    for (const [pass, timings] of [[0, cold], [1, warm]] as const) {
      for (const item of items) {
        const view = await open(item.id)
        const before = identityReads
        const started = performance.now()
        const photo = await view.read()
        assert.equal(photo.status, 200)
        assert.equal(photo.headers.get('cache-control'), 'private, no-store')
        assert.deepEqual(Buffer.from(await photo.arrayBuffer()), jpeg)
        timings.push(performance.now() - started)
        if (pass === 1) probes.push(identityReads - before)
        grantTiming = view.grantTiming; previewTiming = photo.headers.get('server-timing')
        await view.close()
      }
    }
    const percentile = (samples: number[], percentile: number) => Math.round([...samples].sort((a, b) => a - b)[Math.ceil(samples.length * percentile) - 1]!)
    console.log('six synthetic photos with 20 ms per identity request:', {
      coldP50Ms: percentile(cold, .5), coldP95Ms: percentile(cold, .95),
      reopenP50Ms: percentile(warm, .5), reopenP95Ms: percentile(warm, .95), previewBytes: jpeg.length, reopenIdentityReads: probes,
    })
    assert.equal(conversions, 6)
    assert.deepEqual(probes, [2, 2, 2, 2, 2, 2])
    assert.match(grantTiming ?? '', /^identity;dur=\d+, grant;dur=\d+$/)
    assert.match(previewTiming ?? '', /^preview;dur=\d+$/)
    const revoked = await open(items[0]!.id)
    active = false
    assert.equal((await revoked.read()).status, 403)
    active = true
    const changed = await open(items[1]!.id)
    await writeFile(join(root, 'photo-2.png'), Buffer.concat([image, Buffer.from([1])]))
    assert.equal((await changed.read()).status, 403)
    const otherActor = await open(items[2]!.id)
    actorId = 2
    assert.equal((await otherActor.read()).status, 403)
    actorId = 1
    const timedOut = await open(items[3]!.id)
    now += 300_001
    assert.equal((await timedOut.read()).status, 403)

    const raced = await open(items[4]!.id)
    let resume = () => {}
    let entered = () => {}
    const enteredIdentity = new Promise<void>(resolve => { entered = resolve })
    pauseIdentity = async () => { entered(); await new Promise<void>(resolve => { resume = resolve }) }
    const late = raced.read()
    try { await enteredIdentity; await raced.close() } finally { resume() }
    assert.equal((await late).status, 403)

    const cancelled = await open(items[5]!.id)
    const controller = new AbortController()
    const disconnected = assert.rejects(cancelled.read(controller.signal), { name: 'AbortError' })
    controller.abort()
    await disconnected
    const stillAllowed = await cancelled.read()
    assert.equal(stillAllowed.status, 200)
    await stillAllowed.arrayBuffer()
    assert.equal(conversions, 6)
  } finally {
    sessions?.close()
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())) }
    await rm(root, { recursive: true, force: true })
  }
})

test('shared grants bind the live participant and cannot outlive room membership', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-shared-playback-'))
  let server: ReturnType<typeof createServer> | undefined
  let sessions: PlaybackSessions | undefined
  try {
    const image = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(64)])
    await writeFile(join(root, 'image.png'), image)
    const identity = {
      async identify(bearer: string) { return bearer === 'one' ? { id: 1, admin: true } : null },
      async authorize() { return false },
    }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 9),
      roots: [{ id: 'art', label: 'Art', root, enabled: true, allowedUserIds: [1],
        classification: 'reviewed-general', kinds: ['image'] }] })
    const itemId = (await catalog.browse('one', 'art')).items[0]!.id
    const version = (await catalog.readRange('one', 'art', itemId, 'bytes=0-0')).version
    let joined = true
    let authorized = true
    const sessionId = 'a'.repeat(32), peerId = 'b'.repeat(32)
    sessions = new PlaybackSessions(catalog, identity, Date.now, async (session, peer, actor, bearer) => {
      if (!joined || !authorized || session !== sessionId || peer !== peerId || actor !== 1 || bearer !== 'one') return
      return { libraryId: 'art', itemId, version, valid: () => joined, authorize: async () => authorized }
    })
    const origin = 'https://client.example.test'
    server = createServer((req, res) => { void sessions!.handle(req, res, req.headers.origin ?? '', req.headers.authorization) })
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const base = 'http://127.0.0.1:' + address.port
    const issue = (peer = peerId) => fetch(base + '/media/shared/' + sessionId + '/' + peer + '/playback',
      { method: 'POST', headers: { Origin: origin, Authorization: 'one' } })
    assert.equal((await issue('c'.repeat(32))).status, 403)
    const response = await issue()
    assert.equal(response.status, 201)
    const proof = response.headers.get('set-cookie')!.split(';')[0]!
    const grant = await response.json()
    const get = () => fetch(base + grant.path, { headers: { Origin: origin, Cookie: proof, Range: 'bytes=0-0' } })
    assert.equal((await get()).status, 206)
    authorized = false
    assert.equal((await get()).status, 403)
    authorized = true; joined = false
    assert.equal((await get()).status, 403)
    assert.equal((await issue()).status, 403)
    // Personal access remains independent of room participation.
    const personal = await fetch(base + '/media/libraries/art/items/' + itemId + '/playback',
      { method: 'POST', headers: { Origin: origin, Authorization: 'one' } })
    assert.equal(personal.status, 201)
  } finally {
    sessions?.close()
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())) }
    await rm(root, { recursive: true, force: true })
  }
})

test('compatible audio is explicit, bounded and remains scoped to the original private file', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-compatible-audio-'))
  let server: ReturnType<typeof createServer> | undefined
  let sessions: PlaybackSessions | undefined
  try {
    const data = Buffer.concat([Buffer.from('fLaC'), Buffer.alloc(128)])
    await writeFile(join(root, 'track.flac'), data)
    let active = true, calls = 0
    const identity = {
      async identify(bearer: string) { return active && bearer === 'one' ? { id: 1, admin: true } : null },
      async authorize() { return false },
    }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 9),
      roots: [{ id: 'music', label: 'Music', root, enabled: true, allowedUserIds: [1],
        classification: 'reviewed-general', kinds: ['audio'] }] })
    const id = (await catalog.browse('one', 'music')).items[0]!.id
    const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(40, 17)])
    sessions = new PlaybackSessions(catalog, identity, Date.now, undefined, async (source, mime) => {
      calls++; assert.deepEqual(source, data); assert.equal(mime, 'audio/flac'); return mp3
    })
    const origin = 'https://client.example.test'
    server = createServer((req, res) => { void sessions!.handle(req, res, req.headers.origin ?? '', req.headers.authorization) })
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const base = 'http://127.0.0.1:' + address.port
    const issue = (compatible: boolean, token = 'one') => fetch(base + '/media/libraries/music/items/' + id + (compatible ? '/playback-compatible' : '/playback'),
      { method: 'POST', headers: { Origin: origin, Authorization: token } })
    const direct = await issue(false)
    assert.equal(direct.status, 201); assert.equal((await direct.json()).fallbackAvailable, true)
    assert.equal(calls, 0)
    assert.equal((await issue(true, 'other')).status, 403)
    assert.equal(calls, 0)
    const response = await issue(true)
    assert.equal(response.status, 201); assert.equal(calls, 1)
    const proof = response.headers.get('set-cookie')!.split(';')[0]!
    const grant = await response.json()
    assert.equal(grant.mime, 'audio/mpeg'); assert.equal(grant.fallbackAvailable, false)
    const get = () => fetch(base + grant.path, { headers: { Origin: origin, Cookie: proof, Range: 'bytes=2-' } })
    const range = await get()
    assert.equal(range.status, 206)
    assert.deepEqual(Buffer.from(await range.arrayBuffer()), mp3.subarray(2))
    const second = await issue(true)
    assert.equal(second.status, 201); await second.json()
    const busy = await issue(true)
    assert.equal(busy.status, 503); await busy.json()
    assert.equal(calls, 2)
    active = false
    assert.equal((await get()).status, 403)
  } finally {
    sessions?.close()
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())) }
    await rm(root, { recursive: true, force: true })
  }
})
test('documents never get a playback grant', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-playback-doc-'))
  let server: ReturnType<typeof createServer> | undefined
  try {
    await writeFile(join(root, 'guide.pdf'), '%PDF-1.4\n')
    const identity = { async identify(bearer: string) { return bearer === 'one' ? { id: 1, admin: true } : null }, async authorize() { return false } }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 9),
      roots: [{ id: 'books', label: 'Books', root, enabled: true, allowedUserIds: [1],
        classification: 'reviewed-general', kinds: ['document'] }] })
    await catalog.prewarm()
    const id = (await catalog.browse('one', 'books')).items[0]!.id
    assert.equal((await catalog.readRange('one', 'books', id)).mime, 'application/pdf')
    const sessions = new PlaybackSessions(catalog, identity)
    server = createServer((req, res) => { void sessions.handle(req, res, req.headers.origin ?? '', req.headers.authorization) })
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const issued = await fetch('http://127.0.0.1:' + address.port + '/media/libraries/books/items/' + id + '/playback',
      { method: 'POST', headers: { Origin: 'https://client.example.test', Authorization: 'one' } })
    assert.equal(issued.status, 403)
    assert.equal(issued.headers.get('set-cookie'), null)
    await issued.text()
  } finally {
    server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('private depth photo needs the live admin grant and cancels when revoked', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-live-depth-'))
  let server: ReturnType<typeof createServer> | undefined
  let sessions: PlaybackSessions | undefined
  try {
    const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAQAAABeK7cBAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
    await writeFile(join(root, 'photo.png'), image)
    await writeFile(join(root, 'photo.full-sbs.png'), image)
    let started: (() => void) | undefined
    let admin = true, calls = 0
    const identity = { async identify(token: string) { return token === 'one' ? { id: 1, admin } : token === 'two' ? { id: 2, admin: true } : null },
      async authorize() { return false } }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 79),
      roots: [{ id: 'art', label: 'Art', root, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['image'] }] })
    const photos = (await catalog.browse('one', 'art')).items
    const id = photos.find(row => row.name === 'photo.png')!.id
    const stereoId = photos.find(row => row.name === 'photo.full-sbs.png')!.id
    sessions = new PlaybackSessions(catalog, identity, Date.now, undefined, undefined, undefined, undefined,
      async (encoded, signal) => {
        assert.deepEqual(encoded, image); calls++
        if (started) await new Promise<void>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(Error('cancelled')), { once: true }); started?.()
        })
        return image
      })
    const origin = 'https://client.example.test'
    server = createServer((req, res) => { void sessions!.handle(req, res, req.headers.origin ?? '', req.headers.authorization) })
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const addr = server.address(); assert.ok(addr && typeof addr !== 'string')
    const host = 'http://127.0.0.1:' + addr.port
    const response = await fetch(host + '/media/libraries/art/items/' + id + '/playback', { method: 'POST', headers: { Origin: origin, Authorization: 'one' } })
    const info = await response.json()
    const Cookie = response.headers.get('set-cookie')!.split(';')[0]!
    assert.equal(info.depthPhotoAvailable, true)
    const stereo = await fetch(host + '/media/libraries/art/items/' + stereoId + '/playback', { method: 'POST', headers: { Origin: origin, Authorization: 'one' } })
    assert.equal((await stereo.json()).depthPhotoAvailable, false)
    const request = (action = 'depth-photo', Authorization = 'one', Origin = origin, proof = Cookie) => fetch(host + info.path + '/' + action,
      { method: 'POST', headers: { Origin, Authorization, Cookie: proof } })
    for (const forbidden of [await request('depth-photo', 'two'), await request('depth-photo', 'one', 'https://other.test'),
      await request('depth-photo', 'one', origin, '')]) assert.equal(forbidden.status, 403)
    admin = false
    assert.equal((await request()).status, 403)
    assert.equal(calls, 0)
    admin = true
    const result = await request()
    assert.equal(result.status, 200)
    assert.equal(result.headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), image)
    const entered = new Promise<void>(resolve => { started = resolve })
    const inFlight = request()
    await entered
    assert.equal((await request()).status, 503, 'a second conversion must not take a GPU slot')
    assert.equal((await request('revoke')).status, 200)
    assert.notEqual((await inFlight).status, 200)
    assert.equal((await request()).status, 403)
    assert.equal(calls, 2)
  } finally {
    sessions?.close()
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())) }
    await rm(root, { recursive: true, force: true })
  }
})
