import { test } from 'node:test'
import assert from 'node:assert/strict'
import { id3BodySize, parseId3v1, parseId3v2, MAX_ID3_BYTES } from '../packages/media-catalog/mp3-metadata.ts'

function header(version: number, size: number) {
  return Buffer.from([73, 68, 51, version, 0, 0, (size >> 21) & 127, (size >> 14) & 127, (size >> 7) & 127, size & 127])
}
function frame(name: string, data: Buffer, version = 3) {
  const out = Buffer.alloc(10)
  out.write(name)
  if (version === 4) header(4, data.length).copy(out, 4, 6, 10)
  else out.writeUInt32BE(data.length, 4)
  return Buffer.concat([out, data])
}
test('parses ID3v2.3 and v2.4 text, ignores nontext and strips control characters', () => {
  const body = Buffer.concat([
    frame('TIT2', Buffer.from([0, 77, 111, 111, 110, 0])),
    frame('TPE1', Buffer.concat([Buffer.from([1, 255, 254]), Buffer.from('Robots', 'utf16le')])),
    frame('TALB', Buffer.from([0, 65, 10, 66])),
    frame('APIC', Buffer.from('ignored artwork')),
  ])
  assert.deepEqual(parseId3v2(header(3, body.length), body), { title: 'Moon', artist: 'Robots', album: 'A B' })
  const v4 = frame('TIT2', Buffer.concat([Buffer.from([3]), Buffer.from('Étoile')]), 4)
  assert.deepEqual(parseId3v2(header(4, v4.length), v4), { title: 'Étoile' })
})
test('rejects oversized, flagged, truncated and invalid syncsafe tags', () => {
  assert.equal(id3BodySize(header(4, MAX_ID3_BYTES + 1)), undefined)
  const h = header(3, 4); h[5] = 128
  assert.equal(id3BodySize(h), undefined)
  const bad = header(4, 4); bad[6] = 255
  assert.equal(id3BodySize(bad), undefined)
  assert.deepEqual(parseId3v2(header(3, 10), Buffer.alloc(9)), {})
  const malformed = Buffer.alloc(10); malformed.write('TIT2'); malformed.writeUInt32BE(999, 4)
  assert.deepEqual(parseId3v2(header(3, 10), malformed), {})
})
test('ID3v1 returns only bounded actual text and tolerates missing tags', () => {
  const tail = Buffer.alloc(128); tail.write('TAG'); tail.write('Title', 3); tail.write('Artist', 33)
  assert.deepEqual(parseId3v1(tail), { title: 'Title', artist: 'Artist' })
  assert.deepEqual(parseId3v1(Buffer.alloc(128)), {})
  assert.deepEqual(parseId3v1(Buffer.alloc(127)), {})
})
