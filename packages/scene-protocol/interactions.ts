import { SceneError, roomRole } from './index.ts'
import type { SceneObject, Snapshot, Vec3 } from './index.ts'

function reject(code: SceneError['code'], message: string): never {
  throw new SceneError(code, message)
}
export function moveTarget(snapshot: Snapshot, actor: number, objectId: unknown, position: unknown): { object: SceneObject; position: Vec3 } {
  const role = roomRole(snapshot.access, actor)
  if (role !== 'owner' && role !== 'editor') reject('forbidden', 'Editor membership required')
  if (typeof objectId !== 'string' || !Array.isArray(position) || position.length !== 3 ||
      position.some(x => typeof x !== 'number' || !Number.isFinite(x) || Math.abs(x) > 1000)) {
    reject('invalid', 'Invalid move')
  }
  const object = snapshot.scene.objects.find(o => o.id === objectId)
  if (!object || object.interaction !== 'move') reject('forbidden', 'Object is not movable')
  const target = [...position] as Vec3
  // Current renderer's proxy volumes, conservatively enclosed in spheres.
  // This is a bounded final placement test, not swept mesh/physics collision.
  const radius = (o: SceneObject) => Math.hypot(...o.transform.scale) *
    (o.kind === 'character' ? 0.8 : 0.3)
  if (object.collision) {
    for (const other of snapshot.scene.objects) {
      if (other.id === object.id || !other.collision) continue
      if (Math.hypot(...target.map((x, i) => x - other.transform.position[i]!)) <
          radius(object) + radius(other)) reject('conflict', 'Placement overlaps collidable object')
    }
  }
  return { object, position: target }
}

type Lease = { holder: string; revision: number; until: number }
export class InteractionLeases {
  private readonly rooms = new Map<string, Map<string, Lease>>()
  private readonly ttl: number
  constructor(ttl = 5000) {
    this.ttl = ttl
  }
  claim(room: string, object: string, holder: string, revision: number, now: number) {
    const leases = this.rooms.get(room) ?? new Map<string, Lease>()
    const previous = leases.get(object)
    if (previous && previous.until > now && previous.revision === revision && previous.holder !== holder) {
      reject('conflict', 'Object is held by another participant')
    }
    leases.set(object, { holder, revision, until: now + this.ttl })
    this.rooms.set(room, leases)
    return now + this.ttl
  }
  require(room: string, object: string, holder: string, revision: number, now: number) {
    const lease = this.rooms.get(room)?.get(object)
    if (!lease || lease.until <= now || lease.revision !== revision || lease.holder !== holder) {
      reject('conflict', 'Acquire a current object lease')
    }
  }
  release(room: string, object: string, holder: string) {
    const leases = this.rooms.get(room)
    if (leases?.get(object)?.holder === holder) leases.delete(object)
    if (!leases?.size) this.rooms.delete(room)
  }
  removeHolder(holder: string) {
    for (const [room, leases] of this.rooms) {
      for (const [id, lease] of leases) if (lease.holder === holder) leases.delete(id)
      if (!leases.size) this.rooms.delete(room)
    }
  }
  prune(now: number) {
    for (const [room, leases] of this.rooms) {
      for (const [id, lease] of leases) if (lease.until <= now) leases.delete(id)
      if (!leases.size) this.rooms.delete(room)
    }
  }
  invalidate(room: string) { this.rooms.delete(room) }
}
