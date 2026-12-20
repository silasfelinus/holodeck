import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultEndpoint, ensureRoom, googleSignInUrl, readReturnedSession, forgetSession, LoginError, loginWithPassword, rememberSession, rememberedSession, sessionRefused, listRooms, roomsForSignIn, parseRoomList, pickRoom, readAnswer, rememberJoin, rememberedRoom,
  requestKindRobotsSession, SignInError } from '../apps/client/src/krSignIn.ts'

const ROOM = '13d1ce24-2894-4fb7-a527-858a63c613fc'
const OTHER = '23d1ce24-2894-4fb7-a527-858a63c613fc'
const JWT = 'aaaaaaaaaa.bbbbbbbbbb.cccccccccc'

function fakeHost() {
  const listeners = new Set<(event: MessageEvent) => void>()
  const hellos: { data: any; origin: string }[] = []
  const popup = { closed: false, close() { this.closed = true }, postMessage(data: any, origin: string) { hellos.push({ data, origin }) } }
  let opened = ''
  const host = {
    open: (url: string) => { opened = url; return popup as any },
    addEventListener: (_: 'message', l: (event: MessageEvent) => void) => listeners.add(l),
    removeEventListener: (_: 'message', l: (event: MessageEvent) => void) => listeners.delete(l),
  }
  const deliver = (data: unknown, origin = 'https://kindrobots.org', source: unknown = popup) =>
    listeners.forEach(l => l({ data, origin, source } as unknown as MessageEvent))
  return { host, popup, hellos, deliver, listeners, opened: () => opened }
}
const tick = (ms = 15) => new Promise(resolve => setTimeout(resolve, ms))

test('popup handshake returns the session only from kindrobots.org, the popup, and this nonce', async () => {
  const fake = fakeHost()
  const pending = requestKindRobotsSession({ host: fake.host, intervalMs: 5 })
  assert.equal(fake.opened(), 'https://kindrobots.org/holodeck/connect')
  await tick()
  const hello = fake.hellos[0]!
  assert.equal(hello.origin, 'https://kindrobots.org')
  assert.equal(hello.data.type, 'kr-holodeck:hello')
  assert.match(hello.data.nonce, /^[0-9a-f]{36}$/)
  const nonce = hello.data.nonce
  fake.deliver({ type: 'kr-holodeck:session', nonce, token: JWT }, 'https://evil.example')
  fake.deliver({ type: 'kr-holodeck:session', nonce, token: JWT }, 'https://kindrobots.org', {})
  fake.deliver({ type: 'kr-holodeck:session', nonce: 'other', token: JWT })
  fake.deliver({ type: 'kr-holodeck:session', nonce, token: 'not a token' })
  fake.deliver({ type: 'kr-holodeck:session', nonce, token: JWT })
  assert.equal(await pending, JWT)
  assert.equal(fake.popup.closed, true)
  assert.equal(fake.listeners.size, 0)
})

test('denied, closed and blocked popups reject without a token', async () => {
  const denied = fakeHost()
  const deniedRun = requestKindRobotsSession({ host: denied.host, intervalMs: 5 })
  await tick()
  denied.deliver({ type: 'kr-holodeck:denied', nonce: denied.hellos[0]!.data.nonce })
  await assert.rejects(deniedRun, (e: unknown) => e instanceof SignInError && e.reason === 'denied')

  const closed = fakeHost()
  const closedRun = requestKindRobotsSession({ host: closed.host, intervalMs: 5 })
  closed.popup.closed = true
  await assert.rejects(closedRun, (e: unknown) => e instanceof SignInError && e.reason === 'closed')

  const blocked = { ...fakeHost().host, open: () => null }
  await assert.rejects(requestKindRobotsSession({ host: blocked }), (e: unknown) => e instanceof SignInError && e.reason === 'blocked')

  const slow = fakeHost()
  await assert.rejects(requestKindRobotsSession({ host: slow.host, intervalMs: 5, timeoutMs: 20 }),
    (e: unknown) => e instanceof SignInError && e.reason === 'timeout')
})

test('answers, room list and remembered join defaults', async () => {
  assert.equal(readAnswer(null, 'n'), null)
  assert.equal(readAnswer({ type: 'kr-holodeck:denied', nonce: 'n' }, 'n'), 'denied')
  assert.deepEqual(readAnswer({ type: 'kr-holodeck:session', nonce: 'n', token: JWT }, 'n'), { token: JWT })

  const rooms = parseRoomList({ rooms: [{ roomId: ROOM, name: 'Media', role: 'owner' }, { roomId: OTHER, name: 'Lounge', role: 'viewer' }] })
  assert.throws(() => parseRoomList({ rooms: [{ roomId: 'x', name: 'Bad', role: 'owner' }] }))
  assert.throws(() => parseRoomList({}))
  assert.equal(pickRoom(rooms, OTHER)?.name, 'Lounge')
  assert.equal(pickRoom(rooms, null), null)
  assert.equal(pickRoom(rooms.slice(0, 1), null)?.roomId, ROOM)

  const listed = await listRooms('https://room.example.test:8787', JWT, async (input, init) => {
    assert.equal(input, 'https://room.example.test:8787/rooms/list')
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer ' + JWT)
    assert.equal(init?.credentials, 'omit')
    assert.equal(init?.redirect, 'error')
    assert.equal(init?.body, '{}')
    return Response.json({ rooms: [{ roomId: ROOM, name: 'Media', role: 'owner' }] })
  })
  assert.equal(listed[0]!.roomId, ROOM)
  await assert.rejects(listRooms('https://room.example.test', JWT, async () => new Response('{}', { status: 403 })))

  // First admin sign-in with no room: one is made, and a later sign-in reuses the list.
  const calls: string[] = []
  const made = await roomsForSignIn('https://room.example.test:8787', JWT, async input => {
    calls.push(String(input))
    return String(input).endsWith('/rooms/list') ? Response.json({ rooms: [] })
      : Response.json({ room: { roomId: ROOM, name: 'Holodeck Media', role: 'owner' } }, { status: 201 })
  })
  assert.deepEqual(calls, ['https://room.example.test:8787/rooms/list', 'https://room.example.test:8787/rooms/ensure'])
  assert.deepEqual(made, [{ roomId: ROOM, name: 'Holodeck Media', role: 'owner' }])
  assert.deepEqual(await roomsForSignIn('https://room.example.test', JWT, async input =>
    String(input).endsWith('/rooms/list') ? Response.json({ rooms: [] }) : new Response('{}', { status: 403 })), [])
  assert.equal(await ensureRoom('https://room.example.test', JWT, async () => new Response('{}', { status: 403 })), null)
  await assert.rejects(ensureRoom('https://room.example.test', JWT, async () => new Response('{}', { status: 404 })))

  const map = new Map<string, string>()
  const store = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) }
  const page = { protocol: 'https:', hostname: 'box.tail.ts.net' }
  assert.equal(defaultEndpoint(store, '', page), 'https://box.tail.ts.net:8787')
  // Opened under a public name, the page forwards to the room service itself.
  const pub = { protocol: 'https:', hostname: 'holodeck.kindrobots.org', origin: 'https://holodeck.kindrobots.org' }
  assert.equal(defaultEndpoint(store, 'https://box.tail.ts.net:8787', pub, ['holodeck.kindrobots.org']), 'https://holodeck.kindrobots.org')
  assert.equal(defaultEndpoint(store, '', pub, []), 'https://holodeck.kindrobots.org:8787')
  assert.equal(defaultEndpoint(store, '', { ...pub, protocol: 'http:' }, ['holodeck.kindrobots.org']), '')
  assert.equal(defaultEndpoint(store, 'https://box.tail.ts.net:9000', page), 'https://box.tail.ts.net:9000')
  assert.equal(defaultEndpoint(store, 'http://evil.example', { protocol: 'http:', hostname: 'x' }), '')
  rememberJoin(store, 'https://saved.tail.ts.net:8787', ROOM)
  assert.equal(defaultEndpoint(store, 'https://box.tail.ts.net:9000', page), 'https://saved.tail.ts.net:8787')
  assert.equal(rememberedRoom(store), ROOM)
  assert.equal([...map.values()].some(v => v.includes(JWT)), false, 'never stores the session')
})

test('direct sign-in posts to the page login route and keeps only the session on the device', async () => {
  const calls: { input: string; init?: RequestInit }[] = []
  const token = await loginWithPassword(' silas ', 'pw', async (input, init) => {
    calls.push({ input: String(input), init })
    return Response.json({ success: true, data: { id: 1, token: JWT } })
  })
  assert.equal(token, JWT)
  assert.equal(calls[0]!.input, '/kr-login')
  assert.equal(calls[0]!.init?.credentials, 'omit')
  assert.deepEqual(JSON.parse(String(calls[0]!.init?.body)), { username: 'silas', password: 'pw' })
  const fails = async (response: Response | Error) => loginWithPassword('a', 'b', async () => { if (response instanceof Error) throw response; return response })
  await assert.rejects(fails(new Response('{}', { status: 401 })), (e: unknown) => e instanceof LoginError && e.reason === 'credentials')
  await assert.rejects(fails(new Response('{}', { status: 429 })), (e: unknown) => e instanceof LoginError && e.reason === 'busy')
  await assert.rejects(fails(Response.json({ success: true, data: { token: 'nope' } })), (e: unknown) => e instanceof LoginError && e.reason === 'unavailable')
  await assert.rejects(fails(new Error('offline')), (e: unknown) => e instanceof LoginError && e.reason === 'unavailable')
  await assert.rejects(loginWithPassword('', 'pw', async () => Response.json({})), (e: unknown) => e instanceof LoginError && e.reason === 'credentials')

  const map = new Map<string, string>()
  const store = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) }
  assert.equal(rememberedSession(store), null)
  rememberSession(store, 'not a token')
  assert.equal(rememberedSession(store), null)
  rememberSession(store, JWT)
  assert.equal(rememberedSession(store), JWT)
  assert.equal([...map.values()].some(v => v.includes('pw')), false, 'never stores the password')
  forgetSession(store)
  assert.equal(rememberedSession(store), null)
  assert.equal(sessionRefused(new Error('Room list refused (403)')), true)
  assert.equal(sessionRefused(new Error('Room list refused (503)')), false)
  assert.equal(sessionRefused(new TypeError('fetch failed')), false)
})

test('Google sign-in goes to Kind Robots and accepts only its own returned state', () => {
  const tab = new Map<string, string>()
  const store = { getItem: (k: string) => tab.get(k) ?? null, setItem: (k: string, v: string) => void tab.set(k, v), removeItem: (k: string) => void tab.delete(k) }
  const url = new URL(googleSignInUrl(store, 'https://holodeck.kindrobots.org'))
  assert.equal(url.origin + url.pathname, 'https://kindrobots.org/holodeck/connect')
  assert.equal(url.searchParams.get('return'), 'https://holodeck.kindrobots.org')
  assert.equal(url.searchParams.get('via'), 'google')
  const state = url.searchParams.get('state')!
  assert.match(state, /^[0-9a-f]{36}$/)
  assert.equal(readReturnedSession('#kr-session=' + JWT + '&state=wrong', store), null, 'a foreign state is refused')
  assert.equal(tab.size, 0, 'the state is used once')
  googleSignInUrl(store, 'https://h.example')
  const fresh = [...tab.values()][0]!
  assert.equal(readReturnedSession('#kr-session=' + JWT + '&state=' + fresh, store), JWT)
  assert.equal(readReturnedSession('#kr-session=' + JWT + '&state=' + fresh, store), null, 'no replay')
  assert.equal(readReturnedSession('#other=1', store), null)
})
