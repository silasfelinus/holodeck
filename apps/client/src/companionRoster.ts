// The companion sisters' saved Holodeck looks for this session. Kind Robots
// decides who is listed (Sabrina only for mature-allowed accounts) and who
// may dress them (the owner). Read only through the private room transport;
// signed out, the room shows Serendipity in her default look and no Sabrina.
import { AvatarClientError, type AvatarScope } from './avatarAccountClient.ts'
import type { AvatarDraftTransport } from './avatarDraft.ts'
import { parseCompanionAccount, parseCompanionList } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionAccount, CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import { parseAvatarUpdate } from '../../../packages/scene-protocol/player-appearance.ts'
import type { AvatarAccount, AvatarUpdate } from '../../../packages/scene-protocol/player-appearance.ts'

export class CompanionRoster {
  private readonly scope: () => AvatarScope | null
  private readonly request: typeof fetch
  private list: CompanionAccount[] | null = null
  private loading?: Promise<CompanionAccount[]>
  private generation = 0
  private controllers = new Set<AbortController>()
  private listeners = new Set<() => void>()
  constructor(scope: () => AvatarScope | null, request: typeof fetch = (...args) => fetch(...args)) {
    this.scope = scope; this.request = request
  }
  authorizationRevision() { return this.generation }
  available() { return !!this.scope()?.current() }
  /** Null while signed out or not yet loaded. */
  companions(): readonly CompanionAccount[] | null { return this.list }
  editable(): CompanionAccount[] { return (this.list ?? []).filter(c => c.editable) }
  listen(listener: () => void) { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  private changed() { for (const listener of this.listeners) listener() }
  invalidate() {
    this.generation++
    for (const controller of this.controllers) controller.abort()
    this.controllers.clear()
    this.loading = undefined
    if (this.list) { this.list = null; this.changed() }
  }
  /** Concurrent callers share one load. Never retried automatically. */
  refresh(): Promise<CompanionAccount[]> {
    const generation = this.generation
    this.loading ??= this.post({ action: 'load' }).then(body => {
      const list = parseCompanionList((body as { companions?: unknown } | null)?.companions)
      if (generation !== this.generation) throw new AvatarClientError('disconnected')
      this.list = list
      this.changed()
      return list
    }).finally(() => { if (generation === this.generation) this.loading = undefined })
    return this.loading
  }
  async save(slug: CompanionSlug, input: AvatarUpdate): Promise<CompanionAccount> {
    let update: AvatarUpdate
    try { update = parseAvatarUpdate(input) } catch { throw new AvatarClientError('invalid') }
    const saved = parseCompanionAccount(await this.post({ action: 'save', slug, update }, true))
    if (saved.slug !== slug || saved.revision !== update.baseRevision + 1 ||
        (update.appearance !== null && JSON.stringify(saved.appearance) !== JSON.stringify(update.appearance)))
      throw new AvatarClientError('unknown-write')
    if (this.list && this.available()) { this.list = this.list.map(c => c.slug === slug ? saved : c); this.changed() }
    return saved
  }
  /** A wardrobe draft for one sister, editable only while Kind Robots says so. */
  transport(slug: CompanionSlug): AvatarDraftTransport {
    const account = (c: CompanionAccount): AvatarAccount => ({ version: 1, revision: c.revision, appearance: c.appearance })
    return {
      available: () => this.available() && !!this.list?.some(c => c.slug === slug && c.editable),
      load: async () => {
        const found = (await this.refresh()).find(c => c.slug === slug)
        if (!found?.editable) throw new AvatarClientError('forbidden')
        return account(found)
      },
      save: async update => account(await this.save(slug, update)),
    }
  }
  private async post(body: object, write = false): Promise<unknown> {
    const scope = this.scope()
    if (!scope || !scope.current()) throw new AvatarClientError('disconnected')
    const generation = this.generation
    const controller = new AbortController()
    this.controllers.add(controller)
    const current = () => generation === this.generation && !controller.signal.aborted && scope.current()
    const uncertain = () => new AvatarClientError(write ? 'unknown-write' : 'unavailable')
    try {
      const response = await this.request(scope.origin + '/account/companions', {
        method: 'POST', headers: { Authorization: 'Bearer ' + scope.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify(body), credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (!current()) throw new AvatarClientError('disconnected')
      if (response.status === 409) throw new AvatarClientError('conflict')
      if (response.status === 401 || response.status === 403) throw new AvatarClientError('forbidden')
      if (response.status === 400) throw new AvatarClientError('invalid')
      if (!response.ok) throw uncertain()
      const json: unknown = await response.json()
      if (!current()) throw new AvatarClientError('disconnected')
      return json
    } catch (error) {
      if (!current()) throw new AvatarClientError('disconnected')
      if (error instanceof AvatarClientError) throw error
      throw uncertain()
    } finally { this.controllers.delete(controller) }
  }
}
