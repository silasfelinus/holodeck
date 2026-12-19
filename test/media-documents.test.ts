import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, open, symlink, utimes } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { inspectDocument, safeMemberName } from '../packages/media-catalog/documents.ts'
import { mediaMime } from '../packages/media-catalog/delivery.ts'

type Entry = { name: string; data?: string | Buffer; mode?: number; flags?: number; method?: number }
// Minimal stored ZIP writer for synthetic fixtures (CRCs are not checked by the catalog).
function zip(entries: Entry[]) {
  const locals: Buffer[] = [], centrals: Buffer[] = []
  let offset = 0
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8')
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data ?? '')
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800 | (entry.flags ?? 0), 6)
    local.writeUInt16LE(entry.method ?? 0, 8); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(entry.mode === undefined ? 20 : 0x031e, 4)
    central.writeUInt16LE(20, 6); central.writeUInt16LE(0x800 | (entry.flags ?? 0), 8); central.writeUInt16LE(entry.method ?? 0, 10)
    central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28)
    central.writeUInt32LE(((entry.mode ?? 0) << 16) >>> 0, 38); central.writeUInt32LE(offset, 42)
    locals.push(local, name, data); centrals.push(central, name)
    offset += 30 + name.length + data.length
  }
  const directory = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, directory, end])
}
const epub = (extra: Entry[] = []) => zip([
  { name: 'mimetype', data: 'application/epub+zip' },
  { name: 'META-INF/container.xml', data: '<container/>' },
  { name: 'OEBPS/chapter1.xhtml', data: '<html/>' },
  ...extra,
])
const comic = (extra: Entry[] = []) => zip([
  { name: 'ComicInfo.xml', data: '<ComicInfo/>' },
  { name: 'pages/', data: '' },
  { name: 'pages/001.jpg', data: 'jpeg' },
  { name: 'pages/002.png', data: 'png' },
  ...extra,
])

async function inspect(dir: string, name: string, bytes: Buffer | string) {
  const target = join(dir, name)
  await writeFile(target, bytes)
  const handle = await open(target)
  try { return await inspectDocument(handle, (await handle.stat()).size, name.slice(name.lastIndexOf('.'))) }
  finally { await handle.close() }
}

test('document signatures are proven from bytes, not names', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'holodeck-docs-'))
  try {
    assert.deepEqual(await inspect(dir, 'a.pdf', '%PDF-1.7\n%...'), { format: 'pdf' })
    assert.equal(await inspect(dir, 'b.pdf', '<html>not a pdf</html>'), undefined)
    assert.deepEqual(await inspect(dir, 'c.epub', epub()), { format: 'epub' })
    assert.equal(await inspect(dir, 'd.epub', comic()), undefined, 'a comic is not an EPUB')
    assert.deepEqual(await inspect(dir, 'e.cbz', comic()), { format: 'cbz', pages: 2 })
    assert.equal(await inspect(dir, 'f.cbz', zip([{ name: 'readme.txt', data: 'no pages' }])), undefined)
    assert.deepEqual(await inspect(dir, 'g.cbr', Buffer.from('526172211a0700cf', 'hex')), { format: 'cbr' })
    assert.deepEqual(await inspect(dir, 'h.cbr', Buffer.from('526172211a070100', 'hex')), { format: 'cbr' })
    assert.equal(await inspect(dir, 'i.cbr', 'PK\x03\x04 renamed zip'), undefined)
    assert.deepEqual(await inspect(dir, 'j.md', '# Notes\n\nCafé ☕\n'), { format: 'text' })
    assert.equal(await inspect(dir, 'k.txt', Buffer.from([0x41, 0, 0x42])), undefined, 'binary is not text')
    assert.equal(await inspect(dir, 'l.txt', Buffer.from([0xc3, 0x28])), undefined, 'invalid UTF-8')
    assert.equal(await inspect(dir, 'm.docx', 'PK'), undefined, 'not an allowlisted format')
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('ZIP containers with escapes, links, scripts, encryption or nested archives are refused', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'holodeck-docs-'))
  try {
    const bad: [string, Entry][] = [
      ['parent', { name: '../escape.jpg', data: 'x' }],
      ['absolute', { name: '/etc/page.jpg', data: 'x' }],
      ['drive', { name: 'C:/page.jpg', data: 'x' }],
      ['backslash', { name: 'pages\\003.jpg', data: 'x' }],
      ['dot', { name: 'pages/./003.jpg', data: 'x' }],
      ['symlink', { name: 'pages/link.jpg', data: '/etc/passwd', mode: 0o120777 }],
      ['script', { name: 'pages/run.js', data: 'alert(1)' }],
      ['executable', { name: 'setup.exe', data: 'MZ' }],
      ['macro', { name: 'notes.docm', data: 'x' }],
      ['nested', { name: 'more.zip', data: 'PK' }],
      ['encrypted', { name: 'pages/003.jpg', data: 'x', flags: 1 }],
      ['method', { name: 'pages/003.jpg', data: 'x', method: 99 }],
      ['duplicate', { name: 'PAGES/001.JPG', data: 'x' }],
    ]
    for (const [label, entry] of bad) {
      assert.equal(await inspect(dir, label + '.cbz', comic([entry])), undefined, label)
      if (label !== 'duplicate') assert.equal(await inspect(dir, label + '.epub', epub([entry])), undefined, label)
    }
    assert.equal(await inspect(dir, 'truncated.cbz', comic().subarray(0, 40)), undefined)
    for (const name of ['a/b.jpg', 'a/b/']) assert.equal(safeMemberName(name), true)
    for (const name of ['', '/a', 'a//b', 'a/../b', 'a\u0000b', 'c:x']) assert.equal(safeMemberName(name), false)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('shared catalog lists verified books and comics per granted library and denies the rest', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-docs-'))
  try {
    const books = join(root, 'books'), comics = join(books, 'Comics'), personal = join(root, 'personal')
    for (const dir of [books, comics, personal, join(books, '.secrets')]) await mkdir(dir, { recursive: true })
    await Promise.all([
      writeFile(join(books, 'Field Guide.pdf'), '%PDF-1.4\n'),
      writeFile(join(books, 'Moby Dick.epub'), epub()),
      writeFile(join(books, 'notes.md'), '# Reading list\n'),
      writeFile(join(books, 'fake.pdf'), 'MZ executable renamed'),
      writeFile(join(books, 'macro.cbz'), comic([{ name: 'evil.vbs', data: 'x' }])),
      writeFile(join(books, '.secrets', 'keys.txt'), 'never listed'),
      writeFile(join(books, 'cover.png'), 'image fixture'),
      writeFile(join(comics, 'Issue 1.cbz'), comic()),
      writeFile(join(comics, 'Issue 2.cbr'), Buffer.from('526172211a0700cf', 'hex')),
      writeFile(join(personal, 'diary.txt'), 'private'),
    ])
    await symlink(personal, join(books, 'escape'), 'junction')
    const live = new Set([1, 2])
    const identity = {
      async identify(bearer: string) { const id = Number(bearer); return live.has(id) ? { id, admin: false } : null },
      async authorize() { return false },
    }
    const indexDir = join(root, 'index')
    await mkdir(indexDir)
    const options = { identity, idKey: Buffer.alloc(32, 9), indexDir, roots: [
      { id: 'books', label: 'Books', root: books, enabled: true, allowedUserIds: [1],
        classification: 'reviewed-general' as const, kinds: ['document', 'image'] as ('document' | 'image')[] },
      { id: 'personal', label: 'Personal', root: personal, enabled: true, allowedUserIds: [1, 2],
        classification: 'restricted' as const, kinds: ['document'] as 'document'[] },
    ] }
    const catalog = await PrivateMediaCatalog.create(options)
    await catalog.prewarm()
    assert.deepEqual((await catalog.libraries('1')).map(row => [row.id, row.kinds]), [['books', ['document', 'image']]])
    assert.deepEqual(await catalog.libraries('2'), [])
    await assert.rejects(catalog.browse('2', 'books', { kind: 'document' }), /Media unavailable/)
    await assert.rejects(catalog.browse('1', 'personal', { kind: 'document' }), /Media unavailable/)
    const page = await catalog.browse('1', 'books', { kind: 'document' })
    assert.deepEqual(page.items.map(item => [item.name, item.document]), [
      ['Issue 1.cbz', { format: 'cbz', pages: 2 }],
      ['Issue 2.cbr', { format: 'cbr' }],
      ['Field Guide.pdf', { format: 'pdf' }],
      ['Moby Dick.epub', { format: 'epub' }],
      ['notes.md', { format: 'text' }],
    ])
    assert.equal(JSON.stringify(page).includes(root), false, 'no host paths')
    assert.deepEqual((await catalog.browse('1', 'books', { query: 'issue' })).items.map(item => item.name), ['Issue 1.cbz', 'Issue 2.cbr'])
    assert.equal((await catalog.browse('1', 'books', { kind: 'image' })).total, 1)
    // Verified documents are delivered as bounded bytes to their granted reader only.
    const pdf = await catalog.readRange('1', 'books', page.items[2]!.id)
    assert.equal(pdf.mime, 'application/pdf')
    assert.equal(pdf.data.toString(), '%PDF-1.4\n')
    assert.equal((await catalog.readRange('1', 'books', page.items[0]!.id, 'bytes=0-3')).mime, 'application/vnd.comicbook+zip')
    assert.equal((await catalog.readRange('1', 'books', page.items[1]!.id)).mime, 'application/vnd.comicbook-rar')
    assert.equal((await catalog.readRange('1', 'books', page.items[3]!.id)).mime, 'application/epub+zip')
    assert.equal((await catalog.readRange('1', 'books', page.items[4]!.id)).mime, 'text/markdown; charset=utf-8')
    await assert.rejects(catalog.readRange('2', 'books', page.items[2]!.id), /Media unavailable/)
    // Restart reuses the saved verdicts; an edited file is checked again.
    await writeFile(join(books, 'Field Guide.pdf'), 'no longer a pdf')
    const later = new Date(Date.now() + 5000)
    await utimes(join(books, 'Field Guide.pdf'), later, later)
    const restarted = await PrivateMediaCatalog.create({ ...options, walkSnapshotMs: 1000, now: () => Date.now() + 5000 })
    // The saved index serves while the refresh runs in the background.
    let names: string[] = []
    for (let attempt = 0; attempt < 100; attempt++) {
      names = (await restarted.browse('1', 'books', { kind: 'document' })).items.map(item => item.name)
      if (names.length === 4) break
      await new Promise(resolve => setTimeout(resolve, 30))
    }
    assert.deepEqual(names, ['Issue 1.cbz', 'Issue 2.cbr', 'Moby Dick.epub', 'notes.md'])
    live.delete(1)
    await assert.rejects(catalog.browse('1', 'books'), /Media unavailable/)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('document delivery types follow the bytes, not the name', () => {
  assert.equal(mediaMime('.pdf', Buffer.from('%PDF-1.7\n')), 'application/pdf')
  assert.equal(mediaMime('.pdf', Buffer.from('<html>%PDF-1.7')), undefined)
  assert.equal(mediaMime('.cbz', Buffer.from('504b030414', 'hex')), 'application/vnd.comicbook+zip')
  assert.equal(mediaMime('.cbz', Buffer.from('MZ')), undefined)
  assert.equal(mediaMime('.cbr', Buffer.from('526172211a0700', 'hex')), 'application/vnd.comicbook-rar')
  assert.equal(mediaMime('.epub', zip([{ name: 'mimetype', data: 'application/epub+zip' }])), 'application/epub+zip')
  assert.equal(mediaMime('.epub', zip([{ name: 'other.txt', data: 'x' }])), undefined)
  assert.equal(mediaMime('.txt', Buffer.from('Caf\u00e9 notes', 'utf8')), 'text/plain; charset=utf-8')
  assert.equal(mediaMime('.md', Buffer.from('# Title')), 'text/markdown; charset=utf-8')
  assert.equal(mediaMime('.txt', Buffer.from([0x61, 0, 0x62])), undefined)
  assert.equal(mediaMime('.txt', Buffer.from([0xff, 0xfe, 0x41])), undefined)
})
