import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BandSongStore, MAX_SONGS, SongConflict, SongShelfFull, parseSongUpdate } from '../packages/band/song-store.ts'
import { defaultSong } from '../packages/band/song.ts'
import { editSong } from '../packages/band/edit.ts'

test('band songs: saved per account, survive a restart, stale and bad writes are refused', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-band-songs-'))
  try {
    let n = 0
    const store = new BandSongStore(root, () => new Date('2026-12-21T12:00:00Z'), () => 'song-' + String(++n).padStart(8, '0'))
    assert.deepEqual(await store.load(1), { version: 1, revision: 0, songs: [] })
    const song = editSong(defaultSong(), 'bpm:+5')
    const first = await store.change(1, { baseRevision: 0, action: 'save', id: null, song })
    assert.equal(first.revision, 1)
    assert.equal(first.saved, 'song-00000001')
    assert.deepEqual(first.songs[0]!.song, song)
    await assert.rejects(store.change(1, { baseRevision: 0, action: 'save', id: null, song }), SongConflict)
    const renamed = editSong(song, 'rename:5')
    const second = await store.change(1, { baseRevision: 1, action: 'save', id: 'song-00000001', song: renamed })
    assert.equal(second.songs.length, 1, 'saving over keeps one copy')
    assert.equal(second.songs[0]!.song.name, renamed.name)
    const restarted = new BandSongStore(root)
    assert.equal((await restarted.load(1)).revision, 2)
    assert.deepEqual(await restarted.load(2), { version: 1, revision: 0, songs: [] }, 'accounts are separate')
    const deleted = await restarted.change(1, { baseRevision: 2, action: 'delete', id: 'song-00000001' })
    assert.equal(deleted.songs.length, 0)
    await assert.rejects(restarted.load(-1))
    // Full shelves refuse a new song.
    let shelf = await store.load(3)
    for (let i = 0; i < MAX_SONGS; i++) shelf = await store.change(3, { baseRevision: shelf.revision, action: 'save', id: null, song })
    await assert.rejects(store.change(3, { baseRevision: shelf.revision, action: 'save', id: null, song }), SongShelfFull)
    // A tampered file is not trusted.
    await mkdir(join(root, '.band-songs'), { recursive: true })
    await writeFile(join(root, '.band-songs', '4.json'), JSON.stringify({ version: 1, revision: 1, songs: [{ id: 'song-xxxxxxxx', savedAt: 'x', song }] }))
    await assert.rejects(store.load(4))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('song updates are strictly shaped', () => {
  const song = defaultSong()
  assert.equal(parseSongUpdate({ baseRevision: 0, action: 'save', id: null, song }).action, 'save')
  assert.equal(parseSongUpdate({ baseRevision: 3, action: 'delete', id: 'song-abcd1234' }).action, 'delete')
  for (const bad of [
    { baseRevision: 0, action: 'save', id: '../x', song }, { baseRevision: -1, action: 'save', id: null, song },
    { baseRevision: 0, action: 'save', id: null, song: { ...song, version: 9 } }, { baseRevision: 0, action: 'zap', id: null },
    { baseRevision: 0, action: 'delete', id: 'song-abcd1234', extra: 1 }, { baseRevision: 0, action: 'save', id: null, song, actorId: 2 },
  ]) assert.throws(() => parseSongUpdate(bad), JSON.stringify(bad).slice(0, 60))
})
