import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseVoiceCommand, parseVoiceEvent } from '../packages/scene-protocol/voice.ts'
const id = 'a'.repeat(32), other = 'b'.repeat(32)
const roomId = '13d1ce24-2894-4fb7-a527-858a63c613fc'
test('voice command rejects impersonation, unbounded SDP and non-audio negotiation', () => {
  const signal = { kind: 'offer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  assert.deepEqual(parseVoiceCommand({ type: 'voice-signal', to: id, signal }), { type: 'voice-signal', to: id, signal })
  for (const value of [
    { type: 'voice-join', roomId },
    { type: 'voice-signal', to: id, from: other, signal },
    { type: 'voice-signal', to: id, signal: { ...signal, sdp: signal.sdp + 'm=video 9 UDP/TLS/RTP/SAVPF 96\r\n' } },
    { type: 'voice-signal', to: id, signal: { ...signal, sdp: 'x'.repeat(40000) } },
    { type: 'voice-signal', to: id, signal: { ...signal, sdp: 'v=0\r\nm=audio 9 RTP/AVP 0\r\n' } },
  ]) assert.throws(() => parseVoiceCommand(value))
  const roster = { type: 'voice-roster', roomId, self: id, peers: [other] }
  assert.deepEqual(parseVoiceEvent(roster), roster)
  assert.throws(() => parseVoiceEvent({ ...roster, peers: [id] }))
  assert.throws(() => parseVoiceEvent({ ...roster, peers: [other, other] }))
})
