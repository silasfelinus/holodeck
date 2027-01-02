import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { CastTablet } from '../apps/client/src/castTablet.ts'
import { kindRobotsAdapter } from '../packages/kr-adapter/index.ts'
import { MAX_CAST, builtReference, parseBuiltReference, parseCastCommand, sentCharacters } from '../packages/scene-protocol/built-character.ts'

const dot = 'a1b2c3d4e5f60718', moss = '0123456789abcdef', JWT = 'a.b.c'

test('a built character is named by its maker and itself, and nothing else passes for one', () => {
  assert.deepEqual(parseBuiltReference(builtReference(7, dot)), { owner: 7, id: dot })
  for (const id of ['built-0-' + dot, 'built-7-' + dot.toUpperCase(), 'built-7-' + dot + '0', 'mesh-7-' + dot, 'built-7-../secret']) assert.equal(parseBuiltReference({ id, revision: 1 }), null, id)
  assert.equal(parseBuiltReference({ ...builtReference(7, dot), revision: 2 }), null)
  const spot = { position: [1, 0, -2], yaw: 1.5 }
  assert.deepEqual(parseCastCommand({ action: 'place', id: dot, spot }), { action: 'place', id: dot, spot })
  for (const odd of [{ action: 'place', id: 'dot', spot }, { action: 'place', id: dot }, { action: 'place', id: dot, spot: { ...spot, yaw: NaN } }, { action: 'place', id: dot, spot: { ...spot, position: [1, 0] } },
    { action: 'place', id: dot, spot, asset: 'x' }, { action: 'remove', objectId: 'prop-1' }, { action: 'list', all: true }]) assert.throws(() => parseCastCommand(odd as Record<string, unknown>))
})

test('only characters that were sent over are offered, and one that is gone closes no room', async () => {
  const bytes = Buffer.from('a light figure'), etag = '"' + createHash('sha256').update(bytes).digest('hex') + '"', asked: string[] = []
  const list = [{ id: dot, name: 'Dot', readable: true, holodeck: 'in' }, { id: moss, name: 'Moss', readable: true, holodeck: 'behind' }, { id: 'f'.repeat(16), name: 'Shy', readable: true, holodeck: 'out' }]
  assert.deepEqual(sentCharacters(list).map(({ name }) => name), ['Dot', 'Moss'])
  const adapter = kindRobotsAdapter('https://kindrobots.example', async (input, init) => {
    asked.push(new URL(String(input)).pathname); assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer ' + JWT)
    if (String(input).endsWith('/api/animator-characters')) return Response.json({ success: true, data: list })
    if (String(input).endsWith('/7-' + dot)) return new Response(bytes, { headers: { 'content-type': 'model/gltf-binary', etag } })
    if (String(input).endsWith('/7-' + moss)) return new Response(bytes, { headers: { 'content-type': 'model/gltf-binary', etag: '"' + '0'.repeat(64) + '"' } })
    return Response.json({ success: false }, { status: 404 })
  })
  assert.deepEqual(await adapter.builtCharacters!(JWT), [{ id: dot, name: 'Dot' }, { id: moss, name: 'Moss' }])
  assert.deepEqual(await adapter.builtCharacter!(JWT, builtReference(7, dot)), bytes)
  assert.equal(await adapter.builtCharacter!(JWT, builtReference(8, dot)), null, 'taken out')
  await assert.rejects(adapter.builtCharacter!(JWT, builtReference(7, moss)), /digest/)
  const before = asked.length
  assert.equal(await adapter.authorize(JWT, { kind: 'asset', ...builtReference(8, dot) }), true)
  assert.equal(asked.length, before, 'the scene may name one without asking whether it is still there')
})

test('the Characters page places one, brings it along and sends it away', async () => {
  const sent: object[] = [], spot = { position: [0, 0, 1] as [number, number, number], yaw: 0 }
  const page = new CastTablet({ list: async () => [{ id: dot, name: 'Dot' }, { id: moss, name: 'Moss' }], send: async command => { sent.push(command) }, spot: () => spot })
  const room = (ids: string[]) => page.room({ scene: { objects: ids.map((id, i) => ({ id: 'built-' + i, asset: builtReference(7, id) })) } } as never)
  const labels = () => { const seen: [string, boolean][] = []; page.draw({ font: '', fillStyle: '', fillText() {} }, (label, _x, _y, _w, _h, _on, off = false) => seen.push([label, off])); return Object.fromEntries(seen) }
  const press = async (x: number, y: number) => { page.press(x, y); await new Promise(setImmediate) }
  await page.open()
  assert.deepEqual(labels(), { Dot: false, Moss: false, 'Place here': false, 'Send away': true })
  await press(100, 250); await press(300, 450)
  assert.deepEqual(sent.pop(), { action: 'place', id: moss, spot })
  room([moss])
  assert.deepEqual(labels(), { Dot: false, 'Moss  · here': false, 'Come here': false, 'Send away': false })
  await press(300, 450); assert.deepEqual(sent.pop(), { action: 'move', objectId: 'built-0', spot })
  await press(600, 450); assert.deepEqual(sent.pop(), { action: 'remove', objectId: 'built-0' })
  room(Array(MAX_CAST).fill(dot))
  assert.equal(labels()['Place here'], true, 'no more than a headset can draw')
  await press(300, 450); assert.equal(sent.length, 0)
})
