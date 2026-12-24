// Inviting friends to the room (docs/invites.md): the link this room has, who is
// here, and the tablet's page about both. The room service decides all of it; this
// is what it last said and the buttons that ask it for something else. Whoever is
// not the room's owner sees only who is here.
import { inviteLink, shownCode } from '../../../packages/scene-protocol/guests.ts'
import type { Company, CompanyCommand, RoomPerson } from '../../../packages/scene-protocol/guests.ts'

export type FriendsHooks = {
  send(command: CompanyCommand): boolean
  /** Where friends can reach this Holodeck. */
  origin: string
  /** The WizBattle match this visitor is in, if any: an invitation made meanwhile leads straight to it. */
  match(): string | null
  copy(text: string): Promise<void>
  /** The device's own way to pass a link on, where it has one. */
  share: ((url: string) => Promise<void>) | null
  /** Somebody has just come by the link. */
  arrived(guest: RoomPerson): void
  changed(): void
}
export type FriendsAction = 'make' | 'copy' | 'share' | 'end' | `out-${number}`
export type FriendsButton = { id: FriendsAction; label: string; x: number; y: number; width: number; height: number }
export type FriendsView = {
  state: 'away' | 'guest' | 'owner'
  site: string; code: string; until: string; status: string; toMatch: boolean
  people: readonly RoomPerson[]; buttons: FriendsButton[]
}
/** The way to it on the tablet's Menu, between the 3D models and the guestbook. */
export const FRIENDS_MENU = [272, 438, 224, 42] as const
export const FRIENDS_BACK = [600, 158, 136, 42] as const
/** Eight guests at most: two columns of four. */
export const guestRow = (index: number) => ({ x: 32 + (index % 2) * 360, y: 366 + Math.floor(index / 2) * 35, width: 344, height: 31 })

const COPIED = 'Link copied. Paste it to a friend.'

export class Friends {
  private company: Company | null = null
  private status = ''
  /** A link was asked for so as to copy it. */
  private asked = false
  /** Inviting from a match's lobby has begun, so its console says how. */
  private calling = false
  private readonly hooks: FriendsHooks
  constructor(hooks: FriendsHooks) { this.hooks = hooks }

  /** What the room service says; null when the room is gone. */
  heard(company: Company | null) {
    const before = this.company
    this.company = company
    if (!company) { this.status = ''; this.asked = false }
    else {
      if (before?.roomId === company.roomId) for (const person of company.people) if (person.guest && !before.people.some(p => p.id === person.id)) this.hooks.arrived(person)
      if (company.invite?.code !== before?.invite?.code) this.status = ''
      if (!company.invite) this.calling = false
      if (this.asked && company.invite) { this.asked = false; this.copy() }
    }
    this.hooks.changed()
  }
  /** The service would not. */
  refused() { this.asked = false; this.status = 'That did not work. Try again.'; this.hooks.changed() }
  /** Whether this visitor may invite here. */
  get inviting() { return !!this.company && 'invite' in this.company }
  get link() { const code = this.company?.invite?.code; return code ? inviteLink(this.hooks.origin, code, this.hooks.match()) : null }
  /** Where to go and what to type there, for somebody who can only be told. */
  get spoken() { const code = this.company?.invite?.code; return code ? { site: new URL(this.hooks.origin).host, code: shownCode(code) } : null }

  view(): FriendsView {
    const { company } = this, invite = company?.invite, people = company?.people ?? [], state = !company ? 'away' : this.inviting ? 'owner' : 'guest', buttons: FriendsButton[] = []
    if (state === 'owner') {
      if (!invite) buttons.push({ id: 'make', label: 'Make an invite link', x: 32, y: 262, width: 460, height: 60 })
      else {
        const three = !!this.hooks.share, width = three ? 224 : 344, at = (i: number) => 32 + i * (width + 16)
        buttons.push({ id: 'copy', label: 'Copy link', x: at(0), y: 280, width, height: 48 })
        if (three) buttons.push({ id: 'share', label: 'Send…', x: at(1), y: 280, width, height: 48 })
        buttons.push({ id: 'end', label: 'Turn link off', x: at(three ? 2 : 1), y: 280, width, height: 48 })
      }
      people.filter(p => p.guest).slice(0, 8).forEach((p, i) => { const row = guestRow(i); buttons.push({ id: `out-${p.id}`, label: 'Out', x: row.x + row.width - 84, y: row.y, width: 84, height: row.height }) })
    }
    return {
      state, site: new URL(this.hooks.origin).host, code: invite ? shownCode(invite.code) : '', status: this.status, toMatch: !!invite && !!this.hooks.match(), people, buttons,
      until: invite ? new Date(invite.until).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) : '',
    }
  }
  /** What a match's lobby says: a button, and once it has been pressed where friends go. */
  lobby(): { label: string; line: string } | null {
    if (!this.inviting) return null
    const { spoken } = this, told = this.calling && spoken
    return { label: told && this.status === COPIED ? 'COPIED' : 'INVITE', line: told ? 'Friends open the link, or ' + spoken.site + ' and type ' + spoken.code : '' }
  }
  inviteToMatch() { this.calling = true; this.invite() }
  /** A link, made first if there is none, and onto the clipboard. */
  invite() {
    if (!this.inviting) return
    if (this.company!.invite) this.copy()
    else if (this.hooks.send({ type: 'invite-make' })) this.asked = true
    else this.refused()
  }
  activate(id: FriendsAction) {
    if (id === 'copy') this.copy()
    else if (id === 'share') { const { link } = this; if (link) void this.hooks.share?.(link).catch(() => { /* put away without choosing */ }) }
    else if (!this.hooks.send(id === 'make' ? { type: 'invite-make' } : id === 'end' ? { type: 'invite-end' } : { type: 'guest-out', id: Number(id.slice(4)) })) this.refused()
  }
  private copy() {
    const { link } = this
    if (!link) return
    void this.hooks.copy(link).then(() => { this.status = COPIED }, () => { this.status = 'Could not copy here. Tell them the address and the code.' }).then(() => this.hooks.changed())
  }
  signature() { return JSON.stringify(this.view()) }
  press(x: number, y: number) {
    const hit = this.view().buttons.find(b => x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height)
    if (hit) this.activate(hit.id)
    return !!hit
  }
}

type Paint = Pick<CanvasRenderingContext2D, 'font' | 'fillStyle' | 'fillText' | 'fillRect'>
export function drawFriends(c: Paint, view: FriendsView, button: (label: string, x: number, y: number, width: number, height: number, active?: boolean, disabled?: boolean) => void) {
  const say = (text: string, y: number, font = '23px', color = '#a6c5d8', x = 32, width = 704) => { c.fillStyle = color; c.font = font + ' sans-serif'; c.fillText(text, x, y, width) }
  say('Friends', 192, 'bold 32px', '#ffffff', 32, 540)
  button('← Menu', ...FRIENDS_BACK)
  if (view.state === 'away') { say('Sign in to your room first. Then you can invite friends to it.', 240); return }
  if (view.state === 'owner') {
    if (view.code) {
      say('They open the link, or go to', 226, '21px', undefined, 32, 300); say('and type this code', 226, '21px', undefined, 460, 276)
      say(view.site, 262, 'bold 29px', '#ffffff', 32, 412); say(view.code, 264, 'bold 38px', '#d5ff22', 460, 276)
      say(view.status || (view.toMatch ? 'Copied now, it leads straight to your WizBattle match.' : 'It works while you are here, until ' + view.until + '.'), 353, '21px', view.status ? '#6dff9a' : undefined)
    } else {
      say('A friend needs only a link: no account, on a phone, a computer or a headset.', 230); say(view.status || 'They see the room, chat, and play. Your media and your desktop stay yours.', 352, '21px')
    }
  }
  const guests = view.people.filter(p => p.guest), others = view.people.filter(p => !p.guest)
  if (view.state === 'guest') say('Here now: ' + others.map(p => p.name).join(', '), 240)
  if (view.state === 'owner' && !guests.length) say('Nobody has come by the link yet.', 392, '21px')
  guests.slice(0, 8).forEach((guest, i) => {
    const { x, y, width, height } = guestRow(i)
    c.fillStyle = '#1d2c38'; c.fillRect(x, y, width, height)
    say(guest.name, y + 23, 'bold 21px', '#ffffff', x + 12, width - 110)
  })
  for (const b of view.buttons) button(b.label, b.x, b.y, b.width, b.height, b.id === 'make' || b.id === 'copy')
}
/** The card that hangs before somebody in a headset when a friend has come in. */
export const ARRIVED = { width: 1024, height: 256 } as const
export function paintArrived(c: CanvasRenderingContext2D, name: string) {
  c.clearRect(0, 0, ARRIVED.width, ARRIVED.height)
  c.fillStyle = '#102438'; c.beginPath(); c.roundRect(8, 8, ARRIVED.width - 16, ARRIVED.height - 16, 40); c.fill(); c.lineWidth = 8; c.strokeStyle = '#65e6cf'; c.stroke()
  c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillStyle = '#ffffff'; c.font = 'bold 74px sans-serif'; c.fillText(name + ' is here', ARRIVED.width / 2, 104, 940)
  c.fillStyle = '#a6c5d8'; c.font = '38px sans-serif'; c.fillText('A friend with the invite link', ARRIVED.width / 2, 186, 940)
}
