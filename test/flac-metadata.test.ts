import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, open, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { parseVorbisComments, readFlacMetadata } from '../packages/media-catalog/flac-metadata.ts'
function u32(value: number) { const b = Buffer.alloc(4); b.writeUInt32LE(value); return b }
function comments(values: Buffer[]) {
  return Buffer.concat([u32(0), u32(values.length), ...values.flatMap(value => [u32(value.length), value])])
}
function block(type: number, data: Buffer) {
  const h = Buffer.alloc(4); h[0] = type; h.writeUIntBE(data.length, 1, 3)
  return Buffer.concat([h, data])
}
test('Vorbis comments decode case-insensitive allowlisted tags, skip binary/untrusted fields and sanitize text', () => {
  const data = comments(['title=Étoile', 'ARTIST=A\nB', 'ALBUM=Moon', 'ARTIST=Second', 'URL=https://example.invalid'].map(v => Buffer.from(v)))
  assert.deepEqual(parseVorbisComments(data), { title: 'Étoile', artist: 'A B', album: 'Moon' })
  assert.deepEqual(parseVorbisComments(data.subarray(0, -1)), {})
  assert.deepEqual(parseVorbisComments(Buffer.alloc(65537)), {})
  assert.deepEqual(parseVorbisComments(comments([Buffer.from([84, 73, 84, 76, 69, 61, 255])])), {})
})
test('FLAC skips artwork by offset and respects byte budgets and truncation', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'holodeck-flac-'))
  try {
    const path = join(dir, 'synthetic.flac')
    const tags = comments([Buffer.from('TITLE=Moon')])
    const data = Buffer.concat([Buffer.from('fLaC'), block(0, Buffer.alloc(34)), block(6, Buffer.alloc(1024 * 1024)), block(0x84, tags)])
    await writeFile(path, data)
    const file = await open(path, 'r')
    try {
      const result = await readFlacMetadata(file, data.length, 512)
      assert.deepEqual(result.metadata, { title: 'Moon' })
      assert.equal(result.used, 16 + tags.length)
      assert.equal((await readFlacMetadata(file, data.length, 16)).metadata, undefined)
      assert.equal((await readFlacMetadata(file, data.length - 1, 512)).metadata, undefined)
    } finally { await file.close() }
  } finally { await rm(dir, { recursive: true, force: true }) }
})
