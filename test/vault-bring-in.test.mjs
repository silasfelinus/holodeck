import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { scanVault } from '../tools/asset-intake.mjs'
import { stageProject } from '../tools/unreal-inventory.mjs'
import { prepareBatch } from '../tools/unreal-export-batch.mjs'
import { deliverBatch } from '../tools/unreal-batch-delivery.mjs'
import { listVaultPacks, packLabel, runVault } from '../tools/unreal-vault.mjs'
import { copyProjectFolder, deliveryFolder, parseArgs, run } from '../tools/vault-bring-in.mjs'

const put = (path, body = 'fixture') => { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, body) }
const roomy = 2 ** 50
// One triangle; with moves it also has a skeleton and that many animations.
function glb(seed, moves = 0) {
  const doc = { asset: { version: '2.0' }, buffers: [{ byteLength: 36 }], bufferViews: [{ buffer: 0, byteLength: 36 }],
    accessors: [{ bufferView: 0, componentType: 5126, type: 'VEC3', count: 3 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    ...(moves ? { nodes: [{ mesh: 0, skin: 0 }, {}], skins: [{ joints: [1] }],
      animations: Array.from({ length: moves }, (_, i) => ({ name: 'move ' + i, channels: [], samplers: [] })) } : {}) }
  const raw = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([raw, Buffer.alloc((4 - raw.length % 4) % 4, 32)])
  const buf = Buffer.alloc(28 + json.length + 36)
  buf.write('glTF'); buf.writeUInt32LE(2, 4); buf.writeUInt32LE(buf.length, 8)
  buf.writeUInt32LE(json.length, 12); buf.writeUInt32LE(0x4e4f534a, 16); json.copy(buf, 20)
  buf.writeUInt32LE(36, 20 + json.length); buf.writeUInt32LE(0x004e4942, 24 + json.length); buf.writeFloatLE(seed, 28 + json.length)
  return buf
}
function snapshot(folder) {
  return readdirSync(folder, { recursive: true }).sort().map(name => {
    const stat = lstatSync(join(folder, name))
    return stat.isFile() ? [name, stat.mtimeMs, createHash('sha256').update(readFileSync(join(folder, name))).digest('hex')] : [name]
  })
}
function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'bring-in-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const at = Object.fromEntries(['fab', 'project', 'work', 'media', 'private'].map(name => [name, join(root, name)]))
  for (const folder of Object.values(at)) mkdirSync(folder)
  put(join(at.fab, 'LowPoly Cats-1a2b3c4d', 'Content', 'LowPolyCats', 'Cat.uasset'), 'cat')
  put(join(at.fab, 'Forest-9', 'Content', 'Forest', 'Tree.uasset'), 'tree')
  put(join(at.project, 'CinemAI.uproject'), '{}')
  put(join(at.project, 'Config', 'DefaultEngine.ini'), 'private setting')
  put(join(at.project, 'Content', 'CuteKitten', 'Mesh', 'SK_Kitten.uasset'), 'kitten')
  put(join(at.project, 'Content', 'CuteKitten', 'Mesh', 'SK_Kitten.uexp'), 'kitten sidecar')
  put(join(at.project, 'Content', 'CuteKitten', 'Python', 'init_unreal.py'), 'never copied')
  put(join(at.project, 'Content', 'StylizedCreaturesBundle', 'SK_Cat.uasset'), 'creature cat')
  put(join(at.project, 'Content', 'SomethingElse', 'Prop.uasset'), 'other')
  scanVault(at.fab, at.project, at.work, { limit: 0 })
  const ledger = join(at.work, 'fab-entitlements.json'), editor = join(root, 'UnrealEditor-Cmd.exe')
  writeFileSync(editor, 'stand-in')
  writeFileSync(ledger, JSON.stringify({ schemaVersion: 1, attestation: { attestedBy: 'Fixture Owner' }, packs: [
    { sourcePath: join(at.fab, 'LowPoly Cats-1a2b3c4d'), mount: 'LowPolyCats', license: 'fab-standard-personal', ueOnly: false,
      privateProjectUse: true, registryPilot: true, entitlement: { kind: 'owner-reviewed-record', reference: 'synthetic fixture record' } }] }))
  put(join(at.media, 'media-id.key'), Buffer.alloc(32, 7))
  mkdirSync(join(root, '3d-assets'))
  writeFileSync(join(at.media, 'media-config.json'), JSON.stringify({ schemaVersion: 1, roots: [{ id: 'models', label: '3D assets',
    root: join(root, '3d-assets'), enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['model', 'image'] }] }))
  writeFileSync(join(at.media, 'holodeck-up.json'), JSON.stringify({ vault: at.work, unrealEditor: editor, vaultDelivery: at.private }))
  return { root, ...at, ledger, editor, copies: join(root, 'holodeck-project-packs') }
}
// Unreal's two parts, faked: the registry scan and the export. Staging, planning,
// licence checks, delivery and the library are the real code.
function unreal(calls) {
  let number = 0
  return {
    gpuBusy: () => null,
    inventory: (source, work) => {
      calls.push(source)
      const staged = stageProject(source, work, { HOLODECK_SCRATCH_RESERVE_GIB: '1' })
      const mount = readdirSync(join(staged.folder, 'Content'))[0], base = '/Game/' + mount + '/'
      const animal = { LowPolyCats: 'SK_LowCat', CuteKitten: 'SK_Kitten', StylizedCreaturesBundle: 'SK_Cat', NewKitten: 'SK_New' }[mount]
      const row = (assetName, className, dependencies = []) => ({ packageName: base + assetName, assetName, className, dependencies })
      writeFileSync(join(staged.folder, 'inventory.json'), JSON.stringify({ schemaVersion: 1, engine: '5.7.4', assets: [
        row('Skel', 'Skeleton'), row(animal, 'SkeletalMesh', [base + 'Skel']),
        row('Idle', 'AnimSequence', [base + 'Skel']), row('Walk', 'AnimSequence', [base + 'Skel'])] }))
      return join(staged.folder, 'inventory.json')
    },
    windows: (source, work, editor, inventory, ledger, priv, { offset, limit, kind }) => {
      const batch = prepareBatch(readFileSync(inventory), JSON.parse(readFileSync(ledger)), source, { offset, limit, kind })
      const folder = mkdtempSync(join(work, 'unreal-inventory-export'))
      writeFileSync(join(folder, 'inventory.json'), readFileSync(inventory))
      writeFileSync(join(folder, 'batch-request.json'), JSON.stringify(batch))
      for (const request of batch.requests) {
        writeFileSync(join(folder, request.filename), glb(++number, request.clips.length))
        writeFileSync(join(folder, request.filename + '.receipt.json'), JSON.stringify({ schemaVersion: 1, objectPath: request.objectPath,
          filename: request.filename, status: 'exported', warnings: [] }))
      }
      const delivered = deliverBatch(source, folder, ledger, priv).delivered.length
      return { status: 'end-of-pack', nextOffset: null, windows: [{ delivered, clips: batch.requests.length * 2 }] }
    },
  }
}

test('one command copies the kitten out of the project, converts all the cats and lists them in the library', async t => {
  const f = fixture(t), before = snapshot(f.project), calls = [], lines = []
  const options = parseArgs(['--media', f.media, '--license', 'personal', '--from-project', 'cutekitten', '--from-project', 'StylizedCreaturesBundle', 'lowpoly cats'])
  const go = () => run(options, { log: line => lines.push(line), date: '2026-12-25', freeBytes: roomy, steps: unreal(calls) })
  const result = await go()
  assert.equal(result.ok, true, lines.join('\n'))
  assert.deepEqual(snapshot(f.project), before, 'the project is untouched')
  // Only package files are copied, in the layout of a Fab download.
  assert.deepEqual(readdirSync(join(f.copies, 'CuteKitten'), { recursive: true }).map(name => name.replaceAll('\\', '/')).sort(),
    ['Content', 'Content/CuteKitten', 'Content/CuteKitten/Mesh', 'Content/CuteKitten/Mesh/SK_Kitten.uasset', 'Content/CuteKitten/Mesh/SK_Kitten.uexp', 'project-copy.json'])
  assert.deepEqual(readdirSync(f.copies).sort(), ['CuteKitten', 'StylizedCreaturesBundle'])
  // The ledger gains exactly those two under the stated licence; the old one is kept.
  const packs = JSON.parse(readFileSync(f.ledger)).packs
  assert.deepEqual(packs.map(row => [row.mount, row.license]), [['LowPolyCats', 'fab-standard-personal'],
    ['CuteKitten', 'fab-standard-personal'], ['StylizedCreaturesBundle', 'fab-standard-personal']])
  assert.match(packs[1].entitlement.reference, /2026-12-25 by Fixture Owner: CuteKitten/)
  const backup = readdirSync(f.work).find(name => name.startsWith('fab-entitlements.before-'))
  assert.equal(JSON.parse(readFileSync(join(f.work, backup))).packs.length, 1)
  const library = join(f.private, 'unreal-library')
  assert.deepEqual(readdirSync(library).filter(name => name[0] !== '.').sort(), ['CuteKitten', 'LowPoly Cats-1a2b3c4d', 'StylizedCreaturesBundle'])
  assert.ok(existsSync(join(library, 'CuteKitten', 'SK_Kitten.glb')))
  assert.ok(lines.some(line => /SK_Kitten: 2 moves/.test(line)), lines.join('\n'))
  assert.equal(calls.length, 3, 'nothing else in the vault was converted')
  // The same line again finds everything finished and converts nothing.
  const again = await go()
  assert.equal(again.ok, true)
  assert.equal(calls.length, 3)
  assert.equal(readdirSync(f.work).filter(name => name.startsWith('fab-entitlements.before-')).length, 1)
  assert.equal(JSON.parse(readFileSync(f.ledger)).packs.length, 3)
  // The tablet's list agrees, and the rest of the project stays held.
  const listed = listVaultPacks('latest', f.work)
  assert.equal(packLabel(listed.find(pack => pack.name === 'CuteKitten')), 'Imported: 1 models')
  assert.equal(packLabel(listed.find(pack => pack.name === 'SomethingElse')), 'Held: CinemAI project content')
  runVault('latest', f.work, f.editor, f.ledger, f.private, {}, unreal(calls))
  assert.equal(calls.length, 3)
  assert.match(Object.values(JSON.parse(readFileSync(join(f.work, 'unreal-vault-state.json'))).packs).find(row => row.pack === 'SomethingElse').reason, /CinemAI/)
})

test('a pack whose animal was held is not called converted, and converts once the hold is lifted', async t => {
  const f = fixture(t), calls = [], lines = []
  const go = steps => run(parseArgs(['--media', f.media, '--license', 'personal', '--from-project', 'CuteKitten']),
    { log: line => lines.push(line), date: '2026-12-28', freeBytes: roomy, steps })
  const statePath = join(f.work, 'unreal-vault-state.json')
  const kitten = () => { const state = JSON.parse(readFileSync(statePath)); return [state, Object.values(state.packs).find(row => row.pack === 'CuteKitten')] }
  // What an earlier converter left: one prop delivered, the animal held.
  const steps = unreal(calls), real = (await import('../tools/unreal-vault.mjs')).planPack
  const held = { exportable: 0, held: 1, heldReasons: [{ reason: 'Missing registry dependency: /Game/Kitten/Character/SK_Kitten', objects: 1 }], animals: 1, clipsFound: 2 }
  const first = await go({ ...steps, plan: (inv, ledger, source, kind) => kind === 'characters' ? held : { exportable: 1, held: 0, heldReasons: [] },
    windows: () => ({ status: 'end-of-pack', nextOffset: null, windows: [{ delivered: 1 }] }) })
  assert.equal(first.ok, false)
  assert.equal(kitten()[1].passes.characters.status, 'held')
  assert.ok(lines.some(line => /^CuteKitten: partly converted/.test(line)))
  assert.ok(!lines.includes('All the packs you named are converted.'))
  const again = await go({ ...steps, plan: real })
  assert.equal(again.ok, true, lines.join('\n'))
  assert.equal(calls.length, 1, 'no second scan')
  assert.ok(lines.some(line => /SK_Kitten: 2 moves/.test(line)))
})

test('a missing pack is named and the others still convert', async t => {
  const f = fixture(t), calls = [], lines = []
  const result = await run(parseArgs(['--media', f.media, '--license', 'personal', '--from-project', 'NoSuchPack', '--from-project', 'CuteKitten', 'zebras']),
    { log: line => lines.push(line), date: '2026-12-25', freeBytes: roomy, steps: unreal(calls) })
  assert.equal(result.ok, false)
  assert.equal(calls.length, 1)
  assert.ok(lines.some(line => /^Not done: NoSuchPack/.test(line)) && lines.some(line => /^Not done: No pack name contains "zebras"/.test(line)))
  assert.equal(JSON.parse(readFileSync(f.ledger)).packs.length, 2)
})

test('a project folder newer than the last scan is found by scanning again', async t => {
  const f = fixture(t), calls = []
  put(join(f.project, 'Content', 'NewKitten', 'SK_New.uasset'), 'new')
  const result = await run(parseArgs(['--media', f.media, '--license', 'personal', '--from-project', 'NewKitten']),
    { log: () => {}, date: '2026-12-25', freeBytes: roomy, steps: unreal(calls) })
  assert.equal(result.ok, true)
  assert.ok(existsSync(join(f.copies, 'NewKitten', 'Content', 'NewKitten', 'SK_New.uasset')))
})

test('a running conversion stops the command before anything is copied or recorded', async t => {
  const f = fixture(t), ledger = readFileSync(f.ledger, 'utf8')
  put(join(f.work, 'unreal-vault-run.lock', 'owner.json'), JSON.stringify({ pid: process.pid, token: 'other' }))
  await assert.rejects(run(parseArgs(['--media', f.media, '--license', 'personal', '--from-project', 'CuteKitten']), { log: () => {}, freeBytes: roomy }),
    /still running/)
  assert.equal(existsSync(f.copies), false)
  assert.equal(readFileSync(f.ledger, 'utf8'), ledger)
})

test('an interrupted copy starts again, a foreign folder is never reused, and copies need room', t => {
  const f = fixture(t)
  put(join(f.copies, '.CuteKitten.partial', 'Content', 'CuteKitten', 'half.uasset'), 'half')
  assert.throws(() => copyProjectFolder(f.project, 'CuteKitten', f.copies, { freeBytes: 1000 }), /Not enough free space/)
  const copy = copyProjectFolder(f.project, 'CuteKitten', f.copies, { freeBytes: roomy })
  assert.equal(copy.files, 2)
  assert.equal(existsSync(join(copy.pack, 'Content', 'CuteKitten', 'half.uasset')), false)
  assert.equal(copyProjectFolder(f.project, 'CuteKitten', f.copies, { freeBytes: roomy }).reused, true)
  put(join(f.copies, 'SomethingElse', 'mine.txt'))
  assert.throws(() => copyProjectFolder(f.project, 'SomethingElse', f.copies, { freeBytes: roomy }), /Not a copy this tool made/)
  assert.throws(() => copyProjectFolder(f.project, 'CuteKitten', join(f.project, 'copies'), { freeBytes: roomy }), /outside the project/)
})

test('the licence is always stated, and a closed share says how to sign in', () => {
  assert.throws(() => parseArgs(['--media', 'm', '--from-project', 'CuteKitten']), /--license personal/)
  assert.throws(() => parseArgs(['--media', 'm']), /at least one pack/)
  assert.deepEqual(parseArgs(['--media', 'm', 'LowPoly Cats']).packs, ['LowPoly Cats'])
  assert.throws(() => deliveryFolder(['\\\\100.0.0.1\\pc\\a']), /net use \\\\100\.0\.0\.1\\pc/)
})
