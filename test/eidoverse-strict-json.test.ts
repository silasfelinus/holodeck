import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseLogLine } from '../packages/eidoverse-adapter/strict-json.ts'

const read = (s: string) => parseLogLine(new TextEncoder().encode(s))

test('strict log JSON retains exact integers, Unicode and inert prototype keys', () => {
  const obj = read('{"__proto__":{"x":1},"constructor":2,"n":100000000000000000000,"s":"\\ud83d\\ude00"}\r') as Record<string, unknown>
  assert.equal(Object.getPrototypeOf(obj), null)
  assert.equal(Object.getPrototypeOf(obj.__proto__), null)
  assert.equal(obj.constructor, 2)
  assert.equal(obj.n, 1e20)
  assert.equal(obj.s, '😀')
  assert.deepEqual(read('[true,false,null,1.5,0]'), [true,false,null,1.5,0])
  assert.equal(read('9007199254740992'), 9007199254740992)
})

test('reject malformed, ambiguous and non-I-JSON lines without leaking content', () => {
  for (const s of [
    '', ' ', '\ufeff{}', '{}\n', '[] []', '{"a":1,"\\u0061":2}',
    '{"x":{"y":1,"y":2}}', '{"a":}', '{"a":1,}', '[1,]', '01', '+1',
    '-0', '-0.0', '-1e-999', '1e309', '9007199254740993',
    '"\\ud800"', '"\\udfff"', '"\\ufdd0"', '"\\uffff"', '"\\ud83f\\udffe"',
    '"\\x41"', '"\t"', 'NaN', 'truex',
  ]) assert.throws(() => read(s), /Invalid Eidoverse log JSON/, JSON.stringify(s))
  assert.throws(() => parseLogLine(Uint8Array.of(0xc0,0xaf)), /Invalid Eidoverse log JSON/)
})

test('enforce the pinned depth and line-size budgets', () => {
  assert.doesNotThrow(() => read('['.repeat(64)+'0'+']'.repeat(64)))
  assert.throws(() => read('['.repeat(65)+'0'+']'.repeat(65)), /Invalid Eidoverse log JSON/)
  assert.doesNotThrow(() => read('"'+ 'a'.repeat(1024*1024-2)+'"'))
  assert.throws(() => read('"'+ 'a'.repeat(1024*1024-1)+'"'), /Invalid Eidoverse log JSON/)
})
