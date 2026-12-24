import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LevelMemory, levelFor, LoudnessMeter, TARGET, toDb, TrackLevel } from '../apps/client/src/musicLevel.ts'

const tone = (size: number) => Float32Array.from({ length: 2048 }, (_, i) => size * Math.sin(i / 7))

test('a loud and a quiet record end up equally loud, and silence does not count', () => {
  const loud = new LoudnessMeter(), quiet = new LoudnessMeter()
  for (let i = 0; i < 100; i++) { loud.add(tone(0.5)); quiet.add(tone(0.15)); quiet.add(new Float32Array(2048)) }
  const [a, b] = [loud.loudness()!, quiet.loudness()!]
  assert.ok(Math.abs(a - b - toDb(0.5 / 0.15)) < 0.8, a + ' ' + b)
  assert.ok(Math.abs((a + levelFor(a, loud.peak)) - (b + levelFor(b, quiet.peak))) < 0.8)
  assert.ok(Math.abs(a + levelFor(a) - TARGET) < 0.1)
})

test('a quiet track is never raised past its own peaks', () => {
  assert.ok(levelFor(-30, 0.8) < 1)
  assert.equal(levelFor(-24, 1), 0)
  assert.equal(levelFor(-60), 8, 'nor by more than a little')
})

test('a new track moves to its level slowly, and is known next time', () => {
  const store = new Map<string, string>(), storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value) } }
  const level = new TrackLevel(), before = level.db
  let last = before
  for (let i = 0; i < 400; i++) { level.hear(tone(0.7), 0.25); assert.ok(Math.abs(level.db - last) <= 0.4); last = level.db }
  assert.ok(level.db < before - 3)
  const memory = new LevelMemory(storage), id = 'ab'.repeat(32)
  memory.set(id, level.learned!)
  const again = new TrackLevel(new LevelMemory(storage).get(id))
  assert.ok(Math.abs(again.db - level.db) < 0.2)
  assert.ok(!store.values().next().value!.includes(id), 'only a piece of the ID is kept')
  store.set('holodeck:music-levels:v1', '{"broken"')
  assert.equal(new LevelMemory(storage).get(id), undefined)
})
