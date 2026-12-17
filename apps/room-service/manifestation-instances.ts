// Server-internal instance lifecycle building block. Instantiate only inside
// the existing room authority, after its authenticated room/catalog checks.
// No sockets, credentials, persistence, media ownership or routes here.
import { parseScene, SceneError } from '../../packages/scene-protocol/index.ts'
import type { Pose } from '../../packages/scene-protocol/index.ts'
import { parseInstanceBinding, parseManifestation, requireCurrentInstance } from '../../packages/scene-protocol/manifestation.ts'
import type { InstanceBinding, Manifestation } from '../../packages/scene-protocol/manifestation.ts'
import { prepareTransition } from '../../packages/scene-protocol/manifestation-transition.ts'
import type { TransitionAuthority, TransitionPlan } from '../../packages/scene-protocol/manifestation-transition.ts'

export type InstanceParticipant = { actorId: number; pose: Pose }
export type InstanceState = {
  binding: InstanceBinding
  participants: InstanceParticipant[]
}
export type InstanceChecks = Pick<TransitionAuthority, 'mayTransition' | 'mayUseAsset' | 'destinationReady'> & {
  // Existing room authority must authorize the full destination including
  // character references, style and current ACL, not just prop assets.
  mayEnter(actorId: number, manifestation: Manifestation): Promise<boolean>
  // Read current explicit consent for this actor and exact revision/arrival
  // plan from the owning authority. Synchronous, read-only, fail closed.
  // Room access, generic permission or silence is not consent.
  hasSharedConsent(actorId: number, plan: TransitionPlan): boolean
}
const fail = (code: SceneError['code'], message: string): never => { throw new SceneError(code, message) }
function actorId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) fail('invalid', 'Invalid participant')
  return value
}
function parsePose(value: unknown): Pose {
  return parseScene({ spawn: value, environment: { background: '#000000', ambient: 0 }, lights: [], objects: [] }).spawn
}
function members(value: readonly InstanceParticipant[]): InstanceParticipant[] {
  if (!Array.isArray(value) || value.length > 64) fail('invalid', 'Invalid instance roster')
  const result = value.map(p => ({ actorId: actorId(p.actorId), pose: parsePose(p.pose) }))
  if (new Set(result.map(p => p.actorId)).size !== result.length) fail('invalid', 'Duplicate participant')
  return result
}

/**
 * One logical room's in-memory layout bindings and arrival roster. Not an
 * authorization provider. The owning service must serialize all membership,
 * room ACL, asset and connection changes with this lifecycle. An actor is
 * present at most once (multiple live sockets must be resolved by the caller).
 * The entire roster is replaced synchronously after preparation; never await
 * between the generation comparison and publication.
 */
export class ManifestationInstances {
  readonly #roomId: string
  #states = new Map<string, InstanceState>()
  #generation = 0

  constructor(binding: InstanceBinding, initial: readonly InstanceParticipant[]) {
    const checked = parseInstanceBinding(binding)
    this.#roomId = checked.roomId
    this.#states.set(checked.instanceId, { binding: checked, participants: members(initial) })
  }

  read(instanceId: string): InstanceState | null {
    const state = this.#states.get(instanceId)
    return state ? structuredClone(state) : null
  }

  // Trusted authoritative membership update, never a client command.
  replaceMembers(instanceId: string, next: readonly InstanceParticipant[]) {
    const current = this.#states.get(instanceId)
    if (!current) fail('not-found', 'Instance not found')
    const participants = members(next)
    const ids = new Set(participants.map(p => p.actorId))
    for (const [id, state] of this.#states) {
      if (id !== instanceId && state.participants.some(p => ids.has(p.actorId))) fail('conflict', 'Participant already in another instance')
    }
    const states = new Map(this.#states)
    states.set(instanceId, { binding: current.binding, participants })
    this.#states = states
    this.#generation++
  }

  async transition(request: unknown, source: Manifestation, target: Manifestation,
      requestingActor: number, checks: InstanceChecks): Promise<TransitionPlan> {
    const from = parseManifestation(source)
    const to = parseManifestation(target)
    if (from.roomId !== this.#roomId || to.roomId !== this.#roomId) fail('conflict', 'Wrong logical room')
    const actor = actorId(requestingActor)
    const generation = this.#generation
    const snapshot = this.#states
    const origin = [...snapshot.values()].find(s => s.participants.some(p => p.actorId === actor))
    if (!origin) fail('forbidden', 'Requester not in an instance')
    const current = origin!
    requireCurrentInstance(current.binding, current.binding, from)

    const plan = await prepareTransition(request, from, to, actor, {
      currentBinding: async () => current.binding,
      currentMembers: async () => current.participants.map(p => p.actorId),
      mayTransition: (id, mode, destination) => checks.mayTransition(id, mode, destination),
      mayUseAsset: (id, ref) => checks.mayUseAsset(id, ref),
      destinationReady: async (destination, arrivals) => {
        if (destination.instanceId !== current.binding.instanceId && snapshot.has(destination.instanceId)) return false
        // Guard private destinations against an existing room or participant.
        for (const member of arrivals) {
          if (await checks.mayEnter(member.actorId, structuredClone(to)) !== true) return false
        }
        return checks.destinationReady(destination, arrivals)
      },
    })

    // Revalidate the full target after the geometry preparation and any
    // asynchronous catalog work. The caller's room serializer remains required.
    for (const member of plan.arrivals) {
      if (await checks.mayEnter(member.actorId, structuredClone(to)) !== true) fail('forbidden', 'Destination access revoked')
    }
    if (this.#generation !== generation || this.#states !== snapshot) fail('conflict', 'Instance roster changed during transition')
    const next = new Map(snapshot)
    if (plan.mode === 'private') {
      if (next.has(plan.destination.instanceId)) fail('conflict', 'Destination instance already exists')
      if (next.size >= 64) fail('unavailable', 'Instance capacity reached')
      const remaining = current.participants.filter(p => p.actorId !== actor)
      if (remaining.length) next.set(current.binding.instanceId, { binding: current.binding, participants: remaining })
      else next.delete(current.binding.instanceId)
    }
    next.set(plan.destination.instanceId, { binding: { ...plan.destination }, participants: structuredClone(plan.arrivals) })
    // Recheck every participant's explicit consent at the publication boundary,
    // after all async preparation and target authorization. This is not an
    // async ticket: the owner must serialize consent with the room lifecycle.
    // Clones keep a callback from rewriting the plan or another actor's arrival.
    if (plan.mode === 'shared') {
      for (const member of plan.arrivals) {
        if (typeof checks.hasSharedConsent !== 'function' ||
            checks.hasSharedConsent(member.actorId, structuredClone(plan)) !== true) {
          fail('forbidden', 'Shared transition consent missing or revoked')
        }
      }
    }
    if (this.#generation !== generation || this.#states !== snapshot) fail('conflict', 'Instance roster changed during transition')
    // Atomic publication of layout and every arrival in one synchronous step.
    this.#states = next
    this.#generation++
    return structuredClone(plan)
  }
}
