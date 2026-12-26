import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { Gallery, assetKey, assetPicture } from '../packages/media-catalog/gallery.ts'
import type { GalleryFolder, GalleryItem, GalleryTile } from '../packages/media-catalog/gallery.ts'
import { libraryCategory, playsAs } from '../packages/media-catalog/category.ts'

const name = (tile: GalleryTile) => tile.type === 'folder' ? tile.name + '/' : tile.title ?? tile.item.name
const tree = (paths: string[], extra: (path: string) => Partial<GalleryItem> = () => ({})) => {
  const folders = new Map<string, GalleryFolder>([['', { id: 'root', name: 'Library', parentId: null }]])
  const folder = (path: string): string => {
    if (!folders.has(path)) { const at = path.lastIndexOf('/'); folders.set(path, { id: 'f:' + path, name: path.slice(at + 1), parentId: folder(at < 0 ? '' : path.slice(0, at)) }) }
    return folders.get(path)!.id
  }
  const kind = (path: string) => /\.(glb|fbx|obj)$/.test(path) ? 'model' : /\.(png|jpg)$/.test(path) ? 'image' : /\.mp3$/.test(path) ? 'audio' : 'video'
  const items = paths.map(path => { const at = path.lastIndexOf('/')
    return { id: 'i:' + path, kind: kind(path), name: path.slice(at + 1), folder: folder(at < 0 ? '' : path.slice(0, at)), bytes: 10, ...extra(path) } as GalleryItem })
  return { items, folders: [...folders.values()] }
}
const all = new Set(['image', 'video', 'audio', 'model'])

test('a 3D assets folder shows one tile per asset, with its picture, and never its image files', () => {
  const { items, folders } = tree(['Kits/chair.glb', 'Kits/chair.fbx', 'Kits/chair_LOD1.glb', 'Kits/chair_front.png', 'Kits/chair_normal.png', 'Kits/lamp.glb', 'Kits/contact-sheet.png',
    'Bench/model.glb', 'Bench/render.png', 'Bench/bench_diff_1k.jpg', 'Only pictures/a.png'])
  const gallery = new Gallery({ items, folders, posters: false, layout: 'files', kinds: ['model', 'image'] }, all)
  assert.equal(gallery.total, 3)
  assert.deepEqual(gallery.list('root').tiles.map(name), ['Kits/', 'Bench'])
  const kits = gallery.list('f:Kits').tiles
  assert.deepEqual(kits.map(name), ['chair.glb', 'lamp.glb'])
  assert.deepEqual(kits[0]!.art, { source: 'card', id: 'i:Kits/chair_front.png' })
  // The contact sheet is not a picture of the lamp, so the lamp is drawn from its own file.
  assert.equal(kits[1]!.art?.source, 'model')
  assert.deepEqual(gallery.list('root').tiles[1]!.art, { source: 'card', id: 'i:Bench/render.png' })
  assert.deepEqual(gallery.list('root').tiles[0]!.art, { source: 'card', id: 'i:Kits/chair_front.png' })
})

test('asset names and pictures', () => {
  assert.equal(assetKey('Oak Chair_LOD2.glb'), 'oak chair')
  const image = (file: string) => ({ id: file, kind: 'image', name: file, folder: 'f', bytes: 1 }) as GalleryItem
  assert.equal(assetPicture('fern', [image('fern_nor_gl_1k.png'), image('fern_rough.png')], true), undefined)
  assert.equal(assetPicture('fern', [image('fernery.png'), image('fern_preview.jpg')], false), 'fern_preview.jpg')
  assert.equal(assetPicture('fern', [image('holiday.png')], false), undefined)
  assert.equal(assetPicture('fern', [image('holiday.png')], true), 'holiday.png')
})

test('films stand on their own, shows stay folders, and a chain of single folders opens at its end', () => {
  const films = tree(['Action/Heat (1995)/heat.mkv', 'Action/The Rock (1996)/rock.mkv', 'Action/Ran (1985)/ran.mkv', 'Solo (2018)/solo.mkv'],
    path => ({ video: { title: { heat: 'Heat', rock: 'The Rock', ran: 'Ran', solo: 'Solo' }[/(\w+)\.mkv/.exec(path)![1] as 'heat'] } }))
  for (const folder of films.folders) if (/\(/.test(folder.name)) folder.poster = true
  const movies = new Gallery({ ...films, posters: true, layout: 'films', kinds: ['video'] }, all)
  const top = movies.list('root').tiles
  assert.deepEqual(top.map(name), ['Action/', 'solo.mkv'])
  assert.deepEqual(top[0], { type: 'folder', id: 'f:Action', name: 'Action', count: 3, art: { source: 'poster', of: 'folders', id: 'f:Action/Heat (1995)' } })
  assert.deepEqual(movies.list('f:Action').tiles.map(tile => tile.type === 'item' && tile.item.video?.title), ['Heat', 'Ran', 'The Rock'])
  const tv = tree(['Show/Season 1/Show S01E10.mkv', 'Show/Season 1/Show S01E02.mkv', 'Pilot/Season 1/Pilot S01E01.mkv', 'Long/Season 1/Long S01E01.mkv', 'Long/Season 2/Long S02E01.mkv'])
  const shows = new Gallery({ ...tv, posters: true, layout: 'series', kinds: ['video'] }, all)
  const listed = shows.list('root').tiles
  assert.deepEqual(listed.map(name), ['Long/', 'Pilot/', 'Show/'])
  assert.equal(listed[2]!.type === 'folder' && listed[2]!.id, 'f:Show/Season 1', 'one season opens straight to its episodes')
  assert.deepEqual(shows.list('f:Show/Season 1').tiles.map(name), ['Show S01E02.mkv', 'Show S01E10.mkv'])
})

test('a long shelf has a jump strip, and search finds folders and titles', () => {
  const { items, folders } = tree([...'ABCDEFG'].flatMap(letter => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => letter + 'x film ' + n + '/f.mkv')).concat('9 lives/f.mkv'), path => ({ video: { title: path.split('/')[0]! } }))
  const gallery = new Gallery({ items, folders, posters: false, layout: 'films', kinds: ['video'] }, all)
  const { letters } = gallery.list('root')
  assert.deepEqual(letters.slice(0, 3), [{ label: '#', at: 0 }, { label: 'A', at: 1 }, { label: 'B', at: 10 }])
  assert.deepEqual(gallery.search('cx FILM').tiles.map(tile => tile.type === 'item' && tile.item.video?.title), [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => 'Cx film ' + n))
  assert.deepEqual(gallery.search('nothing here').tiles, [])
})

test('every library opens under one category, and a mature one only under Mature', () => {
  const at = (id: string, label: string, kinds: string[], extra = {}) => libraryCategory({ id, label, kinds, ...extra })
  assert.equal(at('movies', 'Movies', ['video'], { layout: 'films' }), 'movies')
  assert.equal(at('tv', 'Television', ['video'], { layout: 'series' }), 'tv')
  assert.equal(at('models', '3D assets', ['model', 'image']), 'models')
  assert.equal(at('unreal-vault', 'Unreal vault', ['model']), 'models')
  assert.equal(at('music', 'Music', ['audio']), 'music')
  assert.equal(at('musicvideos', 'Music videos', ['video']), 'videos')
  assert.equal(at('pictures', 'Photos', ['image', 'video', 'model']), 'photos')
  assert.equal(at('folder-comics', 'Comics', ['image', 'video', 'audio', 'model', 'document']), 'comics')
  assert.equal(at('folder-scans', 'Scans', ['image', 'video', 'audio', 'model', 'document']), 'folders')
  assert.equal(at('movies-sensual', 'Movies · Sensual', ['video'], { layout: 'films' }), 'mature')
  assert.equal(at('personal-graphic-novels', 'Personal · Graphic novels', ['image'], { category: 'comics' }), 'mature')
  assert.equal(at('folder-x', 'X', ['video'], { category: 'tv' }), 'tv')
})

test('the catalog serves galleries in stretches, with covers, neighbours and the usual access checks', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-gallery-'))
  try {
    const files = ['Album/01 one.mp3', 'Album/02 two.mp3', 'Album/10 ten.mp3', 'Album/cover.jpg', 'Album/booklet page.jpg', 'Loose/track.mp3']
    for (const file of files) { await mkdir(dirname(join(root, file)), { recursive: true }); await writeFile(join(root, file), file.endsWith('.jpg') ? Buffer.from('ffd8ffe000ffd9', 'hex') : 'ID3 not really music') }
    const identity = { async identify(bearer: string) { return bearer === '1' ? { id: 1, admin: false } : null }, async authorize() { return false } }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 9), roots: [
      { id: 'music', label: 'Music', root, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['audio'] }] })
    const top = await catalog.gallery('1', 'music')
    assert.equal(top.library.category, 'music')
    assert.deepEqual(top.tiles.map(name), ['Album/', 'track.mp3'])
    const album = top.tiles[0]!
    assert.ok(album.type === 'folder' && album.count === 3 && album.art?.source === 'card')
    const cover = await catalog.readRange('1', 'music', (album.art as { id: string }).id)
    assert.equal(cover.mime, 'image/jpeg')
    // Covers are never listed as photos, and other pictures are not indexed at all.
    assert.equal((await catalog.browse('1', 'music')).total, 4)
    const page = await catalog.gallery('1', 'music', { folderId: album.id, offset: 1, limit: 1, revision: top.revision })
    assert.deepEqual([page.total, page.tiles.map(name), page.trail.map(step => step.name)], [3, ['02 two.mp3'], ['Music', 'Album']])
    const second = page.tiles[0]!
    assert.ok(second.type === 'item')
    const around = await catalog.neighbours('1', 'music', second.item.id)
    assert.equal(around.ids.length, 3); assert.equal(around.ids[1], second.item.id)
    // The music queue gets their names with them.
    assert.deepEqual(around.tracks, around.ids.map((id, at) => ({ id, name: ['01 one.mp3', '02 two.mp3', '10 ten.mp3'][at] })))
    // A track with a cover beside it shows that one; without any it asks for the one inside, and there is none.
    assert.equal(await catalog.pictureOf('1', 'music', second.item.id), (album.art as { id: string }).id)
    const loose = top.tiles[1]!
    assert.ok(loose.type === 'item')
    await assert.rejects(catalog.readRange('1', 'music', await catalog.pictureOf('1', 'music', loose.item.id)), /unavailable/i)
    assert.equal((await catalog.cover('1', 'music')).count, 4)
    await assert.rejects(catalog.gallery('2', 'music'), /unavailable/i)
    await assert.rejects(catalog.gallery('1', 'music', { folderId: 'f'.repeat(64) }), /unavailable/i)
    await assert.rejects(catalog.gallery('1', 'music', { revision: 'f'.repeat(64) }), /changed/i)
    assert.ok(!JSON.stringify(top).includes(root))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('choosing folders to play: only those with that kind in them, whole, each with a picture', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-picks-'))
  try {
    const jpg = Buffer.from('ffd8ffe000ffd9', 'hex'), mp4 = Buffer.from('000000186674797069736f6d0000000069736f6d69736f32', 'hex')
    for (const file of ['Trips/Rome/a.jpg', 'Trips/Rome/b.jpg', 'Trips/Oslo/c.jpg', 'Trips/Oslo/walk.mp4', 'One/only.jpg', 'Deep/Deeper/x.jpg', 'Deep/Deeper/y.jpg', 'Clips/z.mp4', 'loose.jpg']) {
      await mkdir(dirname(join(root, file)), { recursive: true }); await writeFile(join(root, file), file.endsWith('.jpg') ? jpg : mp4)
    }
    const identity = { async identify(bearer: string) { return bearer === '1' ? { id: 1, admin: false } : null }, async authorize() { return false } }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 9), roots: [
      { id: 'photos', label: 'Photos', root, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['image', 'video'] }] })
    const says = (page: Awaited<ReturnType<typeof catalog.gallery>>) => page.tiles.map(tile => tile.type === 'folder' ? [tile.name, tile.count, tile.inside, tile.art?.source] : ['not a folder'])
    const top = await catalog.gallery('1', 'photos', { show: ['image'], pick: 'folders' })
    // A folder with one picture is still a folder here, and one that only holds another stands for it.
    assert.deepEqual(says(top), [['Deep', 2, 0, 'card'], ['One', 1, 0, 'card'], ['Trips', 3, 2, 'card']])
    assert.equal(top.total, 3)
    const trips = top.tiles[2]!, deep = top.tiles[0]!
    assert.ok(trips.type === 'folder' && deep.type === 'folder')
    assert.deepEqual(says(await catalog.gallery('1', 'photos', { show: ['image'], pick: 'folders', folderId: trips.id })), [['Oslo', 1, 0, 'card'], ['Rome', 2, 0, 'card']])
    // What is chosen is what plays.
    assert.equal((await catalog.browse('1', 'photos', { kind: 'image', folderId: deep.id, recursive: true })).total, 2)
    const films = await catalog.gallery('1', 'photos', { show: ['video'], pick: 'folders' })
    assert.deepEqual(says(films), [['Clips', 1, 0, undefined], ['Trips', 1, 0, 'card']], 'a video with no picture borrows one from beside it')
    const cover = await catalog.cover('1', 'photos', ['image'])
    assert.deepEqual([cover.count, cover.inside, cover.folder], [7, 3, top.trail[0]!.id], 'the library itself can be chosen, loose files and all')
    await assert.rejects(catalog.gallery('2', 'photos', { show: ['image'], pick: 'folders' }), /unavailable/i)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('a slideshow is offered photos, and videos films: never comics, 3D assets or album covers', () => {
  const lib = (id: string, label: string, kinds: string[], more = {}) => ({ id, label, kinds, ...more })
  const all = [lib('photos', 'Photos', ['image']), lib('scans', 'My folders', ['image', 'video', 'audio']), lib('comics', 'Comics', ['document', 'image']), lib('assets', '3D assets', ['model', 'image']), lib('music', 'Music', ['audio', 'image'], { category: 'music' }),
    lib('movies', 'Movies', ['video', 'image'], { layout: 'films' }), lib('tv', 'TV', ['video']), lib('literotica', 'Stories', ['audio']), lib('personal-vault', 'Personal · Vault', ['image', 'video'], { mature: true }), lib('personal-graphic-novels', 'Personal · Graphic novels', ['image'], { mature: true }), lib('personal-models', 'Personal · Models', ['image', 'model'], { mature: true })]
  const plays = (kind: 'image' | 'video') => all.filter(l => playsAs(l, kind)).map(l => l.id)
  assert.deepEqual(plays('image'), ['photos', 'scans', 'personal-vault', 'personal-graphic-novels'])
  assert.deepEqual(plays('video'), ['scans', 'movies', 'tv', 'personal-vault'])
})
