import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, open, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readOggMetadata } from '../packages/media-catalog/ogg-metadata.ts'
const u32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b }
function comments(entries: string[]) {
  return Buffer.concat([u32(0), u32(entries.length), ...entries.flatMap(value => {
    const text = Buffer.from(value); return [u32(text.length), text]
  })])
}
function page(sequence: number, flags: number, laces: number[], body: Buffer, serial = 17) {
  const header = Buffer.alloc(27)
  header.write('OggS'); header[5] = flags
  header.writeUInt32LE(serial, 14); header.writeUInt32LE(sequence, 18); header[26] = laces.length
  assert.equal(laces.reduce((sum, n) => sum + n, 0), body.length)
  return Buffer.concat([header, Buffer.from(laces), body])
}
function opusHead() {
  const head = Buffer.alloc(19); head.write('OpusHead'); head[8] = 1; head[9] = 2
  return head
}
function vorbisHead() {
  const head = Buffer.alloc(30); head[0] = 1; head.write('vorbis', 1); head[11] = 2
  return head
}
async function read(data: Buffer, budget = 100000) {
  const root = await mkdtemp(join(tmpdir(), 'ogg-metadata-'))
  try {
    const path = join(root, 'fixture.ogg'); await writeFile(path, data)
    const handle = await open(path, 'r')
    try { return await readOggMetadata(handle, data.length, budget) } finally { await handle.close() }
  } finally { await rm(root, { recursive: true, force: true }) }
}
test('Opus comment packet spanning pages is bounded and returns only allowed text', async () => {
  const tags = Buffer.concat([Buffer.from('OpusTags'), comments([
    'TITLE=Neon Rain', 'ARTIST=Kind Choir', 'ALBUM=Night Swim', 'IGNORED=' + 'x'.repeat(600),
  ])])
  const data = Buffer.concat([page(0, 2, [19], opusHead()),
    page(1, 0, [255], tags.subarray(0, 255)),
    page(2, 1, [255, tags.length - 510], tags.subarray(255))])
  assert.deepEqual((await read(data)).metadata, { title: 'Neon Rain', artist: 'Kind Choir', album: 'Night Swim' })
  const limited = await read(data, 100)
  assert.equal(limited.metadata, undefined); assert.ok(limited.used <= 100)
})
test('Vorbis identification and comment framing are checked; later audio is not read', async () => {
  const tags = Buffer.concat([Buffer.from([3]), Buffer.from('vorbis'), comments(['TITLE=Sea Glass']), Buffer.from([1])])
  const data = Buffer.concat([page(0, 2, [30], vorbisHead()), page(1, 0, [tags.length, 100], Buffer.concat([tags, Buffer.alloc(100)]))])
  const result = await read(data)
  assert.deepEqual(result.metadata, { title: 'Sea Glass' })
  assert.equal(result.used, data.length - 100)
  const bad = Buffer.from(tags); bad[bad.length - 1] = 0
  assert.equal((await read(Buffer.concat([page(0, 2, [30], vorbisHead()), page(1, 0, [bad.length], bad)]))).metadata, undefined)
})
test('reject truncated, wrong stream, sequence and continuation pages', async () => {
  const tags = Buffer.concat([Buffer.from('OpusTags'), comments(['TITLE=Private'])])
  const head = page(0, 2, [19], opusHead())
  for (const data of [
    Buffer.concat([head, page(1, 0, [tags.length], tags, 18)]),
    Buffer.concat([head, page(2, 0, [tags.length], tags)]),
    Buffer.concat([head, page(1, 1, [tags.length], tags)]),
    Buffer.concat([head, page(1, 0, [tags.length], tags)]).subarray(0, -1),
    Buffer.from('not ogg'),
  ]) assert.equal((await read(data)).metadata, undefined)
})
