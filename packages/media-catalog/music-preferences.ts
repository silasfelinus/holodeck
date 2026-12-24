import { mkdir, open, rename, unlink, lstat } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from './delivery.ts'

export type AccountMusicPreferences = { volume: number; muted: boolean; shuffle: boolean; repeat: 'off' | 'track' | 'queue'
  /** Seconds one track is laid over the next, 0 for none. */
  crossfade: number
  /** Bring every track to the same loudness. */
  even: boolean }
export type PreferenceSnapshot = { version: 1; revision: number; preferences: AccountMusicPreferences }
export type PreferenceUpdate = { baseRevision: number; preferences: AccountMusicPreferences }
const MAX_BYTES = 1024
const MAX_REVISION = Number.MAX_SAFE_INTEGER
const code = (error: unknown) => (error as NodeJS.ErrnoException)?.code
export const MAX_CROSSFADE = 12
const defaults: AccountMusicPreferences = { volume: 0.5, muted: false, shuffle: false, repeat: 'off', crossfade: 4, even: true }
function exact(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key)))
    throw Error('Invalid preference fields')
  return value as Record<string, unknown>
}
function revision(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value >= MAX_REVISION)
    throw Error('Invalid preference revision')
  return value
}
export function parseMusicPreferences(value: unknown): AccountMusicPreferences {
  // Settings saved before there was a crossfade have the first four only.
  const given = value && typeof value === 'object' && !Array.isArray(value) ? { crossfade: defaults.crossfade, even: defaults.even, ...value } : value
  const row = exact(given, ['volume', 'muted', 'shuffle', 'repeat', 'crossfade', 'even'])
  if (typeof row.volume !== 'number' || !Number.isFinite(row.volume) || row.volume < 0 || row.volume > 1 ||
      typeof row.muted !== 'boolean' || typeof row.shuffle !== 'boolean' ||
      (row.repeat !== 'off' && row.repeat !== 'track' && row.repeat !== 'queue')) throw Error('Invalid music preferences')
  if (typeof row.crossfade !== 'number' || !Number.isInteger(row.crossfade) || row.crossfade < 0 || row.crossfade > MAX_CROSSFADE ||
      typeof row.even !== 'boolean') throw Error('Invalid music preferences')
  return { volume: row.volume, muted: row.muted, shuffle: row.shuffle, repeat: row.repeat, crossfade: row.crossfade, even: row.even }
}
export function parsePreferenceUpdate(value: unknown): PreferenceUpdate {
  const row = exact(value, ['baseRevision', 'preferences'])
  return { baseRevision: revision(row.baseRevision), preferences: parseMusicPreferences(row.preferences) }
}
export function parsePreferenceSnapshot(value: unknown): PreferenceSnapshot {
  const row = exact(value, ['version', 'revision', 'preferences'])
  if (row.version !== 1) throw Error('Unsupported preference version')
  return { version: 1, revision: revision(row.revision), preferences: parseMusicPreferences(row.preferences) }
}
export class PreferenceConflict extends Error {}

export class MusicPreferenceStore {
  readonly #root: string
  readonly #pending = new Map<number, Promise<unknown>>()
  constructor(root: string) {
    if (!root.trim()) throw Error('Private storage required')
    this.#root = join(resolve(root), '.music-preferences')
  }
  #file(actorId: number) {
    if (!Number.isSafeInteger(actorId) || actorId <= 0) throw new MediaAccessError()
    return join(this.#root, String(actorId) + '.json')
  }
  async #read(actorId: number): Promise<PreferenceSnapshot> {
    const path = this.#file(actorId)
    try {
      const root = await lstat(this.#root)
      if (!root.isDirectory() || root.isSymbolicLink()) throw Error('Invalid preference storage')
      const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        const stat = await handle.stat()
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_BYTES) throw Error('Invalid preference storage')
        const bytes = Buffer.alloc(stat.size + 1)
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)
        if (bytesRead !== stat.size) throw Error('Invalid preference storage')
        return parsePreferenceSnapshot(JSON.parse(bytes.subarray(0, bytesRead).toString('utf8')))
      } finally { await handle.close() }
    } catch (error) {
      if (code(error) === 'ENOENT') return { version: 1, revision: 0, preferences: { ...defaults } }
      throw error
    }
  }
  async #write(actorId: number, snapshot: PreferenceSnapshot) {
    const bytes = Buffer.from(JSON.stringify(snapshot) + '\n')
    if (bytes.length > MAX_BYTES) throw Error('Preference storage exceeds budget')
    await mkdir(this.#root, { recursive: true, mode: 0o700 })
    const stat = await lstat(this.#root)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Invalid preference storage')
    const temp = join(this.#root, '.pending-' + randomUUID())
    const handle = await open(temp, 'wx', 0o600)
    try {
      try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
      await rename(temp, this.#file(actorId))
    } finally { await unlink(temp).catch(() => {}) }
  }
  async load(actorId: number) { return this.#read(actorId) }
  async save(actorId: number, input: PreferenceUpdate): Promise<PreferenceSnapshot> {
    this.#file(actorId)
    const update = parsePreferenceUpdate(input)
    const previous = this.#pending.get(actorId) ?? Promise.resolve()
    const work = previous.catch(() => {}).then(async () => {
      const current = await this.#read(actorId)
      if (current.revision !== update.baseRevision) throw new PreferenceConflict()
      const snapshot = parsePreferenceSnapshot({ version: 1, revision: current.revision + 1, preferences: update.preferences })
      await this.#write(actorId, snapshot)
      return snapshot
    })
    this.#pending.set(actorId, work)
    try { return await work } finally { if (this.#pending.get(actorId) === work) this.#pending.delete(actorId) }
  }
}
