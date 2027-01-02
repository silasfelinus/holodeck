// Owner-local playback seam. It does not discover items, register assets or write
// shared scene state. A future authenticated resolver supplies explicit Familiar grants.
import { modelExtension, type ModelAccess, type ModelSource } from './modelFormat.ts'

export type FamiliarSlot = 'avatar' | 'cat'
export type FamiliarPoint = readonly [number, number, number]
export type FamiliarScope = Readonly<{
  owner: string; session: string; place: string; presentation: 'flat' | 'vr' | 'ar'
  spots: Readonly<Record<FamiliarSlot, FamiliarPoint | undefined>>
}>
export type FamiliarGrant = Readonly<{
  owner: string; session: string; slot: FamiliarSlot; destination: 'familiar'; audience: 'owner-only'
  access: ModelAccess; source: ModelSource; sha256: string
  /** The one clip to play on a loop. Without it the rig may use every clip it has. */
  clip?: string
}>
export type ResolveFamiliar = (scope: FamiliarScope, slot: FamiliarSlot, signal: AbortSignal) => Promise<FamiliarGrant | undefined>
export type FamiliarPlayback = {
  open(grant: FamiliarGrant, point: FamiliarPoint, ar: boolean, signal: AbortSignal): Promise<boolean>
  close(): void
}
export type PrivateFamiliarStatus = 'off' | 'loading' | 'visible' | 'unavailable'
const slots = ['avatar', 'cat'] as const
const key = /^[a-z0-9_-]{1,128}$/i
// What the private library itself takes in (tools/unreal-library.mjs, tools/inspect-glb.mjs).
export const MAX_FAMILIAR_BYTES = 32 * 1024 * 1024
const maxBytes = MAX_FAMILIAR_BYTES, maxJson = 4 * 1024 * 1024

function allowed(grant: FamiliarGrant, scope: FamiliarScope, slot: FamiliarSlot) {
  return grant.owner === scope.owner && grant.session === scope.session && grant.slot === slot &&
    grant.destination === 'familiar' && grant.audience === 'owner-only' &&
    key.test(grant.source.library) && key.test(grant.source.item) && modelExtension(grant.source.name) === '.glb' &&
    Number.isInteger(grant.source.bytes) && grant.source.bytes >= 32 && grant.source.bytes <= maxBytes &&
    /^[a-f0-9]{64}$/.test(grant.sha256) && (grant.clip === undefined || grant.clip.length > 0 && grant.clip.length <= 100)
}

// This is not the public-model validator: private clips and skins are supported,
// but a standalone Familiar cannot load external images, lights or cameras.
export async function verifiedFamiliarBytes(bytes: Uint8Array<ArrayBuffer>, digest: string) {
  try {
    if (bytes.length < 32 || bytes.length > maxBytes) return false
    const head = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const length = head.getUint32(12,true), bin = 20 + length
    if (head.getUint32(0,true) !== 0x46546c67 || head.getUint32(4,true) !== 2 ||
        head.getUint32(8,true) !== bytes.length || head.getUint32(16,true) !== 0x4e4f534a ||
        length % 4 || length > maxJson || bin+8 > bytes.length ||
        head.getUint32(bin,true) !== bytes.length-bin-8 || head.getUint32(bin+4,true) !== 0x004e4942) return false
    const doc = JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(bytes.subarray(20,bin)))
    if (!doc || doc.asset?.version !== '2.0' || doc.buffers?.length !== 1 || doc.cameras ||
        !doc.skins?.length || !doc.animations?.length ||
        doc.extensionsUsed?.some((name: string) => !/^(KHR_(materials_[a-z_]+|texture_transform|mesh_quantization)|EXT_texture_webp)$/.test(name))) return false
    const clean = (node: unknown, depth = 0): boolean => depth < 32 &&
      (!node || typeof node !== 'object' || Object.entries(node).every(([k,v]) =>
        k !== 'uri' && k !== 'camera' && k !== 'KHR_lights_punctual' && clean(v,depth+1)))
    if (!clean(doc)) return false
    return await familiarDigest(bytes) === digest
  } catch { return false }
}
export async function familiarDigest(bytes: Uint8Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), n=>n.toString(16).padStart(2,'0')).join('')
}

type Actor = { playback: FamiliarPlayback; state: PrivateFamiliarStatus; pending?: AbortController }

export class PrivateFamiliarRuntime {
  private scope?: FamiliarScope
  private readonly actors: Record<FamiliarSlot, Actor>
  private readonly resolve: ResolveFamiliar
  private readonly changed: () => void
  constructor(resolve: ResolveFamiliar, create: (slot: FamiliarSlot) => FamiliarPlayback, changed: () => void = () => {}) {
    this.resolve = resolve
    this.changed = changed
    this.actors = { avatar:{playback:create('avatar'),state:'off'}, cat:{playback:create('cat'),state:'off'} }
  }
  state(slot: FamiliarSlot) { return this.actors[slot].state }
  /** Clear on sign-out, revocation, tracking loss, transition or presentation exit.
   * A later valid frame never implicitly re-enables an actor. */
  context(next?: FamiliarScope) {
    const current = this.scope
    if (!next?.owner || !next.session || !next.place) next = undefined
    if (!next || !current || next.owner !== current.owner || next.session !== current.session ||
        next.place !== current.place || next.presentation !== current.presentation) this.clear()
    this.scope = next
    if (next) for(const slot of slots) if (!this.point(next,slot)) this.stop(slot)
  }
  private point(scope: FamiliarScope, slot: FamiliarSlot) {
    const point = scope.spots[slot]
    return point?.length === 3 && point.every(Number.isFinite) ? point : undefined
  }
  private stop(slot: FamiliarSlot, state: PrivateFamiliarStatus = 'off') {
    const actor = this.actors[slot]
    actor.pending?.abort()
    actor.pending = undefined
    if (actor.state !== state) { actor.state = state; actor.playback.close(); this.changed() }
  }
  clear() { this.scope = undefined; for (const slot of slots) this.stop(slot) }
  async toggle(slot: FamiliarSlot) {
    const actor = this.actors[slot], scope = this.scope
    if (actor.state === 'loading' || actor.state === 'visible') { this.stop(slot); return }
    if (!scope || !this.point(scope, slot)) { this.stop(slot,'unavailable'); return }
    const pending = actor.pending = new AbortController()
    actor.state = 'loading'
    this.changed()
    try {
      const grant = await this.resolve(scope,slot,pending.signal)
      if (actor.pending !== pending) return
      const current = this.scope, at = current && this.point(current,slot)
      if (!grant || !current || !at || !allowed(grant,current,slot)) { this.stop(slot,'unavailable'); return }
      const ready = await actor.playback.open(grant,at,current.presentation === 'ar',pending.signal)
      if (actor.pending !== pending) return
      if (!ready) { this.stop(slot,'unavailable'); return }
      actor.pending = undefined
      actor.state = 'visible'
      this.changed()
    } catch {
      if (actor.pending === pending) this.stop(slot,'unavailable')
    }
  }
}
