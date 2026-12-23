// The layout of one account's own instruments on the Band Stage, kept on the
// room service host (owner direction 2026-12-23). One small JSON file per
// account in the service's private storage, written atomically; the last
// headset to change it wins. It holds places, angles and sizes only.
import { lstat, mkdir, open, rename, unlink } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from '../media-catalog/delivery.ts'
import { parseRig } from './rig.ts'
import type { Rig } from './rig.ts'

export type SavedRigFile = { rig: Rig; savedAt: string; lined: { drums: boolean; keys: boolean } }
const MAX_FILE_BYTES = 16 * 1024

function exact(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) throw Error('Invalid rig')
  return value as Record<string, unknown>
}
export function parseSavedRig(value: unknown): SavedRigFile {
  const row = exact(value, ['rig', 'savedAt', 'lined']), lined = exact(row.lined, ['drums', 'keys'])
  if (typeof row.savedAt !== 'string' || row.savedAt.length > 30 || Number.isNaN(Date.parse(row.savedAt)) || typeof lined.drums !== 'boolean' || typeof lined.keys !== 'boolean') throw Error('Invalid rig')
  return { rig: parseRig(row.rig), savedAt: new Date(row.savedAt).toISOString(), lined: { drums: lined.drums, keys: lined.keys } }
}

export class BandRigStore {
  readonly #root: string
  constructor(root: string) {
    if (!root.trim()) throw Error('Private storage required')
    this.#root = join(resolve(root), '.band-rigs')
  }
  #file(actorId: number) {
    if (!Number.isSafeInteger(actorId) || actorId <= 0) throw new MediaAccessError()
    return join(this.#root, String(actorId) + '.json')
  }
  async #folder() {
    const stat = await lstat(this.#root)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Invalid rig storage')
  }
  async load(actorId: number): Promise<SavedRigFile | null> {
    const path = this.#file(actorId)
    try {
      await this.#folder()
      const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        const stat = await handle.stat()
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_FILE_BYTES) throw Error('Invalid rig storage')
        return parseSavedRig(JSON.parse(await handle.readFile('utf8')))
      } finally { await handle.close() }
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return null
      throw error
    }
  }
  async save(actorId: number, input: SavedRigFile) {
    const path = this.#file(actorId), saved = parseSavedRig(input)
    await mkdir(this.#root, { recursive: true, mode: 0o700 })
    await this.#folder()
    const temp = join(this.#root, '.pending-' + randomUUID())
    const handle = await open(temp, 'wx', 0o600)
    try {
      try { await handle.writeFile(JSON.stringify(saved) + '\n'); await handle.sync() } finally { await handle.close() }
      await rename(temp, path)
    } finally { await unlink(temp).catch(() => {}) }
  }
}
