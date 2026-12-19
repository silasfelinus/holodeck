import { roomIdentifier, SceneError } from './index.ts'

const MAX_TIME = 24 * 60 * 60
const opaque = /^[0-9a-f]{64}$/
const identifier = /^[0-9a-f]{32}$/
const library = /^[a-z][a-z0-9-]{0,63}$/
const fail = (code: SceneError['code'], text: string): never => { throw new SceneError(code, text) }

export type MediaSelection = { libraryId: string; itemId: string }
export type SharedMediaState = {
  type: 'media-state'; roomId: string; sessionId: string; revision: number
  hostPeerId: string; item: MediaSelection; kind: 'audio' | 'video' | 'image'
  playing: boolean; position: number; at: number
}
export type MediaCommand =
  | { type: 'media-clock'; nonce: string }
  | { type: 'media-create'; item: MediaSelection }
  | { type: 'media-join' | 'media-leave' | 'media-sync'; sessionId: string }
  | { type: 'media-control'; sessionId: string; revision: number; action: 'play' | 'pause' | 'stop' }
  | { type: 'media-control'; sessionId: string; revision: number; action: 'seek'; position: number }
  | { type: 'media-control'; sessionId: string; revision: number; action: 'transfer'; peerId: string }
  // Shared slideshow: the host shows another photo from the same library.
  | { type: 'media-control'; sessionId: string; revision: number; action: 'show'; item: MediaSelection }

function exact(value: unknown, fields: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== fields.length || fields.some(k => !Object.hasOwn(value, k)))
    fail('invalid', 'Invalid media envelope')
  return value as Record<string, unknown>
}
function match(value: unknown, pattern: RegExp): string {
  if (typeof value !== 'string' || !pattern.test(value)) return fail('invalid', 'Invalid media identifier')
  return value
}
function integer(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1)
    return fail('invalid', 'Invalid media revision')
  return value
}
function position(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_TIME)
    return fail('invalid', 'Invalid media position')
  return value
}
export function parseMediaSelection(value: unknown): MediaSelection {
  const row = exact(value, ['libraryId', 'itemId'])
  return { libraryId: match(row.libraryId, library), itemId: match(row.itemId, opaque) }
}
export function parseMediaCommand(value: unknown): MediaCommand {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'media-clock') {
    const row = exact(value, ['type', 'nonce'])
    return { type, nonce: match(row.nonce, identifier) }
  }
  if (type === 'media-create') {
    const row = exact(value, ['type', 'item'])
    return { type, item: parseMediaSelection(row.item) }
  }
  if (type === 'media-join' || type === 'media-leave' || type === 'media-sync') {
    const row = exact(value, ['type', 'sessionId'])
    return { type, sessionId: match(row.sessionId, identifier) }
  }
  if (type === 'media-control') {
    const action = (value as { action?: unknown }).action
    const fields = ['type', 'sessionId', 'revision', 'action']
    if (action === 'seek') fields.push('position')
    else if (action === 'transfer') fields.push('peerId')
    else if (action === 'show') fields.push('item')
    else if (action !== 'play' && action !== 'pause' && action !== 'stop') fail('invalid', 'Invalid media action')
    const row = exact(value, fields)
    const base = { type, sessionId: match(row.sessionId, identifier), revision: integer(row.revision) } as const
    if (action === 'seek') return { ...base, action, position: position(row.position) }
    if (action === 'transfer') return { ...base, action, peerId: match(row.peerId, identifier) }
    if (action === 'show') return { ...base, action, item: parseMediaSelection(row.item) }
    if (action === 'play' || action === 'pause' || action === 'stop') return { ...base, action }
  }
  return fail('invalid', 'Unknown media command')
}
export function parseSharedMediaState(value: unknown): SharedMediaState {
  const row = exact(value, ['type', 'roomId', 'sessionId', 'revision', 'hostPeerId',
    'item', 'kind', 'playing', 'position', 'at'])
  if (row.type !== 'media-state' || (row.kind !== 'audio' && row.kind !== 'video' && row.kind !== 'image') ||
      typeof row.playing !== 'boolean') return fail('invalid', 'Invalid media state')
  return { type: 'media-state', roomId: roomIdentifier(row.roomId), sessionId: match(row.sessionId, identifier),
    revision: integer(row.revision), hostPeerId: match(row.hostPeerId, identifier),
    item: parseMediaSelection(row.item), kind: row.kind, playing: row.playing,
    position: position(row.position), at: integer(row.at) }
}
export function mediaPosition(state: Pick<SharedMediaState, 'position' | 'playing' | 'at'>, serverNow: number) {
  return Math.min(MAX_TIME, state.position + (state.playing ? Math.max(0, serverNow - state.at) / 1000 : 0))
}

export type TransferOption = { peerId: string; userId: number }
export type MediaEvent = SharedMediaState |
  { type: 'media-transfer-options'; roomId: string; sessionId: string; revision: number; options: TransferOption[] } |
  { type: 'media-self'; roomId: string; peerId: string; canHost: boolean } |
  { type: 'media-invite' | 'media-ended'; sessionId: string } |
  { type: 'media-clock'; nonce: string; at: number }

export function parseMediaEvent(value: unknown): MediaEvent {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'media-state') return parseSharedMediaState(value)
  if (type === 'media-transfer-options') {
    const row = exact(value, ['type', 'roomId', 'sessionId', 'revision', 'options'])
    if (!Array.isArray(row.options) || row.options.length > 127) return fail('invalid', 'Invalid transfer options')
    const options = row.options.map(value => {
      const option = exact(value, ['peerId', 'userId'])
      return { peerId: match(option.peerId, identifier), userId: integer(option.userId) }
    })
    if (new Set(options.map(option => option.peerId)).size !== options.length)
      return fail('invalid', 'Duplicate transfer option')
    return { type, roomId: roomIdentifier(row.roomId), sessionId: match(row.sessionId, identifier),
      revision: integer(row.revision), options }
  }
  if (type === 'media-self') {
    const row = exact(value, ['type', 'roomId', 'peerId', 'canHost'])
    if (typeof row.canHost !== 'boolean') return fail('invalid', 'Invalid media role')
    return { type, roomId: roomIdentifier(row.roomId), peerId: match(row.peerId, identifier), canHost: row.canHost }
  }
  if (type === 'media-invite' || type === 'media-ended') {
    const row = exact(value, ['type', 'sessionId'])
    return { type, sessionId: match(row.sessionId, identifier) }
  }
  if (type === 'media-clock') {
    const row = exact(value, ['type', 'nonce', 'at'])
    return { type, nonce: match(row.nonce, identifier), at: integer(row.at) }
  }
  return fail('invalid', 'Unknown media event')
}
