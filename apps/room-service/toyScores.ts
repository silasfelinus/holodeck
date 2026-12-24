// The best with each item of the Assets tab, for everybody in one room (Conductor
// holodeck/t-158): three letters, a score and how far it went, ten for each. Who made a
// row is kept with it and never told. Scores are made in the browser and taken at its
// word, as in any arcade among friends: they are for bragging and open nothing.
import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { roomIdentifier, SceneError } from '../../packages/scene-protocol/index.ts'
import { ITEM_ORDER, isItem } from '../../packages/toys/items.ts'
import type { ItemId } from '../../packages/toys/items.ts'
import { BOARD_SIZE, isRow, ranked } from '../../packages/toys/scores.ts'
import type { Row } from '../../packages/toys/scores.ts'

type Kept = Row & { author: number; run: string; at: number }
type Boards = Partial<Record<ItemId, Kept[]>>
const isRun = (run: unknown): run is string => typeof run === 'string' && /^[0-9a-f-]{36}$/.test(run)
const isKept = (row: Kept) => isRow(row) && isRun(row.run) && Number.isSafeInteger(row.author) && row.author > 0 && Number.isSafeInteger(row.at) && row.at > 0
/** Seconds between two games of one person: no horde is over sooner. */
const REST = 3

export class ToyBoards {
  private readonly root: string
  constructor(root: string) { this.root = root }
  private file(room: string) { return join(this.root, roomIdentifier(room), 'toy-scores.json') }
  private async load(room: string): Promise<Boards> {
    let content: string
    try { content = await readFile(this.file(room), 'utf8') }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}; throw error }
    try {
      const { version, boards } = JSON.parse(content) as { version: unknown; boards: Boards }
      if (version !== 1 || !boards || typeof boards !== 'object' || !Object.entries(boards).every(([id, rows]) => isItem(id) && Array.isArray(rows) && rows.length <= BOARD_SIZE && rows.every(isKept))) throw Error()
      return boards
    } catch { throw new SceneError('corrupt', 'Invalid scores') }
  }
  private told(boards: Boards): Record<ItemId, Row[]> { return Object.fromEntries(ITEM_ORDER.map(id => [id, (boards[id] ?? []).map(({ who, score, wave }) => ({ who, score, wave }))])) as Record<ItemId, Row[]> }
  async read(room: string) { return this.told(await this.load(room)) }
  /** The same `run` again, by the same person, takes the place of what it was: they may have changed their letters. Caller must hold the room service's room lock. */
  async add(room: string, actor: number, item: unknown, run: unknown, row: unknown, now = Date.now()) {
    if (!isItem(item) || !isRun(run) || !isRow(row)) throw new SceneError('invalid', 'Invalid score')
    const boards = await this.load(room), rows = boards[item] ?? [], again = rows.some(one => one.run === run && one.author === actor)
    if (!again && ITEM_ORDER.some(id => boards[id]?.some(one => one.author === actor && now - one.at < REST * 1000))) throw new SceneError('conflict', 'Wait before the next score')
    const { who, score, wave } = row, kept: Kept = { who, score, wave, author: actor, run, at: now }
    boards[item] = ranked([...rows.filter(one => one.run !== run || one.author !== actor), kept]) as Kept[]
    await this.save(room, boards)
    return this.told(boards)
  }
  private async save(room: string, boards: Boards) {
    await mkdir(join(this.root, roomIdentifier(room)), { recursive: true, mode: 0o700 })
    const file = this.file(room), pending = file + '.pending-' + randomUUID(), handle = await open(pending, 'wx', 0o600)
    try {
      try { await handle.writeFile(JSON.stringify({ version: 1, boards })); await handle.sync() } finally { await handle.close() }
      await rename(pending, file)
    } finally { await unlink(pending).catch(() => {}) }
  }
}
