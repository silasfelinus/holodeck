import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseDraft, parseScene, parseSnapshot, SceneError } from '../packages/scene-protocol/index.ts'
import { buildNexusPortLayouts } from '../packages/scene-protocol/nexus-port.ts'
import { SceneStore } from '../packages/scene-protocol/store.ts'
import type { RoomDraft, Snapshot } from '../packages/scene-protocol/index.ts'

const ROOM = 'b9d1ce24-2894-4fb7-a527-858a63c613fc'
function draft(): RoomDraft {
  return { schemaVersion: 1, roomId: ROOM, locationId: 42, name: 'Threshold',
    access: { ownerId: 1, editors: [2], viewers: [3] },
    scene: { spawn: { position: [0, 1.6, 0], rotation: [0, 0, 0, 1] },
      environment: { background: '#123456', ambient: 0.5 }, lights: [],
      objects: [{ id: 'orb', kind: 'prop', asset: { id: 'orb-asset', revision: 2 },
        characterId: null, transform: { position: [0, 1, 2], rotation: [0, 0, 0, 1], scale: [1, 1, 1] },
        collision: true, interaction: 'move' }] } }
}
function edit(s: Snapshot, name = 'Revised') {
  return { baseRevision: s.revision, name, access: s.access, scene: s.scene }
}
function isCode(code: SceneError['code']) { return (err: unknown) => err instanceof SceneError && err.code === code }
test('strict engine-neutral schema rejects paths, unknown fields and unsafe transforms', () => {
  const d = draft()
  assert.deepEqual(parseDraft(d), d)
  assert.throws(() => parseDraft({ ...d, roomId: '../escape' }), isCode('invalid'))
  assert.throws(() => parseDraft({ ...d, schemaVersion: 2 }), isCode('invalid'))
  assert.throws(() => parseScene({ ...d.scene, script: 'eval()' }), isCode('invalid'))
  const o = d.scene.objects[0]!
  for (const invalid of [
    { ...o, asset: { id: '../mesh.glb', revision: 1 } },
    { ...o, transform: { ...o.transform, scale: [0, 1, 1] } },
    { ...o, transform: { ...o.transform, rotation: [0, 0, 0, 0] } },
    { ...o, transform: { ...o.transform, position: [Infinity, 0, 0] } },
    { ...o, interaction: 'execute' },
  ]) assert.throws(() => parseScene({ ...d.scene, objects: [invalid] }), isCode('invalid'))
  assert.throws(() => parseScene({ ...d.scene, objects: [o, o] }), isCode('invalid'))
  assert.throws(() => parseDraft({ ...d, access: { ownerId: 1, editors: [1], viewers: [] } }), isCode('invalid'))
  assert.throws(() => parseSnapshot({ ...d, revision: 2, parentRevision: null, authoredBy: 1, createdAt: new Date().toISOString() }), isCode('invalid'))
})
test('append-only versions survive restart, stale writes and restore without reverting ACL', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-scene-'))
  try {
    const a = new SceneStore(root, async () => true)
    const s1 = await a.create(draft(), 1)
    assert.equal(s1.revision, 1)
    await assert.rejects(a.create(draft(), 1), isCode('conflict'))
    const s2 = await a.commit(ROOM, edit(s1), 2)
    assert.equal(s2.authoredBy, 2)
    await assert.rejects(a.commit(ROOM, edit(s1), 1), isCode('conflict'))
    const b = new SceneStore(root, async () => true)
    assert.deepEqual(await b.read(ROOM, 3), s2)
    assert.deepEqual(await b.read(ROOM, 1, 1), s1)
    const s3 = await b.commit(ROOM, { ...edit(s2), access: { ownerId: 1, editors: [2], viewers: [] } }, 1)
    await assert.rejects(b.read(ROOM, 3, 1), isCode('forbidden'))
    const s4 = await b.restore(ROOM, 1, s3.revision, 1)
    assert.equal(s4.revision, 4)
    assert.equal(s4.name, s1.name)
    assert.deepEqual(s4.access, s3.access)
    assert.deepEqual(await b.read(ROOM, 1, 2), s2)
  } finally { await rm(root, { recursive: true, force: true }) }
})
test('membership, catalog authorization and immutable identity are enforced', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-scene-'))
  try {
    const a = new SceneStore(root, async () => true)
    await assert.rejects(a.create(draft(), 2), isCode('forbidden'))
    const s = await a.create(draft(), 1)
    await assert.rejects(a.commit(ROOM, edit(s), 3), isCode('forbidden'))
    await assert.rejects(a.commit(ROOM, { ...edit(s), access: { ownerId: 1, editors: [2, 4], viewers: [3] } }, 2), isCode('forbidden'))
    await assert.rejects(a.commit(ROOM, { ...edit(s), locationId: 99 }, 1), isCode('invalid'))
    const deny = new SceneStore(root, async (_actor, ref) => ref.kind !== 'asset')
    await assert.rejects(deny.read(ROOM, 1), isCode('forbidden'))
    await assert.rejects(deny.commit(ROOM, edit(s), 1), isCode('forbidden'))
    assert.equal((await a.read(ROOM, 1)).revision, 1)
  } finally { await rm(root, { recursive: true, force: true }) }
})
test('concurrent stores cannot overwrite a revision; corrupt history fails closed', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-scene-'))
  try {
    const a = new SceneStore(root, async () => true)
    const b = new SceneStore(root, async () => true)
    const s = await a.create(draft(), 1)
    const outcomes = await Promise.allSettled([a.commit(ROOM, edit(s, 'A'), 1), b.commit(ROOM, edit(s, 'B'), 2)])
    assert.equal(outcomes.filter(x => x.status === 'fulfilled').length, 1)
    const failure = outcomes.find(x => x.status === 'rejected')
    assert.ok(failure && isCode('conflict')(failure.reason))
    assert.equal((await a.read(ROOM, 1)).revision, 2)
    await writeFile(join(root, ROOM, '4.json'), '{}')
    await assert.rejects(a.read(ROOM, 1), isCode('corrupt'))
  } finally { await rm(root, { recursive: true, force: true }) }
})


test('manifestations persist independently of room snapshots and current ACL governs reads', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-manifestation-'))
  try {
    const a = new SceneStore(root, async () => true)
    const original = await a.create(draft(), 1)
    const [cottage, nexus] = buildNexusPortLayouts(ROOM).map(x => x.manifestation)
    const first = await a.publishManifestation(ROOM, 2, 1, cottage)
    assert.equal(first.authoredBy, 2)
    await a.publishManifestation(ROOM, 1, 1, nexus)
    await assert.rejects(a.publishManifestation(ROOM, 3, 1, { ...cottage, revision: 2 }), isCode('forbidden'))
    await assert.rejects(a.publishManifestation(ROOM, 1, 1, cottage), isCode('conflict'))
    const b = new SceneStore(root, async () => true)
    assert.deepEqual(await b.readManifestation(ROOM, 3, cottage!.id, 1), first)
    assert.deepEqual(await b.read(ROOM, 1), original)
    const next = { ...cottage, revision: 2 }
    const results = await Promise.allSettled([
      a.publishManifestation(ROOM, 1, 1, next), b.publishManifestation(ROOM, 2, 1, next),
    ])
    assert.equal(results.filter(x => x.status === 'fulfilled').length, 1)
    const updated = await a.commit(ROOM, { ...edit(original), access: { ownerId: 1, editors: [2], viewers: [] } }, 1)
    await assert.rejects(b.readManifestation(ROOM, 3, cottage!.id, 1), isCode('forbidden'))
    await assert.rejects(b.publishManifestation(ROOM, 1, 1, { ...next, revision: 3 }), isCode('conflict'))
    assert.equal(updated.revision, 2)
    assert.deepEqual(await b.readManifestation(ROOM, 1, cottage!.id, 1), first)
    await assert.rejects(b.readManifestation(ROOM, 1, '../escape', 1), isCode('invalid'))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('manifestation storage checks character and asset references, not only base room references', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-manifestation-'))
  try {
    const a = new SceneStore(root, async () => true)
    await a.create(draft(), 1)
    const m = buildNexusPortLayouts(ROOM)[0]!.manifestation
    m.scene.objects.push({
      id: 'synthetic-character', kind: 'character', characterId: 9, asset: null,
      transform: { ...m.scene.spawn, scale: [1, 1, 1] }, collision: false, interaction: 'inspect',
    })
    const deny = new SceneStore(root, async (_actor, ref) => ref.kind !== 'character')
    await assert.rejects(deny.publishManifestation(ROOM, 1, 1, m), isCode('forbidden'))
    await a.publishManifestation(ROOM, 1, 1, m)
    await assert.rejects(deny.readManifestation(ROOM, 1, m.id, 1), isCode('forbidden'))
  } finally { await rm(root, { recursive: true, force: true }) }
})


test('shared binding recovery persists only authorized exact layout metadata; stale base and private instance changes fail closed', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-shared-binding-'))
  try {
    const a = new SceneStore(root, async () => true)
    const original = await a.create(draft(), 1)
    const [cottage, nexus] = buildNexusPortLayouts(ROOM).map(x => x.manifestation)
    await a.publishManifestation(ROOM, 1, 1, cottage)
    await a.publishManifestation(ROOM, 1, 1, nexus)
    const binding = { roomId: ROOM, instanceId: 'shared', roomRevision: 1, manifestationId: cottage!.id, manifestationRevision: 1 }
    assert.equal(await a.readSharedBinding(ROOM, 3), null)
    await assert.rejects(a.publishSharedBinding(ROOM, 2, 1, 0, binding), isCode('forbidden'))
    await assert.rejects(a.publishSharedBinding(ROOM, 1, 1, 0, { ...binding, participants: [] }), isCode('invalid'))
    await assert.rejects(a.publishSharedBinding(ROOM, 1, 1, 0, { ...binding, manifestationRevision: 9 }), isCode('not-found'))
    const first = await a.publishSharedBinding(ROOM, 1, 1, 0, binding)
    const b = new SceneStore(root, async () => true)
    assert.deepEqual(await b.readSharedBinding(ROOM, 3), first)
    assert.deepEqual(Object.keys(first).sort(), ['baseRoomRevision', 'binding', 'generation', 'schemaVersion'])
    assert.deepEqual(await b.read(ROOM, 1), original)
    const next = { ...binding, roomRevision: 2, manifestationId: nexus!.id }
    await assert.rejects(b.publishSharedBinding(ROOM, 1, 1, 1, { ...next, instanceId: 'private-one' }), isCode('conflict'))
    const writes = await Promise.allSettled([a.publishSharedBinding(ROOM, 1, 1, 1, next), b.publishSharedBinding(ROOM, 1, 1, 1, next)])
    assert.equal(writes.filter(x => x.status === 'fulfilled').length, 1)
    assert.equal((await b.readSharedBinding(ROOM, 1))!.generation, 2)
    await a.commit(ROOM, { ...edit(original), access: { ownerId: 1, editors: [2], viewers: [] } }, 1)
    await assert.rejects(b.readSharedBinding(ROOM, 3), isCode('forbidden'))
    await assert.rejects(b.readSharedBinding(ROOM, 1), isCode('conflict'))
    await a.publishSharedBinding(ROOM, 1, 2, 2, { ...next, roomRevision: 3 })
    assert.equal((await b.readSharedBinding(ROOM, 1))!.baseRoomRevision, 2)
    await writeFile(join(root, ROOM, 'shared-binding', '2.json'), '{}')
    await assert.rejects(b.readSharedBinding(ROOM, 1), isCode('corrupt'))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('shared binding recovery rechecks target catalog authorization', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-binding-catalog-'))
  try {
    const a = new SceneStore(root, async () => true)
    await a.create(draft(), 1)
    const m = buildNexusPortLayouts(ROOM)[0]!.manifestation
    m.scene.objects.push({ id: 'npc', kind: 'character', characterId: 9, asset: null,
      transform: { ...m.scene.spawn, scale: [1, 1, 1] }, collision: false, interaction: 'inspect' })
    await a.publishManifestation(ROOM, 1, 1, m)
    const binding = { roomId: ROOM, instanceId: 'shared', roomRevision: 1, manifestationId: m.id, manifestationRevision: 1 }
    const deny = new SceneStore(root, async (_actor, ref) => ref.kind !== 'character')
    await assert.rejects(deny.publishSharedBinding(ROOM, 1, 1, 0, binding), isCode('forbidden'))
    await a.publishSharedBinding(ROOM, 1, 1, 0, binding)
    await assert.rejects(deny.readSharedBinding(ROOM, 1), isCode('forbidden'))
  } finally { await rm(root, { recursive: true, force: true }) }
})
