import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { anchoredSegments } from '../packages/media-catalog/arr.ts'

const KEY = 'a'.repeat(32)
const mp4 = Buffer.concat([Buffer.from('00000018667479706d703432', 'hex'), Buffer.alloc(40, 1)])
const jpeg = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(60, 2)])
const identity = { async identify(bearer: string) { return bearer === 'silas' ? { id: 1, admin: true } : bearer === 'kid' ? { id: 9, admin: false } : null }, async authorize() { return false },
  async showsMature(bearer: string) { return bearer === 'silas' } }

test('container paths anchor on the library folder segment', () => {
  assert.deepEqual(anchoredSegments('/data/movies/classic/12 angry men (1957)/f.mkv', 'movies'), ['classic', '12 angry men (1957)', 'f.mkv'])
  assert.deepEqual(anchoredSegments('M:\\Movies\\drama\\X (2001)\\x.mp4', 'movies'), ['drama', 'X (2001)', 'x.mp4'])
  assert.equal(anchoredSegments('/movies', 'movies'), undefined)
  assert.equal(anchoredSegments('/tv/../movies/x.mp4', 'tv'), undefined)
  assert.equal(anchoredSegments('/elsewhere/x.mp4', 'movies'), undefined)
})

async function fixture() {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-arr-'))
  const movies = join(scratch, 'pc', 'movies'), tv = join(scratch, 'pc', 'tv')
  const files = {
    classic: join(movies, 'classic', 'Sherlock Jr (1924)', 'Sherlock Jr (1924) [Bluray-1080p].mp4'),
    drama: join(movies, 'drama', 'Amelie (2001)', 'Amelie (2001).mp4'),
    sensual: join(movies, 'sensual', 'Art Film (1999)', 'Art Film (1999).mp4'),
    episode: join(tv, 'america', 'Bluey (2018)', 'Season 01', 'Bluey (2018) - S01E02 - Hospital.mp4'),
  }
  for (const file of Object.values(files)) { await mkdir(join(file, '..'), { recursive: true }); await writeFile(file, mp4) }
  const calls: string[] = []
  const fetch = (async (url: string, init?: RequestInit) => {
    calls.push(url)
    assert.equal((init?.headers as Record<string, string>)['X-Api-Key'], KEY)
    const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })
    if (url.endsWith('/api/v3/movie')) return json([
      { id: 11, title: 'Sherlock Jr.', year: 1924, runtime: 45, hasFile: true, overview: 'A projectionist dreams.',
        movieFile: { path: '/movies/classic/Sherlock Jr (1924)/Sherlock Jr (1924) [Bluray-1080p].mp4', size: mp4.length, mediaInfo: { videoCodec: 'x264', audioCodec: 'AAC', runTime: '45:02' } } },
      { id: 12, title: 'Amélie', year: 2001, hasFile: true, movieFile: { path: '/movies/drama/Amelie (2001)/Amelie (2001).mp4', size: mp4.length } },
      { id: 13, title: 'Art Film', year: 1999, hasFile: true, movieFile: { path: '/movies/sensual/Art Film (1999)/Art Film (1999).mp4', size: mp4.length } },
      { id: 14, title: 'Missing', year: 2020, hasFile: false },
      { id: 15, title: 'Escape', year: 2020, hasFile: true, movieFile: { path: '/movies/../../etc/passwd.mp4', size: 10 } },
    ])
    if (url.endsWith('/api/v3/series')) return json([{ id: 21, title: 'Bluey', year: 2018, path: '/tv/america/Bluey (2018)' }])
    if (url.includes('/api/v3/episodefile?seriesId=21')) return json([{ relativePath: 'Season 01/Bluey (2018) - S01E02 - Hospital.mp4', seasonNumber: 1, size: mp4.length, mediaInfo: { videoCodec: 'h264', runTime: '7:00' } }])
    if (url.includes('/api/v3/mediacover/')) return new Response(jpeg)
    return new Response('nope', { status: 404 })
  }) as typeof globalThis.fetch
  const arr = (service: 'radarr' | 'sonarr', base: string) => ({ service, url: 'http://alexandria.test:7878', key: KEY, base })
  const general = { enabled: true, allowedUserIds: [1, 9], classification: 'reviewed-general' as const, kinds: ['video' as const] }
  const catalog = await PrivateMediaCatalog.create({ identity, adultOwnerUserId: 1, idKey: Buffer.alloc(32, 5), fetch, roots: [
    { id: 'movies', label: 'Movies', root: movies, ...general, arr: arr('radarr', movies) },
    { id: 'movies-sensual', label: 'Sensual', root: join(movies, 'sensual'), ...general, allowedUserIds: [1], arr: arr('radarr', movies) },
    { id: 'tv', label: 'Television', root: tv, ...general, arr: arr('sonarr', tv) },
  ] })
  return { scratch, files, catalog, calls }
}

test('Radarr and Sonarr listings index films and episodes without walking the share', async () => {
  const { scratch, files, catalog, calls } = await fixture()
  try {
    const view = await catalog.libraryView('silas')
    assert.deepEqual(view.libraries.map(l => [l.id, l.layout, l.posters]), [['movies', 'films', true], ['movies-sensual', 'films', true], ['tv', 'series', true]])
    const films = await catalog.browse('silas', 'movies', { kind: 'video' })
    assert.deepEqual(films.items.map(i => i.video?.title), ['Sherlock Jr.', 'Amélie'], 'sensual stays in its own library; missing and escaping paths are dropped')
    assert.equal(films.items[0]!.video?.runtimeMinutes, 45)
    assert.equal(films.items[0]!.video?.videoCodec, 'x264')
    const sensual = await catalog.browse('silas', 'movies-sensual', { kind: 'video' })
    assert.deepEqual(sensual.items.map(i => i.video?.title), ['Art Film'])
    assert.equal((await catalog.libraryView('kid')).libraries.some(l => l.id === 'movies-sensual'), false, 'genre library is granted separately')
    await assert.rejects(catalog.browse('kid', 'movies-sensual', {}))
    assert.equal(calls.filter(url => url.endsWith('/api/v3/movie')).length, 1, 'one Radarr listing serves both film libraries')
    // Folder tree: Movies › classic › Sherlock Jr (1924) › file
    const top = (await catalog.folders('silas', 'movies', 0, 50, undefined, 'root')).folders[0]!
    const genres = (await catalog.folders('silas', 'movies', 0, 50, undefined, top.id)).folders.map(f => f.name).sort()
    assert.deepEqual(genres, ['classic', 'drama'])
    const show = await catalog.browse('silas', 'tv', { kind: 'video' })
    assert.deepEqual(show.items.map(i => [i.video?.show, i.video?.season, i.video?.episode]), [['Bluey', 1, 2]])
    const seriesFolder = (await catalog.folders('silas', 'tv')).folders.find(f => f.name === 'Bluey (2018)')!
    assert.equal(seriesFolder.poster, true)
    // Posters come from Radarr/Sonarr, by item or by title folder.
    const poster = await catalog.poster('silas', 'movies', films.items[0]!.id)
    assert.equal(poster.mime, 'image/jpeg')
    assert.equal((await catalog.poster('silas', 'tv', seriesFolder.id)).mime, 'image/jpeg')
    // Playback still verifies the real file, and binds to its first identity.
    const bytes = await catalog.readRange('silas', 'movies', films.items[0]!.id, 'bytes=0-11')
    assert.equal(bytes.mime, 'video/mp4')
    assert.deepEqual(bytes.data, mp4.subarray(0, 12))
    await rename(files.classic, files.classic + '.moved')
    await writeFile(files.classic, Buffer.concat([mp4.subarray(0, 12), Buffer.alloc(40, 9)]))
    await assert.rejects(catalog.readRange('silas', 'movies', films.items[0]!.id, 'bytes=0-11'), 'a replaced file is not the one that was verified')
    assert.ok(calls.every(url => url.startsWith('http://alexandria.test:7878/api/v3/')))
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('Arr sources require a valid key, URL and a base that contains the library', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-arr-bad-'))
  try {
    const movies = join(scratch, 'movies'), other = join(scratch, 'other')
    await mkdir(movies); await mkdir(other)
    const root = (arr: object) => ({ id: 'movies', label: 'Movies', root: movies, enabled: true, allowedUserIds: [1], classification: 'reviewed-general' as const, kinds: ['video' as const], arr })
    for (const arr of [{ service: 'radarr', url: 'http://x:7878', key: 'short', base: movies },
      { service: 'radarr', url: 'file:///etc', key: KEY, base: movies },
      { service: 'plex', url: 'http://x:7878', key: KEY, base: movies },
      { service: 'radarr', url: 'http://x:7878', key: KEY, base: other }])
      await assert.rejects(PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 5), roots: [root(arr) as never] }))
  } finally { await rm(scratch, { recursive: true, force: true }) }
})
