import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALL_LINES } from '../packages/hero/nam/friend.ts'
import { NAM_VOICES, NightVoices, speakerOf, takeFor } from '../packages/hero/nam/voices.ts'

const FILES = NAM_VOICES.flatMap(line => line.takes.map(take => take.file))
const unpack = async () => Float32Array.of(0.5)

test('every line he already says has a recording of a sensible length', () => {
  const voiced = new Map(NAM_VOICES.map(line => [line.id, line]))
  for (const line of ALL_LINES) assert.ok(voiced.get(line.id)?.takes.length, line.id)
  for (const { id, takes } of NAM_VOICES) for (const { seconds, bytes } of takes) {
    assert.ok(seconds > 0.4 && seconds < 10, id)
    assert.ok(bytes < 90_000, id)
  }
  assert.equal(new Set(FILES).size, FILES.length)
  assert.deepEqual(['warn-1', 'home-6', 'bow-1', 'not-a-line'].map(speakerOf), ['sully', 'herman', 'announcer', 'sully'])
})

test('a second night brings the other reading, and a third the first again', () => {
  const line = NAM_VOICES.find(({ id }) => id === 'ting-3')!
  assert.deepEqual([0, 1, 2].map(visit => takeFor(line, visit)), [line.takes[0], line.takes[1], line.takes[0]])
})

test('a visit fetches each line once, and a refused file leaves only its own line out', async () => {
  const asked: string[] = []
  let broken = true
  const voices = new NightVoices(async file => {
    asked.push(file)
    if (broken && file.includes('/warn-1-')) throw new Error('refused')
    return new ArrayBuffer(1)
  }, unpack)
  await voices.prepare(0)
  assert.equal(asked.length, NAM_VOICES.length)
  assert.equal(voices.find('warn-1'), null)
  assert.ok(voices.find('warn-2'))
  broken = false
  asked.length = 0
  await voices.prepare(0)
  assert.equal(asked.length, 1)
  assert.ok(voices.find('warn-1'))
  asked.length = 0
  await voices.prepare(1)
  assert.equal(asked.length, NAM_VOICES.filter(line => line.takes.length > 1).length)
})

test('a visit begun while the last is still loading ends with its own readings', async () => {
  const asked: string[] = []
  const voices = new NightVoices(async file => { asked.push(file); return new ArrayBuffer(1) }, unpack)
  void voices.prepare(0)
  await voices.prepare(1)
  assert.ok(asked.includes(takeFor(NAM_VOICES.find(({ id }) => id === 'ting-3')!, 1).file))
  voices.dispose()
  assert.equal(voices.find('ting-3'), null)
})
