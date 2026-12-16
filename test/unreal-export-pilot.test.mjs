import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { preparePilot } from '../tools/unreal-export-pilot.mjs'

const path = '/Game/AlchemistsHouse/Models/Table.Table'
function fixture(dependencies = []) {
  const inventory = Buffer.from(JSON.stringify({
    schemaVersion: 1, assets: [{ packageName: path.split('.')[0],
      assetName: 'Table', className: 'StaticMesh', dependencies }],
  }))
  const sha = createHash('sha256').update(inventory).digest('hex')
  const review = {
    schemaVersion: 1, inventorySha256: sha,
    packs: [{ pack: 'AlchemistsHouse', evidence: 'synthetic fixture only',
      conversion: 'allowed', privateBrowserDelivery: 'allowed' }],
    pilotApproval: { objectPath: path, inventorySha256: sha,
      dependencyAudit: 'confirmed', reference: 'synthetic audit fixture' },
  }
  return { inventory, review }
}

test('pilot requires a reviewed selection and deterministic filename', () => {
  const { inventory, review } = fixture()
  const request = preparePilot(inventory, review, path)
  assert.equal(request.objectPath, path)
  assert.equal(request.inventorySha256, review.inventorySha256)
  assert.equal(request.filename, createHash('sha256').update(path).digest('hex').slice(0, 32) + '.glb')
})

test('pilot fails closed on missing approval, changed inventory and unreviewed rights', () => {
  const { inventory, review } = fixture()
  assert.throws(() => preparePilot(inventory, { ...review, pilotApproval: null }, path), /approval/)
  assert.throws(() => preparePilot(inventory, { ...review, pilotApproval: {
    ...review.pilotApproval, objectPath: '/Game/Other/Table.Table',
  } }, path), /approval/)
  assert.throws(() => preparePilot(Buffer.concat([inventory, Buffer.from(' ')]), review, path), /digest/)
  review.packs[0].conversion = 'unreviewed'
  assert.throws(() => preparePilot(inventory, review, path), /blocked/)
})

test('pilot rejects unresolved dependencies despite explicit approval', () => {
  const { inventory, review } = fixture(['/Game/Other/Missing'])
  assert.throws(() => preparePilot(inventory, review, path), /Missing registry dependency/)
})
