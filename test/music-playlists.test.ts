import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PlaylistStore, PlaylistConflict, parsePlaylistUpdate, type PlaylistTrack } from '../packages/media-catalog/playlists.ts'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
const track = { libraryId: 'music', itemId: 'a'.repeat(64) }
const list = { id: '12345678-1234-1234-1234-123456789abc', name: 'Night shift', tracks: [track] }
const allow = async (refs: readonly PlaylistTrack[]) => [...refs]
test('playlist contract rejects raw paths, URLs, account override, malformed labels and oversized lists', () => {
  assert.deepEqual(parsePlaylistUpdate({ baseRevision: 0, playlists: [list] }).playlists, [list])
  for (const bad of [
    { ...list, name: 'x'.repeat(81) }, { ...list, name: 'x\ny' },
    { ...list, tracks: [{ ...track, path: '/private/music' }] },
    { ...list, tracks: [{ ...track, itemId: 'https://example.test' }] },
    { ...list, tracks: Array(201).fill(track) },
  ]) assert.throws(() => parsePlaylistUpdate({ baseRevision: 0, playlists: [bad] }))
  assert.throws(() => parsePlaylistUpdate({ baseRevision: 0, playlists: [list, list] }))
  assert.throws(() => parsePlaylistUpdate({ baseRevision: 0, playlists: [list], actorId: 3 }))
})
test('account playlists survive restart, serialize competing writes and redact revoked references', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-playlists-'))
  try {
    const store = new PlaylistStore(root)
    const empty = await store.load(1, allow)
    assert.equal(empty.revision, 0)
    const updates = await Promise.allSettled([
      store.save(1, { baseRevision: 0, playlists: [list] }, allow),
      store.save(1, { baseRevision: 0, playlists: [] }, allow),
    ])
    assert.equal(updates[0].status, 'fulfilled')
    assert.equal(updates[1].status, 'rejected')
    if (updates[1].status === 'rejected') assert.ok(updates[1].reason instanceof PlaylistConflict)
    const restarted = new PlaylistStore(root)
    assert.deepEqual(await restarted.load(1, allow), { version: 1, revision: 1, playlists: [list] })
    assert.deepEqual(await restarted.load(2, allow), empty)
    assert.deepEqual((await restarted.load(1, async () => [])).playlists[0]?.tracks, [])
    await assert.rejects(restarted.save(1, { baseRevision: 1, playlists: [list] }, async () => []), /Media unavailable/)
    assert.deepEqual((await restarted.load(1, allow)).playlists, [list])
    assert.equal((await restarted.save(1, { baseRevision: 1, playlists: [] }, allow)).revision, 2)
  } finally { await rm(root, { recursive: true, force: true }) }
})
test('playlist references use existing catalog authorization and account identity', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-playlist-catalog-'))
  try {
    const files = join(root, 'music')
    await mkdir(files)
    await writeFile(join(files, 'track.mp3'), 'ID3fixture')
    const live = new Set([1, 2])
    const catalog = await PrivateMediaCatalog.create({
      identity: { identify: async token => live.has(Number(token)) ? { id: Number(token), admin: false } : null, authorize: async () => false },
      idKey: Buffer.alloc(32, 4),
      roots: [{ id: 'music', label: 'Music', root: files, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['audio'] }],
    })
    const item = (await catalog.browse('1', 'music')).items[0]!
    const refs = [{ libraryId: 'music', itemId: item.id }]
    assert.deepEqual(await catalog.authorizedPlaylistTracks('1', 1, refs), refs)
    assert.deepEqual(await catalog.authorizedPlaylistTracks('2', 2, refs), [])
    await assert.rejects(catalog.authorizedPlaylistTracks('2', 1, refs), /Media unavailable/)
    live.delete(1)
    await assert.rejects(catalog.authorizedPlaylistTracks('1', 1, refs), /Media unavailable/)
  } finally { await rm(root, { recursive: true, force: true }) }
})
