import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MusicPreferenceStore, PreferenceConflict, parsePreferenceUpdate } from '../packages/media-catalog/music-preferences.ts'
const preferences = { volume: 0.25, muted: true, shuffle: true, repeat: 'queue' as const, crossfade: 6, even: false }
test('account music settings reject unknown fields, bad types and invalid ranges', () => {
  assert.deepEqual(parsePreferenceUpdate({ baseRevision: 0, preferences }), { baseRevision: 0, preferences })
  for (const bad of [{ ...preferences, volume: -1 }, { ...preferences, volume: NaN }, { ...preferences, volume: 2 },
    { ...preferences, muted: 'true' }, { ...preferences, repeat: 'all' }, { ...preferences, trackId: 'secret' }])
    assert.throws(() => parsePreferenceUpdate({ baseRevision: 0, preferences: bad }))
  assert.throws(() => parsePreferenceUpdate({ baseRevision: 0, preferences, actorId: 2 }))
  for (const bad of [{ ...preferences, crossfade: 13 }, { ...preferences, crossfade: 1.5 }, { ...preferences, even: 1 }]) assert.throws(() => parsePreferenceUpdate({ baseRevision: 0, preferences: bad }))
  // A page from before the crossfade still saves, and gets the usual one.
  const { crossfade: _c, even: _e, ...older } = preferences
  assert.deepEqual(parsePreferenceUpdate({ baseRevision: 0, preferences: older }).preferences, { ...older, crossfade: 4, even: true })
})
test('account preference store isolates actors, persists across restart, and rejects stale writes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-music-settings-'))
  try {
    const store = new MusicPreferenceStore(root)
    const empty = await store.load(1)
    assert.equal(empty.revision, 0)
    const results = await Promise.allSettled([
      store.save(1, { baseRevision: 0, preferences }),
      store.save(1, { baseRevision: 0, preferences: { ...preferences, volume: 0.9 } }),
    ])
    assert.equal(results[0].status, 'fulfilled')
    assert.equal(results[1].status, 'rejected')
    if (results[1].status === 'rejected') assert.ok(results[1].reason instanceof PreferenceConflict)
    const restarted = new MusicPreferenceStore(root)
    assert.deepEqual(await restarted.load(1), { version: 1, revision: 1, preferences })
    assert.deepEqual(await restarted.load(2), empty)
    assert.equal((await restarted.save(1, { baseRevision: 1, preferences: { ...preferences, muted: false } })).revision, 2)
    await assert.rejects(restarted.load(-1))
  } finally { await rm(root, { recursive: true, force: true }) }
})
