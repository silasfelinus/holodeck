// The door for friends without an account (docs/invites.md). A room has one link at
// a time. Whoever comes by it is a guest: a name, a number of their own and a key
// that this service made up. Kind Robots has never heard of the key, so whatever
// asks it who somebody is turns a guest away, and what a guest may do is only what
// service.ts opens to them by name. Links outlive a restart, guests do not: their
// page comes in again by its link.
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CODE_LENGTH, CODE_LETTERS, GUEST_FLOOR, MOST_GUESTS, inviteCode } from '../../packages/scene-protocol/guests.ts'
import type { Invite } from '../../packages/scene-protocol/guests.ts'
import { roomIdentifier } from '../../packages/scene-protocol/index.ts'
import type { PlayerAppearance } from '../../packages/scene-protocol/player-appearance.ts'

/** `host` is the account whose room it is, and `name` what they are called. */
export type Link = Invite & { roomId: string; host: number; name: string }
export type Guest = { id: number; key: string; /** Their page's own mark: the same one coming back is the same guest. */ page: string; name: string; roomId: string; host: number; seenAt: number }
export const LINK_MS = 7 * 24 * 3600_000
/** A guest who has not been here for this long has gone home; when the room is full, already after the shorter time. */
const GONE_MS = 12 * 3600_000, MAKES_ROOM_MS = 3 * 60_000
/** Wrong codes a minute, from everybody together, before nobody may try for the rest of it. */
export const MOST_WRONG = 60

const SKINS = ['#f1c9a5', '#c68e63', '#8d5a3b', '#5a3825', '#7fc8a9', '#b79ce0'], HAIRS = ['#2b1b17', '#c0392b', '#f5c542', '#2d6cdf', '#e84fa0', '#8ee04e'], OUTFITS = ['#347b81', '#b0413e', '#6b4fa3', '#d98324', '#3f7d3a', '#2f4b8f']
/** A body of their own colours, so that two guests are told apart. */
export function guestLook(id: number): PlayerAppearance {
  const n = id - GUEST_FLOOR, of = (list: string[], by: number) => list[Math.floor(n / by) % list.length]!
  return { body: 'default', skin: of(SKINS, 1), hair: of(HAIRS, 6), outfit: of(OUTFITS, 36), gloves: of(HAIRS, 216) }
}

export class GuestDesk {
  private links: Link[] = []
  private readonly guests = new Map<string, Guest>()
  private readonly file: string
  private readonly now: () => number
  private ready: Promise<void> | undefined
  private writing: Promise<unknown> = Promise.resolve()
  private wrong = { since: 0, count: 0 }
  constructor(root: string, now: () => number = Date.now) { this.file = join(root, 'invites.json'); this.root = root; this.now = now }
  private readonly root: string

  private load() {
    return this.ready ??= readFile(this.file, 'utf8').then(text => {
      const rows = JSON.parse(text)?.links
      for (const row of Array.isArray(rows) ? rows : []) {
        // One bad row costs that link and nothing else.
        try { if (inviteCode(row.code) === row.code && Number.isSafeInteger(row.until) && Number.isSafeInteger(row.host) && row.host > 0 && row.host < GUEST_FLOOR && typeof row.name === 'string') this.links.push({ code: row.code, until: row.until, roomId: roomIdentifier(row.roomId), host: row.host, name: row.name.slice(0, 40) }) } catch { /* not a link */ }
      }
    }, error => { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') { this.ready = undefined; throw error } }).catch(error => { if (error instanceof SyntaxError) return; throw error })
  }
  private save() {
    const text = JSON.stringify({ version: 1, links: this.links })
    const next = this.writing.catch(() => {}).then(async () => {
      const pending = this.file + '.pending-' + randomUUID()
      await mkdir(this.root, { recursive: true, mode: 0o700 })
      try { await writeFile(pending, text, { mode: 0o600, flag: 'wx' }); await rename(pending, this.file) } finally { await unlink(pending).catch(() => {}) }
    })
    this.writing = next
    return next
  }
  private live() { return this.links = this.links.filter(link => link.until > this.now()) }

  // --- The link -----------------------------------------------------------------------
  /** The room's link, if it has one that still works. */
  async link(roomId: string, host: number): Promise<Link | null> { await this.load(); return this.live().find(link => link.roomId === roomId && link.host === host) ?? null }
  /** The one there is, or a new one. */
  async make(roomId: string, host: number, name: string): Promise<Link> {
    const old = await this.link(roomId, host)
    if (old) return old
    const link: Link = { code: Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join(''), until: this.now() + LINK_MS, roomId, host, name }
    this.links = [...this.links.filter(other => other.roomId !== roomId), link]
    await this.save()
    return link
  }
  /** Nobody new comes in by it any more. Whoever is in stays. */
  async end(roomId: string) { await this.load(); this.links = this.links.filter(link => link.roomId !== roomId); await this.save() }
  /** 'busy' while too many wrong codes have just been tried. */
  async find(code: unknown): Promise<Link | null | 'busy'> {
    await this.load()
    const now = this.now()
    if (now - this.wrong.since >= 60_000) this.wrong = { since: now, count: 0 }
    if (this.wrong.count >= MOST_WRONG) return 'busy'
    const plain = inviteCode(code), link = plain && this.live().find(link => link.code === plain)
    if (!link) this.wrong.count++
    return link || null
  }

  // --- The guests ---------------------------------------------------------------------
  private prune() { for (const guest of this.guests.values()) if (this.now() - guest.seenAt > GONE_MS) this.guests.delete(guest.key) }
  in(roomId: string) { return [...this.guests.values()].filter(guest => guest.roomId === roomId) }
  /** Null when the room has as many as it holds. */
  enter(link: Link, name: string, page: string): Guest | null {
    this.prune()
    const others = this.in(link.roomId), back = others.find(guest => guest.page === page), taken = new Set(others.filter(guest => guest !== back).map(guest => guest.name))
    let called = name
    for (let n = 2; taken.has(called); n++) called = [...name].slice(0, 17).join('') + ' ' + n
    if (back) { back.name = called; back.seenAt = this.now(); return back }
    if (others.length >= MOST_GUESTS) {
      const [oldest] = others.sort((a, b) => a.seenAt - b.seenAt)
      if (this.now() - oldest!.seenAt < MAKES_ROOM_MS) return null
      this.guests.delete(oldest!.key)
    }
    const guest: Guest = { id: GUEST_FLOOR + randomInt(2 ** 40), key: 'guest_' + randomBytes(32).toString('base64url'), page, name: called, roomId: link.roomId, host: link.host, seenAt: this.now() }
    this.guests.set(guest.key, guest)
    return guest
  }
  /** Whose key this is, if it is one of ours. */
  guest(key: string) { return this.guests.get(key) }
  knows(guest: Guest) { return this.guests.get(guest.key) === guest }
  seen(guest: Guest) { guest.seenAt = this.now() }
  /** Out. The link they came by has to go too, or they would be back at once. */
  async remove(roomId: string, id: number) {
    const guest = this.in(roomId).find(guest => guest.id === id)
    if (!guest) return
    this.guests.delete(guest.key)
    await this.end(roomId)
  }
}
