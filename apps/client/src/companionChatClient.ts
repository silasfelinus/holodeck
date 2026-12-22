// The private transport for talking with the sisters: the same room-service
// account scope as the avatar editor, so no credential reaches the talk
// card itself. One turn at a time; nothing is retried automatically, and a
// reply is waited for only while the same sign-in is current.
import type { AvatarScope } from './avatarAccountClient.ts'
import { parseCompanionChatStatus, parseCompanionTurn } from '../../../packages/scene-protocol/companion-chat.ts'
import type { CompanionAsk, CompanionChatStatus, CompanionTurn } from '../../../packages/scene-protocol/companion-chat.ts'

export type CompanionChatProblem = 'unavailable' | 'forbidden' | 'busy' | 'invalid' | 'timeout'
export class CompanionChatError extends Error {
  readonly code: CompanionChatProblem
  constructor(code: CompanionChatProblem) { super('Companion chat ' + code); this.code = code }
}

// The home computer answers between pictures, and one picture can take over
// ten minutes. Kind Robots keeps a turn answerable for 45 minutes.
const REPLY_WAIT_MS = 46 * 60_000
const QUICK_POLL_MS = 60_000

export class CompanionChatClient {
  private readonly scope: () => AvatarScope | null
  private readonly request: typeof fetch
  private readonly sleep: (ms: number) => Promise<void>
  private generation = 0
  private controllers = new Set<AbortController>()
  constructor(scope: () => AvatarScope | null, request: typeof fetch = (...args) => fetch(...args),
      sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))) {
    this.scope = scope; this.request = request; this.sleep = sleep
  }
  available() { return !!this.scope()?.current() }
  invalidate() {
    this.generation++
    for (const controller of this.controllers) controller.abort()
    this.controllers.clear()
  }
  async status(): Promise<CompanionChatStatus> {
    try { return parseCompanionChatStatus(await this.post({ action: 'status' })) }
    catch (error) { throw error instanceof CompanionChatError ? error : new CompanionChatError('unavailable') }
  }
  /** Sends one turn and waits for her reply. `progress` hears each new state. */
  async talk(ask: CompanionAsk, progress: (turn: CompanionTurn) => void = () => {}): Promise<CompanionTurn> {
    const generation = this.generation
    let turn = this.turn(await this.post({ action: 'ask', ask }))
    const asked = Date.now()
    const deadline = asked + REPLY_WAIT_MS
    for (;;) {
      if (generation !== this.generation) throw new CompanionChatError('unavailable')
      progress(turn)
      if (turn.state === 'done' || turn.state === 'failed') return turn
      if (Date.now() > deadline) throw new CompanionChatError('timeout')
      await this.sleep(turn.state === 'waiting' && Date.now() - asked > QUICK_POLL_MS ? 3000 : 1100)
      if (generation !== this.generation) throw new CompanionChatError('unavailable')
      const next = this.turn(await this.post({ action: 'reply', jobId: turn.jobId }))
      if (next.jobId !== turn.jobId) throw new CompanionChatError('unavailable')
      turn = next
    }
  }
  private turn(body: unknown): CompanionTurn {
    try { return parseCompanionTurn(body) } catch { throw new CompanionChatError('unavailable') }
  }
  private async post(body: object): Promise<unknown> {
    const scope = this.scope()
    if (!scope || !scope.current()) throw new CompanionChatError('unavailable')
    const generation = this.generation
    const controller = new AbortController()
    this.controllers.add(controller)
    const current = () => generation === this.generation && !controller.signal.aborted && scope.current()
    try {
      const response = await this.request(scope.origin + '/account/companion-chat', {
        method: 'POST', headers: { Authorization: 'Bearer ' + scope.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify(body), credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
      })
      if (!current()) throw new CompanionChatError('unavailable')
      if (response.status === 401 || response.status === 403) throw new CompanionChatError('forbidden')
      if (response.status === 409) throw new CompanionChatError('busy')
      if (response.status === 400) throw new CompanionChatError('invalid')
      if (!response.ok) throw new CompanionChatError('unavailable')
      const json: unknown = await response.json()
      if (!current()) throw new CompanionChatError('unavailable')
      return json
    } catch (error) {
      if (error instanceof CompanionChatError) throw error
      throw new CompanionChatError('unavailable')
    } finally { this.controllers.delete(controller) }
  }
}
