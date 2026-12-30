import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { request } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createRoomService } from '../apps/room-service/service.ts'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { FAVORITE_LIMIT, FavoritesFull, MediaFavoriteStore, parseFavoriteChange } from '../packages/media-catalog/media-favorites.ts'

const ref = (n: number) => ({ libraryId: 'photos', itemId: n.toString(16).padStart(64, '0') })

test('media favorites persist by account with bounded, serial, idempotent writes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-favorite-store-'))
  try {
    const store = new MediaFavoriteStore(root)
    const yes = async () => true
    assert.deepEqual(await store.load(11), [])
    await Promise.all([
      store.change(11, { ...ref(1), favorite: true }, yes),
      store.change(11, { ...ref(2), favorite: true }, yes),
      store.change(11, { ...ref(1), favorite: true }, yes),
      store.change(22, { ...ref(3), favorite: true }, yes),
    ])
    assert.deepEqual(await new MediaFavoriteStore(root).load(11), [ref(1), ref(2)])
    assert.deepEqual(await store.load(22), [ref(3)])
    const file = join(root, '.media-favorites', '11.json')
    assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { version: 1, refs: [ref(1), ref(2)] })
    await assert.rejects(store.change(11, { ...ref(2), favorite: false }, async () => false))
    assert.deepEqual(await store.change(11, { ...ref(1), favorite: false }, yes), [ref(2)])
    assert.deepEqual(await store.change(11, { ...ref(1), favorite: false }, yes), [ref(2)])
    assert.throws(() => parseFavoriteChange({ ...ref(1), favorite: true, actorId: 22 }))
    assert.throws(() => parseFavoriteChange({ ...ref(1), favorite: 1 }))
    assert.throws(() => parseFavoriteChange({ ...ref(1), itemId: '/test/a.jpg', favorite: true }))
    await writeFile(file, JSON.stringify({ version: 1, refs: Array.from({ length: FAVORITE_LIMIT }, (_, i) => ref(i)) }))
    await assert.rejects(store.change(11, { ...ref(FAVORITE_LIMIT), favorite: true }, yes), FavoritesFull)
    assert.equal((await store.load(11)).length, FAVORITE_LIMIT)
  } finally { await rm(root, { recursive: true, force: true }) }
})

const origin = 'https://holodeck.example.test'
const hasOpenSsl = spawnSync('openssl', ['version'], { stdio: 'ignore' }).status === 0

test('HTTPS favorites enforce trusted origin, identity, current catalog rights and mature opt-in', { skip: !hasOpenSsl }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-favorite-http-'))
  let run: ReturnType<typeof createRoomService> | undefined
  async function close() { if (run) { await run.close(); run = undefined } }
  try {
    const key = join(root, 'server.key'), cert = join(root, 'server.crt')
    assert.equal(spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert,
      '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1'], { stdio: 'ignore' }).status, 0)
    const tls = { key: await readFile(key), cert: await readFile(cert) }
    const dirs = { photos: ['z.png', 'a.png'], music: ['track.mp3'], stories: ['private-title.mp3'], owner: ['owner-title.png'] }
    for (const [name, files] of Object.entries(dirs)) {
      const folder = join(root, name)
      await mkdir(folder)
      for (const file of files) await writeFile(join(folder, file), Buffer.concat([Buffer.from('ID3'), Buffer.alloc(32)]))
    }
    let active = true, mature = true, admin = true, now = 30_000
    const identity = {
      async identify(bearer: string) { return bearer === 'first' && active ? { id: 11, admin } : bearer === 'second' ? { id: 22 } : null },
      async authorize() { return false },
      async showsMature(bearer: string) { return bearer === 'first' && mature },
    }
    const library = (id: keyof typeof dirs, kinds: ('audio' | 'image')[], extra = {}) => ({
      id, root: join(root, id), label: id, enabled: true, classification: 'reviewed-general' as const,
      allowedUserIds: [11, 22], kinds, ...extra,
    })
    const mediaOptions = { identity, adultOwnerUserId: 11, idKey: Buffer.alloc(32, 1), now: () => now, roots: [
      library('photos', ['image']), library('music', ['audio']), library('stories', ['audio'], { mature: true }),
      library('owner', ['image'], { allowedUserIds: [11], adminOnly: true }),
    ] }
    let port = 0
    async function start() {
      const media = await PrivateMediaCatalog.create(mediaOptions)
      run = createRoomService({ root, origins: [origin], mediaOrigins: ['https://kindrobots.example.test'], identity, tls, media })
      const address = await run.listen(0)
      assert.ok(address && typeof address === 'object')
      port = address.port
      return media
    }
    function call(options: { who?: string | null; from?: string; body?: object; includeMature?: boolean; query?: string } = {}) {
      const { who = 'first', from = origin, body, includeMature = false, query } = options
      return new Promise<{ status: number; json: any; cache?: string }>((done, fail) => {
        const req = request({ hostname: '127.0.0.1', port, path: '/media/favorites' + (query ?? (includeMature ? '?mature=1' : '')),
          method: body ? 'POST' : 'GET', ca: tls.cert,
          headers: { Origin: from, ...(who ? { Authorization: 'Bearer ' + who } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}) } }, res => {
          const chunks: Buffer[] = []
          res.on('data', chunk => chunks.push(chunk))
          res.on('error', fail)
          res.on('end', () => { try { done({ status: res.statusCode!, json: JSON.parse(Buffer.concat(chunks).toString()), cache: res.headers['cache-control'] }) }
            catch (error) { fail(error) } })
        })
        req.on('error', fail)
        req.end(body ? JSON.stringify(body) : undefined)
      })
    }
    const media = await start()
    const wanted = async (libraryId: string, name: string) => {
      const item = (await media.browse('first', libraryId)).items.find(row => row.name === name)
      assert.ok(item)
      return { libraryId, itemId: item.id, favorite: true }
    }
    const normal = await wanted('photos', 'z.png'), alpha = await wanted('photos', 'a.png')
    const track = await wanted('music', 'track.mp3'), secret = await wanted('stories', 'private-title.mp3')
    const owner = await wanted('owner', 'owner-title.png')
    assert.deepEqual((await call()).json, { actorId: 11, items: [] })
    assert.equal((await call({ who: null })).status, 403)
    assert.equal((await call({ who: 'guest', body: normal })).status, 403)
    assert.equal((await call({ from: 'https://kindrobots.example.test' })).status, 403)
    assert.equal((await call({ body: { ...normal, actorId: 22 } })).status, 400)
    assert.equal((await call({ body: { ...normal, itemId: '0'.repeat(64) } })).status, 403)
    assert.equal((await call({ body: secret })).status, 403)
    assert.equal((await call({ includeMature: true, who: 'second', body: secret })).status, 403)
    assert.equal((await call({ who: 'second', body: owner })).status, 403)
    for (const body of [normal, owner, track, alpha, secret])
      assert.equal((await call({ includeMature: true, body })).status, 200)
    assert.equal((await call({ who: 'second' })).json.items.length, 0)
    assert.equal((await call({ includeMature: true })).json.items.length, 5)
    const safe = await call()
    assert.equal(safe.cache, 'no-store')
    assert.deepEqual(safe.json.items.map((row: { item: { name: string } }) => row.item.name), ['track.mp3', 'a.png', 'owner-title.png', 'z.png'])
    assert.equal(JSON.stringify(safe.json).includes(secret.itemId), false, 'no mature ID while the toggle is off')
    assert.equal(JSON.stringify(safe.json).includes(root), false)
    assert.equal((await call({ query: '?mature=1&mature=1' })).status, 404)
    admin = false; mature = false; now += 12_000
    assert.deepEqual((await call({ includeMature: true })).json.items.map((row: { libraryId: string }) => row.libraryId), ['music', 'photos', 'photos'])
    assert.equal((await call({ body: { ...normal, favorite: false } })).status, 200)
    await close()
    await start()
    assert.deepEqual((await call()).json.items.map((row: { item: { name: string } }) => row.item.name), ['track.mp3', 'a.png'])
    assert.equal((await call({ who: 'second' })).json.items.length, 0)
    active = false
    assert.equal((await call({ includeMature: true })).status, 403)
  } finally { await close(); await rm(root, { recursive: true, force: true }) }
})
