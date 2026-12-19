import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultRoomEndpoint, displayCode, normalizeCode, redeemHeadsetCode, rememberJoin, rememberedJoin } from '../apps/client/src/headsetJoin.ts'

const ROOM = '13d1ce24-2894-4fb7-a527-858a63c613fc'
test('the headset defaults to its own host room service and remembers the room, never the token', () => {
  assert.equal(defaultRoomEndpoint({ protocol: 'https:', hostname: 'ferngrotto.tail1234.ts.net' }), 'https://ferngrotto.tail1234.ts.net:8787')
  assert.equal(defaultRoomEndpoint({ protocol: 'http:', hostname: 'ferngrotto' }), '')
  assert.equal(defaultRoomEndpoint({ protocol: 'https:', hostname: 'localhost' }), '')
  const store = new Map<string, string>()
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) } }
  rememberJoin(storage, 'https://ferngrotto.tail1234.ts.net:8787/ignored?x=1', ROOM)
  assert.deepEqual(JSON.parse(store.get('holodeck.join')!), { endpoint: 'https://ferngrotto.tail1234.ts.net:8787', room: ROOM })
  assert.deepEqual(rememberedJoin(storage), { endpoint: 'https://ferngrotto.tail1234.ts.net:8787', room: ROOM })
  rememberJoin(storage, 'http://evil.test', ROOM)
  assert.equal(rememberedJoin(storage).endpoint, 'https://ferngrotto.tail1234.ts.net:8787', 'plain HTTP is never remembered')
  store.set('holodeck.join', JSON.stringify({ endpoint: 'javascript:alert(1)', room: '../x' }))
  assert.deepEqual(rememberedJoin(storage), { endpoint: '', room: '' })
  assert.ok(!store.get('holodeck.join')?.includes('jwt'))
})

test('codes are six digits, shown in two groups', () => {
  assert.equal(normalizeCode(' 123 456 '), '123456')
  assert.equal(normalizeCode('12345'), undefined)
  assert.equal(normalizeCode('12a456'), undefined)
  assert.equal(displayCode('123456'), '123 456')
})

test('redeeming a code posts only the digits and keeps the token out of the URL', async () => {
  const calls: { url: string; init?: RequestInit }[] = []
  const fetcher = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    return Response.json({ roomId: ROOM, bearer: 'mock.jwt.3', expiresAt: 1 })
  }) as unknown as typeof fetch
  const ok = await redeemHeadsetCode('https://host.ts.net:8787/path', '123 456', fetcher)
  assert.deepEqual(ok, { origin: 'https://host.ts.net:8787', roomId: ROOM, bearer: 'mock.jwt.3' })
  assert.equal(calls[0]!.url, 'https://host.ts.net:8787/headset-code')
  assert.equal(calls[0]!.init?.body, JSON.stringify({ code: '123456' }))
  assert.equal(calls[0]!.init?.credentials, 'omit')
  assert.match((await redeemHeadsetCode('https://h.ts.net:8787', '12', fetcher) as { error: string }).error, /six digits/)
  const denied = (async () => new Response('{}', { status: 403 })) as unknown as typeof fetch
  assert.match((await redeemHeadsetCode('https://h.ts.net:8787', '123456', denied) as { error: string }).error, /did not work/)
  const locked = (async () => new Response('{}', { status: 429 })) as unknown as typeof fetch
  assert.match((await redeemHeadsetCode('https://h.ts.net:8787', '123456', locked) as { error: string }).error, /new code/)
  const odd = (async () => Response.json({ roomId: '../etc', bearer: 'x' })) as unknown as typeof fetch
  assert.match((await redeemHeadsetCode('https://h.ts.net:8787', '123456', odd) as { error: string }).error, /unexpected/)
})
