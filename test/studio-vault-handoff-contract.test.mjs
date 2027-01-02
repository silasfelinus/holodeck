import assert from 'node:assert/strict'
import { test } from 'node:test'

// Contract model, not application code. Both origins, peers and identities are synthetic.
const studioOrigin = 'https://studio.fixture.test'
const roomOrigin = 'https://holodeck.fixture.test'
const maxLease = 10_000
const statuses = ['not-imported', 'queued', 'held', 'preparing']

function pack(value) {
  return value && Object.keys(value).sort().join() === 'id,name,status' &&
    typeof value.id === 'string' && /^[0-9a-f]{16}$/.test(value.id) &&
    typeof value.name === 'string' && /^[^\u0000-\u001f\u007f]{1,160}$/.test(value.name) &&
    statuses.includes(value.status)
}

function makeFixture({ studioAccount = 7, roomAccount = 7 } = {}) {
  const popup = { closed: false }
  const opener = {}
  const nonce = 'synthetic-one-use-request'
  let clock = 100
  let pending = true
  let items = []
  let lease = 0
  let holder = { id: studioAccount, admin: true, session: 1 }
  let room = { actor: roomAccount, admin: true, member: true, connected: true, generation: 1 }
  const requestSession = holder.session
  const requestDeadline = clock + maxLease
  let verifiedReads = 0
  let consumedCapability = false
  const capability = { actor: studioAccount, session: requestSession, purpose: 'read-vault', nonce }
  let publishes = 0
  let imports = 0
  const confirm = ({ requestOrigin = studioOrigin, source = opener, verified = room } = {}) => {
    if (requestOrigin !== studioOrigin || source !== opener || !verified.admin ||
        !verified.member || !verified.connected) return null
    // Model the authority checking its private, one-use capability record before a pack read.
    if (clock >= requestDeadline || consumedCapability || !holder.admin ||
        capability.actor !== verified.actor || holder.id !== verified.actor ||
        capability.session !== holder.session || capability.nonce !== nonce ||
        capability.purpose !== 'read-vault') return null
    consumedCapability = true
    verifiedReads++
    // This identity is from authority, not from request fields.
    return { type: 'studio-vault-result', nonce, actor: verified.actor, generation: verified.generation,
      until: clock + maxLease, items: [{ id: 'aa11bb22cc33dd44', name: 'Fixture light', status: 'queued' }] }
  }
  const revoke = () => { pending = false; items = []; lease = 0 }
  const receive = (data, { origin = roomOrigin, source = popup } = {}) => {
    if (!pending || origin !== roomOrigin || source !== popup || popup.closed ||
        !holder.admin || holder.session !== requestSession || clock >= requestDeadline ||
        !data || Object.keys(data).sort().join() !== 'actor,generation,items,nonce,type,until' || data.type !== 'studio-vault-result' || data.nonce !== nonce ||
        data.actor !== holder.id || !Number.isSafeInteger(data.generation) || data.generation < 1 ||
        !Number.isFinite(data.until) || data.until <= clock || data.until > requestDeadline ||
        !Array.isArray(data.items) || data.items.length > 2000 || !data.items.every(pack)) return false
    pending = false
    items = structuredClone(data.items)
    lease = data.until
    return true
  }
  const rows = () => {
    if (!holder.admin || holder.session !== requestSession || popup.closed || clock >= lease) revoke()
    return items
  }
  const disconnect = ({ origin = roomOrigin, source = popup, id = nonce } = {}) => {
    if (origin === roomOrigin && source === popup && id === nonce) revoke()
  }
  return { confirm, receive, rows, disconnect, popup,
    advance: (ms) => { clock += ms },
    leave: (silent = false) => { room.connected = false; room.generation++; if (!silent) disconnect() },
    rejoin: () => { room.connected = true; room.generation++ },
    revokeMembership: () => { room.member = false; disconnect() },
    revokeRoomAdmin: () => { room.admin = false; disconnect() },
    logout: () => { holder.admin = false; holder.session++ },
    replaceStudioSession: () => { holder = { ...holder, session: holder.session + 1 } },
    counts: () => ({ verifiedReads, publishes, imports }),
  }
}

test('authorized pair can read once; browse never requests data or triggers effects', () => {
  const f = makeFixture()
  assert.deepEqual(f.counts(), { verifiedReads: 0, publishes: 0, imports: 0 })
  const result = f.confirm()
  assert.ok(f.receive(result))
  assert.equal(f.rows()[0].name, 'Fixture light')
  assert.equal(f.receive(result), false)
  assert.deepEqual(f.counts(), { verifiedReads: 1, publishes: 0, imports: 0 })
})

test('reject a different actor even if both accounts are admins', () => {
  const f = makeFixture({ studioAccount: 7, roomAccount: 8 })
  assert.equal(f.confirm(), null)
  assert.equal(f.counts().verifiedReads, 0)
  assert.deepEqual(f.rows(), [])
})

test('reject wrong request origin and wrong result origin or popup', () => {
  const f = makeFixture()
  assert.equal(f.confirm({ requestOrigin: 'https://other.fixture.test' }), null)
  assert.equal(f.confirm({ source: {} }), null)
  const result = f.confirm()
  assert.equal(f.receive(result, { origin: studioOrigin }), false)
  assert.equal(f.receive(result, { source: {} }), false)
})

test('reject stale room-switch generations and replaced Studio sessions in flight', () => {
  const f = makeFixture()
  const old = f.confirm()
  f.leave()
  f.rejoin()
  assert.equal(f.receive(old), false)
  assert.equal(f.confirm(), null, 'spent capability')
  const switched = makeFixture()
  const oldAccount = switched.confirm()
  switched.replaceStudioSession()
  assert.equal(switched.receive(oldAccount), false)
})

test('close, revoke, logout, leave, and expiry erase delivered rows', () => {
  for (const invalidate of [
    (f) => { f.popup.closed = true }, (f) => f.revokeMembership(), (f) => f.revokeRoomAdmin(),
    (f) => f.logout(), (f) => f.leave(), (f) => { f.leave(); f.rejoin() },
    (f) => f.advance(maxLease),
  ]) {
    const f = makeFixture()
    assert.ok(f.receive(f.confirm()))
    invalidate(f)
    assert.deepEqual(f.rows(), [])
  }
})

test('a silently lost room still expires and an unrelated popup cannot revoke', () => {
  const f = makeFixture()
  assert.ok(f.receive(f.confirm()))
  f.disconnect({ source: {} })
  assert.equal(f.rows().length, 1)
  f.leave(true)
  f.advance(maxLease)
  assert.deepEqual(f.rows(), [])
})

test('deny expired nonce and reject credentials, paths, or unknown item status', () => {
  const failed = makeFixture()
  const expired = failed.confirm()
  failed.advance(maxLease)
  assert.equal(failed.receive(expired), false)
  for (const field of [{ token: 'not-allowed' }, { path: 'never-used' }, { status: 'publish' }]) {
    const f = makeFixture()
    const result = f.confirm()
    Object.assign(result.items[0], field)
    assert.equal(f.receive(result), false)
  }
})
