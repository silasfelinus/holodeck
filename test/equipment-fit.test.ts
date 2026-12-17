import assert from 'node:assert/strict'
import test from 'node:test'
import { buildNexusPortLayouts } from '../packages/scene-protocol/nexus-port.ts'
import { nexusStyleKits } from '../packages/scene-protocol/style-kit.ts'
import { equipmentFitMatches, resolveFittedEquipment } from '../packages/scene-protocol/equipment-fit.ts'
import type { FitReceipt } from '../packages/scene-protocol/equipment-fit.ts'
import type { EquipmentSlot } from '../packages/scene-protocol/style-kit.ts'

const room = '00000000-0000-4000-8000-000000000068'
const digest = 'a'.repeat(64)
const asset = { id: 'synthetic-equipment', revision: 2 }
const pose = { position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number] }
function fixture(slot: EquipmentSlot) {
  const kit = nexusStyleKits()[0]!
  kit.slots[slot].asset = asset
  const receipt: FitReceipt = {
    schemaVersion: 1, asset, artifactSha256: digest, kitId: kit.id, kitRevision: kit.revision, slot,
    dimensions: [0.24, 0.17, 0.02], mount: pose, surface: { width: 0.226, height: 0.156 },
    handedness: null, rigged: false,
  }
  return { kit, receipt }
}
test('tablet interaction surface and grip match exact kit, asset revision and verified bytes', () => {
  const { kit, receipt } = fixture('tablet')
  const check = (r: unknown) => equipmentFitMatches(kit, 'tablet', asset, digest, r)
  assert.equal(check(receipt), true)
  assert.equal(check({ ...receipt, asset: { ...asset, revision: 1 } }), false)
  assert.equal(check({ ...receipt, artifactSha256: 'b'.repeat(64) }), false)
  assert.equal(check({ ...receipt, kitRevision: 2 }), false)
  assert.equal(check({ ...receipt, surface: { width: 0.4, height: 0.156 } }), false)
  assert.equal(check({ ...receipt, mount: { ...pose, position: [0.02, 0, 0] } }), false)
  assert.equal(check({ ...receipt, mount: { ...pose, rotation: [0, 0, 0, -1] } }), true)
  assert.equal(check({ ...receipt, dimensions: [Infinity, 0.17, 0.02] }), false)
  assert.equal(check({ ...receipt, action: 'execute' }), false)
})
test('screen requires 16:9 surface and measured mount; gloves cannot be swapped', () => {
  const screen = fixture('display')
  const receipt = { ...screen.receipt, dimensions: [3.4, 2, 0.2], surface: { width: 3.2, height: 1.8 } }
  assert.equal(equipmentFitMatches(screen.kit, 'display', asset, digest, receipt), true)
  assert.equal(equipmentFitMatches(screen.kit, 'display', asset, digest, { ...receipt, surface: { width: 3, height: 2 } }), false)
  for (const hand of ['left', 'right'] as const) {
    const slot = hand === 'left' ? 'left-glove' : 'right-glove'
    const f = fixture(slot)
    const glove = { ...f.receipt, dimensions: [0.12, 0.1, 0.2], surface: null, handedness: hand }
    assert.equal(equipmentFitMatches(f.kit, slot, asset, digest, glove), true)
    assert.equal(equipmentFitMatches(f.kit, slot, asset, digest, { ...glove, handedness: hand === 'left' ? 'right' : 'left' }), false)
  }
})
test('suit requires rig measurement and mirror requires portrait surface', () => {
  const suit = fixture('suit')
  const body = { ...suit.receipt, dimensions: [0.6, 1.8, 0.4], mount: null, surface: null, rigged: true }
  assert.equal(equipmentFitMatches(suit.kit, 'suit', asset, digest, body), true)
  assert.equal(equipmentFitMatches(suit.kit, 'suit', asset, digest, { ...body, rigged: false }), false)
  const mirror = fixture('mirror')
  const glass = { ...mirror.receipt, dimensions: [0.8, 1.8, 0.1], mount: null, surface: { width: 0.7, height: 1.7 } }
  assert.equal(equipmentFitMatches(mirror.kit, 'mirror', asset, digest, glass), true)
  assert.equal(equipmentFitMatches(mirror.kit, 'mirror', asset, digest, { ...glass, surface: { width: 1.7, height: 0.7 } }), false)
})
test('fit checks preserve authorization, explicit suit selection and fallback', async () => {
  const { kit, receipt } = fixture('tablet')
  const m = buildNexusPortLayouts(room)[0]!.manifestation
  let calls = 0
  const lookup = async () => { calls++; return { digest, receipt } }
  assert.deepEqual(await resolveFittedEquipment(m, kit, 'tablet', true, async () => false, lookup),
    { kind: 'fallback', fallback: 'existing-tablet', reason: 'unavailable' })
  assert.equal(calls, 0)
  assert.deepEqual(await resolveFittedEquipment(m, kit, 'tablet', true, async () => true, lookup), { kind: 'asset', asset })
  assert.deepEqual(await resolveFittedEquipment(m, kit, 'tablet', true, async () => true, async () => null),
    { kind: 'fallback', fallback: 'existing-tablet', reason: 'unavailable' })
  const suit = fixture('suit')
  assert.deepEqual(await resolveFittedEquipment(m, suit.kit, 'suit', false, async () => true, lookup),
    { kind: 'fallback', fallback: 'unchanged-avatar', reason: 'not-selected' })
  assert.equal(calls, 1)
})

test('diagonal-only needle envelopes cannot admit display, tablet or mirror surfaces', () => {
  for (const [slot, dimensions, surface, mount] of [
    ['display', [4, 0.01, 0.01], { width: 3.2, height: 1.8 }, pose],
    ['tablet', [0.32, 0.01, 0.01], { width: 0.226, height: 0.156 }, pose],
    ['mirror', [2, 0.01, 0.01], { width: 0.7, height: 1.7 }, null],
  ] as const) {
    const { kit, receipt } = fixture(slot)
    assert.ok(Math.hypot(...dimensions) > Math.hypot(surface.width, surface.height))
    assert.equal(equipmentFitMatches(kit, slot, asset, digest, { ...receipt, dimensions, surface, mount }), false)
  }
})
test('fit lookup cannot revive a revoked entitlement', async () => {
  const { kit, receipt } = fixture('tablet')
  const m = buildNexusPortLayouts(room)[0]!.manifestation
  let permitted = true, checks = 0
  const choice = await resolveFittedEquipment(m, kit, 'tablet', true, async () => {
    checks++
    return permitted
  }, async () => {
    permitted = false
    return { digest, receipt }
  })
  assert.equal(checks, 2)
  assert.deepEqual(choice, { kind: 'fallback', fallback: 'existing-tablet', reason: 'unavailable' })
})
