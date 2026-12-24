import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { inspectGlb } from '../tools/inspect-glb.mjs'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { parseArgs, eidoverseModels, modelsTarget, packGlb, fetchEidoverse, fetchPolyHaven, run, POLY_HAVEN_ASSETS } from '../tools/open-assets.mjs'

const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a3a3b07b0000000049454e44ae426082', 'hex')
// One triangle: three float32 positions in an external buffer, one external image.
const geometry = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer)
const gltf = name => Buffer.from(JSON.stringify({ asset: { version: '2.0' }, buffers: [{ uri: name + '.bin', byteLength: geometry.length }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: geometry.length }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], images: [{ uri: 'textures/' + name + '_diff_1k.png' }], materials: [{}] }))
const model = name => packGlb(gltf(name), { [name + '.bin']: geometry, ['textures/' + name + '_diff_1k.png']: png })
const blob = bytes => createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex')
const md5 = bytes => createHash('md5').update(bytes).digest('hex')
const commit = 'c'.repeat(40)

function upstream(names = ['crate_small', 'fern_statue']) {
  const files = Object.fromEntries(names.map(name => [name + '.glb', model(name)]))
  const inventory = { repository: 'https://github.com/example/eidoverse-video', treeSha: commit, entries: [
    ...names.map(name => ({ path: 'eidoverse/assets/models/' + name + '.glb', sourceBlobSha: blob(files[name + '.glb']), bytes: files[name + '.glb'].length, kind: 'glb', status: 'curation-candidate' })),
    { path: 'eidoverse/assets/vrms/persona.vrm', sourceBlobSha: 'd'.repeat(40), bytes: 99, kind: 'vrm', status: 'persona-specific-not-default-wardrobe' },
    { path: 'eidoverse/assets/animations/wave.vrma', sourceBlobSha: 'e'.repeat(40), bytes: 99, kind: 'vrma', status: 'review-before-import' }] }
  return { files, inventory }
}

/** A stand-in for GitHub raw and Poly Haven that records every address asked for. */
function network({ files = {}, missingRefs = [], corrupt = [], polyHaven = Object.keys(POLY_HAVEN_ASSETS), badMd5 = [] } = {}) {
  const asked = []
  const request = async (url, init) => {
    asked.push(url)
    assert.equal(init.redirect, 'error')
    const at = new URL(url)
    if (at.host === 'raw.githubusercontent.com') {
      const [, owner, name, ref, ...path] = at.pathname.split('/')
      assert.equal(owner + '/' + name, 'example/eidoverse-video')
      const file = files[path.at(-1)]
      if (!file || missingRefs.includes(ref) || path.slice(0, -1).join('/') !== 'eidoverse/assets/models') return new Response('missing', { status: 404 })
      return new Response(corrupt.includes(path.at(-1)) ? Buffer.concat([file.subarray(0, -1), Buffer.from([file.at(-1) ^ 1])]) : file)
    }
    if (at.host === 'api.polyhaven.com') {
      const asset = at.pathname.split('/').pop()
      if (!polyHaven.includes(asset)) return new Response('missing', { status: 404 })
      const base = 'https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/' + asset + '/'
      const texture = 'textures/' + asset + '_diff_1k.png'
      return Response.json({ gltf: { '1k': { gltf: { url: base + asset + '_1k.gltf', size: gltf(asset).length, md5: badMd5.includes(asset) ? '0'.repeat(32) : md5(gltf(asset)),
        include: { [asset + '.bin']: { url: base + asset + '.bin', size: geometry.length, md5: md5(geometry) }, [texture]: { url: base + texture, size: png.length, md5: md5(png) } } } } } })
    }
    if (at.host === 'dl.polyhaven.org') {
      const name = at.pathname.split('/').pop()
      return new Response(name.endsWith('.gltf') ? gltf(name.slice(0, -'_1k.gltf'.length)) : name.endsWith('.bin') ? geometry : png)
    }
    throw new Error('unexpected host ' + at.host)
  }
  return { request, asked }
}
const quiet = () => {}

test('arguments name a media setup or a folder, and only the fixed source sets', () => {
  assert.throws(() => parseArgs([]), /--media/)
  assert.throws(() => parseArgs(['--media', 'relative']), /--media/)
  assert.throws(() => parseArgs(['--media', '/srv/media', '--to', '/srv/assets']), /not both/)
  assert.throws(() => parseArgs(['--media', '/srv/media', '--only', 'sketchfab']), /--only accepts eidoverse, poly-haven/)
  assert.throws(() => parseArgs(['--media', '/srv/media', '--source', 'https://example.org']), /Unknown or incomplete option/)
  assert.throws(() => parseArgs(['--media', '/srv/media', '--max-mb', '0']), /--max-mb/)
  assert.deepEqual(parseArgs(['--media', '/srv/media']).only, ['eidoverse', 'poly-haven'])
  assert.deepEqual(parseArgs(['--to', '\\\\192.168.7.172\\pc\\kindrobots\\3d-assets', '--only', 'poly-haven']).only, ['poly-haven'])
  assert.equal(parseArgs(['--list']).list, true)
})

test('the recorded Eidoverse inventory yields its CC0 models only, with safe unique names', async () => {
  const inventory = JSON.parse(await readFile(fileURLToPath(new URL('../docs/eidoverse-source-inventory.json', import.meta.url)), 'utf8'))
  const source = eidoverseModels(inventory)
  assert.equal(source.files.length, 59)
  assert.equal(source.files.filter(file => file.preview).length, 58, 'every model but the corn cob has an upstream picture')
  assert.equal(new Set(source.files.map(file => file.name)).size, 59)
  assert.ok(source.files.every(file => /^[A-Za-z0-9_.-]+\.glb$/.test(file.name) && /^[a-f0-9]{40}$/.test(file.blob)), 'avatars and animations are not models')
  assert.match(source.commit, /^[a-f0-9]{40}$/)
  const { inventory: small } = upstream()
  assert.throws(() => eidoverseModels({ ...small, entries: [{ ...small.entries[0], path: 'eidoverse/assets/models/../../x.glb' }] }), /Invalid Eidoverse inventory entry/)
  assert.throws(() => eidoverseModels({ ...small, entries: [small.entries[0], small.entries[0]] }), /Invalid Eidoverse inventory entry/)
  assert.throws(() => eidoverseModels({ ...small, repository: 'https://example.org/x/y' }), /Invalid Eidoverse inventory/)
})

test('the 3D assets folder comes from the media setup, or sits beside a library it already grants', () => {
  const library = (id, root, extra = {}) => ({ id, label: id, root, enabled: true, allowedUserIds: [1, 2], classification: 'reviewed-general', kinds: ['image'], ...extra })
  assert.deepEqual(modelsTarget({ roots: [library('models', '/share/kindrobots/3d-assets')] }), { folder: '/share/kindrobots/3d-assets' })
  const beside = modelsTarget({ roots: [library('movies-sensual', '/share/movies/sensual'), library('artwork', '/share/kindrobots/images/')] })
  assert.equal(beside.folder, join('/share', 'kindrobots', '3d-assets'))
  assert.deepEqual(beside.add, { id: 'models', label: '3D assets', root: join('/share', 'kindrobots', '3d-assets'), enabled: true, allowedUserIds: [1, 2],
    classification: 'reviewed-general', kinds: ['model', 'image'] })
  assert.equal(modelsTarget({ roots: [library('movies', '/share/movies')] }).folder, join('/share', 'kindrobots', '3d-assets'))
  // A custom or personal folder says nothing about where the share is.
  assert.equal(modelsTarget({ roots: [library('folder-exports', '/elsewhere/exports'), library('movies', '/mnt/films')] }), undefined)
})

test('Eidoverse models are kept only when size and Git blob hash match, and a rerun fetches nothing twice', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-open-assets-'))
  try {
    const folder = join(scratch, 'Eidoverse')
    const { files, inventory } = upstream(['crate_small', 'fern_statue', 'broken_lamp'])
    const first = network({ files, corrupt: ['broken_lamp.glb'] })
    const result = await fetchEidoverse(folder, inventory, { request: first.request, log: quiet })
    assert.deepEqual([result.total, result.present, result.fetched], [3, 2, 2])
    assert.match(result.failed.join(), /^broken_lamp\.glb: Size or hash does not match the inventory$/)
    assert.deepEqual((await readdir(folder)).sort(), ['crate_small.glb', 'fern_statue.glb', 'receipt.json'], 'no damaged or partial file is left behind')
    assert.ok(first.asked.every(url => url.startsWith('https://raw.githubusercontent.com/example/eidoverse-video/')))
    assert.ok((await readFile(join(folder, 'fern_statue.glb'))).equals(files['fern_statue.glb']))
    const receipt = JSON.parse(await readFile(join(folder, 'receipt.json'), 'utf8'))
    assert.equal(receipt.license, 'CC0-1.0'); assert.equal(receipt.commit, commit); assert.equal(receipt.kindRobotsCatalogApproved, false)
    assert.deepEqual(receipt.files.map(file => [file.name, file.triangles]), [['crate_small.glb', 1], ['fern_statue.glb', 1]])

    // The retry fetches only the one that failed; the pinned commit gone, the same blob from main is accepted.
    const second = network({ files, missingRefs: [commit] })
    const again = await fetchEidoverse(folder, inventory, { request: second.request, log: quiet })
    assert.deepEqual([again.present, again.fetched, again.failed], [3, 1, []])
    assert.deepEqual(second.asked.map(url => url.split('/').slice(5).join('/')), [commit + '/eidoverse/assets/models/broken_lamp.glb', 'main/eidoverse/assets/models/broken_lamp.glb'])
    // A file changed on disk is fetched again; a size cap leaves large models out without failing.
    await writeFile(join(folder, 'crate_small.glb'), 'tampered')
    const third = await fetchEidoverse(folder, inventory, { request: network({ files }).request, log: quiet, maxBytes: files['crate_small.glb'].length })
    assert.deepEqual([third.fetched, third.failed], [1, []])
    assert.ok((await readFile(join(folder, 'crate_small.glb'))).equals(files['crate_small.glb']))
    assert.equal((await fetchEidoverse(folder, inventory, { request: network({ files }).request, log: quiet, maxBytes: 10 })).skipped.length, 3)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('an Eidoverse model\'s upstream preview picture is fetched beside it, and a missing picture never fails the model', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-open-assets-'))
  try {
    const folder = join(scratch, 'Eidoverse')
    const { files, inventory } = upstream(['crate_small', 'fern_statue'])
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9])
    files['crate_small_preview.jpg'] = jpg
    files['fern_statue_preview.jpg'] = jpg
    inventory.entries.push({ path: 'eidoverse/assets/models/crate_small_preview.jpg', sourceBlobSha: blob(jpg), bytes: jpg.length, kind: 'preview', status: 'curation-candidate' },
      { path: 'eidoverse/assets/models/fern_statue_preview.jpg', sourceBlobSha: 'f'.repeat(40), bytes: jpg.length, kind: 'preview', status: 'curation-candidate' })
    const lines = []
    const result = await fetchEidoverse(folder, inventory, { request: network({ files }).request, log: line => lines.push(line) })
    assert.deepEqual([result.present, result.failed], [2, []])
    assert.deepEqual((await readdir(folder)).sort(), ['crate_small.glb', 'crate_small_preview.jpg', 'fern_statue.glb', 'receipt.json'])
    assert.match(lines.join('\n'), /no picture for fern_statue\.glb: Size or hash does not match the inventory/)
    const receipt = JSON.parse(await readFile(join(folder, 'receipt.json'), 'utf8'))
    assert.deepEqual(receipt.files.map(file => file.picture ?? null), ['crate_small_preview.jpg', null])
    // A picture whose model is not in the inventory is refused outright.
    assert.throws(() => eidoverseModels({ ...inventory, entries: [...inventory.entries, { path: 'eidoverse/assets/models/other_preview.jpg', sourceBlobSha: blob(jpg), bytes: 9, kind: 'preview', status: 'curation-candidate' }] }), /Invalid Eidoverse inventory entry/)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('Poly Haven props are packed into self-contained GLBs after every source file matches its digest', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-open-assets-'))
  try {
    const folder = join(scratch, 'Poly Haven')
    const net = network({ badMd5: ['planter_pot_clay'] })
    const result = await fetchPolyHaven(folder, { request: net.request, log: quiet })
    assert.deepEqual([result.total, result.present, result.fetched], [4, 3, 3])
    assert.match(result.failed.join(), /^planter_pot_clay: Source size or digest mismatch$/)
    assert.deepEqual((await readdir(folder)).sort(), ['fern_02.glb', 'painted_wooden_bench.glb', 'potted_plant_02.glb', 'receipt.json'])
    const fern = inspectGlb(await readFile(join(folder, 'fern_02.glb')))
    assert.deepEqual([fern.estimatedDefinitionTriangles, fern.embeddedImages], [1, 1], 'geometry and texture are inside the one file')
    const receipt = JSON.parse(await readFile(join(folder, 'receipt.json'), 'utf8'))
    assert.deepEqual(receipt.files.map(file => [file.name, file.title, file.source]), [['fern_02.glb', 'Fern', 'https://polyhaven.com/a/fern_02'],
      ['potted_plant_02.glb', 'Potted plant', 'https://polyhaven.com/a/potted_plant_02'], ['painted_wooden_bench.glb', 'Painted wooden bench', 'https://polyhaven.com/a/painted_wooden_bench']])
    assert.ok(net.asked.every(url => ['api.polyhaven.com', 'dl.polyhaven.org'].includes(new URL(url).host)))
    assert.equal((await fetchPolyHaven(folder, { request: network().request, log: quiet })).fetched, 1, 'a rerun writes only what was missing')

    assert.throws(() => packGlb(gltf('x'), { 'x.bin': geometry }), /Image is not a verified source file/)
    assert.throws(() => packGlb(gltf('x'), { 'x.bin': geometry.subarray(4), 'textures/x_diff_1k.png': png }), /Geometry buffer length mismatch/)
    assert.throws(() => packGlb(gltf('x'), { 'x.bin': geometry, 'textures/x_diff_1k.png': Buffer.from('<svg/>') }), /Unsupported image bytes/)
    // A listing that points anywhere but Poly Haven's own download host is refused.
    const elsewhere = async url => new URL(url).host === 'api.polyhaven.com'
      ? Response.json({ gltf: { '1k': { gltf: { url: 'https://example.org/fern.gltf', size: 10, md5: '0'.repeat(32), include: {} } } } }) : assert.fail('fetched ' + url)
    assert.match((await fetchPolyHaven(join(scratch, 'other'), { request: elsewhere, log: quiet, assets: { fern_02: 'Fern' } })).failed.join(), /Unexpected source address/)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})

test('one run fills the 3D assets library, adds it to a media setup that lacked it, and the catalogue lists both folders', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'holodeck-open-assets-'))
  try {
    const share = join(scratch, 'share'), media = join(scratch, 'operator')
    await mkdir(join(share, 'kindrobots', 'images'), { recursive: true }); await mkdir(media, { recursive: true })
    await writeFile(join(share, 'kindrobots', 'images', 'a.png'), png)
    const idKey = Buffer.alloc(32, 9)
    await writeFile(join(media, 'media-id.key'), idKey)
    const artwork = { id: 'artwork', label: 'Kind Robots art', root: join(share, 'kindrobots', 'images'), enabled: true, allowedUserIds: [1, 2], classification: 'reviewed-general', kinds: ['image', 'video', 'model'] }
    await writeFile(join(media, 'media-config.json'), JSON.stringify({ schemaVersion: 1, roots: [artwork], maxEntries: 250000 }))
    const { files, inventory } = upstream()
    const inventoryPath = join(scratch, 'inventory.json')
    await writeFile(inventoryPath, JSON.stringify(inventory))
    const lines = []
    const result = await run(parseArgs(['--media', media]), { request: network({ files }).request, log: line => lines.push(line), inventoryPath })
    assert.equal(result.ok, true); assert.equal(result.added, true)
    assert.equal(result.folder, join(share, 'kindrobots', '3d-assets'))
    assert.match(lines.join('\n'), /Eidoverse\s+2 of 2 models in place \(2 fetched now\)/)
    assert.match(lines.join('\n'), /Poly Haven\s+4 of 4 models in place \(4 fetched now\)/)
    assert.match(lines.join('\n'), /node tools\/holodeck-up\.mjs --media/)
    assert.doesNotMatch(lines.join('\n'), /pm2 restart/, 'on Windows pm2 can lose the copy it restarts')
    const config = JSON.parse(await readFile(join(media, 'media-config.json'), 'utf8'))
    assert.deepEqual(config.roots.map(root => [root.id, root.allowedUserIds.join()]), [['artwork', '1,2'], ['models', '1,2']])
    assert.equal(config.maxEntries, 250000, 'the rest of the setup is untouched')

    // What the tablet's Library will show: a 3D assets library with one folder per source.
    const identity = { identify: async bearer => bearer === 'one' ? { id: 1, admin: false } : null, authorize: async () => false }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey, roots: config.roots })
    assert.deepEqual((await catalog.libraries('one')).map(library => library.label), ['Kind Robots art', '3D assets'])
    const top = (await catalog.folders('one', 'models', 0, 50, undefined, 'root')).folders[0]
    const { folders } = await catalog.folders('one', 'models', 0, 50, undefined, top.id)
    assert.deepEqual(folders.map(folder => folder.name).sort(), ['Eidoverse', 'Poly Haven'])
    const inFolder = async name => (await catalog.browse('one', 'models', { kind: 'model', folderId: folders.find(folder => folder.name === name).id })).items.map(item => item.name).sort()
    assert.deepEqual(await inFolder('Eidoverse'), ['crate_small.glb', 'fern_statue.glb'])
    assert.deepEqual(await inFolder('Poly Haven'), ['fern_02.glb', 'painted_wooden_bench.glb', 'planter_pot_clay.glb', 'potted_plant_02.glb'])
    assert.equal((await catalog.browse('one', 'models')).total, 6, 'receipts and partial files are not library items')

    // A second run changes nothing and no longer asks for a restart.
    const again = []
    const second = await run(parseArgs(['--media', media, '--only', 'eidoverse']), { request: network({ files }).request, log: line => again.push(line), inventoryPath })
    assert.equal(second.added, false)
    assert.match(again.join('\n'), /Eidoverse\s+2 of 2 models in place \(0 fetched now\)/)
    assert.doesNotMatch(again.join('\n'), /holodeck-up/)
    // An unreachable share is reported, and a failed fetch asks for a rerun.
    await assert.rejects(run(parseArgs(['--to', join(scratch, 'nowhere', '3d-assets')]), { request: network({ files }).request, log: quiet, inventoryPath }),
      /The 3D assets folder is not reachable: .*nowhere \(ENOENT/)
    // A missing 3D assets folder beside a reachable one is created rather than refused.
    await rm(join(share, 'kindrobots', '3d-assets'), { recursive: true })
    assert.equal((await run(parseArgs(['--to', join(share, 'kindrobots', '3d-assets'), '--only', 'eidoverse']), { request: network({ files }).request, log: quiet, inventoryPath })).ok, true)
    const failing = await run(parseArgs(['--to', join(share, 'kindrobots', '3d-assets'), '--only', 'poly-haven']), { request: network({ polyHaven: [] }).request, log: line => again.push(line), inventoryPath })
    assert.equal(failing.ok, false)
    assert.match(again.join('\n'), /could not fetch fern_02: Source answered 404/)
  } finally { await rm(scratch, { recursive: true, force: true }) }
})
