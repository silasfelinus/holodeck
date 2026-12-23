import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, open, readdir, writeFile, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { crc32, deflateRawSync } from 'node:zlib'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { MediaAccessError } from '../packages/media-catalog/delivery.ts'
import { localComicArchiver, tarPictures } from '../packages/media-catalog/comics.ts'
import { rarIndex, rarOf } from '../packages/media-catalog/rar.ts'
import type { ComicArchiver } from '../packages/media-catalog/comics.ts'
import { PhotoPreviewCache } from '../packages/media-catalog/photo-previews.ts'

type File = { name: string; data: Buffer }
const jpeg = (tag: string, size = 200) => Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.from(tag), Buffer.alloc(size, 7), Buffer.from('ffd9', 'hex')])
const page = (n: number, name = 'page ' + n + '.jpg'): File => ({ name, data: jpeg('page ' + n) })

function zip(files: File[]) {
  const locals: Buffer[] = [], centrals: Buffer[] = []
  let at = 0
  for (const [i, { name, data }] of files.entries()) {
    const method = i % 2 ? 8 : 0, packed = method ? deflateRawSync(data) : data, label = Buffer.from(name)
    const local = Buffer.alloc(30), central = Buffer.alloc(46)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(label.length, 26); local.writeUInt16LE(4, 28)
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(method, 10); central.writeUInt32LE(packed.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(label.length, 28); central.writeUInt32LE(at, 42)
    locals.push(local, label, Buffer.alloc(4), packed); centrals.push(central, label)
    at += 34 + label.length + packed.length
  }
  const directory = Buffer.concat(centrals), end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(at, 16)
  return Buffer.concat([...locals, directory, end])
}
const vint = (n: number) => { const out: number[] = []; do { out.push(n & 127 | (n > 127 ? 128 : 0)); n = Math.floor(n / 128) } while (n); return Buffer.from(out) }
/** Uncompressed RAR 5 and RAR 4 archives, written by hand: no tool here makes them. */
function rar5(files: (File & { packed?: boolean; after?: boolean })[], solid = false) {
  const block = (body: Buffer) => { const sized = Buffer.concat([vint(body.length), body]), sum = Buffer.alloc(4); sum.writeUInt32LE(crc32(sized)); return Buffer.concat([sum, sized]) }
  return Buffer.concat([Buffer.from('526172211a070100', 'hex'), block(Buffer.concat([vint(1), vint(0), vint(solid ? 4 : 0)])),
    ...files.flatMap(({ name, data, packed, after }) => { const sum = Buffer.alloc(4), label = Buffer.from(name); sum.writeUInt32LE(crc32(data))
      return [block(Buffer.concat([vint(2), vint(2), vint(data.length), vint(4), vint(data.length), vint(0o100644), sum, vint((packed ? 3 << 7 : 0) + (after ? 0x40 : 0)), vint(1), vint(label.length), label])), data] }),
    block(Buffer.concat([vint(5), vint(0), vint(0)]))])
}
function rar4(files: File[]) {
  const block = (body: Buffer) => { const sum = Buffer.alloc(2); sum.writeUInt16LE(crc32(body) & 0xffff); return Buffer.concat([sum, body]) }
  const main = Buffer.alloc(11); main[0] = 0x73; main.writeUInt16LE(13, 3)
  return Buffer.concat([Buffer.from('526172211a0700', 'hex'), block(main), ...files.flatMap(({ name, data }) => {
    const label = Buffer.from(name), head = Buffer.alloc(30)
    head[0] = 0x74; head.writeUInt16LE(0x8000, 1); head.writeUInt16LE(32 + label.length, 3); head.writeUInt32LE(data.length, 5); head.writeUInt32LE(data.length, 9)
    head[13] = 3; head.writeUInt32LE(crc32(data), 14); head.writeUInt32LE(0x21000000 + 0x21, 18); head[22] = 20; head[23] = 0x30; head.writeUInt16LE(label.length, 24); head.writeUInt32LE(0o100644, 26)
    return [block(Buffer.concat([head, label])), data] }), block(Buffer.from('7b00400700', 'hex'))])
}
function tar(files: (File & { type?: string })[]) {
  return Buffer.concat([...files.flatMap(({ name, data, type = '0' }) => {
    const head = Buffer.alloc(512); head.write(name, 0, 100); head.write(data.length.toString(8).padStart(11, '0'), 124); head.write(type, 156)
    return [head, data, Buffer.alloc((512 - data.length % 512) % 512)] }), Buffer.alloc(1024)])
}
async function* pieces(data: Buffer, size: number) { for (let at = 0; at < data.length; at += size) yield data.subarray(at, at + size) }

const bsdtar = process.platform === 'win32' ? 'C:\\Windows\\System32\\tar.exe' : '/usr/bin/bsdtar'
async function shelf(t: { after(work: () => Promise<void>): void }, files: Record<string, Buffer>, archiver?: ComicArchiver) {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-comics-')), root = join(scratch, 'comics'), index = join(scratch, 'index')
  t.after(() => rm(scratch, { recursive: true, force: true }))
  await mkdir(index); await mkdir(root)
  for (const [name, data] of Object.entries(files)) { await mkdir(dirname(join(root, name)), { recursive: true }); await writeFile(join(root, name), data) }
  const readers = new Set(['silas'])
  let asked = 0
  const catalog = await PrivateMediaCatalog.create({ idKey: Buffer.alloc(32, 5), indexDir: index, comicArchiver: archiver,
    identity: { async identify(bearer: string) { asked++; return readers.has(bearer) ? { id: 1, admin: false } : bearer ? { id: 2, admin: false } : null }, async authorize() { return false } },
    roots: [{ id: 'comics', label: 'Comics', root, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['document'] }] })
  return { catalog, index, readers, checks: () => asked }
}
const tiles = async (catalog: PrivateMediaCatalog, query?: string) => (await catalog.gallery('silas', 'comics', { show: ['comic'], query })).tiles

test('a comic opens as pages in reading order, each one a picture of its own', async t => {
  const { catalog, readers } = await shelf(t, {
    'Kind Tales (2020)/Kind Tales 001.cbz': zip([page(10), page(2), page(1), page(99, '__MACOSX/._page 1.jpg'), { name: 'ComicInfo.xml', data: Buffer.from('<x/>') }]),
    'Kind Tales (2020)/Kind Tales 002.cbz': zip([page(1)]), 'Kind Tales (2020)/notes.txt': Buffer.from('not a comic') })
  const [folder] = await tiles(catalog)
  assert.ok(folder?.type === 'folder' && folder.count === 2, 'the text file is not listed among comics')
  assert.equal((await catalog.libraries('silas'))[0]!.category, 'comics')
  const found = (await tiles(catalog, 'tales 001'))[0]!
  assert.ok(found.type === 'item')
  assert.deepEqual(found.art, { source: 'card', id: found.item.id })
  const { pages } = await catalog.comicPages('silas', 'comics', found.item.id)
  const read = async (id: string, bearer = 'silas') => (await catalog.readRange(bearer, 'comics', id)).data.toString('latin1').match(/page \d+/)?.[0]
  assert.deepEqual(await Promise.all(pages.map(id => read(id))), ['page 1', 'page 2', 'page 10'])
  const part = await catalog.readRange('silas', 'comics', pages[1]!, 'bytes=100-149')
  assert.deepEqual([part.mime, part.data.length, part.size, part.start, part.comic], ['image/jpeg', 50, jpeg('page 2').length, 100, true])
  assert.notEqual(part.version, (await catalog.readRange('silas', 'comics', pages[0]!)).version)
  assert.equal(await read(await catalog.pictureOf('silas', 'comics', found.item.id)), 'page 1')
  await assert.rejects(read(pages[0]!, 'someone else'), MediaAccessError)
  await assert.rejects(catalog.comicPages('someone else', 'comics', found.item.id), MediaAccessError)
  readers.delete('silas')
  await assert.rejects(read(pages[0]!), MediaAccessError, 'a page ID is not a permission')
})

test('a page is drawn larger than a photo, so its lettering can be read', async t => {
  const { catalog, index } = await shelf(t, { 'One.cbz': zip([page(1)]) })
  const asked: string[] = []
  const previews = await PhotoPreviewCache.create(index, async (_source, _mime, variant) => { asked.push(variant); return jpeg(variant) })
  const item = (await tiles(catalog))[0]!
  assert.ok(item.type === 'item')
  const { pages } = await catalog.comicPages('silas', 'comics', item.item.id)
  await previews.get(catalog, 'silas', 'comics', pages[0]!, 'preview')
  await previews.get(catalog, 'silas', 'comics', await catalog.pictureOf('silas', 'comics', item.item.id), 'card')
  assert.deepEqual(asked, ['page', 'card'])
})

test('a whole page takes one check of the reader before and one after, however big it is, and no grant', async t => {
  const big = { name: 'page 1.jpg', data: jpeg('page 1', 9 * 1024 ** 2) }
  const { catalog, index, readers, checks } = await shelf(t, { 'Kind Tales 001.cbz': zip([big, page(2)]) })
  const found = (await tiles(catalog))[0]!
  assert.ok(found.type === 'item')
  const { pages } = await catalog.comicPages('silas', 'comics', found.item.id)
  let converted = 0
  const previews = await PhotoPreviewCache.create(index, async source => { converted++; return jpeg('small ' + source.length) })
  const read = (bearer = 'silas', id = pages[0]!) => catalog.comicSheet(bearer, 'comics', id, (version, bytes) => previews.sheet(version, bytes))
  const before = checks()
  const [first, again] = await Promise.all([read(), read()])
  assert.equal(checks() - before, 4)
  assert.ok(first.equals(jpeg('small ' + big.data.length)) && again.equals(first))
  await read()
  assert.equal(converted, 1, 'made once, then kept')
  await assert.rejects(read('kid')); await assert.rejects(read('silas', found.item.id)); await assert.rejects(read('silas', 'f'.repeat(64)))
  // Access withdrawn while the page is being read: nothing is handed over.
  await assert.rejects(catalog.comicSheet('silas', 'comics', pages[1]!, async (_version, bytes) => { readers.clear(); return bytes() }), MediaAccessError)
})

test('a CBR shows its first picture without being unpacked, is unpacked once when opened, and a broken one is not retried', async t => {
  let runs = 0
  const archiver: ComicArchiver = async function* (source) {
    runs++
    const bytes: Buffer[] = []; for await (const chunk of source) bytes.push(chunk)
    if (Buffer.concat(bytes).includes('broken')) return
    yield* [page(2), page(1), page(3, '../../page 3.jpg'), page(4, 'PAGE 2.jpg')]
  }
  const rar = (text: string) => Buffer.concat([Buffer.from('526172211a0700', 'hex'), Buffer.from(text)])
  const { catalog, index } = await shelf(t, { 'Good.cbr': rar('good'), 'Bad.cbr': rar('broken'), 'Really a zip.cbr': zip([page(7)]) }, archiver)
  const list = await tiles(catalog)
  const id = (name: string) => { const tile = list.find(tile => tile.type === 'item' && tile.item.name === name); assert.ok(tile?.type === 'item', name); return tile.item.id }
  const cover = await catalog.pictureOf('silas', 'comics', id('Good.cbr'))
  for (let i = 0; i < 3; i++) await catalog.readRange('silas', 'comics', cover)
  assert.equal(runs, 1)
  assert.deepEqual(await readdir(join(index, 'comic-pages-v1')), [])
  const [first, again] = await Promise.all([catalog.comicPages('silas', 'comics', id('Good.cbr')), catalog.comicPages('silas', 'comics', id('Good.cbr'))])
  assert.deepEqual(first, again)
  assert.equal(first.pages.length, 4, 'two pages of one name are both kept')
  assert.equal(runs, 2)
  assert.match((await catalog.readRange('silas', 'comics', first.pages[0]!)).data.toString('latin1'), /page 1/)
  assert.equal((await readdir(join(index, 'comic-pages-v1'))).length, 1)
  for (let i = 0; i < 3; i++) await assert.rejects(catalog.comicPages('silas', 'comics', id('Bad.cbr')), MediaAccessError)
  assert.equal(runs, 3)
  assert.equal((await catalog.comicPages('silas', 'comics', id('Really a zip.cbr'))).pages.length, 1)
  assert.equal(runs, 3, 'its bytes say it is a ZIP')
})

test('a page of a CBR is read without the rest of the archive', async t => {
  const seen: Buffer[] = []
  // Stands in for tar: hands back the page it was given, and notes how much it was given.
  const archiver: ComicArchiver = async function* (source) {
    const bytes: Buffer[] = []; for await (const chunk of source) bytes.push(chunk)
    const all = Buffer.concat(bytes); seen.push(all)
    for (let at = all.indexOf('ffd8ffe0', 0, 'hex'), n = 0; at >= 0; at = all.indexOf('ffd8ffe0', at + 4, 'hex')) yield { name: 'p' + String(n++).padStart(3, '0') + '.jpg', data: all.subarray(at, at + 4 + 200_000) }
  }
  const pages = Array.from({ length: 12 }, (_, i) => ({ name: 'p' + (12 - i) + '.jpg', data: jpeg('page ' + (12 - i) + '.', 200_000) }))
  const { catalog, index } = await shelf(t, { 'Stored.cbr': rar4(pages), 'Packed.cbr': rar5(pages.map(row => ({ ...row, packed: true }))),
    'Solid.cbr': rar5(pages.map((row, i) => ({ ...row, packed: true, after: i > 0 })), true) }, archiver)
  const open = async (name: string) => { const tile = (await tiles(catalog, name))[0]!; assert.ok(tile.type === 'item'); return { id: tile.item.id, pages: (await catalog.comicPages('silas', 'comics', tile.item.id)).pages } }
  const text = async (id: string) => (await catalog.readRange('silas', 'comics', id)).data.toString('latin1', 0, 16)
  const stored = await open('stored')
  assert.equal(stored.pages.length, 12)
  assert.match(await text(stored.pages[1]!), /page 2\./)
  assert.match(await text(await catalog.pictureOf('silas', 'comics', stored.id)), /page 1\./, 'the cover is the first page, not the first file')
  assert.equal(seen.length, 0, 'an uncompressed page needs no archiver')
  const packed = await open('packed')
  assert.equal(seen.length, 0, 'the list of pages comes from the headers alone')
  assert.match(await text(packed.pages[11]!), /page 12\./)
  await text(packed.pages[11]!)
  assert.equal(seen.length, 1)
  assert.ok(seen[0]!.length < 201_000, 'one page was handed over, not the archive')
  assert.deepEqual(await readdir(join(index, 'comic-pages-v1')).catch(() => []), [])
  // In a solid archive every page needs the ones before it.
  assert.equal((await open('solid')).pages.length, 12)
  assert.ok(seen[1]!.length > 2_400_000)
  assert.equal((await readdir(join(index, 'comic-pages-v1'))).length, 1)
})

test('an archive cut down to one page is still one libarchive reads', { skip: !existsSync(bsdtar) && 'no bsdtar here' }, async t => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-rar-'))
  t.after(() => rm(scratch, { recursive: true, force: true }))
  for (const [name, data] of Object.entries({ four: rar4([page(1), page(2), page(3)]), five: rar5([page(1), page(2), page(3)]) })) {
    await writeFile(join(scratch, name), data)
    const handle = await open(join(scratch, name))
    try {
      const index = await rarIndex(handle, data.length)
      assert.deepEqual(index?.files.map(file => [file.name, file.stored, file.alone]), [1, 2, 3].map(n => ['page ' + n + '.jpg', true, true]))
      const out = []; for await (const picture of localComicArchiver(bsdtar)(rarOf(handle, index!, index!.files[1]!), AbortSignal.timeout(10_000))) out.push(picture)
      assert.deepEqual(out.map(picture => picture.name), ['page 2.jpg'])
      assert.deepEqual(out[0]!.data, page(2).data)
      assert.equal(await rarIndex(handle, data.length - 300), undefined, 'a torn one is not guessed at')
    } finally { await handle.close() }
  }
})

test('without an archiver a CBR is not offered', async t => {
  const { catalog } = await shelf(t, { 'One.cbr': rar5([page(1)]), 'Two.cbz': zip([page(1)]) })
  assert.deepEqual((await tiles(catalog)).map(tile => tile.type === 'item' && tile.item.name), ['Two.cbz'])
})

test('only pictures come out of a tar stream, whatever size its pieces are', async () => {
  const long = 'x'.repeat(120) + '/page 3.jpg', record = (text: string) => { let size = text.length + 3; while (String(size).length + 1 + text.length + 1 !== size) size++; return size + ' ' + text + '\n' }
  const stream = tar([page(1), { name: 'readme.txt', data: Buffer.alloc(3000, 1) }, { name: 'dir/', data: Buffer.alloc(0), type: '5' }, { name: 'link.jpg', data: Buffer.alloc(0), type: '2' },
    { name: 'pax', data: Buffer.from(record('path=' + long)), type: 'x' }, page(3, 'short.jpg')])
  for (const size of [1, 700, 1e6]) {
    const names: string[] = []
    for await (const picture of tarPictures(pieces(stream, size))) { names.push(picture.name); assert.equal(picture.data.length, page(1).data.length) }
    assert.deepEqual(names, ['page 1.jpg', long])
  }
  await assert.rejects(async () => { for await (const _ of tarPictures(pieces(stream.subarray(0, 600), 100))) { /* cut short */ } })
})

test('libarchive opens real RAR 4 and RAR 5 comics', { skip: !existsSync(bsdtar) && 'no bsdtar here' }, async t => {
  const pages = Array.from({ length: 12 }, (_, i) => ({ name: 'Issue/p' + (i + 1) + '.jpg', data: jpeg('page ' + (i + 1), 300_000) }))
  const { catalog } = await shelf(t, { 'Four.cbr': rar4(pages), 'Five.cbr': rar5(pages), 'Torn.cbr': rar5(pages).subarray(0, 100) }, localComicArchiver(bsdtar))
  for (const tile of await tiles(catalog)) {
    assert.ok(tile.type === 'item')
    const { id, name } = tile.item
    if (name === 'Torn.cbr') { await assert.rejects(catalog.comicPages('silas', 'comics', id)); continue }
    assert.match((await catalog.readRange('silas', 'comics', await catalog.pictureOf('silas', 'comics', id))).data.toString('latin1', 0, 20), /page 1/)
    const opened = await catalog.comicPages('silas', 'comics', id)
    assert.equal(opened.pages.length, 12)
    assert.match((await catalog.readRange('silas', 'comics', opened.pages[11]!)).data.toString('latin1', 0, 20), /page 12/)
  }
})
