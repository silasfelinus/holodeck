import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import { mkdtemp, mkdir, writeFile, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { guestMediaHost } from '../apps/client/guest-media-host.mjs'
import { parseGuestManifest } from '../packages/media-catalog/guest-media.ts'
import { publicGlb } from '../packages/media-catalog/public-glb.ts'
import { glbFixture, publicFixture } from './fixtures/public-model.mjs'

const valid = glbFixture()
const entry = publicFixture('triangle', valid)
const manifest = (...entries: unknown[]) => ({ version: 1, entries })

test('public models require a deliberate non-private nonadult rights record for exact bytes', () => {
  assert.equal(parseGuestManifest(manifest(entry)).entries[0]?.preview, 'model')
  assert.deepEqual(parseGuestManifest(manifest({ ...entry, preview: undefined, rights: undefined })).entries[0]?.preview, undefined)
  for (const bad of [{ visibility: 'private' }, { visibility: undefined }, { maturity: 'adult' }, { maturity: undefined },
    { rights: undefined }, { kind: 'video' }, { sha256: undefined }, { play: 'classic' }, { rights: 'http://example.test' }])
    assert.throws(() => parseGuestManifest(manifest({ ...entry, ...bad })))
  assert.deepEqual(Object.keys(parseGuestManifest(manifest({ ...entry, path: '/not-public', bearer: 'not-exposed' })).entries[0]!).sort(),
    ['id','kind','maturity','preview','rights','sha256','shelf','title','visibility'].sort())
})

test('GLB preflight refuses external, active, sparse, malformed and oversized model contents', () => {
  assert.equal(publicGlb(valid), true)
  const bad = [glbFixture(g => { Object.assign(g.buffers[0]!, { uri: 'https://example.test/remote.bin' }) }),
    glbFixture(g => { Object.assign(g, { images: [{ uri: 'https://example.test/remote.webp' }] }) }),
    glbFixture(g => { Object.assign(g, { extensionsUsed: ['KHR_compression'] }) }),
    glbFixture(g => { Object.assign(g.accessors[0]!, { count: 90001 }) }),
    glbFixture(g => { Object.assign(g.accessors[0]!, { sparse: {} }) }),
    glbFixture(g => { Object.assign(g.nodes[0]!, { children: [0] }) }), valid.subarray(0,16)]
  for (const bytes of bad) assert.equal(publicGlb(bytes), false)
})

test('guest host serves exact reviewed static bytes only; ordinary browsing still cannot play', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'guest-model-http-')))
  await mkdir(join(root, 'Models'))
  const external = glbFixture(g => { Object.assign(g.buffers[0]!, { uri: 'https://example.test/remote' }) })
  await writeFile(join(root, 'Models', 'triangle.glb'), valid)
  await writeFile(join(root, 'Models', 'remote.glb'), external)
  await writeFile(join(root, 'Models', 'changed.glb'), valid)
  await writeFile(join(root, 'Models', 'never-published.glb'), valid)
  const ordinary = { id:'ordinary', title:'ordinary', kind:'video', shelf:'Public', visibility:'public', maturity:'general' }
  await writeFile(join(root, 'catalog.json'), JSON.stringify(manifest(entry, publicFixture('remote', external), publicFixture('changed',external), ordinary)))
  const host = guestMediaHost(root)
  const server = createServer((req,res) => { void host(req,res,() => { res.writeHead(404); res.end() }) })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = 'http://127.0.0.1:' + (server.address() as {port:number}).port
  try {
    const get = (id: string, method = 'GET') => fetch(base + '/guest-media/files/' + id, { method })
    const response = await get('triangle')
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Content-Type'),'model/gltf-binary')
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),valid)
    assert.equal((await get('triangle','POST')).status,405)
    for (const key of ['ordinary','remote','changed','never-published']) assert.equal((await get(key)).status,404)
  } finally { await new Promise<void>(resolve => server.close(() => resolve())) }
})
