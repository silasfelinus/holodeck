import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { canonicalLogLine, canonicalEntrySkeleton, computeLogHead, EMPTY_LOG_HEAD } from '../packages/eidoverse-adapter/commitments.ts'

const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))
const raw = (value: string) => new TextEncoder().encode(value)
const salt = 'AAECAwQFBgcICQoLDA0ODw'
const hash = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex')
const set = { kind: 'change', op: 'set', body: { id: 'a', comp: 'label', value: { z: 3, a: 2 }, salt } }

test('canonical JSON uses UTF-16 order, exact numeric serialization and no prototype lookup', () => {
  assert.equal(canonicalLogLine(raw('{"2":2,"10":10,"\\u20ac":1,"\\ud83d\\ude00":2,"\\ufb33":3,"__proto__":4,"n":1e+30,"x":1.0}')),
    '{"10":10,"2":2,"__proto__":4,"n":1e+30,"x":1,"€":1,"😀":2,"דּ":3}')
  assert.equal(canonicalLogLine(raw('[1e-7,1e-6,100000000000000000000,null,true]')),
    '[1e-7,0.000001,100000000000000000000,null,true]')
  assert.throws(() => canonicalLogLine(raw('{"a":1,"\\u0061":2}')), /Invalid/)
})
test('set commitment binds canonical value and redacted form retains chain link', () => {
  const commitment = hash(salt + '{"a":2,"z":3}')
  const skeleton = '{"body":{"commitment":"' + commitment + '","comp":"label","id":"a"},"kind":"change","op":"set"}'
  const redacted = { ...set, body: { id: 'a', comp: 'label', commitment } }
  assert.equal(canonicalEntrySkeleton(bytes({ ...set, head: 'ignored', sig: 'ignored' })), skeleton)
  assert.equal(canonicalEntrySkeleton(bytes(redacted)), skeleton)
  const expected = hash(Buffer.concat([Buffer.alloc(32), Buffer.from(hash(skeleton), 'hex')]))
  assert.equal(computeLogHead(EMPTY_LOG_HEAD, bytes(set)), expected)
  assert.equal(computeLogHead(EMPTY_LOG_HEAD, bytes(redacted)), expected)
  assert.notEqual(computeLogHead(expected, bytes(set)), expected)
  assert.notEqual(computeLogHead(EMPTY_LOG_HEAD, bytes({ ...set, body: { ...set.body, value: null } })), expected)
})
test('batch commitments retain op ordering and cascade; body stubs are exact', () => {
  const commitment = hash(salt + '{"a":2,"z":3}')
  const full = { kind: 'change', op: 'batch', body: { ops: [{ op: 'create', id: 'a' }, { op: 'set', ...set.body }], cascade: [1] } }
  const redacted = { ...full, body: { ...full.body, ops: [{ op: 'create', id: 'a' }, { op: 'set', id: 'a', comp: 'label', commitment }] } }
  assert.equal(canonicalEntrySkeleton(bytes(full)), canonicalEntrySkeleton(bytes(redacted)))
  assert.notEqual(computeLogHead(EMPTY_LOG_HEAD, bytes(full)), computeLogHead(EMPTY_LOG_HEAD, bytes({ ...redacted, body: { ...redacted.body, ops: [...redacted.body.ops].reverse() } })))
  for (const kind of ['request','say','physics']) {
    const full = { kind, body: { salt, args: { z: true, a: null } } }
    const stub = { kind, body: { commitment: hash(salt + '{"args":{"a":null,"z":true}}') } }
    assert.equal(canonicalEntrySkeleton(bytes(full)), canonicalEntrySkeleton(bytes(stub)))
    assert.throws(() => canonicalEntrySkeleton(bytes({ ...stub, body: { ...stub.body, salt } })), /Invalid/)
  }
})
test('unsupported and ambiguous inputs cannot produce a candidate head', () => {
  for (const input of [
    { ...set, body: { ...set.body, salt: 'abc' } },
    { ...set, body: { ...set.body, commitment: '0'.repeat(64) } },
    { ...set, body: { id: 'a', comp: 'label' } },
    { kind: 'request', body: { argNames: ['x'], refusal: 'denied' } },
    { kind: 'governance', body: {} },
    { kind: 'change', op: 'batch', body: { ops: [{ op: 'batch', ops: [] }] } },
  ]) assert.throws(() => computeLogHead(EMPTY_LOG_HEAD, bytes(input)), /Invalid/)
  assert.throws(() => computeLogHead('bad', bytes(set)), /Invalid/)
})
