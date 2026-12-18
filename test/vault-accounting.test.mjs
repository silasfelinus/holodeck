import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { scanVault } from '../tools/asset-intake.mjs'
import { accountVault, writeAccounting } from '../tools/vault-accounting.mjs'

function put(path, body = 'fixture') {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, body)
}
function vault(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'vault-accounting-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const fab = join(root, 'fab'), ue = join(root, 'cinemai'), work = join(root, 'work')
  for (const folder of [fab, ue, work]) mkdirSync(folder)
  return { fab, ue, work }
}

test('every pack gets exactly one rights-neutral state with a reason', t => {
  const { fab, ue, work } = vault(t)
  // Fab download, mirrored byte-for-byte inside the CinemAI project.
  for (const base of [join(fab, 'Clay Village-d2b0', 'Content', 'Kobo'), join(ue, 'Content', 'Kobo')]) {
    put(join(base, 'Props', 'Pot.uasset')); put(join(base, 'Props', 'Pot.uexp'))
  }
  // Same mount, different files: a newer or partial version.
  put(join(fab, 'Houses v2-aa11', 'Content', 'Alchemist', 'Table.uasset'))
  put(join(ue, 'Content', 'Alchemist', 'Table.uasset'), 'changed bytes')
  // Sidecar without its package: interrupted download.
  put(join(fab, 'Broken-bb22', 'Content', 'Broken', 'Rock.uexp'))
  put(join(fab, 'Walls-cc33', 'walls.fbx'))
  put(join(fab, 'Sky-dd44', 'sky.zip'))
  put(join(fab, 'Decals-ee55', 'decal.png'))
  put(join(ue, 'Content', 'Creatures', 'Dragon.uasset'))
  const { report } = scanVault(fab, ue, work, { limit: 0 })
  const accounting = accountVault(report)
  const state = (root, pack) => accounting.packs.find(p => p.root === root && p.pack === pack)
  assert.equal(accounting.packs.length, report.packs.length)
  assert.equal(state('fab', 'Clay Village-d2b0').state, 'needs-unreal')
  assert.deepEqual(state('fab', 'Clay Village-d2b0').mounts, ['Kobo'])
  assert.equal(state('cinemai', 'Kobo').state, 'duplicate')
  assert.match(state('cinemai', 'Kobo').reasons[0], /fab:Clay Village-d2b0/)
  assert.equal(state('cinemai', 'Alchemist').state, 'version-variant')
  assert.equal(state('fab', 'Broken-bb22').state, 'incomplete')
  assert.equal(state('fab', 'Walls-cc33').state, 'needs-blender')
  assert.equal(state('fab', 'Sky-dd44').state, 'archive-only')
  assert.equal(state('fab', 'Decals-ee55').state, 'textures-only')
  assert.equal(state('cinemai', 'Creatures').state, 'needs-unreal')
  assert.ok(accounting.packs.every(p => p.license === 'unreviewed'))
  const total = Object.values(accounting.states).reduce((a, b) => a + b, 0)
  assert.equal(total, accounting.packs.length)
  // Stable ids survive a rerun; the written report is new each time.
  const again = accountVault(scanVault(fab, ue, work, { limit: 0 }).report)
  assert.deepEqual(again.packs.map(p => p.id), accounting.packs.map(p => p.id))
  const { output } = writeAccounting(report, work)
  assert.equal(JSON.parse(readFileSync(output, 'utf8')).kind, 'vault-accounting')
})

test('zero-byte files mark a pack incomplete and malformed reports are refused', t => {
  const { fab, ue, work } = vault(t)
  put(join(fab, 'Half-ff66', 'Content', 'Half', 'Chair.uasset'), '')
  const { report } = scanVault(fab, ue, work, { limit: 0 })
  const pack = accountVault(report).packs.find(p => p.pack === 'Half-ff66')
  assert.equal(pack.state, 'incomplete')
  assert.match(pack.reasons.join(' '), /zero-byte/)
  assert.throws(() => accountVault({ schemaVersion: 2 }), /inventory report/)
})

test('a shared generic mount folder is not a version relation', t => {
  const { fab, ue, work } = vault(t)
  put(join(fab, 'Post Office-aa', 'Content', 'Fab', 'PostOffice', 'Desk.uasset'))
  put(join(fab, 'Temple Ruins-bb', 'Content', 'Fab', 'Temple', 'Pillar.uasset'))
  put(join(fab, 'Temple Ruins v2-cc', 'Content', 'Fab', 'Temple', 'Pillar.uasset'), 'newer bytes')
  const packs = accountVault(scanVault(fab, ue, work, { limit: 0 }).report).packs
  const state = pack => packs.find(p => p.pack === pack)
  assert.equal(state('Post Office-aa').relatedTo, null)
  const temples = [state('Temple Ruins-bb'), state('Temple Ruins v2-cc')]
  assert.deepEqual(temples.map(p => p.state).sort(), ['needs-unreal', 'version-variant'])
  const variant = temples.find(p => p.state === 'version-variant')
  assert.match(variant.relatedTo, /^fab:Temple Ruins/)
  assert.notEqual(variant.relatedTo, 'fab:' + variant.pack)
})
