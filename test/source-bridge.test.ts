import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSurfaceRegistry, PrivateSourceSession } from '../packages/source-bridge/index.ts'
import type { Scope, SourceAction } from '../packages/source-bridge/index.ts'

const origin = 'https://fixture.invalid'
const descriptor = { id: 'fixture', path: '/play/fixture', actions: ['choose'] }
const scope: Scope = { actor: 7, room: 'fixture-room', surface: 'fixture' }
function fixture() {
  let now = 100, rev = 0, sourceAllowed = true, roomAllowed = true, applied = 0
  let uncertain = false
  const seen = new Set<string>()
  const read = () => ({ session: 'fixture-session', revision: rev, expiresAt: 1000 })
  const source = {
    async authorize(s: Scope) { return sourceAllowed && s.actor === 7 && s.room === scope.room && s.surface === scope.surface },
    async open() { return read() },
    async read() { return read() },
    async apply(_scope: Scope, action: SourceAction) {
      assert.equal(action.session, 'fixture-session')
      assert.equal(action.expectedRevision, rev)
      assert.ok(!seen.has(action.operationId))
      seen.add(action.operationId)
      rev++
      applied++
      if (uncertain) throw Error('lost response')
      return read()
    },
  }
  const bridge = new PrivateSourceSession(createSurfaceRegistry(origin, [descriptor]), source,
    () => roomAllowed ? { ownerId: 7, editors: [], viewers: [8] } : null, () => now)
  return { bridge, source, applied: () => applied, expire: () => { now = 1000 },
    revokeSource: () => { sourceAllowed = false }, revokeRoom: () => { roomAllowed = false },
    loseResponse: () => { uncertain = true }, restoreResponse: () => { uncertain = false } }
}
test('exact registry, no arbitrary URL, credentials, encoded paths or query', () => {
  const registry = createSurfaceRegistry(origin, [descriptor])
  assert.equal(registry.destination('fixture'), origin + '/play/fixture')
  assert.throws(() => registry.destination('other'))
  for (const path of ['//evil.invalid/x', '/play/../x', '/play/%2f', '/play/x?token=x', '/play/x#x', 'https://evil.invalid/x', '/play\\x'])
    assert.throws(() => createSurfaceRegistry(origin, [{ ...descriptor, path }]))
  assert.throws(() => createSurfaceRegistry('http://fixture.invalid', [descriptor]))
  assert.throws(() => createSurfaceRegistry(origin, [descriptor, descriptor]))
  assert.throws(() => createSurfaceRegistry(origin, [{ ...descriptor, token: 'fixture' }]))
})
test('source and room authorization are independent and revocation closes session', async () => {
  const f = fixture()
  await assert.rejects(f.bridge.open({ ...scope, actor: 8 }), /denied/)
  await f.bridge.open(scope)
  await f.bridge.acquireFocus('keyboard')
  f.revokeSource()
  await assert.rejects(f.bridge.act('keyboard', 'choose', 'a', 0), /denied/)
  assert.equal(f.applied(), 0)
  assert.equal(f.bridge.status().phase, 'closed')
  const g = fixture()
  await g.bridge.open(scope)
  g.revokeRoom()
  await assert.rejects(g.bridge.acquireFocus('pointer'), /denied/)
  assert.equal(g.bridge.status().focused, null)
})
test('single input focus, stale revisions and duplicates, no auto replay after reconnect', async () => {
  const f = fixture(), b = f.bridge
  await b.open(scope)
  await b.acquireFocus('xr-left')
  await assert.rejects(b.acquireFocus('pointer'), /busy/)
  await b.act('xr-left', 'choose', 'a', 0)
  await assert.rejects(b.act('xr-left', 'choose', 'a', 1), /stale/)
  await assert.rejects(b.act('xr-left', 'choose', 'b', 0), /stale/)
  b.releaseFocus()
  await b.acquireFocus('touch')
  f.loseResponse()
  await assert.rejects(b.act('touch', 'choose', 'b', 1), /unavailable/)
  assert.equal(b.status().phase, 'disconnected')
  assert.equal(b.status().focused, null)
  await b.reconnect()
  assert.equal(b.status().revision, 2)
  assert.equal(b.status().focused, null)
  await b.acquireFocus('keyboard')
  await assert.rejects(b.act('keyboard', 'choose', 'b', 2), /stale/)
  f.restoreResponse()
  await b.act('keyboard', 'choose', 'c', 2)
  assert.equal(f.applied(), 3)
})
test('expiry and explicit close clear focus and deny new actions', async () => {
  const f = fixture()
  await f.bridge.open(scope)
  await f.bridge.acquireFocus('pointer')
  f.expire()
  await assert.rejects(f.bridge.act('pointer', 'choose', 'a', 0), /denied/)
  assert.equal(f.bridge.status().phase, 'closed')
  assert.equal(f.bridge.status().focused, null)
  assert.equal(f.applied(), 0)
})
test('disconnect during in-flight authorization does not dispatch or resurrect session', async () => {
  const f = fixture()
  await f.bridge.open(scope)
  await f.bridge.acquireFocus('keyboard')
  let release!: (allowed: boolean) => void
  f.source.authorize = () => new Promise(resolve => { release = resolve })
  const pending = f.bridge.act('keyboard', 'choose', 'a', 0)
  f.bridge.disconnect()
  release(true)
  await assert.rejects(pending, /stale/)
  assert.equal(f.applied(), 0)
  assert.equal(f.bridge.status().phase, 'disconnected')
  assert.equal(f.bridge.status().focused, null)
})

test('blur while acquiring focus cannot restore input ownership', async () => {
  const f = fixture()
  await f.bridge.open(scope)
  let release!: (allowed: boolean) => void
  f.source.authorize = () => new Promise(resolve => { release = resolve })
  const pending = f.bridge.acquireFocus('keyboard')
  f.bridge.releaseFocus()
  release(true)
  await assert.rejects(pending, /stale/)
  assert.equal(f.bridge.status().focused, null)
  assert.equal(f.bridge.status().phase, 'ready')
})
