import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, open, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readM4aMetadata } from '../packages/media-catalog/m4a-metadata.ts'
function box(type: string, ...parts: Buffer[]) {
  const body = Buffer.concat(parts), header = Buffer.alloc(8)
  header.writeUInt32BE(body.length + 8); header.write(type, 4, 4, 'latin1')
  return Buffer.concat([header, body])
}
const ftyp = box('ftyp', Buffer.from('M4A '), Buffer.alloc(4))
function data(text: string, type = 1) {
  const flags = Buffer.alloc(8); flags.writeUInt32BE(type)
  return box('data', flags, Buffer.from(text))
}
function moov(...items: Buffer[]) {
  return box('moov', box('udta', box('meta', Buffer.alloc(4), box('ilst', ...items))))
}
async function read(bytes: Buffer, budget = 65536) {
  const root = await mkdtemp(join(tmpdir(), 'm4a-metadata-'))
  try {
    const path = join(root, 'fixture.m4a'); await writeFile(path, bytes)
    const handle = await open(path, 'r')
    try { return await readM4aMetadata(handle, bytes.length, budget) } finally { await handle.close() }
  } finally { await rm(root, { recursive: true, force: true }) }
}
test('reads only approved text atoms and skips large mdat and cover art', async () => {
  const bytes = Buffer.concat([ftyp, box('mdat', Buffer.alloc(100000)),
    moov(box('©nam', data('Sea Glass')), box('©ART', data('Kind Choir')),
      box('©alb', data('Night Swim')), box('covr', Buffer.alloc(100000)))])
  const result = await read(bytes)
  assert.deepEqual(result.metadata, { title: 'Sea Glass', artist: 'Kind Choir', album: 'Night Swim' })
  assert.ok(result.used < 400)
  const limited = await read(bytes, 40)
  assert.equal(limited.metadata, undefined); assert.ok(limited.used <= 40)
})
test('rejects broken box bounds, ignores binary tags and accepts extended size', async () => {
  const normal = moov(box('©nam', data('Hello')), box('©ART', data('Ignored', 13)))
  const extended = Buffer.alloc(16)
  extended.writeUInt32BE(1); extended.write('moov', 4); extended.writeBigUInt64BE(BigInt(normal.length + 8), 8)
  assert.deepEqual((await read(Buffer.concat([ftyp, extended, normal.subarray(8)]))).metadata, { title: 'Hello' })
  const invalid = Buffer.from(normal); invalid.writeUInt32BE(0xffffffff)
  assert.equal((await read(Buffer.concat([ftyp, invalid]))).metadata, undefined)
  assert.equal((await read(Buffer.concat([ftyp, normal.subarray(0, -1)]))).metadata, undefined)
  assert.equal((await read(normal)).metadata, undefined)
  assert.equal((await read(Buffer.concat([ftyp, moov(box('©nam', data('x'.repeat(4097))))]))).metadata, undefined)
})
test('unknown boxes are skipped, and atom count is bounded', async () => {
  const fake = box('free', moov(box('©nam', data('Hidden'))))
  assert.equal((await read(Buffer.concat([ftyp, fake]))).metadata, undefined)
  const many = Buffer.concat([ftyp, ...Array.from({ length: 1030 }, () => box('free')), moov(box('©nam', data('Too late')))])
  assert.equal((await read(many)).metadata, undefined)
})
