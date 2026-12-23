import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile, truncate } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { BookPlaces, parsePlaceChange } from '../packages/media-catalog/book-places.ts'
import { bookFiles, validShelfKey } from '../packages/media-catalog/audiobookshelf.ts'
import { groupBooks, placeAt } from '../packages/media-catalog/books.ts'
import { libraryCategory } from '../packages/media-catalog/category.ts'
// @ts-expect-error a plain JavaScript stand-in
import { audiobookshelf } from '../apps/client/tests/audiobookshelf-stand-in.mjs'

const jpeg = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(60, 2)])
const mp3 = (size: number) => { const data = Buffer.alloc(size, 7); data.write('ID3'); return data }
const m4b = (size: number) => { const data = Buffer.alloc(size); data.writeUInt32BE(24, 0); data.write('ftypM4B ', 4); return data }

async function shelf(t: { after(work: () => Promise<void>): void }, options: { connected?: boolean; folder?: string } = {}) {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-books-')), root = join(scratch, 'pc', 'audiobooks'), rooms = join(scratch, 'rooms'), index = join(scratch, 'index')
  const files: Record<string, Buffer> = {
    'Ann Author/The Long Walk/CD 1/01.mp3': mp3(100), 'Ann Author/The Long Walk/CD 1/02.mp3': mp3(110), 'Ann Author/The Long Walk/CD 2/01.mp3': mp3(120), 'Ann Author/The Long Walk/cover.jpg': jpeg,
    'Bo Writer/Whole.m4b': m4b(300), 'Cy Teller/Lost Part/1.mp3': mp3(90) }
  for (const [name, data] of Object.entries(files)) { await mkdir(dirname(join(root, name)), { recursive: true }); await writeFile(join(root, name), data) }
  await mkdir(rooms); await mkdir(index)
  const server = await audiobookshelf({ folder: options.folder, books: [
    { path: 'Ann Author/The Long Walk', title: 'The Long Walk', author: 'Ann Author', narrator: 'Nel Voice', series: 'Walks #1', cover: jpeg, files: [
      { name: 'CD 1/01.mp3', size: 100, duration: 600 }, { name: 'CD 1/02.mp3', size: 110, duration: 700.5 }, { name: 'CD 2/01.mp3', size: 120, duration: 500 }],
      chapters: [{ title: 'Out', start: 0, end: 650 }, { title: 'Far', start: 650, end: 1400 }, { title: 'Home', start: 1400, end: 1800.5 }] },
    { path: 'Bo Writer/Whole.m4b'.replace('/Whole.m4b', ''), title: 'Whole', author: 'Bo Writer', files: [{ name: 'Whole.m4b', size: 299, duration: 36_000 }] },
    { path: 'Cy Teller/Lost Part', title: 'Lost Part', files: [{ name: '1.mp3', size: 90, duration: 60 }, { name: '2.wma', size: 90, duration: 60 }] },
    { path: 'Gone', title: 'Gone', missing: true, files: [{ name: '1.mp3', size: 90, duration: 60 }] }] })
  t.after(async () => { await server.close(); await rm(scratch, { recursive: true, force: true }) })
  const silas = server.user('silas'), kate = server.user('kate'), clock = { now: Date.now() }
  server.state.now = () => clock.now
  const create = () => PrivateMediaCatalog.create({ idKey: Buffer.alloc(32, 5), now: () => clock.now, indexDir: index,
    ...(options.connected === false ? {} : { audiobookshelf: { url: server.url, listeners: [{ userId: 1, key: silas.key }] } }),
    identity: { async identify(bearer: string) { return bearer === 'silas' ? { id: 1, admin: false } : bearer === 'kate' ? { id: 7, admin: false } : { id: 9, admin: false } }, async authorize() { return false } },
    roots: [{ id: 'audiobooks', label: 'Audiobooks', root, enabled: true, allowedUserIds: [1, 7], classification: 'reviewed-general', kinds: ['audio'] }] })
  return { server, state: server.state, silas, kate, clock, create, root, rooms, places: (catalog: PrivateMediaCatalog) => new BookPlaces(rooms, catalog, () => clock.now) }
}
const tiles = async (catalog: PrivateMediaCatalog, query?: string) => (await catalog.gallery('silas', 'audiobooks', { show: ['audio', 'comic'], query })).tiles.flatMap(tile => tile.type === 'item' ? [tile] : [])

test('one tile per book, with Audiobookshelf’s titles, covers and chapters, wherever its container keeps them', async t => {
  for (const folder of ['/audiobooks', '/data/audiobooks', '/books']) {
    const { create, state } = await shelf(t, { folder }), catalog = await create()
    assert.equal((await catalog.libraries('silas'))[0]!.category, 'audiobooks')
    const list = await tiles(catalog)
    assert.deepEqual(list.map(tile => tile.item.book?.title), ['The Long Walk', 'Whole'], 'The sorts under L; a book with a part that does not play here, and a missing one, are left out')
    const [walk, whole] = list
    assert.deepEqual(walk!.art, { source: 'poster', of: 'items', id: walk!.item.id })
    assert.equal(whole!.art, undefined, 'no cover, no request for one')
    assert.equal((await catalog.poster('silas', 'audiobooks', walk!.item.id)).mime, 'image/jpeg')
    assert.equal(walk!.item.book!.length, 1801); assert.equal(walk!.item.book!.narrator, 'Nel Voice')
    assert.deepEqual((await tiles(catalog, 'nel voice')).map(tile => tile.item.book?.title), ['The Long Walk'])
    const book = await catalog.book('silas', 'audiobooks', walk!.item.id)
    assert.deepEqual(book.parts.map(part => part.start), [0, 600, 1300.5])
    assert.deepEqual(book.chapters, [{ title: 'Out', part: 0, at: 0 }, { title: 'Far', part: 1, at: 50 }, { title: 'Home', part: 2, at: 99.5 }])
    assert.equal(await catalog.book('silas', 'audiobooks', book.parts[2]!.id), book, 'any file of it finds the book')
    await assert.rejects(catalog.book('stranger', 'audiobooks', walk!.item.id))
    // The file is a byte longer than it was when Audiobookshelf looked: it still plays, in ranges.
    assert.equal((await catalog.readRange('silas', 'audiobooks', whole!.item.id, 'bytes=0-0')).mime, 'audio/mp4')
    assert.ok(!state.calls.some((call: string) => call.startsWith('PATCH')), 'listing changes nothing')
  }
})

test('a book that has not changed is not asked for again', async t => {
  const { create, state, clock } = await shelf(t), catalog = await create()
  await tiles(catalog)
  const batches = () => state.calls.filter((call: string) => call.includes('batch')).length
  assert.equal(batches(), 1)
  state.books[1].updatedAt++; state.books[1].title = 'Whole Again'; clock.now += 120_000
  for (let i = 0; i < 100 && (await tiles(catalog)).at(-1)!.item.book!.title !== 'Whole Again'; i++) { clock.now += 40_000; await new Promise(done => setTimeout(done, 20)) }
  assert.equal((await tiles(catalog)).at(-1)!.item.book!.title, 'Whole Again')
  assert.equal(batches(), 2)
})

test('the place moves both ways, and the last one listened to wins', async t => {
  const { create, state, silas, clock, places: open } = await shelf(t), catalog = await create(), places = open(catalog)
  const [walk] = await tiles(catalog), book = await catalog.book('silas', 'audiobooks', walk!.item.id), raw = state.books[0]
  assert.deepEqual(await places.view(1, book), { place: undefined, sync: 'audiobookshelf', synced: true })
  // Holodeck to Audiobookshelf: 40 seconds into the second file.
  const saved = await places.save(1, book, { part: 1, seconds: 40 })
  assert.equal(saved.synced, true)
  assert.equal(silas.progress.get(raw.id).currentTime, 640)
  assert.ok(Math.abs(silas.progress.get(raw.id).progress - 640 / 1801) < 1e-9)
  // Audiobookshelf to Holodeck: a phone listens on into the third.
  clock.now += 60_000; state.listen(silas, raw, { currentTime: 1310.5 })
  const { place } = await places.view(1, book)
  assert.deepEqual([place!.part, place!.seconds, place!.finished], [2, 10, false])
  const listed = await places.list(1, await catalog.books('silas', 1, false))
  assert.deepEqual(listed.places.map(row => [row.book.book.title, row.place.part]), [['The Long Walk', 2]])
  // The end of the book is Audiobookshelf's to call, and it is started over from the first file.
  await places.save(1, book, { part: 2, seconds: 495 })
  assert.equal(silas.progress.get(raw.id).isFinished, true)
  assert.equal((await places.view(1, book)).place!.finished, true)
  await places.save(1, book, { part: 0, seconds: 30 })
  assert.equal((await places.view(1, book)).place!.finished, false)
  // Taken off Continue Listening there, it is not a book under way here either.
  state.listen(silas, raw, { hideFromContinueListening: true })
  assert.deepEqual((await places.list(1, await catalog.books('silas', 1, false))).places, [])
  places.close()
})

test('a place saved while Audiobookshelf is away gets there later, unless something newer happened', async t => {
  const { create, state, silas, clock, places: open } = await shelf(t), catalog = await create(), places = open(catalog)
  const [walk] = await tiles(catalog), book = await catalog.book('silas', 'audiobooks', walk!.item.id), raw = state.books[0]
  await places.save(1, book, { part: 0, seconds: 100 })
  state.up = false; clock.now += 1000
  assert.deepEqual((({ synced, sync }) => ({ synced, sync }))(await places.save(1, book, { part: 0, seconds: 200 })), { synced: false, sync: 'audiobookshelf' })
  assert.equal((await places.view(1, book)).place!.seconds, 200, 'still known here, also after a restart')
  assert.equal((await open(catalog).view(1, book)).place!.seconds, 200)
  state.up = true; clock.now += 1000
  assert.equal((await places.view(1, book)).synced, true)
  assert.equal(silas.progress.get(raw.id).currentTime, 200)
  // The other way round: the phone went further while this one could not be sent.
  state.up = false; clock.now += 1000; await places.save(1, book, { part: 0, seconds: 300 })
  state.up = true; clock.now += 1000; state.listen(silas, raw, { currentTime: 900 })
  assert.equal((await places.view(1, book)).place!.part, 1)
  assert.equal(silas.progress.get(raw.id).currentTime, 900)
  places.close()
})

test('each person has a place of their own; only the connected listener’s goes to Audiobookshelf', async t => {
  const { create, state, silas, kate, places: open } = await shelf(t), catalog = await create(), places = open(catalog)
  const [walk] = await tiles(catalog), book = await catalog.book('kate', 'audiobooks', walk!.item.id)
  state.calls.length = 0
  assert.equal((await places.save(7, book, { part: 1, seconds: 5 })).sync, 'holodeck')
  assert.equal((await places.view(7, book)).place!.part, 1)
  assert.equal((await places.view(1, book)).place, undefined)
  assert.ok(!state.calls.some((call: string) => call.startsWith('PATCH')) && !silas.progress.size && !kate.progress.size)
  await assert.rejects(catalog.books('kate', 1, false), 'nobody lists another’s books')
  assert.throws(() => places.save(7, book, { part: 3, seconds: 5 }))
  for (const bad of [{ part: 0 }, { part: -1, seconds: 1 }, { part: 0, seconds: 'x' }, { part: 0, seconds: 1, ref: 'y' }, null]) assert.throws(() => parsePlaceChange(bad))
  places.close()
})

test('without Audiobookshelf the folder is read: discs are one book, and Holodeck keeps the place', async t => {
  for (const away of [false, true]) {
    const { create, state, places: open } = await shelf(t, { connected: away })
    if (away) state.up = false
    const catalog = await create(), places = open(catalog), list = await tiles(catalog)
    assert.deepEqual(list.map(tile => [tile.item.book!.title, tile.item.book!.author, tile.item.book!.parts]), [['Bo Writer', undefined, 1], ['The Long Walk', 'Ann Author', 3], ['Lost Part', 'Cy Teller', 1]], 'named after their folders when the files say nothing')
    const walk = list.find(tile => tile.item.book!.parts === 3)!
    assert.equal(walk.art?.source, 'card', 'the cover beside the discs')
    const book = await catalog.book('silas', 'audiobooks', walk.item.id)
    assert.deepEqual(book.chapters.map(chapter => [chapter.title, chapter.part]), [['01', 0], ['02', 1], ['01', 2]])
    const view = await places.save(1, book, { part: 1, seconds: 30, length: 60 })
    assert.equal(view.sync, 'holodeck'); assert.equal(view.place!.fraction, .5)
    assert.equal((await places.view(1, book)).place!.seconds, 30)
    assert.equal((await places.save(1, book, { part: 2, seconds: 55, length: 60 })).place!.finished, true)
    places.close()
  }
})

test('a file that is not as listed says so before anyone waits for it', async t => {
  const { create, root } = await shelf(t), catalog = await create(), list = await tiles(catalog)
  await catalog.checkBook('silas', 'audiobooks', list[0]!.item.id)
  await rm(join(root, 'Bo Writer', 'Whole.m4b'))
  await assert.rejects(catalog.checkBook('silas', 'audiobooks', list[1]!.item.id), (error: any) => error.reason === 'missing')
})

test('a book of several gigabytes is listed and read in ranges', async t => {
  const { create, root } = await shelf(t, { connected: false })
  await truncate(join(root, 'Bo Writer', 'Whole.m4b'), 2 * 1024 ** 3)
  const catalog = await create(), whole = (await tiles(catalog))[0]!
  assert.equal(whole.item.bytes, 2 * 1024 ** 3)
  assert.equal((await catalog.readRange('silas', 'audiobooks', whole.item.id, 'bytes=2000000000-2000000009')).data.length, 10)
})

test('which files are one book', () => {
  const row = (relativePath: string, metadata?: object) => ({ item: { name: relativePath.split('/').pop()!, metadata }, relativePath, directory: relativePath.split('/').slice(0, -1).join('/') }) as any
  const rows = [row('Loose Story.mp3'), row('A/Two/10.mp3'), row('A/Two/2.mp3'), row('S/Set/a.m4b', { album: 'One', artist: 'Sam' }), row('S/Set/b.m4b', { album: 'Two', artist: 'Sam' })]
  groupBooks(rows)
  assert.deepEqual(rows.map(({ item: { book } }) => [book.title, book.author, book.part, book.parts]), [['Loose Story', undefined, 0, 1], ['Two', 'A', 1, 2], ['Two', 'A', 0, 2], ['One', 'Sam', 0, 1], ['Two', 'Sam', 0, 1]])
  assert.deepEqual(placeAt([0, 600, 1300], 600), { part: 1, seconds: 0 })
  assert.deepEqual(placeAt([0, 600, 1300], 99999), { part: 2, seconds: 98699 })
  const library = { id: 'folder-x', label: 'Audio Books', kinds: ['audio'] }
  assert.equal(libraryCategory(library), 'audiobooks'); assert.equal(libraryCategory({ ...library, label: 'Music' }), 'music'); assert.equal(libraryCategory({ ...library, mature: true }), 'mature')
  assert.deepEqual(bookFiles({ id: 'x', media: { metadata: { title: 'No ID' }, tracks: [] } }), [])
  assert.equal(validShelfKey('short.key.here'), false)
})
