// Original synthetic media only; verify the actual configured FFmpeg binary.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { localVideoConverter, MAX_VIDEO_FALLBACK_SOURCE } from '../apps/room-service/video-fallback.ts'
import { localStreamConverter } from '../apps/room-service/video-stream.ts'
import { MAX_MEDIA_CHUNK } from '../packages/media-catalog/delivery.ts'
const binary = process.env.HOLODECK_TEST_FFMPEG
function ffmpeg(args: string[], input?: Buffer) {
  const result = spawnSync(binary!, ['-nostdin', '-hide_banner', '-loglevel', 'error',
    ...args], { input, timeout: 20000, maxBuffer: 4 * 1024 * 1024, shell: false })
  assert.ifError(result.error)
  assert.equal(result.status, 0, result.stderr.toString())
  assert.ok(result.stdout.length)
  return result.stdout
}
function fixture(seconds: number, format: 'webm' | 'matroska' | 'mp4', audio = false) {
  const args = ['-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=12']
  if (audio) args.push('-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100')
  args.push('-t', String(seconds), '-threads', '1')
  if (format === 'mp4') args.push('-c:v','libx264','-movflags','frag_keyframe+empty_moov')
  else args.push('-c:v','libvpx','-b:v','100k')
  if (audio) args.push('-c:a', format === 'mp4' ? 'aac' : 'libopus')
  else args.push('-an')
  return ffmpeg([...args,'-f',format,'pipe:1'])
}
test('configured converter produces decodable H264 MP4 with optional AAC audio', { skip: !binary, timeout: 90000 }, async () => {
  const convert=localVideoConverter(binary!)
  for (const [format,mime] of [['webm','video/webm'],['matroska','video/x-matroska'],['mp4','video/mp4']] as const) {
    const output=await convert(fixture(2,format,true),mime,AbortSignal.timeout(20000))
    assert.equal(output.toString('ascii',4,8),'ftyp')
    assert.ok(output.includes(Buffer.from('avc1')))
    assert.ok(output.includes(Buffer.from('mp4a')))
    const frames=ffmpeg(['-f','mov','-i','pipe:0','-map','0:v:0','-vf','scale=16:8','-pix_fmt','gray','-f','rawvideo','pipe:1'],output)
    assert.ok(frames.length>=40*16*8 && frames.length<=54*16*8,
      `${format}: expected 40-54 decoded frames; got ${frames.length / (16 * 8)}`)
    const audio=ffmpeg(['-f','mov','-i','pipe:0','-map','0:a:0','-ac','1','-ar','8000','-f','s16le','pipe:1'],output)
    assert.ok(audio.length>=28000)
    let peak=0
    for(let i=0;i+1<audio.length;i+=2)peak=Math.max(peak,Math.abs(audio.readInt16LE(i)))
    assert.ok(peak>500)
  }
  const silent=await convert(fixture(1,'webm'), 'video/webm', AbortSignal.timeout(20000))
  assert.ok(silent.includes(Buffer.from('avc1')))
})
test('rejects malformed, unsupported, cancelled, oversize and too-long inputs', { skip: !binary, timeout: 90000 }, async () => {
  const convert=localVideoConverter(binary!)
  const source=fixture(1,'webm')
  await assert.rejects(convert(Buffer.from('invalid'),'video/webm',AbortSignal.timeout(20000)))
  await assert.rejects(convert(source,'audio/ogg',AbortSignal.timeout(20000)))
  const controller=new AbortController();controller.abort()
  await assert.rejects(convert(source,'video/webm',controller.signal))
  await assert.rejects(convert(Buffer.alloc(MAX_VIDEO_FALLBACK_SOURCE+1),'video/webm',AbortSignal.timeout(20000)))
  await assert.rejects(convert(fixture(32,'webm'),'video/webm',AbortSignal.timeout(20000)))
})
test('requires an absolute operator-controlled binary',()=>assert.throws(()=>localVideoConverter('ffmpeg')))

test('real FFmpeg converts and copies synthetic MKV films from any start time', { skip: !binary, timeout: 120000 }, async () => {
  // VP8 + Vorbis in MKV must be re-encoded; H.264 in MKV is copied, with audio converted.
  const vp8 = ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000',
    '-t', '12', '-c:v', 'libvpx', '-b:v', '300k', '-c:a', 'libvorbis', '-f', 'matroska', 'pipe:1'])
  const h264 = ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=550:sample_rate=48000',
    '-t', '12', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '24', '-c:a', 'libopus', '-f', 'matroska', 'pipe:1'])
  const converter = localStreamConverter(binary!)
  for (const [source, copied] of [[vp8, false], [h264, true]] as const) {
    let reads = 0
    const read = async (start: number, end: number) => { reads++; assert.ok(end - start + 1 <= MAX_MEDIA_CHUNK); return source.subarray(start, end + 1) }
    const probe = await converter.probe(source.length, read, AbortSignal.timeout(30000))
    assert.ok(Math.abs(probe.duration - 12) < 0.5, 'duration ' + probe.duration)
    assert.equal(probe.copyVideo, copied)
    const output = await converter.stream(source.length, read, 6, probe, AbortSignal.timeout(60000))
    const chunks: Buffer[] = []
    for await (const chunk of output) chunks.push(chunk as Buffer)
    const mp4 = Buffer.concat(chunks)
    assert.equal(mp4.toString('ascii', 4, 8), 'ftyp')
    assert.ok(mp4.includes(Buffer.from('avc1')) && mp4.includes(Buffer.from('mp4a')))
    assert.ok(reads > 0)
    // About six seconds remain after starting at 6 s.
    const frames = ffmpeg(['-f', 'mov', '-i', 'pipe:0', '-map', '0:v:0', '-vf', 'scale=16:8', '-pix_fmt', 'gray', '-f', 'rawvideo', 'pipe:1'], mp4)
    const count = frames.length / (16 * 8)
    assert.ok(count >= 120 && count <= 170, 'frames after seek: ' + count)
    const audio = ffmpeg(['-f', 'mov', '-i', 'pipe:0', '-map', '0:a:0', '-ac', '1', '-ar', '8000', '-f', 's16le', 'pipe:1'], mp4)
    assert.ok(audio.length >= 2 * 8000 * 5)
  }
  // Browsers without H.264 (open-source Chromium) get VP8/Opus WebM.
  {
    const read = async (start: number, end: number) => vp8.subarray(start, end + 1)
    const probe = await converter.probe(vp8.length, read, AbortSignal.timeout(30000))
    assert.equal(probe.vpx, true)
    const mpeg4 = ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
      '-t', '12', '-c:v', 'mpeg4', '-q:v', '8', '-c:a', 'mp2', '-f', 'matroska', 'pipe:1'])
    const readMpeg4 = async (start: number, end: number) => mpeg4.subarray(start, end + 1)
    const legacy = await converter.probe(mpeg4.length, readMpeg4, AbortSignal.timeout(30000))
    assert.deepEqual([legacy.copyVideo, legacy.vpx], [false, false])
    const output = await converter.stream(mpeg4.length, readMpeg4, 6, legacy, AbortSignal.timeout(60000), 'webm')
    const chunks: Buffer[] = []
    for await (const chunk of output) chunks.push(chunk as Buffer)
    const webm = Buffer.concat(chunks)
    assert.equal(webm.subarray(0, 4).toString('hex'), '1a45dfa3')
    assert.ok(webm.includes(Buffer.from('V_VP8')) && webm.includes(Buffer.from('A_OPUS')))
    const frames = ffmpeg(['-f', 'webm', '-i', 'pipe:0', '-map', '0:v:0', '-vf', 'scale=16:8', '-pix_fmt', 'gray', '-f', 'rawvideo', 'pipe:1'], webm)
    const count = frames.length / (16 * 8)
    assert.ok(count >= 120 && count <= 170, 'webm frames after seek: ' + count)
  }
  // Starting past the end or with a corrupt source fails closed.
  await assert.rejects(converter.stream(vp8.length, async (s, e) => vp8.subarray(s, e + 1), 99, { duration: 12, copyVideo: false }, AbortSignal.timeout(5000)))
  const junk = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.from('....matroska....'), Buffer.alloc(4096, 3)])
  await assert.rejects(converter.probe(junk.length, async (s, e) => junk.subarray(s, e + 1), AbortSignal.timeout(30000)))
})
