import assert from 'node:assert/strict'
import test from 'node:test'
import { bindStyleKit, nexusStyleKits, parseStyleKit, resolveEquipmentVisual, STYLE_SLOTS } from '../packages/scene-protocol/style-kit.ts'
import { buildNexusPortLayouts } from '../packages/scene-protocol/nexus-port.ts'

const room = '00000000-0000-4000-8000-000000000068'
const kits = nexusStyleKits
const allowed = async () => true
const denied = async () => false

test('three authoring kits match layout revisions, all slots unassigned, distinct appearance data', () => {
  const layouts = buildNexusPortLayouts(room)
  const all = kits()
  assert.equal(new Set(all.map(k => JSON.stringify(k.palette))).size, 3)
  for (let i = 0; i < layouts.length; i++) {
    const kit = bindStyleKit(layouts[i]!.manifestation, all[i])
    assert.deepEqual(Object.keys(kit.slots), [...STYLE_SLOTS])
    assert.ok(Object.values(kit.slots).every(s => s.asset === null))
  }
  assert.notEqual(all[0]!.slots.tablet.label, all[1]!.slots.tablet.label)
  assert.throws(() => bindStyleKit(layouts[0]!.manifestation, all[1]), /revision/)
  assert.throws(() => bindStyleKit(layouts[0]!.manifestation, { ...all[0], revision: 2 }), /revision/)
})
test('fourth synthetic kit binds without changing a capability or registering a new tool', () => {
  const m = buildNexusPortLayouts(room)[0]!.manifestation
  const kit = { ...kits()[0]!, id: 'moonbase', revision: 5, palette: { base: '#111111', accent: '#ffffff', trim: '#aaaaaa' } }
  const updated = { ...m, styleKit: { id: kit.id, revision: kit.revision } }
  assert.deepEqual(bindStyleKit(updated, kit), parseStyleKit(kit))
  assert.deepEqual(updated.anchors, m.anchors)
  assert.deepEqual(updated.scene, m.scene)
})
test('strict data contract rejects unknown commands, paths, slots, bad poses and aspect', () => {
  const k = kits()[0]!
  assert.throws(() => parseStyleKit({ ...k, permissions: ['admin'] }), /unknown/)
  const missing = { ...k.slots }
  Reflect.deleteProperty(missing, 'left-glove')
  assert.throws(() => parseStyleKit({ ...k, slots: missing }), /unknown/)
  assert.throws(() => parseStyleKit({ ...k, slots: { ...k.slots, tablet: { label: 'unsafe', asset: { id: '../path', revision: 1 } } } }), /identifier/)
  assert.throws(() => parseStyleKit({ ...k, screenMount: { ...k.screenMount, aspect: '1:1' } }), /aspect/)
  assert.throws(() => parseStyleKit({ ...k, gripOffsets: { ...k.gripOffsets, tablet: { position: [1, 0, 0], rotation: [0, 0, 0, 1] } } }), /offset/)
  assert.throws(() => parseStyleKit({ ...k, gripOffsets: { ...k.gripOffsets, tablet: { position: [0, 0, 0], rotation: [1, 1, 0, 0] } } }), /normalized/)
})
test('equipment resolves only exact authorized compatible asset revisions and safe fallbacks', async () => {
  const k = kits()[1]!
  const ref = { id: 'synthetic-tablet', revision: 7 }
  k.slots.tablet.asset = ref
  const seen: unknown[] = []
  const choice = await resolveEquipmentVisual(k, 'tablet', true, async a => { seen.push(a); return true },
    async (slot, a) => { seen.push([slot, a]); return true })
  assert.deepEqual(choice, { kind: 'asset', asset: ref })
  assert.deepEqual(seen, [ref, ['tablet', ref]])
  assert.deepEqual(await resolveEquipmentVisual(k, 'tablet', true, denied, allowed),
    { kind: 'fallback', fallback: 'existing-tablet', reason: 'unavailable' })
  assert.deepEqual(await resolveEquipmentVisual(k, 'tablet', true, allowed, denied),
    { kind: 'fallback', fallback: 'existing-tablet', reason: 'unavailable' })
  assert.deepEqual(await resolveEquipmentVisual(k, 'tablet', true, async () => { throw Error('offline') }, allowed),
    { kind: 'fallback', fallback: 'existing-tablet', reason: 'unavailable' })
  assert.deepEqual(await resolveEquipmentVisual(k, 'right-glove', true, allowed, allowed),
    { kind: 'fallback', fallback: 'controller-glove', reason: 'unassigned' })
})
test('themed clothing requires an explicit selection and cannot replace the player identity', async () => {
  const k = kits()[2]!
  k.slots.suit.asset = { id: 'synthetic-suit', revision: 1 }
  let calls = 0
  assert.deepEqual(await resolveEquipmentVisual(k, 'suit', false, async () => { calls++; return true }, allowed),
    { kind: 'fallback', fallback: 'unchanged-avatar', reason: 'not-selected' })
  assert.equal(calls, 0)
  assert.deepEqual(await resolveEquipmentVisual(k, 'suit', true, allowed, allowed),
    { kind: 'asset', asset: k.slots.suit.asset })
})
