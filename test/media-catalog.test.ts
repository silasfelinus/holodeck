import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, symlink, link, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog, defaultMediaLibraries } from '../packages/media-catalog/index.ts'
import { MediaSnapshotCache } from '../packages/media-catalog/snapshot.ts'

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-media-'))
  const pc = join(root, 'pc')
  const music = join(pc, 'music')
  const personal = join(root, 'personal')
  const art = join(pc, 'art')
  for (const dir of [pc, music, personal, art, join(pc, '.secrets')]) await mkdir(dir)
  await Promise.all([
    writeFile(join(music, 'track.mp3'), 'audio fixture'),
    writeFile(join(art, '01.png'), 'image fixture'),
    writeFile(join(art, '02.webp'), 'image fixture'),
    writeFile(join(art, 'script.svg'), '<svg/>'),
    writeFile(join(pc, 'movie.mp4'), 'video fixture'),
    writeFile(join(personal, 'private.jpg'), 'private fixture'),
    writeFile(join(pc, '.secrets', 'hidden.png'), 'hidden fixture'),
  ])
  await symlink(personal, join(pc, 'escape'), 'junction')
  await link(join(personal, 'private.jpg'), join(art, 'alias.jpg'))
  const live = new Set([1, 2, 3])
  const identity = {
    async identify(bearer: string) {
      const id = Number(bearer)
      return live.has(id) ? { id, admin: id === 1 } : null
    },
    async authorize() { return false },
  }
  const options = { identity, idKey: Buffer.alloc(32, 21), roots: [
    { id: 'pc', label: 'PC', root: pc, enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general' as const, kinds: ['image', 'video', 'audio'] as ('image'|'video'|'audio')[] },
    { id: 'music', label: 'Music', root: music, enabled: true, allowedUserIds: [1],
      classification: 'reviewed-general' as const, kinds: ['audio'] as const },
    { id: 'personal', label: 'Personal', root: personal, enabled: true, allowedUserIds: [1],
      classification: 'restricted' as const, kinds: ['image'] as const },
  ].map(row => ({ ...row, kinds: [...row.kinds] })) }
  return { root, pc, options, live }
}
test('media defaults are exact and disabled until separately provisioned', () => {
  assert.deepEqual(defaultMediaLibraries.map(r => r.alexandriaRoot), [
    '/mnt/user/pc/music', '/mnt/user/pc', '/mnt/user/personal',
  ])
})
test('private catalog isolates nested roots, skips links and active formats, paginates without paths', async () => {
  const f = await fixture()
  try {
    const catalog = await PrivateMediaCatalog.create(f.options)
    assert.deepEqual((await catalog.libraries('1')).map(x => x.id), ['pc', 'music'])
    assert.deepEqual((await catalog.libraries('2')).map(x => x.id), ['pc'])
    assert.deepEqual(await catalog.libraries('3'), [])
    await assert.rejects(catalog.browse('2', 'music'), /Media unavailable/)
    await assert.rejects(catalog.browse('1', 'personal'), /Media unavailable/)
    const page = await catalog.browse('2', 'pc', { limit: 1 })
    assert.equal(page.total, 3)
    assert.equal(page.nextOffset, 1)
    assert.equal(page.items[0].name, '01.png')
    assert.match(page.items[0].id, /^[0-9a-f]{64}$/)
    assert.equal(JSON.stringify(page).includes(f.root), false)
    const images = await catalog.browse('2', 'pc', { kind: 'image' })
    assert.deepEqual(images.items.map(x => x.name), ['01.png', '02.webp'])
    const folders = await catalog.folders('2', 'pc')
    const art = folders.folders.find(x => x.name === 'art')!
    assert.ok(art)
    assert.equal((await catalog.browse('2', 'pc', { folderId: art.id })).total, 2)
    assert.equal((await catalog.browse('1', 'music')).items[0].name, 'track.mp3')
    const restarted = await PrivateMediaCatalog.create(f.options)
    assert.deepEqual(await restarted.browse('2', 'pc', { limit: 1 }), page)
    await assert.rejects(catalog.browse('2', 'pc', { folderId: '../personal' }), /Media unavailable/)
    f.live.delete(2)
    await assert.rejects(catalog.browse('2', 'pc'), /Media unavailable/)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})
test('catalog refuses duplicate roots and fails closed at the scan budget', async () => {
  const f = await fixture()
  try {
    await assert.rejects(PrivateMediaCatalog.create({ ...f.options, roots: [
      ...f.options.roots, { ...f.options.roots[0], id: 'duplicate' },
    ] }), /duplicate media root/)
    const catalog = await PrivateMediaCatalog.create({ ...f.options, maxEntries: 1 })
    await assert.rejects(catalog.browse('1', 'pc'), /indexing limit/)
    await assert.rejects(catalog.browse('1', 'pc'), /indexing limit/)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})


test('revisioned snapshots support recursive foldersets, search and refresh conflicts', async () => {
  const f = await fixture()
  let now = 1000
  try {
    await mkdir(join(f.pc, 'art', 'new-wing'))
    await writeFile(join(f.pc, 'art', 'new-wing', 'Sunset.PNG'), 'image')
    const catalog = await PrivateMediaCatalog.create({ ...f.options, snapshotMs: 1000, now: () => now })
    const [first, folders] = await Promise.all([
      catalog.browse('2', 'pc', { kind: 'image', limit: 1 }),
      catalog.folders('2', 'pc'),
    ])
    assert.equal(first.revision, folders.revision)
    const art = folders.folders.find(f => f.name === 'art')!
    const wing = folders.folders.find(f => f.name === 'new-wing')!
    assert.equal(wing.parentId, art.id)
    assert.equal((await catalog.browse('2', 'pc', { folderId: art.id, kind: 'image' })).total, 2)
    const recursive = await catalog.browse('2', 'pc', { folderId: art.id, recursive: true, kind: 'image' })
    assert.equal(recursive.total, 3)
    assert.deepEqual((await catalog.browse('2', 'pc', { folderId: art.id, recursive: true,
      query: 'SUNSET', kind: 'image' })).items.map(x => x.name), ['Sunset.PNG'])
    await writeFile(join(f.pc, 'art', '03.png'), 'new')
    await catalog.browse('1', 'music')
    const next = await catalog.browse('2', 'pc', { kind: 'image', offset: 1, revision: first.revision })
    assert.equal(next.total, 3)
    now += 1001
    await assert.rejects(catalog.browse('2', 'pc', { kind: 'image', offset: 1, revision: first.revision }),
      /Media index changed/)
    const changed = await catalog.browse('2', 'pc', { kind: 'image' })
    assert.equal(changed.total, 4)
    assert.notEqual(changed.revision, first.revision)
    assert.equal(JSON.stringify(folders).includes(f.root), false)
    f.live.delete(2)
    await assert.rejects(catalog.folders('2', 'pc'), /Media unavailable/)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('cache coalesces refreshes, evicts least recently used roots and rejects failed refreshes', async () => {
  let now = 0
  const cache = new MediaSnapshotCache<{ visited: number; value: string }>({
    ttlMs: 1000, maxEntries: 5, now: () => now,
  })
  let builds = 0
  const build = async (value: string) => { builds++; return { visited: 2, value } }
  const [a, b] = await Promise.all([cache.get('a', () => build('one')), cache.get('a', () => build('two'))])
  assert.equal(a, b); assert.equal(builds, 1)
  await cache.get('b', () => build('b'))
  await cache.get('a', () => build('unused'))
  await cache.get('c', () => build('c'))
  await cache.get('b', () => build('b refreshed'))
  assert.equal(builds, 4)
  now += 1001
  await assert.rejects(cache.get('b', async () => { throw Error('unavailable') }), /unavailable/)
  assert.equal((await cache.get('b', () => build('retry'))).value, 'retry')
  cache.invalidate('b')
  assert.equal((await cache.get('b', () => build('after invalidation'))).value, 'after invalidation')
})


test('authenticated library view and parent folder pages never expose private roots', async () => {
  const f = await fixture()
  try {
    const catalog = await PrivateMediaCatalog.create(f.options)
    const view = await catalog.libraryView('2')
    assert.equal(view.actorId, 2)
    assert.deepEqual(view.libraries.map(row => row.id), ['pc'])
    const rootPage = await catalog.folders('2', 'pc', 0, 1, undefined, 'root')
    assert.equal(rootPage.folders.length, 1)
    const children = await catalog.folders('2', 'pc', 0, 100, rootPage.revision, rootPage.folders[0]!.id)
    assert.deepEqual(children.folders.map(row => row.name), ['art'])
    await assert.rejects(catalog.folders('2', 'pc', 0, 100, undefined, 'bad'), /Media unavailable/)
    assert.equal(JSON.stringify(children).includes(f.root), false)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})


test('authorized catalog exposes actual MP3 tags and searches artist, album and title without changing opaque IDs', async () => {
  const f = await fixture()
  try {
    const path = join(f.pc, 'music', 'track.mp3')
    const tag = Buffer.alloc(128)
    tag.write('TAG', 0); tag.write('Moon Garden', 3); tag.write('Silver Robots', 33); tag.write('Night Shift', 63)
    await writeFile(path, Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), tag]))
    const catalog = await PrivateMediaCatalog.create(f.options)
    const result = await catalog.browse('1', 'music', { kind: 'audio', query: 'silver robots' })
    assert.equal(result.total, 1)
    assert.deepEqual(result.items[0].metadata, { title: 'Moon Garden', artist: 'Silver Robots', album: 'Night Shift' })
    for (const query of ['night shift', 'MOON GARDEN', 'track.mp3']) {
      assert.equal((await catalog.browse('1', 'music', { query })).items[0].id, result.items[0].id)
    }
    await assert.rejects(catalog.browse('2', 'music', { query: 'silver robots' }), /Media unavailable/)
    f.live.delete(1)
    await assert.rejects(catalog.browse('1', 'music', { query: 'silver robots' }), /Media unavailable/)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})


test('FLAC comment tags share the authorized music search and stable item contract', async () => {
  const f = await fixture()
  try {
    const entries = ['TITLE=Sea Glass', 'ARTIST=Kind Choir', 'ALBUM=Night Swim']
    const u32 = (value: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(value); return b }
    const comments = Buffer.concat([u32(0), u32(entries.length), ...entries.flatMap(value => {
      const text = Buffer.from(value); return [u32(text.length), text]
    })])
    const block = (type: number, data: Buffer) => {
      const h = Buffer.alloc(4); h[0] = type; h.writeUIntBE(data.length, 1, 3)
      return Buffer.concat([h, data])
    }
    await writeFile(join(f.pc, 'music', '02.flac'), Buffer.concat([
      Buffer.from('fLaC'), block(0, Buffer.alloc(34)), block(0x84, comments),
    ]))
    const catalog = await PrivateMediaCatalog.create(f.options)
    const result = await catalog.browse('1', 'music', { kind: 'audio', query: 'kind choir' })
    assert.equal(result.total, 1)
    assert.deepEqual(result.items[0].metadata, { title: 'Sea Glass', artist: 'Kind Choir', album: 'Night Swim' })
    assert.equal((await catalog.browse('1', 'music', { query: 'night swim' })).items[0].id, result.items[0].id)
    await assert.rejects(catalog.browse('2', 'music', { query: 'kind choir' }), /Media unavailable/)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})


test('revisioned music groups separate same-name albums by artist, omit missing tags and deny unauthorized access', async () => {
  const f = await fixture()
  try {
    for (const [file, artist] of [['a.mp3', 'Choir A'], ['b.mp3', 'Choir B'], ['c.mp3', 'Choir A']]) {
      const tag = Buffer.alloc(128)
      tag.write('TAG'); tag.write(file, 3); tag.write(artist, 33); tag.write('Night', 63)
      await writeFile(join(f.pc, 'music', file), Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), tag]))
    }
    const catalog = await PrivateMediaCatalog.create(f.options)
    const first = await catalog.musicGroups('1', 'music', 'album', 0, 1)
    assert.equal(first.total, 2); assert.equal(first.nextOffset, 1)
    const second = await catalog.musicGroups('1', 'music', 'album', 1, 1, first.revision)
    assert.notEqual(first.groups[0].id, second.groups[0].id)
    const artists = await catalog.musicGroups('1', 'music', 'artist')
    assert.deepEqual(artists.groups.map(group => [group.name, group.count]), [['Choir A', 2], ['Choir B', 1]])
    const album = first.groups[0]
    const tracks = await catalog.browse('1', 'music', { kind: 'audio', groupBy: 'album', groupId: album.id, revision: first.revision })
    assert.equal(tracks.total, album.count)
    await assert.rejects(catalog.browse('1', 'music', { kind: 'audio', groupBy: 'artist', groupId: album.id, revision: first.revision }), /Media unavailable/)
    await assert.rejects(catalog.musicGroups('2', 'music', 'album'), /Media unavailable/)
    await assert.rejects(catalog.musicGroups('1', 'music', 'album', 0, 1, 'a'.repeat(64)))
    f.live.delete(1)
    await assert.rejects(catalog.musicGroups('1', 'music', 'album'), /Media unavailable/)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})


test('Ogg Opus tags use the same private catalog artist and album search', async () => {
  const f = await fixture()
  try {
    const u32 = (value: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(value); return b }
    const tags = ['TITLE=Neon Rain', 'ARTIST=Kind Choir', 'ALBUM=Night Swim'].map(value => Buffer.from(value))
    const head = Buffer.alloc(19); head.write('OpusHead'); head[8] = 1; head[9] = 2
    const packet = Buffer.concat([Buffer.from('OpusTags'), u32(0), u32(tags.length),
      ...tags.flatMap(tag => [u32(tag.length), tag])])
    const page = (sequence: number, flags: number, payload: Buffer) => {
      const header = Buffer.alloc(27); header.write('OggS'); header[5] = flags
      header.writeUInt32LE(17, 14); header.writeUInt32LE(sequence, 18); header[26] = 1
      return Buffer.concat([header, Buffer.from([payload.length]), payload])
    }
    await writeFile(join(f.pc, 'music', '03.opus'), Buffer.concat([page(0, 2, head), page(1, 0, packet)]))
    const catalog = await PrivateMediaCatalog.create(f.options)
    const result = await catalog.browse('1', 'music', { query: 'kind choir' })
    assert.equal(result.total, 1)
    assert.deepEqual(result.items[0].metadata, { title: 'Neon Rain', artist: 'Kind Choir', album: 'Night Swim' })
    assert.equal((await catalog.browse('1', 'music', { query: 'night swim' })).items[0].id, result.items[0].id)
    await assert.rejects(catalog.browse('2', 'music', { query: 'kind choir' }), /Media unavailable/)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('M4A tags use the private catalog artist and album search', async () => {
  const f = await fixture()
  try {
    const box = (type: string, ...parts: Buffer[]) => {
      const body = Buffer.concat(parts), header = Buffer.alloc(8)
      header.writeUInt32BE(body.length + 8); header.write(type, 4, 4, 'latin1')
      return Buffer.concat([header, body])
    }
    const tag = (key: string, value: string) => {
      const flags = Buffer.alloc(8); flags.writeUInt32BE(1)
      return box(key, box('data', flags, Buffer.from(value)))
    }
    await writeFile(join(f.pc, 'music', '04.m4a'), Buffer.concat([
      box('ftyp', Buffer.from('M4A '), Buffer.alloc(4)),
      box('moov', box('udta', box('meta', Buffer.alloc(4), box('ilst',
        tag('©nam', 'Sea Glass'), tag('©ART', 'Kind Choir'), tag('©alb', 'Night Swim'))))),
    ]))
    const catalog = await PrivateMediaCatalog.create(f.options)
    const result = await catalog.browse('1', 'music', { query: 'kind choir' })
    assert.equal(result.total, 1)
    assert.deepEqual(result.items[0].metadata, { title: 'Sea Glass', artist: 'Kind Choir', album: 'Night Swim' })
    assert.equal((await catalog.browse('1', 'music', { query: 'night swim' })).items[0].id, result.items[0].id)
    await assert.rejects(catalog.browse('2', 'music', { query: 'kind choir' }), /Media unavailable/)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})


test('folder lookup preserves stable pages, filtering, revision and access after refresh', async () => {
  const f = await fixture()
  let now = 1000
  try {
    for (let i = 0; i < 120; i++) await writeFile(join(f.pc, 'art', 'photo-' + String(i).padStart(3, '0') + '.png'), 'fixture')
    await mkdir(join(f.pc, 'art', 'child'))
    await writeFile(join(f.pc, 'art', 'child', 'nested.png'), 'fixture')
    const catalog = await PrivateMediaCatalog.create({ ...f.options, snapshotMs: 1000, now: () => now })
    const folders = await catalog.folders('2', 'pc')
    const art = folders.folders.find(x => x.name === 'art')!
    const first = await catalog.browse('2', 'pc', { folderId: art.id, limit: 100 })
    const second = await catalog.browse('2', 'pc', { folderId: art.id, limit: 100, offset: first.nextOffset!, revision: first.revision })
    assert.equal(first.total, 122)
    assert.equal(second.items.length, 22)
    assert.equal(new Set([...first.items, ...second.items].map(i => i.id)).size, 122)
    assert.equal((await catalog.folders('2', 'pc', 0, 100, first.revision, art.id)).folders[0]?.name, 'child')
    assert.equal((await catalog.browse('2', 'pc', { folderId: art.id, query: 'photo-119', kind: 'image' })).total, 1)
    assert.equal((await catalog.browse('2', 'pc', { folderId: art.id, recursive: true })).total, 123)
    await writeFile(join(f.pc, 'art', 'new.png'), 'fixture')
    now += 1001
    await assert.rejects(catalog.browse('2', 'pc', { folderId: art.id, revision: first.revision }), /Media index changed/)
    assert.equal((await catalog.browse('2', 'pc', { folderId: art.id })).total, 123)
    f.live.delete(2)
    await assert.rejects(catalog.browse('2', 'pc', { folderId: art.id }), /Media unavailable/)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})
test('an admin-only library lists and serves only to allowed Kind Robots admins', async () => {
  const f = await fixture()
  try {
    const vault = join(f.root, 'unreal-library'), pack = join(vault, 'Forest Pack')
    await mkdir(pack, { recursive: true })
    await writeFile(join(pack, 'SM_Fern.glb'), 'model fixture')
    const catalog = await PrivateMediaCatalog.create({ ...f.options, roots: [...f.options.roots,
      { id: 'unreal-vault', label: '3D assets · Unreal vault', root: vault, enabled: true, allowedUserIds: [1, 2],
        classification: 'reviewed-general' as const, kinds: ['model' as const], adminOnly: true }] })
    assert.deepEqual((await catalog.libraries('1')).filter(x => x.adminOnly).map(x => x.id), ['unreal-vault'], 'and says that it is private')
    assert.equal((await catalog.libraries('2')).some(x => x.id === 'unreal-vault'), false)
    await assert.rejects(catalog.browse('2', 'unreal-vault'), /Media unavailable/)
    const page = await catalog.browse('1', 'unreal-vault')
    assert.deepEqual(page.items.map(x => x.name), ['SM_Fern.glb'])
    await assert.rejects(PrivateMediaCatalog.create({ ...f.options, roots: [...f.options.roots,
      { id: 'unreal-vault', label: 'Unreal', root: vault, enabled: true, allowedUserIds: [1],
        classification: 'reviewed-general' as const, kinds: ['model' as const], adminOnly: 'yes' as unknown as boolean }] }), /Invalid private media library/)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})
test('HEIC photos are listed as images after a matching ISO brand header', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-heic-catalog-'))
  try {
    const photos = join(root, 'photos')
    await mkdir(photos)
    const heic = Buffer.concat([Buffer.from('0000001866747970', 'hex'), Buffer.from('heic'), Buffer.alloc(16)])
    await writeFile(join(photos, 'phone.heic'), heic)
    await writeFile(join(photos, 'note.heic'), '<svg/>')
    const catalog = await PrivateMediaCatalog.create({
      identity: { async identify(bearer) { return bearer === '1' ? { id: 1, admin: false } : null }, async authorize() { return false } },
      idKey: Buffer.alloc(32, 9),
      roots: [{ id: 'photos', label: 'Photos', root: photos, enabled: true, allowedUserIds: [1],
        classification: 'reviewed-general', kinds: ['image'] }],
    })
    const page = await catalog.browse('1', 'photos')
    assert.deepEqual(page.items.map(item => item.name).sort(), ['note.heic', 'phone.heic'])
    const phone = page.items.find(item => item.name === 'phone.heic')!
    const fake = page.items.find(item => item.name === 'note.heic')!
    const read = await catalog.readRange('1', 'photos', phone.id)
    assert.equal(read.mime, 'image/heic')
    await assert.rejects(catalog.readRange('1', 'photos', fake.id), /Media unavailable/)
  } finally { await rm(root, { recursive: true, force: true }) }
})
