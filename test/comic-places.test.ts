import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { ComicPlaces, parsePageChange } from '../packages/media-catalog/comic-places.ts'
import { loadMediaCatalog } from '../apps/room-service/media-config.ts'
import { handleComicPlaceRequest, isComicPlaceRequest } from '../apps/room-service/comic-places.ts'
import { YacReader } from '../packages/media-catalog/yacreader.ts'
import { ComicProgress, startPage } from '../apps/client/src/comicProgress.ts'
import { likelyAddresses, parseYacreader, readerOf, knock } from '../tools/yacreader-setup.mjs'

const id = (n: number) => n.toString(16).padStart(64, '0')
const comic = (n: number, name: string, bytes: number) => ({ libraryId: 'comics', item: { id: id(n), name, bytes } })
const ONE = comic(1, 'Kind Tales 001.cbz', 1000), TWO = comic(2, 'Kind Tales 002: Home.cbr', 2000), OTHER = comic(3, 'Not there.cbz', 5), EDITED = comic(4, 'Robot Days.cbz', 777)

/** A stored ZIP of one page. */
function cbz() {
  const name = Buffer.from('p1.jpg'), data = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(60, 2)]), local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22)
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26)
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(52, 12); end.writeUInt32LE(36 + data.length, 16)
  return Buffer.concat([local, name, data, central, name, end])
}
/** A YACReaderLibrary server: the answers its v2 controllers give, and its own rule for a comic being read. */
function yac() {
  const row = (id: string, file_name: string, file_size: number, num_pages: number, more = {}) => ({ id, file_name, file_size, num_pages, current_page: 1, read: false, has_been_opened: false, last_time_opened: undefined as number | undefined, ...more })
  const state = { up: true, now: 1_000, calls: [] as string[], comics: [row('11', ONE.item.name, 1000, 20), row('12', TWO.item.name, 2000, 24), row('13', 'Robot Days.cbz', 700, 30, { read: true, has_been_opened: true, current_page: 30, last_time_opened: 900 }),
    row('14', 'Twin.cbz', 9, 5), row('15', 'Twin.cbz', 9, 5)] }
  const fetch = (async (url: string, init?: RequestInit) => {
    const { pathname, port } = new URL(url), method = init?.method ?? 'GET'
    state.calls.push(method + ' ' + pathname)
    if (!state.up || port !== '8089') throw new TypeError('fetch failed')
    const json = (value: unknown) => new Response(JSON.stringify(value))
    if (pathname === '/v2/libraries') return json([{ name: 'Comics', id: 3, uuid: '{x}' }])
    if (pathname === '/v2/library/3/folder/1/info') return new Response(state.comics.map(c => '/v2/library/3/comic/' + c.id + ':' + c.file_name + ':' + c.file_size + ':' + (c.read ? 1 : 0) + ':ab12\r\n').join(''))
    if (pathname === '/v2/library/3/reading') return json(state.comics.filter(c => c.has_been_opened && !c.read).map(c => ({ ...c, file_size: String(c.file_size) })))
    const [, one, what] = /^\/v2\/library\/3\/comic\/(\d+)\/(\w+)$/.exec(pathname) ?? [], found = state.comics.find(c => c.id === one)
    if (!found) return new Response('', { status: 404 })
    if (what === 'fullinfo') return json(found)
    const page = Number(/^currentPage:(\d+)$/.exec(String(init?.body))![1])
    Object.assign(found, { current_page: page, has_been_opened: page > 0 || found.has_been_opened, read: found.read || page === found.num_pages, last_time_opened: state.now })
    return new Response('OK')
  }) as unknown as typeof globalThis.fetch
  return { state, fetch, of: (id: string) => state.comics.find(c => c.id === id)! }
}
async function keep(t: { after(work: () => Promise<void>): void }, server?: ReturnType<typeof yac>, userId = 1) {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-comic-places-')), clock = { now: 2_000_000 }
  const create = () => new ComicPlaces(root, { yacreader: server && { url: 'http://alexandria.test:8089', userId, fetch: server.fetch } }, () => clock.now)
  const places = create()
  t.after(async () => { places.close(); await rm(root, { recursive: true, force: true }) })
  return { places, root, clock, create }
}

test('without YACReader Holodeck keeps each person their own place, and what they have read', async t => {
  const { places, root, clock, create } = await keep(t)
  assert.deepEqual(await places.view(1, ONE), { place: undefined, sync: 'holodeck', synced: true })
  await places.save(1, ONE, { page: 4, count: 20 })
  clock.now += 1000
  await places.save(1, TWO, { page: 23, count: 24 })
  assert.equal((await places.view(2, ONE)).place, undefined)
  const again = create()
  assert.deepEqual((await again.view(1, ONE)).place, { page: 4, count: 20, read: false, at: 2_000_000 })
  const list = await again.list(1, [ONE, TWO, OTHER])
  assert.deepEqual([list.reading.map(row => row.comic.item.name), list.read, list.sync], [[ONE.item.name], [id(2)], 'holodeck'])
  // Opened again from the start: still one that was read.
  assert.equal((await again.save(1, TWO, { page: 0, count: 24 })).place!.read, true)
  assert.ok(!(await readFile(join(root, '.comic-places', '1.json'), 'utf8')).includes('Kind Tales'), 'no names on disk')
  for (const bad of [{ page: 20, count: 20 }, { page: -1, count: 3 }, { page: 1 }, { page: 1, count: 3, user: 2 }, null]) assert.throws(() => parsePageChange(bad))
})

test('a page turned here is in YACReader, and a page turned there is here', async t => {
  const server = yac(), { places } = await keep(t, server)
  assert.deepEqual(await places.save(1, ONE, { page: 4, count: 20 }), { place: { page: 4, count: 20, read: false, at: 2_000_000 }, sync: 'yacreader', synced: true })
  assert.deepEqual([server.of('11').current_page, server.of('11').read], [5, false])
  server.of('11').current_page = 9; server.of('11').last_time_opened = 3_000
  assert.deepEqual((await places.view(1, ONE)).place, { page: 8, count: 20, read: false, at: 3_000_000 })
  // Its count of pages is its own: the last page here is its last page, and no other is.
  await places.save(1, TWO, { page: 23, count: 26 })
  assert.deepEqual([server.of('12').current_page, server.of('12').read], [23, false])
  await places.save(1, TWO, { page: 25, count: 26 })
  assert.deepEqual([server.of('12').current_page, server.of('12').read], [24, true])
  const list = await places.list(1, [ONE, TWO, OTHER, EDITED])
  assert.deepEqual(list.reading.map(row => [row.comic.item.id, row.place.page]), [[id(1), 8]])
  assert.deepEqual([...list.read].sort(), [id(2), id(4)], 'read here, and read there under a file that has changed since')
  assert.ok(server.state.calls.filter(call => !call.startsWith('GET ')).every(call => /^POST \/v2\/library\/3\/comic\/1[12]\/update$/.test(call)), 'nothing else is changed')
})

test('YACReader is one person\'s: nobody else reads or changes it', async t => {
  const server = yac(), { places } = await keep(t, server)
  await places.save(2, ONE, { page: 7, count: 20 })
  assert.equal(server.of('11').current_page, 1)
  assert.deepEqual([(await places.list(2, [ONE, EDITED])).read, (await places.view(2, ONE)).sync], [[], 'holodeck'])
})

test('while YACReader is away the place is kept here, and the newer one wins after', async t => {
  const server = yac(), { places, clock } = await keep(t, server)
  await places.save(1, ONE, { page: 4, count: 20 })
  server.state.up = false; clock.now = 5_000_000
  assert.equal((await places.save(1, ONE, { page: 6, count: 20 })).synced, false)
  assert.deepEqual([(await places.view(1, ONE)).place?.page, (await places.list(1, [ONE])).reading[0]?.place.page], [6, 6])
  server.state.up = true; server.state.now = 5_001
  assert.deepEqual(await places.view(1, ONE).then(view => [view.place?.page, view.synced]), [6, true])
  assert.equal(server.of('11').current_page, 7, 'it went out once it could')
  server.state.up = false
  await places.save(1, ONE, { page: 2, count: 20 })
  server.state.up = true; server.of('11').current_page = 15; server.of('11').last_time_opened = 6_000
  assert.equal((await places.view(1, ONE)).place?.page, 14, 'read further there since')
  // Marked as unread there: gone here too.
  Object.assign(server.of('11'), { current_page: 1, has_been_opened: false, last_time_opened: undefined })
  assert.equal((await places.view(1, ONE)).place, undefined)
})

test('a comic YACReader has twice, or not at all, stays with Holodeck', async t => {
  const server = yac(), { places } = await keep(t, server), reader = new YacReader({ url: 'http://alexandria.test:8089', userId: 1 }, server.fetch)
  assert.equal(await reader.find({ name: 'Twin.cbz', bytes: 9 }), undefined)
  assert.deepEqual(await reader.find({ name: 'kind tales 002: home.CBR', bytes: 2000 }), { library: 3, comic: '12' })
  assert.deepEqual(await places.save(1, OTHER, { page: 1, count: 9 }).then(view => [view.sync, view.synced]), ['holodeck', true])
  assert.equal((await places.view(1, OTHER)).place?.page, 1)
  assert.deepEqual((await places.list(1, [OTHER])).reading.map(row => row.place.page), [1])
})

test('the reader sends the page it rests on, and never the opening page of a comic it knows nothing about', async () => {
  const sent: [string, unknown][] = []
  let place: unknown, synced = true
  const progress = new ComicProgress(async (path, json) => { if (json) { sent.push([path, json]); return {} }
    return path.endsWith('/place') ? { place, synced } : { reading: [{ libraryId: 'comics', item: { id: id(1), name: 'One.cbz' }, place: { page: 3, count: 10, read: false } }, { libraryId: '../x', item: {}, place: {} }], read: [id(2), 'bad'] } }, () => {})
  await progress.refresh(false)
  assert.equal(progress.reading.length, 1)
  assert.deepEqual([progress.fraction(id(1)), progress.of(id(2))?.read, progress.of(id(3))], [1 / 3, true, undefined])
  for (const page of [4, 5, 6]) progress.turned('comics', id(1), page, 10)
  await progress.flush()
  assert.deepEqual(sent, [['/media/comics/comics/' + id(1) + '/place', { page: 6, count: 10 }]])
  progress.turned('comics', id(1), 9, 10)
  assert.ok(progress.of(id(1))?.read && !progress.reading.length, 'finished: a mark, and off the shelf')
  sent.length = 0
  progress.turned('comics', id(1), 9, 10); progress.turned('comics', id(1), 8, 10)
  await progress.flush()
  assert.deepEqual(sent.map(([, body]) => (body as any).page).slice(-2), [9, 8], 'the last page is sent even when it is left at once')
  sent.length = 0
  place = { page: 9, count: 10, read: true }
  assert.equal(await progress.resume('comics', id(1)), 0, 'a finished comic starts over')
  synced = false; place = undefined
  assert.equal(await progress.resume('comics', id(3)), undefined)
  progress.turned('comics', id(3), 0, 10)
  await progress.flush()
  assert.deepEqual(sent, [], 'its real place may be further on')
  progress.turned('comics', id(3), 1, 10)
  await progress.flush()
  assert.equal(sent.length, 1)
  assert.equal(startPage({ page: 4, count: 10, read: true }), 4)
  progress.reset()
  assert.equal(progress.of(id(2)), undefined)
})

test('the setup finds YACReader beside the shares and asks whose reading it is', async () => {
  const config = { roots: [{ id: 'comics', root: '\\\\100.64.0.9\\pc\\comics', allowedUserIds: [1] }] }
  assert.ok(likelyAddresses(config).includes('http://100.64.0.9:8080'))
  assert.equal(readerOf(config, undefined), 1)
  const two = { roots: [{ ...config.roots[0], allowedUserIds: [1, 2] }] }
  assert.throws(() => readerOf(two, undefined), /--user.*1, 2/)
  assert.equal(readerOf(two, 2), 2)
  assert.throws(() => readerOf(two, 3), /may not open/)
  assert.throws(() => readerOf({ roots: [] }, undefined), /comics-setup/)
  const server = yac()
  assert.deepEqual(await knock('http://alexandria.test:8089', server.fetch), [{ id: 3, name: 'Comics' }])
  assert.equal(await knock('http://alexandria.test:8080', server.fetch), undefined)
  assert.throws(() => parseYacreader(['--media', 'relative']))
  assert.equal(parseYacreader(['--media', '/x', '--user', '2']).user, 2)
})

test('the routes answer only for comics this person may open, mature ones when asked, and the setting is optional', async t => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-comic-routes-')), at = join(scratch, 'media')
  t.after(() => rm(scratch, { recursive: true, force: true }))
  await mkdir(at)
  await writeFile(join(at, 'media-id.key'), Buffer.alloc(32, 7))
  const roots = []
  for (const [name, mature] of [['comics', false], ['late', true]] as const) {
    const root = join(scratch, name)
    await mkdir(root); await writeFile(join(root, name + ' 1.cbz'), cbz()); await writeFile(join(root, 'notes.txt'), 'plain words')
    roots.push({ id: name, label: name, root, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['document'], ...(mature ? { mature } : {}) })
  }
  await writeFile(join(at, 'media-config.json'), JSON.stringify({ schemaVersion: 1, roots }))
  const identity = { async identify(bearer: string) { return { id: bearer === 'silas' ? 1 : 2, admin: false } }, async authorize() { return false }, async showsMature() { return true } }
  const load = () => loadMediaCatalog({ configPath: join(at, 'media-config.json'), keyPath: join(at, 'media-id.key'), roomRoot: join(scratch, 'rooms'), tlsEnabled: true, identity })
  for (const [setting, on] of [[undefined, false], ['{', false], ['{"url":"http://127.0.0.1:9"}', false], ['{"url":"http://127.0.0.1:9","userId":0}', false], ['{"url":"http://127.0.0.1:9/","userId":1}', true]] as const) {
    if (setting) await writeFile(join(at, 'yacreader.json'), setting)
    assert.equal(!!(await load())!.yacreader, on, String(setting))
  }
  await rm(join(at, 'yacreader.json'))
  const catalog = (await load())!, places = new ComicPlaces(scratch, catalog)
  t.after(async () => places.close())
  const ask = (bearer: string, url: string, body?: unknown) => { assert.ok(isComicPlaceRequest(url)); return handleComicPlaceRequest(catalog, places, { method: body ? 'POST' : 'GET', url, bearer, actorId: bearer === 'silas' ? 1 : 2, body: async () => body }) as Promise<any> }
  const all = await catalog.comics('silas', 1, true)
  assert.deepEqual(all.map(row => row.item.name), ['comics 1.cbz', 'late 1.cbz'], 'and no other documents')
  for (const { libraryId, item } of all) await ask('silas', '/media/comics/' + libraryId + '/' + item.id + '/place', { page: 1, count: 9 })
  assert.deepEqual((await ask('silas', '/media/comics')).reading.map((row: any) => row.libraryId), ['comics'])
  assert.equal((await ask('silas', '/media/comics?mature=1')).reading.length, 2)
  assert.equal((await ask('silas', '/media/comics/comics/' + all[0]!.item.id + '/place')).place.page, 1)
  assert.deepEqual((await ask('kid', '/media/comics')).reading, [])
  await assert.rejects(ask('kid', '/media/comics/comics/' + all[0]!.item.id + '/place'))
  await assert.rejects(ask('kid', '/media/comics/comics/' + all[0]!.item.id + '/place', { page: 1, count: 9 }))
  await assert.rejects(ask('silas', '/media/comics/comics/' + 'f'.repeat(64) + '/place'))
  for (const url of ['/media/comics/', '/media/comics?mature=0', '/media/comics/comics/x/place']) assert.equal(isComicPlaceRequest(url), false)
})
