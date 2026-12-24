// Friends who come by a link, without an account (docs/invites.md): the code they
// come with, what they are called, and who is in a room. Pure, and used by the page
// and the room service alike.
import { roomIdentifier } from './index.ts'

/** Accounts at Kind Robots count up from 1; guests are numbered from here, so that nobody's number means two people. */
export const GUEST_FLOOR = 2 ** 52
export const isGuest = (account: number) => account >= GUEST_FLOOR
/** Guests in one room at once. */
export const MOST_GUESTS = 8

/** Nothing in it is mistaken for something else, said aloud or written down: no I, L, O, 0 or 1. */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 8
/** A code however somebody typed it, or null when it cannot be one. */
export function inviteCode(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 40) return null
  const code = value.toUpperCase().replace(/[\s-]/g, '')
  return code.length === CODE_LENGTH && [...code].every(c => CODE_LETTERS.includes(c)) ? code : null
}
/** As people read it: ABCD-EFGH. */
export const shownCode = (code: string) => code.slice(0, 4) + '-' + code.slice(4)

const MATCH = /^[a-z0-9]{8}$/
/** The code is in the fragment, which a browser sends to nobody. `match` is a WizBattle match to go straight to. */
export const inviteLink = (origin: string, code: string, match?: string | null) => origin + '/' + (match ? '?match=' + match : '') + '#invite=' + shownCode(code)
export type Invitation = { code: string; match: string | null }
export function readInvite(hash: string, search = ''): Invitation | null {
  const code = inviteCode(new URLSearchParams(hash.replace(/^#/, '')).get('invite')), match = new URLSearchParams(search).get('match')
  return code ? { code, match: match && MATCH.test(match) ? match : null } : null
}

/** What a guest is called, or null when that is no name. */
export function guestName(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 200 || /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/u.test(value)) return null
  const name = value.trim().replace(/\s+/gu, ' ')
  return name && [...name].length <= 20 ? name : null
}

export type Invite = { code: string; until: number }
export type RoomPerson = { id: number; name: string; guest: boolean }
/** Who is in the room. `invite` is there only for whoever may invite: null while there is no link. */
export type Company = { type: 'company'; roomId: string; people: RoomPerson[]; invite?: Invite | null }
export type CompanyCommand = { type: 'invite-make' } | { type: 'invite-end' } | { type: 'guest-out'; id: number }

const row = (value: unknown, keys: readonly string[]): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) throw Error('Invalid company')
  return value as Record<string, unknown>
}
const number = (value: unknown): number => { if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw Error('Invalid number'); return value }
export function parseCompany(value: unknown): Company {
  const inviting = !!value && typeof value === 'object' && Object.hasOwn(value, 'invite'), m = row(value, ['type', 'roomId', 'people', ...inviting ? ['invite'] : []])
  if (m.type !== 'company' || !Array.isArray(m.people) || m.people.length > 128) throw Error('Invalid company')
  const people = m.people.map((person): RoomPerson => {
    const { id, name, guest } = row(person, ['id', 'name', 'guest'])
    if (typeof name !== 'string' || !name || name.length > 60 || typeof guest !== 'boolean' || guest !== isGuest(number(id))) throw Error('Invalid person')
    return { id: number(id), name, guest }
  })
  let invite: Invite | null = null
  if (m.invite) { const { code, until } = row(m.invite, ['code', 'until']); if (inviteCode(code) !== code) throw Error('Invalid invite'); invite = { code: code as string, until: number(until) } }
  return { type: 'company', roomId: roomIdentifier(m.roomId), people, ...inviting ? { invite } : {} }
}
export function parseCompanyCommand(value: unknown): CompanyCommand {
  const type = (value as { type?: unknown } | null)?.type
  if (type === 'invite-make' || type === 'invite-end') { row(value, ['type']); return { type } }
  if (type === 'guest-out') { const id = number(row(value, ['type', 'id']).id); if (!isGuest(id)) throw Error('Not a guest'); return { type, id } }
  throw Error('Invalid company command')
}
