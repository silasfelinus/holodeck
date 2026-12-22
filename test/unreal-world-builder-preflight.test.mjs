import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspectWorldBuilder } from '../tools/unreal-world-builder-preflight.mjs'

test('read-only probe reports existing project, installed build and declared plugins', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-world-builder-'))
  try {
    const project = join(root, 'Holodeck.uproject')
    const engine = join(root, 'Engine')
    const editor = join(engine, 'Binaries', 'Win64', 'UnrealEditor.exe')
    await mkdir(join(root, 'Content'))
    await mkdir(join(engine, 'Build'), { recursive: true })
    await mkdir(join(engine, 'Binaries', 'Win64'), { recursive: true })
    await writeFile(project, JSON.stringify({ EngineAssociation: '5.7', Plugins: [{ Name: 'GLTFExporter', Enabled: true }] }))
    await writeFile(editor, '')
    await writeFile(join(engine, 'Build', 'Build.version'), JSON.stringify({ MajorVersion: 5, MinorVersion: 7, PatchVersion: 4 }))
    const result = await inspectWorldBuilder(project, editor)
    assert.equal(result.installedVersion, '5.7.4')
    assert.deepEqual(result.declaredPlugins, [{ name: 'GLTFExporter', enabled: true }])
    assert.ok(result.roots.Content.endsWith('Content'))
    assert.equal(result.runtimePluginVerification, 'not-run')
    await assert.rejects(inspectWorldBuilder(join(root, 'missing.uproject'), editor))
  } finally { await rm(root, { recursive: true, force: true }) }
})
