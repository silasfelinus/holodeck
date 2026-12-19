// Local append-only snapshot store; callers supply authenticated actor and
// a fail-closed catalog authorization callback. No network or production writes.
import { createHash, randomUUID } from 'node:crypto'
import { link, mkdir, open, readFile, readdir, unlink } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseDraft, parseRevision, parseSnapshot, references, roomIdentifier, roomRole, SceneError } from './index.ts'
import type { Reference, Snapshot } from './index.ts'

import { parseInstanceBinding, parseManifestation } from './manifestation.ts'
import type { InstanceBinding, Manifestation } from './manifestation.ts'

export type StoredManifestation = {
  schemaVersion: 1
  roomRevision: number
  authoredBy: number
  manifestation: Manifestation
}

export type SharedBindingRecord = {
  schemaVersion: 1
  generation: number
  baseRoomRevision: number
  binding: InstanceBinding
}

function manifestationId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(value)) fail('invalid', 'Invalid manifestation ID')
  return value
}
function positiveRevision(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) fail('invalid', 'Invalid revision')
  return value
}

type Authorize = (actor: number, reference: Reference) => Promise<boolean>
const MAX_BYTES = 1024 * 1024
function code(err: unknown) { return (err as NodeJS.ErrnoException)?.code }
function fail(code: SceneError['code'], message: string): never { throw new SceneError(code, message) }

export class SceneStore {
  readonly root: string
  readonly authorize: Authorize
  constructor(root: string, authorize: Authorize) {
    if (!root.trim() || typeof authorize !== 'function') fail('invalid', 'Storage and catalog authorization required')
    this.root = resolve(root)
    this.authorize = authorize
  }
  async #checkReferences(snapshot: Snapshot, actor: number) {
    for (const ref of references(snapshot)) {
      if (await this.authorize(actor, ref) !== true) fail('forbidden', 'Catalog reference not authorized')
    }
  }
  #dir(id: string) { return join(this.root, roomIdentifier(id)) }
  #file(id: string, rev: number) { return join(this.#dir(id), String(rev) + '.json') }
  async #load(id: string, revision: number): Promise<Snapshot> {
    try {
      const bytes = await readFile(this.#file(id, revision))
      if (bytes.length > MAX_BYTES) fail('corrupt', 'Snapshot too large')
      const snapshot = parseSnapshot(JSON.parse(bytes.toString('utf8')))
      if (snapshot.roomId !== id || snapshot.revision !== revision) fail('corrupt', 'Snapshot identity mismatch')
      return snapshot
    } catch (error) {
      if (code(error) === 'ENOENT') fail('not-found', 'Room revision not found')
      if (error instanceof SceneError && error.code === 'corrupt') throw error
      fail('corrupt', 'Invalid stored snapshot')
    }
  }
  async #latest(id: string): Promise<Snapshot> {
    let names: string[]
    try { names = await readdir(this.#dir(id)) }
    catch (error) { if (code(error) === 'ENOENT') fail('not-found', 'Room not found'); throw error }
    const revisions = names.filter(name => /^[1-9]\d*\.json$/.test(name))
      .map(name => Number(name.slice(0, -5))).sort((a, b) => a - b)
    if (!revisions.length) fail('not-found', 'Room not found')
    if (revisions.some((rev, i) => !Number.isSafeInteger(rev) || rev !== i + 1)) fail('corrupt', 'Incomplete revision history')
    return this.#load(id, revisions[revisions.length - 1]!)
  }
  async #publishRecord(dir: string, filename: string, value: unknown) {
    const bytes = Buffer.from(JSON.stringify(value) + '\n')
    if (bytes.length > MAX_BYTES) fail('invalid', 'Snapshot exceeds byte budget')
    await mkdir(dir, { recursive: true, mode: 0o700 })
    const pending = join(dir, '.pending-' + randomUUID())
    const handle = await open(pending, 'wx', 0o600)
    try {
      try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
      // Hard link publishes complete bytes without replacing an existing revision.
      // A second process using the same base loses this exclusive race.
      try { await link(pending, join(dir, filename)) }
      catch (error) { if (code(error) === 'EEXIST') fail('conflict', 'Revision changed'); throw error }
    } finally { await unlink(pending).catch(() => {}) }
  }
  async #publish(snapshot: Snapshot) {
    await this.#publishRecord(this.#dir(snapshot.roomId), snapshot.revision + '.json', snapshot)
    return snapshot
  }
  #manifestationDir(roomId: string, id: string) {
    // Hash the validated ID: case-sensitive identity also on Windows filesystems.
    return join(this.#dir(roomId), 'manifestations', createHash('sha256').update(manifestationId(id)).digest('hex'))
  }
  async #manifestationRevisions(roomId: string, id: string): Promise<number[]> {
    return this.#revisionsAt(this.#manifestationDir(roomId, id))
  }
  async #revisionsAt(dir: string): Promise<number[]> {
    let names: string[]
    try { names = await readdir(dir) }
    catch (error) { if (code(error) === 'ENOENT') return []; throw error }
    const revisions = names.filter(n => /^[1-9]\d*\.json$/.test(n))
      .map(n => Number(n.slice(0, -5))).sort((a, b) => a - b)
    if (revisions.some((n, i) => !Number.isSafeInteger(n) || n !== i + 1)) fail('corrupt', 'Incomplete manifestation history')
    return revisions
  }
  async #loadManifestation(roomId: string, id: string, revision: number): Promise<StoredManifestation> {
    const record = await this.#loadManifestationAt(roomId, this.#manifestationDir(roomId, id), revision)
    if (record.manifestation.id !== id) fail('corrupt', 'Manifestation identity mismatch')
    return record
  }
  async #loadManifestationAt(roomId: string, dir: string, revision: number): Promise<StoredManifestation> {
    try {
      const bytes = await readFile(join(dir, revision + '.json'))
      if (bytes.length > MAX_BYTES) fail('corrupt', 'Manifestation record too large')
      const row = JSON.parse(bytes.toString('utf8'))
      if (!row || Object.keys(row).length !== 4 || row.schemaVersion !== 1) fail('corrupt', 'Invalid manifestation record')
      const m = parseManifestation(row.manifestation)
      if (m.roomId !== roomId || this.#manifestationDir(roomId, m.id) !== dir || m.revision !== revision) fail('corrupt', 'Manifestation identity mismatch')
      return { schemaVersion: 1, roomRevision: positiveRevision(row.roomRevision),
        authoredBy: positiveRevision(row.authoredBy), manifestation: m }
    } catch (error) {
      if (code(error) === 'ENOENT') fail('not-found', 'Manifestation revision not found')
      if (error instanceof SceneError && error.code === 'corrupt') throw error
      fail('corrupt', 'Invalid stored manifestation')
    }
  }
  // Discover latest authorized authored variants without exposing hidden IDs,
  // file paths, author identities or historical versions.
  async listManifestations(roomId: string, actor: number) {
    const current = await this.read(roomId, actor)
    const root = join(this.#dir(roomId), 'manifestations')
    let dirs: string[]
    try { dirs = await readdir(root) }
    catch (error) { if (code(error) === 'ENOENT') dirs = []; else throw error }
    const names = dirs.filter(n => /^[a-f0-9]{64}$/.test(n))
    if (names.length > 64) fail('unavailable', 'Manifestation inventory exceeds budget')
    const items: { id: string; revision: number; styleKit: Manifestation['styleKit'] }[] = []
    for (const name of names) {
      const dir = join(root, name)
      const revisions = await this.#revisionsAt(dir)
      if (revisions.length > 4096) fail('unavailable', 'Manifestation inventory history exceeds budget')
      if (!revisions.length) continue
      const record = await this.#loadManifestationAt(roomId, dir, revisions[revisions.length - 1]!)
      if (record.roomRevision > current.revision) fail('corrupt', 'Manifestation references future room revision')
      try {
        await this.#checkReferences({ ...current, scene: record.manifestation.scene }, actor)
      } catch (error) {
        if (error instanceof SceneError && error.code === 'forbidden') continue
        throw error
      }
      const { id, revision, styleKit } = record.manifestation
      items.push({ id, revision, styleKit })
    }
    if ((await this.read(roomId, actor)).revision !== current.revision) fail('conflict', 'Room revision changed')
    return { roomRevision: current.revision, items: items.sort((a, b) => a.id.localeCompare(b.id)) }
  }
  async readManifestation(roomId: string, actor: number, id: unknown, revision: unknown): Promise<StoredManifestation> {
    const current = await this.read(roomId, actor)
    const name = manifestationId(id)
    const rev = positiveRevision(revision)
    const history = await this.#manifestationRevisions(roomId, name)
    if (!history.includes(rev)) fail('not-found', 'Manifestation revision not found')
    const record = await this.#loadManifestation(roomId, name, rev)
    if (record.roomRevision > current.revision) fail('corrupt', 'Manifestation references future room revision')
    await this.#checkReferences({ ...current, scene: record.manifestation.scene }, actor)
    // Current ACL still governs historical manifestations.
    if ((await this.read(roomId, actor)).revision !== current.revision) fail('conflict', 'Room revision changed')
    return record
  }
  async publishManifestation(roomId: string, actor: number, baseRoomRevision: unknown, value: unknown): Promise<StoredManifestation> {
    const current = await this.read(roomId, actor)
    const role = roomRole(current.access, actor)
    if (role !== 'owner' && role !== 'editor') fail('forbidden', 'Editor membership required')
    if (positiveRevision(baseRoomRevision) !== current.revision) fail('conflict', 'Room revision changed')
    const m = parseManifestation(value)
    if (m.roomId !== roomId) fail('invalid', 'Manifestation room mismatch')
    const history = await this.#manifestationRevisions(roomId, m.id)
    if (m.revision !== history.length + 1) fail('conflict', 'Manifestation revision changed')
    if (history.length) await this.#loadManifestation(roomId, m.id, history.length)
    await this.#checkReferences({ ...current, scene: m.scene }, actor)
    if ((await this.read(roomId, actor)).revision !== current.revision) fail('conflict', 'Room revision changed')
    const record: StoredManifestation = { schemaVersion: 1, roomRevision: current.revision,
      authoredBy: actor, manifestation: m }
    await this.#publishRecord(this.#manifestationDir(roomId, m.id), m.revision + '.json', record)
    return record
  }
  // Trusted runtime recovery record, not an activation command. Keep only the
  // shared binding, never private instances, participants, poses or credentials.
  #sharedBindingDir(roomId: string) { return join(this.#dir(roomId), 'shared-binding') }
  async #sharedBindingHistory(roomId: string): Promise<SharedBindingRecord[]> {
    const dir = this.#sharedBindingDir(roomId)
    const revisions = await this.#revisionsAt(dir)
    if (revisions.length > 4096) fail('unavailable', 'Shared binding history exceeds budget')
    const rows: SharedBindingRecord[] = []
    for (const generation of revisions) {
      try {
        const bytes = await readFile(join(dir, generation + '.json'))
        if (bytes.length > 2048) fail('corrupt', 'Shared binding record too large')
        const row = JSON.parse(bytes.toString('utf8'))
        if (!row || Object.keys(row).length !== 4 || row.schemaVersion !== 1 ||
            row.generation !== generation) fail('corrupt', 'Invalid shared binding record')
        const binding = parseInstanceBinding(row.binding)
        const baseRoomRevision = positiveRevision(row.baseRoomRevision)
        const previous = rows.at(-1)
        if (binding.roomId !== roomId || (previous &&
            (binding.instanceId !== previous.binding.instanceId ||
             binding.roomRevision !== previous.binding.roomRevision + 1 ||
             baseRoomRevision < previous.baseRoomRevision))) fail('corrupt', 'Shared binding history mismatch')
        rows.push({ schemaVersion: 1, generation, baseRoomRevision, binding })
      } catch { fail('corrupt', 'Invalid shared binding history') }
    }
    return rows
  }
  async readSharedBinding(roomId: string, actor: number): Promise<SharedBindingRecord | null> {
    const current = await this.read(roomId, actor)
    const record = (await this.#sharedBindingHistory(roomId)).at(-1)
    if (!record) return null
    if (record.baseRoomRevision !== current.revision) fail('conflict', 'Shared binding needs revalidation')
    await this.readManifestation(roomId, actor, record.binding.manifestationId, record.binding.manifestationRevision)
    if ((await this.read(roomId, actor)).revision !== current.revision) fail('conflict', 'Room revision changed')
    return record
  }
  // Called only after the existing room authority has prepared and reserved
  // a shared transition and checked every participant. This receipt is not
  // a substitute for those checks or for the live commit under serialization.
  async publishSharedBinding(roomId: string, actor: number, baseRoomRevision: unknown,
      expectedGeneration: unknown, value: unknown): Promise<SharedBindingRecord> {
    const current = await this.read(roomId, actor)
    if (roomRole(current.access, actor) !== 'owner') fail('forbidden', 'Room owner required')
    if (positiveRevision(baseRoomRevision) !== current.revision) fail('conflict', 'Room revision changed')
    const binding = parseInstanceBinding(value)
    if (binding.roomId !== roomId) fail('invalid', 'Binding room mismatch')
    const history = await this.#sharedBindingHistory(roomId)
    const prior = history.at(-1)
    if (expectedGeneration !== history.length) fail('conflict', 'Shared binding generation changed')
    if (history.length >= 4096) fail('unavailable', 'Shared binding history exceeds budget')
    if (prior && (binding.instanceId !== prior.binding.instanceId ||
        binding.roomRevision !== prior.binding.roomRevision + 1)) fail('conflict', 'Shared instance revision changed')
    await this.readManifestation(roomId, actor, binding.manifestationId, binding.manifestationRevision)
    if ((await this.read(roomId, actor)).revision !== current.revision) fail('conflict', 'Room revision changed')
    const record: SharedBindingRecord = { schemaVersion: 1, generation: history.length + 1,
      baseRoomRevision: current.revision, binding }
    await this.#publishRecord(this.#sharedBindingDir(roomId), record.generation + '.json', record)
    return record
  }
  async create(input: unknown, actor: number): Promise<Snapshot> {
    const draft = parseDraft(input)
    if (roomRole(draft.access, actor) !== 'owner') fail('forbidden', 'Owner must be the authenticated actor')
    const snapshot = parseSnapshot({ ...draft, revision: 1, parentRevision: null,
      authoredBy: actor, createdAt: new Date().toISOString() })
    await this.#checkReferences(snapshot, actor)
    return this.#publish(snapshot)
  }
  // Rooms this actor belongs to, for the join picker: ID, name and role only.
  // No catalog lookup, scene, ACL or history leaves; unreadable rooms are skipped.
  async listRooms(actor: number, limit = 100): Promise<{ roomId: string; name: string; role: 'owner' | 'editor' | 'viewer' }[]> {
    let names: string[]
    try { names = await readdir(this.root) }
    catch (error) { if (code(error) === 'ENOENT') return []; throw error }
    const rooms: { roomId: string; name: string; role: 'owner' | 'editor' | 'viewer' }[] = []
    for (const name of names.sort()) {
      if (rooms.length >= limit) break
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(name)) continue
      try {
        const current = await this.#latest(name)
        const role = roomRole(current.access, actor)
        if (role) rooms.push({ roomId: current.roomId, name: current.name, role })
      } catch { /* corrupt or partial room: not offered */ }
    }
    return rooms
  }
  async read(roomId: string, actor: number, revision?: number): Promise<Snapshot> {
    const current = await this.#latest(roomId)
    // Current ACL governs historical reads, so revocation applies to all versions.
    if (!roomRole(current.access, actor)) fail('forbidden', 'Room membership required')
    if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 1)) fail('invalid', 'Invalid revision')
    const snapshot = revision === undefined || revision === current.revision
      ? current : await this.#load(roomId, revision)
    await this.#checkReferences(snapshot, actor)
    return snapshot
  }
  async commit(roomId: string, input: unknown, actor: number): Promise<Snapshot> {
    const current = await this.#latest(roomId)
    const role = roomRole(current.access, actor)
    if (role !== 'owner' && role !== 'editor') fail('forbidden', 'Editor membership required')
    const edit = parseRevision(input)
    if (edit.baseRevision !== current.revision) fail('conflict', 'Revision changed')
    if (edit.access.ownerId !== current.access.ownerId) fail('forbidden', 'Owner transfer is not supported')
    if (role !== 'owner' && JSON.stringify(edit.access) !== JSON.stringify(current.access)) fail('forbidden', 'Only owner may change membership')
    const snapshot = parseSnapshot({ schemaVersion: 1, roomId: current.roomId,
      locationId: current.locationId, name: edit.name, access: edit.access, scene: edit.scene,
      revision: current.revision + 1, parentRevision: current.revision,
      authoredBy: actor, createdAt: new Date().toISOString() })
    await this.#checkReferences(snapshot, actor)
    return this.#publish(snapshot)
  }
  async restore(roomId: string, revision: number, baseRevision: number, actor: number): Promise<Snapshot> {
    const current = await this.read(roomId, actor)
    if (baseRevision !== current.revision) fail('conflict', 'Revision changed')
    const old = await this.read(roomId, actor, revision)
    // Restore content only, never historical authorization or identity.
    return this.commit(roomId, { baseRevision, name: old.name, access: current.access, scene: old.scene }, actor)
  }
}
