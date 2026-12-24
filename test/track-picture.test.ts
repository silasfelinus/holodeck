import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, open, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'
import { readMp3Metadata } from '../packages/media-catalog/mp3-metadata.ts'
import { readTrackPicture } from '../packages/media-catalog/track-picture.ts'

const jpeg = (size: number, fill = 7) => Buffer.concat([Buffer.from('ffd8ffe000104a46494600', 'hex'), Buffer.alloc(size, fill), Buffer.from('ffd9', 'hex')])
const u32 = (n: number) => { const out = Buffer.alloc(4); out.writeUInt32BE(n); return out }
const frame = (name: string, data: Buffer) => Buffer.concat([Buffer.from(name), u32(data.length), Buffer.alloc(2), data])
const words = (name: string, value: string) => frame(name, Buffer.concat([Buffer.from([0]), Buffer.from(value)]))
const apic = (type: number, data: Buffer) => frame('APIC', Buffer.concat([Buffer.from('\0image/jpeg\0', 'latin1'), Buffer.from([type]), Buffer.from('cover\0', 'latin1'), data]))
const mp3 = (...frames: Buffer[]) => { const body = Buffer.concat(frames), n = body.length; return Buffer.concat([Buffer.from([73, 68, 51, 3, 0, 0, n >> 21 & 127, n >> 14 & 127, n >> 7 & 127, n & 127]), body, Buffer.alloc(200)]) }
const box = (type: string, ...parts: Buffer[]) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(type, 'latin1'), body]) }
const handle = (data: Buffer) => ({ async read(into: Buffer, offset: number, length: number, position: number) { return { bytesRead: data.copy(into, offset, position, position + length), buffer: into } } }) as never
const pictureIn = (data: Buffer, extension: string) => readTrackPicture(handle(data), data.length, extension)

test('the front cover comes out of an MP3, FLAC or M4A file whole', async () => {
  const front = jpeg(90_000), back = jpeg(500, 9)
  assert.deepEqual(await pictureIn(mp3(words('TIT2', 'Moon'), apic(4, back), apic(3, front)), '.mp3'), { data: front, mime: 'image/jpeg' })
  const picture = Buffer.concat([u32(3), u32(10), Buffer.from('image/jpeg'), u32(0), Buffer.alloc(16), u32(front.length), front])
  const block = (type: number, data: Buffer, last = false) => { const head = u32(data.length); head[0] = type | (last ? 128 : 0); return Buffer.concat([head, data]) }
  assert.deepEqual((await pictureIn(Buffer.concat([Buffer.from('fLaC'), block(0, Buffer.alloc(34)), block(6, picture, true)]), '.flac'))?.data, front)
  const m4a = Buffer.concat([box('ftyp', Buffer.from('M4A ')), box('moov', box('mvhd', Buffer.alloc(20)), box('udta', box('meta', Buffer.alloc(4), box('ilst', box('covr', box('data', u32(13), u32(0), front))))))])
  assert.deepEqual((await pictureIn(m4a, '.m4a'))?.data, front)
})

test('what is not a picture, is cut short or lies about its size gives none', async () => {
  assert.equal(await pictureIn(mp3(words('TIT2', 'Moon')), '.mp3'), undefined)
  assert.equal(await pictureIn(mp3(apic(3, Buffer.from('<svg onload=x>'.repeat(20)))), '.mp3'), undefined)
  const whole = mp3(apic(3, jpeg(5000)))
  assert.equal(await pictureIn(whole.subarray(0, 900), '.mp3'), undefined)
  assert.equal(await pictureIn(Buffer.from('fLaC\x06\xff\xff\xff', 'latin1'), '.flac'), undefined)
  assert.equal(await pictureIn(Buffer.concat([u32(0xffffffff), Buffer.from('moov')]), '.m4a'), undefined)
  assert.equal(await pictureIn(jpeg(500), '.ogg'), undefined)
})

test('a record with a large cover in its tag still names itself, and the cover is not read for that', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-covers-'))
  try {
    const cover = jpeg(300_000), file = join(root, '01.mp3')
    await writeFile(file, mp3(apic(3, cover), words('TIT2', 'Moon'), words('TPE1', 'Robots'), words('TALB', 'Night')))
    const opened = await open(file)
    try {
      const read = await readMp3Metadata(opened, (await opened.stat()).size, 64 * 1024)
      assert.deepEqual(read.metadata, { title: 'Moon', artist: 'Robots', album: 'Night' })
      assert.ok(read.used < 2000, 'read ' + read.used)
    } finally { await opened.close() }
    await writeFile(join(root, '02.mp3'), mp3(words('TIT2', 'Sun'), words('TPE1', 'Robots'), words('TALB', 'Night')))
    const identity = { async identify(bearer: string) { return bearer === '1' ? { id: 1, admin: false } : null }, async authorize() { return false } }
    const catalog = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 9), roots: [
      { id: 'music', label: 'Music', root, enabled: true, allowedUserIds: [1], classification: 'reviewed-general', kinds: ['audio'] }] })
    const [first, second] = (await catalog.browse('1', 'music')).items
    const albums = await catalog.musicGroups('1', 'music', 'album')
    assert.deepEqual(albums.groups.map(({ id: _id, ...group }) => group), [{ name: 'Night · Robots', artist: 'Robots', count: 2, track: first!.id }])
    const picture = await catalog.pictureOf('1', 'music', first!.id)
    const got = await catalog.readRange('1', 'music', picture, 'bytes=0-9')
    assert.deepEqual([got.mime, got.size, got.data.equals(cover.subarray(0, 10))], ['image/jpeg', cover.length, true])
    await assert.rejects(catalog.readRange('2', 'music', picture), /unavailable/i)
    await assert.rejects(catalog.readRange('1', 'music', await catalog.pictureOf('1', 'music', second!.id)), /unavailable/i)
  } finally { await rm(root, { recursive: true, force: true }) }
})
