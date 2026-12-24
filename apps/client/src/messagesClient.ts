// The private transport of the tablet's Messages tab: the same room-service account
// scope as the avatar editor, so no credential reaches the tab itself. One request, one
// answer; nothing is sent twice by itself.
import type { AvatarScope } from './avatarAccountClient.ts'
import { parseMessagesReply } from '../../../packages/scene-protocol/messages.ts'
import type { MessagesCommand, MessagesReplies } from '../../../packages/scene-protocol/messages.ts'

export type MessagesProblem = 'unavailable' | 'forbidden' | 'busy' | 'invalid'
export class MessagesError extends Error {
  readonly code: MessagesProblem
  constructor(code: MessagesProblem) { super('Messages ' + code); this.code = code }
}
export class MessagesClient {
  private readonly scope: () => AvatarScope | null
  private readonly request: typeof fetch
  private readonly controllers = new Set<AbortController>()
  private readonly gone = new Set<() => void>()
  constructor(scope: () => AvatarScope | null, request: typeof fetch = (...args) => fetch(...args)) { this.scope = scope; this.request = request }
  available() { return !!this.scope()?.current() }
  /** Lets go of what is on its way: the connection broke, and the same person may be back in a moment. */
  invalidate() { for (const controller of this.controllers) controller.abort(); this.controllers.clear() }
  /** Told when somebody leaves the room or signs in anew, and what is on the tablet is no longer theirs. */
  onGone(tell: () => void) { this.gone.add(tell) }
  signedOut() { this.invalidate(); for (const tell of this.gone) tell() }
  async ask<C extends MessagesCommand>(command: C): Promise<MessagesReplies[C['action']]> {
    const scope = this.scope()
    if (!scope?.current()) throw new MessagesError('unavailable')
    const controller = new AbortController()
    this.controllers.add(controller)
    try {
      const response = await this.request(scope.origin + '/account/messages', {
        method: 'POST', headers: { Authorization: 'Bearer ' + scope.bearer, 'Content-Type': 'application/json' },
        body: JSON.stringify(command), credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(24_000)]),
      })
      if (response.status === 401 || response.status === 403) throw new MessagesError('forbidden')
      if (response.status === 409) throw new MessagesError('busy')
      if (response.status === 400) throw new MessagesError('invalid')
      if (!response.ok) throw new MessagesError('unavailable')
      const reply = parseMessagesReply<C['action']>(command.action, await response.json())
      if (controller.signal.aborted || !scope.current()) throw new MessagesError('unavailable')
      return reply
    } catch (error) { throw error instanceof MessagesError ? error : new MessagesError('unavailable') }
    finally { this.controllers.delete(controller) }
  }
}
