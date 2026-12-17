// Local, private, append-only checkpoint journal. Uses the existing scene
// store's exclusive hard-link publication pattern, not a second world log.
// The caller must supply a trusted dedicated directory and verified checkpoints.
import { randomUUID } from 'node:crypto'
import { link, mkdir, open, readFile, readdir, unlink } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { SceneError } from '../scene-protocol/index.ts'
import { parseCheckpoint, parseRoomWorldBinding } from './session.ts'
import type { Checkpoint, CheckpointStore, RoomWorldBinding } from './session.ts'

type RecordV1 = {
  schemaVersion: 1
  binding: RoomWorldBinding
  generation: number
  previous: Checkpoint | null
  checkpoint: Checkpoint
}
const MAX_BYTES = 2048
const MAX_RECORDS = 4096
const fail = (code: SceneError['code'], message: string): never => { throw new SceneError(code, message) }
const errno = (error: unknown) => (error as NodeJS.ErrnoException)?.code
function same(a: Checkpoint | null, b: Checkpoint | null) {
  return a === null || b === null ? a === b :
    a.world === b.world && a.seq === b.seq && a.head === b.head
}
function sameBinding(a: RoomWorldBinding, b: RoomWorldBinding) {
  return a.roomId === b.roomId && a.world === b.world &&
    a.sequencerKey === b.sequencerKey && a.authority === b.authority
}

export class CheckpointJournal implements CheckpointStore {
  readonly #binding: Readonly<RoomWorldBinding>
  readonly #dir: string
  constructor(root: string, binding: RoomWorldBinding) {
    const b = parseRoomWorldBinding(binding)
    if (!root.trim() || b.authority !== 'eidoverse') fail('invalid', 'Trusted Eidoverse checkpoint directory required')
    this.#binding = Object.freeze(b)
    // One room cannot silently acquire another world or key in the same journal.
    this.#dir = join(resolve(root), b.roomId)
  }
  async #latest(): Promise<RecordV1 | null> {
    let files: string[]
    try { files = await readdir(this.#dir) }
    catch (error) { if (errno(error) === 'ENOENT') return null; throw error }
    const generations = files.filter(n => /^[1-9]\d*\.json$/.test(n))
      .map(n => Number(n.slice(0, -5))).sort((a, b) => a - b)
    if (generations.length > MAX_RECORDS ||
        generations.some((n, i) => !Number.isSafeInteger(n) || n !== i + 1)) {
      fail('corrupt', 'Invalid or incomplete checkpoint history')
    }
    let previous: RecordV1 | null = null
    for (const generation of generations) {
      try {
        const bytes = await readFile(join(this.#dir, generation + '.json'))
        if (bytes.length > MAX_BYTES) fail('corrupt', 'Checkpoint record exceeds byte budget')
        const raw = JSON.parse(bytes.toString('utf8'))
        if (!raw || Object.keys(raw).length !== 5 || raw.schemaVersion !== 1 ||
            raw.generation !== generation) fail('corrupt', 'Invalid checkpoint record')
        const binding = parseRoomWorldBinding(raw.binding)
        const checkpoint = parseCheckpoint(raw.checkpoint)
        const parent = raw.previous === null ? null : parseCheckpoint(raw.previous)
        if (!sameBinding(binding, this.#binding) ||
            checkpoint.world !== binding.world ||
            !same(parent, previous?.checkpoint ?? null) ||
            (parent && checkpoint.seq <= parent.seq)) {
          fail('corrupt', 'Checkpoint history binding or continuity mismatch')
        }
        previous = { schemaVersion: 1, binding, generation, previous: parent, checkpoint }
      } catch (error) {
        if (error instanceof SceneError && error.code === 'corrupt') throw error
        fail('corrupt', 'Invalid stored checkpoint')
      }
    }
    return previous
  }
  async read(): Promise<Checkpoint | null> {
    const latest = await this.#latest()
    return latest ? { ...latest.checkpoint } : null
  }
  async compareAndAdvance(expected: Checkpoint | null, proposed: Checkpoint): Promise<void> {
    const next = parseCheckpoint(proposed)
    const prior = expected === null ? null : parseCheckpoint(expected)
    const latest = await this.#latest()
    const current = latest?.checkpoint ?? null
    if (next.world !== this.#binding.world || (prior && prior.world !== next.world)) {
      fail('conflict', 'Checkpoint world mismatch')
    }
    if (!same(current, prior)) fail('conflict', 'Checkpoint advanced during admission; retry')
    if (same(current, next)) return
    if (current && next.seq <= current.seq) fail('conflict', 'Checkpoint rollback or conflicting head')
    const generation = (latest?.generation ?? 0) + 1
    if (generation > MAX_RECORDS) fail('unavailable', 'Checkpoint journal capacity reached')
    const record: RecordV1 = {
      schemaVersion: 1, binding: { ...this.#binding }, generation, previous: current, checkpoint: next,
    }
    const bytes = Buffer.from(JSON.stringify(record) + '\n')
    if (bytes.length > MAX_BYTES) fail('invalid', 'Checkpoint record exceeds byte budget')
    await mkdir(this.#dir, { recursive: true, mode: 0o700 })
    const pending = join(this.#dir, '.pending-' + randomUUID())
    const handle = await open(pending, 'wx', 0o600)
    try {
      try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
      try { await link(pending, join(this.#dir, generation + '.json')) }
      catch (error) {
        if (errno(error) === 'EEXIST') fail('conflict', 'Checkpoint advanced during admission; retry')
        throw error
      }
    } finally { await unlink(pending).catch(() => {}) }
  }
}
