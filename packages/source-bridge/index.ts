import { roomRole } from '../scene-protocol/index.ts'
import type { RoomAccess } from '../scene-protocol/index.ts'

export type Surface = Readonly<{
  id: string
  path: string
  actions: readonly string[]
}>
export type Scope = Readonly<{ actor: number; room: string; surface: string }>
export type Focus = 'keyboard' | 'pointer' | 'touch' | 'xr-left' | 'xr-right'
export type SourceReceipt = {
  session: string
  revision: number
  expiresAt: number
}
export type SourceAction = {
  session: string
  expectedRevision: number
  actionId: string
  operationId: string
}
// The owning source must reauthorize and atomically enforce revision and
// idempotency on every apply. The controller never substitutes for that check.
export interface SourceAdapter {
  authorize(scope: Scope): Promise<boolean>
  open(scope: Scope): Promise<unknown>
  read(scope: Scope, session: string): Promise<unknown>
  apply(scope: Scope, action: SourceAction): Promise<unknown>
}
export class BridgeError extends Error {
  readonly code: 'invalid' | 'denied' | 'busy' | 'stale' | 'unavailable'
  constructor(code: BridgeError['code']) {
    super('Source bridge ' + code)
    this.code = code
  }
}
function fail(code: BridgeError['code']): never { throw new BridgeError(code) }
const id = (x: unknown): x is string =>
  typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(x)
const revision = (x: unknown): x is number => Number.isSafeInteger(x) && Number(x) >= 0
const focusKinds: readonly Focus[] = ['keyboard', 'pointer', 'touch', 'xr-left', 'xr-right']
function plain(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail('invalid')
  const row = value as Record<string, unknown>
  if (Object.keys(row).length !== keys.length ||
      keys.some(key => !Object.hasOwn(row, key))) fail('invalid')
  return row
}
export function createSurfaceRegistry(origin: string, input: readonly unknown[]) {
  let url: URL
  try { url = new URL(origin) } catch { return fail('invalid') }
  if (url.protocol !== 'https:' || url.origin !== origin ||
      url.username || url.password || input.length > 256) fail('invalid')
  const entries = new Map<string, Surface>()
  for (const raw of input) {
    const row = plain(raw, ['id', 'path', 'actions'])
    if (!id(row.id) || typeof row.path !== 'string' ||
        !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(row.path) ||
        row.path.length > 256 || !Array.isArray(row.actions) ||
        row.actions.length > 64 || !row.actions.every(id) ||
        new Set(row.actions).size !== row.actions.length || entries.has(row.id)) fail('invalid')
    entries.set(row.id, Object.freeze({
      id: row.id, path: row.path, actions: Object.freeze([...row.actions]),
    }))
  }
  return Object.freeze({
    get(surface: string): Surface {
      return entries.get(surface) ?? fail('denied')
    },
    // No arbitrary URL, query, hash, encoded path, or credential input.
    destination(surface: string): string {
      const entry = entries.get(surface) ?? fail('denied')
      return origin + entry.path
    },
  })
}
type Registry = ReturnType<typeof createSurfaceRegistry>
function receipt(raw: unknown, now: number): SourceReceipt {
  const row = plain(raw, ['session', 'revision', 'expiresAt'])
  if (!id(row.session) || !revision(row.revision) ||
      typeof row.expiresAt !== 'number' || !Number.isSafeInteger(row.expiresAt) ||
      row.expiresAt <= now) fail('denied')
  return { session: row.session, revision: row.revision, expiresAt: row.expiresAt }
}
type Phase = 'closed' | 'ready' | 'disconnected'
export class PrivateSourceSession {
  private generation = 0
  private busy = false
  private phase: Phase = 'closed'
  private binding: Scope | null = null
  private current: SourceReceipt | null = null
  private focus: Focus | null = null
  private used = new Set<string>()
  private readonly registry: Registry
  private readonly source: SourceAdapter
  private readonly access: (room: string) => RoomAccess | null
  private readonly now: () => number
  private focusEpoch = 0
  constructor(registry: Registry, source: SourceAdapter,
    access: (room: string) => RoomAccess | null, now: () => number = Date.now) {
    this.registry = registry
    this.source = source
    this.access = access
    this.now = now
  }

  // Local UI status only. Never serialize this controller into room state.
  status() {
    return { phase: this.phase, focused: this.focus, busy: this.busy,
      revision: this.current?.revision ?? null }
  }
  close() {
    this.generation++
    this.phase = 'closed'
    this.binding = null
    this.current = null
    this.focus = null
    this.used.clear()
  }
  disconnect() {
    this.generation++
    this.focus = null
    if (this.binding && this.current) this.phase = 'disconnected'
    else this.close()
  }
  releaseFocus() { this.focusEpoch++; this.focus = null }
  private async guard(scope: Scope, generation: number) {
    if (generation !== this.generation) fail('stale')
    const access = this.access(scope.room)
    if (!access || !roomRole(access, scope.actor) ||
        await this.source.authorize(scope) !== true) {
      if (generation === this.generation) this.close()
      fail('denied')
    }
    if (generation !== this.generation) fail('stale')
    const freshAccess = this.access(scope.room)
    if (!freshAccess || !roomRole(freshAccess, scope.actor)) {
      this.close()
      fail('denied')
    }
  }
  private async exclusive<T>(work: (generation: number) => Promise<T>): Promise<T> {
    if (this.busy) fail('busy')
    this.busy = true
    const generation = this.generation
    try { return await work(generation) }
    catch (error) {
      if (generation === this.generation &&
          (!(error instanceof BridgeError) || error.code === 'unavailable' ||
           error.code === 'invalid' || error.code === 'denied')) this.close()
      if (error instanceof BridgeError) throw error
      return fail('unavailable')
    } finally { this.busy = false }
  }
  async open(scope: Scope) {
    if (this.phase !== 'closed') fail('busy')
    if (!Number.isSafeInteger(scope.actor) || scope.actor < 1 ||
        !id(scope.room) || !id(scope.surface)) fail('invalid')
    this.registry.get(scope.surface)
    const binding = Object.freeze({ actor: scope.actor, room: scope.room, surface: scope.surface })
    await this.exclusive(async generation => {
      await this.guard(binding, generation)
      const result = receipt(await this.source.open(binding), this.now())
      await this.guard(binding, generation)
      if (result.expiresAt <= this.now()) fail('denied')
      this.binding = binding
      this.current = result
      this.phase = 'ready'
    })
  }
  async acquireFocus(owner: Focus) {
    if (!focusKinds.includes(owner)) fail('invalid')
    await this.exclusive(async generation => {
      const { scope, current } = this.ready()
      if (this.focus && this.focus !== owner) fail('busy')
      const epoch = this.focusEpoch
      await this.guard(scope, generation)
      if (epoch !== this.focusEpoch) fail('stale')
      if (current.expiresAt <= this.now()) fail('denied')
      this.focus = owner
    })
  }
  private ready() {
    if (this.phase !== 'ready' || !this.binding || !this.current) return fail('stale')
    if (this.current.expiresAt <= this.now()) {
      this.close()
      return fail('denied')
    }
    return { scope: this.binding, current: this.current }
  }
  async act(owner: Focus, actionId: string, operationId: string, expectedRevision: number) {
    await this.exclusive(async generation => {
      const { scope, current } = this.ready()
      if (this.focus !== owner || !this.focus) fail('denied')
      if (!id(operationId) || !this.registry.get(scope.surface).actions.includes(actionId) ||
          !revision(expectedRevision)) fail('invalid')
      if (expectedRevision !== current.revision || this.used.has(operationId)) fail('stale')
      // Never evict IDs and accidentally allow a replay. A new source session
      // is required when this bounded local guard is exhausted.
      if (this.used.size >= 4096) fail('unavailable')
      await this.guard(scope, generation)
      if (this.focus !== owner || current.expiresAt <= this.now()) fail('denied')
      this.used.add(operationId)
      let result: SourceReceipt
      try {
        result = receipt(await this.source.apply(scope, {
          session: current.session, expectedRevision, actionId, operationId,
        }), this.now())
      } catch {
        // Ambiguous transport failure: do not replay an action. Read the
        // authoritative source revision before permitting new input.
        if (generation === this.generation) this.disconnect()
        return fail('unavailable')
      }
      await this.guard(scope, generation)
      if (result.session !== current.session || result.revision <= current.revision ||
          result.expiresAt <= this.now()) fail('invalid')
      this.current = result
    })
  }
  async reconnect() {
    if (this.phase !== 'disconnected' || !this.binding || !this.current) fail('stale')
    const scope = this.binding, current = this.current
    await this.exclusive(async generation => {
      if (current.expiresAt <= this.now()) fail('denied')
      await this.guard(scope, generation)
      const result = receipt(await this.source.read(scope, current.session), this.now())
      await this.guard(scope, generation)
      if (result.session !== current.session || result.revision < current.revision ||
          result.expiresAt <= this.now()) fail('invalid')
      this.current = result
      this.phase = 'ready'
      this.focus = null
    })
  }
}
