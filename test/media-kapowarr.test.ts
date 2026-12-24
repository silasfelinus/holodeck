import { test } from 'node:test'
import assert from 'node:assert/strict'
import { link, mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { KapowarrListing, volumeFiles } from '../packages/media-catalog/kapowarr.ts'
import { comicFault, comicTitle } from '../apps/client/src/mediaLibrary.ts'

const KEY = 'b'.repeat(32)
const jpeg = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(60, 2)])
/** A stored ZIP of one page. */
function cbz(tag: number) {
  const name = Buffer.from('p1.jpg'), data = Buffer.concat([jpeg, Buffer.alloc(tag, 1)]), local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22)
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26)
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(52, 12); end.writeUInt32LE(36 + data.length, 16)
  return Buffer.concat([local, name, data, central, name, end])
}
const issue = (number: string, order: number, file: string, size: number, more = {}) => ({ issue_number: number, calculated_issue_number: order, title: null, date: null, files: [{ id: 1, filepath: file, size }], ...more })

async function shelf(t: { after(work: () => Promise<void>): void }, options: { indexed?: boolean; top?: string } = {}) {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-kapowarr-')), root = join(scratch, 'pc', 'comics'), index = join(scratch, 'index'), top = options.top ?? '/comics-1'
  t.after(() => rm(scratch, { recursive: true, force: true }))
  await mkdir(index)
  const files: Record<string, Buffer> = { 'Kind Tales/Volume 1 (2019)/kt-a.cbz': cbz(1), 'Kind Tales/Volume 1 (2019)/kt-b.cbz': cbz(2), 'Kind Tales/Volume 1 (2019)/kt-c.cbz': cbz(3),
    'Robot Days/Robot Days.cbz': cbz(4), 'unknown/Not in Kapowarr.cbz': cbz(5) }
  for (const [name, data] of Object.entries(files)) { await mkdir(dirname(join(root, name)), { recursive: true }); await writeFile(join(root, name), data) }
  const size = (name: string) => files[name]!.length, at = (name: string) => top + '/' + name
  const state = { up: true, calls: [] as string[], now: 1_000_000, total: 3,
    volumes: new Map<number, any>([
      [4, { id: 4, title: 'Kind Tales', year: 2019, special_version: null, folder: at('Kind Tales/Volume 1 (2019)'), issues: [
        issue('10', 10, at('Kind Tales/Volume 1 (2019)/kt-a.cbz'), size('Kind Tales/Volume 1 (2019)/kt-a.cbz'), { title: 'The Tenth', date: '2020-02-01' }),
        issue('2', 2, at('Kind Tales/Volume 1 (2019)/kt-b.cbz'), size('Kind Tales/Volume 1 (2019)/kt-b.cbz'), { date: '2019-03-01' }),
        issue('½', .5, at('Kind Tales/Volume 1 (2019)/kt-c.cbz'), size('Kind Tales/Volume 1 (2019)/kt-c.cbz')),
        issue('3', 3, '/etc/../../passwd.cbz', 50), { issue_number: '11', calculated_issue_number: 11, files: [] }] }],
      [7, { id: 7, title: 'Robot Days', year: 2021, special_version: 'omnibus', folder: at('Robot Days'), issues: [issue('1', 1, at('Robot Days/Robot Days.cbz'), size('Robot Days/Robot Days.cbz'))] }],
      [8, { id: 8, title: 'Wanted', year: 2022, special_version: null, folder: at('Wanted'), issues: [] }]]) }
  const fetch = (async (url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url)
    state.calls.push((init?.method ?? 'GET') + ' ' + pathname)
    if (!state.up) throw new TypeError('fetch failed for ' + url)
    if (searchParams.get('api_key') !== KEY) return new Response(JSON.stringify({ error: 'ApiKeyInvalid', result: {} }), { status: 401 })
    const json = (result: unknown) => new Response(JSON.stringify({ error: null, result }))
    if (pathname === '/api/rootfolder') return json([{ id: 1, folder: top + '/' }, { id: 2, folder: '/somewhere-else' }])
    if (pathname === '/api/volumes') return json([...state.volumes.values()].map(({ issues, ...row }) => ({ ...row, issue_count: 5, issues_downloaded: row.id === 8 ? 0 : row.id === 4 ? state.total : 1, total_size: 9 })))
    if (/\/cover$/.test(pathname)) return new Response(jpeg)
    return json(state.volumes.get(Number(pathname.split('/').pop())))
  }) as typeof globalThis.fetch
  const create = (key = KEY) => PrivateMediaCatalog.create({ idKey: Buffer.alloc(32, 5), fetch, now: () => state.now, ...(options.indexed ? { indexDir: index } : {}),
    identity: { async identify(bearer: string) { return bearer === 'silas' ? { id: 1, admin: false } : { id: 2, admin: false } }, async authorize() { return false } },
    roots: [{ id: 'comics', label: 'Comics', root, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['document'], arr: { service: 'kapowarr', url: 'http://alexandria.test:5656', key, base: root } }] })
  return { root, state, create }
}
const open = async (catalog: PrivateMediaCatalog, folderId?: string, query?: string) => (await catalog.gallery('silas', 'comics', { show: ['comic'], folderId, query })).tiles
const label = (tile: Awaited<ReturnType<typeof open>>[number]) => tile.type === 'folder' ? tile.name : comicTitle(tile.item.name, tile.item.comic).title

test('Kapowarr lists the comics with its own titles, order and covers, wherever its container keeps them', async t => {
  for (const top of ['/comics-1', '/data/comics', '/library']) {
    const { state, create } = await shelf(t, { top }), catalog = await create()
    const tiles = await open(catalog)
    assert.deepEqual(tiles.map(label), ['Kind Tales', 'Robot Days'], 'only what Kapowarr has, and nothing it is still looking for')
    const [series, omnibus] = tiles
    assert.ok(series?.type === 'folder' && series.count === 3 && series.art?.source === 'poster' && series.art.of === 'folders')
    assert.equal((await catalog.poster('silas', 'comics', series.art.id)).mime, 'image/jpeg')
    await assert.rejects(catalog.poster('kid', 'comics', series.art.id))
    const issues = await open(catalog, series.id)
    assert.deepEqual(issues.map(label), ['Kind Tales #½', 'Kind Tales #2', 'Kind Tales #10'])
    assert.ok(issues[2]?.type === 'item' && omnibus?.type === 'item')
    assert.deepEqual(comicTitle(issues[2].item.name, issues[2].item.comic), { title: 'Kind Tales #10', detail: 'The Tenth · 2020' })
    assert.deepEqual(comicTitle(omnibus.item.name, omnibus.item.comic), { title: 'Robot Days', detail: 'Omnibus · 2021' })
    assert.deepEqual((await open(catalog, undefined, 'tenth')).map(label), ['Kind Tales #10'], 'an issue is found by its own title')
    // Its issues are one series on someone's reading list, and the omnibus is another.
    const volumes = new Map((await catalog.comics('silas', 1, false)).map(row => [row.item.id, row.volume]))
    assert.equal(new Set(issues.map(row => row.type === 'item' && volumes.get(row.item.id))).size, 1)
    assert.equal(new Set(volumes.values()).size, 2)
    // The comic itself is opened from the share.
    assert.equal((await catalog.comicPages('silas', 'comics', issues[2].item.id)).pages.length, 1)
    assert.ok(state.calls.every(call => call.startsWith('GET /api/')), 'Kapowarr is only read')
  }
})

test('the folder is read when Kapowarr does not answer, and what was opened keeps its place', async t => {
  const { state, create } = await shelf(t, { indexed: true })
  state.up = false
  const catalog = await create()
  assert.equal((await open(catalog)).length, 3, 'the folder itself, the comic Kapowarr does not know included')
  const id = async () => { const [tile] = await open(catalog, undefined, 'robot'); return tile?.type === 'item' ? tile.item.id : undefined }
  const before = await id()
  assert.ok(before)
  // A stale list answers at once and is replaced behind it.
  state.up = true; state.now += 120_000
  for (let i = 0; i < 100 && (await open(catalog)).length !== 2; i++) await new Promise(done => setTimeout(done, 20))
  assert.equal((await open(catalog)).length, 2)
  assert.equal(await id(), before, 'the same comic has the same ID either way, so it reopens where it was left')
  // Once Kapowarr has answered, its list stays through an outage, a restart included.
  state.up = false; state.calls.length = 0
  // The refresh runs behind the answer, and one already on its way counts for a while: ask until it is due again.
  for (let i = 0; i < 100 && !state.calls.length; i++) { state.now += 120_000; await open(catalog); await new Promise(done => setTimeout(done, 20)) }
  assert.ok(state.calls.length, 'it was asked again')
  assert.equal((await open(catalog)).length, 2)
  assert.equal((await open(await create())).length, 2)
})

test('a wrong key falls back too, and the key is in no error', async t => {
  const { state, create } = await shelf(t)
  assert.equal((await open(await create('c'.repeat(32)))).length, 3)
  const source = { service: 'kapowarr' as const, url: 'http://alexandria.test:5656', key: KEY, folder: 'comics' }
  const failing = (async (url: string) => { throw new TypeError('failed ' + url) }) as unknown as typeof fetch
  await assert.rejects(new KapowarrListing().list(source, failing, async () => true), error => !String((error as Error).message + (error as Error).stack + String((error as Error).cause)).includes(KEY))
  assert.ok(state.calls.length)
})

test('a comic that was edited after Kapowarr saw it still opens, and one that cannot says why', async t => {
  const { root, create } = await shelf(t), catalog = await create()
  const [series] = await open(catalog), issues = await open(catalog, series!.type === 'folder' ? series.id : '')
  const id = (at: number) => { const tile = issues[at]!; assert.ok(tile.type === 'item'); return tile.item.id }
  await writeFile(join(root, 'Kind Tales/Volume 1 (2019)/kt-b.cbz'), cbz(900))
  assert.equal((await catalog.comicPages('silas', 'comics', id(1))).pages.length, 1)
  const why = async (at: number) => catalog.comicPages('silas', 'comics', id(at)).then(() => undefined, error => error.reason)
  await link(join(root, 'Kind Tales/Volume 1 (2019)/kt-c.cbz'), join(root, 'copy.cbz'))
  assert.equal(await why(0), 'linked')
  await rm(join(root, 'Kind Tales/Volume 1 (2019)/kt-a.cbz'))
  assert.equal(await why(2), 'missing')
  await assert.rejects(catalog.comicPages('kid', 'comics', id(2)), error => (error as { reason?: string }).reason === undefined)
  assert.match(comicFault('Kind Tales #10', { reason: 'missing' }), /not where Kapowarr says/)
  assert.match(comicFault('Kind Tales #10', new DOMException('', 'TimeoutError')), /still being unpacked/)
})

test('only volumes that changed are asked for again', async t => {
  const { state, create } = await shelf(t), catalog = await create(), asked = () => state.calls.splice(0).filter(call => /volumes\/\d+$/.test(call))
  await open(catalog)
  assert.deepEqual(asked().sort(), ['GET /api/volumes/4', 'GET /api/volumes/7'])
  state.now += 120_000; await open(catalog)
  assert.deepEqual(asked(), [])
  state.total = 4; state.now += 120_000; await open(catalog)
  assert.deepEqual(asked(), ['GET /api/volumes/4'])
  state.now += 7 * 3_600_000; await open(catalog)
  assert.equal(asked().length, 2, 'everything is checked again now and then')
})

test('a file that holds several issues is one comic', () => {
  const file = { filepath: '/c/a.cbz', size: 9 }
  const [row, ...rest] = volumeFiles({ title: 'Saga of Kind', year: 2012, special_version: null, issues: [
    { issue_number: '6', calculated_issue_number: 6, title: 'Six', files: [file] }, { issue_number: '1', calculated_issue_number: 1, title: 'One', files: [file] }] })
  assert.equal(rest.length, 0)
  assert.deepEqual(row!.comic, { series: 'Saga of Kind', order: 1, year: 2012, issue: '1–6' })
  const [volume] = volumeFiles({ title: 'Kind Manga', year: 2012, special_version: 'volume-as-issue', issues: [{ issue_number: '3', calculated_issue_number: 3, files: [file] }] })
  assert.deepEqual(comicTitle('x.cbz', volume!.comic), { title: 'Kind Manga · Volume 3', detail: '2012' })
  // Older Kapowarr versions, or anything unexpected, list nothing instead of guessing.
  assert.deepEqual(volumeFiles({ title: 'X', issues: [{ files: ['/c/a.cbz'] }, null, { files: [{ filepath: 3 }] }] }), [])
})
