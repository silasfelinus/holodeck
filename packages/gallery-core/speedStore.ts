// The speed tests an account has run (t-032 Phase 5), newest first, kept on
// the room service so that a test made in the headset can be read and copied
// at the desk. Counts and times only: parseSpeedResult accepts nothing else.
// The music worlds' tests (resonance-worlds t-025) are kept the same way in a
// folder of their own.
import { mkdir, open, rename, unlink, lstat } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from '../media-catalog/delivery.ts'
import { exact } from './screens.ts'
import { parseSpeedResult } from './speedTest.ts'
import type { SpeedResult } from './speedTest.ts'

export const MAX_SPEED_RESULTS = 12
const MAX_BYTES = 256 * 1024

type Kept = { id: string; at: string }
export class SpeedResultStore<T extends Kept = SpeedResult> {
  readonly #root: string
  readonly #parse: (value: unknown) => T
  readonly #pending = new Map<number, Promise<unknown>>()
  constructor(root: string, folder = '.gallery-speed-tests', parse: (value: unknown) => T = parseSpeedResult as unknown as (value: unknown) => T) {
    if (!root.trim()) throw Error('Private storage required')
    this.#root = join(resolve(root), folder); this.#parse = parse
  }
  #file(actorId: number) {
    if (!Number.isSafeInteger(actorId) || actorId <= 0) throw new MediaAccessError()
    return join(this.#root, String(actorId) + '.json')
  }
  async load(actorId: number): Promise<T[]> {
    const path = this.#file(actorId)
    try {
      const root = await lstat(this.#root)
      if (!root.isDirectory() || root.isSymbolicLink()) throw Error('Invalid gallery storage')
      const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        const stat = await handle.stat()
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_BYTES) throw Error('Invalid gallery storage')
        const row = exact(JSON.parse(await handle.readFile('utf8')), ['version', 'results'], 'speed tests')
        if (row.version !== 1 || !Array.isArray(row.results)) throw Error('Invalid gallery storage')
        // A step that was renamed since makes an old result unreadable: leave it out, keep the rest.
        return row.results.slice(0, MAX_SPEED_RESULTS).flatMap(r => { try { return [this.#parse(r)] } catch { return [] } })
      } finally { await handle.close() }
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return []
      throw error
    }
  }
  /** Add a result, or replace the one with its id: a test is saved again as it goes on. */
  async save(actorId: number, input: unknown): Promise<T[]> {
    const path = this.#file(actorId), result = this.#parse(input), previous = this.#pending.get(actorId) ?? Promise.resolve()
    const work = previous.catch(() => {}).then(async () => {
      const results = [result, ...(await this.load(actorId)).filter(r => r.id !== result.id)].sort((a, b) => a.at < b.at ? 1 : -1).slice(0, MAX_SPEED_RESULTS)
      const bytes = Buffer.from(JSON.stringify({ version: 1, results }) + '\n')
      if (bytes.length > MAX_BYTES) throw Error('Speed tests exceed budget')
      await mkdir(this.#root, { recursive: true, mode: 0o700 })
      const stat = await lstat(this.#root)
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Invalid gallery storage')
      const temp = join(this.#root, '.pending-' + randomUUID()), handle = await open(temp, 'wx', 0o600)
      try {
        try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
        await rename(temp, path)
      } finally { await unlink(temp).catch(() => {}) }
      return results
    })
    this.#pending.set(actorId, work)
    try { return await work } finally { if (this.#pending.get(actorId) === work) this.#pending.delete(actorId) }
  }
}
