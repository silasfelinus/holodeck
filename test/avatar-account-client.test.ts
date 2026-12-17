import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AvatarAccountClient } from '../apps/client/src/avatarAccountClient.ts'

const appearance = { body: 'default' as const, skin: '#123456', hair: '#234567', outfit: '#345678', gloves: '#456789' }
const account = (revision: number) => ({ version: 1, revision, appearance })
const scope = () => ({ origin: 'https://room.example.test', bearer: 'mock.jwt.owner', current: () => true })
test('private transport validates load, save and reset without exposing token or retrying', async () => {
  let calls = 0
  const client = new AvatarAccountClient(scope, async (input, init) => {
    calls++
    assert.equal(input, 'https://room.example.test/account/avatar')
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer mock.jwt.owner')
    assert.equal(init?.credentials, 'omit')
    assert.equal(init?.redirect, 'error')
    assert.equal(init?.cache, 'no-store')
    const body = JSON.parse(String(init?.body))
    if (body.action === 'load') { assert.deepEqual(body, { action: 'load' }); return Response.json(account(4)) }
    assert.equal(body.action, 'save')
    return Response.json(account(body.update.baseRevision + 1))
  })
  assert.equal((await client.load()).revision, 4)
  assert.equal((await client.save({ baseRevision: 4, appearance })).revision, 5)
  assert.equal((await client.save({ baseRevision: 5, appearance: null })).revision, 6)
  await assert.rejects(client.save({ baseRevision: -1, appearance }), { code: 'invalid' })
  assert.equal(calls, 3)
})
test('stale, forbidden, malformed or uncertain writes are never retried', async () => {
  for (const [response, code] of [
    [() => new Response(null, { status: 409 }), 'conflict'],
    [() => new Response(null, { status: 403 }), 'forbidden'],
    [() => Response.json(account(4)), 'unknown-write'],
    [() => { throw Error('network') }, 'unknown-write'],
  ] as const) {
    let calls = 0
    const client = new AvatarAccountClient(scope, async () => { calls++; return response() })
    await assert.rejects(client.save({ baseRevision: 4, appearance }), { code })
    assert.equal(calls, 1)
  }
})
test('one operation per session; late completion cannot affect replacement', async () => {
  let active = true
  let release!: (response: Response) => void
  let calls = 0
  const client = new AvatarAccountClient(() => active ? scope() : null, async () => {
    calls++
    if (calls === 1) return new Promise<Response>(resolve => { release = resolve })
    return Response.json(account(8))
  })
  const old = client.save({ baseRevision: 4, appearance })
  await assert.rejects(client.load(), { code: 'busy' })
  active = false
  client.invalidate()
  await assert.rejects(client.load(), { code: 'disconnected' })
  active = true
  assert.equal((await client.load()).revision, 8)
  release(Response.json(account(5)))
  await assert.rejects(old, { code: 'disconnected' })
  assert.equal(calls, 2)
})
