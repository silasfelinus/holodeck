import { parseAvatarAccount, parseAvatarUpdate } from '../../../packages/scene-protocol/player-appearance.ts'
import type { AvatarAccount, AvatarUpdate } from '../../../packages/scene-protocol/player-appearance.ts'

export type AvatarScope = { origin: string; bearer: string; current(): boolean }
export type AvatarClientCode = 'disconnected' | 'busy' | 'conflict' | 'forbidden' | 'invalid' | 'unavailable' | 'unknown-write'
export class AvatarClientError extends Error {
  readonly code: AvatarClientCode
  constructor(code: AvatarClientCode) { super('Avatar account ' + code); this.code = code }
}

// Only the active room connection creates scopes; account revision is private
// and independent of room revision. Never retry a write automatically.
export class AvatarAccountClient {
  private active?: AbortController
  private readonly scope: () => AvatarScope | null
  private readonly request: typeof fetch
  constructor(scope: () => AvatarScope | null, request: typeof fetch = (...args) => fetch(...args)) {
    this.scope = scope; this.request = request
  }
  available() { return !!this.scope()?.current() }
  invalidate() {
    this.active?.abort()
    this.active = undefined
  }
  load(): Promise<AvatarAccount> { return this.run() }
  save(input: AvatarUpdate): Promise<AvatarAccount> {
    let update: AvatarUpdate
    try { update = parseAvatarUpdate(input) }
    catch { return Promise.reject(new AvatarClientError('invalid')) }
    return this.run(update)
  }
  private async run(update?: AvatarUpdate): Promise<AvatarAccount> {
    const scope = this.scope()
    if (!scope || !scope.current()) throw new AvatarClientError('disconnected')
    if (this.active) throw new AvatarClientError('busy')
    const controller = new AbortController()
    this.active = controller
    const current = () => this.active === controller && !controller.signal.aborted && scope.current()
    const uncertain = () => new AvatarClientError(update ? 'unknown-write' : 'unavailable')
    try {
      const response = await this.request(scope.origin + '/account/avatar', {
        method: 'POST', headers: { Authorization: 'Bearer ' + scope.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify(update ? { action: 'save', update } : { action: 'load' }),
        credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (!current()) throw new AvatarClientError('disconnected')
      if (response.status === 409) throw new AvatarClientError('conflict')
      if (response.status === 401 || response.status === 403) throw new AvatarClientError('forbidden')
      if (response.status === 400) throw new AvatarClientError('invalid')
      if (!response.ok) throw uncertain()
      const body: unknown = await response.json()
      if (!current()) throw new AvatarClientError('disconnected')
      const account = parseAvatarAccount(body)
      if (update && (account.revision !== update.baseRevision + 1 ||
          (update.appearance !== null && JSON.stringify(account.appearance) !== JSON.stringify(update.appearance))))
        throw uncertain()
      return account
    } catch (error) {
      // A cancelled old session must never update the next user's editor.
      if (!current()) throw new AvatarClientError('disconnected')
      if (error instanceof AvatarClientError) throw error
      throw uncertain()
    } finally {
      if (this.active === controller) this.active = undefined
    }
  }
}
