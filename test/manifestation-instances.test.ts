import assert from 'node:assert/strict'
import test from 'node:test'
import { buildNexusPortLayouts } from '../packages/scene-protocol/nexus-port.ts'
import { ManifestationInstances } from '../apps/room-service/manifestation-instances.ts'
import type { InstanceChecks } from '../apps/room-service/manifestation-instances.ts'
import type { InstanceBinding } from '../packages/scene-protocol/manifestation.ts'

const roomId = '00000000-0000-4000-8000-000000000064'
const [a,b,c] = buildNexusPortLayouts(roomId).map(l => l.manifestation)
const source: InstanceBinding = { roomId, instanceId: 'shared', roomRevision: 4, manifestationId: a!.id, manifestationRevision: 1 }
const destination = { ...source, instanceId: 'private-one', manifestationId: b!.id }
const initial = [{ actorId: 1, pose: a!.scene.spawn }, { actorId: 2, pose: a!.fallback }]
const priv = { mode: 'private', observed: source, destination, members: [{ actorId: 1, arrival: 'workstation' }] }
const shared = { mode: 'shared', observed: source, destination: { ...destination, instanceId: 'shared', roomRevision: 5 },
  members: [{ actorId: 1, arrival: 'workstation' }, { actorId: 2, arrival: 'large-screen' }] }
const checks = (extra: Partial<InstanceChecks> = {}): InstanceChecks => ({
  mayTransition: async () => true, mayUseAsset: async () => true,
  mayEnter: async () => true, destinationReady: async () => true,
  hasSharedConsent: () => true, ...extra,
})

test('private commit leaves the other player and source binding untouched', async () => {
  const runtime = new ManifestationInstances(source, initial)
  const plan = await runtime.transition(priv, a!, b!, 1, checks())
  assert.deepEqual(runtime.read('shared'), { binding: source, participants: [initial[1]] })
  assert.deepEqual(runtime.read('private-one'), { binding: destination, participants: plan.arrivals })
  assert.throws(() => runtime.replaceMembers('shared', initial), /already/)
  plan.arrivals[0]!.pose.position[0] = 999
  assert.notEqual(runtime.read('private-one')!.participants[0]!.pose.position[0], 999)
  await assert.rejects(runtime.transition(priv, a!, b!, 2, checks()), /another participant/)
})
test('shared commit replaces all arrivals together, rejects stale revision and wrong room', async () => {
  const runtime = new ManifestationInstances(source, initial)
  const plan = await runtime.transition(shared, a!, b!, 1, checks())
  assert.deepEqual(runtime.read('shared'), { binding: shared.destination, participants: plan.arrivals })
  await assert.rejects(runtime.transition(shared, a!, b!, 1, checks()), /changed/)
  const foreign = { ...c!, roomId: '00000000-0000-4000-8000-000000000065' }
  await assert.rejects(runtime.transition(shared, b!, foreign, 1, checks()), /logical room/)
})
test('geometry failure, denied target and late revocation do not mutate the roster', async () => {
  const runtime = new ManifestationInstances(source, initial)
  const prior = runtime.read('shared')
  await assert.rejects(runtime.transition(shared, a!, b!, 1, checks({ destinationReady: async () => false })), /not ready/)
  await assert.rejects(runtime.transition(shared, a!, b!, 1, checks({ mayEnter: async id => id === 1 })), /not ready/)
  let grant = true
  await assert.rejects(runtime.transition(shared, a!, b!, 1, checks({
    mayEnter: async () => grant, destinationReady: async () => { grant = false; return true },
  })), /revoked/)
  assert.deepEqual(runtime.read('shared'), prior)
  assert.equal(runtime.read('private-one'), null)
})
test('concurrent membership changes or competing transitions cannot partially commit', async () => {
  const runtime = new ManifestationInstances(source, initial)
  await assert.rejects(runtime.transition(shared, a!, b!, 1, checks({
    destinationReady: async () => { runtime.replaceMembers('shared', [initial[0]!]); return true },
  })), /roster changed/)
  assert.deepEqual(runtime.read('shared'), { binding: source, participants: [initial[0]] })
  runtime.replaceMembers('shared', initial)
  const result = await Promise.allSettled([
    runtime.transition(priv, a!, b!, 1, checks()),
    runtime.transition(shared, a!, b!, 2, checks()),
  ])
  assert.equal(result.filter(x => x.status === 'fulfilled').length, 1)
  assert.equal(result.filter(x => x.status === 'rejected').length, 1)
  const all = [...(runtime.read('shared')?.participants ?? []), ...(runtime.read('private-one')?.participants ?? [])]
  assert.deepEqual(all.map(p => p.actorId).sort(), [1, 2])
})

test('shared movement requires fresh explicit consent from every participant for the exact plan', async () => {
  const runtime = new ManifestationInstances(source, initial)
  const prior = runtime.read('shared')
  await assert.rejects(runtime.transition(shared, a!, b!, 1, checks({
    hasSharedConsent: id => id === 1,
  })), /consent missing or revoked/)
  assert.deepEqual(runtime.read('shared'), prior)
  let grant = true
  await assert.rejects(runtime.transition(shared, a!, b!, 1, checks({
    hasSharedConsent: () => grant,
    destinationReady: async () => { grant = false; return true },
  })), /consent missing or revoked/)
  assert.deepEqual(runtime.read('shared'), prior)
  const observed: number[] = []
  const plan = await runtime.transition(shared, a!, b!, 1, checks({
    hasSharedConsent: (id, proposal) => {
      observed.push(id)
      assert.deepEqual(proposal.source, source)
      assert.deepEqual(proposal.destination, shared.destination)
      assert.deepEqual(proposal.arrivals.map(p => p.actorId), [1, 2])
      assert.deepEqual(proposal.arrivals[0]!.pose, b!.anchors.find(x => x.capability === 'workstation')!.pose)
      proposal.arrivals[0]!.pose.position[0] = 999
      return true
    },
  }))
  assert.deepEqual(observed, [1, 2])
  assert.deepEqual(runtime.read('shared')!.participants, plan.arrivals)
  assert.notEqual(plan.arrivals[0]!.pose.position[0], 999)
})
test('private transitions never request peer consent and absent shared consent fails closed', async () => {
  const runtime = new ManifestationInstances(source, initial)
  const prior = runtime.read('shared')
  const missing = checks()
  Reflect.deleteProperty(missing, 'hasSharedConsent')
  await assert.rejects(runtime.transition(shared, a!, b!, 1, missing), /consent missing or revoked/)
  assert.deepEqual(runtime.read('shared'), prior)
  await runtime.transition(priv, a!, b!, 1, checks({
    hasSharedConsent: () => { throw new Error('private transition must not consult shared consent') },
  }))
  assert.deepEqual(runtime.read('shared')!.participants, [initial[1]])
})
