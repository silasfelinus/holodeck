import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseAccountAppearance, parsePlayerAppearance } from '../packages/scene-protocol/player-appearance.ts'
import { parsePresenceFrame, parsePoseUpdate } from '../packages/scene-protocol/presence.ts'
import { kindRobotsAdapter } from '../packages/kr-adapter/index.ts'
const appearance = { body: 'default', skin: '#AB9876', hair: '#123456', outfit: '#abcdef', gloves: '#001122' }
const receipt = { version: 1, revision: 5, appearance }
const head = { position: [0, 1, 0], rotation: [0, 0, 0, 1] }
const pose = { mode: 'desktop', head, left: null, right: null }
const peer = { id: 'b'.repeat(32), sequence: 1, pose }
const frame = { type: 'presence', revision: 1, self: 'a'.repeat(32), players: [peer] }
test('only sanitized appearance crosses the account boundary', () => {
  assert.deepEqual(parseAccountAppearance(receipt), { ...appearance, skin: '#ab9876' })
  for (const invalid of [{ ...appearance, userId: 2 }, { ...appearance, body: 'https://evil.test' },
    { ...appearance, outfit: 'url(example)' }]) assert.throws(() => parsePlayerAppearance(invalid))
  assert.throws(() => parseAccountAppearance({ ...receipt, version: 2 }))
  assert.throws(() => parseAccountAppearance({ ...receipt, revision: -1 }))
})
test('legacy presence works, server appearance is strict, client pose cannot set it', () => {
  assert.deepEqual(parsePresenceFrame(frame), frame)
  const styled = parsePresenceFrame({ ...frame, players: [{ ...peer, appearance }] })
  assert.equal(styled.players[0]?.appearance?.skin, '#ab9876')
  assert.throws(() => parsePresenceFrame({ ...frame, players: [{ ...peer, appearance: receipt }] }))
  assert.throws(() => parsePoseUpdate({ type: 'pose', revision: 1, sequence: 1, pose, appearance }))
})
test('adapter uses the fixed authenticated account route and fails closed on bad receipts', async () => {
  const adapter = kindRobotsAdapter('https://kr.example.test', async (input, init) => {
    assert.equal(String(input), 'https://kr.example.test/api/users/me/holodeck-avatar')
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer mock.jwt.owner')
    assert.equal(init?.redirect, 'error')
    assert.equal(init?.cache, 'no-store')
    return Response.json({ success: true, data: receipt })
  })
  assert.equal((await adapter.playerAppearance!('mock.jwt.owner'))?.skin, '#ab9876')
  assert.equal(await adapter.playerAppearance!('server-key'), null)
  const invalid = kindRobotsAdapter('https://kr.example.test', async () =>
    Response.json({ success: true, data: { ...receipt, appearance: { ...appearance, userId: 1 } } }))
  assert.equal(await invalid.playerAppearance!('mock.jwt.owner'), null)
})
