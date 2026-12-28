// Finders Keepers among people: the hunts two of them share, which run here, and
// the records (docs/finders-keepers.md). A page sends what its own person does with
// their hands; who got hold of a thing first, what CHOMP made of it and how much
// time is left is worked out here, by the same rules a hunt alone has (shift.ts).
// Transport, sign-in and room access belong to the caller (live-games.ts).
import { randomBytes } from 'node:crypto'
import { populate } from '../../packages/finders-keepers/place.ts'
import { SHOWN, counts, endedOf, jobOf, pointsFor, replay } from '../../packages/finders-keepers/records.ts'
import type { BoardKind, Device, Ended, Filed, Job, RecordRow } from '../../packages/finders-keepers/records.ts'
import { medalFor } from '../../packages/finders-keepers/run.ts'
import { freshSeed } from '../../packages/finders-keepers/seed.ts'
import type { Seed } from '../../packages/finders-keepers/seed.ts'
import { Shift } from '../../packages/finders-keepers/shift.ts'
import { together } from '../../packages/finders-keepers/space.ts'
import type { PlaySpace, Stance } from '../../packages/finders-keepers/space.ts'
import { MOST_HUNTERS, parseHuntSend } from '../../packages/finders-keepers/wire.ts'
import type { HuntRefusal, HuntSend, HuntTell, Lists, TableCard } from '../../packages/finders-keepers/wire.ts'
import { isGuest } from '../../packages/scene-protocol/guests.ts'
import type { GameRecords } from './game-records.ts'
import type { LiveHall, LiveLine } from './live-games.ts'

export type HuntDetail = { found: number; wrong: number; seconds: number; medal: RecordRow['medal']; seed: Seed; stance: Stance }
/** Shared hunts open at once, in one room and on this machine. */
const MOST_TABLES = 4
/** How long somebody's place is kept when their line has dropped. */
export const AWAY_MS = 90_000
const RATE = 90, BACKLOG = 96 * 1024
/** How often everybody's clock is put right, when nothing else happens. */
const TALLY_MS = 1000

type Person = { id: number; /** Which of the two sets of gloves they wear. */ kit: number; key: string; actorId: number; name: string; line?: LiveLine; awaySince: number; space: PlaySpace; device: Device; /** The last of their deeds that was seen to. */ ack: number; /** They missed something and need the whole of it. */ lost: boolean }
type Table = {
  id: string; roomId: string; job: Job; seed: Seed; lists: Lists; people: Person[]; host: string; nextId: number
  space: PlaySpace; shift: Shift; round: number; toldAt: number
  /** Everybody who was there while this round was being played. */
  crew: Map<number, { actorId: number; name: string; device: Device }>
}
type Seat = { line: LiveLine; table?: Table; person?: Person; budget: number; at: number; told: string }
export const boardOf = ({ room, job }: Job, kind: BoardKind) => [room, job, kind].join('.')

export class HuntHall implements LiveHall {
  private readonly seats = new Map<LiveLine, Seat>()
  private readonly tables: Table[] = []
  /** When whoever plays alone began, by their page's own mark: a line that drops meanwhile takes nothing away. */
  private readonly alone = new Map<string, number>()
  private readonly records: GameRecords<HuntDetail>
  private readonly now: () => number
  private readonly seed: () => Seed
  onChange: (roomId: string, tables: TableCard[]) => void = () => {}
  constructor(records: GameRecords<HuntDetail>, now: () => number = () => performance.now(), seed: () => Seed = freshSeed) { this.records = records; this.now = now; this.seed = seed }

  get busy() { return this.tables.length > 0 }
  cards(roomId: string): TableCard[] {
    return this.tables.filter(t => t.roomId === roomId).map(t => ({ id: t.id, ...t.job, host: t.host, people: t.people.length, full: t.people.length >= MOST_HUNTERS, running: t.shift.run.phase === 'running' }))
  }

  // --- Who is here ------------------------------------------------------------------
  enter(line: LiveLine) {
    for (const other of [...this.seats.values()]) if (other.line.key === line.key && other.line.actorId === line.actorId) { this.leave(other.line); other.line.close() }
    const seat: Seat = { line, budget: RATE, at: this.now(), told: '' }
    this.seats.set(line, seat)
    const mine = (p: Person) => p.key === line.key && p.actorId === line.actorId && !p.line, table = this.tables.find(t => t.roomId === line.roomId && t.people.some(mine)), person = table?.people.find(mine)
    if (table && person) {
      person.line = line; person.ack = 0; seat.table = table; seat.person = person
      this.tell(table); this.show(table, person)
    }
    this.advertise(line.roomId, seat)
  }
  /** The line is gone; their place is kept for a while, and what they held falls. */
  leave(line: LiveLine) {
    const seat = this.seats.get(line)
    if (!seat) return
    this.seats.delete(line)
    const { table, person } = seat
    if (!table || !person || person.line !== line) return
    person.line = undefined; person.awaySince = this.now()
    table.shift.leave(person.id)
    this.tell(table); this.pass(table)
  }
  deny(line: LiveLine) {
    const seat = this.seats.get(line)
    if (seat?.table && seat.person) this.remove(seat.table, seat.person)
    this.seats.delete(line)
    line.close()
  }
  private remove(table: Table, person: Person) {
    table.people = table.people.filter(p => p !== person)
    table.shift.leave(person.id)
    const seat = person.line && this.seats.get(person.line)
    if (seat) { seat.table = seat.person = undefined; this.say(seat.line, { type: 'table', table: null }) }
    if (!table.people.length) this.tables.splice(this.tables.indexOf(table), 1)
    else { table.host = table.people[0]!.name; if (!this.refit(table)) { this.tell(table); this.pass(table) } }
    this.advertise(table.roomId)
  }

  // --- What is said -------------------------------------------------------------------
  private say(line: LiveLine, message: HuntTell) { line.send(JSON.stringify(message)) }
  private refuse(seat: Seat, why: HuntRefusal) { this.say(seat.line, { type: 'no', why }) }
  private advertise(roomId: string, only?: Seat) {
    const text = JSON.stringify({ type: 'hall', tables: this.cards(roomId) } satisfies HuntTell)
    for (const seat of only ? [only] : this.seats.values()) if (seat.line.roomId === roomId && seat.told !== text) { seat.told = text; seat.line.send(text) }
    if (!only) this.onChange(roomId, this.cards(roomId))
  }
  private tell(table: Table) {
    const people = table.people.map(p => ({ id: p.id, kit: p.kit, name: p.name, here: !!p.line, device: p.device }))
    for (const p of table.people) if (p.line) this.say(p.line, { type: 'table', table: { ...table.job, id: table.id, you: p.id, people, lists: table.lists, seed: table.seed, space: table.space, round: table.round } })
  }
  /** The whole room as it is, for one of them. */
  private show(table: Table, person: Person) {
    if (!person.line) return
    // Whatever has happened is in it already: the others hear of that first.
    this.pass(table)
    person.lost = false
    this.say(person.line, { type: 'state', round: table.round, ack: person.ack, state: table.shift.state() })
  }
  /** What has happened since the last time, to everybody. */
  private pass(table: Table) {
    const { shift } = table, did = shift.drain(), now = this.now()
    if (!did.length && !(shift.run.live && now - table.toldAt >= TALLY_MS)) return
    table.toldAt = now
    for (const p of table.people) {
      if (!p.line) continue
      if (p.line.buffered() > BACKLOG) { p.lost = true; continue }
      if (p.lost) { p.lost = false; this.say(p.line, { type: 'state', round: table.round, ack: p.ack, state: shift.state() }); continue }
      this.say(p.line, { type: 'did', round: table.round, ack: p.ack, tally: shift.tally, did })
    }
    for (const h of did) { if (h.kind === 'start') { for (const p of table.people) this.sign(table, p); this.advertise(table.roomId) } if (h.kind === 'over') { this.advertise(table.roomId); void this.close(table) } }
  }
  private sign(table: Table, { id, actorId, name, device }: Person) { table.crew.set(id, { actorId, name, device }) }

  receive(line: LiveLine, text: string) {
    const seat = this.seats.get(line)
    if (!seat) throw Error('Not here')
    const now = this.now()
    seat.budget = Math.min(RATE, seat.budget + (now - seat.at) / 1000 * RATE) - 1; seat.at = now
    if (seat.budget < 0) throw Error('Too many messages')
    this.act(seat, parseHuntSend(JSON.parse(text)))
  }
  private act(seat: Seat, message: HuntSend) {
    const { line, table, person } = seat
    switch (message.type) {
      case 'open': {
        if (table) return
        if (this.tables.filter(t => t.roomId === line.roomId).length >= MOST_TABLES || this.tables.length >= MOST_TABLES * 2) { this.refuse(seat, 'busy'); return }
        const space = message.device === 'headset' ? message.space : together([])
        const opened: Table = { id: Array.from(randomBytes(8), b => 'abcdefghijklmnopqrstuvwxyz234567'[b % 32]).join(''), roomId: line.roomId, job: message.job, seed: message.seed, lists: 'one', people: [], host: line.name, nextId: 1, space, shift: this.fill(message.job, message.seed, space), round: 1, toldAt: 0, crew: new Map() }
        this.tables.push(opened)
        this.sit(seat, opened, message.space, message.device)
        return
      }
      case 'join': {
        if (table) return
        const found = this.tables.find(t => t.id === message.table && t.roomId === line.roomId)
        if (!found || found.people.length >= MOST_HUNTERS) { this.refuse(seat, found ? 'full' : 'gone'); return }
        this.sit(seat, found, message.space, message.device)
        return
      }
      case 'alone': this.alone.set(line.actorId + '/' + line.key, this.now()); if (this.alone.size > 256) this.alone.delete(this.alone.keys().next().value!); return
      case 'file': {
        const mark = line.actorId + '/' + line.key, since = this.alone.get(mark), { receipt } = message
        this.alone.delete(mark)
        const result = since === undefined ? null : replay(receipt, (this.now() - since) / 1000)
        if (!result) { this.refuse(seat, 'unfiled'); return }
        void this.file(line.roomId, receipt, receipt.device, [line], result, { seed: receipt.seed, stance: receipt.space.stance }).then(filed => this.say(line, { type: 'filed', filed: filed(line) }), () => this.refuse(seat, 'unfiled'))
        return
      }
      case 'records': void this.page(line, message.job, message.board).catch(() => this.refuse(seat, 'unfiled')); return
      case 'listed': void this.records.list(line.roomId, line.actorId, message.on).catch(() => this.refuse(seat, 'unfiled')); return
    }
    if (!table || !person) return
    const { shift } = table
    switch (message.type) {
      case 'leave': this.remove(table, person); return
      case 'floor': person.space = message.space; person.device = message.device; if (!this.refit(table)) this.tell(table); return
      case 'job': if (shift.run.phase !== 'running') { table.job = message.job; table.seed = message.seed ?? this.seed(); this.renew(table); this.advertise(table.roomId) } return
      case 'lists': table.lists = message.lists; this.tell(table); return
      case 'start': shift.start(); this.pass(table); return
      case 'skip': shift.skip(); this.pass(table); return
      case 'hold': shift.hold(message.on); this.pass(table); return
      case 'quit': if (shift.run.phase === 'running') { shift.end('left'); this.pass(table) } return
      case 'state': this.show(table, person); return
      case 'me': {
        // Where their things are is known here too: that is where they fall if the line drops.
        for (const [id, at, turn] of message.pose.carries) if (shift.held.get(id) === person.id) { const thing = shift.pop.things[id]!; thing.at = at; thing.turn = turn }
        const text = JSON.stringify({ type: 'them', id: person.id, pose: message.pose } satisfies HuntTell)
        for (const p of table.people) if (p !== person && p.line && p.line.buffered() < BACKLOG / 4) p.line.send(text)
        return
      }
    }
    // What is left is about things, in the room as this person knew it.
    if (message.round !== table.round) return
    person.ack = message.n
    if (message.type === 'line') { if (shift.line(person.id, message.a, message.b)) this.pass(table); else this.show(table, person); return }
    const { id } = message
    const done = message.type === 'take' ? shift.take(person.id, id, message.how) : message.type === 'fling' ? shift.fling(id)
      : message.type === 'let' ? shift.let(person.id, id, message.at, message.turn, message.push, message.spin, message.help)
      : message.type === 'over' ? shift.overboard(person.id, id, message.at, message.turn) : message.type === 'home' ? shift.home(person.id, id, message.at, message.turn) : message.type === 'pull' ? shift.pull(person.id, id) : shift.feed(person.id, id)
    if (done) this.pass(table); else this.show(table, person)
  }

  // --- Tables -------------------------------------------------------------------------
  private fill(job: Job, seed: Seed, space: PlaySpace) { const { room, challenge } = jobOf(job)!; return new Shift(populate(room, challenge, space, seed)) }
  private sit(seat: Seat, table: Table, space: PlaySpace, device: Device) {
    const { line } = seat, taken = new Set(table.people.map(p => p.name)), plain = line.name.trim().slice(0, 20) || 'Colleague'
    let name = plain
    for (let n = 2; taken.has(name); n++) name = plain + ' ' + n
    const person: Person = { id: table.nextId++, kit: [0, 1].find(kit => !table.people.some(p => p.kit === kit)) ?? 0, key: line.key, actorId: line.actorId, name, line, awaySince: 0, space, device, ack: 0, lost: false }
    table.people.push(person); seat.table = table; seat.person = person; this.alone.delete(line.actorId + '/' + line.key)
    if (table.shift.run.phase === 'running') this.sign(table, person)
    if (!this.refit(table)) { this.tell(table); this.show(table, person) }
    this.advertise(table.roomId)
  }
  /** Lays the room out again when the floor they all have has changed, unless somebody is in the middle of it. */
  private refit(table: Table) {
    const space = together(table.people.filter(p => p.device === 'headset').map(p => p.space))
    if (table.shift.run.phase === 'running' || JSON.stringify(space) === JSON.stringify(table.space)) return false
    table.space = space
    // A report stays up until they ask for something else; the next room has the new floor.
    if (table.shift.run.phase === 'over') return false
    this.renew(table)
    return true
  }
  private renew(table: Table) {
    table.shift = this.fill(table.job, table.seed, table.space); table.round++; table.crew.clear()
    for (const p of table.people) { p.ack = 0; p.lost = false }
    this.tell(table)
    for (const p of table.people) this.show(table, p)
  }
  advance(ms: number) {
    const now = this.now()
    for (const table of [...this.tables]) {
      for (const person of [...table.people]) if (!person.line && now - person.awaySince >= AWAY_MS) this.remove(table, person)
      // With nobody there it stands still.
      if (!table.people.some(p => p.line)) continue
      if (table.shift.busy) table.shift.advance(Math.min(250, ms) / 1000)
      this.pass(table)
    }
  }

  // --- The records ---------------------------------------------------------------------
  private async close(table: Table) {
    const { run } = table.shift, { challenge } = jobOf(table.job)!, crew = [...table.crew.values()], { job, seed, space, roomId } = table
    const ended = endedOf(run)
    const lines = () => table.people.flatMap(p => p.line ?? [])
    if (!counts(ended) || !crew.length) return
    try {
      const filed = await this.file(roomId, job, crew.length > 1 ? 'pair' : crew[0]!.device, crew, { ...ended, medal: medalFor({ ...ended, classification: challenge.classification }) }, { seed, stance: space.stance })
      for (const line of lines()) this.say(line, { type: 'filed', filed: filed(line) })
    } catch { for (const line of lines()) this.say(line, { type: 'no', why: 'unfiled' }) }
  }
  private async file(roomId: string, job: Job, kind: BoardKind, who: readonly { actorId: number; name: string }[], result: Ended & { medal: RecordRow['medal'] }, room: { seed: Seed; stance: Stance }) {
    const { room: site, job: id } = job, points = pointsFor(result), { found, wrong, seconds, medal } = result, ids = who.map(p => p.actorId).sort((a, b) => a - b)
    // The boards are the household's: a hunt with somebody who came by a link is played for its own sake.
    const kept = counts(result) && !ids.some(isGuest) ? await this.records.add(roomId, boardOf(job, kind), { who: who.map(p => p.actorId), names: who.map(p => p.name), points, at: Date.now(), detail: { found, wrong, seconds, medal, ...room } }) : null
    const rows = kept ? await this.records.board(roomId, boardOf(job, kind), () => true) : []
    return (line: LiveLine): Filed | null => {
      const seen = rows.filter(row => row.who.every(line.may)), at = seen.find(row => String(row.who) === String(ids))
      return kept && at ? { room: site, job: id, board: kind, points, rank: 1 + seen.filter(row => row.points > at.points).length, of: seen.length, best: kept.best } : null
    }
  }
  private async page(line: LiveLine, job: Job, board: BoardKind) {
    const [all, listed] = await Promise.all([this.records.board(line.roomId, boardOf(job, board), line.may), this.records.listed(line.roomId, line.actorId)])
    const rows = all.map(({ rank, who, names, points, at, detail }): RecordRow => ({ rank, names, mine: who.includes(line.actorId), points, at, ...detail }))
    // Whoever looks always finds themselves, however far down.
    const own = rows.findIndex(row => row.mine), shown = own >= SHOWN ? [...rows.slice(0, SHOWN - 1), rows[own]!] : rows.slice(0, SHOWN)
    this.say(line, { type: 'records', job, board, rows: shown, of: rows.length, listed })
  }
  shutdown() { for (const seat of [...this.seats.values()]) seat.line.close(); this.seats.clear(); this.tables.length = 0 }
}
