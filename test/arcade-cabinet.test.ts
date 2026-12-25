import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { kindRobotsAdapter } from '../packages/kr-adapter/index.ts'
import { createRoomService } from '../apps/room-service/service.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { arcadeCabinetHost, CabinetUnavailable, parseCabinetPart, publicArcadeCabinetHost } from '../apps/room-service/arcade-cabinet.ts'

const origin = 'https://kindrobots.example'
const pair = { left: 291185, right: 291186 }
const manifest = () => Response.json({ success: true, data: { 'dune-digger-dash': pair } })

test('only the three exact cabinet part names are allowed', () => {
  assert.equal(parseCabinetPart('shell'), 'shell')
  assert.equal(parseCabinetPart('left'), 'left')
  assert.equal(parseCabinetPart('right'), 'right')
  for (const input of [null, '__proto__', '../shell', 'https://other.example/', 291185, ['left']]) assert.equal(parseCabinetPart(input), null)
})

test('requests each distinct approved panel using the same actor, never follows redirects', async () => {
  const urls: string[] = []
  const reader: typeof fetch = async (input, options) => {
    const path = new URL(String(input)).pathname
    urls.push(path)
    assert.equal(options?.redirect, 'error')
    assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer fixture-account')
    if (path.endsWith('exterior-art')) return manifest()
    return new Response(path.includes('291185') ? 'left' : 'right', { headers: { 'Content-Type': 'image/webp' } })
  }
  const assets = arcadeCabinetHost('.', origin, reader)
  assert.equal(Buffer.from((await assets('fixture-account', 'left')).bytes).toString(), 'left')
  assert.equal(Buffer.from((await assets('fixture-account', 'right')).bytes).toString(), 'right')
  assert.deepEqual(urls, ['/api/arcade/exterior-art', '/api/art/images/291185/file', '/api/arcade/exterior-art', '/api/art/images/291186/file'])
})

test('no file response if art-registry denies the actor or serves the wrong content type', async () => {
  let calls = 0
  const blocked = arcadeCabinetHost('.', origin, async () => { calls++; return new Response(null, { status: 403 }) })
  await assert.rejects(blocked('fixture-account', 'shell'), { name: 'Error', status: 403 })
  await assert.rejects(blocked('fixture-account', 'left'), CabinetUnavailable)
  assert.equal(calls, 2)
  const invalid = arcadeCabinetHost('.', origin, async input => String(input).endsWith('exterior-art') ? manifest() : new Response('html'))
  await assert.rejects(invalid('fixture-account', 'right'), { status: 502 })
})

test('public visuals request only the approved Dune panels without credentials', async () => {
  const urls: string[] = []
  const host = publicArcadeCabinetHost('.', origin, async (input, options) => {
    const url = new URL(String(input))
    urls.push(url.pathname)
    assert.equal(options?.credentials, 'omit')
    assert.equal(options?.redirect, 'error')
    assert.equal(new Headers(options?.headers).has('Authorization'), false)
    return new Response(url.pathname, { headers: { 'Content-Type': 'image/webp' } })
  })
  await host('left')
  await host('right')
  assert.deepEqual(urls, ['/api/arcade/cabinet-art/dune-digger-dash/left', '/api/arcade/cabinet-art/dune-digger-dash/right'])
})


test('guest cabinet art is a read-only HTTP surface, not a game or private asset grant', async () => {
  const root = await mkdtemp(join(tmpdir(), 'public-arcade-test-'))
  const calls: string[] = []
  const publicCabinet = publicArcadeCabinetHost(root, origin, async input => {
    const path = new URL(String(input)).pathname
    calls.push(path)
    return new Response(path.endsWith('/left') ? 'left' : 'right', { headers: { 'Content-Type': 'image/webp' } })
  })
  const service = createRoomService({
    root, origins: [origin], publicCabinet,
    identity: kindRobotsAdapter(origin, async () => { throw new Error('Unexpected identity request') }),
    cabinet: async () => { throw new Error('Private cabinet must not be called by a guest') },
  })
  try {
    const address = await service.listen(0)
    assert.ok(address && typeof address === 'object')
    const base = 'http://127.0.0.1:' + address.port
    const visual = base + '/games/arcade-cabinet/visual/'
    const left = await fetch(visual + 'left')
    assert.equal(left.status, 200)
    assert.equal(await left.text(), 'left')
    assert.equal(left.headers.get('Content-Type'), 'image/webp')
    assert.equal(left.headers.get('Cache-Control'), 'public, max-age=600')
    const right = await fetch(visual + 'right', { headers: { Origin: origin } })
    assert.equal(await right.text(), 'right')
    assert.equal(right.headers.get('Access-Control-Allow-Origin'), origin)
    assert.equal((await fetch(visual + 'shell')).status, 404)
    assert.equal((await fetch(visual + '291185')).status, 404)
    assert.equal((await fetch(visual + 'left', { method: 'POST' })).status, 405)
    assert.equal((await fetch(visual + 'left', { headers: { Origin: 'https://unrelated.example' } })).status, 403)
    assert.equal((await fetch(base + '/games/arcade-cabinet', {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ part: 'left' }),
    })).status, 403)
    assert.equal(calls.length, 2)
  } finally {
    await service.close()
    await rm(root, { recursive: true, force: true })
  }
})
