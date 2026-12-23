// The room service's side of real instruments: what one account's instruments
// page plays goes to that account's headset and nowhere else. It holds who is
// connected and nothing that was played. Transport neutral; service.ts gives
// it sockets, unit tested without any.
import { parseGearSend, parseStageSend } from './gear.ts'
import type { GearHas } from './gear.ts'

export type RelayRole = 'gear' | 'stage'
export type RelayMember = { actorId: number; role: RelayRole; send(message: string): void }
type Seat = RelayMember & { has: GearHas | null; budget: number; at: number }
/** Messages a second one page may send: a drum roll and a glissando fit many times over. */
const RATE = 400
const MAX_SEATS = 4

export class GearRelay {
  readonly #seats = new Map<RelayMember, Seat>()
  readonly #now: () => number
  constructor(now = () => Date.now()) { this.#now = now }
  get size() { return this.#seats.size }
  #others(seat: Seat) { return [...this.#seats.values()].filter(s => s.actorId === seat.actorId && s.role !== seat.role) }
  /** False when this account already has as many pages of this kind as it may. */
  join(member: RelayMember): boolean {
    if ([...this.#seats.values()].filter(s => s.actorId === member.actorId && s.role === member.role).length >= MAX_SEATS) return false
    const seat: Seat = { actorId: member.actorId, role: member.role, send: text => member.send(text), has: null, budget: RATE, at: this.#now() }
    this.#seats.set(member, seat)
    this.#tell(seat)
    for (const other of this.#others(seat)) {
      this.#tell(other)
      if (other.has) seat.send(JSON.stringify({ type: 'has', has: other.has }))
    }
    return true
  }
  leave(member: RelayMember) {
    const seat = this.#seats.get(member)
    if (!seat) return
    this.#seats.delete(member)
    for (const other of this.#others(seat)) this.#tell(other)
  }
  #tell(seat: Seat) { seat.send(JSON.stringify({ type: 'there', there: this.#others(seat).length > 0 })) }
  /** Passes one message across; throws on one that is not of the protocol, or on a flood. */
  receive(member: RelayMember, text: string) {
    const seat = this.#seats.get(member)
    if (!seat) throw Error('Not joined')
    const now = this.#now()
    seat.budget = Math.min(RATE, seat.budget + (now - seat.at) / 1000 * RATE) - 1
    seat.at = now
    if (seat.budget < 0) throw Error('Too many messages')
    const value: unknown = JSON.parse(text)
    const message = seat.role === 'gear' ? parseGearSend(value) : parseStageSend(value)
    if (message.type === 'has') seat.has = message.has
    const out = JSON.stringify(message)
    for (const other of this.#others(seat)) other.send(out)
  }
}
