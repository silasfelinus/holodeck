import { test } from 'node:test'
import assert from 'node:assert/strict'
import { briefIdentity } from '../packages/kr-adapter/brief-identity.ts'
import type { IdentityAdapter, Principal } from '../packages/kr-adapter/index.ts'

test('one answer serves a few seconds of media reads, and never longer', async () => {
  let asked = 0, now = 0, answer: Principal | null | Error = { id: 1, admin: false }
  const identity = briefIdentity({ async identify() { asked++; await Promise.resolve(); if (answer instanceof Error) throw answer; return answer }, async authorize() { return true } } as IdentityAdapter, 5000, () => now)
  assert.deepEqual(await Promise.all(Array.from({ length: 9 }, () => identity.identify('a.b.c'))), Array(9).fill({ id: 1, admin: false }))
  assert.equal(asked, 1, 'nine questions at once are one')
  now = 2000; await identity.identify('a.b.c')
  assert.equal(asked, 1)
  await identity.identify('d.e.f')
  assert.equal(asked, 2, 'another sign-in is asked about by itself')
  // In steady use the next answer is on its way before this one runs out.
  now = 3000; await identity.identify('a.b.c'); await new Promise(setImmediate)
  assert.equal(asked, 3)
  now = 7900; await identity.identify('a.b.c'); await new Promise(setImmediate)
  assert.equal(asked, 4)
  // A withdrawn sign-in: the no found meanwhile holds from then on.
  answer = null; now = 11_000; await identity.identify('a.b.c'); await new Promise(setImmediate)
  assert.equal(await identity.identify('a.b.c'), null)
  assert.equal(await identity.identify('a.b.c'), null, 'a no is never kept, so signing in again works at once')
  answer = { id: 1, admin: true }
  assert.deepEqual(await identity.identify('a.b.c'), { id: 1, admin: true })
  // Silence is not a yes once the last one has run out.
  answer = Error('no answer'); now = 14_000
  assert.equal((await identity.identify('a.b.c'))!.id, 1)
  now = 16_100
  await assert.rejects(identity.identify('a.b.c'))
  assert.equal(await identity.authorize('a.b.c', undefined as never), true)
})
