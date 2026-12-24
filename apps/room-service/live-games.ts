// The live line every game among people has: a socket of its own on the room
// service, open to members of the room it is for. Signing in, being checked again
// with every heartbeat, a clock that runs only while there is something to run, and
// word of what is open to whoever is elsewhere in the room are the same for all of
// them; what is said on the line is the game's (wiz-hall.ts, hunt-hall.ts).
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import { WebSocket, WebSocketServer } from 'ws'

export type LiveLine = {
  roomId: string; actorId: number
  /** The page's own mark, the same when it calls again after its line dropped. */
  key: string
  name: string
  /** Whether this account may be in the room, as of the last heartbeat. */
  may(account: number): boolean
  send(text: string): void
  /** Bytes queued on the transport and not yet sent. */
  buffered(): number
  close(): void
}
export interface LiveHall {
  /** Whether anything needs `advance`. */
  readonly busy: boolean
  enter(line: LiveLine): void
  /** The line dropped. */
  leave(line: LiveLine): void
  /** The account may not be here any more. */
  deny(line: LiveLine): void
  /** Throws on what is not of the game's protocol. */
  receive(line: LiveLine, text: string): void
  advance(ms: number): void
  shutdown(): void
}
export type LiveGame = {
  /** Where its line is: '/wizbattle/live'. */
  path: string
  hall: LiveHall
  /** What a page has to play by to be let in. */
  rules: string
  /** What somebody without a name is called. */
  newcomer: string
  /** Milliseconds between two steps of its clock. */
  every: number
  most: number
}
/** Somebody let in: `check` looks again whether they still may be, and throws when that cannot be said or is not so. */
export type Member = { roomId: string; actorId: number; name: string | null; may(account: number): boolean; check(): Promise<void> }
export type LiveDoor = {
  /** Whether a request from this page is one of ours. */
  welcome(req: IncomingMessage): boolean
  /** Signs in; throws when it is no good. */
  admit(bearer: string, room: unknown): Promise<Member>
  /** True for an error that only says that nobody answered. */
  silent(error: unknown): boolean
}
type Caller = { socket: WebSocket; line?: LiveLine; member?: Member; heardAt: number; checking: boolean }

export class LiveSockets {
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024, perMessageDeflate: false })
  private readonly callers = new Set<Caller>()
  private clock: NodeJS.Timeout | undefined
  private at = 0
  private closing = false
  private readonly game: LiveGame
  private readonly door: LiveDoor
  constructor(game: LiveGame, door: LiveDoor) { this.game = game; this.door = door; this.wss.on('connection', (socket: WebSocket) => this.answer(socket)) }

  /** True when the request was for this game and has been taken. */
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): boolean {
    if (this.closing || req.url !== this.game.path || !this.door.welcome(req) || this.callers.size >= this.game.most) return false
    // Many small messages, and none may wait for the next.
    req.socket.setNoDelay(true)
    this.wss.handleUpgrade(req, socket, head, ws => this.wss.emit('connection', ws, req))
    return true
  }
  /** The first message signs in: { type: 'enter', rules, room, key, bearer }. 4403 says that the sign-in is no good or the room is closed to it, 4409 that the page plays by other rules than this service and has to be loaded again. */
  private answer(socket: WebSocket) {
    const { hall } = this.game, caller: Caller = { socket, heardAt: Date.now(), checking: false }
    this.callers.add(caller)
    let joining = false
    const late = setTimeout(() => { if (!caller.line) socket.close(1008, 'Join required') }, 12_000)
    socket.on('pong', () => { caller.heardAt = Date.now() })
    socket.on('error', () => socket.terminate())
    socket.on('close', () => { clearTimeout(late); this.callers.delete(caller); if (caller.line) hall.leave(caller.line) })
    socket.on('message', async (raw, binary) => {
      if (binary) { socket.close(1008, 'Invalid'); return }
      caller.heardAt = Date.now()
      try {
        if (caller.line) { hall.receive(caller.line, raw.toString()); this.wake(); return }
        if (joining) throw Error('Not joined')
        joining = true
        const join = JSON.parse(raw.toString()) as Record<string, unknown> | null
        if (!join || typeof join !== 'object' || Object.keys(join).sort().join() !== 'bearer,key,room,rules,type' || join.type !== 'enter' || typeof join.key !== 'string' || !/^[a-zA-Z0-9-]{16,64}$/.test(join.key) || typeof join.bearer !== 'string' || !join.bearer || join.bearer.length > 8192) throw Error('Invalid join')
        if (join.rules !== this.game.rules) { socket.close(4409, 'Load the page again'); return }
        let member: Member
        try { member = await this.door.admit(join.bearer, join.room) }
        catch (error) { socket.close(this.door.silent(error) ? 1013 : 4403, 'Sign in again'); return }
        if (this.closing || socket.readyState !== WebSocket.OPEN) return
        clearTimeout(late)
        caller.member = member
        const line: LiveLine = caller.line = {
          roomId: member.roomId, actorId: member.actorId, key: join.key, name: member.name || this.game.newcomer, may: account => member.may(account),
          send: text => { if (socket.readyState === WebSocket.OPEN) socket.send(text) }, buffered: () => socket.bufferedAmount, close: () => socket.close(1000, 'Gone'),
        }
        hall.enter(line)
        this.wake()
      } catch { socket.close(1008, 'Invalid') }
    })
  }
  private wake() {
    const { hall, every } = this.game
    if (this.closing || this.clock || !hall.busy) return
    this.at = performance.now()
    this.clock = setInterval(() => {
      const now = performance.now(), ms = now - this.at
      this.at = now
      hall.advance(ms)
      if (!hall.busy) { clearInterval(this.clock); this.clock = undefined }
    }, every)
    this.clock.unref()
  }
  /** Asks again at once whether everybody may still be here: somebody has just been shown out. */
  recheck() { for (const caller of this.callers) this.check(caller) }
  private check(caller: Caller) {
    const { socket, line, member } = caller
    if (!line || !member || caller.checking) return
    caller.checking = true
    void member.check().catch(error => { if (!this.door.silent(error)) { this.game.hall.deny(line); socket.close(4403, 'Sign in again') } }).finally(() => { caller.checking = false })
  }
  /** With every heartbeat of the room: a refusal ends it at once, silence from Kind Robots only after a while. */
  beat(patience: number) {
    for (const caller of this.callers) {
      const { socket } = caller
      if (socket.readyState !== WebSocket.OPEN) continue
      // A headset that draws a new place for the first time may say nothing for some seconds: that is not a line that dropped.
      if (Date.now() - caller.heardAt > patience) { socket.terminate(); continue }
      socket.ping()
      this.check(caller)
    }
  }
  /** Everybody out. `closed` answers when the last has gone. */
  shutdown() { this.closing = true; clearInterval(this.clock); this.game.hall.shutdown(); for (const { socket } of this.callers) socket.terminate() }
  closed() { return new Promise<void>(resolve => this.wss.close(() => resolve())) }
}
