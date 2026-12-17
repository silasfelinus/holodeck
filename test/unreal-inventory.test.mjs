import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stageProject, inventorySummary, candidateManifest, scratchBudget } from '../tools/unreal-inventory.mjs'

test('staging preserves original project, copies package sidecars but not code/config', () => {
  const root = mkdtempSync(join(tmpdir(), 'holodeck-unreal-'))
  try {
    const source = join(root, 'original'), work = join(root, 'work')
    mkdirSync(join(source, 'Content', 'CuteKitten'), { recursive: true })
    mkdirSync(join(source, 'Content', 'Python'))
    mkdirSync(join(source, 'Config'))
    mkdirSync(work)
    const project = join(source, 'CinemAI.uproject')
    const before = JSON.stringify({ EngineAssociation: '5.6', Plugins: [{ Name: 'Unknown', Enabled: true }] })
    writeFileSync(project, before)
    writeFileSync(join(source, 'Content', 'CuteKitten', 'cat.uasset'), 'asset')
    writeFileSync(join(source, 'Content', 'CuteKitten', 'cat.ubulk'), 'sidecar')
    writeFileSync(join(source, 'Content', 'Python', 'init_unreal.py'), 'do not copy')
    writeFileSync(join(source, 'Config', 'DefaultEngine.ini'), 'do not copy')
    assert.throws(() => stageProject(project, source), /disjoint/)
    const staged = stageProject(project, work, { HOLODECK_SCRATCH_RESERVE_GIB: '1' })
    assert.equal(staged.packageFiles, 2)
    assert.equal(staged.sourceEngine, '5.6')
    assert.equal(readFileSync(project, 'utf8'), before)
    assert.equal(readFileSync(join(staged.folder, 'Content', 'CuteKitten', 'cat.ubulk'), 'utf8'), 'sidecar')
    assert.equal(existsSync(join(staged.folder, 'Content', 'Python')), false)
    assert.equal(existsSync(join(staged.folder, 'Config')), false)
    assert.deepEqual(JSON.parse(readFileSync(staged.project, 'utf8')).Plugins, [{ Name: 'PythonScriptPlugin', Enabled: true }])
    assert.notEqual(stageProject(project, work, { HOLODECK_SCRATCH_RESERVE_GIB: '1' }).folder, staged.folder)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('metadata groups pack and asset type and never authorizes exports', () => {
  const report = { schemaVersion: 1, assets: [
    { packageName: '/Game/CuteKitten/Cat', assetName: 'Cat', className: 'SkeletalMesh', dependencies: ['/Game/StarterContent/T'] },
    { packageName: '/Game/CuteKitten/Idle', assetName: 'Idle', className: 'AnimSequence', dependencies: null },
    { packageName: '/Game/CuteKitten/T', assetName: 'T', className: 'Texture2D', dependencies: [] },
    { packageName: '/Game/AdvancedCelShader/M', assetName: 'M', className: 'Material', dependencies: [] },
  ] }
  const groups = inventorySummary(report)
  assert.equal(groups[0].pack, 'CuteKitten')
  assert.equal(groups[0].skeletalMeshes, 1)
  assert.equal(groups[0].animations, 1)
  assert.equal(groups[0].textures, 1)
  const manifest = candidateManifest(report)
  assert.equal(manifest.candidates.length, 2)
  assert.ok(manifest.candidates.every(c => c.executable === false && c.conversion === 'unreviewed' && c.generativeAI === 'unreviewed' && c.distribution === 'unreviewed'))
  assert.equal(manifest.candidates[1].dependencies, null)
  assert.throws(() => inventorySummary({ ...report, assets: [] }))
  assert.throws(() => inventorySummary({ ...report, assets: [...report.assets, report.assets[0]] }))
})

test('Fab pack directory stages original mount paths without requiring a project', () => {
  const root = mkdtempSync(join(tmpdir(), 'holodeck-fab-'))
  try {
    const source = join(root, 'Sci-Fi Corridor - Low Poly Environment-2b0e86b8')
    const work = join(root, 'work')
    mkdirSync(join(source, 'Content', 'Low_Poly_Sci-Fi_Corridor', 'Models'), { recursive: true })
    mkdirSync(join(source, 'Plugins'))
    mkdirSync(work)
    const file = join('Content', 'Low_Poly_Sci-Fi_Corridor', 'Models', 'Door.uasset')
    writeFileSync(join(source, file), 'fixture')
    writeFileSync(join(source, 'Plugins', 'ignore.uasset'), 'do not copy')
    const staged = stageProject(source, work, { HOLODECK_SCRATCH_RESERVE_GIB: '1' })
    assert.equal(staged.sourceEngine, 'unknown')
    assert.equal(staged.packageFiles, 1)
    assert.equal(readFileSync(join(staged.folder, file), 'utf8'), 'fixture')
    assert.equal(existsSync(join(staged.folder, 'Plugins')), false)
    assert.equal(existsSync(join(source, 'HolodeckInventory.uproject')), false)
    assert.throws(() => stageProject(source, source), /disjoint/)
    const report = { schemaVersion: 1, assets: [
      { packageName: '/Game/Low_Poly_Sci-Fi_Corridor/Models/Door', assetName: 'Door', className: 'StaticMesh', dependencies: [] },
    ] }
    assert.equal(candidateManifest(report).candidates[0].objectPath, '/Game/Low_Poly_Sci-Fi_Corridor/Models/Door.Door')
    assert.equal(candidateManifest(report).candidates[0].executable, false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('scratch preflight counts retained workspaces and refuses excess before copying', () => {
  const root = mkdtempSync(join(tmpdir(), 'holodeck-scratch-'))
  try {
    const retained = join(root, 'unreal-inventory-retained')
    mkdirSync(retained)
    writeFileSync(join(retained, 'receipt.json'), '12345')
    assert.throws(() => scratchBudget(root, 1024 ** 3, {
      HOLODECK_SCRATCH_MAX_GIB: '1', HOLODECK_SCRATCH_RESERVE_GIB: '1',
    }), /budget exceeded/)
    assert.throws(() => scratchBudget(root, 1, {
      HOLODECK_SCRATCH_MAX_GIB: '0',
    }), /Invalid/)
    assert.equal(readFileSync(join(retained, 'receipt.json'), 'utf8'), '12345')
  } finally { rmSync(root, { recursive: true, force: true }) }
})
