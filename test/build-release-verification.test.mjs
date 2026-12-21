import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateRelease, probeClientRelease, waitForClientRelease } from '../tools/client-release-verification.mjs'
import { describeBuild } from '../apps/client/src/buildStamp.ts'

const expected = { sha: 'b088779', date: '', releaseId: '12345678-1234-1234-1234-123456789abc' }
const old = { sha: 'ebcc80b', date: '', releaseId: '87654321-4321-4321-4321-cba987654321' }
const reply = data => async () => Response.json(data)
const endpoint = 'https://test.example'

test('requires a valid generated release before restarting', () => {
  assert.equal(validateRelease(expected), expected)
  assert.throws(() => validateRelease({ sha: 'unknown' }), /valid Git commit/)
})

test('healthy old client cannot satisfy startup verification', async () => {
  const result = await probeClientRelease(endpoint, expected, reply({ started: old, checkout: expected, bundled: true }))
  assert.equal(result.ok, false)
  assert.match(result.note, /running ebcc80b/)
})

test('same commit but old release, dev server, and moved checkout are not success', async () => {
  for (const data of [
    { started: { ...expected, releaseId: old.releaseId }, checkout: expected, bundled: true },
    { started: expected, checkout: expected, bundled: false },
    { started: expected, checkout: old, bundled: true },
  ]) assert.equal((await probeClientRelease(endpoint, expected, reply(data))).ok, false)
})

test('wait retries until exact release and checkout are served, or reports failure', async () => {
  let calls = 0
  const probe = async () => ++calls === 2 ? { ok: true, note: 'verified' } : { ok: false, note: 'old' }
  assert.equal((await waitForClientRelease(endpoint, expected, { probe, pause: async () => {}, attempts: 3 })).ok, true)
  assert.equal(calls, 2)
  assert.equal((await waitForClientRelease(endpoint, expected, { probe: async () => ({ ok: false, note: 'old' }), pause: async () => {}, attempts: 2 })).ok, false)
  assert.equal((await probeClientRelease(endpoint, expected, reply({ started: expected, checkout: expected, bundled: true }))).ok, true)
  assert.equal((await probeClientRelease(endpoint, expected, async () => new Response('html'))).ok, false)
})

test('client distinguishes cached page from an outdated running host', () => {
  assert.match(describeBuild(old, expected, true, expected).note, /reload this page/)
  assert.match(describeBuild(old, expected, true, old).note, /rerun holodeck-up on host/)
  assert.match(describeBuild({ ...expected, releaseId: old.releaseId }, expected, true, expected).note, /reload this page/)
  assert.equal(describeBuild(expected, expected, true, expected).stale, false)
})
