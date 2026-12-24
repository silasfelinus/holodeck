import assert from 'node:assert/strict'
import test from 'node:test'
import { arcadeCabinetHost, CabinetUnavailable, parseCabinetPart } from '../apps/room-service/arcade-cabinet.ts'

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
