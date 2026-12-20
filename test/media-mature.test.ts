import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog, matureLibrary } from '../packages/media-catalog/index.ts'
import { kindRobotsAdapter } from '../packages/kr-adapter/index.ts'
import { buildConfig, parseArgs, previousFolders } from '../tools/media-provision.mjs'

// Accounts: 1 owner (Kind Robots shows mature), 2 adult granted the library
// whose Kind Robots account does not show mature, 9 child (never granted).
async function fixture(showsMature?: (bearer: string) => Promise<boolean>) {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-mature-'))
  const dirs = { music: join(scratch, 'music'), stories: join(scratch, 'stories'), art: join(scratch, 'art'), named: join(scratch, 'named'), plain: join(scratch, 'plain') }
  for (const dir of Object.values(dirs)) { await mkdir(dir); await writeFile(join(dir, 'a.mp3'), Buffer.concat([Buffer.from('ID3'), Buffer.alloc(32)])) }
  let now = 1_000_000
  const asked: string[] = []
  const identity = {
    async identify(bearer: string) { return /^[129]$/.test(bearer) ? { id: Number(bearer), admin: bearer === '1' } : null },
    async authorize() { return false },
    ...(showsMature ? { showsMature: async (bearer: string) => { asked.push(bearer); return showsMature(bearer) } } : {}),
  }
  const library = (id: string, root: string, allowedUserIds: number[], extra = {}) =>
    ({ id, label: id, root, enabled: true, allowedUserIds, classification: 'reviewed-general' as const, kinds: ['audio' as const], ...extra })
  const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 7), now: () => now, roots: [
    library('music', dirs.music, [1, 2, 9]),
    library('stories', dirs.stories, [1, 2], { mature: true }),
    library('literotica', dirs.art, [1, 2]),
    library('personal-vids', dirs.named, [1], { mature: false }),
    library('folder-plain', dirs.plain, [1]),
  ] })
  return { scratch, catalog, asked, advance: (ms: number) => { now += ms } }
}
const ids = async (catalog: PrivateMediaCatalog, bearer: string) => (await catalog.libraryView(bearer)).libraries.map(row => row.id)

test('a library is mature by its flag, or by a known id from an older config', () => {
  assert.equal(matureLibrary({ id: 'anything', mature: true }), true)
  assert.equal(matureLibrary({ id: 'literotica', mature: false }), false, 'an explicit flag wins')
  for (const id of ['literotica', 'personal-hentai', 'personal-graphic-novels', 'movies-sensual', 'movies-animation-mature', 'movies-cinemax', 'movies-b-movie'])
    assert.equal(matureLibrary({ id }), true, id)
  for (const id of ['movies', 'tv', 'music', 'pictures', 'artwork', 'models', 'folder-exports', 'movies-classic', 'personal'])
    assert.equal(matureLibrary({ id }), false, id)
})

test('mature libraries are served only to a granted account that Kind Robots shows mature content', async () => {
  const f = await fixture(async bearer => bearer === '1')
  try {
    const owner = await f.catalog.libraryView('1')
    assert.deepEqual(owner.libraries.map(row => [row.id, row.mature === true]),
      [['music', false], ['stories', true], ['literotica', true], ['personal-vids', false], ['folder-plain', false]])
    assert.equal((await f.catalog.browse('1', 'stories', { kind: 'audio' })).total, 1)
    // Granted by the operator, but Kind Robots says no: not listed, not readable by id.
    assert.deepEqual(await ids(f.catalog, '2'), ['music'])
    await assert.rejects(f.catalog.browse('2', 'stories', {}), /Media unavailable/)
    await assert.rejects(f.catalog.browse('2', 'literotica', {}), /Media unavailable/)
    await assert.rejects(f.catalog.folders('2', 'stories', 0, 10, undefined, 'root'), /Media unavailable/)
    assert.equal((await f.catalog.browse('2', 'music', { kind: 'audio' })).total, 1, 'everything else is unchanged')
    // Never granted: Kind Robots is not even asked.
    f.asked.length = 0
    assert.deepEqual(await ids(f.catalog, '9'), ['music'])
    await assert.rejects(f.catalog.browse('9', 'stories', {}), /Media unavailable/)
    assert.deepEqual(f.asked, [])
  } finally { await rm(f.scratch, { recursive: true, force: true }) }
})

test('no answer, an error or an adapter that cannot ask all hide mature libraries', async () => {
  for (const showsMature of [undefined, async () => { throw Error('Kind Robots is down') }, async () => 'yes' as unknown as boolean]) {
    const f = await fixture(showsMature)
    try {
      assert.deepEqual(await ids(f.catalog, '1'), ['music', 'personal-vids', 'folder-plain'])
      await assert.rejects(f.catalog.browse('1', 'stories', {}), /Media unavailable/)
    } finally { await rm(f.scratch, { recursive: true, force: true }) }
  }
})

test("Kind Robots' answer is reused for a minute, then asked again", async () => {
  let allowed = true
  const f = await fixture(async () => allowed)
  try {
    assert.equal((await ids(f.catalog, '1')).includes('stories'), true)
    await f.catalog.browse('1', 'stories', {})
    assert.equal(f.asked.length, 1, 'one question serves the following requests')
    allowed = false
    f.advance(59_000)
    assert.equal((await ids(f.catalog, '1')).includes('stories'), true)
    f.advance(2_000)
    assert.equal((await ids(f.catalog, '1')).includes('stories'), false, 'turning mature off in Kind Robots takes effect within a minute')
    await assert.rejects(f.catalog.browse('1', 'stories', {}), /Media unavailable/)
    assert.equal(f.asked.length, 2)
  } finally { await rm(f.scratch, { recursive: true, force: true }) }
})

test('the mature flag must be a boolean', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-mature-flag-'))
  try {
    const identity = { async identify() { return null }, async authorize() { return false } }
    await assert.rejects(PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 7), roots: [
      { id: 'music', label: 'Music', root: scratch, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['audio'], mature: 'yes' as unknown as boolean },
    ] }), /Invalid private media library/)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('the Kind Robots adapter reads its mature decision from which sisters it lists', async () => {
  const look = { body: 'default', skin: '#b08560', hair: '#1d1a24', outfit: '#6b3fa0', gloves: '#2f8f8c' }
  const sister = (slug: string, name: string) => ({ slug, name, editable: false, version: 1, revision: 0, appearance: look })
  const seen: string[] = []
  const reply = (list: unknown, status = 200) => (async (url: URL) => {
    seen.push(url.pathname)
    return new Response(JSON.stringify({ success: true, data: list }), { status, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
  const both = kindRobotsAdapter('https://kindrobots.test', reply([sister('serendipity', 'Serendipity'), sister('sabrina', 'Sabrina Casanova')]))
  const bearer = 'a.b.c'
  assert.deepEqual((await both.companionAvatars!(bearer)).map(row => row.slug), ['serendipity', 'sabrina'])
  assert.equal(await both.showsMature!(bearer), true)
  const one = kindRobotsAdapter('https://kindrobots.test', reply([sister('serendipity', 'Serendipity')]))
  assert.equal(await one.showsMature!(bearer), false)
  assert.equal(await kindRobotsAdapter('https://kindrobots.test', reply([], 403)).showsMature!(bearer), false)
  assert.equal(await kindRobotsAdapter('https://kindrobots.test', reply('nonsense')).showsMature!(bearer), false)
  assert.equal(await both.showsMature!('not-a-jwt'), false)
  assert.ok(seen.every(path => path === '/api/holodeck/companion-avatars'))
})

test('media-provision marks adult genres, mature audio, personal libraries and --mature-folder', async () => {
  const args = ['--out', '/srv/media', '--users', '7,8', '--share', '/x/pc', '--personal-share', '/p', '--only', 'movies,music', '--literotica-users', '7', '--personal-users', '7',
    '--folder', 'Exports=/srv/exports', '--private-folder', 'Sketches=/srv/sketches', '--mature-folder', 'Late night=/srv/late']
  const tree: Record<string, string[]> = { [join('/p', 'silas')]: ['Graphic Novels', 'video'], [join('/p')]: ['silas'], [join('/p', 'silas', 'video')]: ['vids'] }
  const { config } = await buildConfig(parseArgs(args), async () => true, {}, async (path: string) => tree[path] ?? [])
  const mature = Object.fromEntries(config.roots.map((root: { id: string; mature?: boolean }) => [root.id, root.mature === true]))
  assert.deepEqual(mature, { movies: false, 'movies-sensual': true, 'movies-animation-mature': true, 'movies-cinemax': true, 'movies-b-movie': true, music: false,
    literotica: true, 'personal-graphic-novels': true, 'personal-vids': true, 'folder-exports': false, 'folder-sketches': false, 'folder-late': true })
  const late = config.roots.find((root: { id: string }) => root.id === 'folder-late')
  assert.deepEqual([late.label, late.allowedUserIds], ['Private · Late night', ['7']], 'a mature folder is a private folder')
  assert.ok(config.roots.every((root: { id: string; mature?: boolean }) => matureLibrary(root) === (root.mature === true)), 'every mature library carries the flag')
  assert.deepEqual(previousFolders(config).map((row: { id: string; mature?: boolean }) => [row.id, row.mature === true]),
    [['folder-exports', false], ['folder-sketches', false], ['folder-late', true]], 'a rerun keeps the mark')
  assert.throws(() => parseArgs(['--out', '/srv/media', '--users', '1', '--mature-folder', '/srv/x']), /--personal-users/)
})

test('the mature choice is off by default, kept per account, and only narrows the list', async () => {
  const { MatureChoice, listedLibraries, RecentMedia } = await import('../apps/client/src/mediaLibrary.ts')
  const memory = new Map<string, string>()
  const store = { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => { memory.set(key, value) }, removeItem: (key: string) => { memory.delete(key) } }
  const mine = new MatureChoice(store, '1'), theirs = new MatureChoice(store, '2')
  assert.equal(mine.get(), false)
  mine.set(true)
  assert.equal(new MatureChoice(store, '1').get(), true)
  assert.equal(theirs.get(), false, "one person's choice never carries to the next account on a shared headset")
  mine.set(false)
  assert.equal(memory.size, 0)
  assert.equal(new MatureChoice(undefined, '1').get(), false)
  const blocked = { getItem() { throw Error('blocked') }, setItem() { throw Error('blocked') }, removeItem() { throw Error('blocked') } }
  assert.equal(new MatureChoice(blocked, '1').get(), false)
  new MatureChoice(blocked, '1').set(true)
  const granted = [{ id: 'music' }, { id: 'literotica', mature: true }, { id: 'tv', mature: false }]
  assert.deepEqual(listedLibraries(granted, false).map(row => row.id), ['music', 'tv'])
  assert.deepEqual(listedLibraries(granted, true).map(row => row.id), ['music', 'literotica', 'tv'])
  assert.deepEqual(listedLibraries([{ id: 'music' }], true).map(row => row.id), ['music'], 'the choice cannot add a library the service did not list')

  const recent = new RecentMedia(store, '1')
  const item = (n: number) => String(n).repeat(64)
  recent.touch({ libraryId: 'video', itemId: item(1), kind: 'video', name: 'one.mp4' }, 1)
  recent.touch({ libraryId: 'video', itemId: item(2), kind: 'video', name: 'two.mp4', seconds: 300, duration: 900 }, 2)
  recent.touch({ libraryId: 'music', itemId: item(2), kind: 'audio', name: 'two.mp3' }, 3)
  assert.equal(recent.remove('video', item(2)), true)
  assert.deepEqual(recent.list().map(row => row.name), ['two.mp3', 'one.mp4'], 'only that item leaves; the same id in another library stays')
  assert.equal(recent.get('video', item(2)), undefined, 'its resume point goes with it')
  assert.equal(recent.remove('video', item(2)), false)
  assert.equal(new RecentMedia(store, '2').remove('video', item(1)), false, "another account's list is untouched")
  assert.equal(recent.list().length, 2)
})

test('the right end of a tablet library row is its remove zone', async () => {
  const { tabletActionAt, isLibraryTabletAction, LIBRARY_REMOVE } = await import('../apps/client/src/toolkitState.ts')
  assert.equal(tabletActionAt('library', 300, 260), 'lib-row-0')
  assert.equal(tabletActionAt('library', LIBRARY_REMOVE.x - 1, 260), 'lib-row-0')
  assert.equal(tabletActionAt('library', LIBRARY_REMOVE.x, 260), 'lib-remove-0')
  assert.equal(tabletActionAt('library', 735, 430), 'lib-remove-4')
  assert.equal(tabletActionAt('library', 736, 430), null)
  assert.equal(tabletActionAt('library', 700, 284), null, 'gap between rows')
  assert.equal(isLibraryTabletAction('lib-remove-3'), true)
  assert.equal(isLibraryTabletAction('lib-remove-5'), false)
})
