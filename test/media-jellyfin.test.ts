import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { MediaRevisionError } from '../packages/media-catalog/snapshot.ts'
import { jellyfinUrl, listJellyfin, matchJellyfin } from '../packages/media-catalog/jellyfin.ts'
import { loadMediaCatalog } from '../apps/room-service/media-config.ts'
import { coverage, likelyAddresses, parseJellyfin } from '../tools/jellyfin-setup.mjs'

const KEY = 'b'.repeat(32)
const id = (n: number) => String(n).padStart(32, '0')
const mp4 = Buffer.concat([Buffer.from('00000018667479706d703432', 'hex'), Buffer.alloc(40, 1)])
const jpeg = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(60, 2)])
const entry = (path: string, more = {}) => ({ id: id(1), path: path.toLowerCase().split('/').filter(Boolean), picture: true, ...more })

/** A Jellyfin that knows the share as /media/private and refuses anything but reading. */
function server(items: Record<string, unknown>[], state = { up: true }) {
  const asked: string[] = []
  const request = (async (url: string, init?: RequestInit) => {
    assert.ok(!init?.method || init.method === 'GET', 'only ever reads')
    assert.equal((init?.headers as Record<string, string>).Authorization, 'MediaBrowser Token="' + KEY + '"')
    assert.ok(!url.includes(KEY), 'the key is never in an address')
    const at = new URL(url)
    asked.push(at.pathname)
    if (!state.up) return new Response('', { status: 503 })
    if (at.pathname === '/Items') { const start = Number(at.searchParams.get('StartIndex')), limit = Number(at.searchParams.get('Limit')); return Response.json({ Items: items.slice(start, start + limit), TotalRecordCount: items.length }) }
    return /^\/Items\/[0-9a-f]{32}\/Images\/Primary$/.test(at.pathname) ? new Response(jpeg) : new Response('', { status: 404 })
  }) as typeof fetch
  return { request, asked, state }
}
const row = (n: number, path: string, more = {}) => ({ Id: id(n), Name: 'Title ' + n, Type: 'Movie', Path: path, ImageTags: { Primary: 't' }, PrimaryImageAspectRatio: .667, ProductionYear: 1990, RunTimeTicks: 54_000_000_000, ...more })
const identity = { async identify(bearer: string) { return bearer === 'silas' ? { id: 1, admin: true } : bearer === 'off' ? { id: 1, admin: true } : bearer === 'kid' ? { id: 9, admin: false } : null },
  async authorize() { return false }, async showsMature(bearer: string) { return bearer === 'silas' } }

async function library(files: string[], jellyfin: ReturnType<typeof server>, clock = { now: 0 }) {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-jellyfin-')), root = join(scratch, 'personal', 'vids')
  for (const file of files) { await mkdir(dirname(join(root, file)), { recursive: true }); await writeFile(join(root, file), mp4) }
  const catalog = await PrivateMediaCatalog.create({ identity, adultOwnerUserId: 1, idKey: Buffer.alloc(32, 5), fetch: jellyfin.request, jellyfin: { url: 'http://alexandria.test:8096/', key: KEY }, now: () => clock.now,
    roots: [{ id: 'personal-vids', label: 'Vids', root, enabled: true, allowedUserIds: [1, 9], classification: 'reviewed-general', kinds: ['video'], mature: true }] })
  return { scratch, catalog, clock }
}

test('lists in pages, keeps only what a tile needs, and leaves file-named home videos to the catalog', async () => {
  const many = Array.from({ length: 501 }, (_, n) => row(n + 1, '/media/vids/clip ' + n + '.mp4', { Type: 'Video', Name: 'Clip ' + n }))
  const { request, asked } = server([...many, row(900, 7 as unknown as string), { Id: 'x', Path: '/a.mp4' }])
  const entries = await listJellyfin({ url: 'http://a.test', key: KEY }, request)
  assert.equal(entries.length, 501)
  assert.deepEqual(asked, ['/Items', '/Items'])
  assert.deepEqual(entries[0], { id: id(1), path: ['media', 'vids', 'clip 0.mp4'], aspect: .667, title: undefined, year: 1990, runtimeMinutes: 90, picture: true })
  for (const url of ['ftp://a', 'http://user:pw@a', 'http://a/?x=1']) assert.throws(() => jellyfinUrl(url))
})

test('a file matches on its name and the folders above it, and never on a guess', () => {
  const files = [{ id: 'a', path: 'Set A/one.mp4' }, { id: 'b', path: 'Set B/one.mp4' }, { id: 'c', path: 'two.mp4' }, { id: 'd', path: 'Set C/three.mp4' }, { id: 'e', path: 'four.mp4' }]
  const a = entry('/data/Set A/ONE.mp4'), b = entry('/data/set b/one.mp4'), two = entry('/data/elsewhere/two.mp4')
  const found = matchJellyfin('vids', files, [a, b, two, entry('/x/three.mp4'), entry('/y/three.mp4'), entry('/p/vids/four.mp4'), entry('/q/other/four.mp4')])
  assert.equal(found.get('a'), a)
  assert.equal(found.get('b'), b)
  assert.equal(found.get('c'), two, 'a name found once on both sides')
  assert.equal(found.has('d'), false, 'two that fit equally well match neither')
  assert.deepEqual(found.get('e')!.path, ['p', 'vids', 'four.mp4'], 'the library folder itself counts')
  assert.equal(matchJellyfin('vids', [{ id: 'a', path: 'Set A/one.mp4' }, { id: 'b', path: 'Set B/one.mp4' }], [entry('/other/one.mp4')]).size, 0, 'one entry cannot be two files')
})

test('a mature shelf gets titles and posters, for those who may see it and only while mature is on', async () => {
  const jellyfin = server([row(1, '/media/private/vids/Studio/film one.mp4'), row(2, '/media/private/vids/loose.mp4', { ImageTags: {} }), row(3, '/media/private/vids/secret title.mp4')])
  const { scratch, catalog } = await library(['Studio/film one.mp4', 'loose.mp4', 'unknown.mp4'], jellyfin)
  try {
    await catalog.prewarm()
    const list = await catalog.gallery('silas', 'personal-vids')
    assert.equal(list.shape, 'poster')
    const one = list.tiles.find(tile => tile.type === 'item' && tile.item.name === 'film one.mp4')!
    assert.ok(one.type === 'item' && one.item.video?.title === 'Title 1' && one.item.video.year === 1990)
    assert.deepEqual(one.art, { source: 'poster', of: 'items', id: one.item.id })
    const loose = list.tiles.find(tile => tile.type === 'item' && tile.item.name === 'loose.mp4')!
    assert.ok(loose.type === 'item' && loose.item.video?.title === 'Title 2' && !loose.art)
    assert.equal(JSON.stringify(list).includes('Title 3'), false, 'nothing Jellyfin has beyond the files here is named')
    assert.equal((await catalog.poster('silas', 'personal-vids', one.item.id)).mime, 'image/jpeg')
    await assert.rejects(catalog.poster('silas', 'personal-vids', loose.item.id), /Media unavailable/)
    for (const bearer of ['off', 'kid', 'nobody']) {
      await assert.rejects(catalog.poster(bearer, 'personal-vids', one.item.id), /Media unavailable/)
      await assert.rejects(catalog.gallery(bearer, 'personal-vids'), /Media unavailable/)
    }
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('Jellyfin away: the library opens as before; when it answers the list starts again with its titles', async () => {
  const jellyfin = server([row(1, '/m/vids/a.mp4')], { up: false })
  const clock = { now: 1_000_000 }
  const { scratch, catalog } = await library(['a.mp4'], jellyfin, clock)
  try {
    await catalog.prewarm()
    const before = await catalog.gallery('silas', 'personal-vids')
    assert.ok(before.tiles[0]!.type === 'item' && !before.tiles[0]!.item.video && !before.tiles[0]!.art && !before.shape)
    jellyfin.state.up = true; clock.now += 3 * 60_000
    await catalog.prewarm()
    await assert.rejects(catalog.gallery('silas', 'personal-vids', { revision: before.revision }), MediaRevisionError)
    const after = await catalog.gallery('silas', 'personal-vids')
    assert.ok(after.tiles[0]!.type === 'item' && after.tiles[0]!.item.video?.title === 'Title 1')
    jellyfin.state.up = false; clock.now += 31 * 60_000
    await catalog.prewarm()
    assert.equal((await catalog.gallery('silas', 'personal-vids')).revision, after.revision, 'what was known stays while it is away')
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('the setting beside the configuration is optional and never stops the room service', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-jellyfin-config-')), root = join(scratch, 'vids'), at = join(scratch, 'media')
  try {
    await mkdir(root); await mkdir(at); await writeFile(join(root, 'a.mp4'), mp4)
    await writeFile(join(at, 'media-id.key'), Buffer.alloc(32, 7))
    await writeFile(join(at, 'media-config.json'), JSON.stringify({ schemaVersion: 1, adultOwnerUserId: 1, roots: [{ id: 'personal-vids', label: 'Vids', root, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['video'], mature: true }] }))
    const load = () => loadMediaCatalog({ configPath: join(at, 'media-config.json'), keyPath: join(at, 'media-id.key'), roomRoot: join(scratch, 'rooms'), tlsEnabled: true, identity })
    for (const setting of [undefined, '{', '{"url":"http://a.test","key":"short"}', '{"url":"http://127.0.0.1:9","key":"' + KEY + '"}']) {
      if (setting) await writeFile(join(at, 'jellyfin.json'), setting)
      assert.equal((await (await load())!.gallery('silas', 'personal-vids')).total, 1, String(setting))
    }
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('the setup tool looks beside the shares and reports without naming titles', () => {
  assert.deepEqual(parseJellyfin(['--media', '/srv/media', '--url', 'http://a.test:8096/']), { media: '/srv/media', url: 'http://a.test:8096', off: false })
  for (const argv of [[], ['--media', 'relative'], ['--media', '/a', '--key', 'x']]) assert.throws(() => parseJellyfin(argv))
  const config = { roots: [{ id: 'personal-vids', label: 'Personal · Vids', root: '\\\\100.64.0.1\\personal\\silas\\video\\vids', enabled: true, kinds: ['video'], mature: true }, { id: 'movies', label: 'Movies', root: '\\\\100.64.0.1\\pc\\movies', enabled: true, kinds: ['video'], arr: {} }] }
  assert.deepEqual(likelyAddresses(config), ['http://100.64.0.1:8096', 'https://100.64.0.1:8920'])
  assert.deepEqual(coverage(config, [entry('/media/vids/a.mp4'), entry('/media/vids/b/c.mp4', { picture: false }), entry('/media/movies/d.mp4')]), [{ label: 'Personal · Vids', mature: true, videos: 2, pictures: 1 }])
})
