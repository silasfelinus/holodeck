import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { roomIdentifier, SceneError } from '../../packages/scene-protocol/index.ts'
import { chatText } from '../../packages/scene-protocol/chat.ts'

export function guestbookPlace(value: unknown): 'holodeck' | 'superfamous' {
  if (value === 'holodeck' || value === 'superfamous') return value
  throw new SceneError('invalid', 'Unknown guestbook')
}
type Sign = { id: string; author: number; text: string; at: number; removed?: true }
const limit = 2000
function validSign(row: Sign) {
  return row && /^[0-9a-f-]{36}$/.test(row.id) && Number.isSafeInteger(row.author) &&
    row.author > 0 && Number.isSafeInteger(row.at) && row.at > 0 && (row.removed === true ? row.text === '' : chatText(row.text) === row.text)
}

export class Guestbooks {
  private readonly root: string
  constructor(root: string) { this.root = root }
  private file(room: string, place: unknown) {
    return join(this.root, roomIdentifier(room), 'guestbook-' + guestbookPlace(place) + '.json')
  }
  private async read(file: string): Promise<Sign[]> {
    let content: Buffer
    try { content = await readFile(file) }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error }
    try {
      if (content.length > 5 * 1024 * 1024) throw Error()
      const stored = JSON.parse(content.toString('utf8'))
      if (stored.version !== 1 || !Array.isArray(stored.entries) || stored.entries.length > limit ||
          !stored.entries.every(validSign)) throw Error()
      return stored.entries
    } catch { throw new SceneError('corrupt', 'Invalid guestbook') }
  }
  async page(room: string, place: unknown, before?: unknown) {
    const entries = await this.read(this.file(room, place))
    const end = before === undefined ? entries.length : entries.findIndex(row => row.id === before)
    if (end < 0) throw new SceneError('invalid', 'Unknown page cursor')
    const visible = entries.slice(0, end).filter(row => !row.removed)
    const start = Math.max(0, visible.length - 40)
    return { entries: visible.slice(start), before: start ? visible[start]!.id : null }
  }
  // Caller must hold the room service's room lock.
  async sign(room: string, place: unknown, actor: number, body: unknown, now = Date.now()) {
    const file = this.file(room, place)
    let text: string
    try {
      text = chatText(body)
      if (/[\u202a-\u202e\u2066-\u2069]/u.test(text)) throw Error()
    } catch { throw new SceneError('invalid', 'Invalid guestbook text') }
    const entries = await this.read(file)
    if (entries.length >= limit) throw new SceneError('unavailable', 'Guestbook is full')
    if (entries.some(row => row.author === actor && now - row.at < 10000))
      throw new SceneError('conflict', 'Wait before signing again')
    const entry = { id: randomUUID(), author: actor, text, at: now }
    await this.write(room, file, [...entries, entry])
    return entry
  }
  async remove(room: string, place: unknown, actor: number, owner: boolean, id: unknown) {
    const file = this.file(room, place)
    const entries = await this.read(file)
    const entry = entries.find(row => row.id === id && !row.removed)
    if (!entry || (!owner && entry.author !== actor)) throw new SceneError('not-found', 'Entry unavailable')
    await this.write(room, file, entries.map(row => row.id === id ? { ...row, text: '', removed: true } : row))
  }
  private async write(room: string, file: string, entries: Sign[]) {
    await mkdir(join(this.root, room), { recursive: true, mode: 0o700 })
    const pending = file + '.pending-' + randomUUID()
    const handle = await open(pending, 'wx', 0o600)
    try {
      try { await handle.writeFile(JSON.stringify({ version: 1, entries })); await handle.sync() }
      finally { await handle.close() }
      await rename(pending, file)
    } finally { await unlink(pending).catch(() => {}) }
  }
}
