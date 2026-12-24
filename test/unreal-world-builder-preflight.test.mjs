import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, parse } from 'node:path'
import { discoverWorldBuilder, inspectWorldBuilder } from '../tools/unreal-world-builder-preflight.mjs'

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

test('discovery prioritizes Holodeck candidates but never selects one or scans project content', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-discovery-'))
  try {
    for (const name of ['Holodeck', 'HolodeckCopy', 'CinemAI']) {
      await mkdir(join(root, name, 'Content'), { recursive: true })
      await writeFile(join(root, name, name + '.uproject'), '{}')
      await writeFile(join(root, name, 'Content', 'NotAProject.uproject'), '{}')
    }
    const result = await discoverWorldBuilder([root, join(root, 'missing')])
    assert.deepEqual(result.candidates.map(c => c.name), ['Holodeck', 'HolodeckCopy', 'CinemAI'])
    assert.equal(result.ownerProjectVerified, false)
    assert.equal(result.unavailable.length, 1)
    assert.equal(result.limitReached, false)
    assert.equal(result.directoriesScanned, 4)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('discovery respects depth, scan budget and directory links', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-discovery-'))
  const outside = await mkdtemp(join(tmpdir(), 'holodeck-outside-'))
  try {
    await mkdir(join(root, 'nested', 'project'), { recursive: true })
    await writeFile(join(root, 'nested', 'project', 'Holodeck.uproject'), '{}')
    await writeFile(join(outside, 'Other.uproject'), '{}')
    await symlink(outside, join(root, 'linked'), 'junction')
    assert.equal((await discoverWorldBuilder([root], { maxDepth: 1 })).limitReached, true)
    assert.equal((await discoverWorldBuilder([root], { maxDirectories: 1 })).limitReached, true)
    const complete = await discoverWorldBuilder([root])
    assert.deepEqual(complete.candidates.map(c => c.name), ['Holodeck'])
    assert.equal(complete.limitReached, false)
    await assert.rejects(discoverWorldBuilder([]), /explicit/)
    await assert.rejects(discoverWorldBuilder([parse(root).root]), /entire drive/)
  } finally {
    await rm(root, { recursive: true, force: true })
    await rm(outside, { recursive: true, force: true })
  }
})
