import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { scanVault } from '../tools/asset-intake.mjs'
import { buildLedger } from '../tools/fab-ledger.mjs'
import { classifyPackLicense } from '../tools/fab-pack-policy.mjs'

function put(path) { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, path) }

test('one attestation yields a pack ledger the export policy accepts, blocking UE-only and holding own-terms packs', t => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'fab-ledger-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const fab = join(root, 'fab'), ue = join(root, 'cinemai'), work = join(root, 'work')
  for (const f of [fab, ue, work]) mkdirSync(f)
  put(join(fab, 'Stylized - Clay Forest Village Pack-d2b0d6d6', 'Content', 'Kobo_ForestVillage', 'Pot.uasset'))
  put(join(fab, 'Paragon_ Aurora-918456eb', 'Content', 'ParagonAurora', 'Aurora.uasset'))
  put(join(fab, 'POLYGON - City Pack-d38cfdd2', 'Content', 'PolygonCity', 'Car.uasset'))
  put(join(fab, 'Odd Pack-aa', 'Content', 'Fab', 'X.uasset')); put(join(fab, 'Odd Pack-aa', 'Content', 'Other', 'Y.uasset'))
  put(join(fab, 'Loose GLB-bb', 'thing.glb'))
  put(join(ue, 'Content', 'Creatures', 'Dragon.uasset'))
  const { report } = scanVault(fab, ue, work, { limit: 0 })
  const ledger = buildLedger(report, { license: 'fab-standard-personal', attestedBy: 'Silas', date: '2026-12-18', ueOnly: ['Odd*'] })
  const status = name => classifyPackLicense(ledger.packs.find(p => p.sourcePath.endsWith(name)))
  assert.equal(status('Clay Forest Village Pack-d2b0d6d6'), 'eligible-private-candidate')
  assert.equal(status('Paragon_ Aurora-918456eb'), 'blocked-ue-only')
  assert.equal(status('POLYGON - City Pack-d38cfdd2'), 'held-license')
  assert.equal(ledger.packs.length, 3)
  assert.deepEqual(ledger.skipped.map(s => s.pack).sort(), ['Loose GLB-bb', 'Odd Pack-aa'])
  assert.match(ledger.packs[0].entitlement.reference, /Owner attestation 2026-12-18 by Silas/)
  assert.ok(ledger.packs.every(p => !p.sourcePath.includes('cinemai')))
  assert.throws(() => buildLedger(report, { license: 'cc0', attestedBy: 'Silas', date: '2026-12-18' }), /License/)
})
