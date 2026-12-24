// The tablet's Messages tab: text conversations and spoken notes. Kind Robots
// owns them: it keeps every message, decides who may read them and who may
// talk with Sabrina, and has the home computer's own models write the replies.
// Holodeck relays one request at a time for an administrator. A recording never
// reaches this protocol: speech is turned into words on the headset first.
import { COMPANION_SLUGS } from './companion-appearance.ts'
import type { CompanionSlug } from './companion-appearance.ts'

export const TEXT_MAX = 1200
export const NOTE_MAX = 6000
export const PEOPLE_SOURCES = ['bot', 'character', 'narrator'] as const
export type PeopleSource = typeof PEOPLE_SOURCES[number]
export type MessagePartner = { kind: 'BOT' | 'CHARACTER'; id: number; name: string; label: string; picture: string | null; companion: CompanionSlug | null }
/** What the one being written to is doing about the last message. */
export type MessageActivity = 'idle' | 'delivered' | 'busy' | 'seen' | 'typing'
export type MessageThread = {
  id: number; title: string; note: boolean; partner: MessagePartner; unread: number; at: number
  last: { mine: boolean; text: string } | null; activity: MessageActivity
}
/** `picture`: a screenshot went with it, which `picture` asks for. */
export type MessageLine = { id: number; at: number; from: 'me' | 'them' | 'aside'; name: string | null; text: string; failed: boolean; picture: boolean }
export type OpenThread = {
  id: number; title: string; note: boolean; partner: MessagePartner; activity: MessageActivity
  /** The model picked to answer here; null is the usual one. */
  responder: string | null
  /** What is written of the reply so far. */
  writing: string
  lines: MessageLine[]
}
/** `pictures`: it can answer about a screenshot too. */
export type Responder = { model: string; label: string; ready: boolean; pictures: boolean }
/** A screenshot sent along: a small JPEG as base64, and whether mature content was on when it was taken. */
export type SentPicture = { jpeg: string; isMature: boolean }
export const PICTURE_MAX_BYTES = 600_000
export type PeoplePage = { people: MessagePartner[]; page: number; more: boolean }

export type MessagesCommand =
  | { action: 'status' } | { action: 'list' } | { action: 'responders' }
  | { action: 'open' | 'retry'; threadId: number }
  | { action: 'send'; threadId: number; text: string; requestId: string; picture?: SentPicture }
  | { action: 'note'; companion: CompanionSlug; text: string; requestId: string; picture?: SentPicture }
  | { action: 'picture'; threadId: number; messageId: number }
  | { action: 'respond'; threadId: number; model: string | null }
  | { action: 'people'; source: PeopleSource; query: string; page: number }
  | { action: 'start'; kind: 'BOT' | 'CHARACTER'; id: number }
export type MessagesReplies = {
  status: { admin: true }; list: MessageThread[]; responders: Responder[]; open: OpenThread
  retry: { threadId: number }; send: { threadId: number }; respond: { threadId: number }
  note: { threadId: number }; start: { threadId: number }; people: PeoplePage
  picture: { jpeg: string }
}
export type MessagesAction = keyof MessagesReplies

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const MODEL = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,190}$/
/** Kind Robots' own pictures only, as it names them. */
const PICTURE = /^\/(?:api\/art\/images\/\d{1,9}\/file|(?:[A-Za-z0-9_-]+\/){1,6}[A-Za-z0-9_.-]+\.(?:webp|png|jpe?g))$/
const UNSEEN = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu

const no = (): never => { throw new Error('Invalid messages') }
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : no()
function exact(value: unknown, keys: string[]) {
  const row = record(value)
  return Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key)) ? row : no()
}
const count = (value: unknown, least = 1): number => typeof value === 'number' && Number.isSafeInteger(value) && value >= least ? value : no()
const list = (value: unknown, most: number): unknown[] => Array.isArray(value) ? value.slice(0, most) : no()
const one = <T extends string>(value: unknown, of: readonly T[]): T => (of as readonly unknown[]).includes(value) ? value as T : no()
/** Words to show: nothing invisible or reordering in them, and never longer than there is a use for. */
export const shownWords = (value: unknown, most: number) => typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(UNSEEN, ' ').trim().slice(0, most) : ''
export const pictureOf = (value: unknown) => typeof value === 'string' && value.length < 300 && !value.includes('..') && PICTURE.test(value.split('?')[0]!) ? value.split('?')[0]! : null

/** What somebody writes or says: tidied, and refused when empty or too long. */
export function writtenWords(value: unknown, most: number): string {
  const text = shownWords(value, most + 1)
  return text && text.length <= most ? text : no()
}
const JPEG = /^\/9j\/[A-Za-z0-9+/]+={0,2}$/
const jpegOf = (value: unknown, most: number) => typeof value === 'string' && value.length % 4 === 0 && value.length <= Math.ceil(most / 3) * 4 && JPEG.test(value) ? value : no()
/** The keys of a request that a screenshot may go along with. */
const withPicture = (row: Record<string, unknown>, keys: string[]) => { exact(row, Object.hasOwn(row, 'picture') ? [...keys, 'picture'] : keys); return pictureSent(row.picture) }
function pictureSent(value: unknown): { picture?: SentPicture } {
  if (value === undefined) return {}
  const row = exact(value, ['jpeg', 'isMature'])
  return { picture: { jpeg: jpegOf(row.jpeg, PICTURE_MAX_BYTES), isMature: typeof row.isMature === 'boolean' ? row.isMature : no() } }
}
const request = (value: unknown) => typeof value === 'string' && UUID.test(value) ? value : no()

export function parseMessagesCommand(value: unknown): MessagesCommand {
  const row = record(value)
  switch (row.action) {
    case 'status': case 'list': case 'responders':
      exact(row, ['action']); return { action: row.action }
    case 'open': case 'retry':
      exact(row, ['action', 'threadId']); return { action: row.action, threadId: count(row.threadId) }
    case 'send': {
      const along = withPicture(row, ['action', 'threadId', 'text', 'requestId'])
      return { action: 'send', threadId: count(row.threadId), text: writtenWords(row.text, TEXT_MAX), requestId: request(row.requestId), ...along }
    }
    case 'note': {
      const along = withPicture(row, ['action', 'companion', 'text', 'requestId'])
      return { action: 'note', companion: one(row.companion, COMPANION_SLUGS), text: writtenWords(row.text, NOTE_MAX), requestId: request(row.requestId), ...along }
    }
    case 'picture':
      exact(row, ['action', 'threadId', 'messageId']); return { action: 'picture', threadId: count(row.threadId), messageId: count(row.messageId) }
    case 'respond':
      exact(row, ['action', 'threadId', 'model'])
      return { action: 'respond', threadId: count(row.threadId), model: row.model === null ? null : typeof row.model === 'string' && MODEL.test(row.model) ? row.model : no() }
    case 'people': {
      exact(row, ['action', 'source', 'query', 'page'])
      const page = count(row.page)
      return { action: 'people', source: one(row.source, PEOPLE_SOURCES), query: shownWords(row.query, 80).replace(/\n/g, ' '), page: page < 10_000 ? page : no() }
    }
    case 'start':
      exact(row, ['action', 'kind', 'id']); return { action: 'start', kind: one(row.kind, ['BOT', 'CHARACTER']), id: count(row.id) }
  }
  return no()
}

// ----- Kind Robots' answers, read into the little that a tablet shows -----
const ACTIVITIES = ['idle', 'delivered', 'busy', 'seen', 'typing'] as const
const time = (value: unknown) => { const at = typeof value === 'string' ? Date.parse(value) : NaN; return Number.isFinite(at) ? at : 0 }
function partnerFrom(value: unknown): MessagePartner {
  const row = record(value)
  return { kind: one(row.kind, ['BOT', 'CHARACTER']), id: count(row.id), name: shownWords(row.name, 80).replace(/\n/g, ' ') || 'Somebody', label: shownWords(row.label, 80).replace(/\n/g, ' '),
    picture: pictureOf(row.imagePath), companion: row.companion === undefined || row.companion === null ? null : one(row.companion, COMPANION_SLUGS) }
}
const activityFrom = (value: unknown): MessageActivity => (ACTIVITIES as readonly unknown[]).includes(value) ? value as MessageActivity : 'idle'
const NOTE = 'VOICE_NOTE'

export function threadsFrom(value: unknown): MessageThread[] {
  return list(record(value).threads, 100).map(item => {
    const row = record(item), last = row.lastMessage ? record(row.lastMessage) : null
    return { id: count(row.id), title: shownWords(row.title, 200).replace(/\n/g, ' '), note: row.origin === NOTE, partner: partnerFrom(row.partner), unread: count(row.unreadCount, 0),
      at: time(row.lastMessageAt) || time(row.createdAt), last: last ? { mine: last.sender === 'USER', text: shownWords(last.content, 160).replace(/\n+/g, ' ') } : null, activity: activityFrom(row.activity) }
  })
}
export function openThreadFrom(value: unknown): OpenThread {
  const row = record(value), thread = record(row.thread), guest = row.guest ? record(row.guest) : null
  return { id: count(thread.id), title: shownWords(thread.title, 200).replace(/\n/g, ' '), note: thread.origin === NOTE, partner: partnerFrom(row.partner), activity: activityFrom(row.activity),
    responder: typeof thread.responder === 'string' && MODEL.test(thread.responder) ? thread.responder : null, writing: shownWords(row.previewText, TEXT_MAX),
    lines: list(row.messages, 120).map(item => {
      const line = record(item)
      return { id: count(line.id), at: time(line.createdAt), from: line.sender === 'USER' ? 'me' as const : line.sender === 'PARTNER' ? 'them' as const : 'aside' as const,
        name: guest && line.speaker === guest.key ? shownWords(guest.name, 60) || null : null, text: shownWords(line.content, NOTE_MAX), failed: line.status === 'FAILED', picture: !!line.picture }
    }).filter(line => line.text) }
}
export function respondersFrom(value: unknown): Responder[] {
  return list(record(value).responders, 40).map(item => {
    const row = record(item)
    return typeof row.model === 'string' && MODEL.test(row.model) ? { model: row.model, label: shownWords(row.label, 60).replace(/\n/g, ' ') || row.model, ready: row.ready === true, pictures: row.pictures === true } : no()
  })
}
/** Kind Robots keeps it a little larger than it came, never more than this. */
export const pictureFrom = (value: unknown) => ({ jpeg: jpegOf(record(value).jpeg, 1_500_000) })
const SOURCE_ROWS = { bot: 'bots', character: 'characters', narrator: 'narrators' } as const
export function peopleFrom(value: unknown, source: PeopleSource): PeoplePage {
  const row = record(value)
  return { people: list(row[SOURCE_ROWS[source]], 40).map(partnerFrom), page: count(row.page), more: row.hasNext === true }
}

// ----- what the room service sends on, checked again where it is used -----
function parsePartner(value: unknown): MessagePartner {
  const row = exact(value, ['kind', 'id', 'name', 'label', 'picture', 'companion'])
  if (typeof row.name !== 'string' || typeof row.label !== 'string' || (row.picture !== null && pictureOf(row.picture) !== row.picture)) return no()
  return { kind: one(row.kind, ['BOT', 'CHARACTER']), id: count(row.id), name: row.name, label: row.label, picture: row.picture as string | null, companion: row.companion === null ? null : one(row.companion, COMPANION_SLUGS) }
}
const words = (value: unknown) => typeof value === 'string' ? value : no()
const flag = (value: unknown) => typeof value === 'boolean' ? value : no()
export function parseMessagesReply<A extends MessagesAction>(action: A, value: unknown): MessagesReplies[A] {
  const parsed = (): MessagesReplies[MessagesAction] => {
    if (action === 'status') return exact(value, ['admin']).admin === true ? { admin: true } : no()
    if (action === 'list') return list(value, 100).map(item => {
      const row = exact(item, ['id', 'title', 'note', 'partner', 'unread', 'at', 'last', 'activity']), last = row.last === null ? null : exact(row.last, ['mine', 'text'])
      return { id: count(row.id), title: words(row.title), note: flag(row.note), partner: parsePartner(row.partner), unread: count(row.unread, 0), at: count(row.at, 0),
        last: last && { mine: flag(last.mine), text: words(last.text) }, activity: one(row.activity, ACTIVITIES) }
    })
    if (action === 'responders') return list(value, 40).map(item => {
      const row = exact(item, ['model', 'label', 'ready', 'pictures'])
      return { model: words(row.model), label: words(row.label), ready: flag(row.ready), pictures: flag(row.pictures) }
    })
    if (action === 'people') {
      const row = exact(value, ['people', 'page', 'more'])
      return { people: list(row.people, 40).map(parsePartner), page: count(row.page), more: flag(row.more) }
    }
    if (action === 'open') {
      const row = exact(value, ['id', 'title', 'note', 'partner', 'activity', 'responder', 'writing', 'lines'])
      return { id: count(row.id), title: words(row.title), note: flag(row.note), partner: parsePartner(row.partner), activity: one(row.activity, ACTIVITIES),
        responder: row.responder === null ? null : words(row.responder), writing: words(row.writing), lines: list(row.lines, 120).map(item => {
          const line = exact(item, ['id', 'at', 'from', 'name', 'text', 'failed', 'picture'])
          return { id: count(line.id), at: count(line.at, 0), from: one(line.from, ['me', 'them', 'aside']), name: line.name === null ? null : words(line.name), text: words(line.text), failed: flag(line.failed), picture: flag(line.picture) }
        }) }
    }
    if (action === 'picture') return pictureFrom(exact(value, ['jpeg']))
    return { threadId: count(exact(value, ['threadId']).threadId) }
  }
  return parsed() as MessagesReplies[A]
}
