import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RareDirector } from '../packages/resonance/rare.ts'
import { SILENCE } from '../packages/resonance/engine.ts'
import { LEVIATHAN } from '../packages/abyssal/wonders.ts'
import { parseMediaCommand, parseMediaEvent } from '../packages/scene-protocol/media.ts'

test('shared Soundscape carries only fixed event names and server-set positions', () => {
  const sessionId = 'c'.repeat(32)
  const cue = { type: 'media-cue', sessionId, revision: 2, name: LEVIATHAN.id }
  assert.deepEqual(parseMediaCommand(cue), cue)
  assert.throws(() => parseMediaCommand({ ...cue, name: 'custom' }))
  assert.throws(() => parseMediaCommand({ ...cue, position: 7 }))
  assert.throws(() => parseMediaCommand({ ...cue, spectrum: [0, 1] }))
  const item = { name: LEVIATHAN.id, position: 23, serial: 4 }
  const state = { type: 'media-cues', sessionId, revision: 2, cues: [item] }
  assert.deepEqual(parseMediaEvent(state), state)
  assert.throws(() => parseMediaEvent({ ...state, cues: [item, item] }))
  assert.throws(() => parseMediaEvent({ ...state, cues: [{ ...item, position: Infinity }] }))
})

test('late visitors use the room age and seed, while comfort still belongs to each viewer', () => {
  const a = new RareDirector([LEVIATHAN], () => 0.25)
  const b = new RareDirector([LEVIATHAN], () => 0.75)
  let joined = true
  let age = 13
  let sent = 0
  for (const d of [a, b]) d.room = () => joined ? {
    author: d === a, playing: true, cue: { id: LEVIATHAN.id, key: 'one', seed: 0.51, age },
    send: () => { sent++; return true },
  } : null
  assert.equal(b.request(LEVIATHAN.id), false)
  assert.equal(sent, 0)
  a.update(SILENCE, 16, { rarity: 'often', gentle: false })
  b.update(SILENCE, 16, { rarity: 'seldom', gentle: true })
  assert.equal(a.running?.seed, b.running?.seed)
  assert.equal(a.running?.age, 13)
  assert.equal(b.running?.age, 13)
  assert.equal(b.running?.gentle, true)
  age = 20
  b.update(SILENCE, 16, { rarity: 'seldom', gentle: true })
  assert.equal(b.running?.age, 20)
  b.update(SILENCE, 16, { rarity: 'never', gentle: true })
  assert.equal(b.running, null)
  joined = false
  a.update(SILENCE, 16)
  assert.equal(a.running, null)
})
