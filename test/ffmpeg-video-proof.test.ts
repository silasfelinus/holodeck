// Original synthetic media only; verify the actual configured FFmpeg binary.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { localVideoConverter, MAX_VIDEO_FALLBACK_SOURCE } from '../apps/room-service/video-fallback.ts'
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
