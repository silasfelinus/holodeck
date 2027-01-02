import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { looksLikeTexture, planStaticMeshExports } from '../tools/unreal-export-plan.mjs'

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

test('audited UE 5.7 stock dependencies are recorded, not a wildcard exemption', () => {
  const pack = 'Kobo_ForestVillage'
  const path = '/Game/' + pack + '/Meshes/SM-Pot-01'
  const mat = '/Game/' + pack + '/Materials/M-ClayMaster'
  const stock = [
    '/Script/NavigationSystem',
    '/Engine/Functions/Engine_MaterialFunctions01/ImageAdjustment/CheapContrast_RGB',
    '/Engine/Functions/Engine_MaterialFunctions02/HueShift',
    '/Engine/Functions/Engine_MaterialFunctions02/Utility/BreakOutFloat3Components',
    '/Engine/Functions/Engine_MaterialFunctions02/Utility/MakeFloat2',
    '/Engine/Functions/Engine_MaterialFunctions02/WorldPositionOffset/ObjectPivotPoint',
  ]
  function plan(engine, extra = []) {
    const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, engine, assets: [
      { packageName: path, assetName: 'SM-Pot-01', className: 'StaticMesh', dependencies: [mat, stock[0]] },
      { packageName: mat, assetName: 'M-ClayMaster', className: 'Material', dependencies: [...stock.slice(1), ...extra] },
    ] }))
    const review = { schemaVersion: 1, inventorySha256: createHash('sha256').update(bytes).digest('hex'),
      packs: [{ pack, conversion: 'allowed', privateBrowserDelivery: 'allowed', evidence: 'Synthetic fixture only' }] }
    return planStaticMeshExports(bytes, review, [path + '.SM-Pot-01']).entries[0]
  }
  assert.equal(plan('5.7.4-51494982+++UE5+Release-5.7').status, 'eligible-for-export-review')
  assert.deepEqual(plan('5.7.4').engineReferences, stock.slice().sort())
  for (const dep of ['/Script/Unknown', '/Engine/Unknown', '/Plugin/Foo', '/Game/Kobo_ForestVillage/Missing']) {
    assert.equal(plan('5.7.4', [dep]).status, 'blocked')
  }
  // Stock material functions are accepted as a class.
  for (const dep of ['/Engine/Functions/Engine_MaterialFunctions01/Texturing/FlattenNormal',
    '/Engine/Functions/Engine_MaterialFunctions03/Blends/Blend_Lighten', '/Engine/EngineMaterials/BlendFunc_DefBase']) {
    const entry = plan('5.7.4', [dep])
    assert.equal(entry.status, 'eligible-for-export-review')
    assert.ok(entry.engineReferences.includes(dep))
  }
  // Epic's built-in textures are allowed privately and always marked (owner decision 2026-12-23).
  for (const dep of ['/Engine/EngineMaterials/WorldGridMaterial', '/Engine/EngineResources/Black',
    '/Engine/ArtTools/RenderToTexture/MaterialFunctions/ImposterUVs']) {
    const entry = plan('5.7.4', [dep])
    assert.equal(entry.status, 'eligible-for-export-review')
    assert.deepEqual(entry.engineContent, [dep])
  }
  assert.equal(plan('5.7.4').engineContent, undefined)
  for (const dep of ['/Engine/BasicShapes/Cube', '/Engine/EngineMeshes/Sphere', '/Engine/EngineMaterials',
    '/Engine/Functions/../EngineMaterials/Grid_N', '/Engine/Functions', '/Script/AnimGraphRuntime']) {
    assert.equal(plan('5.7.4', [dep]).status, 'blocked')
  }
  assert.equal(plan('5.6.0').status, 'blocked')
  assert.equal(plan(undefined).status, 'blocked')
})

test('a material\'s old preview mesh path does not hold a model; the same path from anything else does', () => {
  const plan = change => {
    const old = '/Game/Kitten/Character/SK_Kitten', mesh = '/Game/CuteKitten/Character/SK_Kitten'
    const assets = [
      { packageName: mesh, assetName: 'SK_Kitten', className: 'SkeletalMesh', dependencies: ['/Game/CuteKitten/Skel', '/Game/CuteKitten/Fur'] },
      { packageName: '/Game/CuteKitten/Skel', assetName: 'Skel', className: 'Skeleton', dependencies: [] },
      { packageName: '/Game/CuteKitten/Fur', assetName: 'Fur', className: 'Material', dependencies: [old] },
    ]
    change?.(assets, old)
    const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, assets }))
    const review = { schemaVersion: 1, inventorySha256: createHash('sha256').update(bytes).digest('hex'),
      packs: [{ pack: 'CuteKitten', conversion: 'allowed', privateBrowserDelivery: 'allowed', evidence: 'Synthetic fixture' }] }
    return planStaticMeshExports(bytes, review, [mesh + '.SK_Kitten'], { characters: true }).entries[0]
  }
  const entry = plan()
  assert.equal(entry.status, 'eligible-for-export-review')
  assert.deepEqual(entry.registryPackages, ['/Game/CuteKitten/Character/SK_Kitten', '/Game/CuteKitten/Fur', '/Game/CuteKitten/Skel'])
  // Not a material, not a mesh this pack has, or a texture that is really missing: still held.
  assert.match(plan((assets, old) => { assets[1].dependencies = [old] }).reasons[0], /Missing registry dependency: \/Game\/Kitten/)
  assert.equal(plan(assets => { assets[2].dependencies = ['/Game/Kitten/Character/SK_Dog'] }).status, 'blocked')
  assert.equal(plan(assets => { assets[2].dependencies.push('/Game/Kitten/Textures/T_Fur') }).status, 'blocked')
})

test('a missing texture is named instead of holding the model; other missing files still hold it', () => {
  const plan = (missing, { allowMissingTextures = true, from = 'MaterialInstanceConstant' } = {}) => {
    const mesh = '/Game/Animals/SK_Stag'
    const assets = [
      { packageName: mesh, assetName: 'SK_Stag', className: 'SkeletalMesh', dependencies: ['/Game/Animals/MI_Stag'] },
      { packageName: '/Game/Animals/MI_Stag', assetName: 'MI_Stag', className: from, dependencies: missing },
    ]
    const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, assets }))
    const review = { schemaVersion: 1, inventorySha256: createHash('sha256').update(bytes).digest('hex'),
      packs: [{ pack: 'Animals', conversion: 'allowed', privateBrowserDelivery: 'allowed', evidence: 'Synthetic fixture' }] }
    return planStaticMeshExports(bytes, review, [mesh + '.SK_Stag'], { characters: true, allowMissingTextures }).entries[0]
  }
  const lost = '/Game/DeerStagAndDoe/Textures/T_Stag_Specular'
  const entry = plan([lost])
  assert.equal(entry.status, 'eligible-for-export-review')
  assert.deepEqual(entry.missingTextures, [lost])
  assert.equal(plan([]).missingTextures, undefined)
  assert.equal(plan([lost], { allowMissingTextures: false }).status, 'blocked')
  assert.equal(plan([lost], { from: 'Skeleton' }).status, 'blocked')
  assert.equal(plan([lost, '/Game/Animals/MI_Parent']).status, 'blocked')
  for (const path of ['/Game/Materials/Pots/plantStand03_lp_BaseColor', '/Game/Bridge_v1/Textures/Iron/rust'])
    assert.ok(looksLikeTexture(path), path)
  for (const path of ['/Game/FX/Materials/Ghost/Godray', '/Game/G2/Materials/Skins/MI_BodySkin', '/Game/Elf/SKEL_Elf', '/Game/Kit/Textures/M_Base', '/Game/Kit/SM_Wall_Mask'])
    assert.ok(!looksLikeTexture(path), path)
})
