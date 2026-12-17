import { SceneError } from './index.ts'
import type { AssetRef, Pose } from './index.ts'
import {
  HUB_CAPABILITIES, parseInstanceBinding, parseManifestation,
  requireCurrentInstance, authorizeManifestationAssets,
} from './manifestation.ts'
import type { HubCapability, InstanceBinding, Manifestation } from './manifestation.ts'

export type Arrival = HubCapability | 'spawn' | 'fallback'
export type TransitionMember = { actorId: number; arrival: Arrival }
export type TransitionIntent = {
  mode: 'private' | 'shared'
  observed: InstanceBinding
  destination: InstanceBinding
  members: TransitionMember[]
}
export type TransitionPlan = {
  mode: TransitionIntent['mode']
  source: InstanceBinding
  destination: InstanceBinding
  arrivals: { actorId: number; pose: Pose }[]
}
export type TransitionAuthority = {
  // Trusted current server membership and authorization. Never client claims.
  currentBinding(): Promise<InstanceBinding>
  currentMembers(): Promise<readonly number[]>
  mayTransition(actorId: number, mode: TransitionIntent['mode'], destination: InstanceBinding): Promise<boolean>
  mayUseAsset(actorId: number, ref: AssetRef): Promise<boolean>
  // Must check real destination capacity, imported geometry and occupancy,
  // excluding only participants being atomically migrated. No implicit approval.
  destinationReady(destination: InstanceBinding, arrivals: TransitionPlan['arrivals']): Promise<boolean>
}
const fail = (code: SceneError['code'], message: string): never => { throw new SceneError(code, message) }
function exact(value: unknown, fields: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail('invalid', 'Invalid transition record')
  const row = value as Record<string, unknown>
  if (Object.keys(row).length !== fields.length || fields.some(k => !Object.hasOwn(row, k))) fail('invalid', 'Invalid transition fields')
  return row
}
function actor(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) fail('invalid', 'Invalid transition member')
  return value
}
function parseIntent(value: unknown): TransitionIntent {
  const t = exact(value, ['mode', 'observed', 'destination', 'members'])
  if (t.mode !== 'private' && t.mode !== 'shared') fail('invalid', 'Invalid transition mode')
  if (!Array.isArray(t.members) || !t.members.length || t.members.length > 64) fail('invalid', 'Invalid transition members')
  const members = Array.from(t.members, value => {
    const m = exact(value, ['actorId', 'arrival'])
    if (m.arrival !== 'spawn' && m.arrival !== 'fallback' &&
      !HUB_CAPABILITIES.includes(m.arrival as HubCapability)) fail('invalid', 'Invalid semantic arrival')
    return { actorId: actor(m.actorId), arrival: m.arrival as Arrival }
  })
  if (new Set(members.map(m => m.actorId)).size !== members.length) fail('invalid', 'Duplicate transition member')
  if (t.mode === 'private' && members.length !== 1) fail('invalid', 'Private transition has one member')
  return { mode: t.mode, observed: parseInstanceBinding(t.observed), destination: parseInstanceBinding(t.destination), members }
}
function same(a: InstanceBinding, b: InstanceBinding) {
  return a.roomId === b.roomId && a.instanceId === b.instanceId &&
    a.roomRevision === b.roomRevision && a.manifestationId === b.manifestationId &&
    a.manifestationRevision === b.manifestationRevision
}
function sameMembers(a: readonly number[], b: readonly number[]) {
  return a.length === b.length && new Set(a).size === a.length &&
    a.every(id => b.includes(id))
}
function arrival(m: Manifestation, target: Arrival): Pose {
  if (target === 'spawn') return m.scene.spawn
  if (target === 'fallback') return m.fallback
  return m.anchors.find(a => a.capability === target)!.pose
}
function overlapping(a: Pose, b: Pose) {
  return Math.abs(a.position[0] - b.position[0]) < 0.7 &&
    Math.abs(a.position[2] - b.position[2]) < 0.7 &&
    Math.abs(a.position[1] - b.position[1]) < 1.8
}

// PREPARATION ONLY. The caller must serialize with room/instance mutations,
// hold a destination reservation, recheck current authorization and commit
// all participants atomically (or leave the prior state untouched).
// Never publish this result as an authority or use it as a reusable ticket.
export async function prepareTransition(
  request: unknown, source: Manifestation, target: Manifestation,
  requestingActor: number, authority: TransitionAuthority,
): Promise<TransitionPlan> {
  const intent = parseIntent(request)
  const from = parseManifestation(source)
  const to = parseManifestation(target)
  const current = parseInstanceBinding(await authority.currentBinding())
  requireCurrentInstance(current, intent.observed, from)
  const next = intent.destination
  requireCurrentInstance(next, next, to)
  if (next.roomId !== current.roomId) fail('conflict', 'Transition changes logical room')
  if (next.manifestationId === current.manifestationId &&
      next.manifestationRevision === current.manifestationRevision) fail('conflict', 'No manifestation change')
  if (next.roomRevision < current.roomRevision) fail('conflict', 'Stale destination room revision')
  if (intent.mode === 'private') {
    if (next.instanceId === current.instanceId) fail('conflict', 'Private layout requires separate instance')
    if (intent.members[0]!.actorId !== actor(requestingActor)) fail('forbidden', 'Cannot move another participant')
  } else {
    // Shared changes remain one instance with an incremented authoritative
    // revision; a server transaction, not local preference, changes its layout.
    if (next.instanceId !== current.instanceId || next.roomRevision !== current.roomRevision + 1) {
      fail('conflict', 'Shared transition requires next instance revision')
    }
    if (!intent.members.some(m => m.actorId === actor(requestingActor))) fail('forbidden', 'Requester not participating')
  }
  const members = intent.members.map(m => m.actorId)
  const active = [...await authority.currentMembers()]
  if (!members.every(id => active.includes(id)) ||
      (intent.mode === 'shared' && !sameMembers(active, members))) fail('conflict', 'Instance membership changed')
  const arrivals = intent.members.map(m => ({ actorId: m.actorId, pose: arrival(to, m.arrival) }))
  for (let i = 0; i < arrivals.length; i++) for (let j = i + 1; j < arrivals.length; j++) {
    if (overlapping(arrivals[i]!.pose, arrivals[j]!.pose)) fail('conflict', 'Destination arrivals overlap')
  }
  for (const id of members) {
    if (await authority.mayTransition(id, intent.mode, { ...next }) !== true) fail('forbidden', 'Transition not authorized')
    await authorizeManifestationAssets(to, ref => authority.mayUseAsset(id, ref))
  }
  if (await authority.destinationReady({ ...next }, structuredClone(arrivals)) !== true) {
    fail('conflict', 'Destination not ready')
  }
  // Recheck after expensive asset/geometry preparation. This still isn't a
  // lock; caller must serialize recheck and commit with existing authority.
  const live = parseInstanceBinding(await authority.currentBinding())
  const liveMembers = [...await authority.currentMembers()]
  if (!same(live, current) || !sameMembers(liveMembers, active)) fail('conflict', 'Instance changed during preparation')
  for (const id of members) {
    if (await authority.mayTransition(id, intent.mode, { ...next }) !== true) fail('forbidden', 'Transition authorization revoked')
  }
  return { mode: intent.mode, source: current, destination: next, arrivals: structuredClone(arrivals) }
}
