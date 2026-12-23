import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ASSETS } from '../tools/mesh-comparison.mjs'
import { executionTimes, findArchive, gpuMeter, parseArgs, patiently, pickSettings, readReferences, registerReferences, shareRoots } from '../tools/mesh-comparison-run.mjs'

async function archive(spoil) {
  const root = await mkdtemp(join(tmpdir(), 'mesh-archive-'))
  await mkdir(join(root, 'references'))
  const entries = []
  for (const { id } of ASSETS) {
    const bytes = Buffer.from('picture of ' + id)
    entries.push({ path: 'references/' + id + '.png', sha256: createHash('sha256').update(bytes).digest('hex') })
    await writeFile(join(root, 'references', id + '.png'), id === spoil ? 'something else' : bytes)
  }
  await writeFile(join(root, 'manifest.json'), JSON.stringify({ files: entries }))
  return root
}

test('only the exact archived pictures are accepted', async t => {
  const good = await archive(), bad = await archive('rubber-duck')
  t.after(() => Promise.all([good, bad].map(root => rm(root, { recursive: true, force: true }))))
  assert.deepEqual(Object.keys(await readReferences(good)), ASSETS.map(a => a.id))
  await assert.rejects(readReferences(bad), /does not match the archive manifest: rubber-duck/)
})

test('pictures are registered privately, once each, and a stopped run carries on', async t => {
  const root = await archive(), references = await readReferences(root), sent = [], known = {}
  t.after(() => rm(root, { recursive: true, force: true }))
  let saves = 0
  const call = async (path, body) => {
    if (sent.length === 4 && saves === 4) { saves++; throw new Error('connection lost') }
    sent.push({ path, ...body }); return { id: 100 + sent.length, isPublic: false }
  }
  const save = async () => { saves++ }
  await assert.rejects(registerReferences(references, known, call, save), /connection lost/)
  await registerReferences(references, known, call, save)
  assert.equal(sent.length, 10)
  assert.equal(new Set(Object.values(known).map(k => k.artImageId)).size, 10)
  assert.ok(sent.every(s => s.path === '/api/art/image' && s.isPublic === false && s.isMature === false))
  references['humanoid'].sha256 = 'f'.repeat(64)
  await assert.rejects(registerReferences(references, known, call, save), /changed since it was registered/)
})

test('the run needs an explicit word on rights, and passes on no secrets', () => {
  const paths = ['--archive', 'a', '--out', 'b']
  assert.throws(() => parseArgs(paths), /rights-cleared/)
  assert.equal(parseArgs([...paths, '--check']).rights, false)
  assert.equal(parseArgs([...paths, '--rights-cleared']).rights, true)
  assert.throws(() => parseArgs([...paths, '--rights-cleared', '--meshy']), /Unknown/)
  // PowerShell drops an empty argument, which used to blame the next one.
  assert.throws(() => parseArgs(['--archive', '--out', 'b', '--rights-cleared']), /Unknown or empty option: --archive/)
  const picked = pickSettings({ KR_MESH_INPUT_ROOT: 'here' }, { KR_MESH_INPUT_ROOT: 'relay', KR_MESH_STAGING_ROOT: 'relay', KR_RELAY_TOKEN: 'secret' })
  assert.equal(picked.KR_MESH_INPUT_ROOT, 'here')
  assert.equal(picked.KR_MESH_STAGING_ROOT, 'relay')
  assert.ok(!JSON.stringify(picked).includes('secret'))
})

test('times and card readings come from what was observed, or stay blank', async () => {
  const messages = [['execution_start', { timestamp: 1000 }], ['execution_success', { timestamp: 91000 }]]
  assert.deepEqual(executionTimes({ status: { messages } }), { startedAt: '1970-01-01T00:00:01.000Z', ms: 90000 })
  assert.equal(executionTimes({ status: { messages: messages.slice(0, 1) } }), null)
  assert.equal(executionTimes(undefined), null)
  let clock = 0
  const readings = [{ usedMiB: 9000, watts: 100 }, { usedMiB: 11000, watts: 200 }, null, { usedMiB: 500, watts: 150 }]
  const meter = gpuMeter(async () => readings.shift() ?? null, () => (clock += 3600))
  for (let i = 0; i < 4; i++) await meter.sample()
  assert.deepEqual(meter.result(), { peakVramMiB: 11000, cardWattHours: 0.15, samples: 3 })
  assert.deepEqual(gpuMeter(async () => null).result(), { peakVramMiB: null, cardWattHours: null, samples: 0 })
})

test('a site that is away for a moment does not end the run, and one that stays away does', async () => {
  let calls = 0
  assert.equal(await patiently(async () => { if (++calls < 3) throw new Error('502'); return 'there' }, 5, 1), 'there')
  calls = 0
  await assert.rejects(patiently(async () => { calls++; throw new Error('gone') }, 3, 1), /gone/)
  assert.equal(calls, 3)
})

test('the archive is found wherever it was unzipped, and its zip only when nothing else is', async t => {
  assert.deepEqual(shareRoots({ KR_MESH_PRIVATE_DELIVERY_ROOT: '\\\\box\\pc\\kindrobots\\3d-assets', KR_MEDIA_IMAGES_DIR: 'Z:/kindrobots/images', KR_SHARE_PROBE_PATH: 'Z:/ai/models' }), ['\\\\box\\pc', 'Z:'])
  assert.deepEqual(shareRoots({}), [])
  const root = await mkdtemp(join(tmpdir(), 'mesh-find-')), made = await archive()
  t.after(() => Promise.all([root, made].map(path => rm(path, { recursive: true, force: true }))))
  await mkdir(join(root, 'Downloads'))
  assert.equal(await findArchive([root]), null)
  const zip = join(root, 'Downloads', 'Kind-Universe-Mesh-Competition (1).zip')
  await writeFile(zip, 'zip')
  assert.equal(await findArchive([root]), zip)
  const deep = join(root, 'stuff', 'mesh', 'inner')
  await mkdir(deep, { recursive: true })
  await cp(made, deep, { recursive: true })
  assert.equal(await findArchive([root]), deep)
})
