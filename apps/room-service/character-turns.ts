import { randomBytes } from 'node:crypto'
import { roomRole, SceneError } from '../../packages/scene-protocol/index.ts'
import type { AssetRef, Snapshot } from '../../packages/scene-protocol/index.ts'

type Target = { objectId: string; characterId: number; asset: AssetRef }
type Turn = { roomId: string; revision: number; peerId: string; actorId: number;
  sessionId: string; step: number; speaker: Target; listener: Target | null; expiresAt: number }
type Exchange = { turn: Turn; targets: Target[]; limit: number }
const MAX_ROOMS = 64
const MAX_STEPS = 4
const LIFETIME_MS = 120_000
const fail = (code: SceneError['code'], message: string): never => { throw new SceneError(code, message) }

function target(snapshot: Snapshot, objectId: string): Target {
  const object = snapshot.scene.objects.find(o => o.id === objectId)
  if (!object || object.kind !== 'character' || object.characterId === null || !object.asset)
    return fail('not-found', 'Character rig unavailable')
  return { objectId, characterId: object.characterId, asset: { ...object.asset } }
}

// Server-side admission only. The caller must supply a freshly authorized
// snapshot and authenticated peer/actor, not client-provided identities or time.
// No prompts, audio, model calls, or automatic follow-up dispatch are retained.
export class CharacterTurns {
  #rooms = new Map<string, Exchange>()
  #clock: () => number
  constructor(clock = Date.now) { this.#clock = clock }

  start(snapshot: Snapshot, peerId: string, actorId: number, addressed: string, partner?: string): Turn {
    if (!roomRole(snapshot.access, actorId)) return fail('forbidden', 'Room access required')
    const now = this.#clock()
    this.sweep(now)
    if (this.#rooms.has(snapshot.roomId)) return fail('conflict', 'A character turn is already active')
    if (this.#rooms.size >= MAX_ROOMS) return fail('conflict', 'Character turn capacity reached')
    const first = target(snapshot, addressed)
    const second = partner === undefined ? null : target(snapshot, partner)
    if (second && (second.objectId === first.objectId || second.characterId === first.characterId))
      return fail('invalid', 'Exchange requires two distinct characters')
    const turn: Turn = { roomId: snapshot.roomId, revision: snapshot.revision, peerId, actorId,
      sessionId: randomBytes(16).toString('hex'), step: 1, speaker: first, listener: second,
      expiresAt: now + LIFETIME_MS }
    this.#rooms.set(snapshot.roomId, { turn, targets: second ? [first, second] : [first],
      limit: second ? MAX_STEPS : 1 })
    return structuredClone(turn)
  }

  // The trusted dispatcher calls this after a completed response, never on
  // ambient speech or an NPC's text. Each result is a single-use turn receipt.
  complete(snapshot: Snapshot, receipt: Turn): Turn | null {
    const exchange = this.#rooms.get(receipt.roomId)
    const current = exchange?.turn
    if (!exchange || !current || current.sessionId !== receipt.sessionId || current.step !== receipt.step)
      return fail('conflict', 'Character turn is no longer active')
    if (snapshot.roomId !== current.roomId) return fail('forbidden', 'Wrong room')
    if (snapshot.revision !== current.revision || !roomRole(snapshot.access, current.actorId) ||
        this.#clock() >= current.expiresAt) {
      this.#rooms.delete(current.roomId)
      return fail('conflict', 'Character turn expired or room changed')
    }
    if (current.step >= exchange.limit) {
      this.#rooms.delete(current.roomId)
      return null
    }
    const speaker = exchange.targets[current.step % 2]!
    const listener = exchange.targets[(current.step + 1) % 2]!
    exchange.turn = { ...current, step: current.step + 1, speaker, listener }
    return structuredClone(exchange.turn)
  }

  cancel(roomId: string, peerId: string, actorId: number, sessionId: string): boolean {
    const current = this.#rooms.get(roomId)?.turn
    if (!current || current.peerId !== peerId || current.actorId !== actorId || current.sessionId !== sessionId) return false
    return this.#rooms.delete(roomId)
  }

  // Call on socket disconnect, revocation or room revision changes.
  disconnect(peerId: string): void {
    for (const [roomId, { turn }] of this.#rooms) if (turn.peerId === peerId) this.#rooms.delete(roomId)
  }
  invalidateRoom(roomId: string): void { this.#rooms.delete(roomId) }
  sweep(now = this.#clock()): void {
    for (const [roomId, { turn }] of this.#rooms) if (now >= turn.expiresAt) this.#rooms.delete(roomId)
  }
}
