import assert from 'node:assert/strict'
import test from 'node:test'
import { buildNexusPortLayouts } from '../packages/scene-protocol/nexus-port.ts'
import { prepareTransition } from '../packages/scene-protocol/manifestation-transition.ts'
import type { TransitionAuthority } from '../packages/scene-protocol/manifestation-transition.ts'
import type { InstanceBinding } from '../packages/scene-protocol/manifestation.ts'

const roomId = '00000000-0000-4000-8000-000000000064'
const [a, b, c] = buildNexusPortLayouts(roomId).map(l => l.manifestation)
const source: InstanceBinding = { roomId, instanceId: 'one', roomRevision: 4, manifestationId: a!.id, manifestationRevision: a!.revision }
const destination = { ...source, instanceId: 'two', manifestationId: b!.id }
const privateRequest = { mode: 'private', observed: source, destination, members: [{ actorId: 1, arrival: 'workstation' }] }
const sharedRequest = { ...privateRequest, mode: 'shared', destination: { ...destination, instanceId: 'one', roomRevision: 5 },
  members: [{ actorId: 1, arrival: 'workstation' }, { actorId: 2, arrival: 'large-screen' }] }
const auth = (overrides: Partial<TransitionAuthority> = {}): TransitionAuthority => ({
  currentBinding: async () => source,
  currentMembers: async () => [1, 2],
  mayTransition: async () => true,
  mayUseAsset: async () => true,
  destinationReady: async () => true,
  ...overrides,
})

test('private selection remaps semantic coordinates and does not move peers', async () => {
  const original = structuredClone(privateRequest)
  const plan = await prepareTransition(privateRequest, a!, b!, 1, auth())
  assert.equal(plan.destination.instanceId, 'two')
  assert.deepEqual(plan.arrivals, [{ actorId: 1, pose: b!.anchors.find(x => x.capability === 'workstation')!.pose }])
  assert.notDeepEqual(plan.arrivals[0]!.pose, a!.anchors.find(x => x.capability === 'workstation')!.pose)
  assert.deepEqual(privateRequest, original)
  await assert.rejects(prepareTransition({ ...privateRequest, destination: { ...destination, instanceId: 'one' } }, a!, b!, 1, auth()), /separate/)
  await assert.rejects(prepareTransition(privateRequest, a!, b!, 2, auth()), /another participant/)
})
test('shared change requires complete current membership, revision and nonoverlapping arrivals', async () => {
  const plan = await prepareTransition(sharedRequest, a!, b!, 1, auth())
  assert.equal(plan.arrivals.length, 2)
  assert.equal(plan.destination.roomRevision, 5)
  await assert.rejects(prepareTransition({ ...sharedRequest, members: sharedRequest.members.slice(0, 1) }, a!, b!, 1, auth()), /membership/)
  await assert.rejects(prepareTransition({ ...sharedRequest, destination }, a!, b!, 1, auth()), /next instance/)
  await assert.rejects(prepareTransition({ ...sharedRequest, members: [{ actorId: 1, arrival: 'spawn' }, { actorId: 2, arrival: 'spawn' }] }, a!, b!, 1, auth()), /overlap/)
  await assert.rejects(prepareTransition(sharedRequest, a!, b!, 1, auth({ mayTransition: async id => id === 1 })), /not authorized/)
})
test('all three layouts use target spawn/fallback without leaking previous coordinates', async () => {
  for (const target of [b!, c!]) {
    for (const choice of ['spawn', 'fallback']) {
      const req = { ...privateRequest, destination: { ...destination, manifestationId: target.id }, members: [{ actorId: 1, arrival: choice }] }
      const plan = await prepareTransition(req, a!, target, 1, auth())
      assert.deepEqual(plan.arrivals[0]!.pose, choice === 'spawn' ? target.scene.spawn : target.fallback)
    }
  }
})
test('stale bindings, unknown inputs, denied asset, unready destination and races refuse', async () => {
  await assert.rejects(prepareTransition({ ...privateRequest, observed: { ...source, roomRevision: 3 } }, a!, b!, 1, auth()), /changed/)
  await assert.rejects(prepareTransition({ ...privateRequest, coordinate: [0, 0, 0] }, a!, b!, 1, auth()), /fields/)
  const withAsset = structuredClone(b!)
  withAsset.scene.objects.push({ id: 'display', kind: 'prop', characterId: null, asset: { id: 'synthetic-screen', revision: 1 },
    transform: { ...withAsset.scene.spawn, scale: [1, 1, 1] }, collision: false, interaction: 'inspect' })
  await assert.rejects(prepareTransition(privateRequest, a!, withAsset, 1, auth({ mayUseAsset: async () => false })), /asset not authorized/)
  await assert.rejects(prepareTransition(privateRequest, a!, b!, 1, auth({ destinationReady: async () => false })), /not ready/)
  let changed = false
  await assert.rejects(prepareTransition(privateRequest, a!, b!, 1, auth({
    currentBinding: async () => changed ? { ...source, roomRevision: 5 } : source,
    destinationReady: async () => { changed = true; return true },
  })), /changed during/)
  await assert.rejects(prepareTransition(privateRequest, a!, b!, 1, auth({ mayTransition: async () => !changed,
    destinationReady: async () => true })), /not authorized/)
})
test('late permission loss is refused, no previous state mutated', async () => {
  let granted = true
  await assert.rejects(prepareTransition(privateRequest, a!, b!, 1, auth({
    mayTransition: async () => granted,
    destinationReady: async () => { granted = false; return true },
  })), /revoked/)
  assert.equal(source.roomRevision, 4)
})
