import { Keeper } from '../../../packages/alchemy-lab/keep.ts'
import { mergeProgress, readProgress } from '../../../packages/alchemy-lab/rules/progress.ts'
import type { LabProgress } from '../../../packages/alchemy-lab/rules/progress.ts'
import { spawnSync } from 'node:child_process'
import { request as tlsRequest } from 'node:https'
import { createHash } from 'node:crypto'
import { mock, test } from 'node:test'
import { defaultSong } from '../../../packages/band/song.ts'
import { DEFAULT_RIG } from '../../../packages/band/rig.ts'
import { DEFAULT_SETTINGS, withPreset } from '../../../packages/resonance/profiles.ts'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { PrivateMediaCatalog } from '../../../packages/media-catalog/index.ts'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { kindRobotsAdapter } from '../../../packages/kr-adapter/index.ts'
import { createRoomService } from '../service.ts'
import { SteamShelf } from '../steam.ts'
import { VaultShelf } from '../vault.ts'
import { RULES } from '../../../packages/wizbattle/wire.ts'
import { HUNT_RULES } from '../../../packages/finders-keepers/wire.ts'
import { jobOf } from '../../../packages/finders-keepers/records.ts'
import { populate } from '../../../packages/finders-keepers/place.ts'
import { playSpace } from '../../../packages/finders-keepers/space.ts'
import type { SteamFiles, SteamHost } from '../steam.ts'
import { buildNexusPortLayouts } from '../../../packages/scene-protocol/nexus-port.ts'

const origin = 'http://127.0.0.1:3000'
const ROOM = '13d1ce24-2894-4fb7-a527-858a63c613fc'
const OTHER = '23d1ce24-2894-4fb7-a527-858a63c613fc'
const identity = (id: number) => 'mock.jwt.' + id
const active = new Set([1, 2, 3, 4])
const allowed = new Set([1, 2, 3, 4])
const allowedCharacters = new Set([1, 2, 3, 4])
const appearanceOverrides = new Map<number, string>()
const costumeOverrides = new Map<number, { top: string; bottom: string; footwear: string; headwear: string }>()
const runtimeBytes = Buffer.from('verified runtime fixture')
const runtimeSha = createHash('sha256').update(runtimeBytes).digest('hex')
// While set, Kind Robots does not answer the accounts it returns a fault for.
let silence: ((actor: number) => Response | Error | undefined) | undefined
const BUILT = 'a1b2c3d4e5f60718'
let builtHere = true
const mockFetch: typeof fetch = async (input, init) => {
  const url = new URL(String(input))
  assert.equal(url.origin, 'https://kr.example.test')
  assert.equal(init?.redirect, 'error')
  const fault = silence?.(Number(new Headers(init?.headers).get('authorization')?.split('.').at(-1)))
  if (fault instanceof Error) throw fault
  if (fault) return fault
  if (url.pathname === '/api/art/meshes') return Response.json({ success: true, data: [
    { id: 77, title: 'Fixture sculpture', runtime: { bytes: runtimeBytes.length, sha256: runtimeSha, triangles: 12 } },
  ] })
  if (url.pathname === '/api/art/meshes/runtime-catalog') {
    assert.equal(new Headers(init?.headers).get('authorization')?.endsWith('.1'), true)
    const before = url.searchParams.get('before'), id = url.searchParams.get('id')
    const items = id ? [+id].filter(n => n === 77 || n === 76) : before === '77' ? [76] : [77]
    return Response.json({ success: true, next: id || before ? null : 77, data: items.map(id => ({
      id, title: 'Fixture sculpture ' + id, runtime: { bytes: runtimeBytes.length, sha256: runtimeSha, triangles: 12 },
    })) })
  }
  if (url.pathname === '/api/art/meshes/77/runtime') return new Response(runtimeBytes, {
    headers: { 'Content-Type': 'model/gltf-binary', ETag: '"' + runtimeSha + '"' },
  })
  const bearer = new Headers(init?.headers).get('authorization')
  const actor = Number(bearer?.split('.').at(-1))
  if (url.pathname === '/api/characters' && (!bearer || active.has(actor))) {
    const row = { isActive: true, isMature: false, imagePath: '/fixture-unused' }
    return Response.json({ success: true, data: [
      { ...row, id: 11, name: 'Public character', isPublic: true },
      ...(bearer ? [
        { ...row, id: 20 + actor, name: 'Owner character', isPublic: false, userId: actor },
        { ...row, id: 27, name: 'Other character', isPublic: false, userId: 7 },
      ] : []),
    ] })
  }
  if (!active.has(actor)) return Response.json({ success: false }, { status: 401 })
  if (url.pathname === '/api/animator-characters') return Response.json({ success: true, data: builtHere ? [{ id: BUILT, name: 'Dot', readable: true, holodeck: 'in' }] : [] })
  if (url.pathname === '/api/holodeck/characters/1-' + BUILT && builtHere) return new Response(runtimeBytes, { headers: { 'Content-Type': 'model/gltf-binary', ETag: '"' + runtimeSha + '"' } })
  if (url.pathname === '/api/art/collection') {
    assert.equal(url.searchParams.get('counts'), 'false')
    assert.equal(url.searchParams.get('includeImages'), 'false')
    assert.equal(url.searchParams.get('privacy'), 'public')
    assert.equal(url.searchParams.get('maturity'), 'safe')
    return Response.json({ success: true, data: [
      { id: 12, label: 'Public sketches', isActive: true, isPublic: true, isMature: false, path: '/private/file', userId: 99 },
      { id: 13, label: 'Private', isActive: true, isPublic: false, isMature: false },
      { id: 14, label: 'Mature', isActive: true, isPublic: true, isMature: true },
      { id: 15, label: 'Inactive', isActive: false, isPublic: true, isMature: false },
    ] })
  }
  if (url.pathname === '/api/users/me') return Response.json({ success: true, data: {
    id: actor, username: 'Account ' + actor, authKind: 'jwt', isServerKey: false, isActive: true,
    roles: actor === 1 ? ['ADMIN'] : actor === 4 ? ['USER'] : ['FAMILY'], isAdmin: actor === 1,
  } })
  if (url.pathname === '/api/animator-studio/model-catalog') {
    assert.equal(actor,1)
    assert.equal(url.searchParams.get('source'),'poly-haven')
    return Response.json({success:true,data:{models:[{id:'Chair',title:'Licensed furniture',
      categories:[],tags:[],sourceUrl:'https://polyhaven.com/a/Chair',thumbnail:null, privateInternal:'must not be forwarded',
    }]}})
  }
  if (url.pathname === '/api/users/me/holodeck-avatar') return Response.json({ success: true, data: {
    version: 1, revision: actor, appearance: { body: 'default', skin: appearanceOverrides.get(actor) ?? (actor === 2 ? '#abcdef' : '#123456'),
      hair: '#123456', outfit: '#456789', gloves: '#abcdef',
      ...(costumeOverrides.has(actor) ? { pieces: costumeOverrides.get(actor) } : {}) },
  } })
  if (url.pathname === '/api/characters/9' && allowed.has(actor) && allowedCharacters.has(actor)) return Response.json({ success: true, data: { id: 9, name: 'Fixture character', isActive: true, isMature: false, personality: 'Private fixture' } })
  if (url.pathname === '/api/dreams' && url.searchParams.get('dreamType') === 'LOCATION') return Response.json({ success: true, data: [
    { id: 41, dreamType: 'LOCATION', isActive: true, isMature: true },
    { id: 42, dreamType: 'LOCATION', isActive: true, isMature: false },
  ] })
  if (url.pathname === '/api/dreams/42' && allowed.has(actor)) return Response.json({
    success: true, data: { id: 42, dreamType: 'LOCATION', isActive: true, isMature: false },
  })
  return Response.json({ success: false }, { status: 403 })
}
function draft(roomId = ROOM) {
  return { schemaVersion: 1, roomId, locationId: 42, name: 'Threshold',
    access: { ownerId: 1, editors: [2], viewers: [3] },
    scene: { spawn: { position: [0, 1.6, 0], rotation: [0, 0, 0, 1] },
      environment: { background: '#123456', ambient: 0.5 }, lights: [], objects: [] } }
}
function edit(snapshot: any, name: string) {
  return { baseRevision: snapshot.revision, name, access: snapshot.access, scene: snapshot.scene }
}
async function launch(root: string, media?: PrivateMediaCatalog, sprintNow?: () => number, avatarRefreshMs?: number, sessionMs?: number, heartbeatMs = 1000, hostGraceMs?: number) {
  const service = createRoomService({ root, origins: [origin], defaultRoomViewers: [1, 3],
    identity: kindRobotsAdapter('https://kr.example.test', mockFetch), heartbeatMs, avatarRefreshMs, hostGraceMs, media, cubeWorldRoomIds: [ROOM], sprintNow, sessionMs })
  const address = await service.listen(0)
  assert.ok(address && typeof address === 'object')
  const base = 'http://127.0.0.1:' + address.port
  async function post(path: string, actor: number, body: unknown = {}, from = origin) {
    return fetch(base + path, { method: 'POST', headers: { Origin: from,
      Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(body) })
  }
  async function ticket(actor: number, room = ROOM) {
    const response = await post('/rooms/' + room + '/ticket', actor)
    assert.equal(response.status, 200)
    return (await response.json()).ticket
  }
  async function connect(token: string) {
    const ws = new WebSocket(base.replace('http:', 'ws:') + '/socket', { origin })
    const messages: any[] = []
    ws.on('message', raw => messages.push(JSON.parse(raw.toString())))
    await once(ws, 'open')
    ws.send(JSON.stringify({ type: 'join', ticket: token }))
    return { ws, messages, send: (value: unknown) => ws.send(JSON.stringify(value)) }
  }
  return { service, base, post, ticket, connect }
}
async function until<T>(predicate: () => T | undefined, message: string): Promise<T> {
  const deadline = performance.now() + 5000 // some tests hold Date still
  while (performance.now() < deadline) {
    const result = predicate()
    if (result !== undefined && result !== false) return result
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  throw new Error(message)
}
const revision = (peer: { messages: any[] }, rev: number) =>
  peer.messages.find(m => m.snapshot?.revision === rev)?.snapshot

test('resource cards use only the verified bearer; public fallback never masks auth failure', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-resource-cards-'))
  const run = await launch(root)
  const path = '/account/resource-cards'
  const body = { kind: 'character' }
  const ids = async (reply: Response) => {
    assert.equal(reply.status, 200)
    assert.equal(reply.headers.get('cache-control'), 'no-store')
    const { actorId, cards } = await reply.json()
    return { actorId, ids: cards.map((card: any) => card.resource.sourceId) }
  }
  try {
    assert.deepEqual(await ids(await fetch(run.base + path, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })), { actorId: null, ids: [11] })
    assert.deepEqual(await ids(await run.post(path, 1, body)), { actorId: 1, ids: [11, 21] })
    assert.deepEqual(await ids(await run.post(path, 2, body)), { actorId: 2, ids: [11, 22] })
    assert.equal((await run.post(path, 7, body)).status, 403)
    assert.equal((await run.post(path, 1, { ...body, ownerId: 2 })).status, 400)
    assert.equal((await run.post(path, 1, body, 'https://unknown.example.test')).status, 403)
  } finally { await run.service.close(); await rm(root, { recursive: true, force: true }) }
})

test('standard Studio gallery uses only the current admin bearer and requested provider', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-studio-gallery-')), run = await launch(root)
  const path = '/account/studio-gallery', body = { source:'poly-haven' }
  try {
    assert.equal((await fetch(run.base + path, {method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)})).status,403)
    assert.equal((await run.post(path,2,body)).status,403)
    assert.equal((await run.post(path,1,{source:'adult'})).status,400)
    assert.equal((await run.post(path,1,{...body,actorId:2})).status,400)
    assert.equal((await run.post(path,1,body,'https://foreign.test')).status,403)
    const response = await run.post(path,1,body)
    assert.equal(response.status,200)
    assert.equal(response.headers.get('cache-control'),'no-store')
    assert.deepEqual(await response.json(),{actorId:1,source:'poly-haven',gallery:{models:[{
      id:'Chair',title:'Licensed furniture',categories:[],tags:[],sourceUrl:'https://polyhaven.com/a/Chair',thumbnail:null,
    }]}})
    active.delete(1)
    assert.equal((await run.post(path,1,body)).status,403)
  } finally { active.add(1); await run.service.close(); await rm(root,{recursive:true,force:true}) }
})

test('first admin sign-in makes one media room, then reuses it', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-ensure-'))
  const run = await launch(root)
  try {
    assert.equal((await run.post('/rooms/ensure', 2)).status, 403, 'family accounts cannot create rooms')
    assert.equal((await run.post('/rooms/ensure', 4)).status, 403)
    assert.equal((await run.post('/rooms/ensure', 1, {}, 'https://foreign.test')).status, 403)
    assert.equal((await run.post('/rooms/ensure', 1, { name: 'x' })).status, 400)
    const [first, second] = await Promise.all([run.post('/rooms/ensure', 1), run.post('/rooms/ensure', 1)])
    assert.deepEqual([first.status, second.status].sort(), [200, 201], 'concurrent sign-ins make one room')
    const room = (await first.json()).room
    assert.equal((await second.json()).room.roomId, room.roomId)
    assert.deepEqual({ name: room.name, role: room.role }, { name: 'Holodeck Media', role: 'owner' })
    assert.equal((await run.post('/rooms/ensure', 1)).status, 200)
    assert.deepEqual((await (await run.post('/rooms/list', 1)).json()).rooms.map((r: any) => r.roomId), [room.roomId])
    // Granted media viewers can see it; nobody else is added.
    assert.deepEqual((await (await run.post('/rooms/list', 3)).json()).rooms.map((r: any) => r.role), ['viewer'])
    assert.deepEqual((await (await run.post('/rooms/list', 2)).json()).rooms, [])
    assert.equal((await run.post('/rooms/' + room.roomId + '/ticket', 1)).status, 200)
  } finally { await run.service.close(); await rm(root, { recursive: true, force: true }) }
})

test('actual HTTP/WS room lifecycle: auth, two peers, conflicts, revoked ACL, restart', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-service-'))
  let run = await launch(root)
  try {
    assert.equal((await fetch(run.base + '/health')).status, 200)
    assert.equal((await run.post('/rooms', 1, draft(), 'https://foreign.test')).status, 403)
    assert.equal((await run.post('/rooms', 2, draft())).status, 403)
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    assert.equal((await run.post('/rooms/' + ROOM + '/ticket', 4)).status, 403)
    assert.equal((await run.post('/rooms', 1, draft(OTHER))).status, 201)
    // Join picker: members see their rooms (ID, name, role only); others none.
    const listed = await run.post('/rooms/list', 1)
    assert.equal(listed.status, 200)
    assert.deepEqual(await listed.json(), { rooms: [
      { roomId: ROOM, name: 'Threshold', role: 'owner' }, { roomId: OTHER, name: 'Threshold', role: 'owner' }] })
    assert.deepEqual((await (await run.post('/rooms/list', 3)).json()).rooms.map((r: any) => r.role), ['viewer', 'viewer'])
    assert.equal((await run.post('/rooms/list', 4)).status, 403)
    assert.equal((await run.post('/rooms/list', 1, {}, 'https://foreign.test')).status, 403)
    assert.equal((await run.post('/rooms/list', 1, { roomId: ROOM })).status, 400)
    const destination = await run.post('/rooms/' + ROOM + '/cube-world', 3)
    assert.equal(destination.status, 200)
    assert.deepEqual(await destination.json(), { destination: 'cube-world', roomId: ROOM, revision: 1 })
    assert.equal((await run.post('/rooms/' + OTHER + '/cube-world', 1)).status, 403)
    assert.equal((await run.post('/rooms/' + ROOM + '/cube-world', 4)).status, 403)
    const firstTicket = await run.ticket(1)
    const owner = await run.connect(firstTicket)
    const s1 = await until(() => revision(owner, 1), 'owner join')
    const replay = await run.connect(firstTicket)
    await until(() => replay.ws.readyState === WebSocket.CLOSED, 'replay denied')
    const viewer = await run.connect(await run.ticket(3))
    const editor = await run.connect(await run.ticket(2))
    const isolated = await run.connect(await run.ticket(1, OTHER))
    await until(() => revision(viewer, 1), 'viewer join')
    await until(() => revision(editor, 1), 'editor join')
    await until(() => revision(isolated, 1), 'other room join')
    viewer.send({ type: 'commit', edit: edit(s1, 'Not allowed') })
    await until(() => viewer.messages.find(m => m.code === 'forbidden'), 'viewer denied')
    owner.send({ type: 'commit', edit: edit(s1, 'Shared') })
    const s2 = await until(() => revision(owner, 2), 'owner revision')
    assert.deepEqual(await until(() => revision(editor, 2), 'editor revision'), s2)
    assert.deepEqual(await until(() => revision(viewer, 2), 'viewer revision'), s2)
    assert.equal(revision(isolated, 2), undefined)
    editor.send({ type: 'commit', edit: edit(s1, 'Stale') })
    await until(() => editor.messages.find(m => m.code === 'conflict'), 'stale conflict')
    owner.send({ type: 'commit', edit: { ...edit(s2, 'Private'), access: { ownerId: 1, editors: [2], viewers: [] } } })
    await until(() => revision(owner, 3), 'owner ACL revision')
    await until(() => viewer.ws.readyState === WebSocket.CLOSED, 'revoked viewer disconnected')
    assert.equal(revision(viewer, 3), undefined)
    assert.equal((await run.post('/rooms/' + ROOM + '/cube-world', 3)).status, 403)
    allowed.delete(2)
    await until(() => editor.ws.readyState === WebSocket.CLOSED, 'catalog revocation disconnected')
    await run.service.close()
    run = await launch(root)
    const rejoined = await run.connect(await run.ticket(1))
    const s3 = await until(() => revision(rejoined, 3), 'restart snapshot')
    assert.equal(s3.name, 'Private')
    rejoined.send({ type: 'restore', revision: 1, baseRevision: 3 })
    const s4 = await until(() => revision(rejoined, 4), 'restore')
    assert.equal(s4.name, 'Threshold')
    assert.deepEqual(s4.access.viewers, [])
  } finally {
    allowed.add(2)
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('a lapsed socket session closes for a reconnect instead of answering forbidden', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-session-lapse-'))
  const run = await launch(root, undefined, undefined, undefined, 250)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const peer = await run.connect(await run.ticket(1))
    await until(() => peer.messages.find(m => m.type === 'snapshot'), 'joined')
    await new Promise(resolve => setTimeout(resolve, 350))
    const closed = once(peer.ws, 'close')
    peer.send({ type: 'sync' })
    const [code] = await closed
    assert.equal(code, 1008)
    assert.equal(peer.messages.some(m => m.type === 'error'), false, 'no forbidden answer that reads as access withdrawn')
    const again = await run.connect(await run.ticket(1))
    await until(() => again.messages.find(m => m.type === 'snapshot'), 'a fresh ticket rejoins')
    again.ws.close()
  } finally { await run.service.close(); await rm(root, { recursive: true, force: true }) }
})

test('a connected player stays in the room with voice on well past five minutes, until access ends', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-session-stays-'))
  // The real five-minute session limit, with a fast heartbeat and only the
  // clock moved: twelve minutes pass while the same two sockets stay open.
  const run = await launch(root, undefined, undefined, undefined, undefined, 50)
  mock.timers.enable({ apis: ['Date'], now: Date.now() })
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const owner = await run.connect(await run.ticket(1))
    const viewer = await run.connect(await run.ticket(3))
    await until(() => revision(owner, 1) && revision(viewer, 1), 'both joined')
    owner.send({ type: 'voice-join' })
    await until(() => owner.messages.find(m => m.type === 'voice-roster'), 'owner voice')
    viewer.send({ type: 'voice-join' })
    const roster = await until(() => viewer.messages.find(m => m.type === 'voice-roster' && m.peers.length === 1), 'viewer voice')
    for (let minute = 1; minute <= 12; minute++) {
      mock.timers.tick(60_000)
      await new Promise(resolve => setTimeout(resolve, 200)) // several heartbeats
      assert.equal(owner.ws.readyState, WebSocket.OPEN, 'owner still connected at minute ' + minute)
      assert.equal(viewer.ws.readyState, WebSocket.OPEN, 'viewer still connected at minute ' + minute)
    }
    assert.equal(owner.messages.some(m => m.type === 'voice-left' || m.type === 'error'), false, 'nobody left voice')
    // Both sessions still work, not just the sockets: a command and a voice signal.
    const before = owner.messages.filter(m => m.type === 'snapshot').length
    owner.send({ type: 'sync' })
    await until(() => owner.messages.filter(m => m.type === 'snapshot').length > before, 'command after twelve minutes')
    const [from, to, toId] = roster.self < roster.peers[0] ? [viewer, owner, roster.peers[0]] : [owner, viewer, roster.self]
    from.send({ type: 'voice-signal', to: toId, signal: { kind: 'offer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' } })
    await until(() => to.messages.find(m => m.type === 'voice-signal'), 'voice after twelve minutes')
    // Staying connected never outlives access: a signed-out or disabled account goes at the next heartbeat.
    const closed = once(viewer.ws, 'close')
    active.delete(3)
    const [code] = await closed
    assert.equal(code, 1008)
    await until(() => owner.messages.find(m => m.type === 'voice-left' && m.peerId === roster.self), 'voice departure told')
    assert.equal(owner.ws.readyState, WebSocket.OPEN)
  } finally {
    active.add(3)
    mock.timers.reset()
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('a check Kind Robots does not answer keeps everyone in for five minutes at most; a refusal still ends the visit', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-no-answer-'))
  const files = join(root, 'media'), rooms = join(root, 'rooms')
  await mkdir(files); await mkdir(rooms)
  await writeFile(join(files, 'sound.mp3'), 'ID3fixture')
  const media = await PrivateMediaCatalog.create({ identity: kindRobotsAdapter('https://kr.example.test', mockFetch), idKey: Buffer.alloc(32, 31),
    roots: [{ id: 'music', label: 'Music', root: files, enabled: true, allowedUserIds: [1, 3],
      classification: 'reviewed-general', kinds: ['audio'] }] })
  const track = (await media.browse(identity(1), 'music')).items[0]!
  const run = await launch(rooms, media, undefined, undefined, undefined, 50)
  const heartbeats = () => new Promise(resolve => setTimeout(resolve, 250))
  mock.timers.enable({ apis: ['Date'], now: Date.now() })
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const owner = await run.connect(await run.ticket(1))
    const viewer = await run.connect(await run.ticket(3))
    await until(() => revision(owner, 1) && revision(viewer, 1), 'both joined')
    owner.send({ type: 'voice-join' })
    await until(() => owner.messages.find(m => m.type === 'voice-roster'), 'owner voice')
    viewer.send({ type: 'voice-join' })
    await until(() => viewer.messages.find(m => m.type === 'voice-roster' && m.peers.length === 1), 'viewer voice')
    owner.send({ type: 'media-create', item: { libraryId: 'music', itemId: track.id } })
    const { sessionId } = await until(() => viewer.messages.find(m => m.type === 'media-invite'), 'media invitation')
    viewer.send({ type: 'media-join', sessionId })
    await until(() => viewer.messages.find(m => m.type === 'media-state'), 'watching together')

    // Every shape of silence: no network, a proxy page, a restarting container's
    // plain 404, a server fault, a database fault reported as 400, broken JSON.
    const faults: (() => Response | Error)[] = [
      () => new TypeError('fetch failed'),
      () => new Response('<h1>Bad gateway</h1>', { status: 502 }),
      () => new Response('404 page not found', { status: 404, headers: { 'Content-Type': 'text/plain' } }),
      () => Response.json({ success: false }, { status: 500 }),
      () => Response.json({ success: false }, { status: 400 }),
      () => new Response('<html>', { status: 200 }),
    ]
    for (const fault of faults) {
      silence = fault
      await heartbeats()
      assert.equal(owner.ws.readyState, WebSocket.OPEN, 'owner stays')
      assert.equal(viewer.ws.readyState, WebSocket.OPEN, 'viewer stays')
    }
    for (const peer of [owner, viewer])
      assert.equal(peer.messages.some(m => m.type === 'voice-left' || m.type === 'media-ended' || m.type === 'error'), false, 'voice and media carry on')
    // Staying is all that silence allows: commands and new admissions wait.
    owner.send({ type: 'commit', edit: edit(revision(owner, 1), 'Unchecked') })
    await until(() => owner.messages.find(m => m.type === 'error' && m.code === 'unavailable'), 'unchecked command refused')
    const waiting = await run.post('/rooms/' + ROOM + '/ticket', 1)
    assert.equal(waiting.status, 503, 'not a refusal')
    assert.deepEqual(await waiting.json(), { error: 'unavailable', waitingFor: 'kind-robots' })

    // Silence about one player: the new scene waits for their next passed check.
    silence = actor => actor === 3 ? new TypeError('fetch failed') : undefined
    owner.send({ type: 'commit', edit: edit(revision(owner, 1), 'Second') })
    await until(() => revision(owner, 2), 'owner sees the change')
    await heartbeats()
    assert.equal(revision(viewer, 2), undefined, 'nothing new without a passed check')
    assert.equal(viewer.ws.readyState, WebSocket.OPEN)
    silence = undefined
    await until(() => revision(viewer, 2), 'the next heartbeat brings it')
    await heartbeats()

    // The limit: five minutes since the last passed check, then the visit ends.
    silence = () => new TypeError('fetch failed')
    await heartbeats()
    mock.timers.tick(4 * 60_000)
    await heartbeats()
    assert.equal(owner.ws.readyState, WebSocket.OPEN, 'still in at four minutes')
    assert.equal(viewer.ws.readyState, WebSocket.OPEN, 'still in at four minutes')
    const ended = [once(owner.ws, 'close'), once(viewer.ws, 'close')]
    mock.timers.tick(61_000)
    for (const [code] of await Promise.all(ended)) assert.equal(code, 1008)
    assert.equal((await run.post('/rooms/' + ROOM + '/ticket', 1)).status, 503, 'rejoining waits, never "denied"')
    silence = undefined

    // Back again; a real no ends the visit at the next heartbeat, with no grace,
    // even straight after a missed check.
    const again = await run.connect(await run.ticket(3))
    await until(() => revision(again, 2), 'rejoined')
    silence = () => new TypeError('fetch failed')
    await heartbeats()
    assert.equal(again.ws.readyState, WebSocket.OPEN)
    const refused = once(again.ws, 'close')
    active.delete(3)
    silence = undefined
    assert.equal((await refused)[0], 1008)
    assert.equal((await run.post('/rooms/' + ROOM + '/ticket', 3)).status, 403, 'a refusal still reads as one')
  } finally {
    silence = undefined
    active.add(3)
    mock.timers.reset()
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('adapter rejects nonhuman credentials, nonfamily users and unimplemented assets', async () => {
  const adapter = kindRobotsAdapter('https://kr.example.test', mockFetch)
  assert.deepEqual(await adapter.identify(identity(1)), { id: 1, admin: true })
  assert.equal(await adapter.identify(identity(4)), null)
  assert.equal(await adapter.identify('not-a-jwt'), null)
  assert.equal(await adapter.authorize(identity(1), { kind: 'asset', id: 'asset', revision: 1 }), false)
  assert.equal(await adapter.authorize(identity(1), { kind: 'location', id: 99 }), false)
  const denied = kindRobotsAdapter('https://kr.example.test', async () => Response.json({
    success: true, data: { id: 1, authKind: 'agent-credential', isServerKey: false,
      isActive: true, roles: ['ADMIN'], isAdmin: true },
  }))
  assert.equal(await denied.identify(identity(1)), null)
  assert.throws(() => kindRobotsAdapter('http://kr.example.test'))
})

test('ephemeral room presence rejects stale, spoofed and cross-room poses', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-presence-'))
  const run = await launch(root)
  const head = { position: [1, 1.6, 2], rotation: [0, 0, 0, 1] }
  const pose = { mode: 'desktop', head, left: null, right: null }
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    assert.equal((await run.post('/rooms', 1, draft(OTHER))).status, 201)
    const a = await run.connect(await run.ticket(1))
    const b = await run.connect(await run.ticket(2))
    const c = await run.connect(await run.ticket(1, OTHER))
    for (const peer of [a, b, c]) await until(() => revision(peer, 1), 'joined')
    for (const peer of [a, b, c]) peer.send({ type: 'pose', revision: 1, sequence: 1, pose })
    const roster = await until(() => a.messages.find(m => m.type === 'presence' && m.players.length === 1), 'same-room peer')
    assert.equal(roster.players[0].sequence, 1)
    assert.notEqual(roster.self, roster.players[0].id)
    assert.deepEqual(roster.players[0].pose, pose)
    assert.deepEqual(roster.players[0].appearance, { body: 'default', skin: '#abcdef', hair: '#123456', outfit: '#456789', gloves: '#abcdef' })
    assert.deepEqual(Object.keys(roster.players[0]).sort(), ['appearance', 'id', 'pose', 'sequence'])
    const isolated = await until(() => c.messages.find(m => m.type === 'presence'), 'isolated roster')
    assert.deepEqual(isolated.players, [])
    await new Promise(resolve => setTimeout(resolve, 110))
    b.send({ type: 'pose', revision: 1, sequence: 3, pose: { ...pose, head: { ...head, position: [3, 1.6, 2] } } })
    await until(() => a.messages.find(m => m.type === 'presence' && m.players.some(p => p.sequence === 3)), 'newest pose')
    await new Promise(resolve => setTimeout(resolve, 110))
    b.send({ type: 'pose', revision: 1, sequence: 2, pose })
    b.send({ type: 'pose', revision: 2, sequence: 4, pose })
    b.send({ type: 'pose', revision: 1, sequence: 5, pose, id: roster.self })
    await new Promise(resolve => setTimeout(resolve, 250))
    const last = a.messages.filter(m => m.type === 'presence').at(-1)
    assert.equal(last.players[0].sequence, 3)
    // Lost tracking packets expire without disconnecting the peer, and the
    // next valid higher-sequence XR controller frame restores the roster.
    await until(() => a.messages.filter(m => m.type === 'presence').at(-1)?.players.length === 0, 'silent pose expires')
    const xr = { mode: 'xr', head, left: null, right: { position: [1.4, 1.2, 2], rotation: [0, 0, 0, 1] } }
    b.send({ type: 'pose', revision: 1, sequence: 4, pose: xr })
    const resumed = await until(() => a.messages.find(m => m.type === 'presence' && m.players.some(p => p.sequence === 4)), 'tracking resumes')
    assert.deepEqual(resumed.players[0].pose, xr)
    b.ws.terminate()
    await until(() => a.messages.filter(m => m.type === 'presence').at(-1)?.players.length === 0, 'peer leaves')
    appearanceOverrides.set(2, '#fedcba')
    const rejoined = await run.connect(await run.ticket(2))
    await until(() => revision(rejoined, 1), 'updated avatar joined')
    rejoined.send({ type: 'pose', revision: 1, sequence: 1, pose })
    const updated = await until(() => a.messages.find(m => m.type === 'presence' && m.players.some(p => p.appearance?.skin === '#fedcba')), 'updated account appearance')
    assert.notEqual(updated.players[0].id, roster.players[0].id)
    rejoined.ws.terminate()
    await until(() => a.messages.filter(m => m.type === 'presence').at(-1)?.players.length === 0, 'updated avatar leaves')
    appearanceOverrides.set(2, 'invalid')
    const fallback = await run.connect(await run.ticket(2))
    await until(() => revision(fallback, 1), 'generic avatar joined')
    fallback.send({ type: 'pose', revision: 1, sequence: 1, pose })
    const generic = await until(() => a.messages.find(m => m.type === 'presence' && m.players.some(p => !p.appearance)), 'invalid appearance withheld')
    assert.deepEqual(Object.keys(generic.players[0]).sort(), ['id', 'pose', 'sequence'])
  } finally {
    appearanceOverrides.delete(2)
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('live account appearance refresh keeps peer identity and withholds malformed updates', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-avatar-refresh-'))
  const run = await launch(root, undefined, undefined, 1000)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const a = await run.connect(await run.ticket(1))
    const b = await run.connect(await run.ticket(2))
    for (const peer of [a, b]) await until(() => revision(peer, 1), 'joined')
    const pose = { mode: 'desktop', head: { position: [1, 1.6, 2], rotation: [0, 0, 0, 1] }, left: null, right: null }
    let sequence = 0
    const send = () => { for (const peer of [a, b]) peer.send({ type: 'pose', revision: 1, sequence: ++sequence, pose }) }
    const tracking = setInterval(send, 120)
    try {
      send()
      const first = await until(() => a.messages.find(m => m.type === 'presence' && m.players.some(p => p.appearance?.skin === '#abcdef')), 'initial appearance')
      const id = first.players[0].id
      const pieces = { top: 'tailcoat', bottom: 'skirt', footwear: 'boots', headwear: 'top-hat' }
      costumeOverrides.set(2, pieces)
      const costumed = await until(() => a.messages.find(m => m.type === 'presence' && m.players.some(p => p.appearance?.pieces?.headwear === 'top-hat')), 'live costume refresh')
      assert.equal(costumed.players[0].id, id)
      assert.deepEqual(costumed.players[0].appearance.pieces, pieces)
      appearanceOverrides.set(2, '#fedcba')
      const updated = await until(() => a.messages.find(m => m.type === 'presence' && m.players.some(p => p.appearance?.skin === '#fedcba')), 'live appearance')
      assert.equal(updated.players[0].id, id)
      appearanceOverrides.set(2, 'invalid')
      const fallback = await until(() => a.messages.find(m => m.type === 'presence' && m.players.some(p => p.id === id && !p.appearance)), 'invalid refresh withheld')
      assert.deepEqual(Object.keys(fallback.players[0]).sort(), ['id', 'pose', 'sequence'])
    } finally { clearInterval(tracking) }
  } finally {
    costumeOverrides.delete(2)
    appearanceOverrides.delete(2)
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('movable objects have exclusive leases, collision and durable revision authority', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-interaction-'))
  const run = await launch(root)
  try {
    const room = draft()
    const actor = (id: string, x: number, interaction: string) => ({
      id, kind: 'character', asset: null, characterId: 9,
      transform: { position: [x, 0.8, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] },
      collision: true, interaction,
    })
    room.scene.objects = [actor('movable', 0, 'move'), actor('obstacle', 5, 'inspect')] as any
    assert.equal((await run.post('/rooms', 1, room)).status, 201)
    const owner = await run.connect(await run.ticket(1))
    const editor = await run.connect(await run.ticket(2))
    const viewer = await run.connect(await run.ticket(3))
    for (const peer of [owner, editor, viewer]) await until(() => revision(peer, 1), 'joined')
    const hold = { type: 'hold', objectId: 'movable', baseRevision: 1 }
    viewer.send(hold)
    await until(() => viewer.messages.find(m => m.code === 'forbidden'), 'viewer denied')
    owner.send(hold)
    await until(() => owner.messages.find(m => m.type === 'held'), 'owner hold')
    editor.send(hold)
    await until(() => editor.messages.find(m => m.code === 'conflict'), 'exclusive lease')
    owner.send({ type: 'move', objectId: 'movable', baseRevision: 1, position: [5, 0.8, 0] })
    await until(() => owner.messages.find(m => m.code === 'conflict'), 'collision')
    owner.send({ type: 'move', objectId: 'movable', baseRevision: 1, position: [-4, 0.8, 0] })
    const changed = await until(() => revision(editor, 2), 'durable move')
    assert.deepEqual(changed.scene.objects[0].transform.position, [-4, 0.8, 0])
    assert.deepEqual(await until(() => revision(viewer, 2), 'viewer update'), changed)
    const beforeStale = owner.messages.length
    owner.send({ type: 'move', objectId: 'movable', baseRevision: 1, position: [-5, 0.8, 0] })
    await until(() => owner.messages.slice(beforeStale).find(m => m.code === 'conflict'), 'stale lease rejected after durable move')
    editor.send({ ...hold, baseRevision: 2 })
    await until(() => editor.messages.find(m => m.type === 'held'), 'new revision lease')
    editor.ws.terminate()
    await new Promise(resolve => setTimeout(resolve, 100))
    owner.send({ ...hold, baseRevision: 2 })
    await until(() => owner.messages.find(m => m.type === 'held' && m.revision === 2), 'disconnect releases')
  } finally {
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('room sky is an owner-only, validated environment change that every member receives', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-sky-'))
  let run = await launch(root)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const owner = await run.connect(await run.ticket(1))
    const editor = await run.connect(await run.ticket(2))
    const viewer = await run.connect(await run.ticket(3))
    for (const peer of [owner, editor, viewer]) await until(() => revision(peer, 1), 'joined')
    const sky = { version: 1, preset: 'tunnel', seed: 7, reactive: true, intensity: 0.4, follow: { music: true, video: false } }
    editor.send({ type: 'sky', baseRevision: 1, sky })
    await until(() => editor.messages.find(m => m.scope === 'sky' && m.code === 'forbidden'), 'editor cannot set the room sky')
    viewer.send({ type: 'sky', baseRevision: 1, sky })
    await until(() => viewer.messages.find(m => m.scope === 'sky' && m.code === 'forbidden'), 'viewer cannot set the room sky')
    owner.send({ type: 'sky', baseRevision: 1, sky: { ...sky, preset: 'lava' } })
    await until(() => owner.messages.find(m => m.scope === 'sky' && m.code === 'invalid'), 'unknown preset refused')
    await new Promise(resolve => setTimeout(resolve, 20))
    owner.send({ type: 'sky', baseRevision: 1, sky: { version: 2 } })
    await until(() => owner.messages.filter(m => m.scope === 'sky' && m.code === 'invalid').length >= 2, 'unknown version refused')
    await new Promise(resolve => setTimeout(resolve, 20))
    owner.send({ type: 'sky', baseRevision: 1, sky, extra: true })
    await until(() => owner.messages.filter(m => m.scope === 'sky' && m.code === 'invalid').length >= 3, 'extra fields refused')
    await new Promise(resolve => setTimeout(resolve, 20))
    owner.send({ type: 'sky', baseRevision: 1, sky })
    const changed = await until(() => revision(viewer, 2), 'viewer receives the new sky')
    assert.deepEqual(changed.scene.environment, { background: '#123456', ambient: 0.5, sky })
    assert.deepEqual(changed.scene.objects, [])
    assert.equal(changed.authoredBy, 1)
    await until(() => revision(editor, 2), 'editor receives the new sky')
    owner.send({ type: 'sky', baseRevision: 1, sky: { ...sky, preset: 'day' } })
    await until(() => owner.messages.find(m => m.scope === 'sky' && m.code === 'conflict'), 'stale revision refused')
    // The sky survives a restart, and an ordinary commit keeps it.
    await run.service.close()
    run = await launch(root)
    const back = await run.connect(await run.ticket(2))
    const kept = await until(() => revision(back, 2), 'sky is durable')
    assert.equal(kept.scene.environment.sky.preset, 'tunnel')
    back.send({ type: 'commit', edit: edit(kept, 'Renamed') })
    const renamed = await until(() => revision(back, 3), 'later commit')
    assert.deepEqual(renamed.scene.environment.sky, sky)
  } finally {
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('character step uses authorized lease, bounded swept movement and replicated revision', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-character-step-'))
  const run = await launch(root)
  try {
    const room = draft()
    room.scene.objects = [{ id: 'npc', kind: 'character', asset: null, characterId: 9,
      transform: { position: [0, 0.8, 0], rotation: [0, 0, 0, 1], scale: [0.1, 0.1, 0.1] },
      collision: true, interaction: 'move' }, { id: 'obstacle', kind: 'character', asset: null, characterId: 9,
      transform: { position: [0, 0.8, -0.5], rotation: [0, 0, 0, 1], scale: [0.1, 0.1, 0.1] },
      collision: true, interaction: 'none' }] as any
    assert.equal((await run.post('/rooms', 1, room)).status, 201)
    const owner = await run.connect(await run.ticket(1))
    const viewer = await run.connect(await run.ticket(3))
    for (const peer of [owner, viewer]) await until(() => revision(peer, 1), 'joined')
    const step = { type: 'character-step', objectId: 'npc', baseRevision: 1, position: [1, 0.8, 0] }
    viewer.send(step)
    await until(() => viewer.messages.find(m => m.scope === 'interaction' && m.code === 'forbidden'), 'viewer denied')
    owner.send(step)
    await until(() => owner.messages.find(m => m.scope === 'interaction' && m.code === 'conflict'), 'lease required')
    owner.send({ type: 'hold', objectId: 'npc', baseRevision: 1 })
    await until(() => owner.messages.find(m => m.type === 'held'), 'hold')
    let before = owner.messages.length
    owner.send({ ...step, position: [0, 0.8, -1] })
    await until(() => owner.messages.slice(before).find(m => m.code === 'conflict'), 'swept obstacle')
    before = owner.messages.length
    owner.send({ ...step, position: [2, 0.8, 0] })
    await until(() => owner.messages.slice(before).find(m => m.code === 'invalid'), 'step too long')
    owner.send(step)
    const updated = await until(() => revision(viewer, 2), 'replicated step')
    assert.deepEqual(updated.scene.objects[0].transform.position, [1, 0.8, 0])
    assert.ok(Math.abs(updated.scene.objects[0].transform.rotation[1] + Math.SQRT1_2) < 1e-9)
    assert.deepEqual(await until(() => revision(owner, 2), 'owner revision'), updated)
  } finally {
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('private text uses authenticated sender, revalidates recipients, bounds traffic and never replays', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-chat-'))
  let run = await launch(root)
  const nonce = 'a'.repeat(32)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    assert.equal((await run.post('/rooms', 1, draft(OTHER))).status, 201)
    const owner = await run.connect(await run.ticket(1))
    const editor = await run.connect(await run.ticket(2))
    const viewer = await run.connect(await run.ticket(3))
    const other = await run.connect(await run.ticket(1, OTHER))
    for (const peer of [owner, editor, viewer, other]) await until(() => revision(peer, 1), 'joined')
    viewer.send({ type: 'chat-send', nonce, text: 'private hello', senderId: 1 })
    await until(() => viewer.messages.find(m => m.scope === 'chat' && m.code === 'invalid'), 'spoof rejected')
    viewer.send({ type: 'chat-send', nonce, text: '  private hello  ' })
    const receipt = await until(() => viewer.messages.find(m => m.type === 'chat-ack'), 'chat receipt')
    assert.equal(receipt.nonce, nonce)
    const frame = await until(() => owner.messages.find(m => m.type === 'chat'), 'owner receives')
    assert.equal(frame.senderId, 3)
    assert.equal(frame.roomId, ROOM)
    assert.equal(frame.text, 'private hello')
    assert.deepEqual(await until(() => editor.messages.find(m => m.type === 'chat'), 'editor receives'), frame)
    assert.equal(other.messages.some(m => m.type === 'chat'), false)
    viewer.send({ type: 'chat-send', nonce, text: 'too fast' })
    await until(() => viewer.messages.find(m => m.scope === 'chat' && m.code === 'conflict'), 'rate limit')
    owner.send({ type: 'chat-send', nonce, text: 'x'.repeat(501) })
    await until(() => owner.messages.find(m => m.scope === 'chat' && m.code === 'invalid'), 'oversized denied')
    allowed.delete(2)
    owner.send({ type: 'chat-send', nonce, text: 'not for revoked user' })
    await until(() => owner.messages.find(m => m.type === 'chat-ack'), 'revalidated delivery')
    await until(() => editor.ws.readyState === WebSocket.CLOSED, 'revoked recipient closed')
    assert.equal(editor.messages.some(m => m.text === 'not for revoked user'), false)
    assert.equal(other.messages.some(m => m.type === 'chat'), false)
    await run.service.close()
    run = await launch(root)
    const rejoined = await run.connect(await run.ticket(1))
    await until(() => revision(rejoined, 1), 'restart')
    assert.equal(rejoined.messages.some(m => m.type === 'chat'), false)
  } finally {
    allowed.add(2)
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})


test('shared media is room scoped, opt-in, revisioned and independently authorized', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-shared-media-'))
  const files = join(root, 'media')
  const rooms = join(root, 'rooms')
  await mkdir(files); await mkdir(rooms)
  await writeFile(join(files, 'sound.mp3'), 'ID3fixture')
  const adapter = kindRobotsAdapter('https://kr.example.test', mockFetch)
  const media = await PrivateMediaCatalog.create({ identity: adapter, idKey: Buffer.alloc(32, 31),
    roots: [{ id: 'music', label: 'Music', root: files, enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['audio'] }] })
  const track = (await media.browse(identity(1), 'music')).items[0]!
  const run = await launch(rooms, media)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    assert.equal((await run.post('/rooms', 1, draft(OTHER))).status, 201)
    const owner = await run.connect(await run.ticket(1))
    const editor = await run.connect(await run.ticket(2))
    const viewer = await run.connect(await run.ticket(3))
    const other = await run.connect(await run.ticket(1, OTHER))
    for (const peer of [owner, editor, viewer, other]) await until(() => revision(peer, 1), 'join')
    viewer.send({ type: 'media-create', item: { libraryId: 'music', itemId: track.id } })
    await until(() => viewer.messages.find(m => m.scope === 'media' && m.code === 'forbidden'), 'viewer denied')
    owner.send({ type: 'media-create', item: { libraryId: 'music', itemId: track.id } })
    const first = await until(() => owner.messages.find(m => m.type === 'media-state'), 'media created')
    assert.equal(first.playing, false)
    assert.equal(first.position, 0)
    const sessionId = first.sessionId
    const invitation = await until(() => editor.messages.find(m => m.type === 'media-invite'), 'editor invited')
    assert.deepEqual(Object.keys(invitation).sort(), ['sessionId', 'type'])
    assert.equal(editor.messages.some(m => m.type === 'media-state'), false)
    assert.equal(viewer.messages.some(m => m.type === 'media-invite'), false)
    assert.equal(other.messages.some(m => m.type === 'media-invite'), false)
    viewer.send({ type: 'media-join', sessionId })
    await until(() => viewer.messages.find(m => m.type === 'media-ended'), 'unauthorized recipient denied')
    editor.send({ type: 'media-join', sessionId })
    await until(() => editor.messages.find(m => m.type === 'media-state'), 'opt in')
    owner.send({ type: 'media-sync', sessionId })
    const eligible = await until(() => owner.messages.find(m => m.type === 'media-transfer-options'), 'eligible editors')
    const editorPeer = editor.messages.find(m => m.type === 'media-self').peerId
    assert.deepEqual(eligible.options, [{ peerId: editorPeer, userId: 2 }])
    assert.equal(viewer.messages.some(m => m.type === 'media-transfer-options'), false)
    assert.equal(other.messages.some(m => m.type === 'media-transfer-options'), false)
    editor.send({ type: 'media-sync', sessionId })
    await until(() => editor.messages.filter(m => m.type === 'media-state').length >= 2, 'guest sync')
    assert.equal(editor.messages.some(m => m.type === 'media-transfer-options'), false)
    editor.send({ type: 'media-control', sessionId, revision: 1, action: 'play' })
    await until(() => editor.messages.find(m => m.scope === 'media' && m.code === 'forbidden'), 'guest control denied')
    owner.send({ type: 'media-control', sessionId, revision: 1, action: 'seek', position: 12 })
    const second = await until(() => editor.messages.find(m => m.type === 'media-state' && m.revision === 2), 'seek shared')
    assert.equal(second.position, 12)
    owner.send({ type: 'media-control', sessionId, revision: 1, action: 'play' })
    await until(() => owner.messages.find(m => m.scope === 'media' && m.code === 'conflict'), 'stale revision denied')
    owner.send({ type: 'media-control', sessionId, revision: 2, action: 'transfer', peerId: '0'.repeat(32) })
    await until(() => owner.messages.find(m => m.scope === 'media' && m.code === 'forbidden'), 'unknown target denied')
    // A late joiner must opt in anew; no automatic state or playback.
    const late = await run.connect(await run.ticket(2))
    await until(() => late.messages.find(m => m.type === 'media-invite'), 'late invitation')
    assert.equal(late.messages.some(m => m.type === 'media-state'), false)
    late.send({ type: 'media-join', sessionId })
    await until(() => late.messages.find(m => m.type === 'media-state' && m.revision === 2), 'late state')
    owner.send({ type: 'media-control', sessionId, revision: 2, action: 'transfer', peerId: editorPeer })
    await until(() => editor.messages.find(m => m.type === 'media-state' && m.revision === 3 &&
      m.hostPeerId === editorPeer), 'eligible editor became host')
    editor.ws.close()
    await until(() => owner.messages.find(m => m.type === 'media-ended'), 'host departure ends media')
    assert.equal(viewer.messages.some(m => m.type === 'media-state'), false)
    assert.equal(other.messages.some(m => m.type === 'media-state'), false)
  } finally {
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})


test('shared slideshow: the host shows another photo and members follow', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-shared-slides-'))
  const photos = join(root, 'photos'), other = join(root, 'other'), rooms = join(root, 'rooms')
  await mkdir(photos); await mkdir(other); await mkdir(rooms)
  const png = (tag: string) => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from(tag)])
  await writeFile(join(photos, 'a.png'), png('first'))
  await writeFile(join(photos, 'b.png'), png('second'))
  await writeFile(join(other, 'c.png'), png('other'))
  const adapter = kindRobotsAdapter('https://kr.example.test', mockFetch)
  const media = await PrivateMediaCatalog.create({ identity: adapter, idKey: Buffer.alloc(32, 33),
    roots: [{ id: 'photos', label: 'Photos', root: photos, enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['image'] },
    { id: 'other', label: 'Other', root: other, enabled: true, allowedUserIds: [1, 2],
      classification: 'reviewed-general', kinds: ['image'] }] })
  const items = (await media.browse(identity(1), 'photos')).items
  const first = items.find(i => i.name === 'a.png')!, second = items.find(i => i.name === 'b.png')!
  const elsewhere = (await media.browse(identity(1), 'other')).items[0]!
  const run = await launch(rooms, media)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const owner = await run.connect(await run.ticket(1))
    const editor = await run.connect(await run.ticket(2))
    for (const peer of [owner, editor]) await until(() => revision(peer, 1), 'join')
    owner.send({ type: 'media-create', item: { libraryId: 'photos', itemId: first.id } })
    const created = await until(() => owner.messages.find(m => m.type === 'media-state'), 'photo session')
    assert.equal(created.kind, 'image')
    const sessionId = created.sessionId
    await until(() => editor.messages.find(m => m.type === 'media-invite'), 'editor invited')
    editor.send({ type: 'media-join', sessionId })
    await until(() => editor.messages.find(m => m.type === 'media-state'), 'editor joined')
    editor.send({ type: 'media-control', sessionId, revision: 1, action: 'show', item: { libraryId: 'photos', itemId: second.id } })
    await until(() => editor.messages.find(m => m.scope === 'media' && m.code === 'forbidden'), 'guest cannot change photos')
    owner.send({ type: 'media-control', sessionId, revision: 1, action: 'show', item: { libraryId: 'other', itemId: elsewhere.id } })
    await until(() => owner.messages.find(m => m.scope === 'media' && m.code === 'forbidden'), 'other library refused')
    owner.send({ type: 'media-control', sessionId, revision: 1, action: 'show', item: { libraryId: 'photos', itemId: 'f'.repeat(64) } })
    await until(() => owner.messages.filter(m => m.scope === 'media' && m.code === 'forbidden').length >= 2, 'unknown photo refused')
    owner.send({ type: 'media-control', sessionId, revision: 1, action: 'show', item: { libraryId: 'photos', itemId: second.id } })
    const shown = await until(() => editor.messages.find(m => m.type === 'media-state' && m.revision === 2), 'member follows')
    assert.deepEqual(shown.item, { libraryId: 'photos', itemId: second.id })
    owner.send({ type: 'media-control', sessionId, revision: 1, action: 'show', item: { libraryId: 'photos', itemId: first.id } })
    await until(() => owner.messages.find(m => m.scope === 'media' && m.code === 'conflict'), 'stale step refused')
  } finally {
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})
test('voice signaling requires same-room explicit consent and removes departed peers', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-voice-'))
  const run = await launch(root)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    assert.equal((await run.post('/rooms', 1, draft(OTHER))).status, 201)
    const owner = await run.connect(await run.ticket(1))
    const viewer = await run.connect(await run.ticket(3))
    const foreign = await run.connect(await run.ticket(1, OTHER))
    for (const client of [owner, viewer, foreign]) await until(() => revision(client, 1), 'join')
    owner.send({ type: 'voice-join' })
    const first = await until(() => owner.messages.find(m => m.type === 'voice-roster'), 'owner voice')
    assert.deepEqual(first.peers, [])
    assert.equal(viewer.messages.some(m => m.type === 'voice-roster'), false)
    foreign.send({ type: 'voice-join' })
    const outsider = await until(() => foreign.messages.find(m => m.type === 'voice-roster'), 'other voice')
    assert.deepEqual(outsider.peers, [])
    const signal = { kind: 'offer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
    owner.send({ type: 'voice-signal', to: outsider.self, signal })
    await until(() => owner.messages.find(m => m.scope === 'voice' && m.code === 'forbidden'), 'cross-room denial')
    viewer.send({ type: 'voice-join' })
    const second = await until(() => viewer.messages.find(m => m.type === 'voice-roster'), 'viewer voice')
    assert.deepEqual(second.peers, [first.self])
    await until(() => owner.messages.find(m => m.type === 'voice-roster' && m.peers.includes(second.self)), 'owner roster updated')
    const [from, to, fromId, toId] = first.self < second.self
      ? [owner, viewer, first.self, second.self] : [viewer, owner, second.self, first.self]
    from.send({ type: 'voice-signal', to: toId, signal })
    const incoming = await until(() => to.messages.find(m => m.type === 'voice-signal'), 'direct offer')
    assert.deepEqual(incoming, { type: 'voice-signal', roomId: ROOM, from: fromId, signal })
    to.send({ type: 'voice-signal', to: fromId, signal: { ...signal, kind: 'answer' } })
    await until(() => from.messages.find(m => m.type === 'voice-signal'), 'direct answer')
    assert.equal(foreign.messages.some(m => m.type === 'voice-signal'), false)
    viewer.send({ type: 'voice-leave' })
    await until(() => owner.messages.find(m => m.type === 'voice-left' && m.peerId === second.self), 'leave delivered')
    assert.equal(foreign.messages.some(m => m.type === 'voice-left'), false)
  } finally {
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})


test('Art Sorter handoff is current human Admin only and returns no archive data', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-art-sorter-'))
  const run = await launch(root)
  const path = '/rooms/' + ROOM + '/art-sorter'
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const result = await run.post(path, 1)
    assert.equal(result.status, 200)
    assert.deepEqual(await result.json(), { destination: 'art-sorter' })
    assert.equal(result.headers.get('cache-control'), 'no-store')
    for (const actor of [2, 3, 4]) assert.equal((await run.post(path, actor)).status, 403)
    assert.equal((await run.post(path, 1, { url: 'https://foreign.test' })).status, 400)
    assert.equal((await run.post(path, 1, {}, 'https://foreign.test')).status, 403)
    assert.equal((await run.post('/rooms/' + OTHER + '/art-sorter', 1)).status, 404)
    active.delete(1)
    assert.equal((await run.post(path, 1)).status, 403)
  } finally {
    active.add(1)
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})


test('HTTP manifestation authoring reuses room auth and persists without activating layout', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-manifestation-http-'))
  let run = await launch(root)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const m = buildNexusPortLayouts(ROOM)[0]!.manifestation
    const path = '/rooms/' + ROOM + '/manifestation-'
    const input = { baseRoomRevision: 1, manifestation: m }
    assert.equal((await run.post(path + 'publish', 3, input)).status, 403)
    assert.equal((await run.post(path + 'publish', 2, input)).status, 201)
    assert.equal((await run.post(path + 'publish', 1, input)).status, 409)
    assert.equal((await run.post(path + 'read', 4, { id: m.id, revision: 1 })).status, 403)
    await run.service.close()
    run = await launch(root)
    const hidden = buildNexusPortLayouts(ROOM)[1]!.manifestation
    hidden.scene.objects.push({ id: 'restricted', kind: 'character', characterId: 9, asset: null,
      transform: { ...hidden.scene.spawn, scale: [1, 1, 1] }, collision: false, interaction: 'inspect' })
    assert.equal((await run.post(path + 'publish', 1, { baseRoomRevision: 1, manifestation: hidden })).status, 201)
    // An outsider cannot enumerate even the existence of layouts.
    assert.equal((await run.post(path + 'list', 4)).status, 403)
    const listed = await run.post(path + 'list', 3)
    assert.equal(listed.status, 200)
    const inventory = await listed.json()
    assert.equal(inventory.roomRevision, 1)
    assert.equal(inventory.items.length, 2)
    assert.deepEqual(inventory.items.find((x: any) => x.id === m.id), { id: m.id, revision: 1, styleKit: m.styleKit })
    allowedCharacters.delete(3)
    try {
      const restrictedList = await run.post(path + 'list', 3)
      assert.equal(restrictedList.status, 200)
      assert.deepEqual((await restrictedList.json()).items, [{ id: m.id, revision: 1, styleKit: m.styleKit }])
      assert.equal((await run.post(path + 'preview', 3, { baseRoomRevision: 1, id: hidden.id, revision: 1 })).status, 403)
    } finally { allowedCharacters.add(3) }
    const preview = await run.post(path + 'preview', 3, { baseRoomRevision: 1, id: m.id, revision: 1 })
    assert.equal(preview.status, 200)
    assert.deepEqual(await preview.json(), { roomRevision: 1, manifestation: m })
    assert.equal((await run.post(path + 'preview', 3, { baseRoomRevision: 2, id: m.id, revision: 1 })).status, 409)
    assert.equal((await run.post(path + 'preview', 4, { baseRoomRevision: 1, id: m.id, revision: 1 })).status, 403)
    assert.equal((await run.post(path + 'preview', 3, { baseRoomRevision: 1, id: m.id, revision: 1, activate: true })).status, 400)
    const response = await run.post(path + 'read', 3, { id: m.id, revision: 1 })
    assert.equal(response.status, 200)
    assert.deepEqual((await response.json()).record.manifestation, m)
    const peer = await run.connect(await run.ticket(1))
    const snapshot = await until(() => revision(peer, 1), 'native room remains unchanged')
    assert.deepEqual(snapshot.scene, draft().scene)
    peer.send({ type: 'commit', edit: { ...edit(snapshot, 'Private'), access: { ownerId: 1, editors: [2], viewers: [] } } })
    await until(() => revision(peer, 2), 'room ACL updated')
    assert.equal((await run.post(path + 'read', 3, { id: m.id, revision: 1 })).status, 403)
    assert.equal((await run.post(path + 'list', 3)).status, 403)
    assert.equal((await run.post(path + 'preview', 3, { baseRoomRevision: 2, id: m.id, revision: 1 })).status, 403)
    assert.equal((await run.post(path + 'preview', 1, { baseRoomRevision: 1, id: m.id, revision: 1 })).status, 409)
  } finally { await run.service.close(); await rm(root, { recursive: true, force: true }) }
})

 test('Sprint run issuance reuses room authorization and rejects early or forged submissions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-sprint-'))
  const run = await launch(root)
  const cmd = { seconds: 30, difficulty: 'competitive', stance: 'seated', partition: { device: 'desktop', reach: 'compact', height: 'low', hand: 'both' } }
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    assert.equal((await run.post('/rooms', 1, draft(OTHER))).status, 201)
    assert.equal((await run.post('/rooms/' + OTHER + '/sprint-start', 1, cmd)).status, 403)
    assert.equal((await run.post('/rooms/' + ROOM + '/sprint-start', 4, cmd)).status, 403)
    assert.equal((await run.post('/rooms/' + ROOM + '/sprint-start', 1, { ...cmd, seed: 99 })).status, 400)
    const started = await run.post('/rooms/' + ROOM + '/sprint-start', 3, cmd)
    assert.equal(started.status, 201)
    const issued = await started.json()
    assert.equal(issued.ranked, false)
    assert.equal((await run.post('/rooms/' + ROOM + '/sprint-submit', 2, { runId: issued.runId, shots: [] })).status, 403)
    assert.equal((await run.post('/rooms/' + ROOM + '/sprint-submit', 3, { runId: issued.runId, shots: [] })).status, 409)
    assert.equal((await run.post('/rooms/' + ROOM + '/sprint-start', 3, cmd)).status, 409)
  } finally { await run.service.close(); await rm(root, { recursive: true, force: true }) }
})

 test('verified personal best is private, durable, and not accepted from client scores', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-sprint-best-'))
  let now = 1000
  let run = await launch(root, undefined, () => now)
  const cmd = { seconds: 30, difficulty: 'competitive', stance: 'seated', partition: { device: 'desktop', reach: 'compact', height: 'low', hand: 'both' } }
  const path = '/rooms/' + ROOM
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    assert.deepEqual(await (await run.post(path + '/sprint-best', 3, cmd)).json(), { personalBest: null })
    const issued = await (await run.post(path + '/sprint-start', 3, cmd)).json()
    now += 30000
    assert.equal((await run.post(path + '/sprint-submit', 3, { runId: issued.runId, shots: [], score: 99999 })).status, 400)
    const receipt = { runId: issued.runId, shots: [] }
    const response = await run.post(path + '/sprint-submit', 3, receipt)
    assert.equal(response.status, 200)
    const result = await response.json()
    assert.deepEqual(result.personalBest, result.result)
    assert.deepEqual(await (await run.post(path + '/sprint-submit', 3, receipt)).json(), result)
    assert.deepEqual(await (await run.post(path + '/sprint-best', 2, cmd)).json(), { personalBest: null })
    assert.equal((await run.post(path + '/sprint-best', 4, cmd)).status, 403)
    await run.service.close()
    run = await launch(root, undefined, () => now)
    assert.deepEqual(await (await run.post(path + '/sprint-best', 3, cmd)).json(), { personalBest: result.result })
    assert.equal((await run.post(path + '/sprint-submit', 3, receipt)).status, 403)
  } finally { await run.service.close(); await rm(root, { recursive: true, force: true }) }
})

 test('private ranking is run-bound, opt-in, withdrawable and retry-safe',async()=>{
  const root=await mkdtemp(join(tmpdir(),'holodeck-sprint-ranked-'))
  let now=1000
  const run=await launch(root,undefined,()=>now)
  const cmd={seconds:30,difficulty:'competitive',stance:'seated',partition:{device:'desktop',reach:'compact',height:'low',hand:'both'}}
  const path='/rooms/'+ROOM
  try{
    assert.equal((await run.post('/rooms',1,draft())).status,201)
    const issued=await (await run.post(path+'/sprint-start',3,{...cmd,ranked:true})).json()
    assert.equal(issued.ranked,true)
    now+=30000
    const receipt={runId:issued.runId,shots:[]}
    const accepted=await (await run.post(path+'/sprint-submit',3,receipt)).json()
    assert.equal(accepted.ranked,true)
    const rows=await (await run.post(path+'/sprint-leaderboard',2,cmd)).json()
    assert.equal(rows.rows.length,1); assert.equal(rows.rows[0].self,false)
    assert.equal((await run.post(path+'/sprint-leaderboard',4,cmd)).status,403)
    assert.equal((await run.post(path+'/sprint-withdraw',3,cmd)).status,200)
    assert.equal((await (await run.post(path+'/sprint-submit',3,receipt)).json()).ranked,false)
    assert.deepEqual(await (await run.post(path+'/sprint-leaderboard',2,cmd)).json(),{rows:[]})
    const next=await (await run.post(path+'/sprint-start',3,cmd)).json()
    assert.equal((await run.post(path+'/sprint-cancel',3,{runId:next.runId})).status,200)
    assert.equal((await run.post(path+'/sprint-start',3,cmd)).status,201)
  }finally{await run.service.close();await rm(root,{recursive:true,force:true})}
})


test('private manifestation socket admission is single-use, isolated and invalidated by current room revision', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-private-preview-'))
  const run = await launch(root)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const m = buildNexusPortLayouts(ROOM)[0]!.manifestation
    const path = '/rooms/' + ROOM + '/manifestation-'
    assert.equal((await run.post(path + 'publish', 1, { baseRoomRevision: 1, manifestation: m })).status, 201)
    const request = { baseRoomRevision: 1, id: m.id, revision: 1 }
    assert.equal((await run.post(path + 'ticket', 4, request)).status, 403)
    assert.equal((await run.post(path + 'ticket', 3, { ...request, instanceId: 'shared' })).status, 400)
    assert.equal((await run.post(path + 'ticket', 3, { ...request, baseRoomRevision: 2 })).status, 409)
    const token = (await (await run.post(path + 'ticket', 3, request)).json()).ticket
    const preview = await run.connect(token)
    const frame = await until(() => preview.messages.find(x => x.type === 'manifestation-preview-snapshot'), 'private preview')
    assert.deepEqual(frame.manifestation, m)
    assert.equal(frame.roomRevision, 1)
    assert.match(frame.instanceId, /^[0-9a-f]{32}$/)
    const replay = await run.connect(token)
    await until(() => replay.ws.readyState === WebSocket.CLOSED, 'preview replay denied')
    const native = await run.connect(await run.ticket(1))
    const original = await until(() => revision(native, 1), 'native join')
    assert.deepEqual(original.scene, draft().scene)
    preview.send({ type: 'chat-send', text: 'must not enter native room', nonce: 'test' })
    await until(() => preview.messages.find(x => x.code === 'forbidden'), 'preview command denied')
    preview.send({ type: 'sync' })
    await until(() => preview.messages.filter(x => x.type === 'manifestation-preview-snapshot').length === 2, 'private resync')
    assert.equal(preview.messages.at(-1).instanceId, frame.instanceId)
    assert.equal(native.messages.some(x => x.type === 'chat' || x.type === 'manifestation-preview-snapshot'), false)
    native.send({ type: 'commit', edit: edit(original, 'New revision') })
    await until(() => revision(native, 2), 'native revision changed')
    await until(() => preview.ws.readyState === WebSocket.CLOSED, 'stale preview ended')
    assert.equal(preview.messages.some(x => x.type === 'revision' || x.type === 'presence' || x.type === 'media-self'), false)
    assert.equal((await run.post(path + 'ticket', 3, request)).status, 409)
  } finally { await run.service.close(); await rm(root, { recursive: true, force: true }) }
})

test('private avatar account route uses only authenticated account and upstream CAS', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-avatar-account-'))
  const initial = { body: 'default', skin: '#123456', hair: '#123456', outfit: '#456789', gloves: '#abcdef' }
  const rows = new Map<number, { revision: number; appearance: typeof initial }>()
  const identityAdapter = kindRobotsAdapter('https://kr.example.test', async (input, init) => {
    if (new URL(String(input)).pathname !== '/api/users/me/holodeck-avatar') return mockFetch(input, init)
    const actor = Number(new Headers(init?.headers).get('authorization')?.split('.').at(-1))
    if (actor !== 1 && actor !== 2) return Response.json({ success: false }, { status: 403 })
    let row = rows.get(actor) ?? { revision: 0, appearance: initial }
    if (init?.method === 'PUT') {
      const update = JSON.parse(String(init.body))
      if (update.baseRevision !== row.revision) return Response.json({ success: false }, { status: 409 })
      row = { revision: row.revision + 1, appearance: update.appearance ?? initial }
      rows.set(actor, row)
    }
    return Response.json({ success: true, data: { version: 1, ...row } })
  })
  const service = createRoomService({ root, origins: [origin], identity: identityAdapter })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const post = (actor: number, body: unknown, from = origin) => fetch('http://127.0.0.1:' + address.port + '/account/avatar', {
      method: 'POST', headers: { Origin: from, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const load = { action: 'load' }
    const savedAppearance = { ...initial, outfit: '#112233' }
    const save = { action: 'save', update: { baseRevision: 0, appearance: savedAppearance } }
    assert.equal((await post(4, load)).status, 403)
    assert.equal((await post(1, load, 'https://foreign.test')).status, 403)
    assert.equal((await post(1, { ...load, userId: 2 })).status, 400)
    const saved = await post(1, save)
    assert.equal(saved.status, 200)
    assert.equal(saved.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await saved.json(), { version: 1, revision: 1, appearance: savedAppearance })
    assert.equal((await post(1, save)).status, 409)
    assert.equal((await (await post(2, load)).json()).revision, 0)
    assert.deepEqual(await (await post(1, load)).json(), { version: 1, revision: 1, appearance: savedAppearance })
    const reset = await post(1, { action: 'save', update: { baseRevision: 1, appearance: null } })
    assert.deepEqual(await reset.json(), { version: 1, revision: 2, appearance: initial })
    assert.equal((await post(2, { action: 'save', update: { baseRevision: 0, appearance: { ...initial, assetId: 'unknown' } } })).status, 400)
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('Kind Robots\' page may read private media with a sign-in, and nothing else here', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-media-origin-'))
  const page = 'https://kr.example.test'
  const seen: string[] = []
  const media = { libraryView: async (bearer: string) => { seen.push(bearer); return { libraries: [] } }, close() {} } as unknown as PrivateMediaCatalog
  const service = createRoomService({ root, origins: [origin], mediaOrigins: [page], media, identity: kindRobotsAdapter(page, mockFetch) })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const ask = (method: string, path: string, from: string, signedIn = true) => fetch('http://127.0.0.1:' + address.port + path, {
      method, headers: { Origin: from, ...(signedIn ? { Authorization: 'Bearer ' + identity(1) } : {}) } })
    const preflight = await ask('OPTIONS', '/media/libraries', page, false)
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('access-control-allow-origin'), page)
    assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true')
    assert.match(preflight.headers.get('access-control-allow-headers')!, /Authorization.*Range/)
    const listed = await ask('GET', '/media/libraries', page)
    assert.equal(listed.status, 200)
    assert.equal(listed.headers.get('access-control-allow-origin'), page)
    assert.deepEqual(seen, [identity(1)])
    assert.equal((await ask('GET', '/media/libraries', page, false)).status, 403, 'a sign-in is still needed')
    assert.equal((await ask('GET', '/media/libraries', 'https://foreign.test')).status, 403)
    for (const path of ['/rooms/list', '/account/avatar', '/media/playlists', '/media/preferences', '/media/gallery-configs', '/media/gallery-speed-tests', '/media/shared/x', '/media/librariesx'])
      assert.equal((await ask('OPTIONS', path, page, false)).status, 403, path + ' stays closed to it')
    assert.equal((await ask('OPTIONS', '/rooms/list', origin, false)).status, 204)
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('effect profiles are kept for each account, with revisions (resonance-worlds t-004)', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-effects-route-'))
  const service = createRoomService({ root, origins: [origin], identity: kindRobotsAdapter('https://kr.example.test', mockFetch) })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const post = (actor: number, body: unknown, from = origin) => fetch('http://127.0.0.1:' + address.port + '/account/effect-profiles', {
      method: 'POST', headers: { Origin: from, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    assert.ok([401, 403].includes((await post(9, { action: 'load' })).status), 'an unknown account')
    assert.equal((await post(1, { action: 'load' }, 'https://foreign.test')).status, 403)
    assert.equal((await post(1, { action: 'load', actorId: 2 })).status, 400)
    assert.deepEqual(await (await post(1, { action: 'load' })).json(), { actorId: 1, version: 1, revision: 0, current: {}, saved: [] })
    const save = { action: 'save', baseRevision: 0, current: { rooms: withPreset(DEFAULT_SETTINGS, 'rave') }, saved: [{ id: 'aaaaaaaa', name: 'Late', settings: DEFAULT_SETTINGS }] }
    const kept = await post(1, save)
    assert.equal(kept.status, 200); assert.equal((await kept.json()).revision, 1)
    assert.equal((await post(1, save)).status, 409, 'stale revision')
    assert.equal((await post(1, { ...save, baseRevision: 1, current: { rooms: { bass: 4 } } })).status, 400)
    assert.deepEqual((await (await post(1, { action: 'load' })).json()).saved, save.saved)
    assert.equal((await (await post(2, { action: 'load' })).json()).saved.length, 0, 'another account sees none')
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('the music worlds\' speed tests are kept for each account, and nothing else is taken (resonance-worlds t-025)', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-world-speed-'))
  const service = createRoomService({ root, origins: [origin], identity: kindRobotsAdapter('https://kr.example.test', mockFetch) })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const post = (actor: number, body: unknown, from = origin) => fetch('http://127.0.0.1:' + address.port + '/account/world-speed-tests', {
      method: 'POST', headers: { Origin: from, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const result = { version: 1, id: '00000000-0000-4000-8000-000000000001', at: '2026-01-01T00:00:00.000Z', build: 'abc1234', device: 'quest3', immersive: true, target: 72, own: 90, pixels: [1000, 1000], song: true, soft: false, reduced: false, corners: true, end: 'interrupted', steps: [] }
    assert.ok([401, 403].includes((await post(9, { action: 'load' })).status), 'an unknown account')
    assert.equal((await post(1, { action: 'load' }, 'https://foreign.test')).status, 403)
    assert.deepEqual(await (await post(1, { action: 'load' })).json(), { results: [] })
    assert.deepEqual(await (await post(1, { action: 'save', result })).json(), { results: [result] })
    for (const wrong of [{ action: 'save', result: { ...result, song: 'My own song' } }, { action: 'save', result, actorId: 2 }, { action: 'drop' }]) assert.equal((await post(1, wrong)).status, 400)
    assert.deepEqual(await (await post(1, { action: 'load' })).json(), { results: [result] })
    assert.deepEqual(await (await post(2, { action: 'load' })).json(), { results: [] }, 'another account sees none')
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('band songs route keeps each account\'s songs apart with revisions (t-111)', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-band-songs-'))
  const service = createRoomService({ root, origins: [origin], identity: kindRobotsAdapter('https://kr.example.test', mockFetch) })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const post = (actor: number, body: unknown, from = origin) => fetch('http://127.0.0.1:' + address.port + '/band/songs', {
      method: 'POST', headers: { Origin: from, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const song = defaultSong()
    assert.ok([401, 403].includes((await post(9, { action: 'load' })).status), 'an unknown account')
    assert.equal((await post(1, { action: 'load' }, 'https://foreign.test')).status, 403)
    assert.equal((await post(1, { action: 'load', actorId: 2 })).status, 400)
    assert.deepEqual(await (await post(1, { action: 'load' })).json(), { actorId: 1, version: 1, revision: 0, songs: [] })
    const saved = await post(1, { baseRevision: 0, action: 'save', id: null, song })
    assert.equal(saved.status, 200)
    const shelf = await saved.json()
    assert.equal(shelf.revision, 1)
    assert.match(shelf.saved, /^song-[a-z0-9]{8}$/)
    assert.deepEqual(shelf.songs[0].song, song)
    assert.equal((await post(1, { baseRevision: 0, action: 'save', id: null, song })).status, 409, 'stale revision')
    assert.equal((await post(1, { baseRevision: 1, action: 'save', id: null, song: { ...song, name: '' } })).status, 400)
    assert.equal((await (await post(2, { action: 'load' })).json()).songs.length, 0, 'another account sees none')
    const gone = await post(1, { baseRevision: 1, action: 'delete', id: shelf.saved })
    assert.equal((await gone.json()).songs.length, 0)
    // The layout of the account's own instruments, by the same rules.
    const rig = (actor: number, body: unknown, from = origin) => fetch('http://127.0.0.1:' + address.port + '/band/rig', {
      method: 'POST', headers: { Origin: from, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const layout = { rig: { ...DEFAULT_RIG, capo: 3 }, savedAt: '2026-12-23T01:00:00.000Z', lined: { drums: true, keys: false } }
    assert.ok([401, 403].includes((await rig(9, { action: 'load' })).status))
    assert.equal((await rig(1, { action: 'load' }, 'https://foreign.test')).status, 403)
    assert.deepEqual(await (await rig(1, { action: 'load' })).json(), { actorId: 1, saved: null })
    assert.equal((await rig(1, { action: 'save', saved: layout })).status, 200)
    assert.equal((await rig(1, { action: 'save', saved: { ...layout, rig: { ...layout.rig, capo: 99 } } })).status, 400)
    assert.deepEqual((await (await rig(1, { action: 'load' })).json()).saved, layout)
    assert.equal((await (await rig(2, { action: 'load' })).json()).saved, null, 'another account sees none')
    // Real instruments play into the same account's headset, live.
    const live = async (join: unknown, from = origin) => {
      const ws = new WebSocket('ws://127.0.0.1:' + address.port + '/band/live', { origin: from }), heard: any[] = []
      ws.on('error', () => {})
      ws.on('message', raw => heard.push(JSON.parse(raw.toString())))
      const closed = new Promise<number>(resolve => ws.on('close', resolve))
      ws.on('open', () => ws.send(JSON.stringify(join)))
      const until = async (type: string) => { for (let i = 0; i < 200; i++) { const found = heard.filter(m => m.type === type).at(-1); if (found) return found; await new Promise(r => setTimeout(r, 10)) } throw Error('No ' + type) }
      return { ws, heard, closed, until }
    }
    const signIn = (actor: number, role: string) => ({ type: 'join', role, bearer: identity(actor) })
    assert.equal(await (await live(signIn(9, 'gear'))).closed, 4403)
    assert.equal(await (await live(signIn(1, 'gear'), 'https://foreign.test')).closed, 1006)
    assert.equal(await (await live({ type: 'join', role: 'both', bearer: identity(1) })).closed, 1008)
    const kit = await live(signIn(1, 'gear')), stage = await live(signIn(1, 'stage')), stranger = await live(signIn(2, 'stage'))
    await kit.until('there'); await stage.until('there'); await stranger.until('there')
    const played = { type: 'gear', events: [{ from: 'drums', at: 1, type: 'on', note: 38, velocity: 1 }] }
    kit.ws.send(JSON.stringify(played))
    assert.deepEqual(await stage.until('gear'), played)
    assert.deepEqual(stranger.heard, [{ type: 'there', there: false }], 'nobody else hears it')
    stage.ws.send(JSON.stringify(played))
    assert.equal(await stage.closed, 1008)
    kit.ws.close(); stranger.ws.close()
    await kit.closed
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('companion looks route passes Kind Robots visibility and owner-only CAS through unchanged', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-companions-'))
  const look = (outfit: string) => ({ body: 'default', skin: '#b08560', hair: '#1d1a24', outfit, gloves: '#2f8f8c' })
  const names = { serendipity: 'Serendipity', sabrina: 'Sabrina Casanova' } as Record<string, string>
  const rows = new Map<string, { revision: number; appearance: ReturnType<typeof look> }>()
  const row = (slug: string) => rows.get(slug) ?? { revision: 0, appearance: look('#6b3fa0') }
  const identityAdapter = kindRobotsAdapter('https://kr.example.test', async (input, init) => {
    const path = new URL(String(input)).pathname
    if (!path.startsWith('/api/holodeck/companion-avatars')) return mockFetch(input, init)
    const actor = Number(new Headers(init?.headers).get('authorization')?.split('.').at(-1))
    if (actor !== 1 && actor !== 2) return Response.json({ success: false }, { status: 403 })
    // Actor 1: owner with mature allowed. Actor 2: family, all-ages only.
    const slugs = actor === 1 ? ['serendipity', 'sabrina'] : ['serendipity']
    const card = (slug: string) => ({ slug, name: names[slug], editable: actor === 1, version: 1, ...row(slug) })
    if (init?.method === 'PUT') {
      const slug = path.split('/').at(-1)!
      if (!slugs.includes(slug)) return Response.json({ success: false }, { status: 404 })
      if (actor !== 1) return Response.json({ success: false }, { status: 403 })
      const update = JSON.parse(String(init.body))
      if (update.baseRevision !== row(slug).revision) return Response.json({ success: false }, { status: 409 })
      rows.set(slug, { revision: row(slug).revision + 1, appearance: update.appearance ?? look('#6b3fa0') })
      return Response.json({ success: true, data: card(slug) })
    }
    return Response.json({ success: true, data: slugs.map(card) })
  })
  const service = createRoomService({ root, origins: [origin], identity: identityAdapter })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const post = (actor: number, body: unknown) => fetch('http://127.0.0.1:' + address.port + '/account/companions', {
      method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const load = { action: 'load' }
    assert.equal((await post(4, load)).status, 403)
    assert.equal((await post(1, { ...load, slug: 'sabrina' })).status, 400)
    const family = await (await post(2, load)).json()
    assert.deepEqual(family.companions.map((c: { slug: string }) => c.slug), ['serendipity'])
    assert.equal(family.companions[0].editable, false)
    const owner = await (await post(1, load)).json()
    assert.deepEqual(owner.companions.map((c: { slug: string }) => c.slug), ['serendipity', 'sabrina'])
    const dress = { action: 'save', slug: 'sabrina', update: { baseRevision: 0, appearance: look('#6e1f2e') } }
    assert.equal((await post(2, dress)).status, 403, 'Sabrina is not listed for this account')
    assert.equal((await post(2, { ...dress, slug: 'serendipity' })).status, 403, 'only the owner dresses the sisters')
    assert.equal((await post(1, { ...dress, slug: 'nobody' })).status, 400)
    const saved = await post(1, dress)
    assert.equal(saved.status, 200)
    assert.equal((await saved.json()).appearance.outfit, '#6e1f2e')
    assert.equal((await post(1, dress)).status, 409)
    const after = await (await post(1, load)).json()
    assert.equal(after.companions[1].revision, 1)
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('walkthrough route relays the owner\'s answers, step and results request, and nobody else\'s', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-walkthrough-'))
  const rows: Record<string, unknown>[] = []
  let stage: Record<string, unknown> | null = null
  const identityAdapter = kindRobotsAdapter('https://kr.example.test', async (input, init) => {
    const path = new URL(String(input)).pathname
    if (!path.startsWith('/api/holodeck/walkthrough')) return mockFetch(input, init)
    const actor = Number(new Headers(init?.headers).get('authorization')?.split('.').at(-1))
    // Actor 1 is the owner; Kind Robots refuses everyone else.
    if (actor !== 1) return Response.json({ success: false }, { status: 403 })
    const body = init?.body ? JSON.parse(String(init.body)) : null
    if (path.endsWith('/answers')) {
      const { walkthrough: _id, ...answer } = body
      const saved = { ...answer, answeredAt: '2026-12-20T05:00:00.000Z' }
      rows.push(saved)
      return Response.json({ success: true, data: saved })
    }
    if (path.endsWith('/stage')) {
      const { walkthrough: _id, ...rest } = body
      stage = rest.stepId === null ? null : { ...rest, at: '2026-12-20T05:00:01.000Z' }
      return Response.json({ success: true, data: stage })
    }
    if (path.endsWith('/report')) return rows.length
      ? Response.json({ success: true, data: { number: 9, url: 'https://github.com/silasfelinus/kind_robots/issues/9' } })
      : Response.json({ success: false }, { status: 400 })
    const latest = new Map(rows.map(row => [row.stepId, row]))
    return Response.json({ success: true, data: { walkthrough: 'serendipity-unlocks', version: 1, answers: [...latest.values()], stage } })
  })
  const service = createRoomService({ root, origins: [origin], identity: identityAdapter })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const post = (actor: number, body: unknown) => fetch('http://127.0.0.1:' + address.port + '/account/walkthrough', {
      method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const answer = { walkthrough: 'serendipity-unlocks', scriptVersion: 1, stepId: 'room-joined', title: 'Signed in and in your room',
      verdict: 'pass', choice: null, note: null, device: 'xr', build: 'abc1234' }
    assert.equal((await post(2, { action: 'load' })).status, 403, 'a family account is not the owner')
    assert.equal((await post(2, { action: 'answer', answer })).status, 403)
    assert.deepEqual((await (await post(1, { action: 'load' })).json()).answers, [])
    assert.equal((await post(1, { action: 'report', total: 26 })).status, 400, 'nothing to send yet')
    assert.equal((await post(1, { action: 'answer', answer: { ...answer, verdict: 'maybe' } })).status, 400)
    assert.equal((await post(1, { action: 'answer', answer, extra: true })).status, 400)
    const saved = await post(1, { action: 'answer', answer })
    assert.equal(saved.status, 200)
    assert.equal((await saved.json()).verdict, 'pass')
    const step = { walkthrough: 'serendipity-unlocks', stepId: 'sabrina-voice', title: 'Sabrina', instruction: 'Listen.', panel: 'voices', mode: 'mature', voice: true }
    assert.equal((await post(1, { action: 'stage', stage: { ...step, panel: 'admin' } })).status, 400)
    assert.equal((await (await post(1, { action: 'stage', stage: step })).json()).stage.panel, 'voices')
    const state = await (await post(1, { action: 'load' })).json()
    assert.deepEqual(state.answers.map((row: { stepId: string }) => row.stepId), ['room-joined'])
    assert.equal(state.stage.stepId, 'sabrina-voice')
    assert.equal((await (await post(1, { action: 'stage', stage: { walkthrough: 'serendipity-unlocks', stepId: null } })).json()).stage, null)
    assert.equal((await (await post(1, { action: 'report', total: 26 })).json()).number, 9)
    assert.equal((await post(1, { action: 'report', total: 0 })).status, 400)
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('laboratory saves reach the caller\'s own account, and two devices, a busy moment and a lost connection lose nothing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-alchemy-'))
  const accounts = new Map<number, LabProgress>()
  let busy = 0, down = false
  // Kind Robots, with its own rules: it puts the two records together, and says 409 while others are saving.
  const identityAdapter = kindRobotsAdapter('https://kr.example.test', async (input, init) => {
    if (new URL(String(input)).pathname !== '/api/alchemy-lab/progress') return mockFetch(input, init)
    if (down) throw new TypeError('no route')
    const actor = Number(new Headers(init?.headers).get('authorization')?.split('.').at(-1))
    if (actor === 3) return Response.json({ success: false }, { status: 401 })
    const held = accounts.get(actor)
    if (init?.method === 'POST') {
      if (busy > 0) { busy--; return Response.json({ success: false }, { status: 409 }) }
      const { progress } = JSON.parse(String(init.body)); accounts.set(actor, held ? mergeProgress(held, readProgress(progress)) : readProgress(progress))
    }
    return Response.json({ success: true, data: { progress: accounts.get(actor) ?? null, revision: 1 } })
  })
  const service = createRoomService({ root, origins: [origin], identity: identityAdapter })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const url = 'http://127.0.0.1:' + address.port + '/account/alchemy-lab'
    const post = (actor: number, body: unknown, type = 'application/json') => fetch(url, { method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + identity(actor), 'Content-Type': type }, body: JSON.stringify(body) })
    const ask = (actor: number) => async (progress: LabProgress | null) => { const r = await post(actor, progress ? { action: 'save', progress } : { action: 'load' }); if (!r.ok) throw new Error(String(r.status)); return await r.json() as { actorId: number; progress: unknown } }
    const waits: { run: () => void; on: boolean }[] = [], clock = { now: () => Date.now(), later: (run: () => void) => waits[waits.push({ run, on: true }) - 1], never: (t: unknown) => { (t as { on: boolean }).on = false } }
    const settle = async (...keepers: Keeper[]) => { for (let i = 0; i < 6; i++) { for (const w of waits.splice(0)) if (w.on) w.run(); await Promise.all(keepers.map(k => k.save())) } }
    const device = () => new Keeper(null, clock), headset = device(), page = device()
    await Promise.all([headset.connect(ask(1)), page.connect(ask(1))])
    assert.equal(headset.state, 'saved')
    // Both at once, with Kind Robots busy for the first two tries.
    busy = 2; headset.brew('fire', 'water'); page.brew('earth', 'water'); page.brew('fire', 'water'); headset.smash(); page.smash(); headset.favorite('fire')
    await Promise.all([headset.save(), page.save()]); await settle(headset, page)
    for (const id of ['steam', 'mud']) assert.ok(headset.found.has(id) && page.found.has(id) && id in accounts.get(1)!.found, id)
    assert.ok(page.isFavorite('fire')); assert.equal(Object.values(accounts.get(1)!.counters).reduce((n, c) => n + c.smashes, 0), 2)
    // Offline: play goes on, and what was found arrives afterwards.
    down = true; headset.brew('earth', 'air'); await headset.save(); assert.equal(headset.state, 'away'); assert.ok(!('dust' in accounts.get(1)!.found))
    down = false; await settle(headset, page); assert.equal(headset.state, 'saved'); assert.ok(page.found.has('dust'))
    // Somebody else has shelves of their own; a guest has none; and nonsense is not a save.
    const other = device(); await other.connect(ask(2)); assert.equal(other.found.size, 4)
    assert.equal((await post(3, { action: 'load' })).status, 403)
    assert.equal((await post(1, { action: 'save', progress: { version: 2 } })).status, 400); assert.equal((await post(1, { action: 'save', progress: null })).status, 400); assert.equal((await post(1, { action: 'load', actorId: 2 })).status, 400); assert.equal((await post(1, { action: 'load' }, 'text/plain')).status, 400)
    assert.equal((await fetch(url, { headers: { Origin: origin, Authorization: 'Bearer ' + identity(1) } })).status, 405)
    assert.equal((await fetch(url, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{"action":"load"}' })).status, 403)
    // Claims that the rules could never have made are not kept.
    await post(2, { action: 'save', progress: { version: 1, era: 0, found: { 'made-up': { at: 1, by: 'fire+water' }, alchemy: { at: 1, by: 'fire+water' } } } }); assert.deepEqual(Object.keys(accounts.get(2)!.found).sort(), ['air', 'earth', 'fire', 'water'])
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('companion chat relays one turn at a time to Kind Robots and reads only the account\'s own reply', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-companion-chat-'))
  const asked: Record<string, unknown>[] = []
  const identityAdapter = kindRobotsAdapter('https://kr.example.test', async (input, init) => {
    const url = new URL(String(input))
    if (url.pathname !== '/api/serendipity/chat') return mockFetch(input, init)
    const actor = Number(new Headers(init?.headers).get('authorization')?.split('.').at(-1))
    // Actor 2 is a family account Kind Robots will not show mature content to.
    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body))
      if (body.mode === 'mature' && actor !== 1) return Response.json({ success: false }, { status: 403 })
      asked.push(body)
      return Response.json({ success: true, data: { job: { id: 40 + asked.length, status: 'PENDING', result: null } } })
    }
    const jobId = url.searchParams.get('jobId')
    if (jobId === null) return Response.json({ success: true, data: { userId: actor, models: actor === 1 ? { standard: 'qwen3:4b', mature: 'mature:1' } : { standard: 'qwen3:4b' } } })
    if (jobId === '41') return Response.json({ success: true, data: { job: { id: 41, status: 'DONE', result: { text: '<think>plan</think>Hello, star.' } } } })
    return Response.json({ success: false }, { status: 404 })
  })
  const service = createRoomService({ root, origins: [origin], identity: identityAdapter })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const post = (actor: number, body: unknown) => fetch('http://127.0.0.1:' + address.port + '/account/companion-chat', {
      method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const ask = (mode: string) => ({ action: 'ask', ask: { mode, message: '  Hello  there ', requestId: '0b1c2d3e-4f50-4617-8899-aabbccddeeff' } })
    assert.deepEqual(await (await post(1, { action: 'status' })).json(), { standard: true, mature: true })
    assert.deepEqual(await (await post(2, { action: 'status' })).json(), { standard: true, mature: false })
    assert.equal((await post(4, { action: 'status' })).status, 403, 'a plain user account is not let in')
    assert.equal((await post(2, ask('mature'))).status, 403, 'Kind Robots decides who talks with Sabrina')
    assert.equal((await post(1, { ...ask('standard'), extra: 1 })).status, 400)
    assert.equal((await post(1, { action: 'ask', ask: { mode: 'standard', message: 'x'.repeat(601), requestId: '0b1c2d3e-4f50-4617-8899-aabbccddeeff' } })).status, 400)
    const first = await post(1, ask('standard'))
    assert.deepEqual(await first.json(), { jobId: 41, state: 'waiting', reply: '' })
    assert.equal(asked[0]!.message, 'Hello there', 'the words are tidied before they leave')
    assert.deepEqual(await (await post(1, { action: 'reply', jobId: 41 })).json(), { jobId: 41, state: 'done', reply: 'Hello, star.' })
    assert.equal((await post(1, { action: 'reply', jobId: 99 })).status, 403, 'another receipt is not readable')
    assert.equal((await post(1, { action: 'reply', jobId: -1 })).status, 400)
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('the tablet\'s messages are for administrators, and Kind Robots gets only what the tab may ask', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-messages-'))
  const asked: [string, string, unknown][] = []
  const partner = { kind: 'BOT', id: 7, key: 'bot:7', name: 'Serendipity', label: '', imagePath: null, isPreset: false, isMature: false, companion: 'serendipity' }
  const identityAdapter = kindRobotsAdapter('https://kr.example.test', async (input, init) => {
    const url = new URL(String(input))
    if (!url.pathname.startsWith('/api/chat-threads') && url.pathname !== '/api/holodeck/voice-notes') return mockFetch(input, init)
    asked.push([init?.method ?? 'GET', url.pathname + url.search, init?.body ? JSON.parse(String(init.body)) : null])
    const data = (value: unknown, status = 200) => Response.json({ success: true, data: value }, { status })
    if (url.pathname === '/api/holodeck/voice-notes') return data({ threadId: 31, title: 'Fog', created: true, issue: null }, 201)
    if (url.pathname === '/api/chat-threads/responders') return data({ responders: [{ model: 'qwen3:8b', label: 'Qwen3 8B', isMature: false, ready: true }] })
    if (url.pathname === '/api/chat-threads/partners') return data({ presets: [], bots: [], characters: [{ ...partner, kind: 'CHARACTER', companion: undefined }], narrators: [], page: 2, hasNext: false })
    if (url.pathname === '/api/chat-threads') return data({ enabled: true, threads: [{ id: 31, title: 'Fog', createdAt: '2026-12-24T01:00:00.000Z', partner, origin: 'VOICE_NOTE', unreadCount: 1, lastMessageAt: null, lastMessage: null, activity: 'idle' }] })
    if (url.pathname === '/api/chat-threads/31') return data({ enabled: true, thread: { id: 31, title: 'Fog', origin: 'VOICE_NOTE', responder: null }, partner, guest: null, messages: [{ id: 1, createdAt: '2026-12-24T01:00:00.000Z', sender: 'USER', content: 'Fog?', status: 'DELIVERED', speaker: null }], activity: 'delivered', previewText: '' })
    if (url.pathname === '/api/chat-threads/31/messages' || url.pathname === '/api/chat-threads/31/responder') return data({ id: 31 })
    if (url.pathname === '/api/chat-threads/31/pictures/5') return data({ jpeg: '/9j/AAAA', width: 1280, height: 720 })
    if (url.pathname === '/api/chat-threads/32') return new Response('<html>', { status: 404, headers: { 'Content-Type': 'text/html' } })
    return Response.json({ success: false }, { status: 404 })
  })
  const service = createRoomService({ root, origins: [origin], identity: identityAdapter })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const post = (actor: number, body: unknown) => fetch('http://127.0.0.1:' + address.port + '/account/messages', {
      method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const requestId = '0b1c2d3e-4f50-4617-8899-aabbccddeeff'
    assert.deepEqual(await (await post(1, { action: 'status' })).json(), { admin: true })
    for (const actor of [2, 4]) for (const body of [{ action: 'status' }, { action: 'list' }, { action: 'note', companion: 'serendipity', text: 'Hi', requestId }]) assert.equal((await post(actor, body)).status, 403)
    assert.equal(asked.length, 0, 'nobody else\'s request goes any further')
    const [row] = await (await post(1, { action: 'list' })).json()
    assert.deepEqual([row.id, row.note, row.unread, row.partner.companion], [31, true, 1, 'serendipity'])
    const open = await (await post(1, { action: 'open', threadId: 31 })).json()
    assert.deepEqual([open.activity, open.lines[0].from, open.lines[0].text], ['delivered', 'me', 'Fog?'])
    assert.deepEqual(await (await post(1, { action: 'note', companion: 'serendipity', text: '  Fog by the river ', requestId })).json(), { threadId: 31 })
    assert.deepEqual(asked.at(-1), ['POST', '/api/holodeck/voice-notes', { companion: 'serendipity', content: 'Fog by the river', requestId }])
    assert.equal((await post(1, { action: 'send', threadId: 31, text: 'And lamps', requestId })).status, 200)
    assert.deepEqual(asked.at(-1), ['POST', '/api/chat-threads/31/messages', { content: 'And lamps', requestId }])
    // The largest screenshot there may be goes through whole, and one of an account that is no administrator nowhere.
    const picture = { jpeg: '/9j/' + 'A'.repeat(799_996), isMature: false }
    assert.equal((await post(1, { action: 'send', threadId: 31, text: 'x'.repeat(1200), requestId, picture })).status, 200)
    assert.deepEqual((asked.at(-1)![2] as { picture: unknown }).picture, picture)
    assert.equal((await post(2, { action: 'send', threadId: 31, text: 'Look', requestId, picture: { jpeg: '/9j/AAAA', isMature: false } })).status, 403)
    assert.deepEqual(await (await post(1, { action: 'picture', threadId: 31, messageId: 5 })).json(), { jpeg: '/9j/AAAA' })
    assert.equal(asked.at(-1)![1], '/api/chat-threads/31/pictures/5')
    assert.equal((await post(1, { action: 'respond', threadId: 31, model: 'qwen3:8b' })).status, 200)
    assert.deepEqual(asked.at(-1), ['PATCH', '/api/chat-threads/31/responder', { responder: 'qwen3:8b' }])
    assert.deepEqual(await (await post(1, { action: 'responders' })).json(), [{ model: 'qwen3:8b', label: 'Qwen3 8B', ready: true, pictures: false }])
    assert.equal((await (await post(1, { action: 'people', source: 'character', query: 'Ada', page: 2 })).json()).people[0].kind, 'CHARACTER')
    assert.equal(asked.at(-1)![1], '/api/chat-threads/partners?source=character&page=2&q=Ada')
    assert.equal((await post(1, { action: 'open', threadId: 99 })).status, 400, 'a conversation that is not there')
    assert.equal((await post(1, { action: 'open', threadId: 32 })).status, 503, 'a Kind Robots without Messages')
    const before = asked.length
    assert.equal((await post(1, { action: 'open', threadId: 31, url: 'https://foreign.test' })).status, 400)
    assert.equal(asked.length, before)
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('art collection metadata is private to authorized room requests and revision scoped', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-art-collections-'))
  const run = await launch(root)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const route = '/rooms/' + ROOM + '/art-collections'
    const result = await run.post(route, 3, { baseRoomRevision: 1 })
    assert.equal(result.status, 200)
    assert.deepEqual(await result.json(), { roomRevision: 1, items: [{ id: 12, label: 'Public sketches' }] })
    assert.equal((await run.post(route, 4, { baseRoomRevision: 1 })).status, 403)
    assert.equal((await run.post(route, 3, { baseRoomRevision: 2 })).status, 409)
    assert.equal((await run.post(route, 3, { baseRoomRevision: 1, url: 'https://foreign.test' })).status, 400)
    assert.equal((await run.post(route, 3, { baseRoomRevision: 1 }, 'https://foreign.test')).status, 403)
  } finally { await run.service.close(); await rm(root, { recursive: true, force: true }) }
})

test('character identity resolves only an authorized object at the current room revision', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-character-identity-'))
  const run = await launch(root)
  try {
    const scene = draft()
    const input = { ...scene, scene: { ...scene.scene, objects: [{
      id: 'npc', kind: 'character', characterId: 9, asset: null, collision: true, interaction: 'move',
      transform: { position: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] },
    }] } }
    assert.equal((await run.post('/rooms', 1, input)).status, 201)
    const path = '/rooms/' + ROOM + '/character-identity'
    const body = { baseRoomRevision: 1, objectId: 'npc' }
    const result = await run.post(path, 2, body)
    assert.equal(result.status, 200)
    assert.deepEqual(await result.json(), { roomRevision: 1, objectId: 'npc', characterId: 9, name: 'Fixture character' })
    assert.equal((await run.post(path, 4, body)).status, 403)
    assert.equal((await run.post(path, 2, { ...body, characterId: 9 })).status, 400)
    assert.equal((await run.post(path, 2, { ...body, objectId: 'unknown' })).status, 404)
    assert.equal((await run.post(path, 2, { ...body, baseRoomRevision: 2 })).status, 409)
    allowedCharacters.delete(2)
    assert.equal((await run.post(path, 2, body)).status, 403)
  } finally {
    allowedCharacters.add(2)
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('admin tablet mesh catalog persists a pinned prop; family can view but not place', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-mesh-'))
  const run = await launch(root)
  const roomPath = '/rooms/' + ROOM + '/'
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const body = {baseRoomRevision: 1}
    const catalog = await run.post(roomPath + 'mesh-catalog', 1, body)
    assert.equal(catalog.status, 200)
    assert.deepEqual((await catalog.json()).items, [
      { id: 77, title: 'Fixture sculpture', bytes: runtimeBytes.length, sha256: runtimeSha, triangles: 12 },
    ])
    assert.equal((await run.post(roomPath + 'mesh-catalog', 2, body)).status, 403)
    const first = await run.post(roomPath + 'mesh-catalog', 1, {...body, before: null})
    assert.equal(first.status, 200)
    assert.equal((await first.json()).next, 77)
    const next = await run.post(roomPath + 'mesh-catalog', 1, {...body, before: 77})
    assert.equal(next.status, 200)
    assert.deepEqual((await next.json()).items.map((item: { id: number }) => item.id), [76])
    assert.equal((await run.post(roomPath + 'mesh-catalog', 2, {...body, before: 77})).status, 403)
    assert.equal((await run.post(roomPath + 'mesh-catalog', 1, {...body, before: -1})).status, 400)
    assert.equal((await run.post(roomPath + 'mesh-catalog', 1, {...body, before: 2147483648})).status, 400)
    const choice = {...body, id: 77, sha256: runtimeSha}
    assert.equal((await run.post(roomPath + 'mesh-place', 2, choice)).status, 403)
    assert.equal((await run.post(roomPath + 'mesh-place', 1, {...choice, id: 2147483648})).status, 400)
    assert.equal((await run.post(roomPath + 'mesh-place', 1, {...choice, sha256: 'f'.repeat(64)})).status, 404)
    const placed = await run.post(roomPath + 'mesh-place', 1, choice)
    assert.equal(placed.status, 200)
    const { objectId } = await placed.json()
    assert.equal((await run.post(roomPath + 'mesh-place', 1, choice)).status, 409)
    const model = await run.post(roomPath + 'mesh-model', 3, {baseRoomRevision: 2, objectId})
    assert.equal(model.status, 200)
    assert.deepEqual(Buffer.from(await model.arrayBuffer()), runtimeBytes)
    assert.equal((await run.post(roomPath + 'mesh-model', 4, {baseRoomRevision: 2, objectId})).status, 403)
    assert.equal((await run.post(roomPath + 'mesh-model', 3, {baseRoomRevision: 1, objectId})).status, 409)
    const viewer = await run.connect(await run.ticket(3))
    try {
      const snapshot = await until(() => revision(viewer, 2), 'placed mesh snapshot')
      assert.equal(snapshot.scene.objects[0].asset.id, 'mesh-77-' + runtimeSha)
      assert.equal(snapshot.scene.objects[0].interaction, 'move')
      assert.equal((await run.post(roomPath + 'mesh-transform', 2, {baseRoomRevision: 2, objectId, action: 'scale-up'})).status, 403)
      assert.equal((await run.post(roomPath + 'mesh-transform', 1, {baseRoomRevision: 2, objectId, action: 'scale-up'})).status, 200)
      const resized = await until(() => revision(viewer, 3), 'resized mesh snapshot')
      assert.deepEqual(resized.scene.objects[0].transform.scale, [1.25, 1.25, 1.25])
    } finally { viewer.ws.close() }
  } finally { await run.service.close(); await rm(root, { recursive: true, force: true }) }
})

test('a built character stands in a room for its members, moves, and leaves the room open when its maker takes it out', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-cast-'))
  const run = await launch(root), path = '/rooms/' + ROOM + '/'
  const cast = (actor: number, baseRoomRevision: number, command: object) => run.post(path + 'cast', actor, { baseRoomRevision, ...command })
  const spot = { position: [1, 0, 2], yaw: Math.PI }
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    assert.deepEqual((await (await cast(1, 1, { action: 'list' })).json()).characters, [{ id: BUILT, name: 'Dot' }])
    for (const command of [{ action: 'list' }, { action: 'place', id: BUILT, spot }]) for (const actor of [2, 3]) assert.equal((await cast(actor, 1, command)).status, 403)
    assert.equal((await cast(1, 1, { action: 'place', id: 'f'.repeat(16), spot })).status, 404)
    assert.equal((await cast(1, 1, { action: 'place', id: BUILT, spot: { ...spot, yaw: 'x' } })).status, 400)
    const viewer = await run.connect(await run.ticket(3))
    try {
      const placed = await cast(1, 1, { action: 'place', id: BUILT, spot })
      assert.equal(placed.status, 200)
      const { objectId } = await placed.json()
      assert.equal((await cast(1, 1, { action: 'place', id: BUILT, spot })).status, 409)
      const [object] = (await until(() => revision(viewer, 2), 'the character arrives')).scene.objects
      assert.deepEqual([object.id, object.asset.id, object.transform.position], [objectId, 'built-1-' + BUILT, [1, 0, 2]])
      const model = await run.post(path + 'mesh-model', 3, { baseRoomRevision: 2, objectId })
      assert.deepEqual(Buffer.from(await model.arrayBuffer()), runtimeBytes)
      assert.equal((await run.post(path + 'mesh-model', 4, { baseRoomRevision: 2, objectId })).status, 403)
      assert.equal((await cast(2, 2, { action: 'remove', objectId })).status, 403)
      assert.equal((await cast(1, 2, { action: 'move', objectId, spot: { position: [0, 0, 5], yaw: 0 } })).status, 200)
      assert.deepEqual((await until(() => revision(viewer, 3), 'it moves')).scene.objects[0].transform, { position: [0, 0, 5], rotation: [0, 0, 0, 1], scale: [1, 1, 1] })
      builtHere = false
      assert.equal((await run.post(path + 'mesh-model', 3, { baseRoomRevision: 3, objectId })).status, 404)
      const late = await run.connect(await run.ticket(3))
      try { assert.ok(await until(() => revision(late, 3), 'the room still opens')) } finally { late.ws.close() }
      assert.equal((await cast(1, 3, { action: 'remove', objectId })).status, 200)
      assert.deepEqual((await until(() => revision(viewer, 4), 'it leaves')).scene.objects, draft().scene.objects)
    } finally { viewer.ws.close() }
  } finally { builtHere = true; await run.service.close(); await rm(root, { recursive: true, force: true }) }
})

test('virtual desktop: admin-only tickets on the tailnet origin, explicit view-only sharing, and it ends when the owner leaves', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-desktop-'))
  const open = 'https://public.example.test'
  const sent: string[] = []
  const captures: { events: any; stopped: boolean }[] = []
  const desktop = {
    source: { start(_monitor: unknown, events: any) { const capture = { events, stopped: false }; captures.push(capture); return { stop() { capture.stopped = true } } } },
    input: { async layout() { return { virtual: { x: 0, y: 0, width: 1920, height: 1080 }, monitors: [{ x: 0, y: 0, width: 1920, height: 1080, primary: true }] } },
      ready: () => true, move(x: number, y: number) { sent.push('move ' + x + ' ' + y) }, button() { sent.push('button') }, wheel() {}, key() { sent.push('key') },
      text(text: string) { sent.push('text ' + text) }, releaseAll() {}, close() {} },
  }
  const service = createRoomService({ root, origins: [origin, open], identity: kindRobotsAdapter('https://kr.example.test', mockFetch),
    heartbeatMs: 100, desktop, desktopOrigins: [origin, 'https://not-trusted.example.test'], desktopGraceMs: 300 })
  const address = await service.listen(0)
  assert.ok(address && typeof address === 'object')
  const base = 'http://127.0.0.1:' + address.port
  const post = (path: string, actor: number, from = origin, body: unknown = {}) => fetch(base + path, { method: 'POST',
    headers: { Origin: from, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  async function socket(path: string, join: unknown, from = origin) {
    const ws = new WebSocket(base.replace('http:', 'ws:') + path, { origin: from })
    const messages: any[] = [], frames: Buffer[] = []
    ws.on('message', (raw, binary) => { if (binary) frames.push(raw as Buffer); else messages.push(JSON.parse(raw.toString())) })
    ws.on('error', () => {})
    await once(ws, 'open')
    ws.send(JSON.stringify(join))
    return { ws, messages, frames, send: (value: unknown) => ws.send(JSON.stringify(value)),
      last: (type: string) => messages.filter(m => m.type === type).at(-1) }
  }
  const path = '/rooms/' + ROOM + '/desktop-ticket'
  try {
    assert.equal((await post('/rooms', 1, origin, draft())).status, 201)
    // Reachable only from the desktop's own origin; view tickets only while shared; members only.
    assert.equal((await post(path, 1, open)).status, 403)
    assert.equal((await post(path, 2)).status, 403)
    assert.equal((await post(path, 4)).status, 403)
    assert.equal((await post(path, 1, origin, { monitor: 0 })).status, 400)
    const refused = new WebSocket(base.replace('http:', 'ws:') + '/desktop', { origin: open })
    refused.on('error', () => {})
    const [, refusal] = await once(refused, 'unexpected-response')
    assert.equal(refusal.statusCode, 403)
    const room1 = await socket('/socket', { type: 'join', ticket: (await (await post('/rooms/' + ROOM + '/ticket', 1)).json()).ticket })
    const room2 = await socket('/socket', { type: 'join', ticket: (await (await post('/rooms/' + ROOM + '/ticket', 2)).json()).ticket })
    await until(() => room1.last('snapshot') && room2.last('snapshot'), 'room joins')
    room1.send({ type: 'desktop-watch' }); room2.send({ type: 'desktop-watch' })
    assert.deepEqual(await until(() => room1.last('desktop-share'), 'owner notice'), { type: 'desktop-share', roomId: ROOM, available: true, canHost: true, sharing: false })
    assert.deepEqual(await until(() => room2.last('desktop-share'), 'member notice'), { type: 'desktop-share', roomId: ROOM, available: true, canHost: false, sharing: false })

    const grant = await (await post(path, 1)).json()
    assert.equal(grant.role, 'owner')
    const owner = await socket('/desktop', { type: 'desktop-join', ticket: grant.ticket })
    const state = await until(() => owner.last('desktop-state'), 'owner state')
    assert.deepEqual([state.role, state.running, state.sharing, state.monitors], ['owner', false, false, [{ width: 1920, height: 1080, primary: true }]])
    const replay = await socket('/desktop', { type: 'desktop-join', ticket: grant.ticket })
    await once(replay.ws, 'close')
    assert.deepEqual(replay.last('desktop-error'), { type: 'desktop-error', code: 'forbidden' })
    owner.send({ type: 'launch', program: 'calc.exe' })
    assert.deepEqual(await until(() => owner.last('desktop-error'), 'invalid command'), { type: 'desktop-error', code: 'invalid' })
    assert.equal(captures.length, 0)

    owner.send({ type: 'start', monitor: 0 })
    await until(() => captures.length === 1, 'capture started')
    captures[0]!.events.config({ codec: 'avc1.64001f', description: Buffer.from([1, 100, 0, 31]) })
    captures[0]!.events.unit({ key: true, timestamp: 40, data: Buffer.from([1, 2, 3]) })
    await until(() => owner.frames.length === 1, 'owner picture')
    assert.deepEqual([...owner.frames[0]!], [1, 0, 0, 0, 40, 1, 2, 3])
    assert.deepEqual(owner.last('desktop-config'), { type: 'desktop-config', codec: 'avc1.64001f', description: 'AWQAHw==' })
    owner.send({ type: 'button', button: 'left', down: true, x: 1, y: 1 })
    await until(() => sent.includes('button'), 'owner click')
    assert.deepEqual(sent, ['move 65535 65535', 'button'])

    // Still private: a member cannot get a ticket until the owner shares.
    assert.equal((await post(path, 2)).status, 403)
    owner.send({ type: 'share', on: true })
    await until(() => room2.last('desktop-share')?.sharing === true, 'share notice')
    const view = await (await post(path, 2)).json()
    assert.equal(view.role, 'viewer')
    const guest = await socket('/desktop', { type: 'desktop-join', ticket: view.ticket })
    await until(() => guest.last('desktop-state'), 'guest state')
    assert.deepEqual([guest.last('desktop-state').role, guest.last('desktop-state').control, guest.last('desktop-config').codec], ['viewer', false, 'avc1.64001f'])
    captures[0]!.events.unit({ key: true, timestamp: 80, data: Buffer.from([9]) })
    await until(() => guest.frames.length === 1 && owner.frames.length === 2, 'guest picture')
    sent.length = 0
    guest.send({ type: 'text', text: 'hello' })
    guest.send({ type: 'stop' })
    await until(() => guest.messages.filter(m => m.type === 'desktop-error').length === 2, 'guest refusals')
    assert.deepEqual(guest.last('desktop-error'), { type: 'desktop-error', code: 'forbidden' })
    assert.deepEqual([sent, captures[0]!.stopped], [[], false])

    // The owner walks out of the room: after the grace period everything ends.
    room1.ws.close()
    await until(() => owner.last('desktop-ended'), 'owner session ended')
    assert.deepEqual(owner.last('desktop-ended'), { type: 'desktop-ended', reason: 'owner-left' })
    await until(() => guest.last('desktop-ended') && room2.last('desktop-share')?.sharing === false, 'share ended for the room')
    assert.equal(captures[0]!.stopped, true)
    assert.equal((await post(path, 2)).status, 403)

    // A signed-out or demoted owner is dropped at the next check.
    const room1b = await socket('/socket', { type: 'join', ticket: (await (await post('/rooms/' + ROOM + '/ticket', 1)).json()).ticket })
    await until(() => room1b.last('snapshot'), 'owner rejoins')
    const again = await socket('/desktop', { type: 'desktop-join', ticket: (await (await post(path, 1)).json()).ticket })
    await until(() => again.last('desktop-state'), 'second owner session')
    again.send({ type: 'start', monitor: 0 })
    await until(() => captures.length === 2, 'second capture')
    active.delete(1)
    await once(again.ws, 'close')
    assert.equal(captures[1]!.stopped, true)
  } finally { active.add(1); await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('virtual desktop is absent unless the host switches it on', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-desktop-off-'))
  const run = await launch(root)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    assert.equal((await run.post('/rooms/' + ROOM + '/desktop-ticket', 1)).status, 403)
    const peer = await run.connect(await run.ticket(1))
    await until(() => peer.messages.find(m => m.type === 'snapshot'), 'joined')
    peer.send({ type: 'desktop-watch' })
    assert.deepEqual(await until(() => peer.messages.find(m => m.type === 'desktop-share'), 'notice'),
      { type: 'desktop-share', roomId: ROOM, available: false, canHost: false, sharing: false })
    const ws = new WebSocket(run.base.replace('http:', 'ws:') + '/desktop', { origin })
    ws.on('error', () => {})
    const [, response] = await once(ws, 'unexpected-response')
    assert.equal(response.statusCode, 403)
  } finally { await run.service.close(); await rm(root, { recursive: true, force: true }) }
})


test('Steam library: admin-only from the desktop origins, and a game starts only while that admin is showing the desktop', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-steam-'))
  const open = 'https://public.example.test'
  const steamDir = join(root, 'Steam')
  const library = join(steamDir, 'steamapps')
  const files: Record<string, string> = {
    [join(library, 'libraryfolders.vdf')]: '"libraryfolders" { "0" { "path" "' + steamDir.replace(/\\/g, '\\\\') + '" } }',
    [join(library, 'appmanifest_620.acf')]: '"AppState" { "appid" "620" "name" "Portal 2" "StateFlags" "4" "installdir" "Portal 2" "SizeOnDisk" "12000000000" "LastPlayed" "1760000000" }',
  }
  const fakeFiles: SteamFiles = {
    async readText(path) { return files[path] },
    async list(path) { return path === library ? ['appmanifest_620.acf', 'libraryfolders.vdf'] : [] },
    async modified() { return 0 },
    async exists() { return false },
  }
  const calls: string[] = []
  let running: number | null = null
  const host: SteamHost = {
    async steamDir() { return steamDir },
    async runningAppId() { return running },
    async launch(_dir, appId) { calls.push('launch ' + appId) },
    async quit(dir, force) { calls.push('quit ' + (dir.endsWith('Portal 2') ? 'portal' : dir) + ' ' + force); running = null; return 2 },
    async gpu() { return { load: { memoryPercent: 20, utilization: 5 }, busy: false } },
  }
  const captures: { stopped: boolean }[] = []
  const desktop = {
    source: { start() { const capture = { stopped: false }; captures.push(capture); return { stop() { capture.stopped = true } } } },
    input: { async layout() { return { virtual: { x: 0, y: 0, width: 1920, height: 1080 }, monitors: [{ x: 0, y: 0, width: 1920, height: 1080, primary: true }] } },
      ready: () => true, move() {}, button() {}, wheel() {}, key() {}, text() {}, releaseAll() {}, close() {} },
  }
  const service = createRoomService({ root, origins: [origin, open], identity: kindRobotsAdapter('https://kr.example.test', mockFetch),
    heartbeatMs: 100, desktop, desktopOrigins: [origin], desktopGraceMs: 300, steam: new SteamShelf(host, { files: fakeFiles }) })
  const address = await service.listen(0)
  assert.ok(address && typeof address === 'object')
  const base = 'http://127.0.0.1:' + address.port
  const post = (path: string, actor: number, body: unknown = {}, from = origin) => fetch(base + '/rooms/' + ROOM + '/' + path, { method: 'POST',
    headers: { Origin: from, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  try {
    assert.equal((await fetch(base + '/rooms', { method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + identity(1), 'Content-Type': 'application/json' }, body: JSON.stringify(draft()) })).status, 201)
    // Not from a public name, not for family or non-member accounts, and only the exact bodies.
    assert.equal((await post('steam-library', 1, {}, open)).status, 404)
    assert.equal((await post('steam-library', 2)).status, 403)
    assert.equal((await post('steam-library', 4)).status, 403)
    assert.equal((await post('steam-library', 1, { path: 'C:\\' })).status, 400)
    const listed = await (await post('steam-library', 1)).json()
    assert.deepEqual(listed, { games: [{ appId: 620, name: 'Portal 2', sizeBytes: 12000000000, lastPlayed: 1760000000, cover: false }], running: null, launching: null })
    assert.equal(JSON.stringify(listed).includes('steamapps'), false, 'no host paths reach the client')
    assert.equal((await post('steam-cover', 1, { appId: 620 })).status, 404)

    // Starting a game needs the desktop running for this admin, so it shows in the room.
    const refused = await post('steam-launch', 1, { appId: 620, override: false })
    assert.deepEqual([refused.status, await refused.json()], [409, { launched: false, reason: 'no-desktop', running: null, gpu: null }])
    assert.equal((await post('steam-quit', 1, { force: false })).status, 409)
    assert.equal((await post('steam-launch', 2, { appId: 620, override: false })).status, 403)
    assert.deepEqual(calls, [])

    const grant = await (await post('desktop-ticket', 1)).json()
    const owner = new WebSocket(base.replace('http:', 'ws:') + '/desktop', { origin })
    const messages: any[] = []
    owner.on('message', (raw, binary) => { if (!binary) messages.push(JSON.parse(raw.toString())) })
    owner.on('error', () => {})
    await once(owner, 'open')
    owner.send(JSON.stringify({ type: 'desktop-join', ticket: grant.ticket }))
    await until(() => messages.find(m => m.type === 'desktop-state'), 'owner state')
    owner.send(JSON.stringify({ type: 'start', monitor: 0 }))
    await until(() => captures.length === 1, 'capture started')

    assert.equal((await post('steam-launch', 1, { appId: 999, override: false })).status, 409)
    assert.equal((await post('steam-launch', 1, { appId: '620; calc', override: false })).status, 400)
    const started = await post('steam-launch', 1, { appId: 620, override: false })
    assert.deepEqual([started.status, await started.json()], [200, { launched: true, appId: 620 }])
    assert.deepEqual(calls, ['launch 620'])
    assert.deepEqual(await (await post('steam-status', 1)).json(), { running: null, launching: 620 })
    running = 620
    assert.deepEqual(await (await post('steam-status', 1)).json(), { running: 620, launching: null })
    assert.deepEqual(await (await post('steam-quit', 1, { force: true })).json(), { quit: true, appId: 620, processes: 2 })
    assert.deepEqual(calls, ['launch 620', 'quit portal true'])

    // A launch still in flight is forgotten when the desktop ends; the game itself is left alone.
    assert.equal((await post('steam-launch', 1, { appId: 620, override: false })).status, 200)
    owner.close()
    await until(() => captures[0]!.stopped || undefined, 'desktop ended')
    assert.deepEqual(await (await post('steam-status', 1)).json(), { running: null, launching: null })
    assert.deepEqual(calls, ['launch 620', 'quit portal true', 'launch 620'])
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})


test('Unreal vault: admin room members list packs not imported yet and queue one by id only', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-vault-'))
  const calls: string[][] = []
  const rows = [
    { id: 'aaaaaaaaaaaaaaaa', name: 'Musical Instruments-1a2b3c4d', root: 'fab', accountingState: 'needs-unreal', queued: false, status: 'pending', delivered: 0, reason: null },
    { id: 'bbbbbbbbbbbbbbbb', name: 'Abandoned Hospital-0f0f0f0f', root: 'fab', accountingState: 'needs-unreal', queued: true, status: 'done', delivered: 43, reason: null },
    { id: 'cccccccccccccccc', name: 'POLYGON - Town', root: 'fab', accountingState: 'needs-unreal', queued: false, status: 'held', delivered: 0, reason: 'pack-own-licence-unreviewed' },
  ]
  rows.push({ id: 'eeeeeeeeeeeeeeee', name: 'Street Lights', root: 'fab', accountingState: 'needs-unreal', queued: false, status: 'pending', delivered: 0, reason: null })
  const vault = new VaultShelf('D:\\holodeck-work', async args => {
    calls.push(args)
    if (args[0] === 'queue-batch') {
      const picked = args.slice(3).map(id => rows.find(row => row.id === id))
      if (picked.some(row => !row || row.status === 'held')) return JSON.stringify({ accepted: false })
      for (const row of picked) row!.queued = true
      return JSON.stringify({ accepted: true })
    }
    if (args[0] === 'queue') { rows[0]!.queued = true; return '{}' }
    return JSON.stringify(rows)
  })
  const service = createRoomService({ root, origins: [origin], identity: kindRobotsAdapter('https://kr.example.test', mockFetch), heartbeatMs: 100, vault })
  const address = await service.listen(0)
  assert.ok(address && typeof address === 'object')
  const base = 'http://127.0.0.1:' + address.port
  const post = (path: string, actor: number, body: unknown) => fetch(base + '/rooms/' + ROOM + '/' + path, { method: 'POST',
    headers: { Origin: origin, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  try {
    assert.equal((await fetch(base + '/rooms', { method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + identity(1), 'Content-Type': 'application/json' }, body: JSON.stringify(draft()) })).status, 201)
    assert.equal((await post('vault-list', 2, { fresh: false })).status, 403)
    assert.equal((await post('vault-list', 4, { fresh: false })).status, 403)
    assert.equal((await post('vault-list', 1, { path: 'C:\\' })).status, 400)
    const listed = await (await post('vault-list', 1, { fresh: false })).json()
    assert.deepEqual(calls[0], ['list', 'latest', 'D:\\holodeck-work'])
    assert.equal(listed.total, 4); assert.equal(listed.imported, 1)
    assert.equal(JSON.stringify(listed).includes('holodeck-work'), false, 'no host paths reach the client')
    const music = listed.packs.find((p: any) => p.id === 'aaaaaaaaaaaaaaaa')
    assert.equal(music.canQueue, true); assert.equal(music.label, 'Not imported yet')
    assert.equal(listed.packs.find((p: any) => p.id === 'cccccccccccccccc').canQueue, false)
    // Only a listed, eligible id; never a path or an unknown pack.
    assert.equal((await post('vault-queue', 1, { packId: '..\\x' })).status, 400)
    assert.equal((await post('vault-queue', 1, { packId: 'dddddddddddddddd' })).status, 409)
    assert.equal((await post('vault-queue', 1, { packId: 'cccccccccccccccc' })).status, 409)
    assert.equal((await post('vault-queue', 2, { packId: 'aaaaaaaaaaaaaaaa' })).status, 403)
    const queued = await (await post('vault-queue', 1, { packId: 'aaaaaaaaaaaaaaaa' })).json()
    assert.deepEqual(calls.find(c => c[0] === 'queue'), ['queue', 'latest', 'D:\\holodeck-work', 'aaaaaaaaaaaaaaaa'])
    assert.equal(queued.packs.find((p: any) => p.id === 'aaaaaaaaaaaaaaaa').label, 'Queued: imports when the PC is free')
    assert.equal(queued.queued, 1)
    const packIds = ['aaaaaaaaaaaaaaaa', 'eeeeeeeeeeeeeeee']
    assert.equal((await post('vault-queue-batch', 2, { packIds })).status, 403)
    assert.equal((await post('vault-queue-batch', 4, { packIds })).status, 403)
    assert.equal((await post('vault-queue-batch', 1, { packIds: [packIds[0], packIds[0]] })).status, 400)
    assert.equal(calls.filter(c => c[0] === 'queue-batch').length, 0)
    assert.equal((await post('vault-queue-batch', 1, { packIds: [packIds[1], 'cccccccccccccccc'] })).status, 409)
    assert.equal(rows[3]!.queued, false)
    const response = await post('vault-queue-batch', 1, { packIds })
    assert.equal(response.status, 200)
    assert.equal((await response.json()).queued, 2)
    assert.deepEqual(calls.filter(c => c[0] === 'queue-batch').at(-1)?.slice(3), packIds)
  } finally { await service.close(); await rm(root, { recursive: true, force: true }) }
})

test('Unreal vault: off unless the host names its workspace', async () => {
  const run = await launch(await mkdtemp(join(tmpdir(), 'holodeck-vault-off-')))
  try {
    assert.equal((await fetch(run.base + '/rooms', { method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + identity(1), 'Content-Type': 'application/json' }, body: JSON.stringify(draft()) })).status, 201)
    const response = await fetch(run.base + '/rooms/' + ROOM + '/vault-list', { method: 'POST',
      headers: { Origin: origin, Authorization: 'Bearer ' + identity(1), 'Content-Type': 'application/json' }, body: JSON.stringify({ fresh: false }) })
    assert.equal(response.status, 404)
  } finally { await run.service.close() }
})

test('a Kind Robots game has one private seat per signed-in account, by single-use ticket', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-games-'))
  const pages: { game: string; bearer: string; sink: any; inputs: any[]; closed: boolean }[] = []
  const games = { close() {}, async open(game: string, bearer: string, _codecs: unknown, sink: any) {
    const page = { game, bearer, sink, inputs: [] as any[], closed: false }
    pages.push(page)
    return { input: (command: unknown) => { page.inputs.push(command) }, keyPicture() {}, close() { page.closed = true } }
  } }
  const service = createRoomService({ root, origins: [origin], identity: kindRobotsAdapter('https://kr.example.test', mockFetch), heartbeatMs: 60, games })
  const address = await service.listen(0)
  assert.ok(address && typeof address === 'object')
  const base = 'http://127.0.0.1:' + address.port
  const ticket = (actor: number, body: unknown = { game: 'slime-city', codecs: ['h264', 'vp8'] }) => fetch(base + '/games/ticket', { method: 'POST',
    headers: { Origin: origin, Authorization: 'Bearer ' + identity(actor), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const sit = async (token: string, from = origin) => {
    const ws = new WebSocket(base.replace('http:', 'ws:') + '/games/play', { origin: from }), events: any[] = [], frames: Buffer[] = []
    ws.on('message', (raw, binary) => { if (binary) frames.push(raw as Buffer); else events.push(JSON.parse(raw.toString())) })
    ws.on('error', () => {})
    const closed = new Promise<number>(resolve => ws.on('close', resolve))
    ws.on('open', () => ws.send(JSON.stringify({ type: 'game-join', ticket: token })))
    return { ws, events, frames, closed }
  }
  const until = async (check: () => unknown, what: string) => { for (let i = 0; i < 200; i++) { if (check()) return; await new Promise(resolve => setTimeout(resolve, 10)) } assert.fail(what) }
  try {
    assert.equal((await ticket(9)).status, 403, 'an account that may not sign in here')
    assert.equal((await ticket(1, { game: 'https://example.com', codecs: ['vp8'] })).status, 400)
    const grant = (await (await ticket(1)).json()).ticket
    assert.equal(await (await sit(grant, 'https://foreign.test')).closed, 1006)
    const player = await sit(grant)
    await until(() => pages.length === 1, 'the page opened')
    assert.deepEqual([pages[0]!.game, pages[0]!.bearer], ['slime-city', identity(1)])
    assert.equal(await (await sit(grant)).closed, 1008, 'a ticket works once')
    pages[0]!.sink.playing(); pages[0]!.sink.video({ codec: 'vp8', width: 1280, height: 800 }); pages[0]!.sink.frame({ kind: 'video', key: true, timestamp: 5, data: new Uint8Array([7, 7]) })
    await until(() => player.frames.length === 1, 'a picture')
    assert.deepEqual([...player.frames[0]!], [1, 0, 0, 0, 5, 7, 7])
    player.ws.send(JSON.stringify({ type: 'button', button: 'left', down: true, x: 0.5, y: 0.5 }))
    player.ws.send(JSON.stringify({ type: 'evaluate', expression: '1' }))
    await until(() => pages[0]!.inputs.length === 1, 'the press')
    // The sign-in ends: so does the game.
    active.delete(1)
    assert.equal(await player.closed, 1000)
    assert.deepEqual(player.events.at(-1), { type: 'game-ended', reason: 'denied' })
    assert.ok(pages[0]!.closed)
  } finally { active.add(1); await service.close(); await rm(root, { recursive: true, force: true }) }
})

/** A page's own line to a game people play together. */
const lineTo = (run: { base: string }, path: string, rules: string) => async (actor: number, more: Record<string, unknown> = {}, from = origin) => {
  const ws = new WebSocket(run.base.replace('http:', 'ws:') + path, { origin: from }), heard: any[] = [], closed = new Promise<number>(resolve => ws.on('close', resolve))
  ws.on('message', raw => heard.push(JSON.parse(raw.toString()))); ws.on('error', () => {})
  ws.on('open', () => ws.send(JSON.stringify({ type: 'enter', rules, room: ROOM, key: 'page-of-account-' + actor, bearer: identity(actor), ...more })))
  return { ws, heard, closed, say: (value: unknown) => ws.send(JSON.stringify(value)), last: (type: string) => heard.filter(m => m.type === type).at(-1) }
}
test('WizBattle among people: signed in and in the room, told about in it, and out when access ends (wizbattle/t-008)', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-wizbattle-')), run = await launch(root, undefined, undefined, undefined, undefined, 100)
  const enter = lineTo(run, '/wizbattle/live', RULES)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const watcher = await run.connect(await run.ticket(3))
    await until(() => revision(watcher, 1), 'in the room')
    watcher.send({ type: 'wiz-watch' })
    await until(() => watcher.messages.find(m => m.type === 'wiz-open' && !m.tables.length), 'nothing open yet')
    assert.equal(await (await enter(1, {}, 'https://foreign.test')).closed, 1006)
    assert.equal(await (await enter(9)).closed, 4403, 'no account here')
    assert.equal(await (await enter(1, { room: OTHER })).closed, 4403, 'not that room')
    assert.equal(await (await enter(1, { rules: '1-old' })).closed, 4409, 'a page from before an update')
    assert.equal(await (await enter(1, { extra: 1 })).closed, 1008)
    const one = await enter(1), two = await enter(2)
    await until(() => one.last('hall') && two.last('hall'), 'both in')
    one.say({ type: 'open', setup: { target: 5, bots: 1, skill: 'easy', patience: 10, open: 'any' }, coat: 4, device: 'screen' })
    const open = await until(() => two.last('hall').tables[0], 'the other sees it')
    assert.equal(open.host, 'Account 1')
    await until(() => watcher.messages.find(m => m.type === 'wiz-open' && m.roomId === ROOM && m.tables[0]?.host === 'Account 1'), 'and so does whoever is elsewhere in the room')
    two.say({ type: 'join', table: open.id, coat: 4, device: 'headset' })
    await until(() => one.last('table')?.table.people.length === 2, 'two at the table')
    one.say({ type: 'start' })
    const [mine, theirs] = await Promise.all([one, two].map(page => until(() => page.last('match'), 'a match')))
    assert.notEqual(mine.me, theirs.me)
    await until(() => two.heard.filter(m => m.type === 'see').length > 20 && two.last('see').frame.t > 45, 'the match runs')
    assert.equal(two.heard.find(m => m.type === 'see').frame.up.fighters.length, 3)
    // The first loses the sign-in: out of the match, and it goes on for the other.
    active.delete(1)
    assert.equal(await one.closed, 1000)
    await until(() => two.last('table').table.people.length === 1 && two.last('table').table.host === two.last('table').table.you, 'the other runs it now')
    two.say({ type: 'win' })
    assert.equal(await two.closed, 1008)
  } finally { active.add(1); await run.service.close(); await rm(root, { recursive: true, force: true }) }
})
test('Finders Keepers for two: one hunt over the live line, told about in the room, and a record that is there after a restart (finders-keepers/t-020, t-016)', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-hunt-')), job = { room: 'haystack', job: 'large-needles' }, space = playSpace(), device = 'page'
  let run = await launch(root, undefined, undefined, undefined, undefined, 100)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const watcher = await run.connect(await run.ticket(3)), enter = lineTo(run, '/finders-keepers/live', HUNT_RULES)
    await until(() => revision(watcher, 1), 'in the room')
    watcher.send({ type: 'hunt-watch' })
    assert.equal(await (await enter(1, { rules: '1-old' })).closed, 4409); assert.equal(await (await enter(9)).closed, 4403)
    const one = await enter(1), two = await enter(2)
    await until(() => one.last('hall') && two.last('hall'), 'both in')
    one.say({ type: 'open', job, seed: 7, space, device })
    const open = await until(() => watcher.messages.find(m => m.type === 'hunt-open' && m.roomId === ROOM && m.tables.length)?.tables[0], 'whoever is elsewhere in the room hears of it')
    assert.deepEqual([open.host, open.room, open.full], ['Account 1', 'haystack', false])
    two.say({ type: 'join', table: open.id, space, device })
    await until(() => one.last('table')?.table.people.length === 2 && two.last('state'), 'two at it')
    const { round } = two.last('table').table, wanted = populate(jobOf(job)!.room, jobOf(job)!.challenge, space, 7).things.filter(t => t.wanted)
    one.say({ type: 'start' }); await until(() => two.last('did')?.did.some((h: any) => h.kind === 'start') || two.last('did')?.tally.phase === 'running', 'it runs')
    for (const [i, { id }] of wanted.entries()) {
      const [page, n] = [[one, two][i % 2]!, 2 * (i >> 1) + 1]
      page.say({ type: 'take', round, n, id, how: 'point' }); page.say({ type: 'feed', round, n: n + 1, id })
      await until(() => [one, two].every(p => p.heard.some(m => m.type === 'did' && m.did.some((h: any) => h.kind === 'fed' && h.id === id && h.verdict === 'right'))), 'both see it found')
    }
    const filed = await until(() => two.last('filed')?.filed, 'it is filed')
    assert.deepEqual([filed.board, filed.rank, filed.best], ['pair', 1, true])
    // A sign-in that has lapsed ends one line, and the hunt goes on for the other.
    active.delete(1); assert.equal(await one.closed, 1000); active.add(1)
    await until(() => two.last('table').table.people.length === 1, 'the other stays')
    await run.service.close(); run = await launch(root, undefined, undefined, undefined, undefined, 100)
    const again = await lineTo(run, '/finders-keepers/live', HUNT_RULES)(2)
    await until(() => again.last('hall'), 'back in'); again.say({ type: 'records', job, board: 'pair' })
    const { rows } = await until(() => again.last('records'), 'the board')
    assert.deepEqual(rows.map((row: any) => [row.rank, row.names, row.found, row.mine]), [[1, ['Account 1', 'Account 2'], wanted.length, true]])
  } finally { active.add(1); await run.service.close(); await rm(root, { recursive: true, force: true }) }
})

test('a friend by a link: in while the owner is there, moving, talking and playing, and nothing else of the place', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-friends-'))
  const shelf = await mkdtemp(join(tmpdir(), 'holodeck-friends-media-'))
  await writeFile(join(shelf, 'song.mp3'), 'ID3fixture')
  const media = await PrivateMediaCatalog.create({ identity: kindRobotsAdapter('https://kr.example.test', mockFetch), idKey: Buffer.alloc(32, 31),
    roots: [{ id: 'music', label: 'Music', root: shelf, enabled: true, allowedUserIds: [1, 3], classification: 'reviewed-general', kinds: ['audio'] }] })
  let run = await launch(root, media, undefined, undefined, undefined, 100, 700)
  const door = (body: unknown, from = origin) => fetch(run.base + '/rooms/guest', { method: 'POST', headers: { Origin: from, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const as = (key: string, path: string, body: unknown = {}, method = 'POST') => fetch(run.base + path, { method, headers: { Origin: origin, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, ...method === 'POST' ? { body: JSON.stringify(body) } : {} })
  const last = (peer: { messages: any[] }, type: string) => peer.messages.findLast(m => m.type === type)
  const inside = async (key: string) => { const response = await as(key, '/rooms/' + ROOM + '/ticket'); assert.equal(response.status, 200); return run.connect((await response.json()).ticket) }
  const page = 'page-of-a-friend-0001'
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const owner = await run.connect(await run.ticket(1)), viewer = await run.connect(await run.ticket(3))
    await until(() => revision(owner, 1) && revision(viewer, 1), 'both in')
    for (const peer of [owner, viewer]) peer.send({ type: 'company-watch' })
    assert.deepEqual((await until(() => last(owner, 'company')?.people.length === 2 ? last(owner, 'company') : undefined, 'who is here')).invite, null)
    // Only the owner invites, and nobody else hears of the link.
    viewer.send({ type: 'invite-make' }); await until(() => viewer.messages.find(m => m.type === 'error' && m.scope === 'company' && m.code === 'forbidden'), 'not the viewer\'s to give')
    owner.send({ type: 'invite-make' })
    const { code } = await until(() => last(owner, 'company')?.invite ?? undefined, 'a link')
    assert.equal('invite' in last(viewer, 'company'), false)
    assert.equal((await door({ action: 'look', code }, 'https://foreign.test')).status, 403)
    assert.equal((await door({ action: 'look', code: 'ZZZZZZZZ' })).status, 404)
    assert.deepEqual(await (await door({ action: 'look', code })).json(), { host: 'Account 1', here: true })
    for (const bad of [{ name: '', page }, { name: 'Sam', page: 'x' }, { name: 'Sam', page, id: 1 }]) assert.equal((await door({ action: 'enter', code, ...bad })).status, 400)
    const entered = await (await door({ action: 'enter', code, name: ' Sam ', page })).json()
    assert.deepEqual([entered.name, entered.roomId, entered.here], ['Sam', ROOM, true])
    const { key } = entered, sam = await inside(key), scene = await until(() => revision(sam, 1), 'Sam is in')
    assert.deepEqual(scene.access, { ownerId: 1, editors: [], viewers: [] }, 'not who else may come here')
    sam.send({ type: 'company-watch' })
    const people = (await until(() => { const now = last(viewer, 'company'); return now?.people.length === 3 && now }, 'everybody hears of it')).people
    assert.deepEqual(people.map((p: any) => [p.name, p.guest]), [['Account 1', false], ['Account 3', false], ['Sam', true]])
    assert.equal('invite' in await until(() => last(sam, 'company'), 'Sam too'), false)
    // Where they are, and what is said.
    const pose = (x: number) => ({ mode: 'desktop', head: { position: [x, 1.6, 0], rotation: [0, 0, 0, 1] }, left: null, right: null })
    sam.send({ type: 'pose', revision: 1, sequence: 1, pose: pose(3) }); owner.send({ type: 'pose', revision: 1, sequence: 1, pose: pose(1) })
    const seen = await until(() => last(owner, 'presence')?.players.find((p: any) => p.pose.head.position[0] === 3), 'the owner sees Sam'); assert.equal(seen.appearance.body, 'default')
    await until(() => last(sam, 'presence')?.players.find((p: any) => p.pose.head.position[0] === 1), 'and Sam the owner')
    sam.send({ type: 'chat-send', nonce: 'a'.repeat(32), text: 'Hello' }); owner.send({ type: 'chat-send', nonce: 'b'.repeat(32), text: 'Come in' })
    assert.equal((await until(() => last(owner, 'chat')?.text === 'Hello' ? last(owner, 'chat') : owner.messages.find(m => m.text === 'Hello'), 'heard')).senderId, people[2].id)
    await until(() => sam.messages.find(m => m.type === 'chat' && m.text === 'Come in'), 'answered')
    // Nothing that changes the room, plays its media or opens the desktop.
    for (const [message, scope] of [[{ type: 'hold', objectId: 'x', baseRevision: 1 }, 'interaction'], [{ type: 'sky', baseRevision: 1, sky: {} }, 'sky'], [{ type: 'media-clock', nonce: 'c'.repeat(32) }, 'media'], [{ type: 'voice-join' }, 'voice'], [{ type: 'invite-make' }, 'company'], [{ type: 'commit', edit: edit(scene, 'Mine') }, undefined], [{ type: 'restore', revision: 1, baseRevision: 1 }, undefined], [{ type: 'desktop-watch' }, undefined]] as const) {
      const from = sam.messages.length
      sam.send(message)
      const answer = await until(() => sam.messages.slice(from).find(m => m.type === 'error'), 'refused: ' + message.type)
      assert.deepEqual([answer.code, answer.scope], ['forbidden', scope], message.type)
    }
    // Nor by any other way in there is: every route the service answers an account on turns the key away.
    const source = await readFile(new URL('../service.ts', import.meta.url), 'utf8')
    const routes = source.match(/\/\(ticket\|([a-z|-]+)\)\$\//)![1]!.split('|').filter(route => route !== 'mesh-model'), own = [...source.matchAll(/url === '(\/[a-z][a-z/-]+)'/g)].map(m => m[1]!).filter(path => !['/health', '/rooms/guest'].includes(path))
    assert.ok(routes.length > 25 && own.length >= 10, 'the routes were found')
    for (const path of [...routes.map(route => '/rooms/' + ROOM + '/' + route), '/rooms/' + OTHER + '/ticket', ...own]) { const { status } = await as(key, path); assert.ok(status === 403 || status === 404, path + ' answered ' + status) }
    assert.equal((await as(identity(1), '/media/libraries', {}, 'GET')).status, 200)
    for (const path of ['/media/libraries', '/media/libraries/music/items', '/media/favorites', '/media/playlists', '/media/shared/x', '/media/plex']) { const { status } = await as(key, path, {}, 'GET'); assert.ok(status === 403 || status === 404, path + ' answered ' + status) }
    assert.equal((await as(key, '/games/ticket', { game: 'slime-city' })).status, 404, 'no hidden browser either')
    const band = new WebSocket(run.base.replace('http:', 'ws:') + '/band/live', { origin }); await once(band, 'open')
    band.send(JSON.stringify({ type: 'join', role: 'stage', bearer: key })); assert.equal((await once(band, 'close'))[0], 4403)
    // The games among people are what they came for.
    const line = lineTo(run, '/wizbattle/live', RULES), visit = await line(3, { bearer: key }), host = await line(1)
    await until(() => visit.last('hall') && host.last('hall'), 'both at WizBattle')
    assert.equal(await (await line(3, { bearer: key, room: OTHER })).closed, 4403)
    host.say({ type: 'open', setup: { target: 5, bots: 0, skill: 'easy', patience: 10, open: 'any' }, coat: 1, device: 'screen' })
    const match = await until(() => visit.last('hall').tables[0], 'the match'); visit.say({ type: 'join', table: match.id, coat: 2, device: 'screen' })
    await until(() => host.last('table')?.table.people.some((p: any) => p.name === 'Sam'), 'Sam is in it')
    host.say({ type: 'start' }); await until(() => visit.last('match') && visit.last('see'), 'they play')
    // A change of the room reaches them.
    owner.send({ type: 'commit', edit: edit(revision(owner, 1), 'New name') }); assert.equal((await until(() => revision(sam, 2), 'the change')).name, 'New name')
    // The owner goes: after a moment so do the guests, and the link waits for the owner to come back.
    owner.ws.close(); assert.deepEqual((await (await door({ action: 'look', code })).json()).here, true, 'a line that drops is not somebody leaving')
    await once(sam.ws, 'close'); await visit.closed
    assert.deepEqual(await (await door({ action: 'look', code })).json(), { host: 'Account 1', here: false })
    const away = await as(key, '/rooms/' + ROOM + '/ticket'); assert.deepEqual([away.status, (await away.json()).waitingFor], [503, 'host'])
    assert.equal((await (await door({ action: 'enter', code, name: 'Sam', page })).json()).key, undefined)
    // The service starts again: the link is still good, and Sam comes in by it again.
    await run.service.close(); run = await launch(root, media, undefined, undefined, undefined, 100, 700)
    assert.equal((await as(key, '/rooms/' + ROOM + '/ticket')).status, 403, 'an old key is nobody\'s')
    const back = await run.connect(await run.ticket(1)); await until(() => revision(back, 2), 'the owner is back'); back.send({ type: 'company-watch' })
    const anew = await (await door({ action: 'enter', code, name: 'Sam', page })).json(), returned = await inside(anew.key)
    const { id } = await until(() => last(back, 'company')?.people.find((p: any) => p.guest), 'Sam is back')
    // Shown out: at once, and the link with them.
    back.send({ type: 'guest-out', id }); await once(returned.ws, 'close')
    await until(() => last(back, 'company').invite === null && last(back, 'company').people.length === 1, 'the owner alone')
    assert.equal((await door({ action: 'enter', code, name: 'Sam', page })).status, 404); assert.equal((await as(anew.key, '/rooms/' + ROOM + '/ticket')).status, 403)
  } finally { await run.service.close(); media.close?.(); for (const dir of [root, shelf]) await rm(dir, { recursive: true, force: true }) }
})

test('one song for the room: everybody by their own sign-in, a late one into the middle, and guests told why not', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-song-')), files = join(root, 'music'), own = join(root, 'own'), rooms = join(root, 'rooms')
  await Promise.all([files, own, rooms].map(path => mkdir(path)))
  await Promise.all([writeFile(join(files, 'Tide.mp3'), 'ID3tide'), writeFile(join(files, 'Reef.mp3'), 'ID3reef'), writeFile(join(own, 'Secret.mp3'), 'ID3secret')])
  const library = (id: string, path: string, allowedUserIds: number[]) => ({ id, label: id, root: path, enabled: true, allowedUserIds, classification: 'reviewed-general' as const, kinds: ['audio' as const] })
  const media = await PrivateMediaCatalog.create({ identity: kindRobotsAdapter('https://kr.example.test', mockFetch), idKey: Buffer.alloc(32, 35), roots: [library('music', files, [1, 2, 3]), library('own', own, [1])] })
  const all = (await media.browse(identity(1), 'music')).items, ref = (name: string) => ({ libraryId: 'music', itemId: all.find(item => item.name.startsWith(name))!.id })
  const tide = ref('Tide'), reef = ref('Reef'), secret = { libraryId: 'own', itemId: (await media.browse(identity(1), 'own')).items[0]!.id }
  const run = await launch(rooms, media)
  type Someone = Awaited<ReturnType<typeof run.connect>>
  const states = (peer: Someone) => peer.messages.filter(m => m.type === 'song-state'), state = (peer: Someone, what: string, test: (m: any) => boolean) => until(() => { const last = states(peer).at(-1); return last && test(last) ? last : undefined }, what)
  const song = (item: object, more: object = {}) => ({ item, next: null, playing: true, position: 0, at: Date.now(), ...more })
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const [owner, editor, viewer] = await Promise.all([1, 2, 3].map(async actor => run.connect(await run.ticket(actor)))) as [Someone, Someone, Someone]
    for (const peer of [owner, editor, viewer]) await until(() => revision(peer, 1), 'join')
    // Nobody is told anything who did not ask.
    owner.send({ type: 'song-share', ...song(tide, { next: reef, position: 30 }) })
    const mine = await state(owner, 'shared', m => m.track)
    assert.deepEqual([mine.mine, mine.track.itemId, mine.next.itemId, mine.playing, mine.position, mine.section.count, mine.others], [true, tide.itemId, reef.itemId, true, 30, 0, 0])
    assert.equal(editor.messages.some(m => m.type.startsWith('song-')), false)
    editor.send({ type: 'song-watch' })
    const open = await until(() => editor.messages.find(m => m.type === 'song-open'), 'word of it')
    assert.deepEqual([open.open.mine, open.open.may, open.open.by], [false, 'yes', 'Account 1'])
    assert.equal(JSON.stringify(open).includes(tide.itemId), false, 'the word names no track')
    // Only whose music it is may lead it; and a clock that anybody can ask.
    editor.send({ type: 'song-join', world: 'abyssal' }); owner.send({ type: 'song-world', world: 'faerie' })
    const along = await state(editor, 'listening along', m => m.track && m.keeps)
    assert.deepEqual([along.mine, along.track.name, along.track.itemId, along.position, along.at, along.wonder], [false, all.find(item => item.id === tide.itemId)!.name, tide.itemId, 30, mine.at, null])
    editor.send({ type: 'song-set', ...song(reef) }); await until(() => editor.messages.find(m => m.scope === 'song' && m.code === 'forbidden'), 'not theirs to change')
    editor.send({ type: 'song-clock', nonce: 'a'.repeat(32) })
    assert.ok(Math.abs((await until(() => editor.messages.find(m => m.type === 'song-clock'), 'the time')).at - Date.now()) < 1000)
    // The next part, at one moment for all; not from anybody else, and not for a track that is over.
    editor.send({ type: 'song-move', turn: 1, at: Date.now() + 300 }); owner.send({ type: 'song-move', turn: 9, at: Date.now() + 300 })
    const at = Date.now() + 400
    owner.send({ type: 'song-move', turn: 1, at })
    assert.deepEqual((await state(editor, 'the next part', m => m.section.count === 1)).section, { count: 1, at }); assert.deepEqual((await state(owner, 'and here', m => m.section.count === 1)).section, { count: 1, at })
    // Something rare: by lot from whoever keeps that world, one at a time.
    const whale = { type: 'song-wonder', world: 'abyssal', id: 'abyss-leviathan', seed: 0.25, place: [1, 2, 3], lasts: 60, called: false }
    owner.send(whale); editor.send(whale)
    const seen = (await state(editor, 'a whale', m => m.wonder)).wonder
    assert.deepEqual([seen.id, seen.seed, seen.place, seen.lasts], ['abyss-leviathan', 0.25, [1, 2, 3], 60])
    editor.send({ ...whale, id: 'abyss-coral-moon', called: true })
    // Somebody comes late, into the middle of all of it; the one who was there first goes on drawing the lots.
    viewer.send({ type: 'song-watch' }); viewer.send({ type: 'song-join', world: 'abyssal' })
    const late = await state(viewer, 'the world as it stands', m => m.track)
    assert.deepEqual([late.wonder, late.section, late.position, late.at, late.keeps, late.others], [seen, { count: 1, at }, 30, mine.at, false, 2])
    assert.equal(states(owner).at(-1).wonder, null, 'the owner is in another world')
    viewer.send({ type: 'song-call' }); await until(() => editor.messages.find(m => m.type === 'song-call'), 'a call reaches whoever draws the lots')
    // Whose music it is comes too, and takes the lots over.
    owner.send({ type: 'song-world', world: 'abyssal' }); assert.deepEqual((await state(owner, 'the whale there', m => m.wonder)).wonder, seen); assert.equal(states(owner).at(-1).keeps, true); await state(editor, 'no longer', m => !m.keeps)
    // The next track: a new song, a new first part. Then one that is not everybody's.
    owner.send({ type: 'song-set', ...song(reef) }); const second = await state(viewer, 'the next track', m => m.turn === 2)
    assert.deepEqual([second.track.itemId, second.section.count], [reef.itemId, 0])
    owner.send({ type: 'song-set', ...song(secret) }); await state(owner, 'their own', m => m.track?.itemId === secret.itemId)
    for (const peer of [editor, viewer]) {
      const closed = await state(peer, 'closed', m => m.turn === 3 && !m.track)
      assert.deepEqual([closed.playing, closed.position, closed.wonder, closed.section.count, closed.keeps], [false, 0, null, 0, false]); assert.equal(JSON.stringify(peer.messages).includes(secret.itemId), false, 'nobody is told which it is')
    }
    assert.equal((await until(() => editor.messages.filter(m => m.type === 'song-open').find(m => m.open?.may === 'track'), 'why')).open.by, 'Account 1')
    editor.send({ type: 'song-share', ...song(tide) }); await until(() => editor.messages.find(m => m.scope === 'song' && m.code === 'conflict'), 'one at a time')
    owner.send({ type: 'song-set', ...song(tide) }); await state(editor, 'open again', m => m.turn === 4 && m.track)
    // A friend by a link hears of it, and why there is no music for them.
    owner.send({ type: 'company-watch' }); owner.send({ type: 'invite-make' })
    const { code } = (await until(() => owner.messages.find(m => m.type === 'company' && m.invite), 'a link')).invite
    const door = async (body: object) => (await fetch(run.base + '/rooms/guest', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json()
    const { key } = await door({ action: 'enter', code, name: 'Sam', page: 'page-of-a-friend-0002' })
    const pass = await (await fetch(run.base + '/rooms/' + ROOM + '/ticket', { method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: '{}' })).json(), guest = await run.connect(pass.ticket)
    await until(() => revision(guest, 1), 'guest in'); guest.send({ type: 'song-watch' })
    assert.equal((await until(() => guest.messages.find(m => m.type === 'song-open'), 'word for a guest')).open.may, 'account')
    guest.send({ type: 'song-join', world: 'abyssal' }); await until(() => guest.messages.find(m => m.scope === 'song' && m.code === 'forbidden'), 'no music for a guest'); assert.equal(states(guest).length, 0)
    guest.ws.close()
    // Whose music it was goes, and it is over for everybody.
    owner.ws.close()
    for (const peer of [editor, viewer]) await until(() => peer.messages.find(m => m.type === 'song-left'), 'over')
    assert.equal((await until(() => { const last = editor.messages.filter(m => m.type === 'song-open').at(-1); return last.open ? undefined : last }, 'nobody plays')).open, null)
    editor.send({ type: 'song-share', ...song(tide) }); assert.equal((await until(() => viewer.messages.filter(m => m.type === 'song-open').find(m => m.open?.by === 'Account 2'), 'somebody else plays')).open.may, 'yes')
  } finally {
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('adult catalog sources never enter a room presentation, even for another owner login', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-private-owner-'))
  const general = join(root, 'general'), adult = join(root, 'owner'), rooms = join(root, 'rooms')
  await Promise.all([general, adult, rooms].map(path => mkdir(path)))
  await Promise.all([
    writeFile(join(general, 'General R-rated fixture.mp4'), Buffer.from('00000018667479706d70343200000000', 'hex')),
    writeFile(join(general, 'ordinary.mp3'), 'ID3ordinary'),
    writeFile(join(adult, 'private.mp3'), 'ID3opaque'),
    writeFile(join(adult, 'private.mp4'), Buffer.from('00000018667479706d70343200000000', 'hex')),
    writeFile(join(adult, 'private.png'), Buffer.from('89504e470d0a1a0a00000000', 'hex')),
  ])
  const adapter = kindRobotsAdapter('https://kr.example.test', mockFetch)
  const media = await PrivateMediaCatalog.create({
    identity: { ...adapter, showsMature: async () => true },
    adultOwnerUserId: 1, idKey: Buffer.alloc(32, 41),
    roots: [
      { id: 'general', label: 'General', root: general, enabled: true, allowedUserIds: [1, 2], classification: 'reviewed-general', kinds: ['audio', 'video'] },
      { id: 'owner-fixture', label: 'Owner', root: adult, enabled: true, allowedUserIds: [1, 2], classification: 'reviewed-general', mature: true, kinds: ['audio', 'video', 'image'] },
    ],
  })
  const adultItems = (await media.browse(identity(1), 'owner-fixture')).items
    .map(item => ({ libraryId: 'owner-fixture', itemId: item.id, kind: item.kind }))
  assert.equal(adultItems.length, 3)
  const privateItem = adultItems.find(item => item.kind === 'audio')!
  const selection = ({ libraryId, itemId }: typeof privateItem) => ({ libraryId, itemId })
  const normal = (await media.browse(identity(1), 'general')).items
  const ordinary = { libraryId: 'general', itemId: normal.find(item => item.kind === 'audio')!.id }
  const video = { libraryId: 'general', itemId: normal.find(item => item.kind === 'video')!.id }
  assert.equal((await media.readRange(identity(1), privateItem.libraryId, privateItem.itemId, 'bytes=0-0')).data.toString(), 'I')
  await assert.rejects(media.readRange(identity(2), privateItem.libraryId, privateItem.itemId, 'bytes=0-0'), /Media unavailable/)
  const run = await launch(rooms, media)
  try {
    assert.equal((await run.post('/rooms', 1, draft())).status, 201)
    const owner = await run.connect(await run.ticket(1))
    const secondOwner = await run.connect(await run.ticket(1))
    const editor = await run.connect(await run.ticket(2))
    for (const peer of [owner, secondOwner, editor]) await until(() => revision(peer, 1), 'join')
    const song = (item: object, next: object | null = null) => ({ item, next, playing: true, position: 0, at: Date.now() })
    secondOwner.send({ type: 'song-watch' })
    await until(() => secondOwner.messages.find(m => m.type === 'song-open' && m.open === null), 'watch acknowledges no room song')
    for (const [index, item] of adultItems.entries()) {
      owner.send({ type: 'media-create', item: selection(item) })
      await until(() => owner.messages.filter(m => m.scope === 'media' && m.code === 'forbidden').length > index, 'adult room creation denied: ' + item.kind)
    }
    owner.send({ type: 'song-share', ...song(selection(privateItem)) })
    await until(() => owner.messages.find(m => m.scope === 'song' && m.code === 'forbidden'), 'adult song creation denied')
    assert.equal(secondOwner.messages.some(m => m.type === 'media-invite' || m.type === 'media-state' || (m.type === 'song-open' && m.open)), false)
    owner.send({ type: 'media-create', item: video })
    const shown = await until(() => owner.messages.find(m => m.type === 'media-state' && m.kind === 'video'), 'ordinary R-rated fixture can be shared')
    await until(() => editor.messages.find(m => m.type === 'media-invite'), 'general video invitation')
    editor.send({ type: 'media-join', sessionId: shown.sessionId })
    await until(() => editor.messages.find(m => m.type === 'media-state' && m.item.itemId === video.itemId), 'general video shared')
    owner.send({ type: 'song-share', ...song(ordinary, selection(privateItem)) })
    const listening = await until(() => owner.messages.find(m => m.type === 'song-state' && m.track?.itemId === ordinary.itemId), 'ordinary song')
    assert.equal(listening.next, null, 'adult next track has no room metadata')
    await until(() => secondOwner.messages.find(m => m.type === 'song-open' && m.open?.may === 'yes'), 'ordinary song invitation')
    secondOwner.send({ type: 'song-join', world: null })
    await until(() => secondOwner.messages.find(m => m.type === 'song-state' && m.track?.itemId === ordinary.itemId), 'ordinary song shared')
    owner.send({ type: 'song-set', ...song(selection(privateItem)) })
    await until(() => secondOwner.messages.find(m => m.type === 'song-left'), 'adult switch ends existing room presentation')
    for (const item of adultItems) {
      assert.equal(JSON.stringify(secondOwner.messages).includes(item.itemId), false)
      assert.equal(JSON.stringify(editor.messages).includes(item.itemId), false)
    }
  } finally {
    await run.service.close()
    await rm(root, { recursive: true, force: true })
  }
})
const guestTlsAvailable = spawnSync('openssl', ['version'], { stdio: 'ignore' }).status === 0

test('a supervised guest grant reveals only the current ordinary presentation', { skip: !guestTlsAvailable }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-guest-presentation-'))
  const files = join(root, 'media'), rooms = join(root, 'rooms'), key = join(root, 'fixture-key.pem'), cert = join(root, 'fixture-cert.pem')
  await mkdir(files); await mkdir(rooms)
  await writeFile(join(files, 'fixture-one.mp3'), 'ID3one')
  await writeFile(join(files, 'fixture-two.mp3'), 'ID3two')
  await writeFile(join(files, 'ordinary.mp4'), Buffer.from('00000018667479706d70343200000000', 'hex'))
  await writeFile(join(files, 'original.png'), Buffer.from('89504e470d0a1a0a00000000', 'hex'))
  await writeFile(join(files, 'other.png'), Buffer.from('89504e470d0a1a0a00000001', 'hex'))
  const ssl = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert,
    '-days', '1', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'], { stdio: 'ignore' })
  assert.equal(ssl.status, 0)
  const tls = { key: await readFile(key), cert: await readFile(cert) }
  const media = await PrivateMediaCatalog.create({ identity: kindRobotsAdapter('https://kr.example.test', mockFetch),
    idKey: Buffer.alloc(32, 29), roots: [{ id: 'music', label: 'Music', root: files, enabled: true, allowedUserIds: [1],
      classification: 'reviewed-general', kinds: ['audio', 'video', 'image'] }] })
  const items = (await media.browse(identity(1), 'music')).items
  const one = { libraryId: 'music', itemId: items.find(item => item.name.includes('one'))!.id }
  const two = { libraryId: 'music', itemId: items.find(item => item.name.includes('two'))!.id }
  const ref = (name: string) => ({ libraryId: 'music', itemId: items.find(item => item.name === name)!.id })
  const service = createRoomService({ root: rooms, origins: [origin], identity: kindRobotsAdapter('https://kr.example.test', mockFetch), tls, media })
  const address = await service.listen(0)
  assert.ok(address && typeof address === 'object')
  const port = address.port
  const request = (path: string, method: string, { bearer, cookie, body, range }: { bearer?: string; cookie?: string; body?: unknown; range?: string } = {}) =>
    new Promise<{ status: number; text: string; cookie?: string }>((resolve, reject) => {
      const raw = body === undefined ? '' : JSON.stringify(body)
      const req = tlsRequest({ hostname: '127.0.0.1', port, path, method, ca: tls.cert,
        headers: { Origin: origin, ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}), ...(cookie ? { Cookie: cookie } : {}),
          ...(range ? { Range: range } : {}), ...(raw ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(raw) } : {}) } }, res => {
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer) => chunks.push(chunk))
        res.on('end', () => resolve({ status: res.statusCode!, text: Buffer.concat(chunks).toString(), cookie: res.headers['set-cookie']?.[0]?.split(';')[0] }))
        res.on('error', reject)
      })
      req.on('error', reject); req.end(raw)
    })
  const connect = async (bearer: string) => {
    const ticket = await request('/rooms/' + ROOM + '/ticket', 'POST', { bearer, body: {} })
    assert.equal(ticket.status, 200)
    const ws = new WebSocket('wss://127.0.0.1:' + port + '/socket', { origin, ca: tls.cert })
    const messages: any[] = []
    ws.on('message', data => messages.push(JSON.parse(data.toString())))
    await once(ws, 'open')
    const send = (value: unknown) => ws.send(JSON.stringify(value))
    send({ type: 'join', ticket: JSON.parse(ticket.text).ticket })
    await until(() => revision({ messages }, 1), 'connected')
    return { ws, messages, send }
  }
  try {
    assert.equal((await request('/rooms', 'POST', { bearer: identity(1), body: draft() })).status, 201)
    const owner = await connect(identity(1))
    owner.send({ type: 'company-watch' })
    owner.send({ type: 'invite-make' })
    const invite = await until(() => owner.messages.find(m => m.type === 'company' && m.invite)?.invite, 'guest link')
    const visit = async (name: string, page: string) => {
      const response = await request('/rooms/guest', 'POST', { body: { action: 'enter', code: invite.code, name, page } })
      const guest = JSON.parse(response.text)
      assert.equal(typeof guest.key, 'string')
      return { key: guest.key as string, ...await connect(guest.key) }
    }
    const first = await visit('Visitor One', 'a'.repeat(24))
    owner.send({ type: 'media-create', item: one })
    const hostState = await until(() => owner.messages.find(m => m.type === 'media-state'), 'ordinary presentation')
    const offered = async (peer: typeof first, channel: string, check: (s: any) => boolean = () => true) => until(() =>
      peer.messages.filter(m => m.type === 'guest-presentation' && m.channel === channel && check(m.state)).at(-1), 'visitor ' + channel)
    const watch = (await offered(first, 'watch', s => !!s)).state
    assert.deepEqual(Object.keys(watch).sort(), ['at', 'handle', 'kind', 'playing', 'position', 'revision'])
    assert.ok(!JSON.stringify(first.messages).includes(one.itemId))
    const late = await visit('Visitor Two', 'b'.repeat(24))
    const lateWatch = (await offered(late, 'watch', s => !!s)).state
    assert.notEqual(watch.handle, lateWatch.handle)
    const issue = (handle: string, bearer: string) => request('/media/presentation/' + handle, 'POST', { bearer })
    assert.equal((await issue(watch.handle, late.key)).status, 403)
    assert.equal((await issue(watch.handle, identity(1))).status, 403)
    const granted = await issue(watch.handle, first.key)
    assert.equal(granted.status, 201)
    assert.ok(granted.cookie)
    const path = JSON.parse(granted.text).path
    assert.equal((await request(path, 'GET')).status, 403)
    assert.equal((await request(path, 'GET', { cookie: granted.cookie, range: 'bytes=0-2' })).text, 'ID3')
    const renewed = await issue(watch.handle, first.key)
    assert.equal(JSON.parse(renewed.text).path, path)
    assert.equal((await request(path, 'GET', { cookie: granted.cookie })).status, 403)
    assert.equal((await request(path, 'GET', { cookie: renewed.cookie })).status, 200)
    assert.equal((await request(path + '/renew', 'POST', { bearer: first.key, cookie: granted.cookie })).status, 403)
    assert.equal((await request('/media/libraries/music/items/' + one.itemId + '/playback', 'POST', { bearer: first.key })).status, 403)
    first.send({ type: 'media-control', sessionId: hostState.sessionId, revision: 1, action: 'play' })
    await until(() => first.messages.find(m => m.type === 'error' && m.code === 'forbidden'), 'guest cannot control')
    owner.send({ type: 'media-control', sessionId: hostState.sessionId, revision: 1, action: 'play' })
    await offered(first, 'watch', s => s?.playing)
    owner.send({ type: 'media-control', sessionId: hostState.sessionId, revision: 2, action: 'seek', position: 13 })
    await offered(late, 'watch', s => s?.position >= 13)
    owner.send({ type: 'media-control', sessionId: hostState.sessionId, revision: 3, action: 'pause' })
    await offered(first, 'watch', s => s?.revision === 4 && s.playing === false)
    owner.send({ type: 'media-control', sessionId: hostState.sessionId, revision: 4, action: 'stop' })
    await offered(first, 'watch', s => s === null)
    assert.equal((await issue(watch.handle, first.key)).status, 403)
    assert.equal((await request(path, 'GET', { cookie: renewed.cookie })).status, 403)
    owner.send({ type: 'media-create', item: ref('ordinary.mp4') })
    const film = await offered(first, 'watch', state => state?.kind === 'video')
    const filmGrant = await issue(film.state.handle, first.key)
    assert.equal(filmGrant.status, 201)
    assert.equal(JSON.parse(filmGrant.text).mime, 'video/mp4')
    const filmId = owner.messages.filter(m => m.type === 'media-state').at(-1).sessionId
    owner.send({ type: 'media-control', sessionId: filmId, revision: 1, action: 'stop' })
    await until(() => first.messages.findLast(m => m.type === 'guest-presentation' && m.channel === 'watch')?.state === null || undefined, 'film ended')
    owner.send({ type: 'media-create', item: ref('original.png') })
    const picture = await offered(first, 'watch', state => state?.kind === 'image')
    const pictureGrant = await issue(picture.state.handle, first.key)
    assert.equal(pictureGrant.status, 201)
    assert.equal(JSON.parse(pictureGrant.text).mime, 'image/png')
    const photoId = owner.messages.filter(m => m.type === 'media-state').at(-1).sessionId
    owner.send({ type: 'media-control', sessionId: photoId, revision: 1, action: 'show', item: ref('other.png') })
    const other = await offered(first, 'watch', state => state?.kind === 'image' && state.handle !== picture.state.handle)
    assert.equal((await issue(picture.state.handle, first.key)).status, 403)
    assert.equal((await request(JSON.parse(pictureGrant.text).path, 'GET', { cookie: pictureGrant.cookie })).status, 403)
    const expiryGrant = await issue(other.state.handle, first.key)
    const at = Date.now()
    const clock = mock.method(Date, 'now', () => at + 121_000)
    try { assert.equal((await request(JSON.parse(expiryGrant.text).path, 'GET', { cookie: expiryGrant.cookie })).status, 403) }
    finally { clock.mock.restore() }
    const song = (item: object) => ({ item, next: null, position: 0, at: Date.now(), playing: true })
    owner.send({ type: 'song-share', ...song(one) })
    const listen = await offered(first, 'listen', s => !!s)
    const receipt = await issue(listen.state.handle, first.key)
    assert.equal(receipt.status, 201)
    const listenPath = JSON.parse(receipt.text).path
    owner.send({ type: 'song-set', ...song(two) })
    const replacement = await offered(first, 'listen', s => s && s.handle !== listen.state.handle)
    assert.equal((await request(listenPath, 'GET', { cookie: receipt.cookie })).status, 403)
    assert.equal((await issue(listen.state.handle, first.key)).status, 403)
    const newGrant = await issue(replacement.state.handle, first.key)
    assert.equal(newGrant.status, 201)
    const closed = once(first.ws, 'close'); first.ws.close(); await closed
    assert.equal((await request(JSON.parse(newGrant.text).path, 'GET', { cookie: newGrant.cookie })).status, 403)
    const lateListen = await offered(late, 'listen', state => !!state)
    const lateGrant = await issue(lateListen.state.handle, late.key)
    assert.equal(lateGrant.status, 201)
    const hostClosed = once(owner.ws, 'close'); owner.ws.close(); await hostClosed
    await offered(late, 'listen', state => state === null)
    assert.equal((await request(JSON.parse(lateGrant.text).path, 'GET', { cookie: lateGrant.cookie })).status, 403)
  } finally {
    await service.close()
    await rm(root, { recursive: true, force: true })
  }
})


test('installed high-dive files require a trusted origin and an admin', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-high-dive-'))
  const reads: string[] = []
  const service = createRoomService({ root, origins: [origin],
    identity: kindRobotsAdapter('https://kr.example.test', mockFetch),
    highDiveAssets: async id => {
      reads.push(id)
      if (id !== 'midnight') throw Error('Unavailable')
      return { bytes: runtimeBytes, contentType: 'model/gltf-binary' }
    },
  })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const base = 'http://127.0.0.1:' + address.port + '/games/high-dive/assets/'
    const admin = { Origin: origin, Authorization: 'Bearer ' + identity(1) }
    assert.equal((await fetch(base + 'midnight')).status, 403)
    assert.equal((await fetch(base + 'midnight', { headers: { Origin: origin } })).status, 403)
    assert.equal((await fetch(base + 'midnight', { headers: { ...admin, Authorization: 'Bearer ' + identity(2) } })).status, 403)
    assert.equal((await fetch(base + 'midnight', { headers: { ...admin, Origin: 'https://untrusted.invalid' } })).status, 403)
    assert.equal((await fetch(base + 'unknown', { headers: admin })).status, 404)
    assert.equal((await fetch(base + 'midnight', { method: 'POST', headers: admin })).status, 405)
    assert.deepEqual(reads, [])
    const file = await fetch(base + 'midnight', { headers: admin })
    assert.equal(file.status, 200)
    assert.equal(file.headers.get('cache-control'), 'private, no-store')
    assert.equal(file.headers.get('content-type'), 'model/gltf-binary')
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), runtimeBytes)
    assert.equal((await fetch(base + 'meow', { headers: admin })).status, 404)
    assert.deepEqual(reads, ['midnight', 'meow'])
  } finally {
    await service.close()
    await rm(root, { recursive: true, force: true })
  }
})

test('public Tarot bridge rechecks the anonymous authority and does not cache rows or leak art',async()=>{
  const root=await mkdtemp(join(tmpdir(),'room-tarot-'))
  let state:'public'|'revoked'|'failed'='public', calls=0
  const service=createRoomService({root,origins:[origin],identity:kindRobotsAdapter('https://kr.example.test',mockFetch),
    tarotReader:async()=>{
      calls++
      if(state==='failed')throw Error('unavailable')
      return {success:true,data:state==='public'?[{slug:'zuzu',title:'Zuzu Tarot',backUrl:'/private/back',cards:Array.from({length:78},(_,i)=>({key:'card-'+i,title:'Card '+i,imageUrl:'/private/art'}))}]:[]}
    }})
  try {
    const address=await service.listen(0)
    assert.ok(address&&typeof address==='object')
    const url='http://127.0.0.1:'+address.port+'/games/free-play/tarot'
    assert.equal((await fetch(url,{headers:{Origin:'https://unauthorized.example'}})).status,403)
    assert.equal(calls,0)
    const fetchDeck=()=>fetch(url,{headers:{Origin:origin}})
    const first=await fetchDeck()
    assert.match(first.headers.get('cache-control')??'',/no-store/)
    const data=await first.json()
    assert.equal(data.decks[0].cards.length,78)
    assert.ok(!JSON.stringify(data).includes('/private/'))
    state='revoked'
    assert.deepEqual(await (await fetchDeck()).json(),{decks:[]})
    state='failed'
    assert.equal((await fetchDeck()).status,503)
    assert.equal(calls,3)
  } finally {await service.close();await rm(root,{force:true,recursive:true})}
})
