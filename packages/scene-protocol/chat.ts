// Ephemeral private room messages. No client-supplied author or room routing.
import { roomIdentifier } from './index.ts'

export type ChatSend = { type: 'chat-send'; nonce: string; text: string }
export type ChatMessage = { type: 'chat'; roomId: string; id: string; senderId: number; peerId: string; sentAt: number; text: string }
function exact(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) throw new Error('Invalid chat envelope')
  return value as Record<string, unknown>
}
function id(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{32}$/.test(value)) throw new Error('Invalid chat ID')
  return value
}
function positive(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new Error('Invalid chat number')
  return value
}
export function chatText(value: unknown): string {
  if (typeof value !== 'string' || value.length > 500 || /[\u0000-\u001f\u007f-\u009f]/.test(value) || !value.trim()) throw new Error('Invalid chat text')
  return value.trim()
}
export function parseChatSend(value: unknown): ChatSend {
  const row = exact(value, ['type', 'nonce', 'text'])
  if (row.type !== 'chat-send') throw new Error('Invalid chat command')
  return { type: 'chat-send', nonce: id(row.nonce), text: chatText(row.text) }
}
export function parseChatMessage(value: unknown): ChatMessage {
  const row = exact(value, ['type', 'roomId', 'id', 'senderId', 'peerId', 'sentAt', 'text'])
  if (row.type !== 'chat') throw new Error('Invalid chat message')
  return { type: 'chat', roomId: roomIdentifier(row.roomId), id: id(row.id),
    senderId: positive(row.senderId), peerId: id(row.peerId), sentAt: positive(row.sentAt), text: chatText(row.text) }
}
export function parseChatAck(value: unknown): string {
  const row = exact(value, ['type', 'nonce'])
  if (row.type !== 'chat-ack') throw new Error('Invalid chat receipt')
  return id(row.nonce)
}
