import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { planStaticMeshExports } from '../tools/unreal-export-plan.mjs'

const root = '/Game/CuteKitten/Prop'
const material = '/Game/AlchemistsHouse/Mat'
const texture = '/Game/AlchemistsHouse/Tex'
const objectPath = root + '.Prop'
function fixture(dependencies = [material]) {
  const assets = [
    { packageName: root, assetName: 'Prop', className: 'StaticMesh', dependencies },
    { packageName: material, assetName: 'Mat', className: 'Material', dependencies: [texture] },
    { packageName: texture, assetName: 'Tex', className: 'Texture2D', dependencies: [material] },
    { packageName: '/Game/CuteKitten/Cat', assetName: 'Cat', className: 'SkeletalMesh', dependencies: [] },
  ]
  const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, assets }))
  const review = {
    schemaVersion: 1, inventorySha256: createHash('sha256').update(bytes).digest('hex'),
    packs: ['CuteKitten', 'AlchemistsHouse'].map(pack => ({
      pack, conversion: 'allowed', privateBrowserDelivery: 'allowed', evidence: 'Synthetic fixture: ' + pack,
    })),
  }
  return { bytes, review }
}
test('traces cross-pack transitive dependencies and cycles; never executable', () => {
  const { bytes, review } = fixture()
  const result = planStaticMeshExports(bytes, review, [objectPath])
  assert.equal(result.executable, false)
  const entry = result.entries[0]
  assert.equal(entry.status, 'eligible-for-export-review')
  assert.deepEqual(entry.registryPackages, [root, material, texture].sort())
  assert.deepEqual(entry.evidence.map(row => row.pack), ['AlchemistsHouse', 'CuteKitten'])
  assert.equal(entry.executable, false)
  assert.match(entry.proposedFilename, /^[a-f0-9]{32}\.glb$/)
  assert.deepEqual(result, planStaticMeshExports(bytes, review, [objectPath]))
})
test('blocks unreviewed, denied or conversion-only dependency packs', () => {
  const { bytes, review } = fixture()
  for (const packs of [review.packs.slice(0, 1),
    [review.packs[0], { ...review.packs[1], privateBrowserDelivery: 'denied' }],
    [review.packs[0], { ...review.packs[1], conversion: 'unreviewed' }]]) {
    const entry = planStaticMeshExports(bytes, { ...review, packs }, [objectPath]).entries[0]
    assert.equal(entry.status, 'blocked')
    assert.match(entry.reasons.join(' '), /AlchemistsHouse/)
  }
})
test('blocks unknown, external and absent dependencies', () => {
  for (const deps of [null, ['/Engine/EngineMaterials/DefaultMaterial'], ['/Game/CuteKitten/Missing']]) {
    const { bytes, review } = fixture(deps)
    assert.equal(planStaticMeshExports(bytes, review, [objectPath]).entries[0].status, 'blocked')
  }
})
test('rejects stale review, duplicate approvals and duplicate or unknown selection', () => {
  const { bytes, review } = fixture()
  assert.throws(() => planStaticMeshExports(Buffer.concat([bytes, Buffer.from(' ')]), review, [objectPath]), /digest/)
  assert.throws(() => planStaticMeshExports(bytes, { ...review, packs: [...review.packs, review.packs[0]] }, [objectPath]), /duplicate/)
  assert.throws(() => planStaticMeshExports(bytes, review, [objectPath, objectPath]), /unique/)
  assert.throws(() => planStaticMeshExports(bytes, review, ['/Game/CuteKitten/Absent.Absent']), /Unknown/)
})
test('skeletal meshes remain blocked despite a reviewed pack', () => {
  const { bytes, review } = fixture()
  const entry = planStaticMeshExports(bytes, review, ['/Game/CuteKitten/Cat.Cat']).entries[0]
  assert.equal(entry.status, 'blocked')
  assert.match(entry.reasons.join(' '), /static meshes/)
})

test('reviewed non-priority Fab mounts including hyphens are eligible without renaming', () => {
  const pack = 'Low_Poly_Sci-Fi_Corridor'
  const path = '/Game/' + pack + '/Models/Door'
  const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, assets: [
    { packageName: path, assetName: 'Door', className: 'StaticMesh', dependencies: [] },
  ] }))
  const review = { schemaVersion: 1, inventorySha256: createHash('sha256').update(bytes).digest('hex'),
    packs: [{ pack, conversion: 'allowed', privateBrowserDelivery: 'allowed', evidence: 'Synthetic only' }] }
  assert.equal(planStaticMeshExports(bytes, review, [path + '.Door']).entries[0].status, 'eligible-for-export-review')
  assert.equal(planStaticMeshExports(bytes, { ...review, packs: [] }, [path + '.Door']).entries[0].status, 'blocked')
})
