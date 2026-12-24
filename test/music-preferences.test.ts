import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preferenceKey, readMusicPreferences, saveMusicPreferences, defaultMusicPreferences } from '../apps/client/src/musicPreferences.ts'

test('music preferences are account and service scoped and tolerate corrupt storage', () => {
  const data = new Map<string, string>()
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
  const a = preferenceKey('https://room.example.test', 1)
  const b = preferenceKey('https://room.example.test', 2)
  const c = preferenceKey('https://other.example.test', 1)
  const value = { volume: 0.2, muted: true, shuffle: true, repeat: 'queue' as const, crossfade: 8, even: false }
  saveMusicPreferences(storage, a, value)
  assert.deepEqual(readMusicPreferences(storage, a), value)
  assert.deepEqual(readMusicPreferences(storage, b), defaultMusicPreferences)
  assert.deepEqual(readMusicPreferences(storage, c), defaultMusicPreferences)
  data.set(a, '{"volume":5,"muted":"yes","repeat":"bad","shuffle":1}')
  assert.deepEqual(readMusicPreferences(storage, a), defaultMusicPreferences)
  // Kept before there was a crossfade: the rest still counts.
  data.set(a, '{"volume":0.2,"muted":true,"shuffle":true,"repeat":"track"}')
  assert.deepEqual(readMusicPreferences(storage, a), { volume: 0.2, muted: true, shuffle: true, repeat: 'track', crossfade: 4, even: true })
  data.set(a, 'not json')
  assert.deepEqual(readMusicPreferences(storage, a), defaultMusicPreferences)
  assert.throws(() => preferenceKey('https://room.example.test', 0))
})
