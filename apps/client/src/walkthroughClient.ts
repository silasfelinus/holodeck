// The walkthrough's private transport: the same room-service account scope
// the avatar editor uses, so no credential reaches the walkthrough itself.
// Nothing is retried here; the walkthrough keeps unsent answers queued.
import type { AvatarScope } from './avatarAccountClient.ts'
import { WalkTransportError } from './walkthrough.ts'
import type { WalkTransport } from './walkthrough.ts'
import { parseWalkAnswer, parseWalkAnswerInput, parseWalkReport, parseWalkStage, parseWalkStageInput, parseWalkState } from '../../../packages/scene-protocol/walkthrough.ts'

export class WalkthroughClient implements WalkTransport {
  private readonly scope: () => AvatarScope | null
  private readonly request: typeof fetch
  private generation = 0
  private controllers = new Set<AbortController>()
  constructor(scope: () => AvatarScope | null, request: typeof fetch = (...args) => fetch(...args)) {
    this.scope = scope; this.request = request
  }
  available() { return !!this.scope()?.current() }
  invalidate() {
    this.generation++
    for (const controller of this.controllers) controller.abort()
    this.controllers.clear()
  }
  async load() { return parseWalkState(await this.post({ action: 'load' })) }
  async answer(input: Parameters<WalkTransport['answer']>[0]) {
    return parseWalkAnswer(await this.post({ action: 'answer', answer: parseWalkAnswerInput(input) }))
  }
  async stage(input: Parameters<WalkTransport['stage']>[0]) {
    const body = await this.post({ action: 'stage', stage: parseWalkStageInput(input) })
    return parseWalkStage((body as { stage?: unknown } | null)?.stage ?? null)
  }
  async report(total: number) { return parseWalkReport(await this.post({ action: 'report', total }, 25000)) }
  private async post(body: object, timeout = 10000): Promise<unknown> {
    const scope = this.scope()
    if (!scope || !scope.current()) throw new WalkTransportError('unavailable')
    const generation = this.generation
    const controller = new AbortController()
    this.controllers.add(controller)
    const current = () => generation === this.generation && !controller.signal.aborted && scope.current()
    try {
      const response = await this.request(scope.origin + '/account/walkthrough', {
        method: 'POST', headers: { Authorization: 'Bearer ' + scope.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify(body), credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(timeout)]),
      })
      if (!current()) throw new WalkTransportError('unavailable')
      if (response.status === 401 || response.status === 403) throw new WalkTransportError('forbidden')
      // 404 and 405 come from something that is not a current room service: an
      // older one, or a page proxy that does not forward this path.
      if (!response.ok) throw new WalkTransportError('unavailable', response.status === 404 || response.status === 405 ? 'route' : 'service')
      let json: unknown
      try { json = await response.json() } catch { throw new WalkTransportError('unavailable', 'route') }
      if (!current()) throw new WalkTransportError('unavailable')
      return json
    } catch (error) {
      if (error instanceof WalkTransportError) throw error
      throw new WalkTransportError('unavailable')
    } finally { this.controllers.delete(controller) }
  }
}
