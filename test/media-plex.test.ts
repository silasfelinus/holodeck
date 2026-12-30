import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { PlexSync, showFolder } from '../packages/media-catalog/plex-sync.ts'
import { plexSetting } from '../apps/room-service/media-config.ts'
import { parsePlex, plexOwner, serverAddresses, setup, shareHosts } from '../tools/plex-setup.mjs'
import { HOUSE, MACHINE, plexStandIn, TOKENS } from '../apps/client/tests/plex-stand-in.mjs'

const mp4 = Buffer.concat([Buffer.from('00000018667479706d703432', 'hex'), Buffer.alloc(40, 1)])
const watch = (n: number) => n.toString(16).padStart(24, '0')
const HOUR = 3600
const identity = { async identify(bearer: string) { return bearer === 'silas' ? { id: 1, admin: true } : bearer === 'kid' ? { id: 9, admin: false } : null },
  async authorize() { return false }, async showsMature() { return true } }

const films = [
  { key: 11, title: 'Kind Film', year: 2020, file: '/data/movies/Kind Film (2020)/kind.film.mp4', watch: watch(11), genres: ['Comedy'], duration: 2 * HOUR },
  { key: 12, title: 'The Robot', file: '/data/movies/The Robot (2021)/robot.mp4', watch: watch(12), genres: ['Comedy', 'Drama'], duration: 2 * HOUR },
  { key: 13, title: 'Velvet Secret', file: '/data/movies/sensual/Velvet Secret/velvet.mp4', watch: watch(13), genres: ['Romance'], duration: 2 * HOUR },
  { key: 14, title: 'Not On The Share', file: '/data/movies/Gone (1990)/gone.mp4', watch: watch(14), genres: ['Western'], duration: 2 * HOUR },
  { key: 15, title: 'Two Parts', files: ['/data/movies/Two Parts/cd1.mp4', '/data/movies/Two Parts/cd2.mp4'], duration: 2 * HOUR },
]
const shows = [{ key: 20, title: 'Garden Show', watch: watch(20), genres: ['Comedy'] }]
const episodes = [1, 2, 3].map(n => ({ key: 20 + n, show: 20, title: 'Episode ' + n, file: '/tv/Garden Show/Season 01/Garden Show - S01E0' + n + '.mp4', duration: 1500 }))
const collections = [{ key: 30, title: 'Good Robots', members: [12, 11] }, { key: 31, title: 'After Dark', members: [13] }]

async function house(more: Record<string, unknown> = {}) {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-plex-')), clock = { now: 1_800_000_000_000 }
  const files = ['movies/Kind Film (2020)/kind.film.mp4', 'movies/The Robot (2021)/robot.mp4', 'movies/sensual/Velvet Secret/velvet.mp4', 'movies/Two Parts/cd1.mp4', 'movies/Two Parts/cd2.mp4', 'movies/Only Here/only.mp4',
    ...episodes.map(row => 'television/Garden Show/Season 01/' + row.file.split('/').at(-1))]
  for (const file of files) { await mkdir(dirname(join(scratch, file)), { recursive: true }); await writeFile(join(scratch, file), mp4) }
  const root = (id: string, path: string, more = {}) => ({ id, label: id, root: join(scratch, path), enabled: true, allowedUserIds: [1, 9], classification: 'reviewed-general' as const, kinds: ['video' as const], ...more })
  const catalog = await PrivateMediaCatalog.create({ identity, adultOwnerUserId: 1, idKey: Buffer.alloc(32, 5), now: () => clock.now, snapshotMs: 21_600_000,
    roots: [root('movies', 'movies'), root('movies-sensual', 'movies/sensual', { mature: true }), root('television', 'television')] })
  const plex = plexStandIn({ films, shows, episodes, collections, now: () => clock.now, wishes: [{ watch: watch(12), title: 'The Robot' }, { watch: watch(99), title: 'Not Out Yet', year: 2027 }], ...more })
  const sync = new PlexSync(catalog, plex.source, { fetch: plex.request as typeof fetch, now: () => clock.now })
  const id = async (library: string, name: string) => (await catalog.browse('silas', library, { limit: 100 })).items.find(row => row.name === name)!.id
  const page = { offset: 0, limit: 60 }
  return { scratch, clock, catalog, plex, sync, id, page, done: () => { sync.close(); return rm(scratch, { recursive: true, force: true }) } }
}

test('a show is the folder its seasons are in', () => {
  assert.equal(showFolder(['Garden Show/Season 01/a.mkv', 'Garden Show/Season 02/b.mkv']), 'Garden Show')
  assert.equal(showFolder(['Garden Show/Season 1/a.mkv']), 'Garden Show')
  assert.equal(showFolder(['Garden Show/a.mkv']), 'Garden Show')
  assert.equal(showFolder(['A/S01/x.mkv', 'B/S01/x.mkv']), '')
})

test('a place left on the television is the place here, and the other way round', async () => {
  const { sync, plex, id, clock, done } = await house()
  try {
    const ref = { libraryId: 'movies', id: await id('movies', 'kind.film.mp4') }
    plex.watchElsewhere(11, 40 * 60)
    assert.deepEqual(await sync.place('silas', ref), { seconds: 2400, duration: 7200, watched: false, at: clock.now, watchId: watch(11) })
    clock.now += 60_000
    assert.equal((await sync.report('silas', ref, 3000, 7200, 'paused'))!.seconds, 3000)
    assert.deepEqual(plex.state.reports.at(-1), { key: '11', state: 'paused', seconds: 3000 })
    assert.equal(plex.state.places.get('11'), 3000)
    // Watched further on the television while the film was closed here.
    clock.now += 60_000; plex.watchElsewhere(11, 4000)
    assert.equal((await sync.place('silas', ref))!.seconds, 4000)
    // Opening and leaving again does not move it.
    const before = plex.state.reports.length
    await sync.report('silas', ref, 12, 7200, 'stopped')
    assert.equal(plex.state.reports.length, before)
    assert.equal(plex.state.places.get('11'), 4000)
    for (const bad of [[-1, 7200], [10, 0], [9000, 7200], [NaN, 7200]] as const) await assert.rejects(sync.report('silas', ref, bad[0], bad[1], 'playing'))
  } finally { await done() }
})

test('a film seen to the end is watched once in Plex, whether or not its server counts by itself', async () => {
  for (const autoWatched of [.9, 0]) {
    const { sync, plex, id, clock, done } = await house({ autoWatched })
    try {
      const ref = { libraryId: 'movies', id: await id('movies', 'robot.mp4') }
      await sync.place('silas', ref)
      for (const [seconds, state] of [[6000, 'playing'], [6600, 'playing'], [7190, 'playing'], [7200, 'paused'], [7200, 'stopped'], [7200, 'stopped']] as const) { clock.now += 10_000; await sync.report('silas', ref, seconds, 7200, state) }
      assert.equal(plex.state.views.get('12'), 1, 'autoWatched ' + autoWatched)
      assert.equal(plex.state.places.has('12'), false)
      const [mark] = await sync.marks('silas', [ref])
      assert.ok(mark!.watched && mark!.seconds === 0)
      // Seen a second time, it counts a second time.
      clock.now += HOUR * 1000
      await sync.place('silas', ref); await sync.report('silas', ref, 3000, 7200, 'playing'); await sync.report('silas', ref, 7200, 7200, 'stopped')
      assert.equal(plex.state.views.get('12'), 2)
    } finally { await done() }
  }
})

test('a place Plex did not take is sent later, unless Plex has a newer one', async () => {
  const { sync, plex, id, clock, done } = await house()
  try {
    const a = { libraryId: 'movies', id: await id('movies', 'kind.film.mp4') }, b = { libraryId: 'movies', id: await id('movies', 'robot.mp4') }
    await sync.marks('silas', [a, b])
    plex.state.up = false
    assert.equal((await sync.report('silas', a, 1800, 7200, 'playing'))!.seconds, 1800)
    await sync.report('silas', b, 1200, 7200, 'stopped')
    assert.equal((await sync.place('silas', a))!.seconds, 1800, 'the place waiting to be sent is the place')
    clock.now += 60_000; plex.state.up = true; plex.watchElsewhere(12, 5000)
    await sync.flush()
    assert.equal(plex.state.places.get('11'), 1800)
    assert.equal(plex.state.places.get('12'), 5000)
    assert.equal((await sync.place('silas', b))!.seconds, 5000)
  } finally { await done() }
})

test('marks: watched, under way, episodes left, and nothing for a file Plex does not know', async () => {
  const { sync, plex, id, catalog, done } = await house()
  try {
    plex.state.views.set('21', 1); plex.state.views.set('11', 2); plex.watchElsewhere(22, 600)
    const garden = (await catalog.gallery('silas', 'television')).tiles.find(tile => tile.type === 'folder' && tile.name === 'Garden Show')!
    assert.ok(garden.type === 'folder')
    const refs = [{ libraryId: 'movies', id: await id('movies', 'kind.film.mp4') }, { libraryId: 'television', id: await id('television', 'Garden Show - S01E02.mp4') },
      { libraryId: 'movies', id: await id('movies', 'only.mp4') }, { libraryId: 'movies', id: await id('movies', 'cd1.mp4') }]
    const [film, episode, only, part] = await sync.marks('silas', refs)
    assert.ok(film!.watched && film!.listed === false)
    assert.ok(!episode!.watched && episode!.seconds === 600)
    assert.equal(only, null); assert.equal(part, null, 'a film in two files has no one place')
    const series = catalog.gallery('silas', 'television').then(list => list.folder.id)
    // The library holds one show, so its folder is a level below the library's own.
    const shelf = await sync.shelf('silas', 'watchlist', { offset: 0, limit: 10 })
    assert.equal(shelf.total, 2); await series
    const comedy = (await sync.shelf('silas', 'genres', { offset: 0, limit: 10 })).tiles.find(tile => tile.type === 'group' && tile.name === 'Comedy')!
    const inside = await sync.shelf('silas', 'genres', { group: (comedy as { id: string }).id, offset: 0, limit: 10 })
    const show = inside.tiles.find(tile => tile.type === 'folder')!
    assert.ok(show.type === 'folder' && show.name === 'Garden Show' && show.count === 3 && show.mark.left === 2 && !show.mark.watched)
    assert.equal((await catalog.gallery('silas', 'television', { folderId: show.id })).folder.name, 'Garden Show')
  } finally { await done() }
})

test('shelves: continue watching, collections and genres hold only what opens here', async () => {
  const { sync, plex, clock, page, done } = await house()
  try {
    plex.watchElsewhere(12, 900, clock.now - 5000); plex.watchElsewhere(22, 300, clock.now); plex.watchElsewhere(13, 900); plex.watchElsewhere(14, 900)
    const names = (tiles: { type: string }[]) => tiles.map(tile => { const row = tile as any; return row.type === 'item' ? row.title : row.name })
    const on = await sync.shelf('silas', 'continue', page)
    assert.deepEqual(names(on.tiles), ['Episode 2', 'The Robot'])
    const groups = await sync.shelf('silas', 'collections', page)
    assert.deepEqual(names(groups.tiles), ['Good Robots'], 'a collection of mature films is not even named')
    const robots = await sync.shelf('silas', 'collections', { ...page, group: 'c30' })
    assert.deepEqual([robots.title, ...names(robots.tiles)], ['Good Robots', 'The Robot', 'Kind Film'])
    await assert.rejects(sync.shelf('silas', 'collections', { ...page, group: 'c31' }), /Media unavailable/)
    const genres = await sync.shelf('silas', 'genres', page)
    assert.deepEqual(genres.tiles.map(tile => tile.type === 'group' && [tile.name, tile.count]), [['Comedy', 3], ['Drama', 1]])
    assert.equal(/Velvet|sensual|Not On The Share|\/data\//i.test(JSON.stringify([on, groups, robots, genres, await sync.status('silas')])), false)
    const status = await sync.status('silas')
    assert.deepEqual(status.shelves.map(row => [row.id, row.count]), [['continue', 2], ['watchlist', 2], ['collections', 1], ['genres', 2]])
    const tile = robots.tiles[0]!
    assert.ok(tile.type === 'item' && tile.picture)
    assert.equal((await sync.picture('silas', tile.picture!)).mime, 'image/jpeg')
    await assert.rejects(sync.picture('silas', 'f'.repeat(32)))
  } finally { await done() }
})

test('the Watchlist: shown, added to and taken from, with what is not here yet marked as such', async () => {
  const { sync, plex, id, page, done } = await house()
  try {
    const list = await sync.shelf('silas', 'watchlist', page)
    assert.deepEqual(list.tiles.map(tile => tile.type), ['item', 'wish'])
    assert.ok(list.tiles[1]!.type === 'wish' && list.tiles[1]!.name === 'Not Out Yet' && list.tiles[1]!.picture)
    const ref = { libraryId: 'movies', id: await id('movies', 'kind.film.mp4') }
    assert.equal((await sync.marks('silas', [ref]))[0]!.listed, false)
    await sync.setListed('silas', watch(11), true)
    assert.ok(plex.state.calls.includes('PUT discover.provider.plex.tv/actions/addToWatchlist'))
    assert.equal((await sync.marks('silas', [ref]))[0]!.listed, true)
    assert.equal((await sync.shelf('silas', 'watchlist', page)).total, 3)
    await sync.setListed('silas', watch(99), false)
    assert.deepEqual(plex.state.wishes.map(row => row.watch), [watch(11), watch(12)])
    // A title nobody was shown, and one that is only in a mature library.
    for (const other of [watch(500), watch(13), 'x']) await assert.rejects(sync.setListed('silas', other, true), /Media unavailable/)
    plex.state.outside = false
    await assert.rejects(sync.setListed('silas', watch(11), false))
    assert.equal((await sync.marks('silas', [ref]))[0]!.listed, true, 'still on the list while Plex did not take the change')
    assert.equal((await sync.status('silas')).trouble, undefined, 'the house server is fine')
  } finally { await done() }
})

test('a Watchlist read under way while it changes never brings the old one back', async () => {
  const { sync, plex, clock, page, done } = await house()
  try {
    await sync.shelf('silas', 'watchlist', page)
    // The next read starts, and Plex answers it with the list as it is before the change, only slowly.
    clock.now += 10 * 60_000
    const late = plex.hold('/library/sections/watchlist/all')
    await sync.setListed('silas', watch(11), true)
    late.release()
    await new Promise(resolve => setTimeout(resolve, 20))
    const names = async () => (await sync.shelf('silas', 'watchlist', page)).tiles.map(tile => tile.type === 'item' ? tile.title : tile.name)
    assert.deepEqual(await names(), ['Kind Film', 'The Robot', 'Not Out Yet'])
    clock.now += 10 * 60_000
    await names(); await new Promise(resolve => setTimeout(resolve, 20))
    assert.deepEqual(await names(), ['Kind Film', 'The Robot', 'Not Out Yet'], 'and Plex\'s own list says the same')
  } finally { await done() }
})

test('only the person who linked it, and never a mature library', async () => {
  const { sync, plex, catalog, page, done } = await house()
  try {
    assert.deepEqual(await sync.status('kid'), { linked: false, ready: false, shelves: [] })
    const velvet = { libraryId: 'movies-sensual', id: (await catalog.browse('silas', 'movies-sensual')).items[0]!.id }
    for (const call of [() => sync.marks('kid', []), () => sync.shelf('kid', 'watchlist', page), () => sync.place('kid', velvet), () => sync.setListed('kid', watch(11), true), () => sync.marks('nobody', [])]) await assert.rejects(call, /Media unavailable/)
    assert.equal(await sync.place('silas', velvet), null)
    assert.equal(await sync.report('silas', velvet, 3000, 7200, 'playing'), null)
    assert.deepEqual(plex.state.reports, [])
  } finally { await done() }
})

test('Plex away or signed out is said, and what was known stays', async () => {
  const { sync, plex, id, clock, page, done } = await house()
  try {
    plex.state.up = false
    assert.deepEqual(await sync.status('silas'), { linked: true, ready: false, trouble: 'away', shelves: [] })
    await assert.rejects(sync.shelf('silas', 'genres', page), /not answering/)
    plex.state.up = true; clock.now += 3 * 60_000
    assert.equal((await sync.status('silas')).ready, true)
    plex.state.signedIn = false; clock.now += 40 * 60_000
    const ref = { libraryId: 'movies', id: await id('movies', 'kind.film.mp4') }
    assert.ok((await sync.marks('silas', [ref]))[0])
    assert.equal((await sync.status('silas')).trouble, 'sign-in')
  } finally { await done() }
})

test('the setup links with a code, keeps the sign-in beside the configuration, and changes nothing when it fails', async () => {
  const media = await mkdtemp(join(tmpdir(), 'holodeck-plex-setup-')), said: string[] = [], file = join(media, 'plex.json')
  const plex = plexStandIn({ films, wishes: [{ watch: watch(1), title: 'One' }] })
  const run = (argv: string[] = []) => setup(parsePlex(['--media', media, ...argv]), { request: plex.request as typeof fetch, wait: async () => {}, say: (line: string) => { said.push(line) } })
  const roots = [{ id: 'movies', root: '\\\\plex.house.test\\pc\\movies', enabled: true, kinds: ['video'], allowedUserIds: [1, 9] }, { id: 'personal-vids', root: '\\\\plex.house.test\\personal\\vids', enabled: true, kinds: ['video'], allowedUserIds: [1] }]
  try {
    await assert.rejects(run(), /No media-config/)
    await writeFile(join(media, 'media-config.json'), JSON.stringify({ schemaVersion: 1, roots }))
    plex.state.linked = false
    await assert.rejects(run(), /code ran out/)
    await assert.rejects(stat(file))
    plex.state.linked = true
    await run()
    assert.ok(said.some(line => line.includes('https://plex.tv/link') && line.endsWith('AB12')))
    assert.ok(said.some(line => line.includes('at ' + HOUSE + ' has: Films, Shows')))
    assert.ok(said.some(line => line.includes('Watchlist has 1 title')))
    assert.equal(said.some(line => line.includes(TOKENS.account) || line.includes(TOKENS.server)), false)
    const saved = JSON.parse(await readFile(file, 'utf8'))
    assert.deepEqual(saved.accounts, [{ user: 1, ...TOKENS }])
    assert.deepEqual(await plexSetting(join(media, 'media-config.json')), saved)
    await run(['--user', '9'])
    const both = JSON.parse(await readFile(file, 'utf8'))
    assert.deepEqual(both.accounts.map((row: { user: number }) => row.user), [1, 9])
    assert.equal(both.client, saved.client, 'one device in Plex, not a new one each time')
    await run(['--off', '--user', '9'])
    assert.deepEqual(JSON.parse(await readFile(file, 'utf8')).accounts.map((row: { user: number }) => row.user), [1])
    await run(['--off'])
    await assert.rejects(stat(file))
    for (const broken of ['{', '{"url":"http://a.test","client":"holodeck-x","accounts":[{"user":1,"account":"short","server":"short"}]}']) { await writeFile(file, broken); assert.equal(await plexSetting(join(media, 'media-config.json')), undefined) }
  } finally { await rm(media, { recursive: true, force: true }) }
  assert.deepEqual(shareHosts({ roots: [...roots, { root: 'D:\\x' }] }), ['plex.house.test'])
  assert.throws(() => plexOwner({ roots: [roots[0]] }), /Several people/)
  assert.equal(plexOwner({ roots }), 1)
  assert.throws(() => plexOwner({ roots }, 5), /no movie/)
  const direct = 'a'.repeat(32)
  assert.deepEqual(serverAddresses(['100.0.0.1'], [{ uri: 'https://192-168-1-2.' + direct + '.plex.direct:32400', local: true }, { uri: 'https://relay.test', relay: true }]),
    ['http://100.0.0.1:32400', 'https://100-0-0-1.' + direct + '.plex.direct:32400', 'https://192-168-1-2.' + direct + '.plex.direct:32400'])
  assert.ok(MACHINE)
})
