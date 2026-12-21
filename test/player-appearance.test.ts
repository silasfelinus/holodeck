import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseAccountAppearance, parsePlayerAppearance, parseAvatarAccount, parseAvatarUpdate } from '../packages/scene-protocol/player-appearance.ts'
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
test('saved public costume IDs survive projection and reject unknown or spoofed pieces', () => {
  const pieces = { top: 'tailcoat', bottom: 'skirt', footwear: 'boots', headwear: 'top-hat' }
  const projected = parseAccountAppearance({ ...receipt, appearance: { ...appearance, pieces } })
  assert.deepEqual(projected.pieces, pieces)
  assert.equal(Object.hasOwn(projected, 'revision'), false)
  assert.deepEqual(parsePresenceFrame({ ...frame, players: [{ ...peer, appearance: projected }] }).players[0]?.appearance, projected)
  assert.throws(() => parseAccountAppearance({ ...receipt, appearance: { ...appearance, pieces: { ...pieces, headwear: 'https://evil.test/hat' } } }))
  assert.throws(() => parsePoseUpdate({ type: 'pose', revision: 1, sequence: 1, pose, appearance: projected }))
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

test('private avatar account load/save uses fixed CAS endpoint and preserves conflict', async () => {
  let calls = 0
  const adapter = kindRobotsAdapter('https://kr.example.test', async (input, init) => {
    calls++
    assert.equal(String(input), 'https://kr.example.test/api/users/me/holodeck-avatar')
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer mock.jwt.owner')
    assert.equal(init?.redirect, 'error')
    assert.equal(init?.cache, 'no-store')
    if (init?.method === 'GET') return Response.json({ success: true, data: receipt })
    assert.equal(init?.method, 'PUT')
    const update = JSON.parse(String(init?.body))
    if (update.baseRevision !== 5) return Response.json({ success: false }, { status: 409 })
    return Response.json({ success: true, data: { ...receipt, revision: 6, appearance: update.appearance ?? appearance } })
  })
  const loaded = await adapter.avatarAccount!('mock.jwt.owner')
  assert.deepEqual(loaded, parseAvatarAccount(receipt))
  const update = parseAvatarUpdate({ baseRevision: loaded.revision, appearance: { ...appearance, outfit: '#112233' } })
  assert.equal((await adapter.saveAvatarAccount!('mock.jwt.owner', update)).appearance.outfit, '#112233')
  await assert.rejects(adapter.saveAvatarAccount!('mock.jwt.owner', { ...update, baseRevision: 4 }), { code: 'conflict' })
  assert.equal((await adapter.saveAvatarAccount!('mock.jwt.owner', { baseRevision: 5, appearance: null })).revision, 6)
  await assert.rejects(adapter.avatarAccount!('server-key'), { code: 'forbidden' })
  assert.equal(calls, 4)
  assert.throws(() => parseAvatarUpdate({ baseRevision: 5, appearance, userId: 1 }))
  assert.throws(() => parseAvatarUpdate({ baseRevision: 2147483647, appearance }))
  const invalid = kindRobotsAdapter('https://kr.example.test', async () =>
    Response.json({ success: true, data: receipt }))
  await assert.rejects(invalid.saveAvatarAccount!('mock.jwt.owner', update), { code: 'unavailable' })
})
