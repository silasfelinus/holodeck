// Leaderboards that last, for any game in Holodeck: one file a game in each room,
// in the room store. A board keeps the best of every person, or of every pair, and
// is only ever shown to people who may be in that room. Whether a result is true is
// for the game to find out before it comes here (hunt-hall.ts does so for Finders
// Keepers). Whoever wants no part of it is taken off, and stays off.
import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { roomIdentifier, SceneError } from '../../packages/scene-protocol/index.ts'

/** `who`: one account, or everybody who did it together. `detail` is the game's own: small, and shown along with it. */
export type GameRecord<D> = { who: number[]; names: string[]; points: number; at: number; detail: D }
export type Placed<D> = GameRecord<D> & { rank: number }
type Book<D> = { version: 1; unlisted: number[]; boards: Record<string, GameRecord<D>[]> }
const MOST_ROWS = 200, MOST_BOARDS = 200, MOST_BYTES = 8 * 1024 * 1024
const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((n, i) => n === b[i])
const order = <D>(a: GameRecord<D>, b: GameRecord<D>) => b.points - a.points || a.at - b.at

export class GameRecords<D> {
  private readonly root: string
  private readonly game: string
  /** Nothing is written over something else that is still being written. */
  private readonly queues = new Map<string, Promise<unknown>>()
  constructor(root: string, game: string) {
    if (!/^[a-z][a-z-]{1,30}$/.test(game)) throw new SceneError('invalid', 'Invalid game')
    this.root = root; this.game = game
  }
  private file(room: string) { return join(this.root, roomIdentifier(room), 'records-' + this.game + '.json') }
  private async read(room: string): Promise<Book<D>> {
    let bytes: Buffer
    try { bytes = await readFile(this.file(room)) }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { version: 1, unlisted: [], boards: {} }; throw error }
    try {
      const book = JSON.parse(bytes.toString('utf8')) as Book<D>
      if (bytes.length > MOST_BYTES || book.version !== 1 || !Array.isArray(book.unlisted) || !book.boards || typeof book.boards !== 'object') throw Error()
      for (const rows of Object.values(book.boards)) if (!Array.isArray(rows) || !rows.every(r => Array.isArray(r.who) && r.who.length > 0 && r.who.every(Number.isSafeInteger) && Array.isArray(r.names) && Number.isSafeInteger(r.points) && Number.isSafeInteger(r.at))) throw Error()
      return book
    } catch { throw new SceneError('corrupt', 'Invalid game records') }
  }
  /** As it is once everything asked for before now has been written. */
  private async settled(room: string) { await this.queues.get(room)?.catch(() => {}); return this.read(room) }
  private async write(room: string, book: Book<D>) {
    const file = this.file(room), pending = file + '.pending-' + randomUUID()
    await mkdir(join(this.root, room), { recursive: true, mode: 0o700 })
    const handle = await open(pending, 'wx', 0o600)
    try {
      try { await handle.writeFile(JSON.stringify(book)); await handle.sync() } finally { await handle.close() }
      await rename(pending, file)
    } finally { await unlink(pending).catch(() => {}) }
  }
  private change<T>(room: string, act: (book: Book<D>) => { value: T; changed: boolean }): Promise<T> {
    const next = (this.queues.get(room) ?? Promise.resolve()).catch(() => {}).then(async () => {
      const book = await this.read(room), { value, changed } = act(book)
      if (changed) await this.write(room, book)
      return value
    })
    this.queues.set(room, next)
    void next.catch(() => {}).finally(() => { if (this.queues.get(room) === next) this.queues.delete(room) })
    return next
  }

  /** Keeps a result if it is the best yet of whoever it is. Null when one of them is not to be on any board. */
  add(room: string, board: string, { who, names, points, at, detail }: GameRecord<D>): Promise<{ best: boolean } | null> {
    // The same two are the same pair, whichever of them opened it.
    const people = who.map((id, i) => ({ id, name: names[i] ?? '' })).sort((a, b) => a.id - b.id), row: GameRecord<D> = { who: people.map(p => p.id), names: people.map(p => p.name), points, at, detail }
    return this.change<{ best: boolean } | null>(room, book => {
      if (row.who.some(id => book.unlisted.includes(id))) return { value: null, changed: false }
      const rows = Object.hasOwn(book.boards, board) ? book.boards[board]! : Object.keys(book.boards).length < MOST_BOARDS ? book.boards[board] = [] : null
      if (!rows) throw new SceneError('conflict', 'Too many boards')
      const old = rows.findIndex(r => same(r.who, row.who))
      if (old >= 0 && rows[old]!.points >= points) return { value: { best: false }, changed: false }
      if (old >= 0) rows.splice(old, 1)
      rows.push(row); rows.sort(order); rows.length = Math.min(rows.length, MOST_ROWS)
      return { value: { best: true }, changed: true }
    })
  }
  /** A board as somebody may see it: only rows of people for whom `may` is true. Those who are level share a rank. */
  async board(room: string, board: string, may: (account: number) => boolean): Promise<Placed<D>[]> {
    const book = await this.settled(room), rows = (Object.hasOwn(book.boards, board) ? book.boards[board]! : []).filter(row => row.who.every(may)).sort(order)
    let rank = 0
    return rows.map((row, i) => { if (!i || row.points !== rows[i - 1]!.points) rank = i + 1; return { ...row, rank } })
  }
  async listed(room: string, account: number) { return !(await this.settled(room)).unlisted.includes(account) }
  /** Off every board of this game, with everything that was there, or free to be on them again. */
  list(room: string, account: number, on: boolean): Promise<void> {
    return this.change(room, book => {
      const off = book.unlisted.includes(account)
      if (off !== on) return { value: undefined, changed: false }
      book.unlisted = on ? book.unlisted.filter(id => id !== account) : [...book.unlisted, account]
      if (!on) for (const [key, rows] of Object.entries(book.boards)) book.boards[key] = rows.filter(row => !row.who.includes(account))
      return { value: undefined, changed: true }
    })
  }
}
