import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { parseMediaRange, MAX_MEDIA_CHUNK, mediaMime } from '../packages/media-catalog/delivery.ts'
import { handleMediaRequest } from '../apps/room-service/media.ts'

test('bounded single ranges, suffix and invalid offsets', () => {
  assert.deepEqual(parseMediaRange(undefined, 20), { start: 0, end: 19, partial: false })
  assert.deepEqual(parseMediaRange('bytes=2-5', 20), { start: 2, end: 5, partial: true })
  assert.deepEqual(parseMediaRange('bytes=-5', 20), { start: 15, end: 19, partial: true })
  assert.equal(parseMediaRange('bytes=0-', 10 * MAX_MEDIA_CHUNK).end, MAX_MEDIA_CHUNK - 1)
  for (const value of ['bytes=20-', 'bytes=2-1', 'bytes=0-1,3-4', 'bytes=-0', 'bytes=9999999999999999-']) {
    assert.throws(() => parseMediaRange(value, 20))
  }
  assert.throws(() => parseMediaRange(undefined, MAX_MEDIA_CHUNK + 1))
  assert.equal(mediaMime('.png', Buffer.from('<svg onload="bad"/>')), undefined)
  assert.equal(mediaMime('.mp4', Buffer.from('000000006674797061766966', 'hex')), undefined)
})
test('authenticated range delivery checks opaque IDs, signatures, replacement and revocation', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-range-'))
  let server: ReturnType<typeof createServer> | undefined
  try {
    const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('test-art-fixture')])
    await writeFile(join(root, 'art.png'), png)
    await writeFile(join(root, 'fake.png'), '<html>not media</html>')
    let active = true
    let remaining = Infinity
    const catalog = await PrivateMediaCatalog.create({
      idKey: Buffer.alloc(32, 27),
      identity: {
        async identify(bearer) { return bearer === 'allowed' && active && --remaining >= 0 ? { id: 1, admin: true } : null },
        async authorize() { return false },
      },
      roots: [{ id: 'art', root, label: 'Art', enabled: true, allowedUserIds: [1],
        classification: 'reviewed-general', kinds: ['image'] }],
    })
    const items = (await catalog.browse('allowed', 'art')).items
    const id = items.find(x => x.name === 'art.png')!.id
    const fake = items.find(x => x.name === 'fake.png')!.id
    server = createServer((req, res) => {
      void handleMediaRequest(catalog, req, res, req.headers.authorization ?? '')
    })
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const base = 'http://127.0.0.1:' + address.port + '/media/libraries/art/items/'
    const get = (item: string, auth = 'allowed', range = 'bytes=2-7') =>
      fetch(base + item + '/content', { headers: { Authorization: auth, Range: range } })
    let result = await get(id)
    assert.equal(result.status, 206)
    assert.equal(result.headers.get('content-range'), 'bytes 2-7/' + png.length)
    assert.equal(result.headers.get('content-type'), 'image/png')
    assert.equal(result.headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), png.subarray(2, 8))
    result = await get(id, 'denied')
    assert.equal(result.status, 403)
    await result.text()
    result = await get(fake)
    assert.equal(result.status, 403)
    await result.text()
    result = await get(id, 'allowed', 'bytes=999-')
    assert.equal(result.status, 416)
    await result.text()
    remaining = 1
    result = await get(id)
    assert.equal(result.status, 403)
    await result.text()
    remaining = Infinity
    active = false
    result = await get(id)
    assert.equal(result.status, 403)
    await result.text()
    active = true
    await rm(join(root, 'art.png'))
    await symlink(join(root, 'fake.png'), join(root, 'art.png'))
    result = await get(id)
    assert.equal(result.status, 403)
    await result.text()
  } finally {
    if (server) { server.closeAllConnections(); await new Promise<void>(resolve => server!.close(() => resolve())) }
    await rm(root, { recursive: true, force: true })
  }
})


test('anonymous discovery HTTP routes deny direct content and unlisted libraries', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-discovery-'))
  let server: ReturnType<typeof createServer> | undefined
  try {
    const png = Buffer.from('89504e470d0a1a0a', 'hex')
    await writeFile(join(root, 'cover.png'), png)
    const catalog = await PrivateMediaCatalog.create({
      idKey: Buffer.alloc(32, 27),
      identity: { async identify() { return null }, async authorize() { return false } },
      roots: [{ id: 'art', root, label: 'Art', enabled: true, allowedUserIds: [1],
        publicBrowse: true, classification: 'reviewed-general', kinds: ['image'] }],
    })
    server = createServer((req, res) => { void handleMediaRequest(catalog, req, res, null) })
    await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const base = 'http://127.0.0.1:' + address.port
    const listings = await fetch(base + '/media/discover/libraries/art/items')
    assert.equal(listings.status, 200)
    const page = await listings.json()
    assert.equal(page.items[0].name, 'cover.png')
    const id = page.items[0].id
    for (const path of [
      '/media/discover/libraries/secret/items',
      '/media/discover/libraries/art/items/' + id + '/content',
      '/media/discover/libraries/art/items/' + id + '/subtitles',
      '/media/discover/libraries/art/items/' + id + '/playback',
      '/media/libraries/art/items/' + id + '/content',
    ]) {
      const result = await fetch(base + path)
      assert.equal(result.status, 403)
      await result.text()
    }
  } finally {
    if (server) await new Promise<void>(resolve => server!.close(() => resolve()))
    await rm(root, { recursive: true, force: true })
  }
})
