// Ephemeral LAN voice signaling; no media bytes, arbitrary routing or retention.
import { roomIdentifier } from './index.ts'
export const MAX_VOICE_PEERS = 6
const peerPattern = /^[0-9a-f]{32}$/
export type VoiceSignal = { kind: 'offer' | 'answer'; sdp: string }
export type VoiceCommand = { type: 'voice-join' } | { type: 'voice-leave' } |
  { type: 'voice-signal'; to: string; signal: VoiceSignal }
export type VoiceEvent =
  | { type: 'voice-roster'; roomId: string; self: string; peers: string[] }
  | { type: 'voice-signal'; roomId: string; from: string; signal: VoiceSignal }
  | { type: 'voice-left'; roomId: string; peerId: string }
function exact(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k)))
    throw new Error('Invalid voice envelope')
  return value as Record<string, unknown>
}
function peer(value: unknown): string {
  if (typeof value !== 'string' || !peerPattern.test(value)) throw new Error('Invalid voice peer')
  return value
}
function signal(value: unknown): VoiceSignal {
  const row = exact(value, ['kind', 'sdp'])
  if ((row.kind !== 'offer' && row.kind !== 'answer') || typeof row.sdp !== 'string' ||
      row.sdp.length > 32 * 1024 || !row.sdp.startsWith('v=0') || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(row.sdp))
    throw new Error('Invalid voice signal')
  const media = row.sdp.split(/\r?\n/).filter(line => line.startsWith('m='))
  if (media.length !== 1 || !/^m=audio [1-9]\d{0,4} UDP\/TLS\/RTP\/SAVPF (?:\d+ ?)+$/.test(media[0]!))
    throw new Error('Only a single encrypted audio section is allowed')
  return { kind: row.kind, sdp: row.sdp }
}
export function parseVoiceCommand(value: unknown): VoiceCommand {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'voice-join' || type === 'voice-leave') { exact(value, ['type']); return { type } }
  if (type === 'voice-signal') {
    const row = exact(value, ['type', 'to', 'signal'])
    return { type, to: peer(row.to), signal: signal(row.signal) }
  }
  throw new Error('Unknown voice command')
}
export function parseVoiceEvent(value: unknown): VoiceEvent {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'voice-roster') {
    const row = exact(value, ['type', 'roomId', 'self', 'peers'])
    const self = peer(row.self)
    if (!Array.isArray(row.peers) || row.peers.length >= MAX_VOICE_PEERS) throw new Error('Invalid voice roster')
    const peers = row.peers.map(peer)
    if (peers.includes(self) || new Set(peers).size !== peers.length) throw new Error('Invalid voice roster')
    return { type, roomId: roomIdentifier(row.roomId), self, peers }
  }
  if (type === 'voice-signal') {
    const row = exact(value, ['type', 'roomId', 'from', 'signal'])
    return { type, roomId: roomIdentifier(row.roomId), from: peer(row.from), signal: signal(row.signal) }
  }
  if (type === 'voice-left') {
    const row = exact(value, ['type', 'roomId', 'peerId'])
    return { type, roomId: roomIdentifier(row.roomId), peerId: peer(row.peerId) }
  }
  throw new Error('Unknown voice event')
}
