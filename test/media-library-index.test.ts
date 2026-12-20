import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { MediaLibraryIndex, MediaIndexingError } from '../packages/media-catalog/snapshot.ts'

const identity = { async identify(bearer: string) { const id = Number(bearer); return id === 1 || id === 2 ? { id, admin: false } : null }, async authorize() { return false } }

async function fixture() {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-library-index-'))
  const photos = join(scratch, 'share', 'photos'), index = join(scratch, 'operator', 'index')
  await mkdir(join(photos, 'trip'), { recursive: true }); await mkdir(index, { recursive: true })
  await writeFile(join(photos, 'trip', 'a.png'), 'one'); await writeFile(join(photos, 'trip', 'b.png'), 'two')
  let now = 1_000_000
  // liveWalkEntries 0 makes this tiny fixture behave like a large library
  // (stale-while-refreshing); the small-library test below turns it back on.
  const options = (extra: object[] = [], more: object = {}) => ({ identity, idKey: Buffer.alloc(32, 7), indexDir: index, walkSnapshotMs: 60_000, liveWalkEntries: 0, now: () => now, ...more,
    roots: [{ id: 'photos', label: 'Photos', root: photos, enabled: true, allowedUserIds: [1], classification: 'reviewed-general' as const, kinds: ['image'] as const }, ...extra] })
  return { scratch, photos, index, options, tick: (ms: number) => { now += ms } }
}
const settle = () => new Promise(resolve => setTimeout(resolve, 150))

test('library mode keeps serving a stale index while it refreshes, and survives a restart from disk', async () => {
  const f = await fixture()
  try {
    const first = await PrivateMediaCatalog.create(f.options() as never)
    await first.prewarm()
    assert.equal((await first.browse('1', 'photos')).total, 2)
    assert.deepEqual(await readdir(f.index), ['photos.index'])
    assert.equal((await readFile(join(f.index, 'photos.index'), 'latin1')).includes(f.photos), false, 'no absolute paths in the saved index')

    // A restart reads the saved index: a file added meanwhile is not walked for until the index is stale.
    await writeFile(join(f.photos, 'trip', 'c.png'), 'three')
    const second = await PrivateMediaCatalog.create(f.options() as never)
    assert.equal((await second.browse('1', 'photos')).total, 2)
    // Once stale, the old listing is still answered at once and the refresh lands behind it.
    f.tick(61_000)
    assert.equal((await second.browse('1', 'photos')).total, 2)
    await settle()
    assert.equal((await second.browse('1', 'photos')).total, 3)

    // Stale listings never weaken reads or authorization.
    const gone = (await second.browse('1', 'photos')).items.find(item => item.name === 'a.png')!
    await unlink(join(f.photos, 'trip', 'a.png'))
    await assert.rejects(second.readRange('1', 'photos', gone.id), /Media unavailable/)
    await assert.rejects(second.browse('2', 'photos'), /Media unavailable/)
  } finally { await rm(f.scratch, { recursive: true, force: true }) }
})

test('a saved index is dropped when it is tampered with or the library shape changes', async () => {
  const f = await fixture()
  try {
    const first = await PrivateMediaCatalog.create(f.options() as never)
    await first.prewarm()
    // A new nested library (a separately granted folder) must leave the parent at once.
    const nested = { id: 'trip', label: 'Trip', root: join(f.photos, 'trip'), enabled: true, allowedUserIds: [2], classification: 'reviewed-general', kinds: ['image'] }
    const reshaped = await PrivateMediaCatalog.create(f.options([nested]) as never)
    await reshaped.prewarm()
    assert.equal((await reshaped.browse('1', 'photos')).total, 0)
    assert.equal((await reshaped.browse('2', 'trip')).total, 2)

    const file = join(f.index, 'photos.index')
    const saved = await readFile(file)
    await writeFile(file, Buffer.concat([saved.subarray(0, 65), Buffer.from(saved.subarray(65).toString('utf8').replace('"skipped":0', '"skipped":9'))]))
    await writeFile(join(f.photos, 'new.png'), 'new')
    const tampered = await PrivateMediaCatalog.create(f.options([nested]) as never)
    await tampered.prewarm()
    assert.equal((await tampered.browse('1', 'photos')).total, 1, 'the altered file was ignored and the library walked afresh')
    await assert.rejects(PrivateMediaCatalog.create({ ...f.options(), indexDir: join(f.photos, 'trip') } as never), /Invalid private media configuration/)
  } finally { await rm(f.scratch, { recursive: true, force: true }) }
})

test('a first index that takes long reports indexing instead of hanging, then serves', async () => {
  let release!: (value: { n: number }) => void
  const index = new MediaLibraryIndex<{ n: number }>({ now: Date.now, waitMs: 20, retryMs: 1000 })
  const build = () => new Promise<{ n: number }>(resolve => { release = resolve })
  await assert.rejects(index.get('big', build, 1000), MediaIndexingError)
  await assert.rejects(index.get('big', async () => { throw Error('second build must not start') }, 1000), MediaIndexingError)
  const waiting = index.get('big', build, 1000, true)
  release({ n: 5 })
  assert.equal((await waiting).n, 5)
  assert.equal((await index.get('big', build, 1000)).n, 5)
  // A failed refresh keeps the last good snapshot.
  index.invalidate('big')
  assert.equal((await index.get('big', async () => { throw Error('share offline') }, 1000)).n, 5)
  await settle()
  assert.equal((await index.get('big', async () => ({ n: 6 }), 1000)).n, 5, 'no rebuild storm inside the retry window')
})

test('a small library re-walks after a minute and answers with the new files on that browse', async () => {
  const f = await fixture()
  try {
    const daily = { walkSnapshotMs: 86_400_000, liveWalkEntries: 2_000 }
    const first = await PrivateMediaCatalog.create(f.options([], daily) as never)
    await first.prewarm()
    assert.equal((await first.browse('1', 'photos')).total, 2)
    // A delivery lands in a new folder. Inside the minute the held listing is answered.
    await mkdir(join(f.photos, 'Eidoverse'))
    await writeFile(join(f.photos, 'Eidoverse', 'c.png'), 'three')
    f.tick(30_000)
    assert.equal((await first.browse('1', 'photos')).total, 2)
    // After it, one browse is enough: no second visit, no restart, no daily wait.
    f.tick(31_000)
    assert.equal((await first.browse('1', 'photos')).total, 3)
    // A restart from the saved index behaves the same way.
    await writeFile(join(f.photos, 'Eidoverse', 'd.png'), 'four')
    f.tick(61_000)
    const second = await PrivateMediaCatalog.create(f.options([], daily) as never)
    assert.equal((await second.browse('1', 'photos')).total, 4)
    // A library over the limit keeps the daily refresh.
    const large = await PrivateMediaCatalog.create(f.options([], { ...daily, liveWalkEntries: 3 }) as never)
    await writeFile(join(f.photos, 'Eidoverse', 'e.png'), 'five')
    f.tick(61_000)
    assert.equal((await large.browse('1', 'photos')).total, 4)
  } finally { await rm(f.scratch, { recursive: true, force: true }) }
})

test('a stale snapshot that may wait for its refresh still answers when the refresh is slow or fails', async () => {
  const index = new MediaLibraryIndex<{ n: number }>({ now: Date.now, waitMs: 20, retryMs: 0 })
  assert.equal((await index.get('small', async () => ({ n: 1 }), 1000, true)).n, 1)
  index.invalidate('small')
  assert.equal((await index.get('small', async () => ({ n: 2 }), 1000, false, () => 500)).n, 2, 'waits for the fresh walk')
  index.invalidate('small')
  assert.equal((await index.get('small', () => new Promise(resolve => setTimeout(() => resolve({ n: 3 }), 120)), 1000, false, () => 20)).n, 2, 'a slow walk does not hold the browse')
  await settle()
  index.invalidate('small')
  assert.equal((await index.get('small', async () => { throw Error('share offline') }, 1000, false, () => 500)).n, 3, 'a failed walk keeps the last good snapshot')
})
