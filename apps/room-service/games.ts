// Kind Robots games on a surface (t-045): who is playing what. One game per
// account at a time, private to that account: nobody else is ever sent its
// picture. A headset that drops for a moment finds its game where it was; one
// that stays away loses the page (Kind Robots keeps the saves). Transport and
// identity belong to the caller (service.ts); the browser is injected, so this
// is testable without one.
import { encodeGameFrame, parseGameEvent } from '../../packages/scene-protocol/games.ts'
import type { GameCodec, GameCommand, GameEvent, GameFrame, GameId } from '../../packages/scene-protocol/games.ts'
import type { GameHost, GamePage } from './game-browser.ts'

export type GameConnection = {
  id: string
  actorId: number
  send(message: GameEvent): void
  sendFrame(frame: Uint8Array): void
  /** Bytes queued on the transport and not yet sent. */
  buffered(): number
  close(): void
}
/** A headset this far behind skips to the next key picture instead of falling further back. */
export const GAME_BACKLOG = 768 * 1024
/** Pages open at once on this PC. */
export const MAX_GAMES = 3

type Seat = {
  actorId: number; game: GameId; codec: string; conn?: GameConnection; page?: GamePage
  phase: 'opening' | 'playing' | 'failed'; needKey: boolean; away?: NodeJS.Timeout
  /** What a connection that joins late has to be told. */
  video?: GameEvent; audio?: GameEvent; dialog?: GameEvent
  second: number; inputs: number
}

export class GameHub {
  private readonly seats = new Map<number, Seat>()
  private readonly host: GameHost
  private readonly graceMs: number
  constructor(host: GameHost, graceMs = 120_000) { this.host = host; this.graceMs = graceMs }

  get playing() { return this.seats.size }

  /** Seat a connection the caller has already signed in. */
  admit(conn: GameConnection, bearer: string, game: GameId, codecs: readonly GameCodec[]) {
    let seat = this.seats.get(conn.actorId)
    if (seat?.conn && seat.conn !== conn) {
      seat.conn.send({ type: 'game-ended', reason: 'replaced' })
      seat.conn.close()
      seat.conn = undefined
    }
    if (seat && (seat.game !== game || seat.phase === 'failed' || seat.codec !== codecs.join())) { this.clear(seat); seat = undefined }
    if (!seat) {
      if (this.seats.size >= MAX_GAMES) {
        // Someone who left the room gives up their page before anyone is turned away.
        const left = [...this.seats.values()].find(other => !other.conn)
        if (!left) { conn.send({ type: 'game-ended', reason: 'busy' }); conn.close(); return }
        this.clear(left)
      }
      seat = { actorId: conn.actorId, game, codec: codecs.join(), phase: 'opening', needKey: true, second: 0, inputs: 0 }
      this.seats.set(conn.actorId, seat)
      void this.open(seat, bearer, codecs)
    }
    clearTimeout(seat.away)
    seat.conn = conn
    seat.needKey = true
    conn.send({ type: 'game-state', phase: seat.phase })
    for (const known of [seat.video, seat.audio, seat.dialog]) if (known) conn.send(known)
    seat.page?.keyPicture()
  }

  private async open(seat: Seat, bearer: string, codecs: readonly GameCodec[]) {
    const current = () => this.seats.get(seat.actorId) === seat
    const fail = () => {
      if (!current()) return
      seat.phase = 'failed'
      seat.page?.close(); seat.page = undefined
      this.tell(seat, { type: 'game-state', phase: 'failed' })
    }
    try {
      const page = await this.host.open(seat.game, bearer, codecs, {
        playing: () => { if (current()) { seat.phase = 'playing'; this.tell(seat, { type: 'game-state', phase: 'playing' }) } },
        video: config => { if (current()) { seat.needKey = true; seat.video = this.tell(seat, { type: 'game-video', ...config }) } },
        audio: config => { if (current()) seat.audio = this.tell(seat, { type: 'game-audio', ...config }) },
        dialog: (message, choice) => { if (current()) { const event = this.tell(seat, { type: 'game-dialog', message, choice }); seat.dialog = message === null ? undefined : event } },
        frame: frame => { if (current()) this.deliver(seat, frame) },
        ended: fail,
      })
      if (!current() || seat.phase === 'failed') page.close()
      else seat.page = page
    } catch { fail() }
  }
  /** Sends what the browser reported, checked as the client will check it. */
  private tell(seat: Seat, event: GameEvent): GameEvent | undefined {
    try { parseGameEvent(event) } catch { return undefined }
    seat.conn?.send(event)
    return event
  }

  private deliver(seat: Seat, frame: GameFrame) {
    const conn = seat.conn
    if (!conn) return
    if (conn.buffered() > GAME_BACKLOG) { if (frame.kind === 'video' && !seat.needKey) { seat.needKey = true; seat.page?.keyPicture() } return }
    if (frame.kind === 'video') {
      if (seat.needKey && !frame.key) return
      seat.needKey = false
    }
    conn.sendFrame(encodeGameFrame(frame))
  }

  /** False when the connection has no game, or sends more than anyone's hands could. */
  command(conn: GameConnection, command: GameCommand): boolean {
    const seat = this.seats.get(conn.actorId)
    if (seat?.conn !== conn) return false
    const second = Math.floor(Date.now() / 1000)
    if (second !== seat.second) { seat.second = second; seat.inputs = 0 }
    if (++seat.inputs > 600) return false
    if (seat.inputs > 150 && command.type === 'move') return true
    if (command.type === 'refresh') { seat.needKey = true; seat.page?.keyPicture() }
    else seat.page?.input(command)
    return true
  }

  /** The connection closed; its game waits a while for it. */
  leave(conn: GameConnection) {
    const seat = this.seats.get(conn.actorId)
    if (seat?.conn !== conn) return
    seat.conn = undefined
    seat.away = setTimeout(() => this.clear(seat), this.graceMs)
    seat.away.unref()
  }
  /** Gets up from the table: the page closes now. */
  end(conn: GameConnection) {
    const seat = this.seats.get(conn.actorId)
    if (seat?.conn === conn) this.clear(seat)
  }
  /** The account may no longer play. */
  deny(actorId: number) {
    const seat = this.seats.get(actorId)
    if (!seat) return
    seat.conn?.send({ type: 'game-ended', reason: 'denied' })
    seat.conn?.close()
    this.clear(seat)
  }
  private clear(seat: Seat) {
    clearTimeout(seat.away)
    seat.page?.close()
    seat.page = undefined
    if (this.seats.get(seat.actorId) === seat) this.seats.delete(seat.actorId)
  }
  shutdown() {
    for (const seat of [...this.seats.values()]) {
      seat.conn?.send({ type: 'game-ended', reason: 'host-stopped' })
      seat.conn?.close()
      this.clear(seat)
    }
    this.host.close()
  }
}
