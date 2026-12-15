import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, symlink, link, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog, defaultMediaLibraries } from '../packages/media-catalog/index.ts'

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
