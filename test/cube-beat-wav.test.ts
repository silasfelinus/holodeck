import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyzeBeatWav, decodeBeatWav } from '../packages/cube-world/beatWav.ts'

function wav(seconds = 8, channels = 1, rate = 8000) {
  const frames = rate * seconds, dataLength = frames * channels * 2
  const b = Buffer.alloc(44 + dataLength)
  b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(channels, 22)
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * channels * 2, 28)
  b.writeUInt16LE(channels * 2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(dataLength, 40)
  for (let ms = 250; ms < seconds * 1000; ms += 500) {
    const start = Math.round(ms * rate / 1000)
    for (let i = start; i < Math.min(start + rate / 100, frames); i++) {
      for (let c = 0; c < channels; c++) b.writeInt16LE(i % 2 ? 24000 : -24000, 44 + (i * channels + c) * 2)
    }
  }
  return b
}
test('original mono and stereo WAV fixtures generate the same 120 BPM analysis', () => {
  const mono = analyzeBeatWav(wav())
  const stereo = analyzeBeatWav(wav(8, 2))
  assert.deepEqual(mono, stereo)
  assert.equal(mono.bpm, 120)
  assert.equal(mono.offsetMs, 250)
  const decoded = decodeBeatWav(wav(1, 2))
  assert.equal(decoded.samples.length, 8000)
  assert.equal(decoded.sampleRate, 8000)
  assert.equal(decoded.samples[2000], -24000 / 32768)
})
test('respects a subarray byte offset and padded metadata chunks', () => {
  const raw = wav(2)
  const junk = Buffer.from([74, 85, 78, 75, 1, 0, 0, 0, 12, 0])
  const padded = Buffer.concat([raw.subarray(0, 12), junk, raw.subarray(12)])
  padded.writeUInt32LE(padded.length - 8, 4)
  const framed = Buffer.concat([Buffer.alloc(9), padded, Buffer.alloc(3)])
  assert.deepEqual(decodeBeatWav(framed.subarray(9, -3)), decodeBeatWav(raw))
})
test('rejects malformed lengths, non-PCM, invalid channels, rates and durations', () => {
  const invalid = (b: Uint8Array) => assert.throws(() => decodeBeatWav(b), /invalid beat WAV/)
  invalid(wav().subarray(0, -1))
  const wrongFormat = wav(); wrongFormat.writeUInt16LE(3, 20); invalid(wrongFormat)
  const wrongChannels = wav(); wrongChannels.writeUInt16LE(3, 22); invalid(wrongChannels)
  const wrongAlign = wav(); wrongAlign.writeUInt16LE(4, 32); invalid(wrongAlign)
  const wrongRate = wav(); wrongRate.writeUInt32LE(96000, 24); invalid(wrongRate)
  const wrongSize = wav(); wrongSize.writeUInt32LE(0xffffffff, 40); invalid(wrongSize)
  invalid(wav(0.5))
  invalid(wav(181))
})
