// The laboratory's shelves on the account, by way of the private room's service, which holds
// the only address of Kind Robots there is. What this device has found goes in and everything
// the account holds comes back, so sending the same thing twice, or twice at once, changes nothing.
import type { Ask } from '../../../packages/alchemy-lab/keep.ts'

export const labSaves = (origin: string, bearer: string): Ask => async progress => {
  const answer = await fetch(origin + '/account/alchemy-lab', {
    method: 'POST', headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
    body: JSON.stringify(progress ? { action: 'save', progress } : { action: 'load' }), credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20_000),
  })
  if (!answer.ok) throw new Error('Laboratory saves: ' + answer.status)
  const { actorId, progress: held } = await answer.json() as { actorId: number; progress: unknown }
  return { actorId, progress: held }
}
