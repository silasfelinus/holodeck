// Talking with the sisters from inside the Holodeck. Kind Robots owns the
// chat: it decides who may talk (family and admin accounts), who may talk
// with Sabrina (mature-allowed accounts), which local model answers, and it
// keeps the receipts. Holodeck only relays one turn at a time and reads the
// reply back. No audio ever reaches this protocol: speech is turned into
// words on the headset first.
import type { CompanionSlug } from './companion-appearance.ts'

export type CompanionChatMode = 'standard' | 'mature'
export type CompanionChatStatus = { standard: boolean; mature: boolean }
export type CompanionAsk = { mode: CompanionChatMode; message: string; requestId: string }
export type CompanionTurnState = 'waiting' | 'thinking' | 'done' | 'failed'
export type CompanionTurn = { jobId: number; state: CompanionTurnState; reply: string }
export type CompanionChatCommand =
  | { action: 'status' }
  | { action: 'ask'; ask: CompanionAsk }
  | { action: 'reply'; jobId: number }

export const COMPANION_CHAT_MAX_MESSAGE = 600
export const COMPANION_CHAT_MAX_REPLY = 2000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export function companionMode(slug: CompanionSlug): CompanionChatMode {
  return slug === 'sabrina' ? 'mature' : 'standard'
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid companion chat')
  return value as Record<string, unknown>
}
function exact(value: unknown, keys: string[]): Record<string, unknown> {
  const row = record(value)
  if (Object.keys(row).length !== keys.length || keys.some(key => !Object.hasOwn(row, key))) throw new Error('Invalid companion chat')
  return row
}
function jobId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new Error('Invalid companion chat receipt')
  return value
}

export function companionMessage(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Invalid companion message')
  const text = value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim()
  if (!text || text.length > COMPANION_CHAT_MAX_MESSAGE) throw new Error('Invalid companion message')
  return text
}

export function parseCompanionAsk(value: unknown): CompanionAsk {
  const row = exact(value, ['mode', 'message', 'requestId'])
  if (row.mode !== 'standard' && row.mode !== 'mature') throw new Error('Invalid companion mode')
  if (typeof row.requestId !== 'string' || !UUID.test(row.requestId)) throw new Error('Invalid companion request')
  return { mode: row.mode, message: companionMessage(row.message), requestId: row.requestId }
}

export function parseCompanionChatCommand(value: unknown): CompanionChatCommand {
  const row = record(value)
  if (row.action === 'status') { exact(row, ['action']); return { action: 'status' } }
  if (row.action === 'ask') return { action: 'ask', ask: parseCompanionAsk(exact(row, ['action', 'ask']).ask) }
  if (row.action === 'reply') return { action: 'reply', jobId: jobId(exact(row, ['action', 'jobId']).jobId) }
  throw new Error('Unknown companion chat action')
}

export function parseCompanionChatStatus(value: unknown): CompanionChatStatus {
  const row = exact(value, ['standard', 'mature'])
  if (typeof row.standard !== 'boolean' || typeof row.mature !== 'boolean') throw new Error('Invalid companion status')
  return { standard: row.standard, mature: row.mature }
}

// Removes a model's private reasoning block and stage directions in
// brackets, keeping only what she says.
export function spokenReply(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value
    .replace(/<think>[\s\S]*?<\/think>/gi, ' ')
    .replace(/<\/?think>/gi, ' ')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, COMPANION_CHAT_MAX_REPLY)
}

export function parseCompanionTurn(value: unknown): CompanionTurn {
  const row = exact(value, ['jobId', 'state', 'reply'])
  if (!['waiting', 'thinking', 'done', 'failed'].includes(row.state as string)) throw new Error('Invalid companion turn')
  if (typeof row.reply !== 'string' || row.reply.length > COMPANION_CHAT_MAX_REPLY) throw new Error('Invalid companion reply')
  const state = row.state as CompanionTurnState
  if (state === 'done' && !row.reply.trim()) throw new Error('Invalid companion reply')
  return { jobId: jobId(row.jobId), state, reply: state === 'done' ? row.reply : '' }
}

// Kind Robots' text job, read as one of the four turn states.
export function companionTurnFromJob(value: unknown): CompanionTurn {
  const job = record(value)
  const id = jobId(job.id)
  if (job.status === 'PENDING') return { jobId: id, state: 'waiting', reply: '' }
  if (job.status === 'CLAIMED') return { jobId: id, state: 'thinking', reply: '' }
  if (job.status === 'DONE') {
    const result = job.result && typeof job.result === 'object' ? job.result as Record<string, unknown> : null
    const reply = spokenReply(result?.text)
    return reply ? { jobId: id, state: 'done', reply } : { jobId: id, state: 'failed', reply: '' }
  }
  return { jobId: id, state: 'failed', reply: '' }
}
