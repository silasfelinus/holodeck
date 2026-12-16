import assert from 'node:assert/strict'
import test from 'node:test'
import { generateKeyPairSync, sign } from 'node:crypto'
import { verifySignedHead, WorldSessionBoundary } from '../packages/eidoverse-adapter/session.ts'
import type { BoundaryDependencies, RoomWorldBinding, WorldDescriptor } from '../packages/eidoverse-adapter/session.ts'

const ROOM = '00000000-0000-4000-8000-000000000025'
const WORLD = 'sha256:' + 'a'.repeat(64)
const OTHER = 'sha256:' + 'b'.repeat(64)
const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const KEY = 'ed25519:' + publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64url')
const binding: RoomWorldBinding = { roomId: ROOM, world: WORLD, sequencerKey: KEY, authority: 'eidoverse' }
const read = { roomId: ROOM, world: WORLD, intent: 'read' }
const write = { ...read, intent: 'write' }
const connection = 'synthetic-connection'
const bearer = 'synthetic.kr.session'
const point = (n: number, head = 'c'.repeat(64), world = WORLD) => ({ world, seq: n, head })
function signed(n: number) {
  const cp = point(n)
  const sig = sign(null, Buffer.from('eidoverse-head:' + cp.world + ':' + cp.seq + ':' + cp.head), privateKey).toString('base64url')
  return { ...cp, sig }
}
const descriptor = (n = 1): WorldDescriptor => ({ dialect: 'eidoverse-log', v: 4, requires: [], checkpoint: point(n) })
function deps(overrides: Partial<BoundaryDependencies> = {}): BoundaryDependencies {
  return {
    identify: async token => token === bearer ? { id: 1, admin: false } : null,
    currentAccess: async (token, room) => token === bearer && room === ROOM ? { ownerId: 1, editors: [], viewers: [] } : null,
    mappedParticipant: async (id, world) => id === 1 && world === WORLD ? 'u-opaque' : null,
    authenticatedParticipant: async (handle, world) => handle === connection && world === WORLD ? 'u-opaque' : null,
    verifiedWorld: async () => descriptor(),
    ...overrides,
  }
}

test('verify pinned signature message against trusted key, scope and canonical encoding', () => {
  const h = signed(3)
  assert.deepEqual(verifySignedHead(h, WORLD, KEY), point(3))
  assert.throws(() => verifySignedHead({ ...h, seq: 4 }, WORLD, KEY), /signature/)
  assert.throws(() => verifySignedHead({ ...h, head: 'd'.repeat(64) }, WORLD, KEY), /signature/)
  assert.throws(() => verifySignedHead(h, OTHER, KEY), /another world/)
  assert.throws(() => verifySignedHead({ ...h, sig: h.sig + '=' }, WORLD, KEY), /encoding/)
  const wrong = generateKeyPairSync('ed25519').publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)
  assert.throws(() => verifySignedHead(h, WORLD, 'ed25519:' + wrong.toString('base64url')), /signature/)
})
test('only a configured Eidoverse room can admit; native mode and client-selected actors refused', async () => {
  const gate = new WorldSessionBoundary(binding, deps())
  assert.deepEqual(await gate.admit(bearer, connection, write), {
    ...write, participant: 'u-opaque', checkpoint: point(1),
  })
  await assert.rejects(gate.admit(bearer, connection, { ...read, world: OTHER }), /scope/)
  await assert.rejects(gate.admit(bearer, connection, { ...read, actor: 'system' }), /fields/)
  await assert.rejects(gate.admit(bearer, 'untrusted-handle', read), /participant/)
  await assert.rejects(new WorldSessionBoundary({ ...binding, authority: 'native' }, deps()).admit(bearer, connection, read), /Native/)
})
test('live KR access and separate opaque upstream identity are required for each admission', async () => {
  let access = { ownerId: 2, editors: [] as number[], viewers: [1] }
  const upstreamArguments: unknown[] = []
  const gate = new WorldSessionBoundary(binding, deps({
    currentAccess: async () => access,
    authenticatedParticipant: async (...args) => { upstreamArguments.push(args); return 'u-opaque' },
    verifiedWorld: async (...args) => { upstreamArguments.push(args); return descriptor() },
  }))
  await gate.admit(bearer, connection, read)
  await assert.rejects(gate.admit(bearer, connection, write), /role/)
  access = { ownerId: 2, editors: [], viewers: [] }
  await assert.rejects(gate.admit(bearer, connection, read), /role/)
  assert.ok(!JSON.stringify(upstreamArguments).includes(bearer))
  await assert.rejects(new WorldSessionBoundary(binding, deps({ authenticatedParticipant: async () => 'u-other' })).admit(bearer, connection, read), /binding/)
  await assert.rejects(new WorldSessionBoundary(binding, deps({ identify: async () => null })).admit(bearer, connection, read), /identity/)
})
test('reject unknown features, versions, cross-world and unverified world descriptors', async () => {
  for (const v of [null, { ...descriptor(), v: 5 }, { ...descriptor(), dialect: 'other' },
    { ...descriptor(), requires: ['eidoverse:object-root@1'] },
    { ...descriptor(), checkpoint: point(1, 'c'.repeat(64), OTHER) }]) {
    const gate = new WorldSessionBoundary(binding, deps({ verifiedWorld: async () => v }))
    await assert.rejects(gate.admit(bearer, connection, read))
  }
})
test('reconnects pass the last accepted checkpoint to the verifier and reject rollback/forks', async () => {
  let next = descriptor(4)
  const priors: unknown[] = []
  const gate = new WorldSessionBoundary(binding, deps({ verifiedWorld: async (_, prior) => { priors.push(prior); return next } }))
  const a = await gate.admit(bearer, connection, read)
  a.checkpoint.head = '0'.repeat(64)
  next = descriptor(3)
  await assert.rejects(gate.admit(bearer, connection, read), /rollback/)
  next = { ...descriptor(4), checkpoint: point(4, 'd'.repeat(64)) }
  await assert.rejects(gate.admit(bearer, connection, read), /conflicting/)
  next = descriptor(5)
  assert.equal((await gate.admit(bearer, connection, read)).checkpoint.seq, 5)
  assert.deepEqual(priors, [null, point(4), point(4), point(4)])
})
test('revocation during upstream verification and concurrent stale admissions fail closed', async () => {
  let active = true
  const revoked = new WorldSessionBoundary(binding, deps({
    identify: async () => active ? { id: 1, admin: false } : null,
    verifiedWorld: async () => { active = false; return descriptor() },
  }))
  await assert.rejects(revoked.admit(bearer, connection, write), /revoked/)
  let connected = true
  const disconnected = new WorldSessionBoundary(binding, deps({
    authenticatedParticipant: async () => connected ? 'u-opaque' : null,
    verifiedWorld: async () => { connected = false; return descriptor() },
  }))
  await assert.rejects(disconnected.admit(bearer, connection, write), /participant/)
  let release!: (value: WorldDescriptor) => void
  let entered!: () => void
  const waiting = new Promise<void>(resolve => { entered = resolve })
  let calls = 0
  const gate = new WorldSessionBoundary(binding, deps({
    verifiedWorld: async () => {
      if (++calls === 1) return new Promise(resolve => { release = resolve; entered() })
      return descriptor(2)
    },
  }))
  const first = gate.admit(bearer, connection, read)
  await waiting
  await gate.admit(bearer, connection, read)
  release(descriptor())
  await assert.rejects(first, /advanced/)
})
