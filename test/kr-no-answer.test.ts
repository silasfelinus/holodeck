import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kindRobotsAdapter, noAnswer } from '../packages/kr-adapter/index.ts'

const BEARER = 'mock.jwt.1'
const answering = (reply: () => Response | Promise<Response>) => kindRobotsAdapter('https://kr.example.test', async () => reply())
const html = (status: number) => new Response('<h1>proxy</h1>', { status, headers: { 'Content-Type': 'text/html' } })
const no = (status: number) => Response.json({ success: false, data: null }, { status })

test('silence from Kind Robots is told apart from a refusal, for accounts, places and models', async () => {
  const mesh = { kind: 'asset', id: 'mesh-77-' + 'a'.repeat(64), revision: 1 } as const
  const place = { kind: 'location', id: 42 } as const
  const silent = [
    () => { throw new TypeError('fetch failed') },
    () => { throw new DOMException('timed out', 'TimeoutError') },
    () => html(404), () => html(502), () => html(503), () => no(500), () => no(429), () => no(400),
  ]
  for (const reply of silent) {
    const adapter = answering(reply)
    await assert.rejects(adapter.identify(BEARER), noAnswer)
    await assert.rejects(adapter.authorize(BEARER, place), noAnswer)
    await assert.rejects(adapter.authorize(BEARER, mesh), noAnswer)
  }
  await assert.rejects(answering(() => html(200)).identify(BEARER), noAnswer, 'a page is not an answer')
  for (const reply of [() => no(401), () => no(403), () => no(404), () => no(200)]) {
    const adapter = answering(reply)
    assert.equal(await adapter.identify(BEARER), null)
    assert.equal(await adapter.authorize(BEARER, place), false)
    assert.equal(await adapter.authorize(BEARER, mesh), false)
  }
  // A malformed session never leaves the service, so it cannot be silence.
  assert.equal(await answering(() => html(502)).identify('not-a-jwt'), null)
  // Lookups that grant nothing keep answering "none".
  assert.equal(await answering(() => html(502)).characterName!(BEARER, 9), null)
  assert.equal(await answering(() => html(502)).defaultLocation!(BEARER), null)
})
