// Real, isolated binary verification. No personal library or production host.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { localAudioConverter, MAX_FALLBACK_SOURCE } from '../apps/room-service/audio-fallback.ts'

const binary = process.env.HOLODECK_TEST_FFMPEG
function wave() {
  const samples = 8000
  const result = Buffer.alloc(44 + samples * 2)
  result.write('RIFF', 0); result.writeUInt32LE(result.length - 8, 4)
  result.write('WAVEfmt ', 8); result.writeUInt32LE(16, 16)
  result.writeUInt16LE(1, 20); result.writeUInt16LE(1, 22)
  result.writeUInt32LE(8000, 24); result.writeUInt32LE(16000, 28)
  result.writeUInt16LE(2, 32); result.writeUInt16LE(16, 34)
  result.write('data', 36); result.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i++) result.writeInt16LE(Math.round(6000 * Math.sin(2 * Math.PI * 440 * i / 8000)), 44 + i * 2)
  return result
}
function transcode(input: Buffer, args: string[]) {
  const result = spawnSync(binary!, ['-nostdin', '-hide_banner', '-loglevel', 'error',
    '-protocol_whitelist', 'pipe', ...args], {
    input, timeout: 12000, maxBuffer: 2 * 1024 * 1024, shell: false,
  })
  assert.ifError(result.error)
  assert.equal(result.status, 0, result.stderr.toString())
  assert.ok(result.stdout.length > 0)
  return result.stdout
}
test('configured fallback binary actually converts synthetic audio to decodable MP3', { skip: !binary, timeout: 90000 }, async () => {
  const convert = localAudioConverter(binary!)
  const pcm = wave()
  const fixtures: [string, Buffer][] = [['audio/wav', pcm]]
  for (const [mime, args] of [
    ['audio/flac', ['-c:a', 'flac', '-f', 'flac']],
    ['audio/ogg', ['-c:a', 'libvorbis', '-f', 'ogg']],
    ['audio/ogg', ['-c:a', 'libopus', '-f', 'ogg']],
    ['audio/aac', ['-c:a', 'aac', '-f', 'adts']],
    ['audio/mp4', ['-c:a', 'aac', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4']],
  ] as [string, string[]][]) {
    fixtures.push([mime, transcode(pcm, ['-f', 'wav', '-i', 'pipe:0', ...args, 'pipe:1'])])
  }
  for (const [mime, input] of fixtures) {
    const output = await convert(input, mime, AbortSignal.timeout(12000))
    const decoded = transcode(output, ['-f', 'mp3', '-i', 'pipe:0', '-ac', '1', '-ar', '8000', '-f', 's16le', 'pipe:1'])
    assert.ok(decoded.length >= 14000 && decoded.length <= 20000, mime + ' decoded duration')
    let peak = 0
    for (let i = 0; i + 1 < decoded.length; i += 2) peak = Math.max(peak, Math.abs(decoded.readInt16LE(i)))
    assert.ok(peak > 1000, mime + ' audible synthetic waveform')
  }
})
test('real converter fails closed on malformed input, unsupported type and cancelled requests', { skip: !binary, timeout: 30000 }, async () => {
  const convert = localAudioConverter(binary!)
  await assert.rejects(convert(Buffer.from('not a wave'), 'audio/wav', AbortSignal.timeout(12000)))
  await assert.rejects(convert(wave(), 'video/mp4', AbortSignal.timeout(12000)))
  const controller = new AbortController(); controller.abort()
  await assert.rejects(convert(wave(), 'audio/wav', controller.signal))
  await assert.rejects(convert(Buffer.alloc(MAX_FALLBACK_SOURCE + 1), 'audio/wav', AbortSignal.timeout(12000)))
})
test('converter cannot resolve arbitrary relative executable paths', () => {
  assert.throws(() => localAudioConverter('ffmpeg'))
})
